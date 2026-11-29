# Project status

Document version: 0.2.31
Application version: 0.1.0 (unreleased)
Qualified local milestones: 0.2.0–0.8.0
Target milestone: 0.10.0 (implementation in progress; not qualified)
Specification baseline: 0.1.0 (immutable); effective sanitized specification: 0.2.0
Updated: 2026-11-30

## Current state

Fetched GitHub `develop` is `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`, including PRs #1–#3 and #5. PR #4 remains the existing handover PR. The published PR #4 head `e8bf91126e96e72fd4521ff8eac3362ac23df08a` preserves the employee-session commits `52e97496367bc24e3669a057c79ec5c14db5d758` and `45086d6e656d1cf2f12c74c6036bcd3a5feb9f20`, adds focused session-boundary tests, repairs named staging-secret forwarding, and isolates the WebKit apt cleanup hooks. The prior PR #4 head `bf72aa185da61ab3d3c869f2f674f5a2322f049d` passed runs 46278903436 and 46278903466; the current published candidate awaits exact-head checks. CLOUD-001 remains open pending those checks, a successful staging Preview, and publisher-side confirmation of private visibility and published setup/start values. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified.

The published RMS implementation is integrated in develop through PR #5. The cloud candidate adds a 12-hour maximum session age, 30-minute inactivity expiry, activity refresh, session revocation on employee classification or access-status changes, and three focused boundary tests. Protected PIN enrollment, cooldown, three-session cap, recovery, and complete operational CMS/readiness remain open. Continue EMP-002 after cloud infrastructure integration; do not restart RMS-01.

The private archive remains outside Git. Its 374 checksums have been verified; the catalog covers 60 selected photographs and 291 responsive AVIF/WebP derivatives, all imported to local R2. Sponsor commercial-use authorization is recorded in DEC-001. Image-level restrictions, venue accuracy and restaurant-owner publication acceptance remain separate gates.

The isolated E2E harness applies migrations 0001–0034. Migration 0023 adds policy-gated privacy requests, retention policies, legal holds, exceptions, tombstones and token revocation records. Migrations 0024–0034 add local RMS employee, settings-capability, layout, dining-session, guest-device, ordering, preparation and fulfillment slices. The owner-only privacy interface supports synthetic access/correction/deletion, review, holds, retention exceptions and restore reconciliation. Production requests fail closed without a non-synthetic approved policy and explicit policy-approval signal. No automatic purge or real customer-data operation is enabled. The public Worker continues to expose only published content and bounded privacy-conscious analytics; no actual restaurant financial or customer-source data has been entered.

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

See [BLOCKERS.md](docs/implementation/BLOCKERS.md). The privacy controls are implemented and locally tested, but production retention and data-subject handling remain gated on owner/legal policy. CLOUD-001 remains open pending owner-private publication/setup confirmation and actual staging deployment verification. Independent staging security, owner publication acceptance, production identity/MFA, provider backup/restore, physical iPad acceptance, domain/infrastructure approval and production authorization remain open. The current PR #4 head is published; exact-head hosted CI is pending. Historical commits contain path-only workstation/cache references, recorded under BLK-010.

## Current cloud acceptance — 2026-11-30

The active NONNA-Development task reports outbound networking `restricted` and `enforced`. A credential-free request to `registry.npmjs.org` returned HTTP 200; the harmless unlisted `example.org` request was denied by the proxy with HTTP 403. GitHub identity and Cloudflare account-scoped D1/Worker/R2 reads succeeded without exposing credentials. The staging D1 matches the configured ID, all 34 migrations remain pending, the three staging buckets exist, and no `nonna` Worker or Preview URL exists. `scripts/cloud-preflight.sh`, the documented Vite start command, and one focused WebKit test passed. Historical full-suite evidence is preserved and the full qualification suite was not repeated. Exact-head CI, post-merge deployment, and publisher-side environment-editor confirmation remain outstanding; production was not modified.

## Verification and handover

The final local composite passed on `22164048dc1868a73a89736faabee25de9fa6f2a`: all 12 frozen documents, release/media manifest checks, lint, Worker type generation, TypeScript, 56 unit tests across 20 files, and 35 Playwright tests (33 Chromium, one Firefox and one WebKit). The production build passed with public entry 340.27 / 97.75 kB gzip, admin 323.95 / 66.48, staff 16.94 / 4.63, lazy analytics 470.89 / 129.21, lazy privacy 18.08 / 4.60, Worker 908.81 / 170.81. The isolated 23-migration synthetic recovery drill and `npm audit --audit-level=high` also passed. No real customer data or external services were used.

The 0.8.0 public-entry baseline was 340.24 / 97.73 kB; the 0.9.0 candidate is 340.27 / 97.75 kB. The isolated recovery drill now passes against 23 migrations, with 6 backup files hashed, D1 integrity/foreign-key checks, restored counts and 2 local synthetic R2 objects verified. The privacy browser workflow also tests token revocation and deletion reconciliation after a simulated database restore. These tests do not establish provider backups, production RPO/RTO or staging recovery.

Local routes are available through `npm run dev` at `http://127.0.0.1:5173/`, `/admin/`, `/staff/`, `/reservations`, `/en/reservations` and `/feedback`. Phase 6 viewport and surface screenshots are local-only under `.local/evidence/phase6/`; viewport simulations are not physical-device acceptance.

The [cloud acceptance record](docs/implementation/CODEX_CLOUD_ACCEPTANCE.md) records live Codex Cloud execution and remaining publication checks. The [current handover](docs/handover/CURRENT_CHECKPOINT.md) and cloud-only protocol in the historically named [sync record](docs/handover/LOCAL_CLOUD_SYNC.md) record synchronization and task ownership. The local Codex CLI is retired as an active implementation authority. The [sanitized effective specification](docs/baseline/0.2.0/INDEX.md) supplements the immutable v0.1.0 baseline.


## RMS integration evidence

The earlier integration candidate `86ab2943094c3bbc28ef2748836178c4e62b76d8` combined the then-current `develop` with RMS source and passed a local composite of 60 unit tests, 43 browser tests and build. It was published through PR #5 and merged into develop as `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. Hosted PR/merge quality and baseline checks passed; staging deployment stopped before writes at the Cloudflare secret guard. No production resource was changed. Full milestone 0.10.0 RMS qualification remains open.


## Previous task evidence — 2026-11-29

- The 2026-11-29 task's restricted-egress, authentication and staging observations are historical. The new task has refreshed them below.
- PR #2 and #3 are merged; PR #5 is merged as `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. The staging workflow could not read its Cloudflare token/account ID and stopped at the secret guard before writes.
- This task ran one focused auth unit test, TypeScript generation/check, lint, specification verification (12 frozen v0.1.0 and 14 sanitized v0.2.0 documents), and standalone frozen-baseline verification. The preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-restored R2 objects, lint, TypeScript and application build; this entire suite was not repeated. A reproducible WebKit dependency bundle was exercised with the WebKit cross-browser test passing.
- RMS-01/EMP-002 has a partial cloud implementation. RMS-02 reuses the existing revisioned settings model but still lacks the complete operational category/readiness workflow.


## Cloud-only synchronization — 2026-11-30

Codex Cloud is the sole active development environment; the local Codex CLI is retired as an active implementation agent. The existing unpushed commits `52e97496367bc24e3669a057c79ec5c14db5d758` and `45086d6e656d1cf2f12c74c6036bcd3a5feb9f20` are preserved and being published as ancestors in PR #4. PR #4 remains open, draft and mergeable at its previously verified head; its prior quality and baseline runs passed.

The failed staging job logs for run `46276632626` show both Cloudflare environment values empty at the guard, with no migration or Worker step reached. Its reusable workflow call lacked explicit named secret forwarding, and its `workflow_call` contract did not declare the two required secrets. The current PR #4 candidate fixes those mappings, retains the `staging` environment and branch gate, and prints only presence/missing status. Post-merge Actions deployment and smoke verification are still required; staging remains unchanged until then.


## Cloud-only checkpoint — 2026-11-30

Codex Cloud is the sole active engineering environment; the local Codex CLI is retired. The existing PR #4 prior head passed quality run 46278903436 and baseline run 46278903466. Its current candidate adds the preserved EMP-002 commits and an explicit reusable-workflow secret map. Exact-head CI and post-merge staging verification remain pending. The previous staging job (46276632626) logged both values empty and failed before remote writes. No production operation occurred.


The current PR #4 local candidate includes merge commit `75b7d28e4666a2351360127f49b69de07571a0a8` and focused test commit `393a7f1f45d2f3608760c74e9621e5b0d8a6470d`; evidence-only documentation reconciliation follows that implementation checkpoint. The exact auth commits `52e97496367bc24e3669a057c79ec5c14db5d758` and `45086d6e656d1cf2f12c74c6036bcd3a5feb9f20` remain ancestors. The workflow forwards only the two required secrets and reports presence only; hosted verification remains pending.

The newly launched task again reports outbound policy `restricted` and `enforced`. A credential-free request to `registry.npmjs.org` returned HTTP 200; the proxy denied the unlisted `example.org` CONNECT with HTTP 403. GitHub API identity succeeded. Cloudflare authentication was verified by account-scoped D1 and Worker inventory reads, Wrangler's remote D1 migration listing, and R2 bucket listing; the generic token-verification endpoint returned HTTP 401. Staging D1 `nonna-db-staging` exists with the configured ID, all 34 migrations are pending, all three staging R2 buckets exist, no `nonna` Worker script exists, and no Preview URL exists. `bash scripts/cloud-preflight.sh` passed and the documented Vite start command returned HTTP 200. These were read-only staging checks; no Cloudflare resources were changed.

Current focused implementation verification: 4 auth unit tests passed, targeted ESLint passed, TypeScript passed, specification and frozen-baseline verification passed, release-manifest validation passed, and the task registry contains 97 unique task IDs with resolved dependencies (70 complete, 15 in progress, 12 not started). The WebKit workaround replayed successfully and its focused smoke passed (1 test, 33.2 seconds). The historical full qualification suite was not repeated.
