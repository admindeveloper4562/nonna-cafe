# Current project checkpoint

Document version: 0.2.40
Updated: 2026-11-30

## Authority and repository

- Repository: admindeveloper4562/nonna-cafe.
- Local Codex is the active implementation authority. Codex Cloud is paused as a preserved standby; do not start new Cloud implementation.
- Latest integrated application-source develop: `8c13ec7bcf463a382a800965da4e02e9ca4599cc`; PRs #1–#11 are merged.
- Active local branch: `feature/CFG-001-zones-tables-dining-readiness`, based on that develop checkpoint. PR #12 is open. Code commit `4a9388b18fffdb3312fe642227f9b5034c8faeb6` connects zone/table records to readiness; test-fixture correction is `b72786f5cc5ac8813ac71af64a88afee69059e0e`. The initial hosted run found an order-dependent test expectation; the correction passes locally and hosted rerun is pending.
- Registry version 0.2.40. Counts remain 97 unique tasks, 71 complete, 14 in progress and 12 not started. Application 0.1.0 remains unreleased; effective specification 0.2.0; target milestone 0.10.0 is not qualified.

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
- Next local task: continue CFG-001/CFG-002 with the next missing operational readiness source and editor workflow. The zone/table source slice is implemented locally with no migration; the broader category set and iPad acceptance remain incomplete. See docs/handover/CLOUD_TO_LOCAL.md for dependencies and environment commands.
