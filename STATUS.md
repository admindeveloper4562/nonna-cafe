# Project status

Document version: 0.2.28
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-29

## Current state

Fetched GitHub `develop` is `4df8f93bcb091b990b8d466ea84380cb3b55031f`, including merged PR #2 cloud acceptance and PR #3 terminal-status privacy correction. The earlier PR #1 hosted engineering and frozen-baseline runs 46251452133 and 46251452109 passed on their exact merge SHA. The current local integration branch is based on this `develop` checkpoint; its synchronization PR and hosted checks are pending. The cloud handover and isolated health-only staging Preview configuration are inherited. Local milestones 0.2.0–0.8.0 remain qualified. The 0.9.0 candidate remains unqualified; milestones 0.10.0–0.14.0 are in progress but not qualified.

The local RMS source checkpoint `8f544dfd6c4a2e9c98e7a5ebd53e1c7f00325330` contains migrations 0024–0034 and implementation slices for employee roster/ID history, revisioned settings, zones/tables, dining sessions, permanent occupied-session QR ordering, shared orders, kitchen/beverage routing, fulfillment and cleaning guards. These slices are being integrated and requalified; no 0.10.0–0.14.0 milestone is claimed. PR #3 is merged upstream and is inherited rather than replayed.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The isolated E2E harness applies migrations 0001–0034. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. Migrations 0024–0034 add local RMS employee, settings-capability, layout, dining-session, guest-device, ordering, preparation and fulfillment slices. The owner-only privacy interface supports synthetic access/correction/deletion, review, holds, retention exceptions and restore reconciliation. Production requests fail closed without a non-synthetic approved policy and explicit policy-approval signal. No automatic purge or real customer-data operation is enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). The privacy controls are implemented and locally tested, but production retention and data-subject handling remain gated on owner/legal policy. Actual Codex Cloud execution, independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. Hosted CI passed on earlier exact checkpoints; hosted CI for the RMS synchronization branch is pending. Historical commits contain path-only workstation/cache references, recorded under BLK-010.

## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) records live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md) and [local/cloud protocol](docs/handover/LOCAL_CLOUD_SYNC.md) record synchronization and task ownership. The [sanitized effective specification](docs/baseline/0.2.0/INDEX.md) supplements the immutable v0.1.0 baseline.


## Phase 8 integration candidate — local verification passed

Local integration checkpoint `86ab2943094c3bbc28ef2748836178c4e62b76d8` combines fetched `develop` `4df8f93bcb091b990b8d466ea84380cb3b55031f` with RMS source `8f544dfd6c4a2e9c98e7a5ebd53e1c7f00325330`. The full `npm run check` passed (60 unit tests, 43 browser tests and build); standalone frozen-baseline verification and isolated recovery verification also passed. The recovery drill applied 34 migrations to synthetic local D1 and verified synthetic R2. Exact details are in [EVIDENCE.md](docs/implementation/EVIDENCE.md#phase-8-localcloud-rms-synchronization--locally-verified-publication-pending).

The candidate is still local: synchronization PR and hosted checks have not run. The registry contains 97 unique tasks: 70 complete, 14 in progress, 13 not started. RMS milestone work remains incomplete and unqualified. Application 0.1.0 remains unreleased. No remote D1/R2, staging deployment or production resource was changed by this local qualification.
