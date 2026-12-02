# Current project checkpoint

Updated: 2026-12-03

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `f3d3f8a4e032e56d5b0b472c9df9b8232fe1a186`; tree `047eccc8fc826bce77a7e2cc78c5752be5deae68`.
- Registry: `0.2.77`; 101 tasks, 90 complete, 11 in progress, zero not started. The 251-entry, 17-category gap register remains partially reconciled.
- PR #49 merged the consolidated work from #46–#48. PR #50 merged service-day test synchronization at exact head `b3bdaca759ada9259d3d7e01495c6d7f8f68c9d3`; develop has the qualified tested tree `047eccc8fc826bce77a7e2cc78c5752be5deae68`.
- PR #50 engineering run `46949578502` and frozen-spec run `46949578858` passed: 223 unit + 88 browser tests, 311 total. The prior integrated failure `46929285113` was 310/311; the original trace/API artifact is unavailable. The corrected test waits for the UI's legitimate service-day API response and loaded state while preserving date and UTC payment assertions.

## Staging and infrastructure

- Guarded staging run `46957003852`, attempt 3, verified exact PR #50/base/tree provenance and passed deployment plus health-only smoke.
- Migration `0078_bill_payment_verification_reversals.sql` was applied to staging in attempt 2; attempt 3 found no migration pending.
- Preview `https://staging-nonna.admin-developer4562.workers.dev`: `/healthz` returned the expected `ok` body; `/`, `/admin/`, `/staff/`, `/api/v1/auth`, and `/api/v1/admin` returned 404. Production D1/R2 and Worker configuration were untouched. Direct Cloud-task egress to the Preview remains blocked.
- One existing Worker `nonna`, staging/production resources, managed credentials, and THB 0 additional spend remain the governing infrastructure constraints.

## Active development

- PR #51 remains open on old base `500b690…`. Its exact head `b150b4e6afde6b1fc1b6ee0df574aa5615903052` passed engineering `46951406987` and frozen-spec `46951407026` on that old base. Its local-only authentication test is preserved in the combined branch; do not describe PR #51 as merged.
- Current candidate branch: `fix/feedback-privacy-notice-revision`, based on the new develop checkpoint and preserving the PR #51 test. It removes the hardcoded feedback notice token, requires the active localized published revision at both UI and API, rejects stale consent and disables submission when no notice is published. Fixture 0011 is explicitly synthetic and development-only; no real privacy policy or production behavior is activated.
- Focused local checks: feedback privacy unit 3/3; feedback Chromium E2E 1/1; reservation-operations Chromium E2E 3/3; auth guard 5/5 on original PR #51; targeted ESLint, typecheck and diff checks passed. This combined candidate has not yet passed exact remote qualification.

## Remaining gates and next task

Actual restaurant, employee, bank/tax values, owner-approved public content, physical iPad/printer tests, live providers, privacy/legal activation, independent security review, provider-native recovery and CLOUD-001 publisher confirmation remain pending. Authenticator-app MFA is owner-deferred; email verification is not MFA. v0.19.0 is not qualified, and production remains prohibited.

**Next task:** publish the combined feedback/privacy and local-auth regression candidate against current `develop`, run its exact engineering and frozen-spec checks, then integrate only if required checks and review pass. Continue with protected non-local owner/manager authentication without relaxing local synthetic guards.
