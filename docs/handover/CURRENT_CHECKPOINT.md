# Current checkpoint

Updated: 2026-11-30

## Repository and integration

- Repository: `admindeveloper4562/nonna-cafe`; Codex Cloud is the sole active development environment. Local Codex CLI is retired as an active agent.
- Latest integrated `develop`: `1af1ca3ab6947b07458f82e2b649011900dc84e9`; PRs #1–#7 are merged. No open PR was present at the start of this continuation.
- Current branch: `feature/CFG-001-integration-records`, based on the latest `develop`. Source implementation commit: `438fcdacb47cf97236f9d2363479ba48d49ca1d4`; code and task-record updates are being prepared for publication.
- Registry: version 0.2.33; 97 unique task IDs, 71 complete, 14 in progress, 12 not started. EMP-002 is complete. RMS-01, CFG-001 and CFG-002 remain in progress; milestone 0.10.0 is not qualified.

## Current implementation

- PR #7 integrated the first CFG slice: revisioned Thai/English food and beverage station labels, manager drafts, owner publication and a 15-category iPad readiness overview, all using existing settings infrastructure.
- Commit `438fcdacb47cf97236f9d2363479ba48d49ca1d4` connects the existing synthetic `reservation_policy` revision to the `reservations-events` readiness result using the shared contract and effective published revision. The Settings card says event configuration is not connected. No migration or restaurant fact was added.
- Remaining CFG work includes all unimplemented v0.2.0 settings categories and persisted verification evidence. Provider readiness stays credential-free; no provider values are returned.
- RMS-01 remains partial: stable identities, atomic role-prefixed allocation and protected synthetic PIN/session lifecycle are integrated; wider acceptance and independent production security/MFA remain open.

## Cloud acceptance and staging

- Current runtime status is connected/current; outbound network policy is `restricted`/`enforced`. This task received HTTP 200 from allowlisted `registry.npmjs.org`; unlisted `example.org` was rejected at proxy CONNECT with HTTP 403. `gh api user --jq .login` returned `admindeveloper4562`; `wrangler whoami` authenticated. No credential values were printed.
- The reusable setup/start path and WebKit dependency workaround are documented in `docs/handover/CODEX_CLOUD.md`. The task reproduced the missing host-library recovery, focused WebKit smoke, setup with Playwright's host-precheck flag and local HTTP 200 start without installing system packages.
- PR #7 exact-head engineering runs `46328226117` and `46328218601`, post-merge engineering/staging run `46328825068`, and frozen-spec runs `46328226019`, `46328218609` and `46328825033` passed.
- Stable health-only Preview: `https://staging-nonna.admin-developer4562.workers.dev`. Run `46328825068` passed `/healthz` HTTP 200 and application-route HTTP 404 smoke. Staging uses the existing Worker `nonna` and existing D1/R2 resources. Migrations 0001–0035 are applied; a fresh Wrangler listing reports none pending. Direct `workers.dev` requests are blocked by this task's restricted egress. Production was not modified.
- CLOUD-001 remains open only for publisher-side confirmation of owner-private visibility and exact published setup/start editor values. This does not block dependency-ready development.

## Verification for commit 438fcdac

- `npm run typecheck` passed.
- Targeted ESLint passed for `src/modules/business-settings.ts`, `apps/admin/src/ConfigurationManagement.tsx` and `tests/e2e/settings.spec.ts`.
- `npx vitest run tests/unit/configuration-readiness.test.ts`: 1 test passed.
- `NO_COLOR=1 npx playwright test --config=.local/cache/playwright-settings-system.config.mjs tests/e2e/settings.spec.ts`: 1 Chromium test passed, including persisted reservation-policy readiness.
- `npm run build` passed.
- No full qualification suite was repeated. Preserved historical evidence: 56 unit tests; 35 Playwright tests across Chromium, Firefox and WebKit; 23 migrations; four byte-for-byte restored R2 objects; lint, TypeScript and application build. Later hosted RMS qualification passed 60 unit and 46 Playwright tests; PR #7 hosted engineering also passed 46 Playwright tests.

## Exact next development task

Add revision-scoped verification evidence for connected settings and test invalid/stale evidence against the effective revision. Then continue the next unimplemented v0.2.0 CMS category using synthetic values, existing role/revision rules and unset unknown facts. Keep the Preview health-only until application-side staging security is qualified; do not deploy production.
