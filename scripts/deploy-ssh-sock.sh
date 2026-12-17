#!/bin/bash
# deploy-ssh-sock.sh - locate the operator's ssh-agent socket for deploy-ci.
#
# Sourced by scripts/deploy-ci. NOT a standalone script.
#
# sudo's default env_keep drops SSH_AUTH_SOCK and rewrites HOME to /root, so a
# bare remote call fails with "Permission denied (publickey)". The socket is
# recovered from the /proc ancestor chain, the same mechanism deploy-guard uses,
# so the operator needs no --preserve-env flags.
#
# Ancestor environments hold operator secrets (API tokens, tunnel tokens). Two
# independent controls keep them out of the deployment trace and its log:
#   1. Tracing is off for the whole walk and restored on return.
#   2. No environment text is ever assigned to a variable. One pipeline reads
#      the environment and emits the socket path, nothing else.

# Print the SSH_AUTH_SOCK value held in one NUL-separated environ file.
# Every record is consumed, so the reader never closes the pipe early.
environ_ssh_sock() {
    tr '\0' '\n' < "$1" \
        | awk '!seen && /^SSH_AUTH_SOCK=/ {sub(/^SSH_AUTH_SOCK=/, ""); print; seen = 1}'
}

# resolve_ssh_sock [PROC_ROOT] [RUNTIME_ROOT]
# Prints the socket, or nothing. PROC_ROOT and RUNTIME_ROOT are arguments, never
# environment variables: the caller's environment must not redirect a root walk.
resolve_ssh_sock() {
    local -
    set +x
    local proc_root=${1:-/proc}
    local runtime_root=${2:-/run/user}
    local sock=${SSH_AUTH_SOCK:-}
    # An explicitly supplied socket wins. Walking ancestors past it could
    # replace a working socket with a stale one and fail the remote.
    if [[ -n "$sock" ]]; then
        printf '%s\n' "$sock"
        return 0
    fi
    if [[ -z "${SUDO_USER:-}" ]]; then
        return 0
    fi
    local pid=$$ next hops=0 found_sock=""
    while [[ "$pid" != 1 && "$hops" -lt 32 ]]; do
        [[ -r "$proc_root/$pid/status" ]] || break
        next=$(awk '/^PPid:/ {print $2}' "$proc_root/$pid/status")
        [[ -n "$next" && "$next" != 0 ]] || break
        if [[ -r "$proc_root/$next/environ" ]]; then
            found_sock=$(environ_ssh_sock "$proc_root/$next/environ")
            if [[ -n "$found_sock" ]]; then
                printf 'deploy-ci: restored SSH_AUTH_SOCK from ancestor pid=%s (SUDO_USER=%s)\n' \
                    "$next" "$SUDO_USER" >&2
                printf '%s\n' "$found_sock"
                return 0
            fi
        fi
        pid=$next
        hops=$((hops + 1))
    done
    local uid path path_uid
    if ! uid=$(getent passwd "$SUDO_USER" | awk -F: '{print $3}'); then
        uid=""
    fi
    if [[ "$uid" =~ ^[0-9]+$ ]]; then
        for path in \
            "$runtime_root/$uid/keyring/ssh" \
            "$runtime_root/$uid/gnupg/S.gpg-agent.ssh" \
            "$runtime_root/$uid/ssh-agent.socket"; do
            [[ -S "$path" ]] || continue
            path_uid=$(stat -c %u "$path")
            [[ "$path_uid" == "$uid" ]] || continue
            printf 'deploy-ci: restored SSH_AUTH_SOCK from user socket %s (SUDO_USER=%s)\n' \
                "$path" "$SUDO_USER" >&2
            printf '%s\n' "$path"
            return 0
        done
    fi
    printf 'deploy-ci: WARNING: SUDO_USER=%s but no ancestor SSH_AUTH_SOCK; the remote check will fail with publickey\n' \
        "$SUDO_USER" >&2
}
