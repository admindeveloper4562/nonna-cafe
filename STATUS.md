# Project status

Document version: 0.2.80
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (unchanged)
Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; **not qualified**

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Branch: `develop`; SHA `2129953094ab4bda766ac9e4620ad668e488015e`; tree `dff78c605b243f1b576ab67879b39bc60760e653`.
- PR #55 docs/registry reconciliation merged at the current SHA. Its exact head `484ffe5d2b230a80b2ea7d93f4b5fe4ff6c7cafe` has the same tree. Engineering `46986306967` and frozen-spec `46986307176` passed.
- PR #56 is open as a draft from `feature/v022-auth-g01-session-isolation`. Source commit `47ce27498d670008cc0cc068260a30a87fb2f3c6` (tree `d4623a950b967935da77998bd4b995bc67f5a28e`) adds staging-gated protected owner/marketing email verification request/completion to the session/password path. A mocked test confirms hash-at-rest, one-use consumption, pre-verification sign-in denial and secure sign-in after verification. Candidate migration 0080 is unintegrated and unstaged. Focused credential-auth tests passed 11/11; targeted ESLint, typecheck, build and in-memory replay of 0001–0080 passed. Frozen-spec run `46998829239` passed on `47ce27498d670008cc0cc068260a30a87fb2f3c6`. Engineering run `46998829251` passed candidate validation but failed at the intentional draft qualification guard; static/unit and all browser jobs were skipped. This is not an application failure or a qualification result. No real email, staging deployment or production action occurred. Keep the PR draft and flags false.
- PR #53 remains the latest qualified application runtime: head `95c57250d924ce661e0e2dcc47ddaf472a9d57e9`, integrated at `bed393b3346aa5afa9226fd3c206c725457c4eaf`, exact tree match. PR #49 consolidated PRs #46–#48; they are not claimed as independent develop integrations. PR #55 is integrated; PR #56 is the only open PR.

## Qualification and staging

- PR #53 engineering `46971570966` passed: 227 unit tests across 59 files and 88 browser scenarios (core 54, privacy/settings 7, restaurant-day/website 27). One transient core socket error passed on retry; aggregate quality passed. Frozen-spec run `46971570959` passed.
- Its synthetic recovery restored 78 migrations, 8 R2 objects and 13 hashed files in 35.733 seconds. Production RPO/RTO and provider-native recovery remain unmeasured.
- Guarded staging run `46973219445` passed exact-tree provenance, binding validation, health-only Preview deploy and smoke. It reported no migrations pending after 0078. `/healthz` returned HTTP 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned HTTP 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- PR #55 is documentation/registry only and did not change runtime or infrastructure. PR #56 adds a disabled-by-default protected session resolver and a gated owner/marketing password sign-in endpoint. Migration 0079 is not integrated or staged. Local focused auth tests passed 12/12; targeted ESLint and typecheck passed. A fresh SQLite replay of 0001–0079 previously confirmed immutable synthetic provenance and rejection of synthetic protected identities. No full remote application qualification or staging run is claimed.

## Registry and remaining gates

Candidate registry snapshot 0.2.80: 101 tasks, 92 complete, 9 in progress, none not started. Canonical develop remains on registry 0.2.79 until an eligible merge. `PRIV-005` is complete for the integrated synthetic engineering scope; production retention activation and real-data disposition remain owner/legal gates. The 251-entry, 17-category gap register is still being reconciled row by row; aggregate CI does not close it.

Actual business and employee data, bank/tax settings, approved public content, protected owner activation, physical iPad/printer acceptance, live Resend/LINE tests, privacy/legal activation, independent security review, provider-native recovery, CLOUD-001 publisher confirmation and exact production approval remain open. Authenticator-app MFA is owner-deferred; email verification is not MFA. The application is unreleased, v0.19.0 is not qualified, and production deployment remains prohibited.

**Next task:** implement the missing protected account verification and safe initial-owner provisioning path, then add the manager/staff PIN path and an owner-facing sign-in screen. Keep `PROTECTED_AUTH_ENABLED` false, local synthetic endpoints intact, staging health-only and production untouched until the complete path is reviewed and exactly qualified.
