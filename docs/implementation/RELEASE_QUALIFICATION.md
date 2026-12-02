# Release qualification

**Snapshot:** 2026-12-02 11:44 UTC, during exact-candidate checks. The milestone label is a target only.

## Current candidate

| Item | Observed state |
| --- | --- |
| Repository | [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe) |
| Live canonical `develop` | `c4d3ecf350363214a1ebb67db9182458ce37dd6c` |
| PR #45 | Open, non-draft, base `develop`, head `c7f7d73fcdd9efc8c67e88eec714ca3b85add840`; GitHub reported merge state `UNSTABLE` at the check snapshot |
| Frozen-spec run | `46873249912` passed on the exact PR #45 head |
| Engineering run | `46873249842`: candidate preflight and static/unit job passed; `e2e-privacy-settings` and `e2e-restaurant-day` failed; `e2e-core` was still running at the latest status query. No completed quality aggregate was observed. **Not qualified.** |
| Source migrations | `develop` contains 0001–0074; PR #45 candidate adds 0075–0077. Candidate migrations are not staging evidence. |
| Registry snapshot | The candidate file `docs/implementation/tasks.json` says 0.2.73, 101 tasks (91 complete, 10 in progress), but its checkpoint SHA is 7a002… and contradicts live `develop` at c4d3…. Reconcile before using those counts as current. |

A passing candidate preflight is not full qualification. This documentation branch adds no application code and has not been included in run `46873249842`; if these files enter the merge candidate, qualify that exact resulting SHA.

## Existing evidence

- Staging workflow run [46860414706](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/46860414706) completed successfully on live develop `c4d3ecf350363214a1ebb67db9182458ce37dd6c`. The exact-provenance, deploy-preview and smoke jobs passed. This preserves the existing health-only boundary; it does not qualify PR #45 or production.
- The prior exact PR #40 engineering evidence is run `46778241920`, frozen-spec run `46778241833`, on head `5e26ae97105ab140336f2c40271e68c4a0f301fe`: 135 unit tests and 75 Playwright cases across Chromium, Firefox and WebKit passed, with one test passing on retry after a timeout. This is historical evidence only.
- Earlier clean-checkout evidence remains recorded: 56 unit tests, 35 Playwright tests across three browsers, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. It was not repeated for the current candidate. No coverage percentage is available.
- Existing source reports that the health-only Preview previously returned HTTP 200 at `/healthz` and HTTP 404 for application route roots. Do not treat that historical check as proof that the full application is protected now.

## v0.19.0 gate definition

v0.19.0 means **Engineering Completion and Owner Configuration Readiness**: dependency-ready source, ordinary iPad CMS configuration, approved synthetic RMS workflows, email-verification engineering, disabled-by-default provider adapters, synthetic privacy lifecycle, integrated acceptance, exact remote engineering qualification, owner onboarding and Codex Cloud continuation. It is not qualified until its exact candidate checks and applicable engineering acceptance pass.

Application version remains 0.1.0 (unreleased); frozen specifications 0.1.0 and 0.2.0 remain immutable. Do not use v0.19.0 to imply qualification or release v1.0.0.

## External release gates

These remain separate from source configuration and synthetic tests:

- Actual restaurant facts, menu, prices, capacity, staff enrollment and approved final brand/media.
- Physical iPad workflow and receipt-printer acceptance.
- Actual bank/PromptPay verification and tax/legal configuration.
- Live Resend and LINE delivery authorization and test.
- Owner/legal privacy policy approval and production activation.
- Independent technical security review; authenticator-app MFA remains owner-deferred with residual risk.
- Provider-native encrypted backup/restore and recovery review.
- Production domain activation and explicit approval of the exact production candidate.

Production deployment, live messaging, application exposure through the health-only Preview and automatic financial-record deletion remain prohibited pending their applicable approvals.

## Repository traceability

Use [TASKS.md](../../TASKS.md), [tasks.json](tasks.json), [EVIDENCE.md](EVIDENCE.md), [BLOCKERS.md](BLOCKERS.md), and the [current checkpoint](../handover/CURRENT_CHECKPOINT.md) as mutable records. Current file snapshots must be reconciled with live `develop` and the exact PR before merge; preserve historical run evidence with its tested SHA.
