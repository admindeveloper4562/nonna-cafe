# Current project checkpoint

Document version: 0.2.51
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `8e7d602fea6e82c74a6929f827a23bf6653d2560`; PRs #1–#20 are integrated. Application version 0.1.0 remains unreleased; effective specification 0.2.0 is immutable.
- PR #20 head `7ef6dc0ab70b766eb1833ee77f5d8a3f1d01bb78` passed exact engineering run `46670933969` and frozen-spec run `46670934426`; merge `8e7d602…` has the same tree as the qualified head. Staging run `46672678425` passed exact provenance, reused existing resources, found no migrations to apply and passed health-only smoke through migration 0058.
- PR #21 draft is based on `8e7d602…`. Employee PIN capability mapping and interface changes have focused local evidence; its draft candidate gate correctly rejected it as unqualified and skipped full checks. Exact ready-head qualification remains pending.

## Evidence and boundaries

- PR #18 exact engineering wall time was 6m46s, with approximate runner use of 14.4 minutes; job logs/counts were not available through the read-only connector. The previous full workflow was 10m55s. Preserved clean-checkout evidence remains 56 unit tests, 35 cross-browser tests, 23 migrations, four byte-identical restored R2 objects, lint, TypeScript and build.
- PR #19 focused local evidence: 8 unit tests, employee lifecycle 4 Chromium tests, settings readiness 1 test, owner deposit-policy reload 1 test, targeted ESLint and TypeScript. Its remote engineering and frozen-spec checks passed. The first operations job attempt failed during apt font installation before tests; only the failed jobs were rerun, and the required aggregator passed.
- PR #20 evidence: 126 unit tests/45 files, 71 Playwright tests across Chromium/Firefox/WebKit, lint, typecheck, build and synthetic recovery across 58 migrations passed. The 7m56s workflow used about 15.9 runner-minutes with a warm npm cache.
- PR #21 local evidence: one focused Chromium employee capability E2E passed, including R/S cleaning access and C denial; typecheck, targeted ESLint and diff check passed. No migration was added.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev. Staging run `46672678425` reused Worker `nonna` and existing bindings, applied no migrations and passed `/healthz` 200/application-route 404 smoke. Staging is current through migration 0058; no production resource changed.
- This task verified restricted egress (allowlisted npm 200, unlisted `example.org` denied 403) and GitHub/Cloudflare authentication without credential output. Owner-private publisher settings remain unobservable and are the only CLOUD-001 acceptance gap.

## Status and next task

Registry 0.2.53: 98 tasks, 72 complete, 25 in progress, 1 not started. AI-001 is complete. RMS milestones 0.10.0–0.18.0 remain unqualified; production remains prohibited.

Exact next development task: complete PR #21's checkpoint, mark its updated develop-based head ready, qualify and integrate it if checks pass; then continue source-backed readiness for remaining iPad CMS categories. Reuse revisioned settings, leave unknown restaurant facts unset, and keep Preview health-only.
