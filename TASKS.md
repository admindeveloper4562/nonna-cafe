# Project task register

Document version: 0.2.38

Application version: 0.1.0 (checkpointed; unreleased)

Frozen specification baseline: 0.1.0 (immutable)
Effective specification: 0.2.0 (sanitized and immutable)

`docs/implementation/tasks.json` is the machine-readable source of task state, dependencies, requirement traceability, acceptance criteria, and verification evidence. This file summarizes it for contributors. Update both in the same change.

## Delivery work packages

| Package | Frozen scope | Current mapping |
| --- | --- | --- |
| WP-01 | Governance, architecture, CI, environments | FOUNDATION-001–006 |
| WP-02 | Public UI, design system, multilingual content, APIs and menu | DESIGN-001–003, WEB-001–006, MENU-001, API-001, I18N-001, SEO-001 |
| WP-03 | Persistent content, CMS, menu administration and rights-managed media | DATA-001, ADMIN-001, CMS-001, MENU-002–003, MEDIA-001–006; local browser upload/replacement is qualified, owner publication remains gated |
| WP-04 | Reservations, staff roles, feedback and authorization | AUTH-001, RES-001–003, STAFF-001, ADMIN-RES-001, NOTIFY-001, FEEDBACK-001–002, SETTINGS-001, AUTH-002; local workflows verified, `PRIV-001` remains open |
| WP-05 | Campaigns, content planning/production, promotions, attribution, analytics, BI and reporting | Complete; 0.7.0–0.8.0 qualified locally; owner/data gates remain separate |
| WP-06 | Hardening, QA, cloud handover, backup/restore, deployment and iPad runbook | PERF-002, OPS-001, SEC-001 and OPS-002 have local evidence; candidate qualification, actual Codex Cloud acceptance, staging security, provider backup and physical iPad acceptance remain open |
| WP-07 | Employee management and access | EMP-001–002; roster, stable IDs and synthetic PIN lifecycle implemented; wider RMS-01 remains in progress |
| WP-08 | Central iPad configuration | CFG-001–002, PRIV-005; operational CMS and readiness foundation |
| WP-09 | Restaurant layout and table operations | ZONE-001, TABLE-001, DINE-001, EVT-001 |
| WP-10 | Customer ordering | QR-001, ORDER-001–002, SERV-001 |
| WP-11 | Kitchen and beverages | KDS-001, BEV-001 |
| WP-12 | Reception and fulfillment | FUL-001, CLEAN-001 |
| WP-13 | Billing and payments | BILL-001, PAY-001 |
| WP-14 | Financial evidence and messaging | EVID-001, LINE-001 |
| WP-15 | Service-day management | DAY-001, RECON-001 |
| WP-16 | Integrated RMS qualification | RMSQA-001; QA-RMS-01–18 |

## Active execution order

Registry version 0.2.37 contains 97 unique task IDs: 71 complete, 14 in progress and 12 not started. PRs #1–#9 are merged into `develop` at `0519c05ef0c59044954d520c6199b33ac61e0ca2`. PR #9 exact-head engineering run `46335882581` passed after retry, frozen-spec run `46335882578` passed, and post-merge run `46337179907` passed quality, synthetic recovery and the health-only staging Preview job. Staging migrations 0001–0035 remain applied with none pending. The active branch `feature/CFG-001-opening-hours-readiness` is based on that develop SHA and contains commits `02a12330b979f6f53469abed7ef8ba9bdb4282c2` and `45219835d19a4894460910ac16707d8f1d614641`; PR #10 is being prepared. Focused TypeScript, targeted ESLint, one readiness unit test, one Chromium settings E2E, specification verification and build passed on the branch. The current candidate adds no migration and uses no actual restaurant facts. CLOUD-001 has verified runtime network and authentication; the owner reports the environment is private, while exact published setup/start editor values remain unverified. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified. Application 0.1.0 remains unreleased; target milestone is 0.10.0.

Exact next development task: **CFG-001/CFG-002** — connect `zones-tables-dining` readiness to the existing synthetic zone and table sources, preserving the current schemas and health-only staging gate.

## Current evidence and owner gates

- The INIT-001, Phase 2 and Phase 3 checkpoints remain in local Git history. The qualified 0.5.0 checkpoint is `e67f3e00d0b00eebfa88f4b0aebccc8cc5fb543a`; the 0.6.0 implementation checkpoint is `9af907988e63995954acdfe548e88d32b6a9a823` on `feature/INIT-001-engineering-foundation`.
- Latest Phase 5 code checkpoint: `97501296bb72abd0e454dbf92c5a4f4b7c904e26`. Phase 7 privacy checkpoint: `451b801451600a45a5da4337a0f7ed7703ae17ae`; final `npm run check` passed with 56 unit and 35 browser tests. The isolated D1/R2 recovery drill was rerun against 23 migrations and privacy restore-reconciliation tests passed.
- The frozen baseline verifier covers all 12 documents under `docs/baseline/0.1.0/`.
- Sponsor commercial-use confirmation is recorded separately in `docs/implementation/decisions/DEC-001-commercial-media-authorization-v0.1.0.md`.
- Restaurant-owner publication acceptance, venue accuracy, individual-image restrictions, menu and contact details remain separate gates.
- The bilingual menu, typed APIs, local D1 workflows, RBAC, CMS, category authoring/publication, rights-aware media, browser upload/retry/cancel and reviewed replacement (`MEDIA-006`) are implemented and locally verified.
- MKT-004 Content Studio is locally verified at `a649a738af4de6d930cd1927a90dc10b5281551c`: revisioned bilingual copy, platform previews, copy/export, approved-media selection, role review and fallback when isolated environments lack image bytes.
- MKT-005/007 were completed at `bfe45e66ec3973da69b3daf28a37e6bd087728fb`; synthetic offer issuance, staff authorization, replay rejection and campaign limits passed focused tests. MKT-006 tracking links and QR codes were completed at `e81efc686beda85dba3ebeec1bfd99a0fbc177be`; unsafe destinations, roles, stale revisions, generated QR decoding and paused-offer routing passed.
- BI-001 privacy-conscious analytics completed at `bab6dc446c1f1d46167ca57c8865a6b717c1cc28`: allowlisted engagement events, path-only routes, bounded client timestamps, UUID deduplication, global minute throttling, daily 90-day pruning and server-classified campaign/QR opens. Operational reservations, arrivals and redemptions remain sourced from their validated domain records, never client event names.
- The 0.2.0–0.8.0 targets are qualified local development milestones, not application releases. The 0.6.0 acceptance flow is covered by `tests/e2e/reservation-operations.spec.ts`. Production identity/MFA, owner approval, hosted CI, physical iPad acceptance, provider backup/restore and deployment remain separate gates.
- The connected GitHub app verified repository-owner identity and admin/write permission. The authorized foundation PR #1 merged into `develop` with a merge commit; `main` was not changed. New RMS work remains on its own feature branch. Historical path-only references remain documented in BLK-010; no new workstation paths belong in tracked files.
- For current state, blockers and recent checks, see [STATUS.md](STATUS.md) and [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).
- EMP-002 is integrated on develop and staging after PR #6. PRs #7–#9 integrated revisioned station labels, the 15-category readiness view, source-backed reservation-policy readiness and station verification evidence. The current candidate extends profile readiness with opening-hours completeness and adds owner-only revision-scoped profile verification, reusing existing audit storage. Remaining CMS categories and broader iPad acceptance remain open. The current feature branch has focused local verification; exact-head CI is pending PR #10 publication. Staging remains health-only with migrations 0001–0035 applied.

## Phase 6 release qualification

- The P0 feature freeze applies to the 0.9.0 release candidate and does not suspend the separately authorized 0.10.0 RMS implementation track. Continue CFG-001 and CFG-002 under the current milestone; EMP-002 is complete. See `docs/implementation/FUTURE_BACKLOG.md` for deferred release scope.
- `SEC-001`, `OPS-002`, `TRACE-001`, `REL-001` and `REL-002` are tracked separately. `QA-005` remains in progress because the frozen privacy and staging security gates are not satisfied.
- Requirement-by-requirement findings: `docs/implementation/TRACEABILITY.md`. Physical iPad procedure: `docs/implementation/IPAD_ACCEPTANCE.md`. Owner decisions: `docs/implementation/OWNER_ACCEPTANCE.md`.


## Previous task checkpoint — 2026-11-29

- Restricted outbound policy was observed enforced: the allowed npm registry succeeded and harmless unlisted `example.org` was blocked (HTTP 403). No credentials were sent. GitHub identity and scoped Cloudflare reads succeeded without printing secret values.
- PR #2 and #3 are merged. PR #5 merge SHA is `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. Staging failed before writes at the Cloudflare secret guard; 34 migrations remain pending, no staging Worker/Preview URL exists, and production was untouched.
- Previous qualification evidence preserved: 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations and four byte-restored R2 objects, lint, TypeScript and application build. This task ran focused auth unit test, TypeScript, lint, and WebKit smoke only.
- EMP-002 is published for review on PR #6. After hosted CI and guarded staging migration 0035 verification, the exact next development task is CFG-001: add the next dependency-ready business-settings category using the existing revisioned settings model, leave unknown restaurant facts unset, and add focused tests; proceed into CFG-002 readiness after that foundation. See `docs/handover/CURRENT_CHECKPOINT.md`.


## Local implementation authority

Local Codex is the active implementation authority by the owner's 2026-11-30 direction. Codex Cloud is paused as a preserved standby environment. PRs #1–#9 are merged into develop at `0519c05ef0c59044954d520c6199b33ac61e0ca2`. The current branch `feature/CFG-001-opening-hours-readiness` is based on that SHA and contains opening-hours completeness and owner verification for business-profile readiness; no migration was added. PR #10 and exact-head CI are the remaining steps for this current task. The staging Preview remains health-only.

## Current task checkpoint — 2026-11-30

- Current branch: `feature/CFG-001-opening-hours-readiness`, based on `develop` `0519c05ef0c59044954d520c6199b33ac61e0ca2`; source commits `02a12330b979f6f53469abed7ef8ba9bdb4282c2` and `45219835d19a4894460910ac16707d8f1d614641` implement profile completeness and owner verification. Finish PR #10 exact-head checks and integration, then hand off to local Codex; do not start the next implementation task here.
- Registry version 0.2.37: 97 unique task IDs, 71 complete, 14 in progress, 12 not started. EMP-002 is complete; RMS-01, CFG-001 and CFG-002 remain in progress.
- CFG foundation: reused `settings_revisions` for synthetic Thai/English preparation-station labels, manager draft and owner approval/publication; added a 15-category persisted readiness overview and secret-free Resend/LINE status. No migration was added. Business facts remain unset unless entered synthetically.
- Actual focused verification: TypeScript, targeted ESLint, one readiness unit test, one Chromium settings workflow (portrait/landscape viewport simulations and no horizontal overflow), production build, specification/baseline checks and release-manifest validation passed. The first `cloud-setup.sh` run exposed missing host `libGLESv2.so.2`; the bundle helper and focused WebKit smoke passed, then setup passed with the documented Playwright precheck flag, launching all three browsers and seeding local fixtures. No system packages were installed. `bash scripts/cloud-preflight.sh` passed; Vite returned HTTP 200 after resolving a stale lock tied to a defunct PID.
- PR #9 merged on develop at `0519c05ef0c59044954d520c6199b33ac61e0ca2`. Exact-head engineering/frozen-spec runs `46335882581` and `46335882578` passed; post-merge develop run `46337179907` passed quality, synthetic recovery, staging qualification and deployment. Staging applied no new migration, `/healthz` returned HTTP 200 and application routes returned HTTP 404. Migrations 0001–0035 are applied with none pending; production was untouched.
- Current task status reports connected/running with `restricted`/`enforced` egress and ready Cloudflare/GitHub bindings. Direct credential-free `curl` to `registry.npmjs.org` returned HTTP 200; `example.org` was rejected at proxy CONNECT with HTTP 403 (curl reported no origin response). `gh api user` returned `admindeveloper4562`; project Wrangler 4.168.0 `whoami` authenticated. No credential values were printed. The owner reports owner-private visibility; exact published setup/start editor values remain unavailable, so CLOUD-001 remains open.
- Preserved baseline: 56 unit tests; 35 Playwright tests across Chromium/Firefox/WebKit; 23 migrations; four byte-for-byte restored R2 objects; lint, TypeScript and build. Historical WebKit library workaround passed; the full suites were not repeated here.
- Handover boundary: after the current profile-readiness PR is integrated, local Codex may continue CFG-001/CFG-002 by connecting `zones-tables-dining` readiness to existing synthetic zone/table sources. This is not started in the current cloud task.
