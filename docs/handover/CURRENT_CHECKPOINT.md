# Current project checkpoint

Updated: 2026-12-03

## Canonical state

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `2129953094ab4bda766ac9e4620ad668e488015e` (tree `dff78c605b243f1b576ab67879b39bc60760e653`).
- Integrated registry 0.2.79: 101 tasks (92 complete, 9 in progress, 0 not started). Candidate registry 0.2.82; task counts do not close the 251 gap entries.
- Application 0.1.0 is unreleased. Frozen specifications 0.1.0 and 0.2.0 are unchanged. v0.19.0 is not qualified.

## Service-day integration failure

- Integrated run `46929285113` failed 310/311 on `tests/e2e/service-days.spec.ts`; the original trace/error artifact was unavailable.
- Merged PR #50 corrected test synchronization: it waits for `GET /api/v1/staff/service-days/current`, asserts the persisted open-day response, then checks the loaded open state and preserves Bangkok business-date and UTC late-payment assertions. Exact engineering `46949578502` and frozen-spec `46949578858` passed. The same scenario passed in PR #53 engineering `46971570966` (227 unit + 88 browser tests; frozen-spec `46971570959` passed). This supports a test startup race; it did not demonstrate a production financial defect.

## Qualification and staging

- PR #53 is the latest qualified application runtime; its exact tree was merged at `bed393b3346aa5afa9226fd3c206c725457c4eaf`. Later PR #54/#55 changes added a health-only boundary regression and documentation/registry updates; runtime source remains unchanged. Synthetic recovery: 78 migrations, 8 R2 objects and 13 hashed files in 35.733 seconds. Production RPO/RTO are unmeasured.
- Guarded staging run `46973219445` passed exact provenance and health-only Preview smoke; migration 0078 was already applied (`46957003852`). Preview: https://staging-nonna.admin-developer4562.workers.dev. `/healthz` returned 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned 404. Production was untouched.
- Integrated/staging migrations: 0001–0078. Candidate migrations 0079–0081 are not integrated or staged.

## Active candidate

- PR #56: https://github.com/admindeveloper4562/nonna-cafe/pull/56
- Branch `feature/v022-auth-g01-session-isolation`; latest source `1156a4b9f12dd509e67b54deb3b367ede6cbd28e` (tree `3590a71e66fc6a46187b1364e604791a93580de4`). It contains gated owner bootstrap, protected owner/marketing password sign-in/recovery, employee-PIN sign-in, iPad sign-in UI, and migrations 0079–0081.
- Exact frozen-spec run `47006964538` passed. Exact engineering `47006964560` passed candidate validation but stopped at the intentional draft guard; static/unit/browser jobs were skipped. Current local focused auth tests passed 32/32; typecheck, targeted ESLint, build and diff check passed. Employee-auth Playwright passed 6/6 on preceding source `90d60825...` only. This is not full remote qualification.
- Protected auth flags remain false. No identity was provisioned, no live email was sent, no candidate migration/deployment was applied, and production is untouched.

## Remaining gates and next task

Actual restaurant/employee/bank/tax values, remote CMS and business APIs, physical iPad/printer/QR acceptance, live Resend/LINE delivery, legal/privacy activation, independent security review, provider-native recovery, publisher-only CLOUD-001 confirmation, and exact production approval remain open. Email verification is not MFA; authenticator-app MFA is owner-deferred.

**Next task:** implement the first explicitly gated protected admin API slice with provenance-separated synthetic/non-synthetic records and focused authorization tests. Keep development accounts loopback-only, staging health-only, protected flags false, and production untouched until exact qualification and independent review.
