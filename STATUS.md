# Project status

Document version: 0.2.26
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (employee/configuration foundation)
Frozen specification baseline: 0.1.0 (immutable)
Effective specification: 0.2.0 (sanitized rendition; immutable)
Updated: 2026-11-29

## Current state

The Phase 7 source checkpoint remains `22164048dc1868a73a89736faabee25de9fa6f2a`. PR #1 is now merged into `develop` at `b7067a03b6e31d7aa54555d2cb60d87b135643ba`; hosted baseline run `46251452109` and engineering run `46251452133` passed on that merge. `main` remains unchanged. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 remains unqualified pending privacy implementation/policy gates, independent staging security and actual Codex Cloud acceptance. Specification v0.2.0 is a curated, publication-safe rendition; its Notion connector provenance remains marked unverified. Application 0.1.0 remains unreleased and the next target is 0.10.0.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The inherited local candidate harness applies migrations 0001–0023. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. Employee and central configuration work is now tracked under WP-07/WP-08; no RMS production authentication or live operations are enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). The privacy controls are implemented and locally tested, but production retention and data-subject handling remain gated on owner/legal policy. Actual Codex Cloud execution, independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. Hosted CI passed at the exact synchronized feature head. Draft PR #1 targets `develop`. Historical commits contain path-only workstation/cache references, recorded under BLK-010.

## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

GitHub engineering and baseline Actions passed on exact remote feature head `c5e206be1f0146ff7c1b2237baf425c9c6483338`: engineering runs `46226487287` and `46226492065`, baseline runs `46226487307` and `46226492107`. An actual Codex Cloud task remains unverified. `npm run setup:cloud` uses pinned Node/npm and `npm ci`; synthetic fixtures and browser tests do not require the private archive or Cloudflare credentials. Remote Cloudflare resources remain untouched. Candidate records and open gates are in [TRACEABILITY.md](docs/implementation/TRACEABILITY.md), [EVIDENCE.md](docs/implementation/EVIDENCE.md), [BLOCKERS.md](docs/implementation/BLOCKERS.md), and the pending owner decisions in [PRIVACY_POLICY_DECISIONS.md](docs/implementation/PRIVACY_POLICY_DECISIONS.md).
