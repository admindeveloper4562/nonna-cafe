# Project task register

Document version: 0.2.64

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
| WP-04 | Reservations, staff roles, feedback and authorization | AUTH-001, RES-001–003, STAFF-001, ADMIN-RES-001, NOTIFY-001, FEEDBACK-001–002, SETTINGS-001, AUTH-002; `PRIV-001` remains open, so the package is still in progress |
| WP-05 | Campaigns, content planning/production, promotions, attribution, analytics, BI and reporting | Complete; 0.7.0–0.8.0 qualified locally; owner/data gates remain separate |
| WP-06 | Hardening, QA, cloud handover, backup/restore, deployment and iPad runbook | PERF-002, OPS-001, SEC-001 and OPS-002 have local evidence; candidate qualification, actual Codex Cloud acceptance, staging security, provider backup and physical iPad acceptance remain open |
| WP-07 | Employee management and access | EMP-001–003; roster, stable IDs, synthetic PIN lifecycle and private employee-photo slice; RMS-01 and retention policy remain partial |
| WP-08 | Central iPad configuration | CFG-001–002, PRIV-005; operational CMS and readiness foundation |
| WP-09 | Restaurant layout and table operations | ZONE-001, TABLE-001, DINE-001, EVT-001 |
| WP-10 | Customer ordering | QR-001, ORDER-001–002, SERV-001 |
| WP-11 | Kitchen and beverages | KDS-001, BEV-001 |
| WP-12 | Reception and fulfillment | FUL-001, CLEAN-001 |
| WP-13 | Billing and payments | BILL-001, PAY-001 |
| WP-14 | Financial evidence and messaging | EVID-001, LINE-001 |
| WP-15 | Service-day management | DAY-001, RECON-001 |
| WP-16 | Integrated RMS qualification | RMSQA-001; QA-RMS-01–18 |
| WP-17 | AI development tooling | AI-001 complete; repository skills, project MCP declarations and fallbacks, reviewed hooks, pinned language servers, reusable Cloud setup and exact PR qualification |

## Active execution order

Registry 0.2.59 contains 98 task IDs: 75 complete, 22 in progress and 1 not started (76.5% complete). Canonical `develop` is `dca47d9acad7b8203bd00f8708d9b4d2f6794d8f`; PRs #1–#27 are integrated. PR #27's exact head passed engineering run `46723308501` and frozen-spec run `46723308471`; its merge tree matches the qualified candidate. Staging run `46725335699` passed the guarded health-only Preview workflow. Migration 0060 is applied to staging; production remains untouched.

PR #27 completes ORDER-001 and ORDER-002 and verifies EVT-001: the customer edit/cancel and manager correction paths serialize against kitchen state, replay safely, preserve a session-scoped guest summary and retain the bill snapshot. The exact passing candidate also covers menu options, additional orders, notes/takeaway, service requests, reservation/private-event arrival and owner deposit-policy publication. D1 trigger 0041 can write service-day attribution rows within the same batch, so order-change success now uses the guarded insert's `RETURNING id` result rather than aggregate `meta.changes`.

PR #26 (RMS-01 employee session revocation) passed exact engineering run `46725387066` and frozen-spec run `46725387360`, merged as `dca47d9acad7b8203bd00f8708d9b4d2f6794d8f` with a matching candidate tree, then passed health-only staging run `46728058671`. No migration was added.

QR-001's forbidden-state matrix and DINE-001's order identity across whole-session moves are on `feature/QR-001-state-matrix`. Focused Chromium E2Es, eight SQLite unit tests, targeted lint and typecheck passed locally. A SERV-001 extension exercises plates, utensils and included packaging in the staff UI. The focused Chromium scenario passed 1/1 in 45.4s after the account sequencing fixes; targeted ESLint passed. Exact hosted qualification is pending after the branch merges current develop. The branch now merges current develop in candidate merge `08e2a46`; push it, open a ready PR and require exact hosted checks before integration. The reserved-table assignment lifecycle remains an actual TABLE-001 gap; do not claim it complete without an approved operational flow.

Existing service-request, private-event, payment-evidence, kitchen, LINE, billing and reconciliation modules are present; stale absence claims are being reconciled against exact acceptance evidence. RMS-01, CFG-001/CFG-002 and remaining operational, financial and privacy criteria remain partial. Milestones 0.10.0–0.18.0 and application 0.1.0 are unqualified/unreleased; production remains untouched.
Prior CFG-001/CFG-002 slice (zone/table readiness integrated in PR #12):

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
- EMP-002 is complete on develop and staging after PR #6. PR #13 integrated employee-permissions readiness; PR #14 continues source-backed QR/order readiness, with revised exact-head CI pending after a contrast correction.

## Phase 6 release qualification

- The P0 feature freeze applies to the 0.9.0 release candidate and does not suspend the separately authorized 0.10.0 RMS implementation track. Continue CFG-001 and CFG-002 under the current milestone; EMP-002 is complete. See `docs/implementation/FUTURE_BACKLOG.md` for deferred release scope.
- `SEC-001`, `OPS-002`, `TRACE-001`, `REL-001` and `REL-002` are tracked separately. `QA-005` remains in progress because the frozen privacy and staging security gates are not satisfied.
- Requirement-by-requirement findings: `docs/implementation/TRACEABILITY.md`. Physical iPad procedure: `docs/implementation/IPAD_ACCEPTANCE.md`. Owner decisions: `docs/implementation/OWNER_ACCEPTANCE.md`.


## Previous task checkpoint — 2026-11-29

- Restricted outbound policy was observed enforced: the allowed npm registry succeeded and harmless unlisted `example.org` was blocked (HTTP 403). No credentials were sent. GitHub identity and scoped Cloudflare reads succeeded without printing secret values.
- PR #2 and #3 are merged. PR #5 merge SHA is `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. Staging failed before writes at the Cloudflare secret guard; 34 migrations remain pending, no staging Worker/Preview URL exists, and production was untouched.
- Previous qualification evidence preserved: 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations and four byte-restored R2 objects, lint, TypeScript and application build. This task ran focused auth unit test, TypeScript, lint, and WebKit smoke only.
- EMP-002 is published for review on PR #6. After hosted CI and guarded staging migration 0035 verification, the exact next development task is CFG-001: add the next dependency-ready business-settings category using the existing revisioned settings model, leave unknown restaurant facts unset, and add focused tests; proceed into CFG-002 readiness after that foundation. See `docs/handover/CURRENT_CHECKPOINT.md`.


## Previous local handover (superseded by current Cloud checkpoint above) — 2026-11-30

Local Codex is the sole active implementation authority. Codex Cloud is paused as a preserved standby. PR #10 merged its final feature head 625ceb19bc87d7194e3b4cc428cb7c38ea4a111d into develop at b73d00ec57f0a33c9c26968ea0fc15df4d765f89. The docs-only handover is based on that source merge; fetch the latest origin/develop after its integration.

Registry version 0.2.44 contains 97 unique task IDs: 71 complete, 14 in progress and 12 not started. PRs #1–#14 are merged; latest `develop` is `8c0d21bbe2ddd1291d67b453f8056d71e36d7320`. PR #14 integrated synthetic QR/order readiness and its exact-head plus post-merge engineering/frozen checks passed. Current PR #15 source `17b5b586ee3bcbeba52a5b1d38679abb915f19c1` derives privacy-lifecycle readiness from existing synthetic data-inventory and retention-policy records. Local typecheck, targeted ESLint, one Chromium settings E2E and frozen-baseline verification passed; PR #15 hosted checks are pending. No migration was added; 0001–0035 remain. CFG-001/CFG-002 remain partial and application 0.1.0 unreleased.

PR #10 source commits 02a12330b979f6f53469abed7ef8ba9bdb4282c2 and 45219835d19a4894460910ac16707d8f1d614641 add opening-hours completeness and owner-only revision-scoped profile verification. PR-head runs 46341290727 and 46341290775 passed; post-merge runs 46341851030 and 46341850938 passed. The staging Preview at https://staging-nonna.admin-developer4562.workers.dev remains health-only; the post-merge smoke returned health HTTP 200 and application-route HTTP 404. Migrations 0001–0035 remain applied, and no migration was added.

CLOUD-001 runtime network, GitHub/Cloudflare authentication, reusable setup/start guidance and the WebKit workaround are evidenced. CLOUD-001 remains open only for exact publisher confirmation of the published setup/start editor values. Production remains untouched and prohibited without explicit candidate-specific owner approval.

Previous handover next task (zone/table readiness) was completed through PR #12; current continuation is recorded below.


## Historical local checkpoint (superseded) — 2026-11-30

- PR #13 merged into develop at `6e809b6cefc87a686c6a82b3825355e425d37bd6`; exact-head and post-merge hosted engineering/frozen checks passed. Post-merge health-only staging smoke passed; production was untouched.
- PR #14 `feature/CFG-001-operational-readiness-source` is open from code checkpoint `e7e516b16d41baf1928540164377eaaa8cd9e205`. QR/order readiness uses persisted synthetic table QR plus published, bilingual orderable menu items routed to both stations. No migration was added.
- Local evidence: typecheck, targeted ESLint, one Chromium zones E2E, 12 frozen baseline documents; hosted PR #14 reruns pending after the accessibility correction in `e7e516b16d41baf1928540164377eaaa8cd9e205` (the predecessor exact-head run `46356011604` failed only the existing homepage contrast check). CFG-001/CFG-002 remain in progress; target 0.10.0 remains unqualified.
- Next: continue source-backed configuration readiness and missing iPad CMS workflows; never imply real-business approval from synthetic data.
