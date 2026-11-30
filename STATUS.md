# Project status

Document version: 0.2.37
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current state

Fetched GitHub `develop` is `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`; PRs #1–#8 are merged. PR #8 exact-head engineering and frozen-spec runs `46331756043` and `46331756050` passed; post-merge engineering/staging run `46332270295` and frozen-spec run `46332270185` passed. The post-merge staging job validated existing bindings, ran the health-only deployment smoke and applied no new migration. The current branch `feature/CFG-002-verification-evidence` is based on that develop SHA and contains source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c`. PR #9 is open. At published snapshot `4e20b57dbb821c1f08811ebd3120d8cbffe46670`, its frozen-spec check passed and engineering checks were in progress; the documentation update triggers new exact-head checks. Focused local checks passed. CLOUD-001 runtime network, authentication and staging acceptance are verified; owner-private visibility and exact published setup/start editor values remain open. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified.

PR #6 completed EMP-002; migration 0035 is applied in staging. The employee foundation includes stable role-prefixed identifiers, atomic allocation/history, owner/manager scope, synthetic PIN enrollment, lockout, three-session cap, expiry and session revocation. RMS-01 remains in progress pending wider milestone acceptance and separate production security/MFA gates. PR #7 added a 15-category readiness overview and revisioned Thai/English preparation-station labels. PR #8 connected readiness to the existing synthetic reservation-policy revision and discloses that event settings are not connected; both changes are merged and hosted checks passed. Source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` adds owner-only, revision-scoped preparation-station verification stored in `audit_events`, including stale-revision rejection and idempotent repeat behavior. It adds no migration and keeps provider status credential-free. Remaining CMS categories and wider iPad acceptance remain open.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The integrated source and staging D1 now include migrations 0001–0035; a fresh read-only Wrangler listing reports no pending staging migrations. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. Migrations 0024–0035 add synthetic employee, configuration, layout, dining-session, guest-device, ordering, preparation, fulfillment and employee authentication slices. The owner-only privacy interface supports synthetic access/correction/deletion, review, holds, retention exceptions and restore reconciliation. Production requests fail closed without a non-synthetic approved policy and explicit policy-approval signal. No automatic purge or real customer-data operation is enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

The local `/admin/` application now has working reservation operations, feedback moderation and aggregates, versioned restaurant settings, and synthetic user management alongside the previously qualified menu, CMS and Media Studio workflows. `/staff/` supports the pending queue, search/filter, allocation, confirmation, arrival and no-show operations with server-enforced permissions. Reservation, seating and notification data are synthetic; no email or LINE provider sends messages.

## Milestones

- **0.2.0 foundation and visual site:** qualified locally; responsive Thai-first site, accessibility, visual review and build passed.
- **0.3.0 digital menu:** qualified locally; bilingual browse, search, filtering, detail and synthetic menu passed.
- **0.4.0 persistent D1 and public APIs:** qualified locally; additive schema, fixtures and published-only APIs passed.
- **0.5.0 administration platform:** qualified locally; CMS, menu/category publication, RBAC and private media upload/review/replacement passed.
- **0.6.0 restaurant operations:** qualified locally; request through staff confirmation and arrival, capacity conflict protection, synthetic outbox recovery, feedback moderation, settings and user management passed. The final public entry is 426.10 kB / 128.17 kB gzip, below the 431.14 / 129.93 kB budget.
- **0.7.0 marketing studio:** qualified locally; persisted campaign, content calendar/studio, promotion/voucher, tracking/QR and staff redemption workflows passed in the full synthetic browser suite.
- **0.8.0 analytics and business intelligence:** qualified locally; bounded trends, financial scenarios and eight report types pass local verification. PERF-002 passed at 340.24 kB / 97.73 kB gzip, below the 426.10 / 128.17 kB public-entry target. This is local engineering qualification only.

Milestone qualification describes local engineering evidence only. Owner publication approval, physical iPad acceptance, staging, production identity/MFA and production release remain separate gates.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). Production privacy retention and data-subject handling remain gated on owner/legal policy. CLOUD-001 technical acceptance is verified, including the guarded staging Preview; publisher-side confirmation of owner-private publication and exact setup/start editor values remains open. EMP-002 and staging migration 0035 are complete; CFG-001/CFG-002 remain partial. Independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. Historical path-only workstation/cache references are recorded under BLK-010.

## Current cloud acceptance — 2026-11-30

The current NONNA-Development status reports outbound networking `restricted` and `enforced`. A credential-free request to `registry.npmjs.org` returned HTTP 200; unlisted `example.org` was denied at proxy CONNECT with HTTP 403. `gh api user --jq .login` returned `admindeveloper4562`, and `wrangler whoami` authenticated with the configured Cloudflare token; the current task repeated both checks without printing credential values. Scoped Cloudflare D1/R2 inventory reads also succeeded. `bash scripts/cloud-preflight.sh` passed. The initial `cloud-setup.sh` run identified missing host `libGLESv2.so.2`; the task-local WebKit bundle helper and focused WebKit smoke passed, then setup passed with `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`, launching Chromium, Firefox and WebKit and seeding local fixtures without installing system packages. A stale Vite lock belonged to a defunct PID; after confirming it was dead, the documented start command with `--bypass-lock` served local HTTP 200.

PR #8 merged as develop `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. PR-head engineering run `46331756043` and frozen-spec run `46331756050` passed. Post-merge run `46332270295` passed quality, recovery, staging binding validation, migration/deploy and immutable URL smoke steps; frozen-spec run `46332270185` passed. The staging workflow reused the single health-only `nonna` Worker and existing bindings, applied no new migration, and passed health 200/application 404 smoke. Staging migrations 0001–0035 remain applied with none pending. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`. Direct `workers.dev` requests from this task are blocked by restricted egress, so the successful GitHub smoke is the remote endpoint evidence. Production resources remain untouched.

CLOUD-001 remains open only for publisher-side confirmation of owner-private visibility and the exact published setup/start editor values; task runtime status cannot reveal those publisher fields. The preserved full-suite evidence was not repeated for Cloud acceptance. PR #8's required hosted qualification passed. CFG-001/CFG-002 remain partial.
## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) records live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md) and cloud-only protocol in the historically named [sync record](docs/handover/LOCAL_CLOUD_SYNC.md) record synchronization and task ownership. The local Codex CLI is retired as an active implementation authority. The [sanitized effective specification](docs/baseline/0.2.0/INDEX.md) supplements the immutable v0.1.0 baseline.


## RMS integration evidence

The earlier integration candidate `86ab2943094c3bbc28ef2748836178c4e62b76d8` passed a local composite of 60 unit tests, 43 browser tests and build, and was merged through PR #5. PR #6 integrated protected synthetic employee PIN lifecycle and migration 0035. PRs #7 and #8 integrated the CFG foundation and source-backed reservation readiness; post-merge staging health-only smoke passed through run `46332270295`. Latest integrated develop is `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. Full milestone 0.10.0 RMS qualification remains open while CFG categories/readiness and independent production security/MFA remain incomplete.


## Previous task evidence — 2026-11-29

- The 2026-11-29 task's restricted-egress, authentication and staging observations are historical. The new task has refreshed them below.
- PR #2 and #3 are merged; PR #5 is merged as `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. The staging workflow could not read its Cloudflare token/account ID and stopped at the secret guard before writes.
- This task ran one focused auth unit test, TypeScript generation/check, lint, specification verification (12 frozen v0.1.0 and 14 sanitized v0.2.0 documents), and standalone frozen-baseline verification. The preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-restored R2 objects, lint, TypeScript and application build; this entire suite was not repeated. A reproducible WebKit dependency bundle was exercised with the WebKit cross-browser test passing.
- RMS-01/EMP-002 has a partial cloud implementation. RMS-02 reuses the existing revisioned settings model but still lacks the complete operational category/readiness workflow.


## Cloud-only checkpoint — 2026-11-30

Codex Cloud is the sole active implementation environment; the local Codex CLI is retired as an active agent. PRs #1–#8 are integrated on develop at `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. PR #4 preserves the earlier auth session-boundary commits and staging-workflow correction. PR #7 added revisioned preparation-station settings and the first persisted readiness overview; PR #8 connected the existing synthetic reservation policy to readiness without a migration.

The single health-only staging Preview remains `https://staging-nonna.admin-developer4562.workers.dev`; staging migrations 0001–0035 are applied and no migrations are pending. PR #8 post-merge run `46332270295` passed health 200/application 404 smoke. Direct `workers.dev` requests from this task are blocked by restricted egress, so remote endpoint evidence is from the successful staging workflow. Continue CFG-001/CFG-002 with synthetic data and keep production deployment prohibited.

## Current configuration source slice — 2026-11-30

The current feature branch is `feature/CFG-002-verification-evidence`, based on `develop` `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. Source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` adds owner-only, revision-scoped verification evidence for complete synthetic preparation-station settings, stored in existing `audit_events`. It rejects stale revisions, returns a persisted timestamp, and is idempotent on repeat. Readiness derives the verified state from that event, resets verification on a new draft, and retains the timestamp after publication. No migration or business fact was added. PR #9 is open; the previous published snapshot's frozen-spec check passed while engineering checks were running. New documentation commits trigger another exact-head run.

Focused verification passed: `npm run typecheck`; targeted ESLint on all changed source and tests; `npx vitest run tests/unit/configuration-readiness.test.ts` (1 test); `NO_COLOR=1 npx playwright test --config=.local/cache/playwright-settings-system.config.mjs tests/e2e/settings.spec.ts` (1 Chromium test); and `npm run build`. No full qualification suite was repeated. Exact next task: CFG-001 — expose opening-hours completeness from the existing revisioned restaurant profile in readiness, preserve `unknown` weekdays, leave unprovided business facts unset and add focused tests.
