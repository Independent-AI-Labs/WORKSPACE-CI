import os
import pwd
import socket
import subprocess
from pathlib import Path


def test_ssh_socket_uses_operator_runtime_socket(tmp_path: Path) -> None:
    root = Path(__file__).parents[2]
    lib = root / "scripts" / "deploy-ssh-sock.sh"
    uid = os.getuid()
    runtime = tmp_path / "run"
    sock_dir = runtime / str(uid) / "keyring"
    sock_dir.mkdir(parents=True)
    sock_path = sock_dir / "ssh"
    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    try:
        server.bind(str(sock_path))
        script = tmp_path / "resolve.sh"
        script.write_text(
            f'source "{lib}"\n'
            f'resolve_ssh_sock "{tmp_path / "proc"}" "{runtime}"\n',
            encoding="utf-8",
        )
        env = os.environ.copy()
        env.pop("SSH_AUTH_SOCK", None)
        env["SUDO_USER"] = pwd.getpwuid(uid).pw_name
        result = subprocess.run(
            ["/bin/bash", str(script)],
            capture_output=True,
            text=True,
            env=env,
            check=True,
        )
    finally:
        server.close()
    assert result.stdout.strip() == str(sock_path)
    assert "restored SSH_AUTH_SOCK from user socket" in result.stderr


def test_cleanup_disables_traps_before_mutating_paths() -> None:
    script = (Path(__file__).parents[2] / "scripts/deploy-ci").read_text()
    cleanup = script.split("cleanup() {", 1)[1].split("}\ntrap cleanup", 1)[0]
    assert cleanup.index("trap - EXIT INT TERM") < cleanup.index('if [[ -d "$DEPLOYED"')


def test_remote_verification_is_read_only_root_ls_remote() -> None:
    script = (Path(__file__).parents[2] / "scripts/deploy-ci").read_text()
    # An owner-side remote call always fails: the confined Git identity cannot
    # exec the transport helper (execve EPERM). A fetch additionally has to
    # write FETCH_HEAD and the remote-tracking reflog, which the ownership split
    # assigns to the Git identity, and root cannot O_CREAT those either while
    # .git is sticky and group-writable under fs.protected_regular=2.
    assert '"${owner_git[@]}" -C "$SOURCE_ROOT" fetch' not in script
    assert 'ls-remote origin "refs/heads/$BRANCH"' in script
    assert '"${root_remote_env[@]}" git -C "$SOURCE_ROOT" ls-remote' in script
    # The live tip must still bind the deployable set: a stale local
    # remote-tracking ref is refused with the live tip in the message.
    assert 'rev-parse "origin/$BRANCH"' in script
    assert "is stale" in script
    assert '[[ "$local_upstream" == "$origin_head" ]]' in script


def test_candidate_build_runs_as_source_owner() -> None:
    script = (Path(__file__).parents[2] / "scripts/deploy-ci").read_text()
    # No whole-tree chown of the candidate; owner-writable generated dirs
    # are created with install -d -o/-g so the owner-scoped build inside
    # the candidate namespace can write them.
    assert 'chown -R "$owner" "$CANDIDATE"' not in script
    assert 'install -v -d -o "$owner" -g "$owner_group"' in script
    # The build itself runs through the private mount namespace where the
    # candidate is bind-mounted at /opt/workspace-ci, as the source owner
    # (never as root; root only constructs and publishes).
    assert '"$CANDIDATE_NAMESPACE" "$CANDIDATE" "$owner" "$home"' in script
    build = (Path(__file__).parents[2] / "scripts/build-candidate.sh").read_text()
    for target in ("bootstrap", "install-ci", "check-push"):
        assert f"make -C /opt/workspace-ci {target}" in build


def test_candidate_python_steps_name_their_own_module_path() -> None:
    # run-deploy-ci hands the deployment a rebuilt environment with no
    # PYTHONPATH. The project is not installed into its venv, so every direct
    # `-m ci.*` module call in the deploy path must name the tree it validates.
    # An inherited value pointed at the writable checkout (incident 2026-12-08:
    # the producer gate failed with "No module named 'ci'" once it was gone).
    root = Path(__file__).parents[2]
    build = (root / "scripts/build-candidate.sh").read_text()
    deploy = (root / "scripts/deploy-ci").read_text()
    commands = [
        command
        for script in (build, deploy)
        for command in script.replace("\\\n", " ").splitlines()
        if "-m ci." in command and not command.lstrip().startswith("#")
    ]
    assert len(commands) == 2
    assert all("PYTHONPATH=" in command for command in commands)
    assert any(
        command.startswith("env PYTHONPATH=/opt/workspace-ci ")
        and "ci.check_required_hooks_present" in command
        for command in commands
    )


def test_cleanup_accepts_the_explicit_build_owner() -> None:
    script = (Path(__file__).parents[2] / "scripts/deploy-ci").read_text()
    assert "current_uid -eq 0 || $current_uid -eq $candidate_uid" in script
    main = script.split("trap cleanup EXIT INT TERM", 1)[1]
    owner_index = main.index('candidate_uid=$(id -u "$owner")')
    assert owner_index < main.index("remove_candidate")


def test_preflight_does_not_start_a_nested_shell() -> None:
    makefile = (Path(__file__).parents[2] / "Makefile").read_text()
    assert "$(SHELL) -c" not in makefile


def test_coverage_data_uses_writable_generated_directory() -> None:
    makefile = (Path(__file__).parents[2] / "Makefile").read_text()
    assert 'COVERAGE_FILE="$(CURDIR)/.pytest_cache/.coverage"' in makefile


def test_deploy_installs_root_only_host_podman_entries() -> None:
    script = (Path(__file__).parents[2] / "scripts/deploy-ci").read_text()
    # System podman entries are admin-only: mode 0700 real files installed
    # after publication, never world-executable symlinks, and the deploy
    # fails if the entry point is not root-only.
    assert "ln -sfn" not in script
    assert "install -v -o root -g root -m 0700" in script
    assert "/usr/local/bin/podman" in script
    assert "/usr/local/lib/systemd/user-generators/podman-user-generator" in script
    publish = script.index("attr_root +i")
    entries = script.index("install -v -o root -g root -m 0700", publish)
    containers_install = script.index('"$home/.config/containers/"')
    assert containers_install < entries
    assert 'stat -c %a /usr/local/bin/podman) == 700' in script


def test_bootstrap_podman_never_links_world_exec_system_entries() -> None:
    bootstrap = (Path(__file__).parents[2] / "scripts/bootstrap-podman").read_text()
    assert 'ln -sf "${VENV_DIR}/bin/podman" "${QUADLET_PODMAN_PATH}"' not in bootstrap
    assert 'install -o root -g root -m 0700' in bootstrap
    assert 'chmod 0700 "${QUADLET_PODMAN_PATH}"' in bootstrap


def test_prod_sh_resolves_podman_only_from_sealed_artifact() -> None:
    prod = (Path(__file__).parents[2] / "web/scripts/prod.sh").read_text()
    assert 'PODMAN="$DEPLOYED_CI_ROOT/.boot-linux/bin/podman"' in prod
    assert "resolve_cmd PODMAN podman" not in prod
