# Verification evidence

Document version: 0.1.1
Updated: 2026-11-27

## Initial checkpoint

- Branch: `feature/INIT-001-engineering-foundation`
- Commit: `af6418877e20d7a9313609ba1b05ba094bb02275`
- Baseline: `npm run verify:baseline` verified all 12 frozen specification documents.
- Install policy: `npm install-scripts ls` reported no packages with unreviewed install scripts; strict `.npmrc` allowlist is limited to workerd and esbuild.
- Reproducible install, typecheck, two Worker tests, production build and desktop/mobile Chromium accessibility checks passed in INIT-001.
- Current archive audit: extracted manifest matches the archive copy; 374 SHA-256 entries matched. Contact sheets verified the requested selected IDs visually.

## Phase 2 evidence

### Foundation and Worker

- `npm install-scripts ls` reports no packages with unreviewed install scripts. `.npmrc` remains strict and allows only `workerd@1.20261123.1` and `esbuild@0.28.2`. A clean `npm ci` passed during INIT-001; the lockfile was not changed during Phase 2.
- `npm run verify:baseline` verified all 12 frozen documents after the final application changes.
- `NONNA_REQUIRE_LOCAL_MEDIA=true npm run check` passed on the final worktree: baseline verification, lint, typecheck, 9 unit tests, 8 Playwright tests and production build. Axe reported no violations at 1440×900 and 390×844. The real-photo assertion was enabled.
- `npm run db:migrate:local` and `npm run db:fixtures:local` passed earlier in the local-only Wrangler environment. They did not access remote Cloudflare resources.
- The GitHub Actions workflow and Codex Cloud setup are authored, but the workflow has not yet run on GitHub.

### Photography and visual review

- The private ZIP and extracted manifest matched. All 374 listed SHA-256 entries verified. `npm run media:import -- --validate-only` validated 79 responsive AVIF/WebP derivatives across 14 featured photos without writing objects; `npm run media:import` imported those derivatives to local R2 only.
- `NONNA_REQUIRE_LOCAL_MEDIA=true npm run test:e2e` confirmed the homepage FB-000012 derivative loaded from local R2. The archive, original photos and masters remain outside Git and public routes.
- Licensed Noto Serif Thai, IBM Plex Sans Thai, Cormorant Garamond and Inter files load in Chromium. Their upstream sources and licenses are recorded in `docs/implementation/fonts/FONT-LICENSES.md`.
- Playwright captured and visually reviewed 1440×900, 1920×1080, 1366×1024, 820×1180 and 390×844, plus a full-page desktop capture. Files are saved outside the repository through `NONNA_SCREENSHOT_DIR`; the local run used the directory provided to `npm run visual:capture`. The imagery, typography, crops and responsive composition were reviewed after the final content edits.

### Build note

The production build succeeds. The client entry is 501.77 kB minified (156.97 kB gzip), just above Vite's 500 kB warning threshold; the Worker entry is 286.55 kB minified (65.73 kB gzip). Motion uses lazy-loaded animation features and the truthful status page is code-split. This is a non-blocking bundle-size warning, not a build failure.

## Deferred qualification

Restaurant-owner publication acceptance, individual-image review, approved business facts, physical iPad testing, staging, live data, restore drills and deployment are not verified by a local build or viewport simulation. No production deployment or remote resource mutation occurred.
