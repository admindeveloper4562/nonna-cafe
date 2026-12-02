# Project status

Document version: 0.2.76
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (unchanged)
Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; not qualified

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Branch: develop; SHA bed393b3346aa5afa9226fd3c206c725457c4eaf; tree 72b7c6e6972d9db6418e85008f4d4b95cc06be0b.
- PR #53 exact head 95c57250d924ce661e0e2dcc47ddaf472a9d57e9 has the same tree as develop. Engineering run 46971570966 and frozen-spec run 46971570959 passed. PR #53 merged at bed393b3346aa5afa9226fd3c206c725457c4eaf.
- PR #50's service-day synchronization correction is integrated in the ancestry. PR #51's local-only authentication regression is also reported merged at b4fe666009b5d981ef2c6571f25f80849945a428. PR #52 was closed unmerged after confirming its intended changes were preserved. PRs #46–#48 were consolidated through #49 and are not individually described as merged.
- No open pull requests were returned by gh pr list at this checkpoint.

## Qualification evidence

- Run 46971570966: static/unit passed (227 tests across 59 files); browser groups passed 88 scenarios: core 54, privacy/settings 7, restaurant-day/website 27. One core test had a transient socket hang-up and passed on retry; no final failed test. Total: 315 passing checks including that retry.
- Run 46971570959: frozen-spec checks passed for the same PR #53 tree. The aggregate exact-candidate quality check passed.
- Staging run 46973219445: exact provenance passed; integrated requalification was skipped because the integrated tree matched the qualified candidate; named health-only Preview deployment and smoke passed. Staging reported no migrations pending after migration 0078 had been applied in run 46957003852.
- Staging smoke verified /healthz status ok and HTTP 404 for /, /admin/, /staff/, /api/v1/auth, and /api/v1/admin. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- Synthetic recovery in exact run 46971570966: 78 migrations, 8 R2 objects, 13 hashed files, 35.733 seconds. Production RPO/RTO remain unmeasured.

## Service-day diagnosis

Run 46929285113 failed 1 of 311 checks at the Bangkok-midnight service-day scenario. The logged failure was a missing เปิดให้บริการ heading; the referenced trace/error-context were not uploaded, so the original API response is unknown. The old test's hidden-loading assertion could pass before the service-day component began its asynchronous load. The correction waits for GET /api/v1/staff/service-days/current, asserts HTTP 200 and the seeded open-day ID/date/status, then checks the loaded card and retains the heading and UTC-attribution assertions. The corrected scenario passed in exact remote runs; no application runtime or financial behavior changed.

## Registry and release state

Canonical registry 0.2.76: 101 tasks, 91 complete, 10 in progress, 0 not started. The 251-entry, 17-category gap register is only partly reconciled; no closure count is inferred from aggregate CI. The task list and exact evidence are in TASKS.md, EVIDENCE.md, and FULL_GAP_AUDIT.md.

Actual restaurant, employee, bank and tax values; approved public content; protected owner activation; physical iPad/printer acceptance; live Resend/LINE delivery; privacy/legal activation; independent security review; provider-native recovery; publisher confirmation for CLOUD-001; and exact production approval remain open. Authenticator-app MFA is owner-deferred; email verification is not MFA. v0.19.0 is not qualified, the application is unreleased, and production deployment remains prohibited.

**Next task:** implement protected non-local owner/manager access behind an explicit disabled-by-default activation path, with strict environment/data isolation and existing local synthetic authentication unchanged. Keep the health-only staging boundary until that path passes the applicable security review.
