# Project task register

Document version: 0.2.24

Application version: 0.1.0 (checkpointed; unreleased)

Specification baseline: 0.1.0 (immutable)

`docs/implementation/tasks.json` is the machine-readable source of task state, dependencies, requirement traceability, acceptance criteria, and verification evidence. This file summarizes it for contributors. Update both in the same change.

## Delivery work packages

| Package | Frozen scope | Current mapping |
| --- | --- | --- |
| WP-01 | Governance, architecture, CI, environments | FOUNDATION-001–006 |
| WP-02 | Public UI, design system, multilingual content, APIs and menu | DESIGN-001–003, WEB-001–006, MENU-001, API-001, I18N-001, SEO-001 |
| WP-03 | Persistent content, CMS, menu administration and rights-managed media | DATA-001, ADMIN-001, CMS-001, MENU-002–003, MEDIA-001–006; local browser upload/replacement is qualified, owner publication remains gated |
| WP-04 | Reservations, staff roles, feedback and authorization | AUTH-001, RES-001–003, STAFF-001, ADMIN-RES-001, NOTIFY-001, FEEDBACK-001–002, SETTINGS-001, AUTH-002; local workflows verified, `PRIV-001` remains open |
| WP-05 | Campaigns, content planning/production, promotions, attribution, analytics, BI and reporting | Complete; 0.7.0–0.8.0 qualified locally; owner/data gates remain separate |
| WP-06 | Hardening, QA, cloud handover, backup/restore, deployment and iPad runbook | PERF-002, OPS-001, SEC-001 and OPS-002 have local evidence; candidate qualification, clean-cloud and hosted CI, staging security, provider backup, sync authorization and physical iPad acceptance remain open |

## Active execution order

The registry contains 70 task IDs: 67 complete and 3 in progress (`CLOUD-001`, `PRIV-001`, `QA-005`). Milestones 0.2.0–0.8.0 remain qualified locally. Privacy source checkpoint `22164048dc1868a73a89736faabee25de9fa6f2a` passed `npm run check`: 56 unit tests, 35 Playwright tests, baseline and manifest checks, lint, Worker types, TypeScript and production build. The synchronized GitHub head is `2a53625a1fbdfca7f7521bc5b0e07b46addddb6f`; hosted source-head CI passed in runs `46225148276` and `46225148243`; documentation-head CI remains pending. Candidate 0.9.0 remains unqualified pending owner/legal privacy policy, independent staging security and actual Codex Cloud acceptance. Application version 0.1.0 remains unreleased.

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
- The connected GitHub app verified repository-owner identity and admin/write permission. Native Git transport failed at DNS resolution; the authorized connector advanced the existing feature branch with a guarded non-force update. Both remote trees equal their local privacy checkpoints; remote commit IDs differ. Draft PR #1 remains open into `develop`; source-head hosted CI passed in runs `46225148276` and `46225148243`, while the pending documentation follow-up requires its own hosted run. Historical path-only workstation/cache references contain no credentials or private bytes; they remain disclosed as a possible account/path identifier in BLK-010.
- For current state, blockers and recent checks, see [STATUS.md](STATUS.md) and [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).
- Next dependency-ready work: synchronize the reviewed versioned handover records and verify their hosted CI runs. Obtain owner/legal privacy policy to close `PRIV-001`; actual Codex Cloud, independent staging security, provider backup, owner acceptance and physical iPad checks remain separate external gates.

## Phase 6 release qualification

- P0 feature freeze is active. No P1 feature work is registered in this phase; see `docs/implementation/FUTURE_BACKLOG.md` for deferred items.
- `SEC-001`, `OPS-002`, `TRACE-001`, `REL-001` and `REL-002` are tracked separately. `QA-005` remains in progress because the frozen privacy and staging security gates are not satisfied.
- Requirement-by-requirement findings: `docs/implementation/TRACEABILITY.md`. Physical iPad procedure: `docs/implementation/IPAD_ACCEPTANCE.md`. Owner decisions: `docs/implementation/OWNER_ACCEPTANCE.md`.
