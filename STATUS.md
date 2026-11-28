# Project status

Document version: 0.2.6
Application version: 0.1.0 (unreleased)
Target milestones: 0.2.0, 0.3.0, 0.4.0, 0.5.0 and 0.6.0
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-28

## Current state

The local implementation checkpoint is `33c3284e3da5e3847939a1faaf787518f9148363` on `feature/INIT-001-engineering-foundation`. Local development milestones 0.2.0–0.6.0 are qualified. The application remains version 0.1.0 and unreleased; no staging or production qualification is claimed.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

Local D1 migrations 0001–0012 are applied with none pending. The public Worker provides published content, menu and experiences; local synthetic reservation request/status, feedback, settings and administration APIs use typed contracts and role checks. Draft content, private media originals, unmoderated feedback and customer contact details remain outside public projections.

The local `/admin/` application now has working reservation operations, feedback moderation and aggregates, versioned restaurant settings, and synthetic user management alongside the previously qualified menu, CMS and Media Studio workflows. `/staff/` supports the pending queue, search/filter, allocation, confirmation, arrival and no-show operations with server-enforced permissions. Reservation, seating and notification data are synthetic; no email or LINE provider sends messages.

## Milestones

- **0.2.0 foundation and visual site:** qualified locally; responsive Thai-first site, accessibility, visual review and build passed.
- **0.3.0 digital menu:** qualified locally; bilingual browse, search, filtering, detail and synthetic menu passed.
- **0.4.0 persistent D1 and public APIs:** qualified locally; additive schema, fixtures and published-only APIs passed.
- **0.5.0 administration platform:** qualified locally; CMS, menu/category publication, RBAC and private media upload/review/replacement passed.
- **0.6.0 restaurant operations:** qualified locally; reservation request through staff confirmation and arrival, capacity conflict protection, synthetic outbox recovery, feedback moderation, settings and user management passed the acceptance workflow.

Milestone qualification describes local engineering evidence only. Owner publication approval, physical iPad acceptance, staging, production identity/MFA and production release remain separate gates.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). Approved business facts and policies, owner content/media acceptance, production identity/MFA, approved infrastructure, backup/restore and physical iPad acceptance remain open. Remote `origin` currently has only `main`; there is no remote `develop` target. Although `gh auth status` exits successfully, the repository API returned HTTP 401, so authenticated sync is not usable. No branch has been pushed and no PR has been opened. Older feature commits contain workstation/cache and private archive path strings; they are absent from the current tree, but remain visible in the history.

## Verification and handover

`npm run check` passed: 12 frozen specifications and the 60-asset media manifest verified; lint, TypeScript, 15 unit tests across 6 files, and 20 serial Playwright tests passed. Desktop/mobile axe checks, reduced-motion, keyboard, no-JavaScript and viewport-simulated staff workflows passed. Production build passed. Local D1 migration listing reports no pending migrations through 0012.

The public client entry is 432.98 kB minified / 130.36 kB gzip; admin is 273.15 / 55.97 kB; staff is 13.33 / 3.69 kB; Worker is 663.47 / 126.98 kB. Reservation and feedback pages, plus admin and staff applications, are separate route/application chunks. The public entry is 1.94 kB minified / 0.41 kB gzip above the recorded 0.5.0 measurement; this small increase is tracked as a performance follow-up.

Local routes respond at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Prior homepage captures remain under `.local/evidence/phase3-2026-11-27/`; the Phase 4 viewport checks are recorded in `tests/e2e/reservation-operations.spec.ts` and `docs/implementation/EVIDENCE.md`.

GitHub-hosted Actions remain unverified. `npm run setup:cloud` uses the pinned runtime and `npm ci`; browser tests recreate isolated synthetic D1/R2 state without the private archive. No remote Cloudflare resources were changed, and nothing has been pushed, merged or deployed.
