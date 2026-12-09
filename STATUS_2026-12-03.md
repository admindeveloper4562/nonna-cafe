# Project status

Document version: 0.2.84 candidate
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (unchanged)
Engineering milestone 0.19.0: **not qualified**; protected remote administration continues under v0.22.0.

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf`; tree `ead84f433e08112ff9d00906dc8d40e1111a2fa0`.
- PR #56 is merged. Its exact qualified head is `0712cfdba3c8472e8be90a34b617dbca429e8db1`, with the same tree as the develop merge. Engineering run `47015021157` and frozen-spec run `47015021148` passed.
- PRs #46–#48 are closed/merged in GitHub because their source commits are in PR #49’s integrated history; PR #49 remains their single qualification/integration boundary. PR #50 fixed service-day test synchronization. PRs #53–#56 integrate later qualified application and authentication work.
- Open draft PR #57 tracks `feature/v022-protected-employee-roster`; the exact recorded head `61a142a7104af40d1e086d0abd7108567f59e6e7` was draft-guarded (engineering run `47020751547`; application jobs skipped) while frozen-spec run `47020751571` passed. Registry synchronization is now being committed; re-fetch the exact head before marking ready. Source implementation commit is `0fe4e94688054fb326bf58ee50a54f67c00451a2`. Migration 0082 is candidate-only.

## Verification and staging

- PR #56 qualification: 244 unit tests and 88 browser tests (54 core, 7 privacy/settings, 27 restaurant-day/website), 332 total passing. Recovery restored 81 migrations, 8 R2 objects and 13 hashed files in 29.724 seconds. Production RPO/RTO remain unmeasured.
- Guarded staging workflow `47016365454` succeeded on integrated SHA `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf`. It applied migrations 0079–0081 and smoke-tested the named health-only Preview. `/healthz` returned 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- Local roster checks: 6/6 focused API unit tests; 1/1 focused Playwright UI test; targeted ESLint, TypeScript, build and fresh SQLite replay of migrations 0001–0082 passed. The first UI-test attempt lacked the suite’s tablet viewport and timed out at navigation; the corrected test explicitly sets 820×1180 and passed. These checks do not replace exact remote PR qualification.
- Staging and production feature flags remain false. The full application remains unavailable through the Preview.

## Remaining work and gates

Registry 0.2.84 tracks 101 tasks: 92 complete and 9 in progress. The 251-entry, 17-category NONNA-DELTA-001 gap register is being reconciled row by row; aggregate test results do not close its entries. Integrated and staging migration inventory is 0001–0081; 0082 is unqualified and not staged.

Actual restaurant, employee, bank and tax values remain unset. Physical iPad/printer/QR acceptance, live Resend/LINE delivery, legal/privacy activation, independent security review, provider-native recovery, publisher-only CLOUD-001 confirmation and exact production approval remain pending. Email verification is not MFA; authenticator-app MFA is owner-deferred. THB 0 additional expenditure and no production deployment remain in force.

See [CURRENT_CHECKPOINT.md](docs/handover/CURRENT_CHECKPOINT.md), [FINAL_ENGINEERING_STATUS.md](docs/handover/FINAL_ENGINEERING_STATUS.md), and [RELEASE_QUALIFICATION.md](docs/handover/RELEASE_QUALIFICATION.md) for the current evidence and exact next task.
