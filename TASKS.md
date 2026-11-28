# Project task register

Document version: 0.2.3

Application version: 0.1.0 (checkpointed; unreleased)

Specification baseline: 0.1.0 (immutable)

`docs/implementation/tasks.json` is the machine-readable source of task state, dependencies, requirement traceability, acceptance criteria, and verification evidence. This file summarizes it for contributors. Update both in the same change.

## Delivery work packages

| Package | Frozen scope | Current mapping |
| --- | --- | --- |
| WP-01 | Governance, architecture, CI, environments | FOUNDATION-001–006 |
| WP-02 | Public UI, design system, multilingual content, APIs and menu | DESIGN-001–003, WEB-001–006, MENU-001, API-001, I18N-001, SEO-001 |
| WP-03 | Persistent content, CMS, menu administration and rights-managed media | DATA-001, ADMIN-001, CMS-001, MENU-002–003, MEDIA-001–006; local browser upload/replacement is qualified, owner publication remains gated |
| WP-04 | Reservations, staff roles, feedback and authorization | AUTH-001, RES-001–003, STAFF-001, ADMIN-RES-001, NOTIFY-001, FEEDBACK-001–002, SETTINGS-001, AUTH-002 |
| WP-05 | Campaign/content planner, attribution, reporting | Deferred beyond this visual and engineering milestone |
| WP-06 | Hardening, QA, backup/restore, deployment and iPad runbook | QA-001–002; GitHub workflow execution, restore drill and physical iPad acceptance remain open |

## Active execution order

The registry records completed foundation work and Phase 4 work with dependencies, acceptance criteria, requirements and evidence. Do not mark a task complete without matching evidence. Local milestones 0.2.0–0.5.0 are qualified; target 0.6.0 is in progress. The application remains 0.1.0 unreleased until an application release is explicitly qualified.

## Current evidence and owner gates

- The INIT-001, Phase 2 and Phase 3 checkpoints remain in local Git history. Phase 4 started from `2023296876a1cde54fdc4d17a6641c6e47f581dd` on `feature/INIT-001-engineering-foundation`; the 0.5.0 checkpoint is being recorded with this change.
- The frozen baseline verifier covers all 12 documents under `docs/baseline/0.1.0/`.
- Sponsor commercial-use confirmation is recorded separately in `docs/implementation/decisions/DEC-001-commercial-media-authorization-v0.1.0.md`.
- Restaurant-owner publication acceptance, venue accuracy, individual-image restrictions, menu and contact details remain separate gates.
- The bilingual menu, typed APIs, local D1 workflows, RBAC, CMS, category authoring/publication, rights-aware media, browser upload/retry/cancel and reviewed replacement (`MEDIA-006`) are implemented and locally verified.
- The 0.2.0–0.5.0 targets are qualified local development milestones, not application releases. The 0.6.0 reservation, staff, notification, feedback, settings and user-management work is active. Production identity/MFA, owner approval, hosted CI, physical iPad acceptance and deployment remain separate gates.
- For current state, blockers and recent checks, see [STATUS.md](STATUS.md) and [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).
