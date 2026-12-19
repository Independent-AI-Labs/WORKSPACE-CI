#!/usr/bin/env bash
# CI Silent-Error-Swallow check.
#
# Sourced by checks.sh. Requires ci.sh to be loaded first.
#
# Motivation: silent except/catch/pipe-true patterns (and cron lines without a
# log redirect) are a common source of production failures.
#
# This check scans ALL tracked files. Every swallowed error is a bug.
#
# --- ci_check_silent_swallow ---
# Scans all tracked files for silent error-swallowing patterns across Python,
# JavaScript/TypeScript, shell, and cron.
# Detects bare except/catch blocks, stderr-to-null redirects, and cron entries
# without log redirection using AST-based analysis.
# Blocks the commit so developers must re-raise, log, or handle errors
# explicitly.
#
# FAIL-CLOSED INVARIANT:
#   ci_run_python_checker guarantees that ANY non-zero Python exit code
#   (violations, crash, timeout, missing config) increments the error
#   counter. There is no code path where a non-zero exit is swallowed
#   as a clean pass. The prior bug (line 130 AND-gate on stdout) is
#   eliminated by structural design: the wrapper returns 1 on every
#   non-zero child exit, and this function increments errors on every
#   wrapper non-zero return.
ci_check_silent_swallow() {
    local files_tmp combined_tmp diff_tmp stderr_tmp
    files_tmp="$(mktemp)"
    combined_tmp="$(mktemp)"
    diff_tmp="$(mktemp)"
    stderr_tmp="$(mktemp)"

    # Git-repo check: capture stderr to an explicit temp file. On rc!=0 we print
    # the captured stderr (real signal, no swallow) and skip the check.
    local _gd_rc=0 _git_dir=""
    _git_dir="$(git rev-parse --git-dir 2>"$stderr_tmp")" || _gd_rc=$?
    if [[ $_gd_rc -ne 0 ]]; then
        ci_pass "Silent-swallow: not a git repo, skipping."
        [[ -s "$stderr_tmp" ]] && cat "$stderr_tmp" >&2
        rm -f "$files_tmp" "$combined_tmp" \
              "$diff_tmp" "$stderr_tmp"
        return 0
    fi
    rm -f "$stderr_tmp"

    local script_path="${CI_LIB_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}/check_silent_swallow.py"
    if [[ ! -f "$script_path" ]]; then
        ci_fail "Silent-swallow: helper script not found at $script_path"
        rm -f "$files_tmp" "$combined_tmp" "$diff_tmp"
        return 1
    fi

    # Config file validation: fail fast if the pattern config is missing.
    # This prevents entering the per-file loop where every file would crash
    # with FileNotFoundError. The Python checker (ci_paths.find_config_dir)
    # also resolves this via __file__ walk-up, but checking here gives a
    # clear, immediate error message.
    local _config_file
    _config_file="$(ci_config_path silent_swallow_patterns)" || {
        ci_fail "Silent-swallow: failed to resolve config path"
        rm -f "$files_tmp" "$combined_tmp" "$diff_tmp"
        return 1
    }
    if [[ ! -f "$_config_file" ]]; then
        ci_fail "Silent-swallow: config not found at $_config_file"
        rm -f "$files_tmp" "$combined_tmp" "$diff_tmp"
        return 1
    fi

    # Build file list: ALL tracked files (not just staged). Every swallowed
    # error is a bug, regardless of which file triggered the commit.
    # Pathspec filtering is delegated to the Python classifier
    # (lib/check_silent_swallow_system.py::is_shell_file) so extensionless
    # scripts (scripts/bootstrap-uv, scripts/audit-workspace, etc.) are
    # scanned per the §3.7 "hooks scan ALL files: no exceptions" rule.
    git ls-files --cached --others --exclude-standard > "$files_tmp"

    if [[ ! -s "$files_tmp" ]]; then
        ci_pass "Silent-swallow: no scannable files found."
        rm -f "$files_tmp" "$combined_tmp" "$diff_tmp"
        return 0
    fi

    # Read per-project exceptions from config/silent_swallow_exceptions.yaml.
    # Final model (v5): every entry is one anchored exact file path with full
    # provenance, mirroring banned_words_exceptions_v5.yaml. No prefix matching,
    # no directory-wide skips, no hardcoded exemptions.
    # Provenance is validated fail-closed (root-owned regular file).
    local -a _exc_paths=()
    local _exc_cfg="config/silent_swallow_exceptions.yaml"
    if ! ci_validate_exemption_file "$_exc_cfg" "silent_swallow_exceptions.yaml"; then
        rm -f "$files_tmp" "$combined_tmp" "$diff_tmp"
        return 1
    fi
    if [[ -f "$_exc_cfg" ]]; then
        local _exc_tmp
        _exc_tmp="$(mktemp)"
        # Each entry carries its exact path on a dedicated "path: ^...$" line
        # (first key of the entry, so possibly "- path: ..."); plain scalar
        # extraction keeps parsing inside reviewed bash tooling.
        sed -n -E "s/^[[:space:]]*-?[[:space:]]*path:[[:space:]]*['\"]?(\^.*\\\$)['\"]?[[:space:]]*\$/\1/p" "$_exc_cfg" > "$_exc_tmp"
        while IFS= read -r _pat; do
            [[ -n "$_pat" ]] && _exc_paths+=("$_pat")
        done < "$_exc_tmp"
        rm -f "$_exc_tmp"
    fi

    # Stage 1: pure-bash candidate filter (no subprocess per file).
    local cand_tmp text_tmp
    cand_tmp="$(mktemp)"
    text_tmp="$(mktemp)"
    local -a _data_exts=()
    local _data_ext_file="${CI_LIB_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}/../ci/data_extensions.txt"
    if [[ -f "$_data_ext_file" ]]; then
        local _ext
        while IFS= read -r _ext; do
            [[ -z "$_ext" || "$_ext" == \#* ]] && continue
            _data_exts+=("$_ext")
        done < "$_data_ext_file"
    fi
    local file
    while IFS= read -r file; do
        [[ -z "$file" || ! -f "$file" ]] && continue
        local _excluded=0 _pat _low _dext
        for _pat in "${_exc_paths[@]}"; do
            if [[ "$file" =~ $_pat ]]; then
                _excluded=1
                break
            fi
        done
        [[ $_excluded -eq 1 ]] && continue
        _low="${file,,}"
        for _dext in "${_data_exts[@]}"; do
            if [[ "$_low" == *"$_dext" ]]; then
                _excluded=1
                break
            fi
        done
        [[ $_excluded -eq 1 ]] && continue
        printf '%s\n' "$file" >> "$cand_tmp"
    done < "$files_tmp"
    rm -f "$files_tmp"

    # Stage 2: batched binary filter. One `file` process for the whole
    # candidate list (was: one per file) -- skip non-UTF-8 files to prevent
    # UnicodeDecodeError in the Python checker.
    if [[ -s "$cand_tmp" ]]; then
        if ! file --mime-encoding -b -f "$cand_tmp" > "$text_tmp.enc"; then
            echo "[silent-swallow] file --mime-encoding batch failed" >&2
        fi
        paste "$cand_tmp" "$text_tmp.enc" | \
            awk -F'\t' '$2=="utf-8"||$2=="us-ascii"{print $1}' > "$text_tmp"
        rm -f "$text_tmp.enc"
    fi
    rm -f "$cand_tmp"

    # Stage 3: ONE combined multi-file diff, ONE Python checker process
    # (was: one Python spawn per file). parse_diff tracks the current file
    # via the +++ b/<path> headers, so violation attribution is preserved.
    # Chunked via xargs to stay under argv limits on large trees.
    local errors=0
    if [[ -s "$text_tmp" ]]; then
        : > "$diff_tmp"
        xargs -a "$text_tmp" -n 512 awk '
            FNR==1 {
                print "--- a/" FILENAME
                print "+++ b/" FILENAME
                print "@@ -0,0 +1 @@"
            }
            { print "+" $0 }
        ' >> "$diff_tmp"
        rm -f "$text_tmp"

        # FAIL-CLOSED: ci_run_python_checker returns 0 IFF the Python
        # checker exits 0. Any non-zero exit (violations, crash, timeout,
        # missing config) returns 1. There is no code path where a
        # non-zero child exit is swallowed as a clean pass.
        # rc is captured via `||` so callers running under `set -e`
        # (scripts/run-hook) still reach the violation report below.
        local _chk_rc=0
        ci_run_python_checker "$script_path" < "$diff_tmp" || _chk_rc=$?
        if [[ $_chk_rc -ne 0 ]]; then
            if [[ -s "$CI_CHECKER_STDOUT" ]]; then
                cat "$CI_CHECKER_STDOUT" >> "$combined_tmp"
            else
                echo "[CHECKER CRASHED exit=$_chk_rc] -- see stderr above" >> "$combined_tmp"
            fi
            errors=1
        fi
        rm -f "$CI_CHECKER_STDOUT"
    else
        rm -f "$text_tmp"
    fi

    if [[ $errors -eq 0 ]]; then
        ci_pass "Silent-swallow: no silent-error patterns found."
        rm -f "$combined_tmp" "$diff_tmp"
        return 0
    fi

    echo ""
    ci_fail "Silent-swallow: violations found:"
    echo ""
    cat "$combined_tmp"
    echo ""
    echo "Silent-error swallowing breaks production debuggability."
    echo "Re-raise, log, or handle the error explicitly."
    echo ""
    rm -f "$combined_tmp" "$diff_tmp"
    return 1
}
