#!/usr/bin/env bash
# ci_resolve_tool_path and resolve-cloudflared.sh tests.
# Sourced by run_tests_unit.sh; test_helpers.sh is already loaded.

test_resolve_tool_path_walks_up() {
    _setup_tmpdir
    local _ws="$TEST_TMP/workspace"
    local _ci="$TEST_TMP/workspace/projects/WORKSPACE-CI"
    local _boot="$TEST_TMP/workspace/.boot-linux/bin"
    mkdir -p "$_boot" "$_ci/nested/deep"
    printf '#!/bin/sh\necho fake-cloudflared\n' > "$_boot/cloudflared"
    chmod +x "$_boot/cloudflared"

    _source_lib
    local _resolved
    _resolved="$(ci_resolve_tool_path "$_ci/nested/deep" cloudflared)"
    _teardown_tmpdir

    if [[ "$_resolved" != "$_boot/cloudflared" ]]; then
        echo "  expected $_boot/cloudflared, got $_resolved"
        return 1
    fi
    return 0
}

test_resolve_boot_path_inherits_owned_project_boot() {
    _setup_tmpdir
    local _consumer="$TEST_TMP/workspace/consumer"
    local _provider="$TEST_TMP/workspace/provider"
    mkdir -p "$_consumer" "$_provider/.boot-linux/bin"
    cat > "$_consumer/moon.yml" <<EOF
project:
  inherited_boot_dirs:
    - '$_provider'
EOF
    _source_lib
    local _resolved
    _resolved="$(ci_resolve_boot_path "$_consumer")"
    _teardown_tmpdir
    [[ "$_resolved" == *"$_provider/.boot-linux/bin"* ]]
}

test_resolve_boot_path_rejects_symlink_escape() {
    _setup_tmpdir
    local _consumer="$TEST_TMP/workspace/consumer"
    local _provider="$TEST_TMP/workspace/provider"
    local _external="$TEST_TMP/external"
    mkdir -p "$_consumer" "$_provider" "$_external/bin"
    ln -s "$_external" "$_provider/.boot-linux"
    cat > "$_consumer/moon.yml" <<EOF
project:
  inherited_boot_dirs:
    - '$_provider'
EOF
    _source_lib
    local _resolved
    _resolved="$(ci_resolve_boot_path "$_consumer")"
    _teardown_tmpdir
    [[ "$_resolved" != *"$_provider/.boot-linux/bin"* ]]
}

test_resolve_cloudflared_honors_env() {
    _setup_tmpdir
    local _bin="$TEST_TMP/fake-cloudflared"
    printf '#!/bin/sh\necho ok\n' > "$_bin"
    chmod +x "$_bin"

    # Source in a subshell, not `bash script`: the shell guard scrubs
    # non-allowlisted env on every exec, so CLOUDFLARED_BIN can only
    # reach the script within a single process (sourcing or same-shell
    # export). This mirrors the operator contract under a live guard.
    local _out
    _out="$(CLOUDFLARED_BIN="$_bin"; source "$PROJECT_DIR/scripts/resolve-cloudflared.sh")"
    _teardown_tmpdir

    if [[ "$_out" != "$_bin" ]]; then
        echo "  expected $_bin, got $_out"
        return 1
    fi
    return 0
}

test_resolve_cloudflared_script_walks_up() {
    _setup_tmpdir
    local _ws="$TEST_TMP/workspace"
    local _ci="$TEST_TMP/workspace/projects/WORKSPACE-CI"
    local _boot="$TEST_TMP/workspace/.boot-linux/bin"
    mkdir -p "$_boot" "$_ci"
    printf '#!/bin/sh\necho ok\n' > "$_boot/cloudflared"
    chmod +x "$_boot/cloudflared"
    ln -s "$PROJECT_DIR/lib" "$_ci/lib"
    ln -s "$PROJECT_DIR/scripts" "$_ci/scripts"

    # Sourced (see honors_env): CI_PROJECT_ROOT would not survive the
    # guard's env scrub across a `bash script` exec either.
    local _out
    _out="$(unset CLOUDFLARED_BIN; CI_PROJECT_ROOT="$_ci"; source "$_ci/scripts/resolve-cloudflared.sh")"
    _teardown_tmpdir

    if [[ "$_out" != "$_boot/cloudflared" ]]; then
        echo "  expected $_boot/cloudflared, got $_out"
        return 1
    fi
    return 0
}

test_cargo_bin_ignores_path() {
    _setup_tmpdir
    local _fake="$TEST_TMP/fakebin"
    mkdir -p "$_fake"
    printf '#!/bin/sh\necho fake-cargo\n' > "$_fake/cargo"
    chmod +x "$_fake/cargo"
    _source_lib
    local _resolved
    _resolved="$(PATH="$_fake:/bin:/usr/bin" ci_cargo_bin)"
    _teardown_tmpdir
    if [[ "$_resolved" == "$_fake/cargo" ]]; then
        echo "  resolver must not consult PATH; got the planted fake"
        return 1
    fi
    [[ "$_resolved" == *"/.boot-linux/bin/cargo" && -x "$_resolved" ]]
}

test_cargo_run_works_with_stripped_path() {
    # The git guard strips PATH, so a hook runs with /bin:/usr/bin only.
    # cargo must still resolve, and still discover clippy/rustfmt via the
    # boot bin prefixed for the child.
    _source_lib
    local _out
    _out="$(PATH=/bin:/usr/bin ci_cargo_run --version)" || return 1
    [[ "$_out" == cargo* ]]
}

echo ""
echo "=== resolve tool path tests ==="

_RESOLVE_OUT="$(mktemp)"
_RESOLVE_ERR="$(mktemp)"

for t in test_resolve_tool_path_walks_up \
         test_resolve_boot_path_inherits_owned_project_boot \
         test_resolve_boot_path_rejects_symlink_escape \
         test_resolve_cloudflared_honors_env \
         test_resolve_cloudflared_script_walks_up \
         test_cargo_bin_ignores_path \
         test_cargo_run_works_with_stripped_path; do
    _TESTS_RUN=$((_TESTS_RUN + 1))
    _rc=0
    "$t" > "$_RESOLVE_OUT" 2>"$_RESOLVE_ERR" || _rc=$?
    if [[ $_rc -eq 0 ]]; then
        _TESTS_PASSED=$((_TESTS_PASSED + 1))
        echo -e "  \033[32mPASS\033[0m  $t"
    else
        _TESTS_FAILED=$((_TESTS_FAILED + 1))
        _FAILURES+=("$t")
        echo -e "  \033[31mFAIL\033[0m  $t"
        sed 's/^/    | /' "$_RESOLVE_OUT"
        sed 's/^/    | /' "$_RESOLVE_ERR"
    fi
done

rm -f "$_RESOLVE_OUT" "$_RESOLVE_ERR"
