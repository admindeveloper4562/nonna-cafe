# Project task register

Document version: 0.2.76
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The canonical machine-readable register is docs/implementation/tasks.json; historical and current evidence is in docs/implementation/EVIDENCE.md.

## Current inventory

Registry 0.2.76: 101 tasks — 91 complete, 10 in progress, 0 not started (90.1%). This counts registered engineering tasks only; it does not close the 251 NONNA-DELTA-001 entries or establish release readiness.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, PRIV-005, RMSQA-001, AUTH-EMAIL-001, RESEND-001.

Canonical develop is bed393b3346aa5afa9226fd3c206c725457c4eaf, tree 72b7c6e6972d9db6418e85008f4d4b95cc06be0b. PR #53 exact head 95c57250d924ce661e0e2dcc47ddaf472a9d57e9 has the same tree. PR #49, #50, #51, and #53 are integrated. PR #52 is closed unmerged. Changes from PRs #46–#48 were consolidated through #49, not individually merged.

## Current verification

PR #53 engineering run 46971570966 and frozen-spec run 46971570959 passed on the exact head. It recorded 227 unit tests across 59 files and 88 browser scenarios across core (54), privacy/settings (7), and restaurant-day/website (27). One core test had a transient local-server socket reset and passed on retry; aggregate qualification passed. The 315 total successful checks include that retried scenario.

The integrated staging run 46973219445 passed provenance, staging binding validation, deployment, and the health-only smoke. It found no migrations pending; staging migration 0078 had already been applied in guarded run 46957003852. The current smoke verified /healthz and protected application-route 404s. Production was untouched.

PR #49's exact qualification remains recorded in EVIDENCE.md. The PR #50 correction addressed the prior 310/311 integrated failure by explicitly synchronizing the service-day test with its loaded API state. PR #51's local-only authentication test remains in the integrated tree. PR #52 is closed unmerged; its changes were preserved in the later integrated candidate.

## Open task boundaries

- CLOUD-001: runtime egress and setup evidence exist; publisher-only confirmation of owner-private visibility and exact published setup/start values remains open.
- QA-005 / RMSQA-001: exact current candidate and staging smoke pass; broader row-by-row gap reconciliation, full integrated acceptance inventory and external acceptance remain open.
- CFG-001 / CFG-002 / CFG-003: source-backed CMS and readiness functionality exists; actual restaurant, payment and tax values remain unset; protected owner activation and physical iPad acceptance remain pending.
- EMP-003 / PRIV-005: synthetic photo/privacy lifecycle engineering is not actual-data activation or legal approval.
- AUTH-EMAIL-001 / RESEND-001: email verification and disabled-by-default provider engineering remain distinct from protected remote identity and authorized real delivery. Email is not MFA.

Do not close tasks from aggregate test results alone. v0.19.0 remains unqualified; application 0.1.0 remains unreleased; production requires the outstanding gates and explicit owner approval.
