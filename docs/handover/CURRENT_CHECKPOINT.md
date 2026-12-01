# Current project checkpoint

Document version: 0.2.50
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `fd50fd3c7f5a7f3bcf171941cf827d87203131c8`; PRs #1–#19 are integrated. Application version 0.1.0 remains unreleased; effective specification 0.2.0 is immutable.
- PR #19 head `ab35563eebaa5e3eceeb43c6ab9b071d396df8ab` passed engineering run `46661005778` (attempt 2) and frozen-spec run `46661005284`. Merge `fd50fd3…` has the exact same tree as the qualified head. Staging run `46663611901` passed provenance, deployment and smoke; Preview remains health-only through migrations 0001–0058.
- PR #20 is ready for review from `feature/CFG-001-billing-readiness`, based on develop `fd50fd3…`. It adds payment-method readiness without a migration. First exact engineering run `46666300697` failed: the settings E2E assumed no earlier published payment policy, and two browser jobs timed out fetching Ubuntu fonts before tests. Static/unit and frozen-spec checks passed. The test now derives expected UI status from the persisted revision; the full isolated settings group passed locally (4/4), and corrected exact remote qualification is pending.

## Evidence and boundaries

- PR #18 exact engineering wall time was 6m46s, with approximate runner use of 14.4 minutes; job logs/counts were not available through the read-only connector. The previous full workflow was 10m55s. Preserved clean-checkout evidence remains 56 unit tests, 35 cross-browser tests, 23 migrations, four byte-identical restored R2 objects, lint, TypeScript and build.
- PR #19 focused local evidence: 8 unit tests, employee lifecycle 4 Chromium tests, settings readiness 1 test, owner deposit-policy reload 1 test, targeted ESLint and TypeScript. Its remote engineering and frozen-spec checks passed. The first operations job attempt failed during apt font installation before tests; only the failed jobs were rerun, and the required aggregator passed.
- PR #20 local evidence: full isolated `settings` Playwright group passed (4/4 Chromium tests), `npm run typecheck`, targeted ESLint and diff check passed. Corrected exact remote qualification remains pending.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev. Staging run `46663611901` reused Worker `nonna` and existing bindings; `/healthz` returned 200 and application routes returned 404. Staging is current through migration 0058; no production resource changed.
- This task verified restricted egress (allowlisted npm 200, unlisted `example.org` denied 403) and GitHub/Cloudflare authentication without credential output. Owner-private publisher settings remain unobservable and are the only CLOUD-001 acceptance gap.

## Status and next task

Registry 0.2.52: 98 tasks, 72 complete, 25 in progress, 1 not started. AI-001 is complete. RMS milestones 0.10.0–0.18.0 remain unqualified; production remains prohibited.

Exact next development task: publish the PR #20 test-isolation correction, qualify and integrate the exact candidate, then continue source-backed readiness for remaining central iPad CMS categories. Reuse revisioned settings, leave unknown restaurant facts unset, and keep Preview health-only.
