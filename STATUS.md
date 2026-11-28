# Project status

Document version: 0.2.2
Application version: 0.1.0 (unreleased)
Target milestones: 0.2.0, 0.3.0, 0.4.0 and 0.5.0
Specification baseline: 0.1.0 (immutable)
Updated: 2026-11-28

## Current state

The feature branch `feature/INIT-001-engineering-foundation` preserves the INIT-001 and Phase 2 history. Phase 3 local code checkpoint: `dfabac2c409a643533ba18a3c960abf2c9ca0231`. It adds persistent local menu and page workflows, public APIs, development-only authentication/RBAC, a Thai-first admin application and a complete selected-photo metadata catalog. Local development milestones 0.2.0–0.4.0 passed qualification; 0.5.0 remains in progress. The application version remains 0.1.0 and no release or deployment is claimed.

The private archive at `~/Downloads/NONNA-MEDIA-PRODUCTION-v0.1.0.zip` and extracted source at `~/dev/nonna-private/media/` were validated locally. All 374 checksum entries match. The typed catalog contains 60 selected photos and 291 responsive AVIF/WebP derivatives; all 291 derivatives are in local R2. No archive, master or original photo bytes are tracked in Git. Sponsor commercial-use authorization is recorded in DEC-001; image restrictions, venue accuracy and restaurant-owner publication acceptance remain separate review gates.

Migrations 0001–0004 and synthetic fixtures have been applied to local D1. The local platform now supports published Thai/English menu content, page revisions, experiences, sessions, role permissions, audit records, media metadata and placements. Public APIs expose published projections only. The site renders the customer menu, published CMS slugs and published experiences through typed contracts.

The local `/admin/` application includes a D1-backed overview, menu item and category editors, page CMS and searchable Media Studio. Category creation, Thai/English descriptions, draft → review → approve → publish, published order changes, history, stale revision rejection, and archive dependency checks passed the focused browser workflow; drafts remain outside public menu responses. The menu item create → draft → review → approve → publish → edit → rollback/archive workflow also remains covered. The CMS keeps drafts private and supports guarded publication and rollback. Media metadata and focal edits use optimistic revisions; archive/restore gates the public derivative route. Other dashboard sections remain clearly unavailable. Browser upload and media replacement review remain open (`MEDIA-006`).

## Milestones

- **0.2.0 foundation and visual site:** qualified locally; baseline integrity, responsive UI, accessibility, visual review and production build passed.
- **0.3.0 digital menu:** qualified locally; localized browse/search/filter/detail and synthetic menu content passed browser checks.
- **0.4.0 persistent D1 and public APIs:** qualified locally; additive migrations, fixtures and published-only APIs passed local checks.
- **0.5.0 administration platform:** in progress. Menu category management is implemented and browser-tested; browser media upload/replacement remains incomplete.

Milestone qualification is local development evidence. Staging, owner publication acceptance, physical iPad use and production release are separate gates.

## Active blockers and owner gates

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). No external decision blocks local synthetic development. Current engineering work remains for browser media upload/replacement. Production identity/MFA, approved business facts, owner content/media acceptance, production resources, restore operations and physical iPad acceptance remain separate gates.

## Verification and handover

The Phase 3 boundary check passed: 12 frozen documents verified, lint and typecheck passed, 11 unit tests and 13 browser tests passed, and the production build completed. The public entry is 431.14 kB minified / 129.93 kB gzip; details, migration evidence, media counts, screenshot paths and visual review are recorded in [EVIDENCE.md](docs/implementation/EVIDENCE.md). Task dependencies and acceptance criteria are in [tasks.json](docs/implementation/tasks.json).

GitHub Actions and `npm run setup:cloud` are configured for clean-checkout operation without private media, but GitHub-hosted execution remains unverified. The local dev server is available at `http://127.0.0.1:5173/`. No remote Cloudflare resources were created or changed, and nothing has been pushed, merged or deployed.
