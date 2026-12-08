#!/usr/bin/env bash
# Unit tests for scripts/deploy-ssh-sock.sh: the /proc ancestor walk that
# recovers the operator's ssh-agent socket for scripts/deploy-ci.
#
# The walk reads ancestor environments, which hold operator secrets. deploy-ci
# runs under `set -x` and its trace is written to a retained log, so the walk
# must emit the socket path and nothing else (incident 2026-12-08: the trace
# printed every ancestor environment, API and tunnel tokens included).

echo "=== deploy-ci SSH socket tests ==="

_SOCK_LIB="$PROJECT_DIR/scripts/deploy-ssh-sock.sh"
_SOCK_CANARY="ancestor-env-canary"

# Build a fake /proc: this shell -> pid 4242 -> pid 1. Pid 4242 carries the
# canary, and SSH_AUTH_SOCK when a socket path is given.
_fake_proc() {
    local root="$1" sock="${2:-}"
    mkdir -p "$root/$$" "$root/4242"
    printf 'Name:\tbash\nPPid:\t4242\n' > "$root/$$/status"
    printf 'Name:\tsudo\nPPid:\t1\n' > "$root/4242/status"
    printf 'HOME=/root\0CLOUDFLARE_API_TOKEN=%s\0' "$_SOCK_CANARY" > "$root/4242/environ"
    if [[ -n "$sock" ]]; then
        printf 'SSH_AUTH_SOCK=%s\0' "$sock" >> "$root/4242/environ"
    fi
    printf 'TUNNEL_TOKEN=%s\0' "$_SOCK_CANARY" >> "$root/4242/environ"
}

# Run the walk exactly as deploy-ci does: traced, inside a command substitution.
# Prints the resolved socket; the trace and messages go to $TEST_TMP/trace.
_traced_resolve() {
    (
        # shellcheck source=scripts/deploy-ssh-sock.sh
        source "$_SOCK_LIB" || exit 1
        set -x
        sock=$(resolve_ssh_sock "$1")
        set +x
        printf '%s\n' "$sock"
    ) 2> "$TEST_TMP/trace"
}

test_ssh_sock_restored_from_ancestor() {
    _fake_proc "$TEST_TMP/proc" /run/user/1001/agent.sock
    local out
    out="$(unset SSH_AUTH_SOCK; SUDO_USER=operator _traced_resolve "$TEST_TMP/proc")"
    _assert_eq "/run/user/1001/agent.sock" "$out" "socket from ancestor environ" || return 1
    grep -q "restored SSH_AUTH_SOCK from ancestor pid=4242" "$TEST_TMP/trace" \
        || { echo "restoration message missing"; return 1; }
}

test_ssh_sock_trace_never_shows_ancestor_environment() {
    _fake_proc "$TEST_TMP/proc" /run/user/1001/agent.sock
    local out
    out="$(unset SSH_AUTH_SOCK; SUDO_USER=operator _traced_resolve "$TEST_TMP/proc")"
    [[ -s "$TEST_TMP/trace" ]] || { echo "trace is empty; tracing was not active"; return 1; }
    if grep -q "$_SOCK_CANARY" "$TEST_TMP/trace"; then
        echo "ancestor environment leaked into the trace:"
        cat "$TEST_TMP/trace"
        return 1
    fi
    if [[ "$out" == *"$_SOCK_CANARY"* ]]; then
        echo "ancestor environment leaked into the output: $out"
        return 1
    fi
}

test_ssh_sock_trace_clean_when_no_socket_found() {
    # The failing deploy walked every ancestor without finding a socket; that
    # is the path that printed the most environment text.
    _fake_proc "$TEST_TMP/proc"
    local out
    out="$(unset SSH_AUTH_SOCK; SUDO_USER=operator _traced_resolve "$TEST_TMP/proc")"
    _assert_eq "" "$out" "no socket resolved" || return 1
    grep -q "no ancestor SSH_AUTH_SOCK" "$TEST_TMP/trace" \
        || { echo "missing-socket warning absent"; return 1; }
    if grep -q "$_SOCK_CANARY" "$TEST_TMP/trace"; then
        echo "ancestor environment leaked into the trace:"
        cat "$TEST_TMP/trace"
        return 1
    fi
}

test_ssh_sock_tracing_restored_after_walk() {
    _fake_proc "$TEST_TMP/proc" /run/user/1001/agent.sock
    (
        # shellcheck source=scripts/deploy-ssh-sock.sh
        source "$_SOCK_LIB" || exit 1
        unset SSH_AUTH_SOCK
        export SUDO_USER=operator
        set -x
        resolve_ssh_sock "$TEST_TMP/proc" > "$TEST_TMP/sock.out"
        : tracing-still-on-marker
    ) 2> "$TEST_TMP/trace"
    grep -q "tracing-still-on-marker" "$TEST_TMP/trace" \
        || { echo "tracing was not restored after the walk"; return 1; }
    _assert_eq "/run/user/1001/agent.sock" "$(<"$TEST_TMP/sock.out")" "socket still resolved"
}

test_ssh_sock_explicit_socket_wins() {
    _fake_proc "$TEST_TMP/proc" /run/user/1001/stale.sock
    local out
    out="$(SSH_AUTH_SOCK=/run/explicit.sock SUDO_USER=operator _traced_resolve "$TEST_TMP/proc")"
    _assert_eq "/run/explicit.sock" "$out" "explicit socket"
}

test_ssh_sock_no_walk_without_sudo_user() {
    _fake_proc "$TEST_TMP/proc" /run/user/1001/agent.sock
    local out
    out="$(unset SSH_AUTH_SOCK SUDO_USER; _traced_resolve "$TEST_TMP/proc")"
    _assert_eq "" "$out" "no walk without SUDO_USER"
}

test_ssh_sock_proc_root_is_not_environment_selectable() {
    # A root /proc walk must not be redirectable by the caller's environment.
    if grep -q 'CI_PROC_ROOT' "$_SOCK_LIB" "$PROJECT_DIR/scripts/deploy-ci"; then
        echo "the /proc root must be an argument, not an environment variable"
        return 1
    fi
}

test_deploy_ci_never_stores_environment_text() {
    local deploy="$PROJECT_DIR/scripts/deploy-ci"
    grep -q 'source "\$SSH_SOCK_LIB"' "$deploy" \
        || { echo "deploy-ci must source the socket helper"; return 1; }
    # deploy-ci is traced end to end: it must not read an environ file itself.
    if grep -q '/environ' "$deploy"; then
        echo "deploy-ci must not read /proc environ under tracing"
        return 1
    fi
    # The helper never assigns environment text: one pipeline, socket path out.
    if grep -Eq '=\$\(tr .*environ' "$_SOCK_LIB"; then
        echo "the helper must not capture a whole environ file into a variable"
        return 1
    fi
}

_run_test "deploy-ci SSH: socket restored from ancestor" test_ssh_sock_restored_from_ancestor
_run_test "deploy-ci SSH: trace never shows ancestor environment" test_ssh_sock_trace_never_shows_ancestor_environment
_run_test "deploy-ci SSH: trace clean when no socket found" test_ssh_sock_trace_clean_when_no_socket_found
_run_test "deploy-ci SSH: tracing restored after the walk" test_ssh_sock_tracing_restored_after_walk
_run_test "deploy-ci SSH: explicit socket wins" test_ssh_sock_explicit_socket_wins
_run_test "deploy-ci SSH: no walk without SUDO_USER" test_ssh_sock_no_walk_without_sudo_user
_run_test "deploy-ci SSH: /proc root is not environment-selectable" test_ssh_sock_proc_root_is_not_environment_selectable
_run_test "deploy-ci SSH: deploy-ci never stores environment text" test_deploy_ci_never_stores_environment_text
