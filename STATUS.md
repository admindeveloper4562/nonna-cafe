# Project status

Document version: 0.2.33
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current state

Fetched GitHub `develop` is `7f865982b86cc63889f5dd6fe077c52c1a046776`; PRs #1–#6 are merged. Develop engineering run `46321830821` and frozen-spec run `46321830822` passed. The current branch `feature/CFG-001-central-settings` is based on that SHA; implementation source commit `263abc771d51d6628761741051f7ec649b2c5b80` begins the central configuration/readiness foundation. PR #7 is open; exact-head hosted checks are pending. CLOUD-001 network, authentication and staging acceptance are verified; owner-private visibility and exact published setup/start editor values remain open. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified.

PR #6 completed EMP-002 and migration 0035 is applied in staging. The employee foundation now includes stable role-prefixed identifiers, atomic allocation and history, owner/manager scope, approved local synthetic PIN enrollment, lockout, three-session cap, expiry and session revocation. RMS-01 remains in progress pending wider milestone acceptance and separate production security/MFA gates. CFG-001/CFG-002 are now in progress: a 15-category readiness overview and revisioned Thai/English food/beverage station labels are implemented on existing `settings_revisions`, with manager drafts and owner approval/publication. The focused settings flow, route guard, TypeScript, targeted ESLint and production build pass. Full categories and source-backed verified-state workflows remain open.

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

The current NONNA-Development status reports outbound networking `restricted` and `enforced`. A credential-free request to `registry.npmjs.org` returned HTTP 200; unlisted `example.org` was denied at proxy CONNECT with HTTP 403. GitHub identity `admindeveloper4562` and scoped Cloudflare D1/R2 access succeeded without printing credential values. `bash scripts/cloud-preflight.sh` passed. The first `cloud-setup.sh` run identified missing host `libGLESv2.so.2`; the task-local WebKit bundle workaround and focused WebKit smoke passed, and setup then passed with `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`, launching Chromium, Firefox and WebKit and seeding local fixtures without installing system packages. A stale Vite lock belonged to a defunct PID; after confirming it was dead, `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort --bypass-lock` served local HTTP 200.

PR #6 merged as develop `7f865982b86cc63889f5dd6fe077c52c1a046776`. Engineering run `46321830821` and frozen-specification run `46321830822` passed. The staging job reused the single health-only `nonna` Worker and existing resources, applied migrations 0001–0035 and passed its immutable deployment smoke: health 200 and application routes 404. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`. A fresh read-only Wrangler check reports no pending migrations. Direct `workers.dev` requests from this task are blocked by restricted egress, so the successful staging workflow smoke is the remote endpoint evidence. No production resource was changed.

CLOUD-001 remains open only for publisher-side confirmation of owner-private visibility and the exact published setup/start editor values; task runtime status cannot reveal those publisher fields. The preserved full-suite evidence was not repeated. Current CFG checks were focused and are itemized in the checkpoint; full hosted CI is pending on PR #7.
## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) records live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md) and cloud-only protocol in the historically named [sync record](docs/handover/LOCAL_CLOUD_SYNC.md) record synchronization and task ownership. The local Codex CLI is retired as an active implementation authority. The [sanitized effective specification](docs/baseline/0.2.0/INDEX.md) supplements the immutable v0.1.0 baseline.


## RMS integration evidence

The earlier integration candidate `86ab2943094c3bbc28ef2748836178c4e62b76d8` passed a local composite of 60 unit tests, 43 browser tests and build, and was merged through PR #5. PR #6 then integrated protected synthetic employee PIN lifecycle and migration 0035; hosted exact-head checks and the develop staging deployment passed. Latest integrated develop is `7f865982b86cc63889f5dd6fe077c52c1a046776`. Full milestone 0.10.0 RMS qualification remains open while CFG categories/readiness and independent production security/MFA remain incomplete.


## Previous task evidence — 2026-11-29

- The 2026-11-29 task's restricted-egress, authentication and staging observations are historical. The new task has refreshed them below.
- PR #2 and #3 are merged; PR #5 is merged as `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. The staging workflow could not read its Cloudflare token/account ID and stopped at the secret guard before writes.
- This task ran one focused auth unit test, TypeScript generation/check, lint, specification verification (12 frozen v0.1.0 and 14 sanitized v0.2.0 documents), and standalone frozen-baseline verification. The preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-restored R2 objects, lint, TypeScript and application build; this entire suite was not repeated. A reproducible WebKit dependency bundle was exercised with the WebKit cross-browser test passing.
- RMS-01/EMP-002 has a partial cloud implementation. RMS-02 reuses the existing revisioned settings model but still lacks the complete operational category/readiness workflow.


## Cloud-only checkpoint — 2026-11-30

Codex Cloud is the sole active implementation environment; the local Codex CLI is retired as an active agent. PRs #1–#6 are integrated on develop at `7f865982b86cc63889f5dd6fe077c52c1a046776`. PR #4 preserves the earlier auth session-boundary commits and staging-workflow correction. The current branch `feature/CFG-001-central-settings` is based on that SHA and carries source checkpoint `263abc771d51d6628761741051f7ec649b2c5b80`; it adds revisioned preparation-station settings and the first persisted readiness overview without a migration.

The single health-only staging Preview remains `https://staging-nonna.admin-developer4562.workers.dev`; staging migrations 0001–0035 are applied, the latest hosted smoke passed health 200/application 404, and a fresh Wrangler listing reports no pending migrations. The current task's restricted egress blocks direct `workers.dev` requests, so remote endpoint evidence is from the successful staging workflow. Continue CFG-001/CFG-002 with synthetic data and keep production deployment prohibited.
