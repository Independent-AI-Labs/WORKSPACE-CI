#!/usr/bin/env bash
# Supplemental CI helpers sourced by ci.sh (keeps ci.sh under file-length limit).

# ci_relative_path <from_dir> <to_dir>
#   Computes the relative path from from_dir to to_dir using pure bash.
ci_relative_path() {
    local _from="$1" _to="$2"

    _from="${_from%/}"
    _to="${_to%/}"

    local _from_parts _to_parts
    IFS='/' read -ra _from_parts <<< "${_from#"/"}"
    IFS='/' read -ra _to_parts <<< "${_to#"/"}"

    local _i=0
    while [[ $_i -lt ${#_from_parts[@]} && $_i -lt ${#_to_parts[@]} ]]; do
        [[ "${_from_parts[$_i]}" == "${_to_parts[$_i]}" ]] || break
        ((_i++))
    done

    local _result=""
    local _ups=$((${#_from_parts[@]} - _i))
    for ((; _ups > 0; _ups--)); do
        _result="../${_result}"
    done
    for ((; _i < ${#_to_parts[@]}; _i++)); do
        _result="${_result}${_to_parts[$_i]}/"
    done

    _result="${_result%/}"
    [[ -z "$_result" ]] && _result="."
    echo "$_result"
}

# ci_has_cmd <name>
#   Returns 0 when <name> is on PATH (no stdout/stderr discard).
ci_has_cmd() {
    local _cmd="$1" _path=""
    _path="$(command -v "${_cmd}" 2>&1)" || return 1
    return 0
}

_ci_path_uid() {
    if [[ "$(uname -s)" == "Darwin" ]]; then
        stat -f '%u' "$1"
    else
        stat -c '%u' "$1"
    fi
}

_ci_path_mode() {
    if [[ "$(uname -s)" == "Darwin" ]]; then
        stat -f '%Lp' "$1"
    else
        stat -c '%a' "$1"
    fi
}

_ci_boot_dir_is_composable() {
    local project="$1" boot="$2" project_real boot_real project_uid path
    project_real="$(cd "$project" && pwd -P)" || return 1
    boot_real="$(cd "$boot" && pwd -P)" || return 1
    case "$boot_real/" in
        "$project_real/"*) ;;
        *) echo "WARNING: boot directory escapes project root: $boot" >&2; return 1 ;;
    esac
    project_uid="$(_ci_path_uid "$project_real")" || return 1
    for path in "$boot" "$boot/bin" "$boot/python-env/bin"; do
        [[ -e "$path" ]] || continue
        case "$(cd "$path" && pwd -P)/" in
            "$project_real/"*) ;;
            *) echo "WARNING: boot path escapes project root: $path" >&2; return 1 ;;
        esac
        if [[ "$(_ci_path_uid "$path")" != "$project_uid" ]]; then
            echo "WARNING: boot path owner differs from project owner: $path" >&2
            return 1
        fi
        local mode
        mode="$(_ci_path_mode "$path")" || return 1
        if (( (8#$mode & 2) != 0 )); then
            echo "WARNING: boot path is world-writable: $path" >&2
            return 1
        fi
    done
}

# ci_uv_bin: resolve uv from exactly one source: the CI installation
# boot dir. Tool installs belong to the CI installation (this lib), not
# the consuming project, so resolve the lib's physical location; a
# symlinked fixture lib still finds the real boot dir under the shell
# guard's reset PATH. Single source, hard error when absent.
ci_uv_bin() {
    local _lib_phys
    _lib_phys="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
    local _inst_uv="${_lib_phys}/../$(ci_boot_name)/bin/uv"
    if [[ ! -x "$_inst_uv" ]]; then
        echo "ERROR: uv not found at $_inst_uv; run: make install-boot-tools (in the CI installation)" >&2
        return 1
    fi
    echo "$_inst_uv"
}

# ci_uv_run [args...]: hermetic `uv run python` against CI_PROJECT_ROOT,
# preserving the caller's cwd (relative path args belong to the caller).
ci_uv_run() {
    local _uv _root="${CI_PROJECT_ROOT:-}"
    _uv="$(ci_uv_bin)" || return 1
    if [[ -z "$_root" || ! -f "$_root/pyproject.toml" ]]; then
        ci_fail "ci_uv_run: CI_PROJECT_ROOT/pyproject.toml not found"
        return 1
    fi
    "$_uv" run --project "$_root" --no-sync python "$@"
}

# ci_cargo_bin: resolve cargo from exactly one source: the CI installation
# boot dir. The git guard strips PATH from the child environment, so a hook
# runs with the system default and `command -v cargo` can never succeed there.
# Same single-source rule as ci_uv_bin. Hard error when absent.
ci_cargo_bin() {
    local _lib_phys
    _lib_phys="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
    local _inst_cargo="${_lib_phys}/../$(ci_boot_name)/bin/cargo"
    if [[ ! -x "$_inst_cargo" ]]; then
        echo "ERROR: cargo not found at $_inst_cargo; run: make install-boot-tools (in the CI installation)" >&2
        return 1
    fi
    echo "$_inst_cargo"
}

# ci_cargo_run [args...]: run the CI cargo with the toolchain environment it
# needs. cargo discovers rustc, rustfmt and clippy through PATH, so the boot
# bin is prefixed for this child only, and RUSTUP_HOME names the same
# installation. The caller's PATH is never mutated.
ci_cargo_run() {
    local _cargo _lib_phys _boot _rust
    _cargo="$(ci_cargo_bin)" || return 1
    _lib_phys="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
    _boot="$(dirname "$_cargo")"
    _rust="${_lib_phys}/../$(ci_boot_name)/rust"
    RUSTUP_HOME="$_rust" PATH="${_boot}:$PATH" "$_cargo" "$@"
}
