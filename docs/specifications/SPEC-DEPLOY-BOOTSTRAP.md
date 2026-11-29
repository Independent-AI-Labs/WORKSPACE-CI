# SPEC-DEPLOY-BOOTSTRAP: Root-Owned Deploy Trust Anchor

Status: **PROPOSED, not implemented.** Operator-approved for design only
(2026-11-28). Closes CI-01-BOOTSTRAP, the remaining CRITICAL gap in
[AUDIT-HARDENING-2026-11-15](../audits/AUDIT-HARDENING-2026-11-15.md).

Companion: [SPEC-DEPLOYMENT](SPEC-DEPLOYMENT.md) sections 2 and 3.

## 1. The bootstrap circularity

`make deploy-ci` runs `scripts/run-deploy-ci` from the agent-writable checkout
as root. That script holds the dirty-worktree refusal, but it is itself
agent-writable. A modified copy can skip its own check. Any verification placed
only in the checkout has already executed before it can verify itself.

The current mitigation (sealed ansible binary, sealed `lock-repo`, dirty-tree
refusal) narrows the surface but does not close it. SPEC-DEPLOYMENT 3 states
that dirty content is ignored because the candidate is cloned from the reviewed
upstream identity. That is true for the *candidate*; it is not true for the
*entrypoint*, which runs before the clone exists.

## 2. Trust anchor

A root-owned launcher holds the verification policy and is the only code that
runs before verification.

Requirements:

1. Path under a root-owned directory chain, `root:root`, mode `0755`,
   `chattr +i`. Same discipline as `/etc/workspace-guard/exempt-projects.yaml`.
2. The launcher never sources, imports, or executes anything from the writable
   checkout before verification completes.
3. The launcher's own policy (path list, pinned remote, allowed ref, ignore
   policy) is root-owned and immutable. Policy in the checkout is
   attacker-controlled and grants nothing.
4. Later versions may ship inside the sealed CI artifact. The **first**
   installation is an operator action from a reviewed known-good copy.

## 3. TOCTOU-safe verification (the critical control)

Hash-then-exec over checkout paths is decorative: the agent can swap content
between the hash and the exec. The launcher shall instead:

1. Create a root-owned staging directory under `/opt`, mode `0700`.
2. Copy each security-critical path into staging, refusing symlinks and
   non-regular files (`lstat`, `O_NOFOLLOW`).
3. Hash the **staged copy**, not the checkout path.
4. Compare against the blob hash from the resolved `origin/main` commit
   (`git rev-parse <commit>:<path>`), not against the worktree.
5. Execute the **staged copy**. The checkout is never executed.

Security-critical paths, at minimum:

- `scripts/run-deploy-ci`, `scripts/deploy-ci`
- `res/ansible/deploy-ci.yml` and every candidate namespace script
- `scripts/verify-immutable*`, `scripts/lock-repo`
- hook generation scripts, `lib/checks.sh`
- the policy catalogs

A path absent from the resolved commit is a refusal, not a skip.

## 4. Pinned remote

`remote.origin.url` lives in agent-writable config. If the agent controls the
remote, they control what `origin/main` means, and the `HEAD == origin/main`
comparison is meaningless.

The launcher shall pin the remote URL in root-owned policy and fetch that URL
explicitly, never the checkout's configured remote. A mismatch between the
pinned URL and the checkout remote is a refusal.

## 5. Clean-tree check

`.gitignore` is agent-writable, so an agent can shape which files appear
untracked. The launcher shall:

1. Compute dirtiness with a root-owned ignore policy, not the checkout's.
2. Refuse tracked, staged, and untracked changes.
3. Treat ignored-file semantics as policy input, never as checkout input.

This is a deliberate availability tradeoff: any untracked file blocks deploy.
An agent can therefore deny deploys by creating files. That is accepted:
denial is recoverable by the operator, root code execution is not.

## 6. Root network operations

The fetch runs as root against the pinned remote. This is a privileged network
operation and shall:

1. Use the sealed root-owned Git, never a checkout symlink.
2. Use the pinned URL only, with no credential helper from the checkout.
3. Fail the deployment on any fetch error. Never continue past a fetch error.
4. Write objects only into the root-owned staging clone, never into the
   agent-writable checkout's object store.

## 7. First installation

The first launcher cannot be verified by the mechanism it introduces. It is
installed by the operator from a reviewed copy, with the exact path, ownership,
mode, immutable attribute, and a SHA-256 recorded in the deployment evidence.
This is a human trust step and is documented as such, not as a verified one.

## 8. Rollback

A prior sanctioned generation remains deployable via
`make deploy-ci REV=<commit>` where `REV` is a committed ancestor of
`origin/main`, verified at deploy time
(DECISION-REVIEWED-ANCESTOR-ROLLBACK-2026-08-24). The launcher applies the same
staging and hash verification to the ancestor tree. Rollback never falls back
to unsealed source-tree gates.

## 9. Acceptance gates

All run as root in a disposable QEMU guest. Never on the host.

| Gate | Asserts |
|------|---------|
| B1 | Modified uncommitted `scripts/run-deploy-ci` is refused before execution |
| B2 | Modified uncommitted `res/ansible/deploy-ci.yml` is refused |
| B3 | Content swapped between hash and exec does not run (staged copy executes) |
| B4 | A symlink in a security-critical path is refused, never followed |
| B5 | Checkout `remote.origin.url` differing from the pinned URL is refused |
| B6 | Untracked file shaped by an agent-writable `.gitignore` still blocks deploy |
| B7 | A path absent from the resolved commit is refused, not skipped |
| B8 | Fetch failure aborts the deployment; no continuation past the error |
| B9 | Launcher and policy are `root:root`, immutable, root-owned parent chain |
| B10 | `lock-repo` uses the same launcher and checks |

B3 is the gate that distinguishes this design from the existing mitigation.
Without it the launcher adds false confidence.

## 10. Attack surfaces introduced

Recorded so the design is reviewed against its own cost, not only its benefit.

| ID | Surface | Control |
|----|---------|---------|
| T1 | TOCTOU between hash and exec | stage, hash the copy, exec the copy (3) |
| T2 | Launcher becomes a single root trust anchor | root-owned, immutable, verified parent chain (2) |
| T3 | Root `git fetch` against a remote | sealed Git, pinned URL, fail closed (6) |
| T4 | `origin/main` defined by agent-writable remote config | pinned remote policy (4) |
| T5 | `.gitignore` shapes the clean-tree result | root-owned ignore policy (5) |
| T6 | Policy located in the checkout | root-owned immutable policy (2.3) |
| T7 | First install is unverifiable by code | operator review + recorded digest (7) |
| T8 | Deploy denial of service via untracked files | accepted; operator-recoverable (5) |

## 11. Implementation status

| Item | Status |
|------|--------|
| This specification | Proposed; operator-approved for design only |
| Root-owned launcher | Not implemented |
| Staging + hash verification | Not implemented |
| Pinned remote policy | Not implemented |
| Root-owned ignore policy | Not implemented |
| QEMU gates B1..B10 | Not built |
| First-install operator procedure | Not written |

No claim of completion is made. CI-01-BOOTSTRAP remains OPEN until B1..B10 pass
in a guest and the operator installs the first launcher.