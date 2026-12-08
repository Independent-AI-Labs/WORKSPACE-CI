"""Detector cases for package-variant fallbacks and silent dpkg alt probes."""

from __future__ import annotations

from pathlib import Path

import pytest
from test_silent_swallow_patterns import SwallowCase, _diff, _run_main

_REPO_CONFIG = (
    Path(__file__).resolve().parents[2] / "config" / "silent_swallow_patterns.yaml"
)

_SHOULD_BLOCK = 1
_SHOULD_PASS = 0

_CASES: list[SwallowCase] = [
    SwallowCase(
        "sh_pkg_variant_fallback",
        "x.sh",
        ["apt-get install -y libfoo1 || apt-get install -y libfoo2"],
        _SHOULD_BLOCK,
        None,
    ),
    SwallowCase(
        "sh_pkg_alts_list",
        "x.sh",
        ['for v in "${alts[@]}"; do'],
        _SHOULD_BLOCK,
        None,
    ),
    SwallowCase(
        "sh_dpkg_alt_probe",
        "x.sh",
        ["dpkg -s libatk-bridge2.0-0t64 && continue ;;"],
        _SHOULD_BLOCK,
        None,
    ),
    SwallowCase(
        "sh_dpkg_explicit_probe",
        "x.sh",
        ['if ! dpkg -s "${lib}"; then', '    MISSING_LIBS+=("$lib")', "fi"],
        _SHOULD_PASS,
        None,
    ),
    SwallowCase(
        "sh_install_explicit_failure",
        "x.sh",
        ['apt-get install -y libfoo || { echo "install failed" >&2; exit 1; }'],
        _SHOULD_PASS,
        None,
    ),
]


@pytest.mark.parametrize("case", _CASES, ids=[c.test_id for c in _CASES])
def test_shell_variant_swallow(
    monkeypatch: pytest.MonkeyPatch,
    case: SwallowCase,
) -> None:
    """Run a synthetic shell diff through main() and check the exit code."""
    monkeypatch.setenv("CI_CONFIG_PATH_SILENT_SWALLOW_PATTERNS", str(_REPO_CONFIG))
    diff_text = _diff(case.path, case.lines)
    rc, output = _run_main(monkeypatch, diff_text)
    assert rc == case.expect_rc, (
        f"[{case.test_id}] expected rc={case.expect_rc}, got rc={rc}; output={output!r}"
    )