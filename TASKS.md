# Project task register

Document version: 0.1.1

Application version: 0.1.0 (checkpointed; unreleased)

Specification baseline: 0.1.0 (immutable)

`docs/implementation/tasks.json` is the machine-readable source of task state, dependencies, requirement traceability, acceptance criteria, and verification evidence. This file summarizes it for contributors. Update both in the same change.

## Delivery work packages

| Package | Frozen scope | Current mapping |
| --- | --- | --- |
| WP-01 | Governance, architecture, CI, environments | FOUNDATION-001–005 |
| WP-02 | Public UI, design system, multilingual content and menu | DESIGN-001–003, WEB-001–004, I18N-001, SEO-001 |
| WP-03 | CMS and rights-managed media | MEDIA-001–003; CMS remains future work |
| WP-04 | Reservations, staff roles, feedback | No Phase 2 live workflow; owner policy and identity inputs remain open |
| WP-05 | Campaign/content planner, attribution, reporting | Deferred beyond this visual and engineering milestone |
| WP-06 | Hardening, QA, backup/restore, deployment and iPad runbook | QA-001; deployment, restore and physical iPad gates remain future work |

## Active execution order

The registry follows the directive order: FOUNDATION-001–005, MEDIA-001–003, DESIGN-001–003, WEB-001–004, I18N-001, SEO-001, QA-001. Do not mark a task complete without matching evidence. Keep deferred operational work in its package and do not imply release acceptance.

## Current evidence and owner gates

- The initial implementation is checkpointed at `af6418877e20d7a9313609ba1b05ba094bb02275` on `feature/INIT-001-engineering-foundation`.
- The frozen baseline verifier covers all 12 documents under `docs/baseline/0.1.0/`.
- Sponsor commercial-use confirmation is recorded separately in `docs/implementation/decisions/DEC-001-commercial-media-authorization-v0.1.0.md`.
- Restaurant-owner publication acceptance, venue accuracy, individual-image restrictions, menu and contact details remain separate gates.
- All directed Phase 2 implementation tasks have local verification evidence; WP-02/WP-03 still have owner/CMS residual scope and WP-06 retains operational gates. The 0.2.0 milestone is not released.
- For current state, blockers and recent checks, see [STATUS.md](STATUS.md) and [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).
