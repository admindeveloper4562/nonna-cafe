# Project status

Document version: 0.2.46
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.15.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current RMS billing and operations candidate

Local code candidate `d42d3fc75eccaf56f8978a5d6c96cbae8e02d28a` on `feature/BILL-001-authoritative-shared-bills` adds migration 0050 and focused bill-reopen, cleaning-queue, and kitchen-notification slices. It is pushed as PR #16 into `develop`; exact-head hosted quality and frozen-baseline checks passed. Runs 46419128728 and 46419120621 passed the quality jobs, and runs 46419128710 and 46419120585 passed baseline verification. Each quality run passed 37 Vitest files/102 tests, 64 grouped Playwright tests (49 core, 13 homepage accessibility, 1 privacy, 1 service-day), build, and local recovery verification (50 migrations, 1 R2 object, 5 backup hashes). The staging-preview jobs were skipped. Application `0.1.0` is unreleased, target milestone `0.15.0` is unqualified, and registry `0.2.46` contains 97 tasks (71 complete, 19 in progress, 7 not started).

`npm run check` passed at the exact code SHA above, including frozen/effective specification checks, manifest/media validation, lint, typecheck, unit tests, grouped E2E, and production build; aggregate counts from that local invocation were not recovered. Exact hosted suite counts are recorded above. Focused evidence: bill reopen 3/3 Chromium tests (including the receptionist BillingDesk action), 9/9 unit tests across four files, cleaning 2/2 Chromium tests, and KDS notification 1/1 Chromium test. A local SQLite simulation applying 0001–0049, all ten synthetic fixtures, then 0050 passed the duplicate-allocation preflight, `foreign_key_check`, and `integrity_check`. This is not a D1/staging upgrade qualification. No remote migration or production action occurred.

## Previous profile-readiness handover (historical)

Latest integrated source on `develop` is `8c0d21bbe2ddd1291d67b453f8056d71e36d7320` after PR #14 merged. PR #14 final head `b5b80f4c4b2051d739ad672bcbbe7f4d84329050` passed exact-head engineering runs `46357844133`/`46357852160` and frozen-spec runs `46357844056`/`46357852048`; post-merge engineering/recovery run `46358446392` and frozen-spec run `46358446323` passed. Current local feature branch `feature/CFG-001-privacy-readiness-source` has source checkpoint `17b5b586ee3bcbeba52a5b1d38679abb915f19c1` and PR #15 is open with hosted checks pending.

The owner designated local Codex as the sole active implementation authority. Codex Cloud remains paused as standby. PR #14 integrated source-backed QR/order readiness; the current PR #15 derives synthetic privacy-lifecycle readiness from existing inventory and retention records. CFG-001/CFG-002 remain partial; application 0.1.0 remains unreleased.

## Task and module state

The registry contains 97 tasks: 71 complete, 14 in progress and 12 not started. EMP-002 is complete. RMS-01 remains partial; CFG-001/CFG-002 remain in progress. The new QR readiness source reports configured only when published synthetic bilingual food and beverage items and an active synthetic table QR exist; an invalid effective published profile reports invalid. This is configuration status, not full QR ordering qualification.

Application version 0.1.0 remains unreleased. Milestones 0.2.0–0.8.0 are locally qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified. Specification 0.2.0 is effective; target milestone 0.10.0 is not qualified.

## CLOUD-001 and environment acceptance

The fresh Cloud task verified restricted/enforced outbound policy without sending credentials: allowlisted registry.npmjs.org returned HTTP 200, and harmless unlisted example.org was rejected at proxy CONNECT with HTTP 403. GitHub identity and project Wrangler authentication succeeded without printing credential values. Reusable setup/start instructions and the WebKit library workaround are documented and reproducible.

CLOUD-001 remains open only for exact publisher confirmation of the published setup/start editor values. The owner reports owner-private visibility; runtime tooling cannot independently inspect that publisher setting. This external item does not block local development.

## Staging and migrations

The existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. The recorded PR #13 post-merge run `46354069746` passed quality, recovery, existing binding checks and health-only Preview deployment/smoke; `/healthz` returned 200 and application paths returned 404. The last recorded staging migration inventory is 0001–0035; local candidate migrations 0036–0050 have not been deployed. Production remains untouched.

## Verification evidence

PR #10 exact-head engineering run 46341290727 passed npm ci, audit, browser install, npm run check and npm run ops:recovery:verify; frozen-spec run 46341290775 passed. Post-merge engineering run 46341851030 passed quality, recovery, staging qualification, migration/deploy and immutable URL smoke; frozen-spec run 46341850938 passed.

PR #14 predecessor contrast failure `46356011604` was corrected before merge; exact-head and post-merge checks passed as recorded above. Current PR #15 source `17b5b586ee3bcbeba52a5b1d38679abb915f19c1` reuses `privacy_data_inventory` and `retention_policies` to expose only synthetic readiness. Local typecheck, targeted ESLint, focused Chromium settings E2E (1 passed), and frozen-baseline verification (12 documents) passed; PR #15 hosted checks are pending. No migration was added.

Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four R2 objects restored byte-for-byte, lint, TypeScript and application build. PR #9 hosted qualification also passed 65 unit tests, 46 Playwright tests, and synthetic recovery for 35 migrations, eight hashed backups and four R2 objects. These historical counts are not claimed as new PR #10 runs.

## Milestones and owner gates

The 0.2.0–0.8.0 milestones cover the qualified foundation/site, menu, persistent APIs, CMS/media, restaurant operations, marketing studio, and analytics/BI. Local milestone qualification does not imply owner publication acceptance, physical iPad acceptance, staging application-security qualification or production release.

Open gates include approved restaurant facts and publication acceptance, owner/legal privacy policy, independent application-side staging security, privileged production MFA and risk review, provider-native backup/recovery, physical iPad acceptance, production infrastructure/domain approval, and explicit production deployment authorization. See docs/implementation/BLOCKERS.md.

## Exact next local task

After PR #15 checks, continue CFG-001/CFG-002 from another persisted readiness source and the iPad editing workflow. Keep unconfigured values missing; do not mark milestone 0.10.0 qualified until all acceptance criteria pass.

For the full local handover and commands, read docs/handover/CLOUD_TO_LOCAL.md.
