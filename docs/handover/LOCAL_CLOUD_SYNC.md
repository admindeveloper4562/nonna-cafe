# Cloud-only engineering protocol

Document version: 0.2.1
Updated: 2026-11-30

## Authority

- Codex Cloud is the sole active engineering environment. Do not require a local Codex CLI agent or access to the owner's Linux PC.
- GitHub `develop` is the canonical integrated source. Cloud task workspaces are working copies; persist every completed slice to a feature branch and reviewed PR.
- At the start of every task, fetch `origin`, inspect latest `develop`, list open PRs, read `AGENTS.md`, `STATUS.md`, `TASKS.md`, `docs/implementation/tasks.json`, blockers and this protocol.
- Assign each task one active Cloud implementation owner. Keep one owner for shared schemas, contracts and migration numbering. Delegate only non-overlapping independent work.
- Never rewrite published history or force-push. Preserve existing commit IDs where possible and use a fast-forward/expected-head update.
- Keep production and main isolated. Staging work is authorized only through the `staging` GitHub Environment, restricted to reviewed `develop` merges.

## Task claim

Record each active claim in the task registry with its task ID, status, Cloud branch, base develop SHA, assigned Cloud agent, affected modules, reserved migration number (or none), implementation evidence, latest commit, and remaining acceptance criteria. Use existing task IDs and preserve the acceptance text and historic evidence.

## Session and publication sequence

1. Fetch and inspect current refs/PRs, then verify the worktree and task ownership.
2. Continue existing partial implementations; inspect migrations and schema before reserving the next migration. Never recreate merged functionality.
3. Implement a focused slice on a feature branch from current `develop` and use synthetic data.
4. Run focused checks for changed behavior. Run integrated qualification at meaningful boundaries or when CI/release policy requires it.
5. Update the task registry, evidence, blockers, `STATUS.md`, `TASKS.md`, and this handover before publication.
6. Review the full diff for credentials, customer data, private media, local databases, private cache files, and workstation-only paths.
7. Commit and push without force, then create/update the existing PR. Verify exact-head CI and required review status.
8. Merge only under existing authorization, then record exact develop SHA, hosted checks, staging result, migration state, Worker Preview URL and health/404 smoke.
9. Production deployment remains prohibited without explicit candidate-specific owner approval.

## Current checkpoint — 2026-11-30

- Latest integrated develop: `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`; PRs #1, #2, #3 and #5 are merged.
- PR #4 remains the existing cloud handover PR. Its prior head `bf72aa185da61ab3d3c869f2f674f5a2322f049d` passed quality run 46278903436 and frozen-baseline run 46278903466. This task is integrating the unpublished exact employee-session commits, focused session-boundary tests and the corrected reusable staging secrets mapping into that PR.
- Existing employee-session commits `52e97496367bc24e3669a057c79ec5c14db5d758` and `45086d6e656d1cf2f12c74c6036bcd3a5feb9f20` are preserved in the local Git graph and must be published as ancestors, not recreated.
- Focused test commit `393a7f1f45d2f3608760c74e9621e5b0d8a6470d` adds synthetic coverage for the absolute and idle session bounds and activity refresh; four auth unit tests, targeted ESLint and TypeScript pass. Commit `51c15984410c7b419085a7a7c84503600a2f1cda` isolates WebKit apt state and suppresses host apt cleanup hooks; the helper replay and one WebKit smoke passed.
- The prior staging run 46276632626 stopped before writes: both credential environment entries resolved empty. The called workflow had no required `workflow_call.secrets`; its caller did not explicitly map the staging credentials. This task adds named forwarding and a presence-only guard, retaining `environment: staging`. Post-fix hosted deployment is still required to verify the repair.
- Fresh read-only inventory confirmed `nonna-db-staging` and its configured ID, all 34 migrations pending, and the three configured staging R2 buckets. No `nonna` Worker script or Preview URL exists. Wrangler 4.168.0 supports the configured `wrangler preview` command. No remote writes occurred.
- The active task's egress is `restricted` and `enforced`: `registry.npmjs.org` returned 200 without credentials and an unlisted `example.org` CONNECT was denied by the proxy with 403. GitHub identity and Cloudflare account-scoped D1/Worker/R2 reads succeeded without printing credentials. Publisher-side owner-private visibility and exact setup/start editor values remain unverified.
- RMS-01/EMP-002 remains partial. Continue synthetic PIN enrollment, lockout, concurrent-session and recovery requirements, then CFG-001/CFG-002. No competing migration is reserved by the current session-control slice.

## Historical provenance

This file replaces the former local/cloud synchronization protocol. Earlier local development, qualification and recovery records remain historical evidence in Git and `docs/implementation/EVIDENCE.md`; the local Codex CLI is retired as an active implementation agent. Do not delete or relabel that provenance as Cloud execution.

## Publication safety

Keep credentials, `.env` files, local databases, R2 state, backups, private media and Codex transcripts out of Git. The private recovery bundle remains outside the public repository. Keep `node_modules` and `.local` ignored. Preserve `docs/baseline/0.1.0/` and `docs/baseline/0.2.0/` unchanged and verify both before publication.

The existing PR #4 branch remains the only integration branch for this cloud handover. Its candidate is based on latest develop `daa16f8f99abd68d42791b0ea27f4adb8ad97d82` and retains the exact employee-session commits. Publish and update it without force-push, wait for exact-head CI, then merge using a history-preserving merge commit. After the protected staging Preview attempt, begin the next dependency-ready RMS slice, EMP-002, even if publisher-side environment confirmation remains open.
