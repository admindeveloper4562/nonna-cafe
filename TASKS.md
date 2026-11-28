# Project task register

Document version: 0.2.2

Application version: 0.1.0 (checkpointed; unreleased)

Specification baseline: 0.1.0 (immutable)

`docs/implementation/tasks.json` is the machine-readable source of task state, dependencies, requirement traceability, acceptance criteria, and verification evidence. This file summarizes it for contributors. Update both in the same change.

## Delivery work packages

| Package | Frozen scope | Current mapping |
| --- | --- | --- |
| WP-01 | Governance, architecture, CI, environments | FOUNDATION-001–006 |
| WP-02 | Public UI, design system, multilingual content, APIs and menu | DESIGN-001–003, WEB-001–005, MENU-001, API-001, I18N-001, SEO-001 |
| WP-03 | Persistent content, CMS, menu administration and rights-managed media | DATA-001, ADMIN-001, CMS-001, MENU-002–003, MEDIA-001–005; browser upload/replacement remains open |
| WP-04 | Reservations, staff roles, feedback and authorization | AUTH-001; production identity/MFA and live reservation/feedback policies remain gated |
| WP-05 | Campaign/content planner, attribution, reporting | Deferred beyond this visual and engineering milestone |
| WP-06 | Hardening, QA, backup/restore, deployment and iPad runbook | QA-001–002; GitHub workflow execution, restore drill and physical iPad acceptance remain open |

## Active execution order

The registry records Phase 2 work and Phase 3 additions with dependencies, acceptance criteria, requirements and evidence. Do not mark a task complete without matching evidence. The target plan spans 0.2.0–0.5.0; the application remains 0.1.0 unreleased until a release is explicitly qualified.

## Current evidence and owner gates

- The INIT-001 and Phase 2 checkpoints remain in local Git history. The Phase 3 feature checkpoint is `dfabac2c409a643533ba18a3c960abf2c9ca0231` on `feature/INIT-001-engineering-foundation`.
- The frozen baseline verifier covers all 12 documents under `docs/baseline/0.1.0/`.
- Sponsor commercial-use confirmation is recorded separately in `docs/implementation/decisions/DEC-001-commercial-media-authorization-v0.1.0.md`.
- Restaurant-owner publication acceptance, venue accuracy, individual-image restrictions, menu and contact details remain separate gates.
- The bilingual public menu, typed public APIs, local D1 workflows, local RBAC, CMS, category authoring/publication (`MENU-003`) and rights-aware media catalog are implemented. Focused browser evidence covers category drafts, publication, order changes, revisions, access denial, and archive dependencies. Browser upload/replacement (`MEDIA-006`) remains open.
- The 0.2.0, 0.3.0 and 0.4.0 targets are locally qualified development milestones, not application releases. The 0.5.0 administration milestone is in progress. Production identity/MFA, owner content approval, GitHub-hosted CI, physical iPad acceptance and deployment are separate gates.
- For current state, blockers and recent checks, see [STATUS.md](STATUS.md) and [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).
