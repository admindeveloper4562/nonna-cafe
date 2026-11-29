# Project task register

Document version: 0.2.31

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

The registry is version 0.2.31 with 97 unique task IDs: 70 complete, 15 in progress and 12 not started. PR #1–#3 and #5 are merged into `develop` at `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`; PR #4 remains open pending publication of local checkpoint `51c15984410c7b419085a7a7c84503600a2f1cda`. Its history preserves the exact EMP-002 commits and includes explicit staging secret forwarding, focused session-boundary tests, and the WebKit apt-hook workaround. EMP-002 remains partial; protected PIN enrollment, lockout, session cap and recovery are next. CFG-001/002 continue from the existing revisioned settings model; complete configuration categories and readiness remain open. CLOUD-001 is not closed: exact-head CI, post-merge staging deployment, and owner-side private-environment publication/editor confirmation remain. Local milestones 0.2.0–0.8.0 remain qualified; 0.9.0 and 0.10.0–0.14.0 remain unqualified. Application 0.1.0 remains unreleased; target milestone is 0.10.0.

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
- After PR #4 exact-head CI and its staging Preview attempt, continue EMP-002 protected synthetic PIN enrollment/recovery with failed-attempt cooldown and a three-session cap, then CFG-001/CFG-002 configuration categories and readiness. Do not wait on the owner-side environment publication gate to continue dependency-ready application work. PR #1–#3/#5 integration is complete; PR #4 is the sole open integration item. `docs/implementation/tasks.json` and `docs/handover/CURRENT_CHECKPOINT.md` hold current task evidence; migrations 0001–0034 are present and no new migration has been added.

## Phase 6 release qualification

- P0 feature freeze is active. No P1 feature work is registered in this phase; see `docs/implementation/FUTURE_BACKLOG.md` for deferred items.
- `SEC-001`, `OPS-002`, `TRACE-001`, `REL-001` and `REL-002` are tracked separately. `QA-005` remains in progress because the frozen privacy and staging security gates are not satisfied.
- Requirement-by-requirement findings: `docs/implementation/TRACEABILITY.md`. Physical iPad procedure: `docs/implementation/IPAD_ACCEPTANCE.md`. Owner decisions: `docs/implementation/OWNER_ACCEPTANCE.md`.


## Previous task checkpoint — 2026-11-29

- Restricted outbound policy was observed enforced: the allowed npm registry succeeded and harmless unlisted `example.org` was blocked (HTTP 403). No credentials were sent. GitHub identity and scoped Cloudflare reads succeeded without printing secret values.
- PR #2 and #3 are merged. PR #5 merge SHA is `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. Staging failed before writes at the Cloudflare secret guard; 34 migrations remain pending, no staging Worker/Preview URL exists, and production was untouched.
- Previous qualification evidence preserved: 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations and four byte-restored R2 objects, lint, TypeScript and application build. This task ran focused auth unit test, TypeScript, lint, and WebKit smoke only.
- The exact next application task remains EMP-002 protected synthetic employee PIN enrollment/recovery and its cooldown/three-session behavior; then continue CFG-001/CFG-002. See `docs/handover/CURRENT_CHECKPOINT.md`.


## Cloud-only authority

Codex Cloud is the sole active engineering environment. The former local/cloud synchronization file is now a cloud-only protocol with historical local provenance retained. PR #4 integrates the existing WebKit/cloud handover work and the preserved employee-session commits; the next execution gate is exact-head CI and then a protected `develop` staging run.

## Current task checkpoint — 2026-11-30

- The newly launched task reports egress `restricted`/`enforced`: allowed npm registry returned HTTP 200 and unlisted `example.org` CONNECT was denied with HTTP 403 without credentials. GitHub identity and Cloudflare account-scoped D1/Worker/R2 reads succeeded.
- `bash scripts/cloud-preflight.sh` passed. `npm run dev -- --host 127.0.0.1 --port 5179 --strictPort` started successfully and returned HTTP 200. Four focused auth unit tests, targeted ESLint, TypeScript, specification and baseline verification, release-manifest validation, and the replayed focused WebKit smoke (1 passed) passed. The full historical qualification suite was not repeated.
- Read-only staging inventory confirms the configured D1, 34 pending migrations, and all three staging R2 buckets. No `nonna` Worker script or Preview URL exists; no production or staging writes occurred.
- P0: publish and integrate the existing PR #4 candidate, verify exact-head CI, then prove the staging secret handoff and health-only Preview. Exact next development task after that gate: EMP-002 protected synthetic PIN enrollment, expiry, cooldown, session cap, recovery and audit coverage.
