# Project status

Document version: 0.2.82
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (unchanged)
Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; **not qualified**

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Branch: `develop`; SHA `2129953094ab4bda766ac9e4620ad668e488015e`; tree `dff78c605b243f1b576ab67879b39bc60760e653`.
- PR #55 docs/registry reconciliation merged at the current SHA. Its exact head `484ffe5d2b230a80b2ea7d93f4b5fe4ff6c7cafe` has the same tree. Engineering `46986306967` and frozen-spec `46986307176` passed.
- PR #56 remains open as a draft from `feature/v022-auth-g01-session-isolation`. Latest source `1156a4b9f12dd509e67b54deb3b367ede6cbd28e` (tree `3590a71e66fc6a46187b1364e604791a93580de4`) adds a managed-email allowlisted owner bootstrap, protected password/PIN sign-in UI, email-verified password recovery and migration 0081; local synthetic sessions remain loopback-only. On this exact head, frozen-spec run `47006964538` passed; engineering run `47006964560` passed candidate validation then stopped at the intentional draft guard, skipping all application jobs. Local focused auth tests passed 32/32, typecheck/build/lint passed; employee-auth Playwright passed 6/6 on preceding source `90d60825...` only. This is not full remote qualification. Migrations 0079–0081 remain candidate-only; flags remain false; no staging migration/deployment, live email or production action occurred.
- PR #53 remains the latest qualified application runtime: head `95c57250d924ce661e0e2dcc47ddaf472a9d57e9`, integrated at `bed393b3346aa5afa9226fd3c206c725457c4eaf`, exact tree match. PR #49 consolidated PRs #46–#48; they are not claimed as independent develop integrations. PR #55 is integrated; PR #56 is the only open PR.

## Qualification and staging
- The prior integrated 310/311 failure is resolved by merged PR #50. The original workflow had no trace/error artifact; the corrected test verifies the current-day API response and inserted open record before asserting the loaded heading and retaining Bangkok-date/UTC-payment attribution. PR #50 exact engineering `46949578502` and frozen-spec `46949578858` passed; PR #53 later passed the same scenario in engineering `46971570966`.

- PR #53 engineering `46971570966` passed: 227 unit tests across 59 files and 88 browser scenarios (core 54, privacy/settings 7, restaurant-day/website 27). One transient core socket error passed on retry; aggregate quality passed. Frozen-spec run `46971570959` passed.
- Its synthetic recovery restored 78 migrations, 8 R2 objects and 13 hashed files in 35.733 seconds. Production RPO/RTO and provider-native recovery remain unmeasured.
- Guarded staging run `46973219445` passed exact-tree provenance, binding validation, health-only Preview deploy and smoke. It reported no migrations pending after 0078. `/healthz` returned HTTP 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned HTTP 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- PR #55 is documentation/registry only and did not change runtime or infrastructure. PR #56 remains a partial, unqualified protected-auth candidate. Its UI and backend are not exposed in the current health-only Preview; the owner bootstrap requires managed `PROTECTED_OWNER_EMAIL` and separate live-email authorization. No full remote application qualification or staging run is claimed.

## Registry and remaining gates

Candidate registry snapshot 0.2.82: 101 tasks, 92 complete, 9 in progress, none not started. Canonical develop remains on registry 0.2.79 until an eligible merge. PRIV-005 is complete for integrated synthetic scope; production retention activation and real-data disposition remain owner/legal gates. The 251-entry, 17-category gap register is still being reconciled row by row; aggregate CI does not close it.

Actual business and employee data, bank/tax settings, approved public content, protected owner activation, physical iPad/printer acceptance, live Resend/LINE tests, privacy/legal activation, independent security review, provider-native recovery, CLOUD-001 publisher confirmation and exact production approval remain open. Authenticator-app MFA is owner-deferred; email verification is not MFA. The application is unreleased, v0.19.0 is not qualified, and production deployment remains prohibited.

**Next task:** implement the first explicitly gated protected admin API slice with provenance-separated synthetic/non-synthetic records and focused authorization tests. Keep development accounts loopback-only, staging health-only, protected flags false, and production untouched until exact qualification and independent review.
