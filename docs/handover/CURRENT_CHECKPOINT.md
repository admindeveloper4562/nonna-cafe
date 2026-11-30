# Current project checkpoint

Document version: 0.2.41
Updated: 2026-11-30

## Authority and repository

- Repository: admindeveloper4562/nonna-cafe.
- Local Codex is the active implementation authority. Codex Cloud is paused as a preserved standby; do not start new Cloud implementation.
- Latest integrated application-source develop: `30d6908feb50086825a56b167ca7db92132fbd0a`; PRs #1–#12 are merged. PR #12 final head `5fe32a8e61f16c658962477413c818044e66a2a6` passed exact-head checks; post-merge engineering/recovery and the existing health-only staging smoke passed in run `46350890996`, and frozen-spec verification passed in `46350891008`.
- Active local branch: `feature/CFG-001-employee-permissions-readiness`, based on that develop checkpoint. Code commits `c329e530fde8ff45806137b068b6a21434f0edce` and `3790fb6928ec7bfc54dd520b4fd979be75ca1192` expose employee-permissions readiness from active roster and persisted role-permission records without returning personal fields, and update the admin explanation of data-backed statuses. Settings E2E (2 tests), targeted ESLint and TypeScript passed locally; hosted checks for this new slice are pending.
- Registry version 0.2.41. Counts remain 97 unique tasks, 71 complete, 14 in progress and 12 not started. Application 0.1.0 remains unreleased; effective specification 0.2.0; target milestone 0.10.0 is not qualified.

## Current implementation

- PR #10 adds opening-hours completeness to profile readiness and owner-only revision-scoped verification. Unknown weekdays remain unknown. Verification uses existing settings/audit storage. No migration or actual business fact was added.
- EMP-002 is complete. RMS-01 remains partial/in progress; broader milestone acceptance and separate production security/MFA gates remain.
- RMS-02 remains partial/in progress. The 15-category iPad settings/readiness foundation and profile, station, reservation-policy, zone/table and employee-permissions sources exist; remaining categories and full iPad acceptance remain.
- CFG-001/CFG-002 remain partial/in progress.

## Verification and Cloudflare staging

- PR #10 exact-head engineering run 46341290727 and frozen-spec run 46341290775 passed. Post-merge engineering run 46341851030 and frozen-spec run 46341850938 passed.
- Post-merge staging used the existing Worker nonna and health-only Preview staging. URL: https://staging-nonna.admin-developer4562.workers.dev. GET /healthz returned 200; application routes returned 404. Migrations 0001–0035 remain applied; PR #10 added none. Production is untouched.
- Focused source checks passed: typecheck, targeted ESLint, one readiness unit test, one Chromium settings E2E, specification verification and build. The full historical suite was not repeated.
- Historical evidence remains 56 unit and 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte R2 restores, lint, TypeScript and build. PR #9 hosted qualification passed 65 unit and 46 Playwright tests plus 35-migration recovery, eight hashed backups and four R2 restores.
- CLOUD-001 fresh checks passed: allowed registry.npmjs.org HTTP 200; unlisted example.org denied proxy CONNECT HTTP 403; GitHub and Cloudflare authentication passed without printing credential values. Owner-private visibility is owner-reported. Exact published setup/start editor values remain open.

## Blockers and local continuation

- Keep production untouched and the health-only Preview isolated.
- CLOUD-001 setup/start publisher confirmation does not block local work.
- Owner/legal privacy approval, independent staging security, production MFA, provider recovery and physical iPad acceptance remain gates.
- Next local task: continue CFG-001/CFG-002 with the next persisted operational source and its missing iPad configuration workflow. The zone/table and employee-permissions readiness sources now exist without new migrations; other categories, provider states and full iPad acceptance remain incomplete. See docs/handover/CLOUD_TO_LOCAL.md for dependencies and environment commands.
