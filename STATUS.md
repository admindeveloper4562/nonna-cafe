# Project status

Document version: 0.2.13
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.6.0
Target milestones: 0.7.0 and 0.8.0
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-28

## Current state

The current Phase 5 code checkpoint is `e81efc686beda85dba3ebeec1bfd99a0fbc177be` on `feature/INIT-001-engineering-foundation`. Local milestones 0.2.0–0.6.0 are qualified. MKT-002 through MKT-007 passed focused local verification, including synthetic voucher issuance/redemption and campaign link/QR workflows. BI-001 through BI-007 remain ahead; CLOUD-001 is still in progress. Milestones 0.7.0 and 0.8.0 remain unqualified. The application remains version 0.1.0 and unreleased.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

Local D1 migrations 0001–0017 are applied. The public Worker provides published content, menu and experiences; the admin marketing API persists campaigns, content calendar/studio entries, promotions, vouchers and tracking links. Local synthetic reservation request/status, feedback, settings and administration APIs use typed contracts and role checks. Draft content, private media originals, unmoderated feedback and customer contact details remain outside public projections.

The local `/admin/` application now has working reservation operations, feedback moderation and aggregates, versioned restaurant settings, and synthetic user management alongside the previously qualified menu, CMS and Media Studio workflows. `/staff/` supports the pending queue, search/filter, allocation, confirmation, arrival and no-show operations with server-enforced permissions. Reservation, seating and notification data are synthetic; no email or LINE provider sends messages.

## Milestones

- **0.2.0 foundation and visual site:** qualified locally; responsive Thai-first site, accessibility, visual review and build passed.
- **0.3.0 digital menu:** qualified locally; bilingual browse, search, filtering, detail and synthetic menu passed.
- **0.4.0 persistent D1 and public APIs:** qualified locally; additive schema, fixtures and published-only APIs passed.
- **0.5.0 administration platform:** qualified locally; CMS, menu/category publication, RBAC and private media upload/review/replacement passed.
- **0.6.0 restaurant operations:** qualified locally; request through staff confirmation and arrival, capacity conflict protection, synthetic outbox recovery, feedback moderation, settings and user management passed. The final public entry is 426.10 kB / 128.17 kB gzip, below the 431.14 / 129.93 kB budget.

Milestone qualification describes local engineering evidence only. Owner publication approval, physical iPad acceptance, staging, production identity/MFA and production release remain separate gates.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). Approved business facts and policies, owner content/media acceptance, production identity/MFA, approved infrastructure, backup/restore and physical iPad acceptance remain open. Remote `origin` currently has only `main`; the `develop` branch returns 404. `gh auth status` and read-only GitHub API access now succeed. No branch has been pushed and no PR has been opened; explicit synchronization authorization remains required. Older feature commits contain workstation/cache and private archive path strings; they are absent from the current tree, but remain visible in the history.

## Verification and handover

The prior `.6` qualification used `npm run check` and passed. Phase 5 focused verification includes MKT-002 through MKT-007, with MKT-005/007 voucher contract and staff workflow checks and MKT-006 link contract, QR decoding, route, role and revision checks. `npm run lint`, `npm run typecheck`, `npm run verify:baseline` and the MKT-006 production build passed. The latest build is 426.69 kB / 128.30 kB gzip for the public entry, 317.58 / 65.27 kB for admin, 16.94 / 4.63 kB for staff and 741.70 / 138.73 kB for the Worker. Migrations 0016–0017 were applied to local D1 only.

The last qualified public client entry is 426.10 kB minified / 128.17 kB gzip; admin is 273.15 / 55.96 kB; staff is 13.33 / 3.69 kB; shared client is 110.49 / 30.64 kB; Worker is 663.47 / 126.98 kB. Story, Experiences, Gallery, menu, reservation and feedback routes plus admin and staff applications are split from the public entry.

Local routes respond at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Prior homepage captures remain under `.local/evidence/phase3-2026-11-27/`; the Phase 4 viewport checks are recorded in `tests/e2e/reservation-operations.spec.ts` and `docs/implementation/EVIDENCE.md`.

GitHub-hosted Actions remain unverified. `npm run setup:cloud` uses the pinned runtime and `npm ci`; browser tests recreate isolated synthetic D1/R2 state without the private archive. No remote Cloudflare resources were changed, and nothing has been pushed, merged or deployed.
