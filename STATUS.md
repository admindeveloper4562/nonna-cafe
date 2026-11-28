# Project status

Document version: 0.2.20
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.8.0 (qualified locally)
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-28

## Current state

The Phase 5 code checkpoint is `97501296bb72abd0e454dbf92c5a4f4b7c904e26` on `feature/INIT-001-engineering-foundation`. Local milestones 0.2.0–0.8.0 are qualified. WP-05 and MKT-001–007 / BI-001–007 have local verification evidence; OPS-001 passed the synthetic local recovery drill. CLOUD-001 remains in progress: GitHub has only `main`, no `develop`, and the saved CLI token is invalid. The application remains version 0.1.0 and unreleased.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

Local D1 migrations 0001–0022 are applied. The public Worker provides published content, menu, experiences and privacy-conscious analytics ingestion; the admin APIs persist marketing records, bounded conversion-funnel aggregates, evidence-based attribution and versioned daily business metrics. Reservation campaign association uses a matching active reservation-destination parameter from that request only; a URL parameter does not prove a click or visit. Financial summaries use approved revisions only and separate synthetic from non-synthetic records. No actual restaurant financial data or customer source answers have been entered. Local synthetic reservation request/status, feedback, settings and administration APIs use typed contracts and role checks. Draft content, private media originals, unmoderated feedback and customer contact details remain outside public projections.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). Approved business facts and policies, owner content/media acceptance, production identity/MFA, approved infrastructure, provider backup/restore and physical iPad acceptance remain open. `origin` currently exposes only `main`; `develop` is absent. `gh auth status` reports an invalid saved token. No branch has been pushed and no PR has been opened; explicit synchronization authorization remains required. Older feature commits contain workstation/cache and private archive path strings; they are absent from the current tree, but remain visible in the history.

## Verification and handover

Phase 5 qualification on 2026-11-28: all 12 frozen documents verified; lint, typecheck, 52 unit tests across 18 files, 29 serial Playwright tests and production build passed. The public entry is 340.24 kB / 97.73 kB gzip; analytics dashboard is 470.89 / 129.21 kB, admin 322.58 / 66.12 kB, staff 16.94 / 4.63 kB, lazy shared client 127.02 / 34.68 kB and Worker 836.11 / 157.46 kB. Admin, staff, charting and route modules remain split from the public entry. Analytics defaults off in production builds and requires an explicit build opt-in; staging/production Worker bindings remain off. Local milestone 0.8.0 is qualified, but the app remains unreleased. Dashboard viewport simulations and existing screenshots are not physical iPad acceptance. No real business financial data was used.

The 0.6.0 public client baseline was 426.10 kB minified / 128.17 kB gzip; the qualified 0.8.0 entry is 340.24 / 97.73 kB. Current admin is 322.58 / 66.12 kB; staff 16.94 / 4.63 kB; deferred shared client 127.02 / 34.68 kB; Worker 836.11 / 157.46 kB. Story, Experiences, Gallery, menu, reservation and feedback routes plus admin and staff applications are split from the public entry.

Local routes respond at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Prior homepage captures remain under `.local/evidence/phase3-2026-11-27/`; the Phase 4 viewport checks are recorded in `tests/e2e/reservation-operations.spec.ts` and `docs/implementation/EVIDENCE.md`.

GitHub-hosted Actions remain unverified. `npm run setup:cloud` uses the pinned runtime and `npm ci`; browser tests recreate isolated synthetic D1/R2 state without the private archive. No remote Cloudflare resources were changed, and nothing has been pushed, merged or deployed. The final composite `npm run check` was not run; its current baseline verification, lint, typecheck, 52 unit tests, 29 Playwright tests and production build passed separately. The local recovery verifier also passed after these checks.
