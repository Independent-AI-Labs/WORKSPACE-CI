"""Preserve the git guard's inherited exec channel across subprocess calls.

The guard installs a capless exec client at /usr/lib/git-core/git. Git prefixes
its exec path to PATH when it runs a hook, so a hook's `git` resolves to that
client. The client speaks to the guard over a descriptor it inherited, named by
WORKSPACE_GUARD_EXEC_FD.

subprocess closes inherited descriptors unless pass_fds names them, so the
child loses that descriptor. The client then fails fstat with EBADF and exits
126, so the hook step fails even though the same `git` command works from a
shell. Passing the channel through pass_fds keeps it open while every other
descriptor stays closed.

Measured 2026-12-03: with close_fds=True the client exits 126 with
"exec channel fstat: EBADF: Bad file number"; with the descriptor preserved it
sends its request normally.
"""

from __future__ import annotations

import os

EXEC_FD_ENV = "WORKSPACE_GUARD_EXEC_FD"
LAST_STANDARD_STREAM = 2

# The tracked-plus-untracked listing every scanner shares. Named once so each
# call site stays short enough to read the error handling beside the call.
LS_FILES_FLAGS = ("ls-files", "--cached", "--others", "--exclude-standard")


class ChannelNotAnInteger(ValueError):
    """The named channel is not a descriptor number."""

    def __init__(self, raw: str) -> None:
        super().__init__(f"{EXEC_FD_ENV} is not an integer: {raw!r}")


class ChannelIsStandardStream(ValueError):
    """The named channel is stdin, stdout, stderr, or negative."""

    def __init__(self, fd: int) -> None:
        super().__init__(f"{EXEC_FD_ENV} names a standard stream: {fd}")


def git_pass_fds() -> tuple[int, ...]:
    """Descriptors a git subprocess must inherit.

    Empty when no channel is named: `git` then resolves to the guarded binary,
    which needs no inherited descriptor. A named but unusable value is an error,
    not something to ignore.
    """
    raw = os.environ.get(EXEC_FD_ENV, "").strip()
    if not raw:
        return ()
    try:
        fd = int(raw)
    except ValueError as exc:
        raise ChannelNotAnInteger(raw) from exc
    if fd <= LAST_STANDARD_STREAM:
        raise ChannelIsStandardStream(fd)
    return (fd,)
