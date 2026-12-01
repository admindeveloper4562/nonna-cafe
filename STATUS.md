# Project status

Document version: 0.2.48
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.15.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-12-01

## AI development toolkit branch

`chore/ai-development-toolkit` is based on latest fetched `origin/develop` at `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`. AI-001 configures the upstream Ponytail repository skill, context-mode and Serena MCP entries, pinned dependencies and language servers, approved context-mode hooks, and reusable Cloud setup. The local verifier passed for both MCP servers, context-efficient execution, secret isolation, Serena symbol search and all four hook events. The current hosted Codex tool inventory exposes neither MCP server, so documented repository skills remain the fallback; hosted hook execution is not observable in this agent. The Ponytail skill is pinned to official commit `ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10` (BLK-019 closed).

Registry 0.2.48 contains 98 tasks: 72 complete, 19 in progress, 7 not started. The application remains at 0.1.0 unreleased, and milestone 0.15.0 remains unqualified. `npm run check` passed: specifications/release/media checks, lint, typecheck, 116 unit tests across 43 files, 67 Playwright tests (45 core, 1 privacy, 1 reservation-operations, 2 reservations, 1 restaurant-day, 1 service-day, 3 settings, 13 homepage accessibility), and production build. The documented WebKit workaround passed a focused smoke and the three browser engines launched after task-local dependency setup; no system packages were installed. No source migration was added and no staging or production deployment or resource change was made.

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

The current managed task reports connected/running state at spec revision 1 with egress `restricted`/`enforced`. Credential-free requests returned HTTP 200 from allowlisted `registry.npmjs.org` and were denied by the proxy with HTTP 403 at unlisted `example.org`; read-only GitHub and Wrangler authentication checks passed with output suppressed. The environment reports the GitHub and Cloudflare secrets ready and restricted to their respective API domains without revealing values. Reusable setup/start instructions and the WebKit library workaround are documented and reproducible.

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

Continue RMS-01 in a separate application branch from latest `develop`: close the remaining owner-scoped role-capability, employment lifecycle and session-revocation acceptance with auditable synthetic cases. Then continue RMS-02/CFG-001/CFG-002 for the remaining revisioned configuration categories, guided editors, persisted readiness states and full iPad workflows. Keep production identity disabled pending independent security and privileged MFA review; do not qualify milestone 0.10.0 until all acceptance criteria pass.

For the full local handover and commands, read docs/handover/CLOUD_TO_LOCAL.md.
