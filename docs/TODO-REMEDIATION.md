# Remediation TODO

**Status:** Active
**Rule:** Do not mark an item complete without recorded execution evidence.

Policy and exemption hardening is tracked separately in
`docs/TODO-POLICY-EXEMPTION-REMEDIATION.md`; both ledgers are mandatory for
completion.

## Coverage Gate Orphan (2026-10-10; discovered in gate review)

- [x] Contract written: `REQ-COVERAGE-GATE.md` and `SPEC-COVERAGE-GATE.md`
      define per-repository, config-driven, pre-push coverage enforcement;
      `REQ-SCAFFOLD-CI` FR-SC-8.3a and `SPEC-SCAFFOLD-CI` §8.1 updated; README
      and `RUNBOOK-INTEGRATION.md` corrected.
- [ ] `ci_verify_coverage` (`lib/checks_coverage.sh:6`) is orphaned: defined and
      unit-tested, but referenced by no hook, no Makefile target, and no
      `required_hooks.yaml` entry. Every `min_coverage` value is therefore a
      paper number. Register a mandatory `verify-coverage` pre-push hook.
- [ ] Runner adapters report thresholds without measuring: the `"npm test"*` /
      `node --test` and bare `cargo` branches append no coverage arguments
      (`lib/checks_coverage.sh:94-116`), and the generic branch appends flags
      almost no runner accepts. Make `coverage: true` invalid for
      non-measuring runners per SPEC-COVERAGE-GATE §3-§4.
- [ ] WORKSPACE-CI's own `config/coverage_thresholds.yaml` declares Python
      `unit`/`integration` suites only; the Node workspaces (`web/`,
      `web-components/`, `hitl/web`) are unmeasured and `make check-push`
      hardcodes `--fail-under=90` (`Makefile:354`) instead of reading the
      config. Requires the root-gated config interface (REQ/SPEC-COVERAGE-GATE
      §8).
- [ ] Per-repo data repair: RUST-ZK-* declare pytest in Rust repositories; 10
      repositories with a `tests/` directory have no config; 6 configs exist in
      repositories with no tests. Repos with suites replace their configs;
      repos without are advisory per REQ-COVERAGE-GATE §6.

## Root-Only Hook Installation (2026-08-31; supersedes H5 rationale)

- [x] `reinstall-hooks` non-root branch deleted: it previously generated
      user-owned, mutable hooks; it now refuses non-root invocation with
      exit 1 and a `sudo make install-hooks` diagnostic. Hooks are only
      ever installed root-owned and immutable. There is no user-owned
      hook installation path.
- [x] WORKSPACE-VM `ALLOW_UNLOCKED=1` bypass removed (introduced by
      `07a2c91` as the "H5 fix", which re-created the exact hole it
      claimed to close): umbrella `install`/`install-ci` no longer touch
      hooks; `install-hooks` and `install-hooks-recursive` are root-only
      with no override.
- [x] Consumer contract updated: `templates/Makefile.consumer` `install`
      and `sync` no longer chain `install-hooks`; FR-SC-7.9 added;
      REQ-SCAFFOLD-CI acceptance #6 now asserts non-root refusal.
- [ ] After deploy: run `sudo make install-hooks-recursive` and verify
      `guard reconcile` reports zero immutable-flag warnings in every
      consumer repo; verify a non-root `make install-hooks` refusal in
      one consumer with execution evidence.


## Fail-Open Gate Audit (2026-08-24; full-transcript evidence)

- [x] FO-1 coverage gate: pytest printed `FAIL Required test coverage of
      90% not reached` yet exited 0 (live-verified).       Root cause: the
      workspace-root pytest config runs the suite under xdist
      (`addopts = "-n 1"`, a documented interpreter-isolation
      necessity) and pytest-cov's `--cov-fail-under` exit code does
      not fire in the controller process under xdist. Every prior "green" check-push
      passed with the coverage threshold unenforced. Fix: Makefile
      `_test-push-impl` now enforces the threshold via
      `coverage report --fail-under=90` (coverage's own exit code);
      real unit coverage raised 89.0% -> 91% (8 new tool_catalog
      error-branch tests); `make _test-push-impl` rc=0 with 108 unit,
      100 integration, 91% enforced.
- [x] FO-2 dead-code gate contradiction: catalog said advisory
      ("always exits 0") while the rendered pre-push hook wrapped it
      blocking (`|| { ci_fail; exit 1; }`): unreachable code, gate
      theater. Ruling (operator 2026-08-24): non-failing by design.
      Fix: `advisory: true` in .pre-commit-config.yaml; awk parser and
      generate-hooks emit an rc-capturing wrapper that reports
      findings with ci_info and never exits 1.
- [x] FO-3 boot-layout audit: same contradiction, same ruling, same
      fix (advisory wrapper).
- [x] Blocking wrappers for all other hooks verified unchanged
      fail-closed (unit test asserts the blocking wrapper shape and
      the absence of a fail-closed wrapper for advisory entries).
- [x] Regenerate web/src/data/hook-sources.json after the generator
      change (`make extract-hook-sources`).
- [ ] After deploy: verify the rendered deployed hooks carry the
      advisory wrapper for check-dead-code and check-boot-venv-layout,
      and that an injected nonzero advisory exit is reported but does
      not fail the push (root/podman tier).
- [ ] Consider a periodic differential audit: every gate's printed
      verdict vs its propagated exit code (fail-open scanner), so a
      printed-FAIL/exited-0 divergence is caught by machine, not by
      incident.

## Reviewed-Ancestor Rollback (DECISION-REVIEWED-ANCESTOR-ROLLBACK-2026-08-24)

- [x] Add `REV=<commit>` argument to `scripts/deploy-ci` (--rev /
      --rev= forms); argument validation precedes the root gate so
      refusals are testable unprivileged; unknown arguments, empty REV,
      and missing --from-ansible are refused with clear errors.
- [x] Ancestry constraint: REV must resolve in the source repository
      and pass `git merge-base --is-ancestor` against the fetched
      `origin/main`; anything else is refused.
- [x] Candidate at REV: cloned from the source repository's objects
      and checked out at the resolved REV head; the working checkout
      is never moved. Downstream tree/commit verification keys off the
      resolved head automatically.
- [x] The `HEAD == origin/main` precondition applies to the default
      path only; the REV path validates ancestry instead.
- [x] REV passthrough: Makefile deploy-ci target passes `$(REV)`;
      run-deploy-ci accepts an optional third argument and exports
      `deploy_rev`; the Ansible playbook forwards `--rev` when set
      (ansible-playbook --syntax-check green).
- [x] Per-generation verification preserved: candidate at REV runs that
      revision's own `check-push` in the namespace (no future-baseline
      retrojection; operator ruling 2026-08-24).
- [x] Agent-runnable tests (tests/unit/test_deploy_ci_rev.sh, 7 cases:
      unknown-arg/empty-REV/missing-from-ansible refusals live, parser
      ordering pinned, ancestry enforcement source assertions,
      run-deploy-ci and Makefile passthrough). Suite 115/115.
- [ ] Test (root/podman tier): happy-path deploy of a prior sanctioned
      rev restores healthy gates; subsequent ordinary deploy of fixed
      main supersedes it; functional refusal of a non-ancestor REV.
- [x] SPEC-DEPLOYMENT section 8.1 and RUNBOOK-HOOKS deadlock-recovery
      section document the REV flow and recovery sequence.

## Hook-Entry Integrity (deadlock prevention; 2026-08-24 portable_shell incident)

- [x] Generation-time refusal: `scripts/generate-hooks:43-83` resolves every
      `config/required_hooks.yaml` `entry:` (shell functions against
      `lib/*.sh` definitions; python modules as files/dirs) before rendering
      and exits 1 on any unresolvable entry ("entry integrity" pass).
- [x] Commit-time verification: `ci/check_required_hooks_present.py:344-416`
      (Invariant 4 entries) verifies every catalog entry resolves in the
      sourced lib; runs in source pre-commit and in candidate `check-push`,
      hence also blocks deploy.
- [x] Tests: `tests/unit/hooks/test_check_required_hooks_invariant4.py` (10 cases:
      entry-dropped-but-catalog-kept flagged for shell and python kinds,
      accepted when present, safety coherence).
- [x] Root-cause record: the `a37d062`-era `lib/checks_files.sh` refactor
      dropped `ci_check_portable_shell` while `required_hooks.yaml:118`
      and `.pre-commit-config.yaml` kept it; the `000a754` deploy shipped
      the broken hook; every commit then failed at
      `check-portable-shell`. Function restored in tree 2026-08-24
      (landed with the later commits); deployed copy verified resolved at
      `/opt/workspace-ci/lib/checks_files.sh:323` (2026-09-05 read-only
      check).

## Invariant 4 Extension: Safety-Marked Catalog Fields (done 2026-08-24)

- [x] `ci/check_required_hooks_present.py` `HookEntry` is now strict
      (`extra="forbid"`): a misspelled or silently-renamed catalog
      field is a load-time violation instead of a silently-shrunk
      hook. All observed catalog fields are modeled (`safety`,
      `always_run`, `pass_filenames`, `files`, `files_types`).
- [x] Invariant 4 enforces safety-field coherence: safety hooks must
      be mandatory, and a catalog with no `safety: true` hooks at all
      fails (the wholesale-deletion class that broke the poc tier on
      2026-08-24). Fires with or without a shipping lib (catalog-data
      coherence, not entry resolution).
- [x] Tests: non-mandatory safety hook flagged; empty safety set
      flagged; unknown field rejected; existing fixtures updated to
      carry a coherent baseline safety hook. 27/27 in the module.

## One-Time Deadlock Unblock (operator)

- [x] Superseded: the staged working-tree fix landed through the normal
      guarded flow (subsequent commits and deployments `d956844`/`bc6c0b0`/
      `e005d53`/`0862eca`); the referenced message file
      `/tmp/opencode/pdf-msg.txt` no longer exists and no `/opt`
      hand-patch was required.
- [x] After the fix deploy: `check-portable-shell` verified resolved in
      `/opt/workspace-ci/lib/checks_files.sh:323` (read-only check,
      2026-09-05); commits `d956844`/`bc6c0b0` passed the deployed hook
      chain.

## Capability-Loss Restoration (AUDIT-CAPABILITY-LOSS-2026-08-23 backlog)

- [x] Superseded 2026-09-27: `scripts/rewrite-history` and its test were
      deleted outright (audit decision 3). History is forward-only; the
      operator-context split (`014a524`) is moot.
- [x] Restore `tests/unit/test_bootstrap_rust.py` with
      enter-candidate-namespace lockdown-assertion allowlist (`88587a6`).
- [x] Restore `tests/unit/test_podman_guard.py` unchanged (`3e09957`).
- [x] Restore `tests/unit/test_deploy_ci.py` reconciled to the
      namespace-runner build architecture (present in tree; the former
      "blocked on the one-time unblock" state is resolved).
- [x] Restore `tests/integration/test_dependency_checker_integration.py`
      (present in tree).
- [x] Restore `scripts/cleanup-precommit` as a documented operator-only
      tool plus its traps test (`tests/unit/test_cleanup_precommit.sh`;
      GATEWAY consumer was removed with the `clean-precommit` target).
- [x] Restore the scaffold-ci subsystem (`scripts/scaffold-ci`,
      `lib/scaffold_lib.sh`, `lib/scaffold_analyze.sh`) deleted in
      `f7422dc`; all three present in tree (worktree carries the
      HITL-terminology updates to `lib/scaffold_analyze.sh`); consumer
      scaffolding vacuum was filled by the stale `../CI` clone when
      GATEWAY's config was regenerated 2026-08-22.
- [x] Write `docs/audits/AUDIT-CAPABILITY-LOSS-2026-08-23.md`: systematic
      old `projects/CI` vs new tree differential; every divergence
      classified superseded / dead-reference / dropped-capability
      (F-1 through F-4 plus pattern summary and open items).
- [x] Root-cause record: the history rewriter's guard bypass (PATH prepend
      to real git) was doubly defeated as agent (shell-guard PATH
      normalization; `git.original` 0700 root); documented operator-only in
      `docs/audits/AUDIT-CAPABILITY-LOSS-2026-08-23.md`. The tool was
      deleted 2026-09-27 (audit decision 3).

## Pre-Commit Index-Snapshot Semantics (2026-08-24 finding)

- [x] `ci_check_unstaged` fails explicitly with instructions when nothing
      was pre-staged; retry succeeds by design (`000a754`; proven against
      stock git 2.43, 30/30 scratch trials with real git).
- [x] AGENTS.md §8 documents the one deliberate retry; §9 documents the
      auto-stage as a safety net.
- [ ] Verify the deployed `000a754`+ artifact shows the explicit
      pre-stage failure message (observed once live; keep as evidence).

## Immediate Safety

- [x] Remove the pre-existing `gw-clean` target and every `compose down -v` path.
- [x] Remove the invalid `gw-reset-clickhouse` target and per-container removal tasks.
- [x] Ensure `res/scripts/repair-clickhouse-tmp-merges.sh` is absent from both index and worktree.
- [x] Verify no Gateway command can delete all named volumes.
- [x] Do not run `gw-clean`, Compose `down -v`, `podman volume rm docker_clickhouse-data`, or direct ClickHouse filesystem deletion.
- [ ] Reconcile the partially changed live Gateway state: service stopped, APISIX container absent, ClickHouse volume still present.
- [ ] Independently review every proposed live mutation before execution.

## Destructive-Path Audit

- [ ] Inventory every command in WORKSPACE-GATEWAY that can delete containers, volumes, tables, databases, users, or host state.
- [x] Inventory every command in WORKSPACE-CI that can delete containers, volumes, tables, databases, users, or host state (`docs/audits/AUDIT-CI-DESTRUCTIVE-PATHS-2026-08-21.md`).
- [ ] Inventory every command in WORKSPACE-GUARD that can delete containers, volumes, tables, databases, users, or host state.
- [x] Distinguish bounded temporary-file cleanup from persistent-data destruction (WORKSPACE-CI scoped; see the 2026-08-21 CI destructive-path audit).
- [ ] Remove unneeded persistent-data destruction mechanisms.
- [x] Remove Gateway whole-volume clean and ClickHouse-volume reset mechanisms.
- [x] Remove Guard state-purge and operator reset implementations from executable source.
- [ ] Remove stale `purge-guard-state` policy-manifest and generated-data entries through guarded policy editing.
- [ ] Review Guard uninstall paths separately from removed state-purge paths.
- [ ] Review history-rewrite execution and backup-ref behavior.
- [ ] Review bootstrap replacement cleanup to ensure it cannot target persistent runtime data.
- [ ] Require exact object scope and explicit confirmation for every justified destructive operation.
- [ ] Add tests proving protected persistent data cannot be deleted through ordinary lifecycle targets.
- [ ] Document the final destructive-operation inventory and ownership boundaries.

## ClickHouse Investigation

- [x] Map UUID `9f22ffe3-5d3d-49d6-833a-d9ddaa44f23a` to `system.metric_log`.
- [x] Determine that the table contains ClickHouse internal metrics history, not application data.
- [x] Record its `MergeTree` engine, monthly partitioning, and index-granularity setting; no TTL is present.
- [ ] Classify inode consumers as active parts, inactive parts, detached parts, mutation output, temporary inserts, or temporary merges.
- [x] Identify `system.metric_log` merge cleanup as the inode-exhaustion mechanism.
- [x] Attribute the inode growth to 10,699 `delete_tmp_tmp_merge_*` and 3,667 `tmp_merge_*` directory trees, commonly containing about 3,800 objects each.
- [x] Verify ClickHouse process state before recovery and confirm only ClickHouse is running afterward.
- [x] Start ClickHouse with ingestion disabled and allow ClickHouse-owned temporary-directory cleanup to complete.
- [x] Research ClickHouse recovery semantics identifying `tmp_` and `delete_tmp_` as startup-cleaned MergeTree temporary directories.
- [x] Add source configuration disabling `metric_log` and `asynchronous_metric_log` before recovery startup.
- [ ] Design a data-preserving recovery procedure.
- [ ] Prove the recovery procedure against an isolated copy or representative fixture.
- [ ] Obtain independent review before any ClickHouse data-directory mutation.
- [ ] Execute only an approved data-preserving recovery.
- [x] Verify application tables attach, query, and retain nonzero row counts after recovery.
- [x] Verify 54,234,547 free inodes are available for concurrent CI candidate construction.
- [ ] Record and monitor post-recovery inode usage through the full Gateway observation window.

## ClickHouse Prevention

- [ ] Review the proposed `parts_to_delay_insert` values.
- [ ] Review the proposed `parts_to_throw_insert` values.
- [ ] Review the proposed inactive-part limits.
- [x] Add `max_parts_in_total = 5000` to created and existing application tables.
- [x] Ensure settings apply to existing tables through idempotent `ALTER TABLE ... MODIFY SETTING` statements.
- [x] Verify all four application-table settings through running `system.tables.create_table_query`.
- [ ] Verify Vector batches request logs at the intended size and interval.
- [ ] Verify APISIX usage writes use functioning asynchronous inserts.
- [ ] Audit retry behavior for duplicate or unbounded inserts.
- [ ] Audit mutation scripts for retry loops and repeated failed mutations.
- [ ] Monitor active and inactive parts by table and partition.
- [ ] Monitor mutation failures, merge queue age, delayed inserts, rejected inserts, and asynchronous-insert queues.
- [ ] Resume ingestion only after ClickHouse remains stable during an observation window.

## CI Provisioner

- [x] Correct namespace and verifier helpers to resolve from the writable checkout.
- [x] Verify current `origin/main` does not contain or need the new repair helpers.
- [ ] Independently review the checkout-owned helper correction.
- [ ] Confirm no other repair-critical deployment code resolves through the candidate.
- [ ] Ensure the candidate contains only exact reviewed `origin/main` artifact input.
- [ ] Verify the current artifact is never read or executed before publication.
- [ ] Verify the private namespace exposes only the physical candidate at `/opt/workspace-ci`.
- [ ] Verify the host namespace retains its existing `/opt/workspace-ci` view during construction.
- [ ] Verify all generated runtime metadata uses `/opt/workspace-ci`.
- [ ] Reject candidate-path references without rewriting files or symlinks.
- [ ] Verify candidate and destination are on the same filesystem.
- [ ] Implement measured byte and inode capacity preflight.
- [ ] Derive capacity thresholds from a successful complete candidate build.
- [ ] Verify first installation uses atomic rename.
- [ ] Verify replacement uses atomic directory exchange.
- [ ] Fix post-publication cleanup so the displaced artifact is removed after every later failure.
- [ ] Verify no candidate or displaced tree remains after success or failure.
- [ ] Verify failure before publication leaves the current artifact untouched.
- [ ] Verify failure after publication leaves the new artifact current without rollback.

## CI Python Runtime

- [ ] Build `.venv` through logical `/opt/workspace-ci`.
- [ ] Verify `.venv/bin/python` resolves to an existing final-path interpreter.
- [ ] Verify `pyvenv.cfg` contains no candidate path.
- [ ] Verify all generated Python entrypoint shebangs contain no candidate path.
- [ ] Execute required imports inside the candidate namespace.
- [ ] Execute the published interpreter after atomic publication.
- [ ] Execute the runtime again after immutable sealing.

## CI Podman Runtime

- [ ] Prevent candidate construction from mutating live `~/.config/containers`.
- [x] Isolate candidate construction under private `HOME=/mnt/user` and bind its container configuration path directly to candidate storage.
- [ ] Prove in the root namespace test that writes through `$HOME/.config/containers` land in the candidate and leave the live home unchanged.
- [ ] Stage `containers.conf` and `registries.conf` inside the candidate.
- [ ] Ensure staged configuration contains only `/opt/workspace-ci` helper paths.
- [ ] Install user Podman configuration only after successful publication.
- [ ] Define failure behavior for post-publication user-configuration installation.
- [ ] Verify `podman`, `real-podman`, `conmon`, `crun`, `netavark`, and `aardvark-dns`.
- [ ] Verify Podman can list containers and networks after deployment.
- [ ] Verify no Podman configuration references `/opt/.workspace-ci.candidate`.
- [ ] Verify no Podman configuration references `projects/CI`.

## Protected Hooks

- [x] Stop `scripts/generate-hooks` from emitting direct `.venv/bin/python`.
- [x] Generate Python checks through deployed `uv` with explicit project and `--no-sync`.
- [x] Update hook-generator tests for the corrected invocation.
- [x] Update generated hook-source documentation and data (`bc6c0b0`, regenerated `web/src/data/hook-sources.json`).
- [x] Verify every protected pre-commit command after publication (commits `d956844`/`bc6c0b0` passed the full deployed hook chain against `/opt/workspace-ci`).
- [x] Verify commit-message hooks (observed failing closed on a missing body, then passing with one; coauthored/history checks exercised by the commit-msg hook suite).
- [x] Verify every protected pre-push command (push of `d956844` ran the full pre-push quality gate, blocked-pattern history scan, dead-code analysis, and offline OSV scan; all green).
- [ ] Verify hooks fail closed when `/opt/workspace-ci` is absent or unverifiable.
- [ ] Verify hook installation failure does not modify or unseal the artifact.
- [ ] Verify hook installation succeeds after the bootstrap deployment.

## CI Acceptance

- [ ] Test first installation with no deployed artifact.
- [ ] Test replacement of a healthy artifact.
- [ ] Test replacement of an unusable artifact.
- [ ] Test candidate-bound absolute symlink rejection.
- [ ] Test candidate-bound `pyvenv.cfg` rejection.
- [ ] Test candidate-bound shebang rejection.
- [ ] Test a runtime that works before rename but fails after rename.
- [ ] Test dangling symlink rejection after publication.
- [ ] Test every generated hook command after publication.
- [ ] Test execution after immutable sealing.
- [ ] Test pre-publication failure isolation.
- [ ] Test post-publication failure cleanup.
- [ ] Test host mount-namespace isolation.
- [ ] Run the root-only namespace integration test rather than reporting it skipped.
- [x] Run Ansible syntax validation.
- [x] Run focused Python deployment tests: 8 passed, 1 root-only case skipped.
- [x] Re-run the complete `make check-push` gate after the latest scanner, verifier, namespace, and deployment changes; exit 0 with 107 shell unit tests, 582/360/229/12 pytest suites, and all e2e integration tests passing (2026-08-20).
- [ ] Keep implementation status non-compliant until the live Linux acceptance run passes.

## CI Bootstrap Deployment

- [x] Recover enough inodes for candidate construction without deleting committed ClickHouse data; 54,234,547 free inodes were recorded before the deployment run.
- [x] Inventory deployment-path interpreter execution: eight `/usr/bin/python3` calls and two deployed-`uv` Python checks are currently reachable.
- [x] Remove system Python from `remove_candidate` immutable-attribute clearing in `scripts/deploy-ci`; replaced by native `seal_tree`/`attr_root` `chattr` operations, zero interpreter calls remain in `scripts/deploy-ci`.
- [x] Remove system Python from cleanup-time deployed-root resealing in `scripts/deploy-ci`; replaced by native `attr_root +i`.
- [x] Remove system Python from candidate-path metadata verification in `scripts/deploy-ci`; replaced by native `verify_candidate_paths` shell function (`grep -rlF`, `find -printf`).
- [x] Remove system Python from candidate descendant sealing in `scripts/deploy-ci`; replaced by native `seal_tree`.
- [x] Remove system Python from candidate-root unsealing in `scripts/deploy-ci`; replaced by native `attr_root -i`.
- [x] Remove system Python from deployed-root unsealing before atomic exchange in `scripts/deploy-ci`; replaced by native `attr_root -i` plus `mv -T` rename publication (same-filesystem rename is an allowed publication form).
- [x] Remove system Python from atomic directory exchange in `scripts/deploy-ci`; replaced by two `mv -T` renames with guarded previous-artifact removal.
- [x] Remove system Python from final deployed-root sealing in `scripts/deploy-ci`; replaced by native `attr_root +i`.
- [x] Preserve the two deployed-`uv --project /opt/workspace-ci --no-sync python`
      runtime checks as hermetic final-artifact verification (present at
      `scripts/deploy-ci:218` and `res/ansible/deploy-ci.yml:70`).
- [x] Identify why banned-word scanning missed system Python: blanket `python3?` exceptions cover all `.sh`/`.py` files and all `scripts/` paths.
- [x] Remove blanket `python3?` exceptions for `.sh`, `.py`, and `scripts/`
      from banned-word policy (2026-09-05 grep evidence: every remaining
      `python3?`-family entry is an anchored exact single-file exemption
      (4 universal + 5 project) plus the rule definition itself at
      `config/banned_words.yaml:985`; no extension-wide, `lib/`, `tests/`,
      or `scripts/` entry remains).
- [x] Replace blanket Python exceptions with exact path-scoped exceptions
      only for justified language detection, documentation, generated data,
      and bootstrap layout assertions (exact files: REQ/TODO/audit docs,
      `web/Containerfile$`, `AGENTS.md`, scaffold test, CodeEditor.tsx,
      boot-layout checker files; the stale in-file comment above the old
      block at `config/banned_words.yaml:128-131` is superseded by the
      single-cut replacement).
- [ ] Complete the authoritative scanner and exemption items in `docs/TODO-POLICY-EXEMPTION-REMEDIATION.md`; do not duplicate their completion state here.
- [x] Add a policy-integrity test that rejects extension-wide or directory-wide exceptions for the deprecated-Python category (`tests/unit/test_policy_integrity.py`, 13 tests, wired as mandatory `check-policy-integrity` hook in `d956844`). Correction 2026-09-05: the hook is wired in `.pre-commit-config.yaml` but still NOT registered in root-owned `config/required_hooks.yaml`; registration is the remaining root-only piece tracked in TODO-POLICY-EXEMPTION-REMEDIATION P0 item 18.
- [ ] Edit root-owned banned-word policy only through the guarded YAML interface and regenerate scanner documentation data.
- [x] Enable native Bash execution tracing in `scripts/deploy-ci` so commands appear when executed.
- [x] Keep deployment stdout and stderr directed to the actively tailed per-run log.
- [x] Remove custom `START`, `DONE`, periodic-counter, spinner, timer, and delayed-output mechanisms from the provisioning design.
- [x] Keep Make command echoing enabled and prohibit `@` suppression on deployment recipes.
- [x] Run `scripts/build-candidate.sh` Make invocations without silent flags so targets and commands appear when executed.
- [ ] Use native verbose modes for silent filesystem operations where they provide useful bounded output.
- [ ] Do not enable per-file output for recursive operations when it would emit an unbounded line for every artifact; expose the exact command when execution begins instead.
- [x] Remove the per-descendant `lsattr | awk | grep` immutable verification loop.
- [x] Delete the proposed Python immutable verifier and its Python tests.
- [x] Prohibit Python and other language runtimes from immutable descendant verification.
- [x] Create a native `find -print0` immutable-verification inventory that supports spaces, newlines, and other valid path bytes.
- [x] Measure the immutable-verification total with existing native tools before worker execution.
- [x] Verify immutable attributes with native `xargs -0` and batched `lsattr` calls.
- [x] Aggregate validation and progress with native `awk` under shell `pipefail`.
- [x] Add bounded `xargs -P` read-only verification parallelism with default four workers and `CI_DEPLOY_VERIFY_JOBS` override.
- [ ] Keep recursive ownership, mode mutation, and `chattr` mutation on native batched serial traversal until measurements justify parallel writes.
- [x] Replace per-path xtrace output with one real completed/total progress status owned by the bulk verifier.
- [x] Print individual paths only when immutable verification fails for those paths.
- [x] Fail deployment on a mutable path, malformed `lsattr` result, pipeline failure, or `xargs` worker failure.
- [x] Add tests for spaces, newlines, mutable descendants, worker failure, completed/total progress, final summary, and suppression of per-path success output; 105 shell unit tests pass.
- [ ] Measure serial and bounded-parallel immutable verification on the complete candidate and record elapsed time and worker count.
- [x] Keep Ansible task transitions visible through its normal callback output.
- [x] Tail the deployment log until Ansible exits and the final deployment log line has been emitted; focused wrapper test observes `final line` on success and failure.
- [x] Preserve Ansible's exact exit status through `scripts/run-deploy-ci`; focused wrapper test verifies status 17.
- [x] Terminate the Ansible child process when the operator wrapper is interrupted.
- [x] Remove the invalid `/dev/tty` dependency from Ansible module execution.
- [x] Run every playbook under the guarded `/bin/sh` (HG-07): each play sets `ansible_shell_executable: ''` (no nested shell wrap, `inline-shell`), every `ansible.builtin.shell` task sets `args.executable: /bin/sh` (direct exec), and `ansible_shell_type: guarded_sh` (`res/ansible/shell_plugins/guarded_sh.py`) keeps temp-dir cleanup output instead of appending `> /dev/null 2>&1` (`suppress-null`). Enforced by `tests/unit/test_ansible_guard_safe.py`; verified with agent-run `make wiki-tunnel-status`.
- [ ] Re-run `sudo make deploy-ci` on the host after the guarded-shell playbook fix.
- [x] Remove every direct `bash.real` invocation from candidate namespace construction.
- [x] Preserve the shell guard's required root-owned mode-`0700` backing shell without invoking it directly from provisioning.
- [ ] Execute the root-only namespace test proving the candidate owner cannot execute `bash.real` and the host artifact view is unchanged.
- [x] Make `scripts/bootstrap-podman` honor `CONTAINERS_CONF_DIR`, create it, write both required configuration files, and verify both are nonempty before returning.
- [x] Verify candidate `containers.conf` and `registries.conf` immediately after bootstrap and again before candidate validation completes.
- [x] Extend `ci/verify_candidate_paths.py` to reject missing Podman configuration and candidate-path references in those files before publication.
- [ ] Add focused tests for Podman configuration generation in an explicit destination directory.
- [x] Add focused tests for missing and candidate-bound Podman configuration rejection; 26 focused tests pass with the silent-output catalog.
- [x] Add focused tests proving the deployment wrapper emits the final log line, preserves Ansible's exit status, retains failed-run diagnostics, terminates interrupted execution, and removes interrupted temporary logs.
- [x] Extend silent-output detection to reject delayed Ansible `register` plus `debug` replay while accepting a command that writes to an actively tailed log sink.
- [x] Add positive detector fixtures for actively tailed log sinks.
- [x] Add negative detector coverage for delayed debug replay and remove nominal stream-variable exemptions.
- [x] Run shell syntax checks, Ansible syntax validation, focused tests, banned-pattern checks, silent-output checks, module-size checks, and `make check-push`; the 2026-08-21 push of `d956844` passed the complete gate after the res/ansible output-surfacing rewrite.
- [ ] Diagnose and correct the failed candidate Podman configuration production independently of provisioning-output remediation.
- [x] Fail candidate construction before ownership changes, sealing, or publication when either required Podman configuration file is absent.
- [x] Replace shell-guard-blocked inline candidate build code with an explicit reviewed `.sh` provisioner script.
- [x] Replace shell-guard-blocked inline namespace setup with an explicit reviewed `.sh` provisioner script.
- [ ] Run `make deploy-ci` through the established root-owned execution path using the corrected writable provisioner.
- [ ] Rebuild current `origin/main` through logical `/opt/workspace-ci`.
- [ ] Verify the deployed commit remains exact current `origin/main`.
- [ ] Verify rebuilt Python, Podman, and hooks are functional.
- [ ] Verify ownership, modes, immutable attributes, and candidate cleanup.
- [x] Use repaired hooks to commit and push the permanent CI remediation (`d956844` and `bc6c0b0` pushed through the deployed pre-commit/pre-push gate).
- [ ] Redeploy the new exact `origin/main`.
- [ ] Repeat complete final-path and hook verification.

## Gateway Provisioning

- [x] Remove the invalid reset lifecycle implementation.
- [x] Remove the pre-existing all-volume clean lifecycle implementation.
- [ ] Keep Compose as the sole owner of Gateway container dependency ordering.
- [x] Ensure teardown operations preserve every named volume.
- [ ] Resolve CI tooling only through `/opt/workspace-ci`.
- [ ] Remove all runtime `projects/CI` references.
- [ ] Remove all runtime candidate-path references.
- [ ] Review Gateway Makefile changes mixed with earlier shell-guard work.
- [ ] Validate `res/ansible/compose.yml`.
- [ ] Validate `res/ansible/dev.yml`.
- [ ] Ensure status tasks use the selected absolute Podman runtime rather than bare `podman`.
- [ ] Ensure Compose commands receive the selected Podman path consistently.
- [ ] Ensure the systemd unit is regenerated only through Ansible.
- [ ] Ensure no deployed unit or Podman configuration is manually edited.

## Gateway Startup

- [ ] Define a recovery/start mode that starts ClickHouse without Vector or APISIX ingestion.
- [ ] Verify ClickHouse health and schema before starting writers.
- [ ] Start Vector only after ClickHouse acceptance.
- [ ] Start APISIX only after Vector and ClickHouse acceptance.
- [ ] Start and verify OpenBao, Prometheus, Grafana, and etcd.
- [ ] Ensure systemd cannot report successful startup while Compose is wedged.
- [ ] Ensure all required containers exist before reporting success.
- [ ] Ensure all required containers are running before reporting success.
- [ ] Add bounded startup and health timeouts.
- [ ] Verify failed startup exits nonzero and leaves an observable failure state.

## Gateway Deployment

- [ ] Review Gateway OAuth and plugin changes separately from incident-recovery changes.
- [ ] Review ClickHouse batching and schema changes.
- [ ] Run focused shell, Lua, config, and Ansible tests.
- [ ] Run the complete Gateway validation gate.
- [ ] Commit and push Gateway changes through repaired hooks.
- [ ] Run `make gw-deploy`.
- [ ] Recreate the missing APISIX container through Compose.
- [ ] Verify the generated user systemd unit references `/opt/workspace-ci`.
- [ ] Verify the complete stack starts through the user systemd unit.
- [ ] Run `make gw-status`.
- [ ] Run `make gw-verify`.
- [ ] Run the full Gateway test suite against the running stack.

## Consumer Config Provenance (added 2026-08-25)

- [x] Commit the scaffold-ci REL_CI absolute-path fix (`06b5511`); had
      been authored 2026-08-24 but left uncommitted, so the first
      GATEWAY regeneration from the restored scaffold-ci emitted
      relative `../../../../../opt/workspace-ci` entries (functional,
      provenance violation per SPEC-DEPLOYMENT section 7).
- [ ] Redeploy so `/opt` scaffold-ci embeds absolute paths; GATEWAY
      then regenerates `.pre-commit-config.yaml` (tracked in GATEWAY
      TODO P3.2).
- [ ] Root `make install-hooks` in GATEWAY: `.git/hooks/*` still source
      `../CI` from the 2026-08-22 stale install; until reinstalled, any
      GATEWAY commit runs the stale-clone hooks. Verify `+i` restored
      on exactly three hooks and zero `../CI` refs in `.git/hooks/*`
      after (GATEWAY TODO P3.7).
- [x] `.gitleaksignore` investigation (GATEWAY TODO P3.4), resolved
      2026-08-27:
      1. Wrapper drift ruled out: `checks_secrets.sh` is byte-identical
         across the source tree, `/opt`, and the stale `../CI` tree.
      2. Ignore-propagation defect ruled out: the wrapper allowlists
         git-ignored paths via its generated config in BOTH binary
         versions; the real wrapper run in GATEWAY passes with AND
         without `.gitleaksignore`, under both 8.21.2 and 8.30.1.
         `.env` has been gitignored since the initial GATEWAY commit.
      3. `.gitleaksignore` is inert under the wrapper (never read) and
         unnecessary (allowlist covers the gitignored `.env`); it only
         affects direct gitleaks invocations. Keep-or-remove is a
         GATEWAY-side decision for the parallel session.
      4. Real defect found instead: the source tree's
         `.boot-linux/bin/gitleaks` is 8.21.2, BELOW the pinned
         minimum 8.22.0 (res/dependency-pins.yaml; deployed correctly
         at 8.30.1). With `useDefault = true` the rule set is embedded
         in the binary, so version skew = rule drift: the plausible
         source of the historical `.env` findings asymmetry (the
         fingerprints name `generic-api-key`, a default rule).
         Remediation: `sudo make install-gitleaks` (binary is
         root-owned; bootstrap verified checksum-true against the
         pin). Gate-gap candidate: nothing verifies the installed
         boot-dir tool versions against the pin minimums.
- [x] Ledger the WORKSPACE-GUARD yaml-edit splice defect: cannot append
      to indentless block sequences (discovered 2026-08-25 against
      `policy_integrity_baseline.yaml`; splice inserts at key-indent+2
      and its verification re-parse fails). Tracked as WORKSPACE-GUARD
      issue; our generator now emits indented sequences.
      RESOLVED 2026-09-06 as tool-enforced (generator discipline alone
      already failed once against the v5 policy flip):
      `workspace-yaml-edit` gained `check` (unprivileged syntax +
      schema + shape preflight) and `format` (audited, verified,
      idempotent reindent), every mutating intent now refuses
      indentless targets with a specific error before any transform
      (SPEC-YAML-EDIT §3.7, operator ruling 2026-09-06), and the
      compiled-in schemas for banned/silent exception files follow the
      v5 entry shape. Guard tests 88/88.
- [ ] Stale `../CI` tree disposition (operator decision): unreferenced
      by anything live since the GATEWAY regeneration; reconcile or
      remove.
- [ ] Extend the deployed hook-drift check to reject consumer configs
      whose embedded CI path differs from the deployed root (also
      GATEWAY TODO P3.2).

## Gateway Live Verification

- [ ] Verify APISIX public and Admin endpoints.
- [ ] Verify ClickHouse HTTP and native endpoints.
- [ ] Verify Vector ingestion and ClickHouse sink health.
- [ ] Verify OpenBao health and unsealed state.
- [ ] Verify etcd health.
- [ ] Verify Prometheus readiness and scraping.
- [ ] Verify Grafana health and provisioned dashboards.
- [ ] Verify provider synchronization.
- [ ] Verify schema migrations.
- [ ] Verify no repeated merge or mutation failure.
- [ ] Verify no missing-helper or stale-path error.
- [ ] Verify no foreground Compose process remains wedged.
- [ ] Verify inode use remains bounded after traffic resumes.

## WORKSPACE-GUARD

- [ ] Review and commit the explicit `WORKSPACE_GUARD_ROOT` bootstrap change.
- [ ] Validate regenerated script-source data.
- [ ] Delete `config/system-deps.yaml.rep` only through the guarded YAML deletion interface with its reviewed digest.
- [ ] Investigate and safely clean leaked `hp-*` test accounts.
- [ ] Fix `tests/shell/17-host-provision-sudo.bats` cleanup so failed tests cannot leak users.
- [ ] Re-run Guard Rust and shell validation.
- [ ] Re-run protected integration checks after CI deployment.

## Documentation

- [ ] Independently review the remediation audit for unsupported claims.
- [ ] Correct the earlier deployment audit's claim that dirty-worktree tolerance alone resolves the commit deadlock.
- [ ] Align requirements, specification, decision record, runbook, and implementation.
- [ ] Document the writable-provisioner bootstrap boundary explicitly.
- [ ] Document Podman configuration publication behavior.
- [ ] Document post-publication cleanup behavior.
- [ ] Document data-preserving ClickHouse recovery only after it is proven.
- [ ] Remove reset and volume-deletion instructions.
- [ ] Record exact acceptance evidence and skipped cases.
- [ ] Do not mark implementation compliant until all mandatory live cases pass.

## Completion

- [ ] Every item above is either complete with evidence or explicitly rejected with rationale.
- [ ] WORKSPACE-CI is deployed from exact reviewed upstream and passes live acceptance.
- [ ] WORKSPACE-GATEWAY is deployed through established lifecycle mechanisms and passes live acceptance.
- [ ] ClickHouse committed data is preserved and inode use is stable.
- [ ] No ordinary target can destroy persistent Gateway volumes.
