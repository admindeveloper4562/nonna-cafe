# Current project checkpoint

Document version: 0.2.60
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `63b13e5683f2b1801b3885f57d00e43ccffee005`; PRs #1–#27 are merged.
- PR #27 exact head `47267f450a9a19375bcea640fc8a3a887e1dd78d` passed engineering run `46723308501` and frozen-spec run `46723308471`. Merge base/head parents are recorded, and integrated tree `0c5a117dee9dd1a88b31bb90cfd4bfae7063ef2d` exactly matches the qualified tree.
- Post-merge staging run `46725335699` passed provenance and the health-only Preview smoke. Stable URL: https://staging-nonna.admin-developer4562.workers.dev. Staging D1 is through migration 0060; application routes remain 404; production was untouched.

## Active candidates

- PR #26: https://github.com/admindeveloper4562/nonna-cafe/pull/26, branch `feature/RMS-01-employment-revocation`, head `7c6eca81bf4402601a71b227a1d592dd500957f4`, based on current develop. Frozen-spec run `46725387360` passed; engineering run `46725387066` was in progress at the last check. It revokes employee sessions after role changes; no migration.
- `feature/QR-001-state-matrix` currently has focused QR forbidden-state and DINE session/order identity coverage; local Chromium E2Es and eight SQLite unit cases passed, plus targeted lint/typecheck. It must merge latest develop and pass exact-head hosted checks before integration.
- Registry 0.2.58 records 98 tasks: 73 complete, 24 in progress, 1 not started. ORDER-002 is complete after exact CI, tree-identified merge and staging smoke.

## Environment and gates

- Existing Worker `nonna`, staging D1/R2 and stable Preview are reused. Preview stays health-only. No new Cloudflare resources or charges; no production changes.
- CLOUD-001 remains open for publisher confirmation of owner-private visibility and exact published setup/start fields. Hosted context-mode/Serena tools and lifecycle-hook execution traces are unavailable; repository fallbacks are used.
- Owner/legal privacy approval, actual restaurant settings, physical iPad acceptance, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.
- Preserved historical clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build; no repeat was needed.

## Exact next task

Complete PR #26 exact engineering qualification and integration. Then merge current develop into the QR-001/DINE-001 branch and qualify its exact candidate. Continue the reserved-table and central iPad CMS acceptance gaps without inventing restaurant settings. Keep production deployment prohibited.
