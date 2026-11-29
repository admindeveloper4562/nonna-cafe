# Project status

Document version: 0.2.29
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-29

## Current state

GitHub `develop` is `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`, the PR #5 merge integrating the existing RMS source with PR #2 cloud setup and PR #3 privacy correction. PR #5 exact-head quality and baseline checks passed, and merge-commit quality (run 46276632626) and baseline (run 46276632544) passed. The staging qualification passed, but deployment stopped before migrations/Worker creation because the job received empty Cloudflare values. Milestones 0.2.0–0.8.0 remain previously qualified; 0.9.0 remains unqualified; 0.10.0 work is active and unqualified.

PR #5 integrated the preserved RMS source checkpoint `8f544dfd6c4a2e9c98e7a5ebd53e1c7f00325330`, migrations 0024–0034, sanitized immutable specification v0.2.0, and employee, settings, dining, ordering, kitchen/beverage and fulfillment slices into develop. RMS-01 and RMS-02 remain partial: employee roster, role-classification IDs/history and revisioned settings are present, while approved enrollment/PIN lifecycle and complete central iPad configuration categories/readiness still need implementation. Continue with synthetic records and keep milestone 0.10.0 unqualified.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The isolated E2E harness applies migrations 0001–0034. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. Migrations 0024–0034 add RMS employee, settings-capability, layout, dining-session, guest-device, ordering, preparation and fulfillment slices. The owner-only privacy interface supports synthetic access/correction/deletion, review, holds, retention exceptions and restore reconciliation. Production requests fail closed without a non-synthetic approved policy and explicit policy-approval signal. No automatic purge or real customer-data operation is enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). The privacy controls are implemented and locally tested, but production retention and data-subject handling remain gated on owner/legal policy. CLOUD-001 remains open for environment publication/setup confirmation and the isolated staging Preview. Independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. Hosted CI passed for PR #5 and its develop merge; actual application staging is not deployed. Historical commits contain path-only workstation/cache references, recorded under BLK-010.

## Verification and handover

The previous clean-checkout composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the earlier 0.9.0 candidate is 340.27 / 97.75 kB. The latest local RMS composite is separately recorded at 86ab2943094c3bbc28ef2748836178c4e62b76d8 with 60 unit tests, 43 browser tests, build and 34-migration synthetic recovery. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) records live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md) and [local/cloud protocol](docs/handover/LOCAL_CLOUD_SYNC.md) record synchronization and task ownership. The [sanitized effective specification](docs/baseline/0.2.0/INDEX.md) supplements the immutable v0.1.0 baseline.


## Phase 8 RMS integration — merged and hosted checks passed

PR #5 merged the preserved RMS source into `develop` at `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`; its exact head passed quality/baseline checks and the merge commit passed quality run 46276632626 and baseline run 46276632544. The local source composite at `86ab2943094c3bbc28ef2748836178c4e62b76d8` remains evidence for 60 unit tests, 43 Playwright tests, build and 34-migration synthetic recovery. These do not qualify the incomplete 0.10.0 milestone.

The registry has 97 unique tasks (70 complete, 14 in progress, 13 not started). Application 0.1.0 remains unreleased. The post-merge staging qualification passed, but the deploy step failed before migrations or Worker creation because the GitHub staging Environment delivered empty Cloudflare values. No staging Preview URL exists; no production resource was used.
