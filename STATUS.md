# Project status

Document version: 0.2.27
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.9.0 qualification remains open; milestone 0.10.0 is queued
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-29

## Current state

PR #2 was merged into GitHub `develop` as `f9547f6143112c5425b993758506324b5a6bddb6`. Its engineering/recovery and baseline jobs passed. The staging qualification passed; deploy stopped before migrations because the GitHub `staging` Environment exposed empty Cloudflare token/account values. No Cloudflare mutation occurred and no staging Preview URL exists. Egress policy was verified in this task: allowlisted npm registry HTTP 200, harmless unlisted example domain blocked HTTP 403. Authenticated GitHub and scoped Cloudflare account reads succeeded without printing credential values. PR #3 was merged at `4df8f93bcb091b990b8d466ea84380cb3b55031f` after push and PR quality/baseline checks passed. No local RMS integration branch was present in the fetched branches or PR list, so RMS work remains unassigned pending source synchronization. Milestones 0.2.0–0.8.0 evidence remains preserved; 0.9.0 remains unqualified.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The isolated candidate harness applies migrations 0001–0023; the staging D1 read-only migration inventory currently reports all 23 as pending, confirming no staging migrations were applied. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. The owner-only privacy interface supports synthetic access/correction/deletion, review, holds, retention exceptions and restore reconciliation. Production requests fail closed without a non-synthetic approved policy and explicit policy-approval signal. No automatic purge or real customer-data operation is enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

The local `/admin/` application now has working reservation operations, feedback moderation and aggregates, versioned restaurant settings, and synthetic user management alongside the previously qualified menu, CMS and Media Studio workflows. `/staff/` supports the pending queue, search/filter, allocation, confirmation, arrival and no-show operations with server-enforced permissions. Reservation, seating and notification data are synthetic; no email or LINE provider sends messages.

No RMS code was changed in this task. The actual integration branch described by the synchronization directive was not present in fetched GitHub branches or pull requests. The remote registry still lists RMS-01 as planned; continue dependency-ready work only after the existing source is published and reviewed. Previous local 0.2.0–0.8.0 qualification records are preserved without being treated as new current-task verification.

Previous evidence remains preserved: 56 unit tests; 35 Playwright tests (33 Chromium, one Firefox, one WebKit); 23 migrations; four byte-for-byte restored R2 objects; lint, TypeScript and build. This task did not repeat the full qualification suite. Pinned browsers were installed to a writable task-local cache; WebKit dependencies and its prior extraction workaround were not reproduced.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). The privacy controls are implemented and locally tested, but production retention and data-subject handling remain gated on owner/legal policy. Actual Codex Cloud execution, independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. Hosted CI passed at the merge of PR #1 into `develop`. Historical commits contain path-only workstation/cache references, recorded under BLK-010.

## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) records live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md) records GitHub synchronization, infrastructure and the next RMS task. The [approved RMS scope summary](docs/specification/0.2.0/README.md) supplements the frozen baseline.
