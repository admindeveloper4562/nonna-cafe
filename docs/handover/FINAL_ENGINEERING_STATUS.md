# NONNA final engineering status

Updated: 2026-12-03

## Current status

Milestone `0.19.0` — Engineering Completion and Owner Configuration Readiness — is **not qualified**. PR #50's exact service-day correction is integrated; the exact tested tree is on `develop`, migration 0078 is staged, and the final guarded staging smoke passed. Remaining registered engineering tasks, the partially reconciled gap register and external owner gates remain open. Production deployment is prohibited.

## Repository and current candidate

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop`; SHA `f3d3f8a4e032e56d5b0b472c9df9b8232fe1a186`; tree `047eccc8fc826bce77a7e2cc78c5752be5deae68`.
- PR #50 head `b3bdaca759ada9259d3d7e01495c6d7f8f68c9d3`, base `500b69078a55b3a6bd85d29a9b00765c23f06f13`, qualified by engineering `46949578502` and frozen-spec `46949578858`; merge tree is identical to the candidate tree.
- PR #49 consolidated PRs #46–#48. They are not individually described as merged or as separate qualification boundaries.
- PR #51 remains open on its old base. Its test-only local-auth head `b150b4e6afde6b1fc1b6ee0df574aa5615903052` passed engineering `46951406987` and frozen-spec `46951407026` against base `500b690…`; that code is preserved in the current feedback/privacy candidate but the combined current-base tree needs its own qualification.
- Registry `0.2.77`: 101 tasks, 90 complete, 11 in progress, 0 not started. The 251-gap, 17-category audit is not fully reconciled. Application `0.1.0` is unreleased; specifications `0.1.0` and `0.2.0` remain immutable.

## Service-day qualification and tests

Integrated run `46929285113` failed at 310/311: static/unit 223/223, core browser 54/54, privacy/settings 7/7, restaurant-day/website 26/27. The failed test was the Bangkok-midnight service-day scenario. Its referenced trace and error-context artifact were not uploaded; the exact original API response is unknown.

PR #50 waits for and asserts the actual `GET /api/v1/staff/service-days/current` response and loaded status card, while retaining the `เปิดให้บริการ` heading and late-payment UTC/business-date checks. It changes E2E synchronization only. Exact qualification passed 223 unit and 88 browser tests (311 total): core 54, privacy/settings 7 and restaurant-day/website 27. Static, audit, specification, manifest, lint, TypeScript, build, and quality aggregation passed; the candidate artifact proved base/head/tree provenance.

The next candidate is `fix/feedback-privacy-notice-revision`. It requires the currently published localized privacy revision, fails closed when the policy is missing, rejects stale consent, and uses only a clearly synthetic E2E fixture. It preserves the PR #51 local-only development-auth regression test. Focused local results: 3 feedback privacy unit tests, feedback E2E 1/1, reservation-operations E2E 3/3, auth boundary test 5/5 from PR #51, targeted ESLint, typecheck and diff checks passed. This candidate remains unqualified remotely.

## Tasks, routes and configuration

Current task counts and criteria are in [TASKS.md](../../TASKS.md) and [tasks.json](../implementation/tasks.json). Source-derived public, staff, admin and API routes and user journeys are in [ROUTES_AND_USER_FLOWS.md](ROUTES_AND_USER_FLOWS.md); the role-capability matrix is recorded there. Configuration keys, consumers, validation, publication and missing-value behavior are tracked in [CONFIGURATION_CONSUMERS.md](../implementation/CONFIGURATION_CONSUMERS.md). The owner iPad workflow is in [IPAD_OWNER_SETUP.md](IPAD_OWNER_SETUP.md). Actual restaurant, employee, bank and tax values remain unset.

## Data and infrastructure

- Integrated migration inventory: `0001–0078` (78 migrations). No new migration was added for the service-day correction or feedback privacy fixture.
- Staging workflow `46957003852` attempt 3 passed exact PR #50/base/tree provenance, deployed the named health-only Preview, and passed the smoke. Attempt 2 applied migration 0078; attempt 3 reported no migrations pending.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev. `GET /healthz` passed with `status=ok`; `/`, `/admin/`, `/staff/`, `/api/v1/auth`, and `/api/v1/admin` returned HTTP 404. A first deployment smoke timed out; the guarded deploy-job rerun passed. Direct Preview requests are blocked by this Cloud task's egress. Production was untouched.
- Synthetic recovery evidence from PR #49: 78 migrations, 8 R2 objects and 13 hashed backup files in 30.182 seconds. Production/provider-native recovery and RPO/RTO were not measured.
- Preserve one Worker `nonna`, isolated staging/production D1 and R2, existing managed credentials, and THB 0 additional spend. No live Resend/LINE message was sent.

## Owner decisions, remaining acceptance and release

The temporary sender remains `nonna@astarianhq.com`; live delivery stays disabled, and no monitored reply-to has been supplied. Email verification is not MFA; authenticator-app MFA is owner-deferred. No Cloudflare Access, Zero Trust or Turnstile is introduced.

Pending gates include actual business and employee configuration; approved media/public content; protected owner activation; physical iPad, QR and printer acceptance; live Resend and LINE tests; owner/legal privacy activation; independent security review; provider-native encrypted recovery; publisher confirmation for CLOUD-001; exact production candidate approval. Synthetic tests do not satisfy these gates.

The exact G01–G13 definitions and evidence remain in [RELEASE_QUALIFICATION.md](RELEASE_QUALIFICATION.md). All gates remain pending; G13 is the explicit owner decision stop after G01–G12. No v1.0.0 release or production deployment is authorized.

## Continuation

**Next exact task:** publish and qualify the current feedback/privacy candidate against `develop`, preserving the PR #51 test in the same reviewed tree. Merge only after exact engineering/frozen-spec checks and required review pass. Then continue protected non-local owner/manager access with strict environment separation and keep development authentication local-only. Fetch live GitHub state before each integration; do not reset historical SHAs or bypass checks.
