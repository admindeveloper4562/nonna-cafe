# Project status

Document version: 0.2.55
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). Canonical `develop` is `fd50fd3c7f5a7f3bcf171941cf827d87203131c8`; PRs #1–#19 are integrated. PR #20 is ready for review from `feature/CFG-001-billing-readiness`, based on current develop. Its initial exact engineering run failed on one order-dependent settings assertion and two browser setup timeouts; static/unit and frozen-spec checks passed. The assertion now reflects persisted settings, and the whole local settings group passed (4/4); corrected remote checks are pending.
- PR #19 head `ab35563eebaa5e3eceeb43c6ab9b071d396df8ab` passed frozen-spec run `46661005284` and engineering run `46661005778` (attempt 2); the merge tree at `fd50fd3…` exactly matches the qualified head tree. Post-merge staging run `46663611901` passed exact provenance and health-only Preview smoke.
- Registry 0.2.52 contains 98 tasks: 72 complete, 25 in progress, 1 not started (73.5% complete). AI-001 is complete; RMS-01 and the operational modules remain partial. Milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Qualification and CI performance

- PR #19's ready-head frozen-spec and all required engineering groups passed. The first operations attempt failed before tests started because Playwright's Ubuntu dependency install timed out fetching two fonts; only failed jobs were rerun. Total workflow elapsed time was 12m46s including that retry; approximate runner use was 18.16 minutes. Quota accounting remains unavailable. See `docs/implementation/EVIDENCE.md`.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and build. This suite was not repeated. PR #19 focused local verification: 8 unit tests, employee-auth Chromium E2E 4/4, settings readiness 1/1, private-event policy 1/1, targeted lint/typecheck. PR #20 payment-readiness slice: isolated settings group 4/4 Chromium tests, full typecheck, targeted ESLint and diff check passed; corrected exact remote qualification is pending.

## Cloud and staging

- In this newly launched task, the managed environment reported restricted/enforced egress. Credential-free `registry.npmjs.org` returned HTTP 200; unlisted `example.org` CONNECT was denied with HTTP 403. GitHub identity and Cloudflare authentication were verified without printing credential values. Hosted context-mode/Serena tools and lifecycle-hook traces are unavailable; repository fallbacks remain documented.
- Existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. Staging run `46663611901` passed exact candidate provenance, deployment and smoke; `/healthz` returned 200 and application routes returned 404. Staging D1 is current through migration 0058. Production was untouched.
- `develop` and staging contain migrations 0001–0058. PR #19 and the PR #20 candidate add no migration. No application routes were exposed and no production resource changed.
- CLOUD-001 remains open only for publisher confirmation of private-sharing and exact published setup/start values. That external check does not block synthetic development.

## Current RMS slice

- PR #18 integrated the RMS acceptance batch, migrations 0056–0058 and private employee photo slice after exact candidate qualification. Its corrected test locates employees by synthetic identity rather than generated sequence values. Staging has applied the migrations while retaining the health-only boundary.
- PR #19 integrated the owner-scoped employment lifecycle/revocation changes, iPad landscape settings coverage, exact transfer-reference validation, atomic existing-bill guards and persisted deposit-policy display. Exact engineering/frozen checks and post-merge health-only staging passed. Photo retention/deletion remains gated on owner/legal policy approval.
- PR #20 code commit `db6abb7…` derives the billing readiness state from the existing revisioned payment-method settings and owner verification/publication. It adds no schema or migration and explicitly does not claim that payments, tax, settlement, or evidence retention are qualified.

## Exact next development task

Qualify and integrate the exact PR #20 candidate, then continue source-backed `CFG-001`/`CFG-002` readiness for the remaining CMS categories. Reuse the revisioned settings workflow, keep unknown business values unset, and preserve the health-only Preview.
