# PROJECT NONNA cloud-to-local handover

Updated: 2026-11-30

## Operating authority

The owner has returned application implementation to local Codex. LOCAL is active and local Codex is the sole active implementation authority. Codex Cloud is paused as a preserved standby environment. Keep NONNA-Development, its network policy, configured credentials, setup/start scripts, GitHub workflows and the existing Cloudflare staging resources available for a later return.

GitHub `develop` remains the canonical integrated source. Preserve history and use non-force pushes and reviewed PRs.

## Repository checkpoint

- Repository: `https://github.com/admindeveloper4562/nonna-cafe`
- Latest integrated develop before the current task: `0519c05ef0c59044954d520c6199b33ac61e0ca2`
- Previously merged PRs: #1–#9. PR #10 is the current business-profile readiness candidate and must be updated below after creation/integration.
- Current feature branch: `feature/CFG-001-opening-hours-readiness`
- Current source head before task documentation commit: `45219835d19a4894460910ac16707d8f1d614641`
- PR #10 review status, final head and merge SHA: pending publication and hosted CI.
- Do not reset to old branch/SHA values from earlier handover files; fetch and inspect GitHub before local work.

## Current task completed in source

CFG-001/CFG-002 profile readiness is implemented in two focused commits:

1. `02a12330b979f6f53469abed7ef8ba9bdb4282c2` connects opening-hours completeness to existing profile readiness. Readiness requires a name and explicit open/closed status for each weekday. Unknown weekdays stay unknown.
2. `45219835d19a4894460910ac16707d8f1d614641` adds owner-only revision-scoped profile verification in the existing settings/audit model. Incomplete and stale drafts reject; repeated verification returns the persisted time; publication retains the timestamp.

Existing revisions, contracts and `audit_events` are reused. No migration is added. No restaurant hours, name, provider secrets or other actual business facts are introduced. The branch is ready for PR #10; exact-head hosted CI and merge remain the current cloud task. No further implementation task is started in Cloud.

## Task registry and milestone state

- Registry: 97 unique task IDs; 71 complete, 14 in progress and 12 not started.
- EMP-002 is complete on develop and staging. RMS-01 remains partial/in progress because broader role-capability, lifecycle and milestone acceptance plus independent production security/MFA gates remain.
- CFG-001/CFG-002 remain partial/in progress. The current profile-readiness slice is implemented; remaining ordinary CMS categories, validation states and complete iPad acceptance remain.
- Application version: 0.1.0, unreleased. Effective specification: 0.2.0. Target milestone: 0.10.0, not qualified.

## Migrations and staging

- Repository and staging inventory: 35 additive migrations, 0001–0035. Migration 0035 is `0035_employee_pin_auth.sql`. Current profile-readiness changes add no migration.
- Existing Cloudflare resources remain: one Worker `nonna`, isolated health-only Preview `staging`, `nonna-db-staging`, and staging media/private/backup R2 buckets. Production D1/R2 remain untouched.
- Actual Preview URL: `https://staging-nonna.admin-developer4562.workers.dev`.
- PR #9 post-merge Actions run `46337179907` passed quality, synthetic recovery and staging qualification/deployment. It reported no pending migrations and passed `GET /healthz` HTTP 200 plus application-route HTTP 404 smoke.
- Do not provision new resources, expose the application through staging, or deploy production.

## Test evidence

Current branch checks recorded before publication:

- `npm run typecheck` — passed.
- Targeted ESLint for changed contracts, client, module, CMS and test files — passed.
- `npx vitest run tests/unit/configuration-readiness.test.ts` — 1 test passed.
- `env -u CI npx playwright test --project=chromium tests/e2e/settings.spec.ts` — 1 Chromium test passed.
- `npm run verify:specifications` — passed (12 frozen v0.1.0 and 14 sanitized v0.2.0 documents).
- `npm run build` — passed.
- Exact PR #10 hosted CI is pending until the final branch head is pushed.

Preserved historical evidence: 56 unit tests; 35 Playwright tests across Chromium, Firefox and WebKit; 23 migrations; four R2 objects restored byte-for-byte; lint, TypeScript and application build. PR #9's newer hosted qualification passed 65 unit tests, 46 Playwright tests, and local synthetic recovery for 35 migrations, eight hashed backups and four restored R2 objects. The full suite was not repeated for the current slice.

## Cloud acceptance and remaining blockers

- Fresh NONNA-Development status: connected/current, restricted/enforced egress, package-manager preset and required secret/variable bindings ready.
- Credential-free request to allowed `registry.npmjs.org`: HTTP 200. Harmless unlisted `example.org`: proxy CONNECT rejected with HTTP 403; no credentials were sent.
- GitHub identity and project Wrangler 4.168.0 authentication passed without printing credentials.
- Reusable setup/start guidance and the WebKit library workaround are documented and have been exercised. The owner reports owner-private visibility; runtime tools cannot inspect the exact published setup/start editor values.
- CLOUD-001 remains open until those exact values are confirmed. This does not block local work.
- Production deployment is prohibited without candidate-specific owner approval. Independent staging security, owner/legal privacy, production MFA, provider backup/recovery and physical iPad acceptance remain separate gates.

## Local resume instructions

1. Fetch and inspect the current canonical branch and PR state:
   `git fetch origin --prune`, then inspect `origin/develop` and PR #10.
2. Use the latest merged `develop` after PR #10 integration. If the PR is still open, inspect its exact head and CI before beginning new work.
3. Use Node 24 and npm 11.19.1 from `.nvmrc` and `package.json`; install with `npm ci`.
4. Verify the immutable specs with `npm run verify:specifications`.
5. Start with the next unfinished existing acceptance condition below; preserve current schemas and synthetic-only records.

## Exact next local task (not started)

- Task ID: CFG-001, with CFG-002 readiness coverage.
- Scope: connect `zones-tables-dining` readiness to the existing zone/table sources.
- Dependencies: effective specification 0.2.0; existing CFG-001 settings/revision foundation; existing zone/table modules and contracts.
- Expected affected areas: `src/modules/business-settings.ts` and its business-settings module tests; the existing zone/table API and contracts; `apps/admin/src/ConfigurationManagement.tsx`; focused unit/E2E settings tests. Confirm exact file paths after inspecting the latest merged develop rather than creating parallel modules.
- Acceptance: derive readiness from the actual persisted synthetic zone/table sources; use optimistic revision/authorization rules already in place; leave unknown facts unset; expose no provider secrets; add focused checks; keep the public staging Preview health-only.
- Do not start this task in the Cloud handover.

## Owner actions

1. Review and merge PR #10 only after its exact-head checks pass; existing owner authorization permits integration into develop.
2. Confirm the exact published NONNA-Development setup and start editor values if CLOUD-001 must be closed.
3. Retain production deployment prohibition until explicit candidate-specific owner approval and all separate qualification gates are complete.
