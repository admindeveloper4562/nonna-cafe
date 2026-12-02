# Project status

Document version: 0.2.75
Updated: 2026-12-02

Application version: 0.1.0 (unreleased)

Frozen specifications: 0.1.0 and 0.2.0 (unchanged)

Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; not yet qualified

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- `develop`: `ae06a5fb81652dfa2c83514acb1cd782a386b2a1`; PRs #1–#45 are merged. PR #43 is merged as well; old documentation calling it outstanding is corrected.
- PR #45 exact candidate tree is preserved in the merge. Engineering run `46889635359` and frozen-spec run `46889635484` passed (220 unit tests, 87 browser tests, 307 total). Staging workflow `46914403652` passed its provenance, migration/deploy and health-only smoke steps.
- PRs #46–#48 remain open draft PRs. Their histories are preserved in consolidated PR #49 (`feature/dec02-integrated-qualification`); the source PRs are not represented as individually merged. PR #49 is ready for review. Initial exact engineering run `46920080217` found two unit-test fixture assumptions (221 passed, 2 failed); lint, typecheck, frozen-spec run `46920080101`, and the privacy/settings browser group passed. The fixtures are corrected on the latest candidate head and exact qualification must run again.

## Registry and implementation state

Registry 0.2.74 contains 101 tasks: 91 complete, 10 in progress, 0 not started (90.1%). Do not read this as a closure rate for the 251 NONNA-DELTA-001 audit entries or as release qualification.

The candidate combines false payment-verification reversal (no refund), zone edit preservation and safe synthetic QR labeling, and the sanitized 251-entry gap crosswalk. Focused fixes also address a guest-cancellation audit race, published visit settings, and real-table QR export. Current added browser tests have not run locally because dependencies are absent; the exact remote candidate is the qualification boundary.

The prior clean-checkout evidence remains historical and was not repeated. No claim is made that the current candidate passed tests.

## Migrations and staging

- Integrated repository inventory: migrations 0001–0077. PR #46 candidate migration 0078 is not applied.
- The PR #45 guarded staging workflow succeeded, including migration/deploy and health-only smoke. Direct migration-history read-back from this task is unavailable.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev. CI smoke boundary: `/healthz` returns 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth`, and `/api/v1/admin` return 404. Direct task egress to the host is proxy-blocked. Production remains untouched.

## Remaining owner and external gates

Actual restaurant and payment/tax configuration, employee enrollment, owner content/media publication, physical iPad/printer acceptance, monitored reply-to, live Resend/LINE delivery, legal/privacy activation, independent security review, provider-native recovery, and explicit production approval remain open. CLOUD-001 still requires publisher-side confirmation of owner-private visibility and published setup/start values. Authenticator-app MFA remains deferred by the owner; email verification is not MFA.

See [CURRENT_CHECKPOINT.md](docs/handover/CURRENT_CHECKPOINT.md) and [ROUTES_AND_USER_FLOWS.md](docs/handover/ROUTES_AND_USER_FLOWS.md) for the active branch, route boundaries, qualification and exact next task. The application remains unreleased; production deployment remains prohibited.
