# Persistent task registry

Baseline: **docs/baseline/0.1.0** (frozen)
Application candidate: **0.1.0** (unreleased)
Updated: 2026-11-27

## Completed task

| ID | Status | Branch | Scope | Specification references |
| --- | --- | --- | --- | --- |
| INIT-001 | Complete — local candidate | feature/INIT-001-engineering-foundation | Repository contract and task tracking; reproducible npm policy; React/Vite app scaffold; Cloudflare Worker API foundation; shared tokens and UI link; Thai-first concept homepage | GOV-001–003; NONNA-SPEC-04 §§1–3; NONNA-SPEC-06 §§6.01–6.03; NONNA-SPEC-11 D2, WP-01/WP-02, §§11.21–11.22 |

### Acceptance evidence

- [x] Frozen baseline hashes remain valid.
- [x] npm ci succeeds using the locked Node/npm versions and the project install-script allowlist.
- [x] Worker health and unknown API routes return stable JSON responses.
- [x] Typecheck, focused tests, and production build pass.
- [x] Homepage is Thai-first, responsive, keyboard operable, honors reduced motion, and retains essential content without JavaScript.
- [x] Concept artwork and unapproved business details are clearly disclosed.

### Verification log

Date: 2026-11-27. Environment: Node 24.22.3, npm 11.19.1, local Cloudflare Vite/Workerd, headless Chromium.

- npm ci: passed using the existing lockfile; 392 packages installed, 0 audit findings. npm reported the unrelated deprecation notice for node-domexception@1.0.0.
- npm install-scripts ls: no packages with unreviewed install scripts.
- npm run typecheck: passed.
- npm test: 1 file, 2 tests passed.
- npm run build: passed; generated Worker config points to the client assets and runs the Worker first for /api/*.
- npm run verify:baseline: verified all 12 frozen documents.
- Local browser: homepage and Worker health returned 200; mobile menu opened and closed with Escape; no horizontal overflow; reduced-motion mode removed animation; essential no-JavaScript fallback rendered.
- Axe WCAG 2.1 A/AA scan: no violations at desktop or mobile viewport sizes.
- git diff --check: passed.

Browser interaction checks used Chromium only. Firefox, WebKit, physical iPad workflows, staging, and production were not qualified.

### Open owner dependencies

- Official logo, current approved menu and prices, exact address and hours, booking/contact channels, current venue photography, and usage rights.
- Owner review of Thai copy, visual direction, privacy/retention policy, and reservation workflow.

These dependencies block production use and factual marketing claims. The local concept is not approved for staging or production until the required evidence and approvals exist.

## Next gate

Replace concept artwork and copy only from owner-approved sources. Confirm contact, menu, location, and booking facts before implementing live links, forms, or reservations. Create a new task ID and record the supplied evidence before starting that work.
