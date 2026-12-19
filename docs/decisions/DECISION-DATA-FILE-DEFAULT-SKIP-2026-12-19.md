# Decision: Default Data-File Skip for Content-Quality Checkers

**Date:** 2026-12-19
**Status:** Accepted (operator directive 2026-12-19); implementation pending deployment

## Context

WORKSPACE-FORECAST generates report data under `data/reports/` continuously, including new
files every minute. Scanning every generated JSON/report file with content-quality rules
causes avoidable latency and a `BudgetError` fail-closed crash on large `state.json` files.
Per-file manifest entries in `config/file_classifications.yaml` cannot keep pace with newly
generated reports and require operator edits for every new path.

## Operator Directive

Recorded from the operator transcript on 2026-12-19:

> I MEANT ADD A GENERAL EXCEPTION INSIDE WORKSPACE-CI BITCH DEFAULT BEHAVIOUR BITCH
> WHAT WILL HAPPEN WITH NEW REPORTS BITCH THEY ARE ADDED EVERY MINUTE??????????????

The directive is to make the general data-file exception the default behavior inside
WORKSPACE-CI rather than a per-file manifest or operator script.

## Decision

Content-quality checkers skip known data-format files when both the suffix is in
`ci/data_extensions.txt` and the leading bytes in `ci/data_extensions.py::is_data_file`
match the declared data shape. The skip is automatic for new paths and new report files.

Covered checkers:

- banned-pattern scanner (`ci/banned_scan/engine.py`, `lib/check_banned_words.py`)
- trusted-exec scanner (`lib/check_trusted_exec.py`)
- inline-code checker (`ci/check_inline_code.py`)
- error-swallow shell discovery (`lib/checks_silent.sh`)

Unchanged:

- gitleaks secret scanning scans all non-gitignored files.
- sensitive-file checks still run.
- extensionless, `#!` shebang, root-level, renamed, and alternate-extension executable text
  remains scanned by content-quality checks.

## Accepted Deviation and Residual Risk

This knowingly deviates from `REQ-BANNED-PATTERN-MATCHING` §14.6-7 exact-file-identity
classification for generated data. The requirement retains the normative exact-file rule and
records this dated accepted deviation. Residual risk: executable text that is renamed to a
data suffix and whose leading bytes spoof the expected data shape (other than the existing
`#!`/JSON/delimited head-byte checks) can be skipped by content-quality checkers. Secret
scanning still covers every file. The exact-file manifest path in
`ci/banned_scan/classify.py` remains available for reviewed non-executable classifications.
