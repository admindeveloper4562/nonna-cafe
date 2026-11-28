# Project task register

Document version: 0.2.6

Application version: 0.1.0 (checkpointed; unreleased)

Specification baseline: 0.1.0 (immutable)

`docs/implementation/tasks.json` is the machine-readable source of task state, dependencies, requirement traceability, acceptance criteria, and verification evidence. This file summarizes it for contributors. Update both in the same change.

## Delivery work packages

| Package | Frozen scope | Current mapping |
| --- | --- | --- |
| WP-01 | Governance, architecture, CI, environments | FOUNDATION-001–006 |
| WP-02 | Public UI, design system, multilingual content, APIs and menu | DESIGN-001–003, WEB-001–006, MENU-001, API-001, I18N-001, SEO-001 |
| WP-03 | Persistent content, CMS, menu administration and rights-managed media | DATA-001, ADMIN-001, CMS-001, MENU-002–003, MEDIA-001–006; local browser upload/replacement is qualified, owner publication remains gated |
| WP-04 | Reservations, staff roles, feedback and authorization | AUTH-001, RES-001–003, STAFF-001, ADMIN-RES-001, NOTIFY-001, FEEDBACK-001–002, SETTINGS-001, AUTH-002; local 0.6.0 workflows qualified |
| WP-05 | Campaign/content planner, attribution, reporting | Deferred beyond this visual and engineering milestone |
| WP-06 | Hardening, QA, backup/restore, deployment and iPad runbook | QA-001–002; GitHub workflow execution, restore drill and physical iPad acceptance remain open |

## Active execution order

The registry records completed foundation and operations work with dependencies, acceptance criteria, requirements and evidence. All 45 local implementation tasks are complete; local milestones 0.2.0–0.6.0 are qualified. The application remains 0.1.0 unreleased until an application release is explicitly qualified.

## Current evidence and owner gates

- The INIT-001, Phase 2 and Phase 3 checkpoints remain in local Git history. The qualified 0.5.0 checkpoint is `e67f3e00d0b00eebfa88f4b0aebccc8cc5fb543a`; the 0.6.0 implementation checkpoint is `33c3284e3da5e3847939a1faaf787518f9148363` on `feature/INIT-001-engineering-foundation`.
- The frozen baseline verifier covers all 12 documents under `docs/baseline/0.1.0/`.
- Sponsor commercial-use confirmation is recorded separately in `docs/implementation/decisions/DEC-001-commercial-media-authorization-v0.1.0.md`.
- Restaurant-owner publication acceptance, venue accuracy, individual-image restrictions, menu and contact details remain separate gates.
- The bilingual menu, typed APIs, local D1 workflows, RBAC, CMS, category authoring/publication, rights-aware media, browser upload/retry/cancel and reviewed replacement (`MEDIA-006`) are implemented and locally verified.
- The 0.2.0–0.6.0 targets are qualified local development milestones, not application releases. The 0.6.0 acceptance flow is covered by `tests/e2e/reservation-operations.spec.ts`; its local-only status does not satisfy production identity/MFA, owner approval, hosted CI, physical iPad acceptance, restore or deployment gates.
- `origin` currently exposes only `main`; no remote `develop` exists. `gh auth status` exits successfully, but the GitHub repository API returns HTTP 401. Branch synchronization and PR creation remain unauthorized and unperformed.
- A scan of the candidate history ahead of `origin/main` found no credential signatures, database files, photo/archive bytes or prohibited binary assets. Older commits do contain path-only workstation cache and private archive references; current files are sanitized, and BLK-010 records the history review before any push.
- For current state, blockers and recent checks, see [STATUS.md](STATUS.md) and [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).
