"""Contract tests for ci/git_channel: the inherited exec channel must survive.

The guard's exec client speaks over a descriptor named by
WORKSPACE_GUARD_EXEC_FD. subprocess closes inherited descriptors by default, so
a git call from an interpreter subprocess lost the channel and exited 126 while
the same command from a shell worked. These tests pin the helper and prove the
descriptor actually crosses the subprocess boundary.
"""

import socket
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from ci.git_channel import EXEC_FD_ENV, git_pass_fds

_CHILD = """import os
import sys

fd = int(sys.argv[1])
try:
    os.fstat(fd)
except OSError as exc:
    print(f"ERR {exc.errno}")
    raise SystemExit(1)
print("OK")
"""


def test_absent_channel_names_no_descriptor(monkeypatch):
    monkeypatch.delenv(EXEC_FD_ENV, raising=False)
    assert git_pass_fds() == ()


def test_named_channel_is_passed_through(monkeypatch):
    monkeypatch.setenv(EXEC_FD_ENV, "7")
    assert git_pass_fds() == (7,)


def test_surrounding_whitespace_is_tolerated(monkeypatch):
    monkeypatch.setenv(EXEC_FD_ENV, "  9  ")
    assert git_pass_fds() == (9,)


def test_non_integer_channel_is_an_error(monkeypatch):
    monkeypatch.setenv(EXEC_FD_ENV, "not-a-descriptor")
    with pytest.raises(ValueError, match="not an integer"):
        git_pass_fds()


@pytest.mark.parametrize("fd", ["0", "1", "2", "-1"])
def test_standard_stream_is_not_a_channel(monkeypatch, fd):
    monkeypatch.setenv(EXEC_FD_ENV, fd)
    with pytest.raises(ValueError, match="standard stream"):
        git_pass_fds()


def _run_child(tmp_path: Path, fd: int, pass_fds: tuple[int, ...]):
    child = tmp_path / "child.py"
    child.write_text(_CHILD, encoding="utf-8")
    return subprocess.run(
        [sys.executable, str(child), str(fd)],
        capture_output=True,
        text=True,
        pass_fds=pass_fds,
        timeout=60,
    )


def test_channel_survives_with_pass_fds(tmp_path, monkeypatch):
    parent, peer = socket.socketpair()
    try:
        monkeypatch.setenv(EXEC_FD_ENV, str(peer.fileno()))
        proc = _run_child(tmp_path, peer.fileno(), git_pass_fds())
        assert proc.returncode == 0, proc.stderr
        assert proc.stdout.strip() == "OK"
    finally:
        parent.close()
        peer.close()


def test_channel_is_lost_without_pass_fds(tmp_path, monkeypatch):
    parent, peer = socket.socketpair()
    try:
        monkeypatch.setenv(EXEC_FD_ENV, str(peer.fileno()))
        proc = _run_child(tmp_path, peer.fileno(), ())
        assert proc.returncode == 1
        assert proc.stdout.strip() == "ERR 9"
    finally:
        parent.close()
        peer.close()
