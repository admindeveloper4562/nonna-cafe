# Cloud-only engineering protocol

Document version: 0.2.2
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

- GitHub `develop` is canonical at `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; PRs #1–#5 are merged. Active Cloud branch `feature/EMP-002-enrollment-lifecycle` is based on that SHA and publishes source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4`. PR #6 and exact-head CI are pending.
- EMP-002 adds migration 0035 and protected local synthetic PIN setup/login, cooldown, three-session enforcement, manager reset, session revocation, audit and safe reuse of expired never-activated IDs. Focused local tests, lint and TypeScript pass. Staging remains at 34 migrations until PR #6 is integrated.
- The PR #4 staging-secret fix is verified: run `46312995663` passed binding checks and applied migrations 0001–0034 to the isolated Preview. Stable URL `https://staging-nonna.admin-developer4562.workers.dev` returns health 200 and application routes 404. Immutable smoke URL: `https://02a6e009-nonna.admin-developer4562.workers.dev`.
- Current task status reports egress restricted/enforced; allowlisted npm returned 200, harmless unlisted `example.org` was blocked with proxy 403, and GitHub/Cloudflare scoped authentication succeeded without credential output. Setup/preflight/start instructions and the WebKit workaround are reproducible.
- CLOUD-001 remains open only for owner/publisher confirmation of private visibility and exact published setup/start editor values. Keep application development moving independently. Production remains prohibited absent candidate-specific owner approval.
- Exact next task after PR #6 CI and staging migration 0035: implement a dependency-ready CFG-001 settings category on the existing revisioned store, leave unknown restaurant values unset, then continue CFG-002 readiness.

## Historical provenance

This file replaces the former local/cloud synchronization protocol. Earlier local development, qualification and recovery records remain historical evidence in Git and `docs/implementation/EVIDENCE.md`; the local Codex CLI is retired as an active implementation agent. Do not delete or relabel that provenance as Cloud execution.

## Publication safety

Keep credentials, `.env` files, local databases, R2 state, backups, private media and Codex transcripts out of Git. The private recovery bundle remains outside the public repository. Keep `node_modules` and `.local` ignored. Preserve `docs/baseline/0.1.0/` and `docs/baseline/0.2.0/` unchanged and verify both before publication.

The historic PR #4 branch is merged into develop at `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; it contains the preserved employee-session commits and the verified staging workflow fix. The current cloud-only integration branch is `feature/EMP-002-enrollment-lifecycle`, based on that develop SHA, with source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4` and PR #6. Continue the existing protected staging workflow, preserve Git history, and proceed to CFG-001 after EMP-002 hosted/staging verification regardless of the separate CLOUD-001 publisher confirmation.
