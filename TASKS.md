# Project task register

Document version: 0.2.19

Application version: 0.1.0 (checkpointed; unreleased)

Specification baseline: 0.1.0 (immutable)

`docs/implementation/tasks.json` is the machine-readable source of task state, dependencies, requirement traceability, acceptance criteria, and verification evidence. This file summarizes it for contributors. Update both in the same change.

## Delivery work packages

| Package | Frozen scope | Current mapping |
| --- | --- | --- |
| WP-01 | Governance, architecture, CI, environments | FOUNDATION-001–006 |
| WP-02 | Public UI, design system, multilingual content, APIs and menu | DESIGN-001–003, WEB-001–006, MENU-001, API-001, I18N-001, SEO-001 |
| WP-03 | Persistent content, CMS, menu administration and rights-managed media | DATA-001, ADMIN-001, CMS-001, MENU-002–003, MEDIA-001–006; local browser upload/replacement is qualified, owner publication remains gated |
| WP-04 | Reservations, staff roles, feedback and authorization | AUTH-001, RES-001–003, STAFF-001, ADMIN-RES-001, NOTIFY-001, FEEDBACK-001–002, SETTINGS-001, AUTH-002; local workflows functionally verified |
| WP-05 | Campaigns, content planning/production, promotions, attribution, analytics, BI and reporting | MKT-001–007 and BI-001–007 locally verified; 0.7.0 qualified and 0.8.0 in progress |
| WP-06 | Hardening, QA, cloud handover, backup/restore, deployment and iPad runbook | QA-001–004, PERF-001–002, CLOUD-001; performance target, hosted CI, sync authorization, restore drill and physical iPad acceptance remain open |

## Active execution order

The registry contains 62 task IDs: 60 complete and 2 in progress (CLOUD-001, PERF-002). MKT-001–007 and BI-001–007 passed local verification; BI-004 keeps URL-parameter associations distinct from proved visits and does not allocate aggregate revenue. Milestones 0.2.0–0.7.0 are qualified locally; 0.8.0 remains open until the Phase 5 public-entry target is met. The application remains 0.1.0 unreleased.

## Current evidence and owner gates

- The INIT-001, Phase 2 and Phase 3 checkpoints remain in local Git history. The qualified 0.5.0 checkpoint is `e67f3e00d0b00eebfa88f4b0aebccc8cc5fb543a`; the 0.6.0 implementation checkpoint is `9af907988e63995954acdfe548e88d32b6a9a823` on `feature/INIT-001-engineering-foundation`.
- Latest Phase 5 code checkpoint: `b11b9b1f28df5b27457f17ec02be501a3d7d582e`; 0.7.0 is qualified locally. 0.8.0 remains in progress under PERF-002.
- The frozen baseline verifier covers all 12 documents under `docs/baseline/0.1.0/`.
- Sponsor commercial-use confirmation is recorded separately in `docs/implementation/decisions/DEC-001-commercial-media-authorization-v0.1.0.md`.
- Restaurant-owner publication acceptance, venue accuracy, individual-image restrictions, menu and contact details remain separate gates.
- The bilingual menu, typed APIs, local D1 workflows, RBAC, CMS, category authoring/publication, rights-aware media, browser upload/retry/cancel and reviewed replacement (`MEDIA-006`) are implemented and locally verified.
- MKT-004 Content Studio is locally verified at `a649a738af4de6d930cd1927a90dc10b5281551c`: revisioned bilingual copy, platform previews, copy/export, approved-media selection, role review and fallback when isolated environments lack image bytes.
- MKT-005/007 were completed at `bfe45e66ec3973da69b3daf28a37e6bd087728fb`; synthetic offer issuance, staff authorization, replay rejection and campaign limits passed focused tests. MKT-006 tracking links and QR codes were completed at `e81efc686beda85dba3ebeec1bfd99a0fbc177be`; unsafe destinations, roles, stale revisions, generated QR decoding and paused-offer routing passed.
- BI-001 privacy-conscious analytics completed at `bab6dc446c1f1d46167ca57c8865a6b717c1cc28`: allowlisted engagement events, path-only routes, bounded client timestamps, UUID deduplication, global minute throttling, daily 90-day pruning and server-classified campaign/QR opens. Operational reservations, arrivals and redemptions remain sourced from their validated domain records, never client event names.
- The 0.2.0–0.6.0 targets are qualified local development milestones, not application releases. The 0.6.0 acceptance flow is covered by `tests/e2e/reservation-operations.spec.ts`. Production identity/MFA, owner approval, hosted CI, physical iPad acceptance, backup/restore and deployment remain separate gates.
- `origin` currently exposes only `main`; no remote `develop` exists. The saved GitHub CLI token is invalid. No authentication configuration was changed, and branch synchronization and PR creation remain unauthorized and unperformed.
- A scan of the candidate history ahead of `origin/main` found no credential signatures, database files, photo/archive bytes or prohibited binary assets. Older commits do contain path-only workstation cache and private archive references; current files are sanitized, and BLK-010 records the history review before any push.
- For current state, blockers and recent checks, see [STATUS.md](STATUS.md) and [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).
- Next dependency-ready work: PERF-002 public-entry budget recovery. CLOUD-001 can resume after the sponsor restores GitHub CLI authentication and confirms a PR target; no push is authorized.
