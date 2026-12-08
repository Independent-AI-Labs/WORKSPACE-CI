#!/usr/bin/env bash
set -euo pipefail

# No fixture identity: the git guard blocks `git config user.*` and
# supplies the committer itself.

root=$(mktemp -d)
work=$(mktemp -d)
trap 'rm -rf "$root" "$work"' EXIT
mkdir -p "$root/res/ansible"
: > "$root/res/ansible/deploy-ci.yml"
git -C "$root" init -q

# The wrapper rebuilds the environment before ansible runs, so the fake takes
# its settings from files beside itself, never from variables. The shell guard
# runs a script body through /proc/self/fd and names the real path itself.
fake="$work/ansible-playbook"
cat > "$fake" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
self="${BASH_SOURCE[0]:-$0}"
case "$self" in /proc/self/fd/*) self="${SHG_SCRIPT_PATH:-$self}" ;; esac
state=$(dirname "$self")
for arg in "$@"; do
    case "$arg" in deploy_output=*) log=${arg#deploy_output=} ;; esac
done
printf '%s\n' "$log" > "$state/log.path"
env > "$state/env.dump"
printf 'first line\n' >> "$log"
printf 'final line\n' >> "$log"
if [[ -s $state/exit-code ]]; then
    exit "$(<"$state/exit-code")"
fi
EOF
chmod +x "$fake"
git -C "$root" add -A
git -C "$root" commit -q -m "test fixture"

# Happy path, invoked the way the Makefile invokes it: secrets exported, a
# checkout PYTHONPATH, and a caller-controlled directory first on PATH.
planted="$work/planted"
mkdir -p "$planted"
cat > "$planted/git" <<'EOF'
#!/usr/bin/env bash
self="${BASH_SOURCE[0]:-$0}"
case "$self" in /proc/self/fd/*) self="${SHG_SCRIPT_PATH:-$self}" ;; esac
: > "$(dirname "$self")/ran"
exec /usr/bin/git "$@"
EOF
chmod +x "$planted/git"
canary=deploy-env-canary
output=$(CLOUDFLARE_API_TOKEN=$canary TUNNEL_TOKEN=$canary \
    PYTHONPATH="$work/checkout-pythonpath" PATH="$planted:$PATH" \
    SUDO_USER=operator CI_DEPLOY_VERIFY_JOBS=2 \
    scripts/run-deploy-ci "$root" "$fake")
[[ $output == *"first line"* ]]
[[ $output == *"final line"* ]]

# The wrapper resolves its own tools on the pinned PATH, not the caller's.
[[ ! -e $planted/ran ]]

# Ansible receives a rebuilt environment: no exported secret, no checkout
# PYTHONPATH, the pinned PATH, and only the allowlisted names.
env_dump=$'\n'$(<"$work/env.dump")$'\n'
[[ $env_dump != *"$canary"* ]]
[[ $env_dump != *$'\nCLOUDFLARE_API_TOKEN='* ]]
[[ $env_dump != *$'\nTUNNEL_TOKEN='* ]]
[[ $env_dump != *$'\nPYTHONPATH='* ]]
[[ $env_dump != *"$planted"* ]]
[[ $env_dump == *$'\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin\n'* ]]
[[ $env_dump == *$'\nSUDO_USER=operator\n'* ]]
[[ $env_dump == *$'\nCI_DEPLOY_VERIFY_JOBS=2\n'* ]]

printf '17\n' > "$work/exit-code"
set +e
failure_output=$(scripts/run-deploy-ci "$root" "$fake")
status=$?
set -e
rm -f "$work/exit-code"
[[ $status -eq 17 ]]
[[ $failure_output == *"final line"* ]]
failed_log=$(<"$work/log.path")
[[ -s $failed_log ]]
rm -f "$failed_log" "$work/log.path"

pid_file="$work/child.pid"
log_file="$work/log.path"
cat > "$fake" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
self="${BASH_SOURCE[0]:-$0}"
case "$self" in /proc/self/fd/*) self="${SHG_SCRIPT_PATH:-$self}" ;; esac
state=$(dirname "$self")
for arg in "$@"; do
    case "$arg" in deploy_output=*) log=${arg#deploy_output=} ;; esac
done
printf '%s\n' "$BASHPID" > "$state/child.pid"
printf '%s\n' "$log" > "$state/log.path"
printf 'running\n' >> "$log"
sleep 30
EOF
chmod +x "$fake"

scripts/run-deploy-ci "$root" "$fake" > "$work/interrupted.out" &
wrapper_pid=$!
for _ in {1..100}; do
    [[ -s $pid_file && -s $log_file ]] && break
    sleep 0.01
done
[[ -s $pid_file && -s $log_file ]]
child_pid=$(<"$pid_file")
deployment_log=$(<"$log_file")
kill -TERM "$wrapper_pid"
set +e
wait "$wrapper_pid"
status=$?
set -e
[[ $status -ne 0 ]]
[[ ! -d /proc/$child_pid ]]
[[ ! -e $deployment_log ]]

dirty_root="$work/dirty"
mkdir -p "$dirty_root/res/ansible"
: > "$dirty_root/res/ansible/deploy-ci.yml"
git -C "$dirty_root" init -q
git -C "$dirty_root" add -A
git -C "$dirty_root" commit -q -m "clean fixture"
printf '# untracked change\n' >> "$dirty_root/res/ansible/deploy-ci.yml"
set +e
dirty_output=$(scripts/run-deploy-ci "$dirty_root" "$fake" 2>&1)
dirty_status=$?
set -e
[[ $dirty_status -eq 1 ]]
[[ $dirty_output == *"refusing root deploy"* ]]
