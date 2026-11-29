# Project status

Document version: 0.2.32
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current state

Fetched GitHub `develop` is `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; PRs #1–#5 are merged and no pull requests were open before the current publication. The active branch `feature/EMP-002-enrollment-lifecycle` is based on that exact SHA. Source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4` adds migration 0035 and the protected synthetic employee PIN lifecycle. It is published on the feature branch; PR #6 and exact-head hosted checks remain pending. CLOUD-001 technical acceptance and the staging-secret correction are verified; publisher-side private visibility and exact setup/start editor values remain open. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified.

The integrated RMS source from PR #5 remains in develop. Employee enrollment now has a one-day setup window, personal PIN confirmation, five-failure/five-minute cooldown, a three-active-session limit, authorized manager/owner reset, session revocation, expired never-activated ID reuse, and audit events. One focused unit test, four Chromium E2E tests, targeted ESLint and TypeScript passed on the current candidate. Hosted CI and staging migration 0035 verification remain open. Continue into CFG-001/CFG-002 after EMP-002 integration; do not restart RMS-01.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The integrated develop E2E harness applies migrations 0001–0034; the EMP-002 candidate applies migration 0035 in its isolated local D1 tests. The staging D1 remains at 34 applied migrations until the candidate is merged and its guarded deployment succeeds. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. Migrations 0024–0034 add local RMS employee, settings-capability, layout, dining-session, guest-device, ordering, preparation and fulfillment slices. The owner-only privacy interface supports synthetic access/correction/deletion, review, holds, retention exceptions and restore reconciliation. Production requests fail closed without a non-synthetic approved policy and explicit policy-approval signal. No automatic purge or real customer-data operation is enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). Production privacy retention and data-subject handling remain gated on owner/legal policy. CLOUD-001 technical acceptance is verified, including the guarded staging Preview; publisher-side confirmation of owner-private publication and exact setup/start editor values remains open. PR #6 exact-head CI and migration 0035 staging deployment are pending. Independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. Historical path-only workstation/cache references are recorded under BLK-010.

## Current cloud acceptance — 2026-11-30

The current NONNA-Development status reports outbound networking `restricted` and `enforced`; runtime secrets and Cloudflare account ID are ready. A credential-free request to `registry.npmjs.org` returned HTTP 200; a harmless request to unlisted `example.org` was blocked at proxy CONNECT with HTTP 403. GitHub identity `admindeveloper4562` and a scoped Cloudflare D1 API read (8 databases visible) succeeded without printing credential values. `bash scripts/cloud-preflight.sh` passed, and the documented Vite start command returned HTTP 200 locally. Setup/start procedures and the reproducible WebKit library workaround remain documented; the historical WebKit smoke passed.

PRs #1–#5 are merged at `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`. Develop engineering run `46312995663` and frozen-specification run `46312995621` passed. Staging deployment run `46312995663` verified existing bindings, applied migrations 0001–0034 and deployed the single health-only `nonna` staging Preview. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`; immutable deployment: `https://02a6e009-nonna.admin-developer4562.workers.dev`. The health endpoint returned 200 and application routes returned 404. Migration 0035 remains pending on staging until PR #6 merges. No production resource was changed.

CLOUD-001 remains open only for publisher-side confirmation of owner-private visibility and the exact published setup/start editor values; task runtime status cannot reveal those publisher fields. Historical full-suite evidence remains preserved and was not repeated.
## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) records live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md) and cloud-only protocol in the historically named [sync record](docs/handover/LOCAL_CLOUD_SYNC.md) record synchronization and task ownership. The local Codex CLI is retired as an active implementation authority. The [sanitized effective specification](docs/baseline/0.2.0/INDEX.md) supplements the immutable v0.1.0 baseline.


## RMS integration evidence

The earlier integration candidate `86ab2943094c3bbc28ef2748836178c4e62b76d8` passed a local composite of 60 unit tests, 43 browser tests and build, and was merged through PR #5. Its current integrated descendant is `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; hosted quality/baseline and corrected staging Preview deployment passed. The current EMP-002 source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4` adds migration 0035 and protected local synthetic employee PIN lifecycle. Focused checks passed; PR #6 hosted verification and staging migration 0035 remain pending. Full milestone 0.10.0 RMS qualification remains open.


## Previous task evidence — 2026-11-29

- The 2026-11-29 task's restricted-egress, authentication and staging observations are historical. The new task has refreshed them below.
- PR #2 and #3 are merged; PR #5 is merged as `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. The staging workflow could not read its Cloudflare token/account ID and stopped at the secret guard before writes.
- This task ran one focused auth unit test, TypeScript generation/check, lint, specification verification (12 frozen v0.1.0 and 14 sanitized v0.2.0 documents), and standalone frozen-baseline verification. The preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-restored R2 objects, lint, TypeScript and application build; this entire suite was not repeated. A reproducible WebKit dependency bundle was exercised with the WebKit cross-browser test passing.
- RMS-01/EMP-002 has a partial cloud implementation. RMS-02 reuses the existing revisioned settings model but still lacks the complete operational category/readiness workflow.


## Cloud-only checkpoint — 2026-11-30

Codex Cloud is the sole active implementation environment; the local Codex CLI is retired as an active agent. PRs #1–#5 are integrated on develop at `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`. The existing PR #4 history contains the earlier auth session-boundary and staging-workflow correction; it is merged. The current branch `feature/EMP-002-enrollment-lifecycle` publishes source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4`, with migration 0035 and focused local synthetic verification. PR #6 and exact-head hosted checks are pending.

The already-deployed health-only Preview remains `https://staging-nonna.admin-developer4562.workers.dev`; migrations 0001–0034 are applied, health returns 200 and application routes 404. After PR #6 merges, verify migration 0035 through the existing guarded staging workflow. Continue with CFG-001 configuration categories and then CFG-002 persisted readiness; preserve synthetic-only data and keep production deployment prohibited.
