# Project status

Document version: 0.2.75
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)

Frozen specifications: 0.1.0 and 0.2.0 (unchanged)

Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; not yet qualified

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- `develop`: `500b69078a55b3a6bd85d29a9b00765c23f06f13`. PR #49 is merged. PRs #46–#48 are shown as merged in live GitHub metadata, with their implementation consolidated through #49; do not treat their original PR heads as separate qualification boundaries.
- PR #49 exact head `de54f3770b01c81c8263bea7e23e95a64151e2c1` and tree `535dff444e2a5c086a3fd6d9804f9114f8940675` passed engineering runs `46926788145`/`46928169398` and frozen-spec runs `46926788270`/`46928167496`. Post-merge integrated run `46929285113` failed at 310/311 (restaurant-day/website 26/27); staging was skipped.
- PR #50 corrects the service-day E2E synchronization/assertion; source-change commit `e104dd3a4c71c3f42a30aa36108f8b2218f81e96`. Its focused local browser test passed 1/1, targeted ESLint and diff checks passed. GitHub currently reports no remote workflows/checks for the PR; it remains unqualified.

## Registry and implementation state

Registry 0.2.75 contains 101 tasks: 91 complete, 10 in progress, 0 not started (90.1%). Do not read this as a closure rate for the 251 NONNA-DELTA-001 audit entries or as release qualification.

PR #49 integrates false payment-verification reversal (not a refund), zone edit preservation, synthetic QR export labeling and the gap crosswalk. Those source changes are integrated; the merged tree still failed one of 311 integrated checks. PR #50 adds an exact API response assertion and loaded-card wait for the failing service-day browser scenario. It does not change application behavior or the financial/timezone assertions.

The prior clean-checkout evidence remains historical and was not repeated. No claim is made that the current candidate passed tests.

## Migrations and staging

- Integrated repository inventory: migrations 0001–0078. Staging is last confirmed through 0077; migration 0078 has not been confirmed remotely.
- Integrated run `46929285113` skipped staging because the aggregate engineering check failed. No new deployment or remote health/route probe is claimed.
- Existing health-only Preview: https://staging-nonna.admin-developer4562.workers.dev. Prior guarded smoke evidence checks `/healthz` 200 and `/`, `/admin/`, `/staff/`, `/api/v1/auth`, and `/api/v1/admin` 404. Production remains untouched.

## Remaining owner and external gates

Actual restaurant and payment/tax configuration, employee enrollment, owner content/media publication, physical iPad/printer acceptance, monitored reply-to, live Resend/LINE delivery, legal/privacy activation, independent security review, provider-native recovery, and explicit production approval remain open. CLOUD-001 still requires publisher-side confirmation of owner-private visibility and published setup/start values. Authenticator-app MFA remains deferred by the owner; email verification is not MFA.

See [CURRENT_CHECKPOINT.md](docs/handover/CURRENT_CHECKPOINT.md) and [ROUTES_AND_USER_FLOWS.md](docs/handover/ROUTES_AND_USER_FLOWS.md) for the active branch, route boundaries, qualification and exact next task. The application remains unreleased; production deployment remains prohibited.
