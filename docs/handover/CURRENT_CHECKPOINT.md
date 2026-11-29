# Current checkpoint

Updated: 2026-11-30

## Repository and integration

- Repository: `admindeveloper4562/nonna-cafe`; Codex Cloud is the sole active implementation environment. The local Codex CLI is retired.
- Latest integrated `develop`: `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; PRs #1–#5 are merged and no open PR existed before this candidate.
- Current branch: `feature/EMP-002-enrollment-lifecycle`, based on `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`. Source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4` is published. PR #6 and hosted exact-head verification are pending. No force-push or production change occurred.
- Current task registry version: 0.2.31; 97 unique IDs, 70 complete, 15 in progress, 12 not started.

## EMP-002 implementation and verification

- Additive migration 0035 adds local synthetic PIN credential state and a database-enforced three-session limit. Employee setup expires after one day; the employee selects and confirms a six-digit PIN; PBKDF2-SHA256 hashes PINs; five failed attempts trigger a five-minute cooldown.
- Owner/scoped-manager PIN reset reopens setup, clears lockout, revokes sessions and emits audit events. Employment suspension/resignation and classification changes revoke linked sessions. Expired never-activated, unlinked IDs can be released with an audit event and reused; activated IDs remain protected.
- Sign-in/setup routes are disabled outside local synthetic development. No real email or LINE messages are sent. Production identity/MFA and residual-risk gates remain.
- Actual local checks: `npm run typecheck` passed; targeted ESLint passed; one `tests/unit/employee-auth.test.ts` passed; four Chromium E2E tests passed (employee roster regression and three new auth/lifecycle/UI tests). The run used installed system Chromium with an ignored runner config because the Playwright-managed binary is absent. Migration 0035 passed local D1 execution. Full historical suites were not repeated.

## Cloud acceptance and staging

- Current environment status: connected and current, outbound policy `restricted`/`enforced`. `registry.npmjs.org` returned HTTP 200; unlisted `example.org` was denied at proxy CONNECT with HTTP 403. No credentials were sent. GitHub identity `admindeveloper4562` and scoped Cloudflare D1 access (8 databases visible) passed without printing credential values.
- `bash scripts/cloud-preflight.sh` passed; documented Vite start command returned local HTTP 200. Setup/start instructions and reproducible WebKit library workaround remain recorded. Historical WebKit smoke passed.
- PRs #1–#5 and develop CI are complete. Engineering run `46312995663` and frozen-spec run `46312995621` passed on develop. The staging job verified bindings, applied migrations 0001–0034 and deployed one health-only Preview.
- Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`; immutable deployment: `https://02a6e009-nonna.admin-developer4562.workers.dev`. Health returned 200; application routes returned 404. Candidate migration 0035 awaits PR #6 merge/deploy. No production resource was modified.
- CLOUD-001 remains open only for publisher-side owner-private visibility and exact setup/start editor confirmation. Runtime status cannot expose those fields. Independent application-side staging security and privileged production MFA remain gated.

## Preserved qualification evidence

The historical clean-checkout result remains 56 unit tests; 35 Playwright tests across Chromium, Firefox and WebKit; 23 migrations; four byte-for-byte restored R2 objects; successful lint, TypeScript and application build. The integrated hosted checkpoint also passed 60 unit and 43 Playwright tests with synthetic recovery. These suites were not repeated for the EMP-002 slice.

## Exact next development task

After PR #6 exact-head hosted checks pass and staging confirms migration 0035, implement the next dependency-ready CFG-001 business-settings category using the existing `settings_revisions` model. Leave unknown restaurant facts unset, keep provider credentials only in managed secret stores, enforce role/revision rules, and add focused tests. Continue into CFG-002 persisted readiness after that API/schema foundation. Do not wait for publisher-side CLOUD-001 confirmation; do not deploy production.
