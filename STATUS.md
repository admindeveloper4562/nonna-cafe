# Project status

Document version: 0.2.19
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.7.0
Target milestone: 0.8.0
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-28

## Current state

The Phase 5 code checkpoint is `b11b9b1f28df5b27457f17ec02be501a3d7d582e` on `feature/INIT-001-engineering-foundation`. Local milestones 0.2.0–0.7.0 are qualified. MKT-001–007 and BI-001–007 have local verification evidence. Milestone 0.8.0 remains in progress because the public-entry bundle exceeds the stricter Phase 5 target; PERF-002 tracks the reduction. CLOUD-001 remains in progress: GitHub has only `main`, no `develop`, and the saved CLI token is invalid. The application remains version 0.1.0 and unreleased.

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
- **0.8.0 analytics and business intelligence:** in progress; bounded trends, financial scenarios and eight report types are implemented and locally tested. The current public entry is 427.31 kB / 128.50 kB gzip, 1.21 kB / 0.33 kB above the Phase 5 target of 426.10 / 128.17 kB. PERF-002 remains open.

Milestone qualification describes local engineering evidence only. Owner publication approval, physical iPad acceptance, staging, production identity/MFA and production release remain separate gates.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). Approved business facts and policies, owner content/media acceptance, production identity/MFA, approved infrastructure, backup/restore and physical iPad acceptance remain open. `origin` currently exposes only `main`; `develop` is absent. `gh auth status` reports an invalid saved token. No branch has been pushed and no PR has been opened; explicit synchronization authorization remains required. Older feature commits contain workstation/cache and private archive path strings; they are absent from the current tree, but remain visible in the history.

## Verification and handover

Phase 5 verification on 2026-11-28: all 12 frozen documents verified; media manifest, lint and typecheck passed; 52 unit tests across 18 files passed; all 29 serial Playwright tests passed; the production build passed. Analytics trends and report APIs use bounded local D1 aggregates, server-side role checks, privacy-safe projections and no-store responses. The scenario planner uses integer satang and labels projections; its assumptions are not persisted. The public entry is 427.31 kB / 128.50 kB gzip; the lazy AnalyticsDashboard chunk is 470.89 kB / 129.21 kB gzip; admin is 322.58 / 66.11 kB, staff 16.94 / 4.63 kB and Worker 836.11 / 157.46 kB. The public entry is below the existing PERF-001 ceiling but 1.21 kB / 0.33 kB above the Phase 5 target. The dashboard workflow was checked at 820×1180 and 1366×1024 viewport simulations; these are not physical iPad acceptance. Screenshot evidence remains local under `.local/evidence/phase5/`. No actual business financial data was used.

The last qualified public client entry is 426.10 kB minified / 128.17 kB gzip; admin is 273.15 / 55.96 kB; staff is 13.33 / 3.69 kB; shared client is 110.49 / 30.64 kB; Worker is 663.47 / 126.98 kB. Story, Experiences, Gallery, menu, reservation and feedback routes plus admin and staff applications are split from the public entry.

Local routes respond at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Prior homepage captures remain under `.local/evidence/phase3-2026-11-27/`; the Phase 4 viewport checks are recorded in `tests/e2e/reservation-operations.spec.ts` and `docs/implementation/EVIDENCE.md`.

GitHub-hosted Actions remain unverified. `npm run setup:cloud` uses the pinned runtime and `npm ci`; browser tests recreate isolated synthetic D1/R2 state without the private archive. No remote Cloudflare resources were changed, and nothing has been pushed, merged or deployed. A single final `npm run check` was not rerun after the last test-only fixes; its integrity, lint, type, unit, full browser and build stages each passed separately on the final tree.
