# Project status

Document version: 0.2.41
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current integrated source and handover

Latest integrated source on develop is `8c13ec7bcf463a382a800965da4e02e9ca4599cc`; PRs #1–#11 are merged. PR #12 is open from `feature/CFG-001-zones-tables-dining-readiness`. Code commit `4a9388b18fffdb3312fe642227f9b5034c8faeb6` connects zone/table records to readiness; test correction `b72786f5cc5ac8813ac71af64a88afee69059e0e` makes the assertion fixture-order independent. Hosted run `46349259984` found 1 test assumption failure after 45 passes; the correction passes locally and hosted rerun is pending.

The owner has designated local Codex as the sole active implementation authority. Codex Cloud is paused and preserved as standby; no further Cloud implementation is assigned. The local zone/table readiness slice is implemented and tested, while CFG-001/CFG-002 remain partial and broader configuration work continues.

## Task and module state

The registry contains 97 tasks: 71 complete, 14 in progress and 12 not started. EMP-002 is complete. RMS-01 remains partial/in progress despite the integrated employee foundation; wider role-capability and lifecycle acceptance and full milestone qualification remain. CFG-001 and CFG-002 remain partial/in progress: profile readiness, station labels and review, the 15-category overview, and source-backed reservation-policy readiness are integrated, while broader settings categories and full iPad acceptance remain unfinished.

Application version 0.1.0 remains unreleased. Milestones 0.2.0–0.8.0 are locally qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified. Specification 0.2.0 is effective; target milestone 0.10.0 is not qualified.

## CLOUD-001 and environment acceptance

The fresh Cloud task verified restricted/enforced outbound policy without sending credentials: allowlisted registry.npmjs.org returned HTTP 200, and harmless unlisted example.org was rejected at proxy CONNECT with HTTP 403. GitHub identity and project Wrangler authentication succeeded without printing credential values. Reusable setup/start instructions and the WebKit library workaround are documented and reproducible.

CLOUD-001 remains open only for exact publisher confirmation of the published setup/start editor values. The owner reports owner-private visibility; runtime tooling cannot independently inspect that publisher setting. This external item does not block local development.

## Staging and migrations

The one existing Worker nonna uses the health-only staging Preview https://staging-nonna.admin-developer4562.workers.dev and existing staging D1/R2 resources. PR #10 post-merge staging deployment and immutable URL smoke succeeded: GET /healthz returned HTTP 200 and application routes returned HTTP 404. Migrations 0001–0035 remain the repository/staging inventory; PR #10 added none. Production resources were not modified, no duplicate infrastructure was created, and the full restaurant application remains unavailable on staging.

## Verification evidence

PR #10 exact-head engineering run 46341290727 passed npm ci, audit, browser install, npm run check and npm run ops:recovery:verify; frozen-spec run 46341290775 passed. Post-merge engineering run 46341851030 passed quality, recovery, staging qualification, migration/deploy and immutable URL smoke; frozen-spec run 46341850938 passed.

Focused local checks on the combined source branch passed: npm run typecheck, targeted ESLint, npx vitest run tests/unit/configuration-readiness.test.ts (1 test), env -u CI npx playwright test --project=chromium tests/e2e/settings.spec.ts (1 test), npm run verify:specifications, and npm run build. The complete historical qualification suite was not repeated for this slice.

Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four R2 objects restored byte-for-byte, lint, TypeScript and application build. PR #9 hosted qualification also passed 65 unit tests, 46 Playwright tests, and synthetic recovery for 35 migrations, eight hashed backups and four R2 objects. These historical counts are not claimed as new PR #10 runs.

## Milestones and owner gates

The 0.2.0–0.8.0 milestones cover the qualified foundation/site, menu, persistent APIs, CMS/media, restaurant operations, marketing studio, and analytics/BI. Local milestone qualification does not imply owner publication acceptance, physical iPad acceptance, staging application-security qualification or production release.

Open gates include approved restaurant facts and publication acceptance, owner/legal privacy policy, independent application-side staging security, privileged production MFA and risk review, provider-native backup/recovery, physical iPad acceptance, production infrastructure/domain approval, and explicit production deployment authorization. See docs/implementation/BLOCKERS.md.

## Exact next local task

Continue CFG-001/CFG-002 with the next genuinely missing operational category and editor workflow. The completed local slice uses the existing settings-read capability and synthetic `zones`/`dining_tables` records; it adds no schema, does not imply owner approval, and keeps the staging Preview health-only. Broader configuration categories and iPad acceptance remain incomplete.

For the full local handover and commands, read docs/handover/CLOUD_TO_LOCAL.md.
