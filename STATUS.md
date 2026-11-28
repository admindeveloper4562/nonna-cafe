# Project status

Document version: 0.2.4
Application version: 0.1.0 (unreleased)
Target milestones: 0.2.0, 0.3.0, 0.4.0, 0.5.0 and 0.6.0
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-28

## Current state

The feature branch `feature/INIT-001-engineering-foundation` preserves the INIT-001 and Phase 2 history. Phase 3 code checkpoint: `dfabac2c409a643533ba18a3c960abf2c9ca0231`; Phase 4 began from `2023296876a1cde54fdc4d17a6641c6e47f581dd`, and the qualified local 0.5.0 checkpoint is `e67f3e00d0b00eebfa88f4b0aebccc8cc5fb543a`. Local development milestones 0.2.0–0.5.0 are qualified; 0.6.0 is in progress. Application version remains 0.1.0 and no application release or deployment is claimed.

The private archive at `~/Downloads/NONNA-MEDIA-PRODUCTION-v0.1.0.zip` and extracted source at `~/dev/nonna-private/media/` were validated locally. All 374 checksum entries match. The typed catalog contains 60 selected photos and 291 responsive AVIF/WebP derivatives; all 291 derivatives are in local R2. No archive, master or original photo bytes are tracked in Git. Sponsor commercial-use authorization is recorded in DEC-001; image restrictions, venue accuracy and restaurant-owner publication acceptance remain separate review gates.

Migrations 0001–0008 and synthetic fixtures have been applied to local D1. The local platform now supports published Thai/English menu content, page revisions, experiences, sessions, role permissions, audit records, media metadata and placements. Public APIs expose published projections only. The site renders the customer menu, published CMS slugs and published experiences through typed contracts.

The local `/admin/` application includes a D1-backed overview, menu item and category editors, page CMS and searchable Media Studio. Category creation, Thai/English descriptions, draft → review → approve → publish, published order changes, history, stale revision rejection, and archive dependency checks passed browser verification; drafts remain outside public menu responses. The CMS supports guarded publication and rollback. Media Studio accepts browser uploads from Files and Photos, reports transfer progress, retries idempotently, cancels partial transfers, validates image content, records localized alt text and provenance, and requires review before local publication. Reviewed replacements update CMS and menu projections through a guarded mapping while retaining private originals. Other dashboard sections remain unavailable until implemented.

## Milestones

- **0.2.0 foundation and visual site:** qualified locally; baseline integrity, responsive UI, accessibility, visual review and production build passed.
- **0.3.0 digital menu:** qualified locally; localized browse/search/filter/detail and synthetic menu content passed browser checks.
- **0.4.0 persistent D1 and public APIs:** qualified locally; additive migrations, fixtures and published-only APIs passed local checks.
- **0.5.0 administration platform:** qualified locally on 2026-11-28. Menu categories, CMS publication/rollback, RBAC, browser upload/retry/cancel, rights review, derivative privacy and safe replacement passed local verification.
- **0.6.0 restaurant operations:** in progress. Reservation persistence and workflows, staff operations, notifications, feedback, settings and user management remain to be implemented.

Milestone qualification is local development evidence. Staging, owner publication acceptance, physical iPad use and production release are separate gates.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). No external decision blocks local synthetic development. Production identity/MFA, approved business facts, owner content/media acceptance, production resources, restore operations and physical iPad acceptance remain separate gates. Real-world reservation submissions remain disabled outside the local synthetic environment.

## Verification and handover

The 0.5.0 boundary check passed: 12 frozen documents verified, lint and typecheck passed, 13 unit tests across 5 files, 14 serial browser tests in isolated D1/R2 state, axe checks and a production build. Migrations 0001–0008 are applied locally with none pending. The public entry is 431.04 kB minified / 129.95 kB gzip; details, migration evidence, media counts, screenshot paths and visual review are recorded in [EVIDENCE.md](docs/implementation/EVIDENCE.md). Task dependencies and acceptance criteria are in [tasks.json](docs/implementation/tasks.json).

GitHub Actions and `npm run setup:cloud` are configured for clean-checkout operation without private media, but GitHub-hosted execution remains unverified. The local dev server is available at `http://127.0.0.1:5173/`. No remote Cloudflare resources were created or changed, and nothing has been pushed, merged or deployed.
