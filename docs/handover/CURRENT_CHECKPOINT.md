# Current project checkpoint

Document version: 0.2.42
Updated: 2026-11-30

## Repository and authority

- Repository: `admindeveloper4562/nonna-cafe`; canonical integration branch: `develop`.
- Latest integrated `develop`: `6e809b6cefc87a686c6a82b3825355e425d37bd6`. PRs #1–#13 are merged; no production deployment occurred.
- Active local branch: `feature/CFG-001-operational-readiness-source`. Code source checkpoint: `e7e516b16d41baf1928540164377eaaa8cd9e205`. PR #14 targets `develop`; predecessor run `46356011604` found a homepage muted-text contrast edge, corrected in this source, and revised-head hosted checks are pending.
- Local Codex is the sole active implementation authority; Codex Cloud remains paused standby.

## Current slice

- QR/order readiness derives from published synthetic food and beverage menu entries with Thai/English item and category translations, plus an active synthetic table QR locator. The current published restaurant profile is also validated when present. The status reveals no menu, table, employee or provider data and does not imply full QR ordering or production approval.
- No migration was added. Repository migration inventory remains 0001–0035.
- CFG-001/CFG-002 remain in progress. Registry version 0.2.42 has 97 tasks: 71 complete, 14 in progress and 12 not started. EMP-002 is complete. Application version 0.1.0 remains unreleased; target milestone 0.10.0 is not qualified.

## Verification

- PR #13 head `b63aeca677304f1c50c607c0820158727e4ac234`: engineering runs `46353520697` and `46353558048`, frozen-spec runs `46353520710` and `46353558077` passed. Merge SHA `6e809b6cefc87a686c6a82b3825355e425d37bd6`; post-merge engineering/recovery/health-only Preview run `46354069746` and frozen-spec run `46354069635` passed.
- Local source checkpoint `e7e516b16d41baf1928540164377eaaa8cd9e205`: `npm run typecheck`, targeted ESLint, Chromium zones E2E (1 passed), frozen baseline (12 documents), diff check, and focused homepage axe check (1 passed after the contrast correction) passed. Revised-head PR #14 checks are pending. No full local check/build was run for this slice.
- The existing Preview remains health-only at https://staging-nonna.admin-developer4562.workers.dev. Full application staging, actual Codex Cloud acceptance, physical iPad, owner/legal policy and independent security acceptance remain separate gates.

## Next dependency-ready task

Continue CFG-001/CFG-002 with the next configuration source supported by existing persisted data and its iPad edit workflow. Keep unsupported/owner-supplied values unset. Continue only after PR #14 checks and integrate through the reviewed `develop` workflow.
