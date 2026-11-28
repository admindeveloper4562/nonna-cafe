# Verification evidence

Document version: 0.2.21
Updated: 2026-11-28

## Phase 5 local 0.7.0 and BI-005–007 verification

- Code checkpoint `b11b9b1f28df5b27457f17ec02be501a3d7d582e` on `feature/INIT-001-engineering-foundation`. No schema migration was needed: reports aggregate existing migrations 0018–0022 and existing business, reservation, campaign and feedback records.
- BI-005 adds `GET /api/v1/admin/analytics/trends`, bounded to 93 Bangkok dates and protected by `analytics:read`; finance is omitted without `metrics:read`. The lazy admin dashboard provides equal-length period comparisons, charts with table alternatives, provenance/coverage labels, reviewed-feedback aggregates and role-scoped financial trends.
- BI-006 adds integer-satang scenario math with bounded basis-point assumptions and explicit unavailable states. The manager workflow calculates conservative/base/optimistic projections at a 1366×1024 viewport and passes axe. Assumptions are clearly projections, are not populated from actuals, and are not persisted.
- BI-007 adds `GET /api/v1/admin/reports` for bounded daily, weekly, monthly, campaign, reservation, feedback, financial and completeness reports. Financial and feedback report access is role-checked; output excludes contact details and comments. CSV neutralizes formula-leading strings and carries definitions/provenance; browser preview, download and print/PDF controls are available.
- `tests/unit/analytics-trends.test.ts`: 2 passed; `tests/unit/scenario-calculations.test.ts`: 4 passed; `tests/unit/admin-reports.test.ts`: 4 passed. All unit tests: 52 passed across 18 files. The 29-test serial Playwright suite passed, including manager trends/scenarios, daily CSV/print and campaign-report queries. Lint, typecheck, media-manifest check and frozen-baseline verification passed. The full `npm run check` was not rerun as one command after the final test-only fixes; its stages passed separately.
- Production build passed: public entry 427.31 kB / 128.50 kB gzip, lazy AnalyticsDashboard 470.89 / 129.21 kB, admin 322.58 / 66.11 kB, staff 16.94 / 4.63 kB and Worker 836.11 / 157.46 kB. Public code remains below PERF-001's 431.14 / 129.93 kB ceiling but exceeds the stricter Phase 5 target 426.10 / 128.17 kB by 1.21 / 0.33 kB; PERF-002 remains open. The ordinary public entry does not include the lazy admin chart chunk.
- Local milestone 0.7.0 is qualified. Milestone 0.8.0 is not qualified until PERF-002 closes. Only synthetic data was used; there is no actual restaurant revenue, verified causal campaign lift or production reporting. Browser viewport checks do not establish physical iPad acceptance.
- Current GitHub preflight was read-only: `origin/main` is the only remote branch; `develop` is absent; `gh auth status` reports the saved token invalid. No authentication configuration, remote branch, PR or push was changed or created.

## BI-004 — evidence-based campaign attribution

- Code checkpoint `dec59f86ede890f0c55b58d5a8943984883b1fce` adds local migrations `0021_campaign_attribution.sql` and `0022_reservation_source_notice.sql`. Reservations store one optional campaign-link FK and one fixed-choice self-reported source; a campaign link must be active, within its campaign dates, and target the same locale-specific reservation path. Migration 0022 advances only an existing published synthetic reservation policy; fresh fixtures use notice version `synthetic-development-v2`.
- `GET /api/v1/admin/analytics/attribution?from=YYYY-MM-DD&to=YYYY-MM-DD` requires `analytics:read`, is no-store, and caps the Bangkok report period at 93 dates. It aggregates server redirect opens, same-request reservations and milestones, and staff-recorded voucher redemptions; reservation source totals remain aggregate and contain no identifiers.
- Decision [DEC-003](decisions/DEC-003-attribution-evidence-v0.1.0.md) records the direct-submission window, active-link matching, source mismatch handling, deduplication and financial boundaries. A URL parameter is user-controlled and is not proof of a click or visit. Campaign revenue remains null because daily totals have no transaction-level campaign join; incrementality is not measured and causal contribution is not established.
- `tests/unit/attribution-contract.test.ts`: 2 passed. `tests/e2e/campaign-links.spec.ts` plus `tests/e2e/reservations.spec.ts`: 3 passed, including reservation-destination matching, self-report conflict retention, rejection of a promotional link as reservation attribution, and retained history after pausing the link. `tests/e2e/analytics-funnel.spec.ts`: 1 passed with unauthenticated 401, staff 403, 820×1180 layout, no horizontal page overflow, keyboard-scrollable attribution table, and zero axe violations.
- `npm run typecheck`, `npm run lint`, `npm run build`, and baseline verification passed on the BI-004 implementation checkpoint. Build sizes: public entry 427.30 kB / 128.49 kB gzip; admin entry 322.58 / 66.13 kB; lazy Analytics dashboard 37.08 / 8.77 kB; staff 16.94 / 4.63 kB; Worker 804.83 / 151.47 kB. Accessibility correction checkpoint: `ad1745abd3098602a4127836c84a006e0de9fdd7`; its focused iPad/axe workflow passed.
- Screenshot `.local/evidence/phase5/analytics-funnel-ipad-portrait.png` was visually inspected as an 820×1180 browser viewport simulation, not physical iPad acceptance. Only synthetic test data was used. No verified transaction associations or actual customer source responses exist; 0.8.0 remains unqualified.

## MKT-001 — persisted marketing overview

- Code checkpoint `5e74655f35ab43fdb79a3498afaee6617a8494bc` extends the typed marketing overview API to query campaigns overlapping a selected period, scheduled calendar content, server-recorded tracking/QR redirects and voucher redemptions. The Bangkok calendar window is validated and capped at 93 days; responses contain bounded aggregates and no customer identifiers or campaign budgets.
- Campaign, calendar, redirect and redemption summaries separate synthetic records from records not flagged synthetic. The interface explicitly says the latter are not thereby verified. Link/QR redirects are labelled opens, not visits; campaign-attributed revenue remains null/unavailable because attribution is not verified.
- `tests/unit/campaign-contract.test.ts`: 5 passed, including nonnegative aggregate validation and unavailable revenue remaining null. `tests/e2e/marketing-campaigns.spec.ts`: 1 passed, including initial unauthenticated 401, staff 403, campaign and calendar record deltas from local D1, 400 responses for invalid/overlong ranges, axe scan with no violations, and no horizontal overflow at 820×1180.
- `npm run lint`, `npm run typecheck`, and `npm run build` passed. Latest bundles: public entry 427.30 kB / 128.50 kB gzip, admin 322.58 / 66.14 kB, staff 16.94 / 4.63 kB and Worker 793.63 / 149.27 kB. Public entry size did not grow from the previous built checkpoint. `.local/evidence/phase5/marketing-overview-ipad-portrait.png` is a local viewport capture, not physical iPad acceptance.
- All values are local database aggregates; zero means no matching persisted row in the selected window. Synthetic and unflagged values remain separate. Financial actuals, revenue contribution and causal campaign attribution are not shown. At this checkpoint, no 0.7.0 qualification was claimed; its later local qualification is recorded in the Phase 5 evidence above. Owner approval, staging and production evidence remain separate.

## BI-003 — daily financial records and CSV import

- Code checkpoint `45aba207f706c5c7b973d252083a98636805de61` adds local-only migrations `0019_daily_metrics.sql` and `0020_daily_metric_bounds.sql`. D1 now stores date-keyed business metric import batches and revision snapshots with source, completeness, value basis, verification, approval, audit and guarded current-revision pointers. Unknown monetary/count fields remain null; amounts use integer satang. No actual restaurant financial data was entered.
- `GET /api/v1/admin/metrics/daily`, `GET /api/v1/admin/metrics/daily/:date/revisions`, `PUT /api/v1/admin/metrics/daily/:date`, `POST /api/v1/admin/metrics/daily/:date/approve`, and CSV `preview`/`commit` endpoints require server-side metrics capabilities; approval is owner-only. Marketing can receive operational aggregates with financial values withheld. Writes use CSRF and expected-revision checks; CSV commit is bounded, hashed, duplicate-checked and batch-guarded.
- `tests/unit/daily-metrics.test.ts`: 4 passed. `tests/e2e/daily-metrics.spec.ts`: 3 passed against disposable D1, covering role denial, manual revision conflict, bounds, approval isolation, CSV preview/commit and repeated-import conflict. `tests/unit/analytics-funnel.test.ts`: 3 passed; its financial projection reads approved revisions and withholds them from marketing. Total focused unit tests: 7; focused browser workflows: 3.
- `npm run lint`, `npm run typecheck`, `npm run verify:baseline` and `npm run build` passed. All 12 frozen documents verified. The full test suite was not rerun. Latest production bundles: public entry 427.30 kB / 128.49 kB gzip, admin 318.10 / 65.44 kB, staff 16.94 / 4.63 kB, Worker 786.45 / 147.97 kB and lazy Analytics route 31.09 / 7.67 kB. The public entry stays within the Phase 2 budget and is 1.20 kB / 0.32 kB above the 0.6.0 baseline.
- `.local/evidence/phase5/daily-metrics-ipad-portrait.png` is a locally captured 820×1180 browser simulation. It does not establish physical iPad acceptance. Migrations and fixtures use local D1 only; staging, production, owner financial-data approval and 0.8.0 qualification remain open.

## Latest Phase 5 conversion funnel verification — 2026-11-28

- Code checkpoint: `771a5ffef7190fa2c417a366395b6a958a3978f0` on `feature/INIT-001-engineering-foundation`. Added no schema migration; the report aggregates existing analytics events, reservation requests/transitions and voucher redemptions.
- `GET /api/v1/admin/analytics/funnel?from=YYYY-MM-DD&to=YYYY-MM-DD` enforces `analytics:read`, validates real calendar dates and limits the selected Asia/Bangkok range to 93 days. It returns `Cache-Control: no-store` aggregates only.
- The synthetic fixture produced 5 page-view event rows, 2 menu views, 4 item interactions, 3 reservation starts, 3 requests in the same request cohort, 2 confirmation transitions and 1 arrived reservation. Confirmation was 2/3; arrival was 1/2 of confirmed requests, both observed by the inclusive Bangkok period end. One synthetic redemption appeared separately. Transaction count and revenue remained null/unavailable.
- `tests/unit/analytics-funnel.test.ts`: 3 passed for range bounds, permission denial, same-cohort rates, empty scope and null financials. `tests/e2e/analytics-funnel.spec.ts`: 1 passed against the actual disposable local D1 schema, with unauthenticated 401, staff 403 and 820×1180 viewport coverage.
- `npm run lint`, `npm run typecheck`, `npm run verify:baseline` and production build passed; all 12 frozen documents verified. Build: public entry 427.30 kB / 128.50 kB gzip, admin 318.08 / 65.43 kB, staff 16.94 / 4.63 kB, Worker 759.47 / 142.67 kB.
- Visual screenshot `.local/evidence/phase5/analytics-funnel-ipad-portrait.png` is local-only and ignored by Git. It is a browser viewport simulation, not physical iPad qualification.
- Metric limits are explicit: page views are unverified event rows, not unique visitors or sessions; link/QR opens may include preview bots; reservation requests are unlinked from page activity; `party_size` is not the actual number of arrived guests; redemption is not automatically revenue. No causal campaign attribution is implied.
- BI-002 is locally complete. MKT-001, BI-003–007 and CLOUD-001 remain open; 0.7.0/0.8.0 and production release are unqualified.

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

## Phase 3 local qualification

- `npm run check` passed on 2026-11-27: frozen baseline (12 documents), deterministic public-media-manifest check, ESLint, Worker types and TypeScript, 11 unit tests across 4 files, 13 Playwright tests, and the production build.
- The qualified local feature checkpoint is commit `dfabac2c409a643533ba18a3c960abf2c9ca0231` on `feature/INIT-001-engineering-foundation`.
- The admin workflow browser test covers role denial, menu draft isolation and publication, price updates, rollback, archive, CMS draft/publication/rollback/direct-route refresh, Media Studio metadata edits, stale revision rejection, derivative access and private-original denial. A stale media edit is also asserted to leave the accepted translation and focal point unchanged.
- The browser web server applied local migrations/fixtures. A separate `npm run db:migrate:local` reported no pending migrations. No remote D1, R2 or Cloudflare resources were accessed.
- The 60 selected-photo records and 291 responsive derivatives are in the typed manifest; the private archive audit verified all 374 checksum entries. The 291 derivatives are imported into local R2. E2E checks confirmed a selected derivative is served and an original path returns 404. Neither archive nor original bytes are tracked.
- `npm install-scripts ls` reported no unreviewed install scripts. The strict allowlist remains limited to Workerd and esbuild. `npm ci` was not repeated because dependencies and the lockfile did not change; a clean install passed during INIT-001.
- Public routes exercised include Thai and English home/menu routes, published page direct navigation and refresh, experiences, and honest development states. `/admin/` serves the local synthetic administration app; `/healthz` and versioned public page/menu/experience endpoints are covered by unit and browser checks.
- Desktop and mobile axe checks reported no violations. Reduced-motion, keyboard lightbox, mobile navigation and no-JavaScript fallback browser tests passed. The admin workflow ran at an 820×1180 viewport simulation; this is not physical iPad acceptance.
- The homepage and admin captures were visually inspected at:
  `.local/evidence/phase3-2026-11-27/` in the repository workspace
  Files: `desktop-1440x900.jpg`, `desktop-1920x1080.jpg`, `ipad-landscape-1366x1024.jpg`, `ipad-portrait-820x1180.jpg`, `mobile-390x844.jpg`, `homepage-full.jpg`, `admin-overview-1366x1024.png`, `admin-menu-1366x1024.png`, and `admin-media-820x1180.png`. The evidence directory is local and ignored by Git.
- GitHub Actions files and cloud setup are present, but hosted GitHub execution has not been observed. No push, merge, deployment, production credentials or remote resource mutation occurred.

### Build note

The Phase 2 client entry was 501.77 kB minified / 156.97 kB gzip. The current build passes without a chunk-size warning: public entry 431.14 kB / 129.93 kB gzip, Worker 500.11 kB / 99.40 kB gzip, lazy administration 200.22 kB / 42.45 kB gzip, and on-demand public API validation 99.51 kB / 28.24 kB gzip. The public entry is 70.63 kB smaller (14.1%) and 27.04 kB lighter compressed (17.2%) than the Phase 2 client entry. The full provenance manifest stays in the lazy admin route; the public site uses a checked, deterministic projection of responsive image data.

## Deferred qualification

`MENU-003` passed a focused Playwright scenario after additive local migration 0005: unauthorized role denial, bilingual category draft and description persistence, no public draft leakage, review/approval/publication, published order and content remaining stable during edits, stale revision conflict, revision history, and archive blocked by dependent active items. A dependency-free category archived after publication disappeared from the public category projection. The full existing admin workflow continued through menu, CMS, media metadata, archive and restore checks in the same passing browser run (1 test passed).

Browser media upload/replacement (`MEDIA-006`) is qualified in the Phase 4 evidence below. Restaurant-owner publication acceptance, approved business facts, physical iPad testing, staging, live data, restore drills, GitHub-hosted CI and deployment remain separate gates. No production deployment or remote resource mutation occurred.

## Phase 4 local 0.5.0 qualification

- Qualified local code checkpoint: `e67f3e00d0b00eebfa88f4b0aebccc8cc5fb543a` on `feature/INIT-001-engineering-foundation`.
- `npm run check` passed on 2026-11-28: baseline integrity (12 immutable documents), deterministic manifest (60 assets), ESLint, TypeScript, 13 unit tests across 5 files, 14 Playwright tests, desktop/mobile axe, and production build.
- Playwright starts a fresh disposable Worker on `127.0.0.1:5174`, recreates D1 and R2 fixtures under ignored `.local/e2e-state/`, and runs serially. It leaves the regular development server on port 5173 and its D1/R2 data untouched. The isolated suite does not require the private archive.
- `npm run db:migrate:local` reported no pending migrations. Local D1 has migrations 0001–0008 applied; no remote database was accessed.
- `MEDIA-006` browser evidence covers role denial, size limits, unsupported SVG rejection, checksum and image-byte validation, progress, retry after an interrupted derivative transfer, cancellation and private cleanup, duplicate-source detection, pending-derivative privacy, and separation from owner publication approval.
- The same scenario verified local manager review and replacement of an image referenced by a published CMS page and menu. Public projections switched to the approved-for-development derivative; the original stayed private and old references resolved through the guarded replacement projection.
- Final build sizes: public entry 431.04 kB minified / 129.95 kB gzip; admin 222.00 kB / 46.90 kB gzip; on-demand public API 102.19 kB / 28.76 kB gzip; Worker 554.96 kB / 109.02 kB gzip. No chunk-size warning was emitted.
- Application version remains 0.1.0 unreleased. Owner publication acceptance, production identity/MFA, staging, hosted GitHub Actions, physical iPad operation, restore drill and production deployment remain unverified or unauthorized.

## Phase 4 local 0.6.0 verification

- Local implementation checkpoint: `9af907988e63995954acdfe548e88d32b6a9a823` on `feature/INIT-001-engineering-foundation`; this commit contains the public-route split used for final qualification.
- `npm run check` passed on the committed candidate on 2026-11-28: all 12 immutable baseline documents and the 60-asset public media manifest verified; ESLint, Worker types and TypeScript passed; 15 unit tests across 6 files and 20 serial Playwright tests passed; production build passed.
- The isolated Playwright server uses disposable local D1/R2 fixtures. The integrated reservation scenario covers request receipt and pending state, authorized zone allocation and confirmation, safe capacity/revision conflicts, arrival, feedback persistence, moderation and aggregate updates. It verifies synthetic outbox failure/retry without changing reservation state and denial of unauthorized mutations. The reservation API test verifies exact idempotent replay, conflicting-payload rejection, and that an expired token receives the same 404 as an unknown token.
- Additional browser checks cover bilingual request/status pages, private feedback submission, formula-safe export, settings revisions and truthful unset values, synthetic user/session safeguards, admin reservation configuration, and staff operations at simulated 820×1180 portrait and 1366×1024 landscape viewports. These are viewport simulations, not physical iPad qualification.
- Local D1 migrations 0001–0012 are applied; `npx wrangler d1 migrations list nonna-local --local` reported no migrations to apply. No remote D1 or R2 resource was accessed.
- Public routes: `POST /api/v1/reservations`, `GET /api/v1/reservations/:token`, and `POST /api/v1/feedback`. Reservation status is a minimal no-store projection addressed by an expiring opaque token digest. Real reservation intake remains disabled outside local synthetic development. The notification adapter records synthetic delivery only.
- Media remains 60 catalogued selected photographs, 291 responsive derivatives in local R2, and 374 verified archive checksums. The 0.6.0 suite does not need the private archive; masters and original uploads remain private and untracked.
- Final measured production bundles: public entry 426.10 kB / 128.17 kB gzip; admin 273.15 / 55.96 kB; staff 13.33 / 3.69 kB; shared client chunk 110.49 / 30.64 kB; Worker 663.47 / 126.98 kB. Story, Experiences, Gallery, menu, reservation and feedback views are on-demand route chunks; admin and staff remain separate applications. The public entry is 5.04 kB minified / 1.76 kB gzip below the recorded qualification budget.
- The existing visual captures are in `.local/evidence/phase3-2026-11-27/`; Phase 4 viewport operation is evidenced by `tests/e2e/reservation-operations.spec.ts`. No fresh screenshot set or physical iPad run was made.
- The candidate history ahead of the verified `origin/main` baseline was scanned. No credential signatures, personal commit email, private photo/archive/database bytes or prohibited binary assets were found. Older history does include path-only workstation cache and private archive references; the current tracked tree no longer contains those paths. This is recorded as BLK-010; history was not rewritten.
- `PERF-001` is complete. The committed build and full check meet the public-entry budget while preserving the required routes and administration/staff code splitting; the reduced-motion-aware CSS entrance preserves restrained page transitions.
- Application version remains 0.1.0 unreleased. Restaurant-owner content/media approval, approved business facts and policies, production identity/MFA, staging, GitHub-hosted Actions, physical iPad acceptance, backup/restore and production deployment remain separate and unsatisfied gates.

## Phase 5 implementation start

- Registry version 0.2.9 adds MKT-001–007, BI-001–007 and CLOUD-001. Existing local qualification through 0.6.0 is preserved; 0.7.0 and 0.8.0 remain in progress.
- Read-only GitHub review on 2026-11-28 confirms `gh auth status` and repository API access succeed. The public origin exposes only `main`; `develop` returns 404. No push or remote branch creation was attempted or authorized.
- Frozen NONNA-SPEC-10 content pillars, series, audiences, budgets and targets remain proposed until supported by owner-approved evidence. Phase 5 scope reconciliation is recorded in `decisions/DEC-002-phase5-scope-reconciliation-v0.1.0.md`.

## Phase 5 campaign checkpoint — 2026-11-28

- Applied additive migration `0013_campaigns.sql` to local D1 only. No remote Cloudflare resource was accessed.
- MKT-002: campaign authoring persists bilingual drafts, channels, UTC schedule, nullable satang budget, actor, audit and revisions. Manager approval and activation are server-checked; optimistic revisions reject stale edits.
- `tests/unit/campaign-contract.test.ts` and `tests/unit/campaign-fields.test.ts`: 5 passed. `tests/e2e/marketing-campaigns.spec.ts`: 1 passed, including concurrent stale edits (one accepted, one conflict), role denial, manager approval and activation.
- `npm run lint`, `npm run typecheck`, and `npm run verify:baseline` passed. Baseline verifier confirmed all 12 frozen documents.
- Existing development server was left running. `scripts/e2e-server.mjs` uses Vite `--bypass-lock` so the isolated 5174 E2E server can run alongside it.
- Campaign activation is local workflow state only; no external publication or budget commitment occurs. MKT-003 remains active work; 0.7.0 is not qualified.

## Phase 5 content calendar checkpoint — 2026-11-28

- Applied additive migration `0014_content_calendar.sql` to local D1 only. It adds bounded schedule indexes and revision history; remote D1 was not accessed.
- MKT-003: local calendar supports month/week/list views, channel/campaign/status filters, Bangkok-time draft scheduling, approved-for-environment media options, active-user assignment, rescheduling with optimistic revision checks, submit/review/approval, manually recorded publication history, and synthetic labeling. No external publisher is connected.
- `tests/unit/marketing-calendar.test.ts` and the campaign contract/field tests: 8 passed. `tests/e2e/marketing-calendar.spec.ts`: 1 passed, covering unauthenticated access, views, filters, Bangkok-to-UTC persistence, stale schedule rejection, role-gated submit/approval, revisions, and viewport simulations at 820×1180 and 1366×1024.
- Screenshot evidence: `.local/evidence/phase5/content-calendar-ipad-portrait.png` and `.local/evidence/phase5/content-calendar-ipad-landscape.png` (local-only, ignored by Git). These are viewport simulations, not physical-device checks.
- `npm run lint`, `npm run typecheck`, and `npm run verify:baseline` passed; 12 frozen documents remain verified. MKT-004 is now active; 0.7.0 remains unqualified.

## Phase 5 content studio checkpoint — 2026-11-28

- Local code checkpoint: `a649a738af4de6d930cd1927a90dc10b5281551c` on `feature/INIT-001-engineering-foundation`.
- Applied additive migration `0015_content_studio_fields.sql` to local D1. It extends the content-calendar revision snapshots with bilingual hooks and calls to action, hashtags and content series; no remote database was accessed.
- MKT-004 uses the existing calendar records and role-gated review flow. It supports Thai/English copy, campaign and reviewed-media selection, platform-format previews, copy-to-clipboard, approved-media download, JSON content-package export, submission, manager approval and revision history. External AI and publishing providers remain disabled.
- `tests/unit/marketing-calendar.test.ts`: 3 passed. `tests/e2e/marketing-calendar.spec.ts`: 1 passed, covering draft creation/edit, approved-development media selection, preview fallback when the isolated environment has metadata but no R2 bytes, copy/export, role denial, approval and revision history. The local R2 routes for FB-000012 and FB-000020 separately returned `200 image/webp` with non-empty bytes.
- `npm run lint`, `npm run typecheck`, `npm run build` and `npm run verify:baseline` passed; the baseline verifier confirmed all 12 immutable documents. Build: public entry 426.10 kB / 128.17 kB gzip; admin 310.49 / 63.77 kB; staff 13.33 / 3.69 kB; shared client 114.82 / 31.60 kB; Worker 708.34 / 133.62 kB.
- Playwright screenshots were visually reviewed at `.local/evidence/phase5/content-studio-ipad-landscape.png` and `content-studio-ipad-portrait.png`. These are viewport simulations, not physical iPad acceptance. Screenshots are local-only and ignored by Git.
- MKT-004 is complete locally. Promotions/vouchers, external publisher integration, real campaign activation and 0.7.0 qualification remain open.

## Phase 5 promotions, redemption and tracking checkpoint — 2026-11-28

- MKT-005 and MKT-007 code checkpoint: `bfe45e66ec3973da69b3daf28a37e6bd087728fb`. Migration `0016_campaign_offers_vouchers.sql` was applied to local D1 only. Two voucher contract tests and `tests/e2e/marketing-vouchers.spec.ts` passed, covering synthetic offer issuance, staff permission checks, duplicate redemption and campaign limits.
- MKT-006 code checkpoint: `e81efc686beda85dba3ebeec1bfd99a0fbc177be`. Migration `0017_campaign_tracking_links.sql` was applied to local D1 only. `tests/unit/campaign-links.test.ts` passed 2 tests; `tests/e2e/campaign-links.spec.ts` passed 1 workflow covering role denial, rejected unsafe input, QR PNG decoding and download, redirect attribution, pause/expired status, stale revision, resume and archive behavior.
- `npm run lint`, `npm run typecheck` and `npm run verify:baseline` passed; all 12 baseline documents verified. The MKT-006 production build passed: public entry 426.69 kB / 128.30 kB gzip, admin 317.58 / 65.27 kB, staff 16.94 / 4.63 kB, Worker 741.70 / 138.73 kB. Tracking UI and QR code generation are route-split; the QR library is not part of the public entry.
- Campaign-link workflow screenshots were visually reviewed at `.local/evidence/phase5/campaign-links-ipad-landscape.png` and `campaign-links-ipad-portrait.png`. These are browser viewport simulations, not physical iPad acceptance; evidence remains local and ignored by Git.
- Link visits and QR scans are not reported as verified restaurant visits. Real promotion activation, external publishing, privacy/owner approval and production infrastructure remain gated. The 0.7.0 and 0.8.0 milestones are not qualified.

## Phase 5 first-party analytics checkpoint — 2026-11-28

- Code checkpoint: `bab6dc446c1f1d46167ca57c8865a6b717c1cc28`; additive migration `0018_analytics_events.sql` was applied to local D1 only.
- `tests/unit/analytics-ingestion.test.ts`: 4 passed. `tests/e2e/analytics-ingestion.spec.ts`: 1 passed, covering path-only bilingual page events, no cookie/referrer, PII/unknown-field rejection, disabled/GPC behavior, idempotent retry/conflict, body limit and 60-event minute cap. A follow-up local D1 query showed exactly 60 accepted synthetic events and 60 limiter attempts.
- `tests/e2e/campaign-links.spec.ts`: 1 passed with the QR-link redirect case. A local D1 query grouped `campaign_link_visit` separately from `qr_code_visit`; both records had server-redirect provenance and synthetic status. These are link opens, not verified customer visits.
- Analytics fields exclude raw IP, referrer, URL query, contacts and session/device identifiers. Client event names are allowlisted; authoritative reservation, arrival, voucher redemption and feedback results continue to come from their validated source records. Client timestamps are bounded and retained separately from the server `received_at` timestamp.
- Local collection is enabled for synthetic development events. Staging and production are configured off; global privacy signals are honored. The local global limiter is privacy-preserving but lets one noisy client consume the shared minute allowance; production collection stays disabled pending owner privacy approval and an approved edge-abuse control.
- `npm run lint`, `npm run typecheck`, `npm run verify:baseline` and `npm run build` passed. Baseline integrity still verifies all 12 frozen documents. Public entry is 427.30 kB / 128.50 kB gzip; admin 317.58 / 65.27 kB; staff 16.94 / 4.63 kB; Worker 750.90 / 140.97 kB. This remains below the Phase 2 budget but is 1.20 / 0.33 kB above the previous 0.6.0 public measurement.

## Phase 5 local 0.8.0 qualification

- Code checkpoint `622b4e8633afd8d9132643445c068365b091863d` on `feature/INIT-001-engineering-foundation`. No database migration or dependency change was made.
- `npm run verify:baseline` passed and verified all 12 frozen documents unchanged; `npm run lint`, `npm run typecheck`, and `npm run build` passed. Full local tests passed: 52/52 unit tests across 18 files and 29/29 serial Playwright tests. Four focused public-route/browser checks also passed, including homepage, menu, axe and reduced-motion checks.
- Production build: public entry `340.24 kB / 97.73 kB gzip`; lazy analytics dashboard `470.89 / 129.21 kB`; admin `322.58 / 66.12 kB`; staff `16.94 / 4.63 kB`; route-shared client `127.02 / 34.68 kB`; Worker `836.11 / 157.46 kB`. Admin, staff, charts and non-home public routes remain out of the entry chunk.
- The hero photo and copy retain the prior reveal timing and easing using CSS; `prefers-reduced-motion` disables those animations and native `matchMedia` controls smooth scrolling. Analytics is enabled in local development, disabled by default in production client builds, and requires explicit `VITE_NONNA_ANALYTICS_ENABLED=true` opt-in; staging and production Worker flags remain false. No real business financial records or personal customer data were introduced.
- Local milestone 0.8.0 is qualified. The app remains version 0.1.0 and unreleased. No push, deployment, owner publication acceptance, staging qualification or physical iPad test was performed.

## Phase 5 local recovery verification

- OPS-001 code checkpoint `97501296bb72abd0e454dbf92c5a4f4b7c904e26`. `npm run ops:recovery:verify` passed against `.local/e2e-state`, a disposable synthetic state created by the serial E2E harness. The drill checked migration count 22, ten critical D1 table counts, SQLite integrity/foreign keys, a read through Wrangler, two restored R2 object byte hashes and SHA-256 for six snapshot files.
- Local evidence manifest: `.local/evidence/phase5/local-recovery-drill.json`; SHA-256 `89579ce9720b5317154df4893050d305073e5b1e730360a86f957e7354124bcc`. Temporary backup and restore directories were removed after the test. The runbook is `docs/operations/RECOVERY.md` (document 0.1.0).
- No active `.wrangler` state, original photos, private media archive, remote resource or production data was read or changed. Local Miniflare verification does not demonstrate provider backups, encryption, retention, staging restore, RPO or RTO.

## Phase 6 local 0.9.0 candidate qualification — 2026-11-28

- Code checkpoint `b32e5a02e42e41d7b63da9b0751cdd22f4acbff1` on `feature/INIT-001-engineering-foundation`; application remains 0.1.0, unreleased. `npm run check` exited 0: baseline integrity verified all 12 frozen documents; release-manifest validation, public media manifest, lint, TypeScript, unit tests, browser tests and production build passed.
- Unit tests: 54 passed across 19 files. Playwright: 34 passed, 0 failed: 32 Chromium tests, one Firefox cross-browser smoke and one WebKit cross-browser smoke. Browser versions: Chromium 159.0.8154.6, Firefox 159.0, WebKit 27.2. These are headless browser builds; WebKit does not establish physical iPad Safari support.
- `npm audit --audit-level=high` exited 0 and reported zero vulnerabilities. License metadata inventory covered 428 locally installed locked packages with zero missing license fields; 91 other-platform optional entries had no local package files. Declared transitive licenses include MPL-2.0, LGPL-3.0-or-later, CC-BY-4.0 and BlueOak-1.0.0; distribution notice/compatibility review remains a separate legal check.
- Migration inventory remains 0001–0022, local only; Phase 6 made no schema changes. The prior OPS-001 restore drill is reused because the backup/recovery code was unchanged. It verified a disposable synthetic D1/R2 state and is not provider-native backup evidence.
- Security scan `08b13aef-2ab0-4446-ab8f-49e85b0fd5af` was static, partial and bound to pre-remediation snapshot digest `codex-security-snapshot/v1:sha256:fecaff9a099e169c659b821ffc1e29c95fdca663cd1f62af507276452b54e9ff`. It reported two low-severity findings and no high/critical findings: unbounded JSON body parsing and missing HSTS. Both were fixed; streamed body-limit, HTTPS-only HSTS, generic header and reservation no-referrer regressions passed current tests. The scan was not rerun on the final code and had no independent second reviewer or staging/runtime assessment.
- Visual evidence is local-only under `.local/evidence/phase6/`. The refreshed menu captures at `surfaces/actual-menu-loaded-desktop-1440x900.jpg` and `surfaces/actual-menu-loaded-mobile-390x844.jpg` were inspected after the interior navigation contrast fix. The existing five homepage viewport captures, public/admin/staff surface sheet and System Health tablet views were also inspected. All are browser simulations, not physical-device tests. No automated color-contrast audit was run across every route.
- Final build sizes: public entry 340.27 kB / 97.75 kB gzip; admin 323.31 / 66.33 kB; staff 16.94 / 4.63 kB; lazy analytics 470.89 / 129.22 kB; Worker 846.06 / 160.29 kB. System Health is a lazy 4.33 / 1.60 kB admin module. Public code remains separate from admin, staff and analytics charts.
- `release-manifest.json` binds the 0.9.0 target to this code checkpoint and records the checksummed document inventory at `documents-0.9.0.json`; `artifacts-0.9.0.json` records 39 generated build-file SHA-256 values, lockfile identity and migration inventory. The 0.9.0 local candidate is not qualified: P0 `PRIV-001` and candidate-bound staging security review remain open. Hosted CI and a clean cloud checkout are unverified; no owner acceptance, staging, physical iPad test, remote mutation, push or deployment occurred.
