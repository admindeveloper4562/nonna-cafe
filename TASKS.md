# Project task register

Document version: 0.2.77
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)

Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable source is `docs/implementation/tasks.json`; historical and current qualification evidence is in `docs/implementation/EVIDENCE.md`.

## Current inventory

Registry 0.2.77: 101 tasks — 90 complete, 11 in progress, 0 not started (89.1%). “Complete” means the task's registered engineering criteria are implemented, verified and integrated. It does not close the 251-entry audit, establish production readiness or authorize release.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, PRIV-005, RMSQA-001, AUTH-EMAIL-001, RESEND-001 and FEEDBACK-001.

Canonical `develop` is `f3d3f8a4e032e56d5b0b472c9df9b8232fe1a186`, tree `047eccc8fc826bce77a7e2cc78c5752be5deae68`. PR #50 is merged with its qualified tree preserved. Changes from PRs #46–#48 were consolidated through PR #49; they were not individually merged.

## Current verification

PR #50 head `b3bdaca759ada9259d3d7e01495c6d7f8f68c9d3` / base `500b69078a55b3a6bd85d29a9b00765c23f06f13` passed engineering run `46949578502` and frozen-spec run `46949578858`: 223 unit and 88 browser tests (311 total). Develop merge `f3d3f8a4e032e56d5b0b472c9df9b8232fe1a186` has the same tested tree. Staging run `46957003852` attempt 3 verified the exact PR/base/tree, confirmed staging migration 0078 and passed the health-only preview smoke.

PR #51 remains open on its old base `500b690…`. Its exact original head `b150b4e6afde6b1fc1b6ee0df574aa5615903052` passed runs `46951406987` and `46951407026` on that base. Its local-auth regression test is preserved in the current combined feedback/privacy candidate; that candidate needs current-base qualification before integration. No source change or assertion is being treated as remotely qualified yet.

Focused local verification for the candidate: 3 feedback privacy unit tests; feedback Chromium E2E 1/1; reservation-operations Chromium E2E 3/3; auth boundary regression previously passed 5/5 on PR #51; targeted ESLint, `npm run typecheck`, and `git diff --check` passed. These targeted results are not the full candidate qualification.

## Open task boundaries

- `CLOUD-001`: runtime policy and setup evidence are recorded; publisher-only confirmation of owner-private visibility and published setup/start values remains open.
- `QA-005` / `RMSQA-001`: the service-day regression and guarded staging evidence now pass. Broad gap-row reconciliation, complete integrated RMS evidence and external acceptance remain open.
- `CFG-001` / `CFG-002` / `CFG-003`: configuration capability is present in integrated sources; actual restaurant, payment/tax values, protected owner activation and physical iPad acceptance remain pending.
- `EMP-003` / `PRIV-005`: synthetic lifecycle and restore engineering remain distinct from legal activation and any actual-data disposition.
- `AUTH-EMAIL-001` / `RESEND-001`: keep email verification fail-closed and live delivery disabled until protected-path, owner and provider acceptance. Email is not MFA.
- `FEEDBACK-001`: require the current published localized privacy-notice revision; implementation is on the current candidate branch, but exact current-base remote qualification and integration are pending.

The 251-entry, 17-category gap register is only partly reconciled. v0.19.0 remains unqualified, application 0.1.0 remains unreleased, and production is prohibited without the required gates and explicit owner approval.
