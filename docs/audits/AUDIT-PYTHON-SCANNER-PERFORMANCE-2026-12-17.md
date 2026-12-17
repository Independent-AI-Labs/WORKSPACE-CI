# Audit: Python Scanner Performance (2026-12-17)

**Date:** 2026-12-17
**Auditor:** workspace-agent (opencode)
**Status:** Implemented and verified. See "Execution result" and
"Verification".

## Scope and Method

This audit covers the Python checkers and scanners in this repository:

- `lib/check_banned_words.py` and `ci/banned_scan/*`
- `lib/check_policy_integrity.py`
- `lib/check_resolution_shapes.py`
- `lib/check_silent_swallow.py` and its language modules
- `lib/check_trusted_exec.py`
- `ci/check_inline_code.py` and `ci/inline_scanner.py`
- `ci/check_markdown_docs.py` and its `_md_*` helpers
- `ci/check_required_hooks_present.py`
- `ci/check_dependency_versions.py` and dependency validation modules
- `ci/check_duplicate_dependencies.py`
- `ci/check_npm_lock_sync.py`
- `ci/check_boot_venv_layout.py`
- `ci/check_galaxy.py`

Method:

1. Read every entry point and shared helper.
2. Run each entry point on the clean `main` tree with the local `.venv`.
3. Profile the slowest scanners with `cProfile`.
4. Record wall time and peak RSS.
5. Keep all matching rules, fail-closed paths, budgets, finding order, and
   output formats unchanged.
6. Do not modify hooks, deployed artifacts, or policy files.

No repository files were changed while collecting baseline data.

## Baseline Measurements

Run date: 2026-12-17. Repository file count: 819 tracked/non-ignored files.
Command form: `uv run python <entry>` with `CI_CONFIG_DIR=config`.
The error-swallow checker input was a synthetic diff of all UTF-8 tracked files.

| Scanner | Wall time | Peak RSS | Dominant cost |
| --- | ---: | ---: | --- |
| `lib/check_banned_words.py` | 8.61 s | 27.6 MB | 220 regex rules over every file; per-rule identity index; per-rule regex compile |
| `ci/check_inline_code.py` | 4.32 s | 18.2 MB | 4.10 s in sealed `inline-scan` subprocess; 0.42 s in Git discovery |
| `ci/check_markdown_docs.py --all-md` | 2.78 s | 53.5 MB | Remote URL checks plus per-document Markdown parser construction |
| `lib/check_trusted_exec.py` | 1.41 s | 294.2 MB | Sealed view batch for every file; double file read; char-loop line map |
| `lib/check_policy_integrity.py` | 0.90 s | 18.8 MB | Two `git ls-files` subprocess calls |
| `lib/check_resolution_shapes.py` | 0.90 s | 43.6 MB | Reads every tracked file before checking shell status |
| `lib/check_silent_swallow.py` | 0.36 s | 55.9 MB | Whole-repo synthetic diff; repeated per-line regex and grouping |
| `ci/check_dependency_versions.py` | 0.38 s | 34.8 MB | Dependency parsing and lock checks |
| `ci/check_required_hooks_present.py` | 0.10 s | 27.9 MB | Manifest and registry validation |
| `ci/check_duplicate_dependencies.py` | 0.03 s | 17.5 MB | TOML parsing |

Profile evidence for the banned-pattern scanner:

- `engine.scan_file`: 8.417 s cumulative.
- `engine._collect`: 3.523 s tottime (regex engine work inside iteration).
- `engine._prepared`: 2.606 s cumulative (identity index allocation and
  repeated boundary-regex compilation).
- `engine.LineMap.__init__`: 0.071 s (Python character loop).
- `normalize.check_bidi`: 0.047 s (Python character loop).

## Findings

### F1: Banned-pattern scanner builds a full identity index for every raw rule (HIGH)

Location: `ci/banned_scan/engine.py:155-182`, `:120-135`.

For each file and each raw-regex rule, `_prepared` returns
`list(range(len(text)))`. With 220 raw rules and 819 files this creates a
large integer list hundreds of times per file. The index is only needed for
non-identity normalized views. Raw rules can map view offsets to original
offsets directly.

Fix: return `None` for the identity index. Use `match.start()` directly in
`_collect` when the index is `None`.

### F1b: Banned-pattern scanner runs every raw regex over every file (HIGH)

Location: `ci/banned_scan/engine.py:220-235`.

After the index fix, regex iteration still dominated the profile (3.50 s).
The policy has 213 case-sensitive raw rules. Many are pure word patterns of
the form `\bword\b` or `word`. Python substring search is much faster than a
regex scan when the literal is absent.

Fix: derive a required literal only for simple ASCII word patterns with
optional `\b` edges, only for case-sensitive rules, and skip `finditer` when
the literal is absent from the view. Patterns with alternation, classes,
escaping other than `\b`, or case folding keep the regex path. Budget checks
still run after every non-skipped rule.

### F2: Banned-pattern scanner recompiles boundary regex per rule per file (HIGH)

Location: `ci/banned_scan/engine.py:164-179`,
`ci/banned_scan/normalize.py:433-454`.

`token_boundary_regex` and `family_boundary_regex` compile a fresh pattern on
every call. `_prepared` calls them for every normalized rule for every file.
The current policy uses raw rules, but the normalized path is part of the
public scanner contract and is covered by tests.

Fix: memoize both boundary regex builders with `functools.lru_cache`.

### F3: Line and bidi scans use Python character loops (MEDIUM)

Locations:

- `ci/banned_scan/engine.py:53-65` (`LineMap`)
- `lib/check_trusted_exec.py:238-248` (`_line_map`)
- `ci/banned_scan/normalize.py:82-90` (`check_bidi`)

Each loop visits every character in Python. Line and bidi checks can use
compiled regex or `str.find` loops in C.

Fix: build line offsets with `str.find`; use one compiled bidi regex.

### F4: Normalization composition allocates an unused identity map (MEDIUM)

Location: `ci/banned_scan/normalize.py:419-430`.

`compose` starts with `index = list(range(len(text)))`, then immediately
replaces it with the first stage's index map. The initial allocation is
unused.

Fix: start with `index = None` and map through stages only after the first
stage. Keep the empty-stage result identical.

### F5: Trusted-exec scanner reads every file before the sealed scanner (MEDIUM)

Location: `lib/check_trusted_exec.py:304-322`.

`_scan_all` reads every candidate file to detect a shebang carrier, then
passes paths to `inline_scanner.scan_views`, which reads the files again.
Most files have an extension or Makefile name that already determines the
carrier. Only extensionless files need a shebang read.

Fix: call `detect_carrier` without text first. Read only when the path cannot
determine the carrier. Keep Markdown skip and skip-class behavior unchanged.

Also replace `_line_map` char loop with `str.find`.

### F6: Resolution-shape scanner reads every tracked file (MEDIUM)

Location: `lib/check_resolution_shapes.py:94-102`, `:228-233`.

`_scan_file` reads every tracked file, then checks whether it is a shell
file. Most repositories have many non-shell files. Only `.sh`, `.bash`,
`.bats`, and extensionless scripts with a shell shebang can be scanned.

Fix: filter candidates in `main` before reading. For extensionless files,
read the first line for the existing shebang rule. Keep `_scan_file` behavior
unchanged for callers and tests.

### F7: Policy-integrity scanner runs Git discovery twice (MEDIUM)

Location: `lib/check_policy_integrity.py:82-139`, `:141-179`.

`_check_project_exceptions` and `_check_classifications` each call
`_tracked_files`, which starts a new `git ls-files` process. The same root is
often queried twice. Classification lookup also scans the full tracked set
for each exact path.

Fix: cache tracked sets per repository root for the process. Use direct set
lookup for exact classification paths.

### F8: Inline-code checker reads every file before language selection (LOW)

Location: `ci/check_inline_code.py:130-148`.

`_scan_all_guard` reads and decodes every candidate file to detect an
extensionless shebang. Most files have a suffix already listed in
`DEFAULT_LANGUAGES`. The sealed scanner still owns the expensive matching
work (4.10 s of 4.32 s baseline).

Fix: read file bytes only when the suffix does not determine a language.
Keep the default language `"text"` and all manifest entries unchanged.
The external scanner remains the dominant cost and is out of this
repository's edit scope.

### F9: Markdown checker constructs a parser per document (LOW-MEDIUM)

Locations:

- `ci/_md_refs.py:61-81`
- `ci/check_markdown_docs.py:48-62`
- `ci/check_markdown_docs.py:297-338`

`parse_doc` creates `MarkdownIt("commonmark")` on every document.
`MarkdownDocsConfig` refers to `MarkdownExceptionEntry` before that class is
defined. The direct entry point works, but profiling imports raised a
Pydantic "not fully defined" error. Class order should match the reference.

Fix: create one module-level `MarkdownIt("commonmark")` in `_md_refs`.
Move `MarkdownExceptionEntry` above `MarkdownDocsConfig`.

Remote URL probing remains the main wall-time source when
`check_remote: true` is set in config. It is I/O bound and outside the local
scanner path.

### F10: Silent-swallow scanner repeats small per-line work (LOW)

Locations:

- `lib/check_silent_swallow_python.py:45-83`, `:280-310`, `:439-461`
- `lib/check_silent_swallow.py:100-155`, `:158-210`

Baseline wall time is already low (0.36 s). Small waste remains:
indentation regex is rebuilt inline, Python detectors regroup lines by file
that `_collect_multiline_violations` already grouped, and `_check_inline`
checks every language checker for every added line.

Fix: compile the indent regex once. Keep detector grouping semantics. Add
fast path only where behavior is identical. Do not disturb reduction logic.

### F11: Other entry points need no code change (INFO)

| Entry point | Observation |
| --- | --- |
| `ci/check_dependency_versions.py` | 0.38 s total; file-scoped validation, no repo walk |
| `ci/check_duplicate_dependencies.py` | 0.03 s total; single manifest parse |
| `ci/check_required_hooks_present.py` | 0.10 s total; bounded manifest and file reads |
| `ci/check_npm_lock_sync.py` | External `npm ci` may dominate; lock/manifest parsing is small |
| `ci/check_boot_venv_layout.py` | Advisory; bounded YAML and pre-commit scan |
| `ci/check_galaxy.py` | Bounded config and file reads |
| `ci/check_inline_code.py` | Sealed scanner dominates; only Python-side read waste is addressed |
| `ci/inline_scanner.py` | One subprocess per scan call; trust checks are required |
| `ci/check_markdown_docs.py` | Remote I/O dominates when enabled; parser reuse is addressed |

## Risks and Constraints

- Every optimization must preserve the exact finding set, order, line and
  column, exit code, and stderr text.
- Fail-closed rules remain: strict UTF-8, NUL rejection, file size budget,
  findings-per-rule budget, and wall-time budget.
- Do not bypass hooks or edit deployed files.
- Do not change config files in `config/`.
- Keep module size within the repository gate.

## Implementation Plan

1. Optimize `ci/banned_scan/engine.py` and `ci/banned_scan/normalize.py`.
2. Optimize `lib/check_trusted_exec.py`.
3. Optimize `lib/check_resolution_shapes.py`.
4. Optimize `lib/check_policy_integrity.py`.
5. Optimize `ci/check_inline_code.py`.
6. Optimize `ci/_md_refs.py` and `ci/check_markdown_docs.py`.
7. Optimize `lib/check_silent_swallow_python.py` and
   `lib/check_silent_swallow.py` only where results stay identical.
8. Run focused unit tests for every changed module.
9. Run `source lib/checks.sh && ci_check_module_size`.
10. Run the full repository gate from a clean state.
11. Record before/after timings and test results here.

## Execution Result

Implemented 2026-12-17.

### Changes

| File | Change |
| --- | --- |
| `ci/banned_scan/engine.py` | Removed per-rule identity index; added safe literal prefilter; `str.find` line map |
| `ci/banned_scan/normalize.py` | Cached boundary regex builders; removed unused first-stage index allocation; regex bidi check |
| `lib/check_trusted_exec.py` | Read only extensionless files for carrier detection; `str.find` line map; no offset conversion copy |
| `lib/check_resolution_shapes.py` | Pre-filter shell candidates before reading file contents |
| `lib/check_policy_integrity.py` | One tracked-file query per root; direct set lookup for exact classifications |
| `ci/check_inline_code.py` | Read file bytes only when suffix does not determine language |
| `ci/_md_refs.py` | Reuse one module-level Markdown parser |
| `ci/check_markdown_docs.py` | Define `MarkdownExceptionEntry` before `MarkdownDocsConfig` |
| `lib/check_silent_swallow_python.py` | Hoist indent regexes; avoid repeated inline `re.match` compile |
| `lib/check_silent_swallow.py` | Replace inline comment regex with string prefix check |
| `lib/check_silent_swallow_shell.py` | Replace inline comment regex with string prefix check |

### After Measurements

Run date: 2026-12-17. Repository file count: 820 (the audit file was added).
Commands use the same local `.venv` interpreter and environment as baseline.
Timings are single runs; wall time varies with Git and remote network work.

| Scanner | Before | After | Peak RSS before → after |
| --- | ---: | ---: | --- |
| `lib/check_banned_words.py` | 8.61 s | 1.67 s | 27.6 → 19.6 MB |
| `lib/check_policy_integrity.py` | 0.90 s | 0.49 s | 18.8 → 18.8 MB |
| `lib/check_resolution_shapes.py` | 0.90 s | 0.90 s | 43.6 → 14.9 MB |
| `lib/check_trusted_exec.py` | 1.41 s | 1.31 s | 294.2 → 296.0 MB |
| `ci/check_inline_code.py` | 4.32 s | 4.30 s | 18.2 → 18.6 MB |
| `ci/check_markdown_docs.py --all-md` | 2.78 s | 4.57 s | 53.5 → 52.8 MB |
| `lib/check_silent_swallow.py` | 0.36 s | 0.36 s | 55.9 → 55.0 MB |

Notes:

- Banned-pattern scanning is 5.2x faster. Remaining time is 0.41 s Git
  discovery, 0.19 s YAML policy load, and regex work that cannot use the
  literal prefilter.
- Policy integrity is 1.8x faster. Remaining time is Git discovery and YAML
  parse.
- Resolution-shape wall time is unchanged because two Git subprocess calls
  take 0.84 s of 0.90 s. Memory dropped 66% by avoiding non-shell reads.
- Trusted-exec time and memory are limited by the sealed scanner response.
  The Python-side double read and line-map loop are removed.
- Inline-code time is limited by the sealed scanner (4.10 s baseline). The
  Python-side whole-file read is removed.
- Markdown docs time is dominated by remote HTTP probes because
  `config/markdown_docs.yaml` sets `check_remote: true`. Single-run wall time
  is not stable for that reason. Parser construction is now shared, and the
  Pydantic class order defect is fixed so profiling imports work.
- Error-swallow output was byte-for-byte equivalent: 132 lines before and
  after on the same synthetic diff.
- Other scanners in F11 were already below 0.4 s and did not need changes.

## Verification

Executed 2026-12-17:

- Focused pytest set: 241 passed, 1 unrelated runtime warning.
- Full pytest unit suite `pytest tests/unit`: 872 passed.
- Pytest integration suite `pytest tests/integration`: 21 passed, 1 skipped.
- Shell unit suite `./tests/run_tests_unit.sh`: 233 passed, 0 failed.
- Shell integration suite `./tests/run_tests_integration.sh`: 121 passed,
  0 failed.
- `.venv/bin/ruff format --check ci/ --config ruff.toml`: pass.
- `.venv/bin/ruff check ci/ --config ruff.toml`: pass.
- `.venv/bin/mypy ci/`: pass, 44 source files.
- `source lib/checks.sh && ci_check_module_size`: pass.
- `lib/check_banned_words.py`: clean after final doc updates.
- `lib/check_policy_integrity.py`: policy structure intact.
- `lib/check_resolution_shapes.py`: no constructs found.
- `lib/check_trusted_exec.py`: no findings.
- `ci/check_inline_code.py`: no findings.
- `ci/check_markdown_docs.py --all-md`: no broken references.

### Residual work

- `ci/check_resolution_shapes.py` spends 0.84 s in two Git subprocesses.
  Removing that requires a shared discovery channel; local code cannot do it.
- `ci/check_trusted_exec.py` reaches 296 MB peak RSS because the sealed
  scanner returns raw, normalized, and decoded views for every file in one
  response. Batching would reduce memory but add scanner startup cost and
  needs separate behavior review.
- Banned-pattern regex matching for complex patterns remains linear in rule
  count. Combined matching would change the policy engine; local code cannot
  do it.
