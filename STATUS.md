# Project status

Document version: 0.2.43
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current integrated source and handover

Latest integrated source on `develop` is `6e809b6cefc87a686c6a82b3825355e425d37bd6` after PR #13 merged. PR #13 final head `b63aeca677304f1c50c607c0820158727e4ac234` passed exact-head engineering runs `46353520697`/`46353558048` and frozen-spec runs `46353520710`/`46353558077`; post-merge engineering/recovery/health-only staging run `46354069746` and frozen-spec run `46354069635` passed. Current local branch `feature/CFG-001-operational-readiness-source` is based on that commit; code checkpoint `e7e516b16d41baf1928540164377eaaa8cd9e205` adds source-backed QR/order readiness. PR #14 is open and includes the code checkpoint; hosted checks are pending on the current PR head.

The owner designated local Codex as the sole active implementation authority. Codex Cloud remains paused as standby. Profile, preparation-station, reservation-policy, zone/table and employee-permissions readiness sources are integrated; QR/order readiness is under review on PR #14. CFG-001/CFG-002 remain partial.

## Task and module state

The registry contains 97 tasks: 71 complete, 14 in progress and 12 not started. EMP-002 is complete. RMS-01 remains partial; CFG-001/CFG-002 remain in progress. The new QR readiness source reports configured only when published synthetic bilingual food and beverage items and an active synthetic table QR exist; an invalid effective published profile reports invalid. This is configuration status, not full QR ordering qualification.

Application version 0.1.0 remains unreleased. Milestones 0.2.0–0.8.0 are locally qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified. Specification 0.2.0 is effective; target milestone 0.10.0 is not qualified.

## CLOUD-001 and environment acceptance

The fresh Cloud task verified restricted/enforced outbound policy without sending credentials: allowlisted registry.npmjs.org returned HTTP 200, and harmless unlisted example.org was rejected at proxy CONNECT with HTTP 403. GitHub identity and project Wrangler authentication succeeded without printing credential values. Reusable setup/start instructions and the WebKit library workaround are documented and reproducible.

CLOUD-001 remains open only for exact publisher confirmation of the published setup/start editor values. The owner reports owner-private visibility; runtime tooling cannot independently inspect that publisher setting. This external item does not block local development.

## Staging and migrations

The existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. PR #13 post-merge run `46354069746` passed quality, recovery, existing binding checks and health-only Preview deployment/smoke; `/healthz` returned 200 and application paths returned 404. Migrations 0001–0035 remain; no migration was added. Production remains untouched.

## Verification evidence

PR #10 exact-head engineering run 46341290727 passed npm ci, audit, browser install, npm run check and npm run ops:recovery:verify; frozen-spec run 46341290775 passed. Post-merge engineering run 46341851030 passed quality, recovery, staging qualification, migration/deploy and immutable URL smoke; frozen-spec run 46341850938 passed.

For revised PR #14 source `e7e516b16d41baf1928540164377eaaa8cd9e205`, the earlier exact-head run `46356011604` on `5f365e0a26d3a98f034c1cd5012f5a5c86a197c6` exposed a 4.45:1 muted-text contrast edge, corrected in the shared text token; the focused local homepage axe test passes and exact-head hosted reruns are pending. For code checkpoint `e7e516b16d41baf1928540164377eaaa8cd9e205`, local `npm run typecheck`, targeted ESLint, `npx playwright test tests/e2e/zones.spec.ts --project=chromium` (1 passed), `npm run verify:baseline` (12 documents) and `git diff --check` passed. Full feature-branch `npm run check` is pending hosted CI; no build or full suite was run locally for this slice.

Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four R2 objects restored byte-for-byte, lint, TypeScript and application build. PR #9 hosted qualification also passed 65 unit tests, 46 Playwright tests, and synthetic recovery for 35 migrations, eight hashed backups and four R2 objects. These historical counts are not claimed as new PR #10 runs.

## Milestones and owner gates

The 0.2.0–0.8.0 milestones cover the qualified foundation/site, menu, persistent APIs, CMS/media, restaurant operations, marketing studio, and analytics/BI. Local milestone qualification does not imply owner publication acceptance, physical iPad acceptance, staging application-security qualification or production release.

Open gates include approved restaurant facts and publication acceptance, owner/legal privacy policy, independent application-side staging security, privileged production MFA and risk review, provider-native backup/recovery, physical iPad acceptance, production infrastructure/domain approval, and explicit production deployment authorization. See docs/implementation/BLOCKERS.md.

## Exact next local task

After PR #14 checks, continue CFG-001/CFG-002 with the next supported configuration source and its iPad editor workflow. Keep unconfigured categories missing, reuse revisioned settings and persisted domain records, and do not mark milestone 0.10.0 qualified until all acceptance criteria pass.

For the full local handover and commands, read docs/handover/CLOUD_TO_LOCAL.md.
