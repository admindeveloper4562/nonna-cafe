# Cloud-only engineering protocol

Document version: 0.2.6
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

- GitHub `develop` is canonical at `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`; PRs #1–#8 are merged. PR #8 exact-head engineering/frozen-spec runs `46331756043`/`46331756050`, post-merge engineering/staging run `46332270295`, and frozen-spec run `46332270185` passed. EMP-002 and staging migration 0035 are integrated.
- Active Cloud branch `feature/CFG-002-verification-evidence` is based on that develop SHA. Source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` adds owner-only, revision-scoped preparation-station verification using existing `audit_events`; stale revisions are rejected and repeat verification is idempotent. TypeScript, targeted ESLint, readiness unit test, Chromium settings workflow and production build passed; no migration was added. PR #9 is open. At published snapshot `4e20b57dbb821c1f08811ebd3120d8cbffe46670`, frozen-spec passed and engineering checks were in progress; this documentation update triggers new exact-head checks.
- Develop staging run `46332270295` passed binding checks, migration/deploy and the immutable health 200/application 404 smoke. Staging migrations 0001–0035 are applied with none pending. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`. Direct `workers.dev` access from the current task is blocked by restricted egress; the successful workflow smoke verifies the live Preview.
- Current task egress is restricted/enforced; allowlisted npm returned 200, harmless unlisted `example.org` was blocked by proxy CONNECT with HTTP 403, and `gh api user --jq .login` plus `wrangler whoami` authenticated without credential output. Setup/preflight/start and the WebKit workaround remain reproducible; no system packages were installed. Production remains untouched.
- CLOUD-001 remains open only for publisher confirmation of owner-private visibility and exact setup/start editor values. Keep development moving independently. Production remains prohibited absent candidate-specific owner approval.
- Exact next task: continue the next dependency-ready v0.2.0 CMS category using synthetic data, existing role/revision rules and unset unknown facts; keep health-only staging until application-side security is qualified.

## Historical provenance

This file replaces the former local/cloud synchronization protocol. Earlier local development, qualification and recovery records remain historical evidence in Git and `docs/implementation/EVIDENCE.md`; the local Codex CLI is retired as an active implementation agent. Do not delete or relabel that provenance as Cloud execution.

## Publication safety

Keep credentials, `.env` files, local databases, R2 state, backups, private media and Codex transcripts out of Git. The private recovery bundle remains outside the public repository. Keep `node_modules` and `.local` ignored. Preserve `docs/baseline/0.1.0/` and `docs/baseline/0.2.0/` unchanged and verify both before publication.

PR #4 remains part of develop's preserved history and contains the employee-session commits and verified staging-secret workflow fix. PRs #6–#8 are merged; current feature branch `feature/CFG-002-verification-evidence` is based on develop `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. Continue the existing protected staging workflow, preserve Git history, and proceed through CFG-001/CFG-002 regardless of the separate CLOUD-001 publisher confirmation.
