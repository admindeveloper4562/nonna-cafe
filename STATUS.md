# Project status

Document version: 0.2.77
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)

Frozen specifications: 0.1.0 and 0.2.0 (unchanged)

Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; not yet qualified

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `f3d3f8a4e032e56d5b0b472c9df9b8232fe1a186`, tree `047eccc8fc826bce77a7e2cc78c5752be5deae68`. PR #50 is merged. PRs #46–#48 were consolidated through PR #49 and are not claimed as individually merged.
- PR #50 exact head `b3bdaca759ada9259d3d7e01495c6d7f8f68c9d3`, base `500b69078a55b3a6bd85d29a9b00765c23f06f13`, passed engineering run `46949578502` and frozen-spec run `46949578858` (223 unit + 88 browser tests, 311 total). The develop merge tree equals the qualified tested tree.
- The service-day correction synchronizes the test with the legitimate current-day API response and loaded state; it preserves the open-day, Bangkok date and UTC payment-attribution assertions. The original failing run's trace was unavailable, so no original response is claimed.

## Registry and current work

Registry 0.2.77 contains 101 tasks: 90 complete, 11 in progress and 0 not started. FEEDBACK-001 is in progress while the published-notice revision change awaits remote exact qualification and integration. Task counts do not close the 251-entry gap register or establish release readiness.

PR #51's test-only local-auth guard remains an open PR on its original base `500b690…`; its exact head `b150b4e6afde6b1fc1b6ee0df574aa5615903052` passed engineering `46951406987` and frozen-spec `46951407026` on that older base. Its test is preserved in the current feedback/privacy candidate. That combined candidate still requires exact current-base CI and review; PR #51 is not described as merged.

## Migrations and staging

- Integrated repository inventory: migrations `0001–0078`; guarded staging migration `0078_bill_payment_verification_reversals.sql` was applied to `nonna-db-staging`.
- Staging run `46957003852`, attempt 3, passed exact PR/base/tree provenance, deployed the existing named staging Preview and passed the health-only smoke. Attempt 2 applied migration 0078 but timed out on the health request; the final attempt found no migration pending and completed the smoke.
- Preview: https://staging-nonna.admin-developer4562.workers.dev. `GET /healthz` passed with status `ok`; `/`, `/admin/`, `/staff/`, `/api/v1/auth`, and `/api/v1/admin` returned 404. Production resources were untouched. Direct requests from this Cloud task remain blocked by restricted egress.

## Remaining owner and external gates

Actual restaurant, employee, bank and tax values; approved public copy/media; physical iPad and printer acceptance; monitored email reply-to; live Resend/LINE delivery; privacy/legal activation; independent security review; provider-native recovery; publisher confirmation for CLOUD-001; and exact production approval remain open. Authenticator-app MFA is owner-deferred; email verification is not MFA. The application remains unreleased and no production deployment is authorized.

See [CURRENT_CHECKPOINT.md](docs/handover/CURRENT_CHECKPOINT.md), [FINAL_ENGINEERING_STATUS.md](docs/handover/FINAL_ENGINEERING_STATUS.md), and [RELEASE_QUALIFICATION.md](docs/handover/RELEASE_QUALIFICATION.md) for current evidence and next steps.
