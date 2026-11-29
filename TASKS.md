# Project task register

Document version: 0.2.32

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
| WP-07 | Employee management and access | EMP-001–002; roster and immutable display-ID history underway |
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

The registry is version 0.2.31 with 97 unique task IDs: 70 complete, 15 in progress and 12 not started. PRs #1–#5 are merged into `develop` at `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; PR #6 publishes the current EMP-002 candidate. Source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4` adds migration 0035, protected synthetic PIN enrollment and lifecycle, and focused tests. PR #6 exact-head hosted CI and staging application of migration 0035 are pending. CFG-001/002 continue the existing revisioned settings architecture; full configuration categories and persisted readiness remain open. CLOUD-001 technical network/authentication/staging acceptance is verified; only publisher-side private-environment visibility and exact setup/start editor confirmation remain. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified. Application 0.1.0 remains unreleased; target milestone is 0.10.0.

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
- EMP-002 local synthetic PIN enrollment, expiry, confirmation, cooldown, session cap, manager reset, session revocation, audit and expired never-activated ID reuse are implemented on PR #6. Focused local checks passed; exact-head hosted CI and staging migration 0035 verification remain. Then continue CFG-001 configuration categories and CFG-002 persisted readiness without waiting on the owner-side CLOUD-001 publication gate. PRs #1–#5 are merged; PR #6 is the current integration candidate. The task registry and current checkpoint hold evidence; develop has 34 migrations, the EMP-002 candidate has 35, staging remains at 34 until deployment.

## Phase 6 release qualification

- The P0 feature freeze applies to the 0.9.0 release candidate and does not suspend the separately authorized 0.10.0 RMS implementation track. Continue EMP-002, CFG-001 and CFG-002 under the current milestone; see `docs/implementation/FUTURE_BACKLOG.md` for deferred release scope.
- `SEC-001`, `OPS-002`, `TRACE-001`, `REL-001` and `REL-002` are tracked separately. `QA-005` remains in progress because the frozen privacy and staging security gates are not satisfied.
- Requirement-by-requirement findings: `docs/implementation/TRACEABILITY.md`. Physical iPad procedure: `docs/implementation/IPAD_ACCEPTANCE.md`. Owner decisions: `docs/implementation/OWNER_ACCEPTANCE.md`.


## Previous task checkpoint — 2026-11-29

- Restricted outbound policy was observed enforced: the allowed npm registry succeeded and harmless unlisted `example.org` was blocked (HTTP 403). No credentials were sent. GitHub identity and scoped Cloudflare reads succeeded without printing secret values.
- PR #2 and #3 are merged. PR #5 merge SHA is `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. Staging failed before writes at the Cloudflare secret guard; 34 migrations remain pending, no staging Worker/Preview URL exists, and production was untouched.
- Previous qualification evidence preserved: 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations and four byte-restored R2 objects, lint, TypeScript and application build. This task ran focused auth unit test, TypeScript, lint, and WebKit smoke only.
- EMP-002 is published for review on PR #6. After hosted CI and guarded staging migration 0035 verification, the exact next development task is CFG-001: add the next dependency-ready business-settings category using the existing revisioned settings model, leave unknown restaurant facts unset, and add focused tests; proceed into CFG-002 readiness after that foundation. See `docs/handover/CURRENT_CHECKPOINT.md`.


## Cloud-only authority

Codex Cloud is the sole active engineering environment; local Codex CLI is retired as an active agent. The historically named synchronization file now specifies cloud-only task ownership. PRs #1–#5 are merged, and PR #6 carries EMP-002 migration 0035 and focused verification. The next integration gate is exact-head hosted CI followed by the existing protected staging deploy; then continue CFG-001.

## Current task checkpoint — 2026-11-30

- Active branch: `feature/EMP-002-enrollment-lifecycle`, based on `develop` `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4` is published. PR #6 is the current candidate.
- Registry version 0.2.31: 97 unique task IDs, 70 complete, 15 in progress, 12 not started.
- EMP-002 candidate migration 0035 passed isolated local D1 coverage. One focused unit test, four Chromium E2E tests, targeted ESLint and TypeScript passed. The full historical qualification suite was not repeated.
- PRs #1–#5 are merged on develop. Engineering run 46312995663 and frozen-spec run 46312995621 passed; staging applied migrations 0001–0034 and deployed one health-only Preview. Health returns 200 and application routes 404. Migration 0035 awaits PR #6 merge.
- Current network policy is restricted/enforced: allowlisted registry HTTP 200 and harmless unlisted-host proxy denial HTTP 403, without credentials. GitHub identity and scoped Cloudflare D1 authentication passed without credential output. CLOUD-001 remains open only for publisher-side owner-private and exact editor setup/start confirmation.
- Preserved baseline: 56 unit tests; 35 Playwright tests across Chromium/Firefox/WebKit; 23 migrations; four byte-restored R2 objects; lint, TypeScript and build. Historical WebKit library workaround passed; the full suites were not repeated here.
- Exact next task: after PR #6 hosted CI and staging migration 0035 succeed, implement the next dependency-ready CFG-001 business-settings category, reuse `settings_revisions`, leave unknown restaurant values unset, and add focused verification. Then proceed to CFG-002 persisted readiness.
