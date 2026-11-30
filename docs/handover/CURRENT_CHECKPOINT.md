# Current checkpoint

Updated: 2026-11-30

## Repository and integration

- Repository: `admindeveloper4562/nonna-cafe`. Codex Cloud is the sole active development environment; the local Codex CLI is retired as an active agent.
- Latest integrated `develop`: `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`; PRs #1–#8 are merged. PR #8 exact-head engineering/frozen-spec runs `46331756043`/`46331756050`, post-merge engineering/staging run `46332270295`, and frozen-spec run `46332270185` passed.
- Current feature branch: `feature/CFG-002-verification-evidence`, based on `develop` `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. Source commit: `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c`. PR #9 is open; at previously published snapshot `4e20b57dbb821c1f08811ebd3120d8cbffe46670`, frozen-spec passed and engineering checks were in progress. This documentation update triggers a new exact-head run.
- Registry: version 0.2.35; 97 unique task IDs, 71 complete, 14 in progress and 12 not started. EMP-002 is complete; RMS-01, CFG-001 and CFG-002 remain in progress. Milestone 0.10.0 is not qualified; application 0.1.0 remains unreleased.

## Implementation

- PR #7 integrated revisioned Thai/English preparation-station labels and a 15-category iPad readiness overview. PR #8 connected the existing synthetic `reservation_policy` revision to `reservations-events` readiness and states that event settings are not connected.
- Source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` adds owner-only verification evidence for the latest complete preparation-station draft, persisted against the exact revision in existing `audit_events`. Stale revisions are rejected; repeated verification returns the original timestamp; a new draft resets readiness; published revisions retain their review time. No migration or actual restaurant data was added.
- RMS-01's employee identity foundation and EMP-002 synthetic PIN lifecycle are integrated. Stable identifiers, atomic role-prefixed allocation/history, role scoping, employment lifecycle, expiry and revocation exist; broader RMS acceptance and independent production security/MFA remain open.
- Remaining CFG work includes the rest of the v0.2.0 business configuration categories and broader iPad acceptance. Provider values remain out of client responses; unknown business facts remain unset.

## Cloud acceptance and staging

- The current environment is connected/running with outbound mode `restricted`, state `enforced`, and the package-manager preset. Credential-free requests previously confirmed allowlisted `registry.npmjs.org` HTTP 200 and unlisted `example.org` HTTP 403. GitHub identity and Cloudflare authentication were verified without printing credential values.
- Reusable setup/start instructions and the WebKit library workaround are documented in `docs/handover/CODEX_CLOUD.md`; the setup path, browser launch and local HTTP 200 start were reproduced without installing system packages.
- The existing Worker `nonna` and isolated health-only Preview use the existing staging D1/R2 resources. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`. PR #8 post-merge run `46332270295` passed staging binding validation, migration/deploy and immutable URL smoke. `GET /healthz` returned HTTP 200 and application routes returned HTTP 404. Staging migrations 0001–0035 are applied with none pending; this CFG-002 slice adds no migration. Production resources were not modified.
- CLOUD-001 is technically accepted for the runtime, restricted network, authentication, reusable setup/start and guarded staging. It remains open only for publisher-side confirmation of owner-private visibility and exact published setup/start editor values.
- Production deployment remains prohibited without explicit candidate-specific owner approval. The staging Preview remains health-only until application-side staging security is qualified.

## Verification for source commit `7eb58ed`

- `npm run typecheck` passed.
- Targeted ESLint passed for all changed source and test files.
- `npx vitest run tests/unit/configuration-readiness.test.ts`: 1 test passed.
- `NO_COLOR=1 npx playwright test --config=.local/cache/playwright-settings-system.config.mjs tests/e2e/settings.spec.ts`: 1 Chromium test passed. It covers manager denial, owner verification, stale revision rejection, idempotent repeat, new-draft reset, publication and timestamp persistence.
- `npm run build` passed.
- No full qualification suite was repeated. Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and application build. Later hosted RMS qualification and PR #7's 46-test Playwright run remain historical evidence.

## Blockers and next task

- CLOUD-001 publisher confirmation remains outstanding; it does not block implementation.
- Independent application-side staging security, owner/legal privacy approval, production identity/MFA, provider-native backup/restore and physical iPad acceptance remain separate gates.
- Exact next task: CFG-001 — expose opening-hours completeness from the existing revisioned restaurant profile in readiness. Preserve `unknown` weekdays and unset business facts, reuse existing contracts and revision controls, add focused tests, and keep application routes unavailable in staging.
