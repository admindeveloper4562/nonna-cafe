# Project status

Document version: 0.2.77
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (unchanged)
Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; **not qualified**

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Branch: `develop`; SHA `75bdeeecb52c3650a774bf5a107c547401fef5c6`; tree `a88a2e36f481b1b6d80c5482540d52e7094944c2`.
- PR #54 head `6ee97f0c387e47d1917a051db0034ed1a885e2f2` merged at `75bdeeecb52c3650a774bf5a107c547401fef5c6`; merge tree equals the tested tree. Engineering run `46981058019` and frozen-spec run `46981057830` passed. Codex review on the exact head found no issues.
- PR #53 remains the latest runtime/application candidate: head `95c57250d924ce661e0e2dcc47ddaf472a9d57e9`, integrated at `bed393b3346aa5afa9226fd3c206c725457c4eaf`, exact tree match. PR #49 consolidated PRs #46–#48; they are not claimed as independent develop integrations. PRs #50, #51 and #53 are integrated; PR #52 was closed unmerged after its source was preserved. No open PRs were returned by the live GitHub query.

## Qualification and staging

- PR #53 engineering `46971570966` passed: 227 unit tests across 59 files and 88 browser scenarios (core 54, privacy/settings 7, restaurant-day/website 27). One transient core socket error passed on retry; aggregate quality passed. Frozen-spec run `46971570959` passed.
- Its synthetic recovery restored 78 migrations, 8 R2 objects and 13 hashed files in 35.733 seconds. Production RPO/RTO and provider-native recovery remain unmeasured.
- Guarded staging run `46973219445` passed exact-tree provenance, binding validation, health-only Preview deploy and smoke. It reported no migrations pending after 0078. `/healthz` returned HTTP 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned HTTP 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- PR #54 adds a staging health-only route regression and reconciles selected authentication gaps. It made no runtime change and did not trigger another deployment.

## Registry and remaining gates

Registry 0.2.77: 101 tasks, 92 complete, 9 in progress, none not started. `PRIV-005` is complete for the integrated synthetic engineering scope; production retention activation and real-data disposition remain owner/legal gates. The 251-entry, 17-category gap register is still being reconciled row by row; aggregate CI does not close it.

Actual business and employee data, bank/tax settings, approved public content, protected owner activation, physical iPad/printer acceptance, live Resend/LINE tests, privacy/legal activation, independent security review, provider-native recovery, CLOUD-001 publisher confirmation and exact production approval remain open. Authenticator-app MFA is owner-deferred; email verification is not MFA. The application is unreleased, v0.19.0 is not qualified, and production deployment remains prohibited.

**Next task:** implement the first protected non-local owner/manager session-resolution slice for AUTH-G-01. Preserve local-only synthetic endpoints, avoid public owner enrollment or bootstrap credentials, add focused environment/isolation tests, and keep staging health-only until security and owner activation gates pass.
