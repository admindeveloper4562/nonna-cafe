# Project status

Document version: 0.2.56
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). Canonical `develop` is `8e7d602fea6e82c74a6929f827a23bf6653d2560`; PRs #1–#20 are integrated. PR #20 head `7ef6dc0ab70b766eb1833ee77f5d8a3f1d01bb78` passed engineering run `46670933969` and frozen-spec run `46670934426`; merge-tree identity was verified. PR #21 is a draft from `feature/EMP-identity-authorization-develop`, based on `8e7d602…`, adding classification-scoped employee permissions.
- PR #19 head `ab35563eebaa5e3eceeb43c6ab9b071d396df8ab` passed frozen-spec run `46661005284` and engineering run `46661005778` (attempt 2); the merge tree at `fd50fd3…` exactly matches the qualified head tree. Post-merge staging run `46663611901` passed exact provenance and health-only Preview smoke.
- Registry 0.2.53 contains 98 tasks: 72 complete, 25 in progress, 1 not started (73.5% complete). AI-001 is complete; RMS-01 and the operational modules remain partial. Milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Qualification and CI performance

- PR #19's ready-head frozen-spec and all required engineering groups passed. The first operations attempt failed before tests started because Playwright's Ubuntu dependency install timed out fetching two fonts; only failed jobs were rerun. Total workflow elapsed time was 12m46s including that retry; approximate runner use was 18.16 minutes. Quota accounting remains unavailable. See `docs/implementation/EVIDENCE.md`.
- PR #20 exact qualification passed: 126 unit tests in 45 files, 71 browser tests across Chromium/Firefox/WebKit, lint, typecheck, build, synthetic recovery over 58 migrations, and the required `quality` aggregator. Engineering wall time was 7m56s with about 15.9 runner-minutes and a warm npm cache. Frozen-spec verification passed. PR #21 local evidence: focused Chromium employee-capability E2E 1/1, typecheck, targeted ESLint and diff check passed; its initial draft run was rejected as unqualified and skipped all full-qualification jobs.

## Cloud and staging

- In this newly launched task, the managed environment reported restricted/enforced egress. Credential-free `registry.npmjs.org` returned HTTP 200; unlisted `example.org` CONNECT was denied with HTTP 403. GitHub identity and Cloudflare authentication were verified without printing credential values. Hosted context-mode/Serena tools and lifecycle-hook traces are unavailable; repository fallbacks remain documented.
- Existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. Staging run `46672678425` passed exact PR qualification provenance, binding validation, deployment and smoke; it reported no pending migrations, `/healthz` returned 200 and application routes returned 404. Staging D1 remains through migration 0058. Production was untouched.
- `develop` and staging contain migrations 0001–0058. PR #20 and PR #21 add no migration. No application routes were exposed and no production resource changed.
- CLOUD-001 remains open only for publisher confirmation of private-sharing and exact published setup/start values. That external check does not block synthetic development.

## Current RMS slice

- PR #18 integrated the RMS acceptance batch, migrations 0056–0058 and private employee photo slice after exact candidate qualification. Its corrected test locates employees by synthetic identity rather than generated sequence values. Staging has applied the migrations while retaining the health-only boundary.
- PR #19 integrated the owner-scoped employment lifecycle/revocation changes, iPad landscape settings coverage, exact transfer-reference validation, atomic existing-bill guards and persisted deposit-policy display. Exact engineering/frozen checks and post-merge health-only staging passed. Photo retention/deletion remains gated on owner/legal policy approval.
- PR #20 integrates source-backed payment-method readiness using revisioned settings and owner review/publication. It adds no migration and does not claim that payments, tax, settlement or evidence retention are qualified.
- PR #21 code commits `db8fe647…` and `5cd5c23…` remove generic staff-right unions from employee PIN sessions while preserving the accepted R receptionist cleaning actions; C cook and S carrier receive their own operational capabilities. The API negative matrix and default workspace behavior have focused local evidence. Full remote qualification has not run on a ready candidate.

## Exact next development task

Mark PR #21 ready after its checkpoint is published, qualify and integrate the exact head, then continue source-backed `CFG-001`/`CFG-002` readiness. Reuse the revisioned settings workflow, keep unknown business values unset, and preserve the health-only Preview.
