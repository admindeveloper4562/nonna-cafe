# Current project checkpoint

Updated: 2026-11-30

## Authority and repository

- Repository: admindeveloper4562/nonna-cafe.
- Local Codex is the active implementation authority. Codex Cloud is paused as a preserved standby; do not start new Cloud implementation.
- Latest integrated application-source develop: b73d00ec57f0a33c9c26968ea0fc15df4d765f89, merged PR #10. PRs #1–#10 are merged.
- PR #10 feature branch: feature/CFG-001-opening-hours-readiness. Final head: 625ceb19bc87d7194e3b4cc428cb7c38ea4a111d. Source commits: 02a12330b979f6f53469abed7ef8ba9bdb4282c2 and 45219835d19a4894460910ac16707d8f1d614641. Exact-head and post-merge engineering/frozen-spec runs passed.
- The current closeout is documentation-only and based on PR #10's source merge. Fetch origin/develop after its integration before beginning local implementation.
- Registry version 0.2.38. Counts: 97 unique tasks, 71 complete, 14 in progress, 12 not started. Application 0.1.0 remains unreleased; effective specification 0.2.0; target milestone 0.10.0 is not qualified.

## Current implementation

- PR #10 adds opening-hours completeness to profile readiness and owner-only revision-scoped verification. Unknown weekdays remain unknown. Verification uses existing settings/audit storage. No migration or actual business fact was added.
- EMP-002 is complete. RMS-01 remains partial/in progress; broader milestone acceptance and separate production security/MFA gates remain.
- RMS-02 remains partial/in progress. The 15-category iPad settings/readiness foundation and profile, station and reservation-policy sources exist; remaining categories and full iPad acceptance remain.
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
- Exact next local task, not started: CFG-001 with CFG-002 coverage — connect zones-tables-dining readiness to existing synthetic zone/table sources. See docs/handover/CLOUD_TO_LOCAL.md for dependencies, affected files and commands.
