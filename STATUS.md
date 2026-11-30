# Project status

Document version: 0.2.38
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current state

Latest integrated `develop` is `0519c05ef0c59044954d520c6199b33ac61e0ca2`; PRs #1–#9 are merged. The owner has directed implementation authority back to local Codex; Codex Cloud is paused as a preserved standby environment. PR #9 exact-head engineering run `46335882581` passed after retry, frozen-spec run `46335882578` passed, and post-merge develop run `46337179907` passed quality, recovery and staging Preview deployment. The staging workflow validated the existing bindings, reported no migrations to apply, and passed the health-only HTTP 200/404 smoke. Current feature branch `feature/CFG-001-opening-hours-readiness` is based on `0519c05ef0c59044954d520c6199b33ac61e0ca2`; source commits `02a12330b979f6f53469abed7ef8ba9bdb4282c2` and `45219835d19a4894460910ac16707d8f1d614641` add opening-hours completeness and owner verification for the business profile. PR #10 is being prepared. CLOUD-001 runtime network and authentication are verified, and staging remains health-only. The owner reports owner-private visibility; runtime tooling cannot inspect the publisher setting. Exact published setup/start editor values remain unverified. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified.

PR #6 completed EMP-002; migration 0035 is applied in staging. The employee foundation includes stable role-prefixed identifiers, atomic allocation/history, owner/manager scope, synthetic PIN enrollment, lockout, three-session cap, expiry and session revocation. RMS-01 remains in progress pending wider milestone acceptance and separate production security/MFA gates. PR #7 added a 15-category readiness overview and revisioned Thai/English preparation-station labels. PR #8 connected readiness to the existing synthetic reservation-policy revision and discloses that event settings are not connected; both changes are merged and hosted checks passed. Source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` adds owner-only, revision-scoped preparation-station verification stored in `audit_events`, including stale-revision rejection and idempotent repeat behavior. It adds no migration and keeps provider status credential-free. Remaining CMS categories and wider iPad acceptance remain open.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The integrated source and staging D1 now include migrations 0001–0035; a fresh read-only Wrangler listing reports no pending staging migrations. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. Migrations 0024–0035 add synthetic employee, configuration, layout, dining-session, guest-device, ordering, preparation, fulfillment and employee authentication slices. The owner-only privacy interface supports synthetic access/correction/deletion, review, holds, retention exceptions and restore reconciliation. Production requests fail closed without a non-synthetic approved policy and explicit policy-approval signal. No automatic purge or real customer-data operation is enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). Production privacy retention and data-subject handling remain gated on owner/legal policy. CLOUD-001 runtime egress, authentication and guarded health-only staging acceptance are evidenced; owner-reported privacy is recorded, and the exact published setup/start editor values remain open. Local Codex is the current implementation authority; Cloud is paused. EMP-002 and staging migration 0035 are complete; CFG-001/CFG-002 remain partial. Independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. Historical path-only workstation/cache references are recorded under BLK-010.

## Previous cloud acceptance checkpoint — 2026-11-30

The current NONNA-Development status reports outbound networking `restricted` and `enforced`. A credential-free request to `registry.npmjs.org` returned HTTP 200; unlisted `example.org` was denied at proxy CONNECT with HTTP 403. `gh api user --jq .login` returned `admindeveloper4562`, and `wrangler whoami` authenticated with the configured Cloudflare token; the current task repeated both checks without printing credential values. Scoped Cloudflare D1/R2 inventory reads also succeeded. `bash scripts/cloud-preflight.sh` passed. The initial `cloud-setup.sh` run identified missing host `libGLESv2.so.2`; the task-local WebKit bundle helper and focused WebKit smoke passed, then setup passed with `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`, launching Chromium, Firefox and WebKit and seeding local fixtures without installing system packages. A stale Vite lock belonged to a defunct PID; after confirming it was dead, the documented start command with `--bypass-lock` served local HTTP 200.

PR #8 merged as develop `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. PR-head engineering run `46331756043` and frozen-spec run `46331756050` passed. Post-merge run `46332270295` passed quality, recovery, staging binding validation, migration/deploy and immutable URL smoke steps; frozen-spec run `46332270185` passed. The staging workflow reused the single health-only `nonna` Worker and existing bindings, applied no new migration, and passed health 200/application 404 smoke. Staging migrations 0001–0035 remain applied with none pending. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`. Direct `workers.dev` requests from this task are blocked by restricted egress, so the successful GitHub smoke is the remote endpoint evidence. Production resources remain untouched.

CLOUD-001 remains open for exact published setup/start editor values. The owner now reports that the environment is owner-private, but the runtime tool cannot independently inspect the publisher setting. The preserved full-suite evidence was not repeated for Cloud acceptance; the newer PR #9 hosted qualification is recorded above. CFG-001/CFG-002 remain partial.
## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) preserves live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md), [cloud-to-local handover](docs/handover/CLOUD_TO_LOCAL.md) and historically named [sync record](docs/handover/LOCAL_CLOUD_SYNC.md) record the current LOCAL authority and Cloud standby status. The [sanitized effective specification](docs/baseline/0.2.0/INDEX.md) supplements the immutable v0.1.0 baseline.


## Historical RMS integration evidence

The earlier integration candidate `86ab2943094c3bbc28ef2748836178c4e62b76d8` passed a local composite of 60 unit tests, 43 browser tests and build, and was merged through PR #5. PR #6 integrated protected synthetic employee PIN lifecycle and migration 0035. PRs #7 and #8 integrated the CFG foundation and source-backed reservation readiness; post-merge staging health-only smoke passed through run `46332270295`. Latest integrated develop is `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. Full milestone 0.10.0 RMS qualification remains open while CFG categories/readiness and independent production security/MFA remain incomplete.


## Previous task evidence — 2026-11-29

- The 2026-11-29 task's restricted-egress, authentication and staging observations are historical. The new task has refreshed them below.
- PR #2 and #3 are merged; PR #5 is merged as `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. The staging workflow could not read its Cloudflare token/account ID and stopped at the secret guard before writes.
- This task ran one focused auth unit test, TypeScript generation/check, lint, specification verification (12 frozen v0.1.0 and 14 sanitized v0.2.0 documents), and standalone frozen-baseline verification. The preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-restored R2 objects, lint, TypeScript and application build; this entire suite was not repeated. A reproducible WebKit dependency bundle was exercised with the WebKit cross-browser test passing.
- RMS-01/EMP-002 has a partial cloud implementation. RMS-02 reuses the existing revisioned settings model but still lacks the complete operational category/readiness workflow.


## Cloud infrastructure checkpoint — 2026-11-30

At the earlier cloud-only checkpoint, Codex Cloud was the active implementation environment. The owner has now directed a temporary return to local Codex: LOCAL is active and Cloud is paused as standby. PRs #1–#9 are integrated on develop at `0519c05ef0c59044954d520c6199b33ac61e0ca2`. PR #9 exact-head engineering/frozen-spec runs `46335882581`/`46335882578` passed. Post-merge run `46337179907` passed engineering, recovery, staging qualification and deployment; the existing Worker Preview remained health-only, no D1 migrations were pending, and production was untouched.

The current branch `feature/CFG-001-opening-hours-readiness` is based on `0519c05ef0c59044954d520c6199b33ac61e0ca2`. Source commits `02a12330b979f6f53469abed7ef8ba9bdb4282c2` and `45219835d19a4894460910ac16707d8f1d614641` expose opening-hours completeness and owner verification for business-profile revisions. Unknown weekdays and unsupplied facts remain unset; no migration was added. Focused TypeScript, lint, unit, Chromium E2E, frozen-spec and build checks pass. PR #10 is being prepared for the current CFG-001/CFG-002 slice. This is the final cloud implementation task; do not start the next module.

The single health-only staging Preview remains `https://staging-nonna.admin-developer4562.workers.dev`; staging migrations 0001–0035 are applied and none are pending. Run `46337179907` passed the immutable health 200/application-route 404 smoke. Direct `workers.dev` requests from this task are blocked by restricted egress, so remote endpoint evidence is from the successful staging workflow. Continue CFG-001/CFG-002 with synthetic data and keep production deployment prohibited.

## Current configuration source slice — 2026-11-30

PR #9 adds station verification; source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` persists owner-only revision evidence in `audit_events`, rejects stale revisions, makes repeats idempotent and retains timestamps after publication. PR #9 was merged at `0519c05ef0c59044954d520c6199b33ac61e0ca2` after exact-head and post-merge checks passed.

On the current branch, `02a12330b979f6f53469abed7ef8ba9bdb4282c2` makes `business-identity` readiness require a name and explicit open/closed status for all seven weekdays. `45219835d19a4894460910ac16707d8f1d614641` adds owner-only verification for a complete latest profile draft; stale and incomplete revisions reject, repeat requests return the original timestamp, and publication retains the verification timestamp. The focused settings flow also proves an existing published profile remains authoritative while a newer draft is being verified. No migration or actual business data was added.

Focused checks passed: `npm run typecheck`; targeted ESLint; `npx vitest run tests/unit/configuration-readiness.test.ts` (1 test); `env -u CI npx playwright test --project=chromium tests/e2e/settings.spec.ts` (1 Chromium test); `npm run verify:specifications`; and `npm run build`. The full hosted PR #9 qualification passed 65 unit tests, 46 Playwright tests and local-only recovery for 35 migrations, eight hashed backups and four restored R2 objects; these results are distinct from historical 56/35/23 qualification. Exact next local task after this PR is integrated: CFG-001/CFG-002 — connect `zones-tables-dining` readiness to existing synthetic zone/table sources without creating a competing schema. This task is identified for local handoff only; no follow-on implementation is started here.
