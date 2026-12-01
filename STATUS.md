# Project status

Document version: 0.2.53
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). Canonical `develop` is `d77a4910775a8e101cac3ff24d711f985d7b7d98`; PRs #1–#18 are integrated. PR #19 is a draft from `feature/RMS-employee-lifecycle`, based on this develop commit; its current code commit is `f751c296a4f36ab0d3d542be6b4c5ef0c719e0a0`.
- PR #18 head `d53adae79d26b3c52401208a53c92f921c331d8d` passed exact engineering run `46652554176` and frozen-spec run `46652553809`; merge `d77a491…` passed staging run `46653897146`. The integrated tree matches the qualified candidate tree.
- Registry 0.2.50 contains 98 tasks: 72 complete, 25 in progress, 1 not started (73.5% complete). AI-001 is complete; RMS-01 and the operational modules remain partial. Milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Qualification and CI performance

- PR #18's exact engineering, frozen-spec and required job groups passed. The workflow completed in 6m46s wall time; job logs/counts were unavailable from the read-only GitHub connector, so no PR #18 test count is claimed. Approximate runner use was 14.4 minutes; quota accounting remains unavailable. The measured previous full workflow was 10m55s. See `docs/implementation/EVIDENCE.md`.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and build. This suite was not repeated. PR #19 focused verification: 8 unit tests; owner private-event policy Chromium E2E 1/1; employee lifecycle Chromium E2E 4/4; settings readiness Chromium E2E 1/1 including portrait and landscape; targeted ESLint, TypeScript and diff checks passed. Full remote qualification is pending.

## Cloud and staging

- In this newly launched task, the managed environment reported restricted/enforced egress. Credential-free `registry.npmjs.org` returned HTTP 200; unlisted `example.org` CONNECT was denied with HTTP 403. GitHub identity and Cloudflare authentication were verified without printing credential values. Hosted context-mode/Serena tools and lifecycle-hook traces are unavailable; repository fallbacks remain documented.
- Existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. Staging run `46653897146` passed deployment and smoke; `/healthz` returned 200, application routes returned 404, and a read-only migration listing confirmed no pending migrations through 0058. The run-specific immutable URL is not recorded in this checkout. Production was untouched.
- `develop` and staging contain migrations 0001–0058. PR #19 adds no migration. No production resource or application deployment changed.
- CLOUD-001 remains open only for publisher confirmation of private-sharing and exact published setup/start values. That external check does not block synthetic development.

## Current RMS slice

- PR #18 integrated the RMS acceptance batch, migrations 0056–0058 and private employee photo slice after exact candidate qualification. Its corrected test locates employees by synthetic identity rather than generated sequence values. Staging has applied the migrations while retaining the health-only boundary.
- PR #19 contains owner-scoped employment lifecycle/revocation acceptance, iPad landscape settings coverage, an exact bank-transfer reference check and atomic existing-bill revision/tip guards, plus restored display of persisted private-event deposit terms. Local focused checks pass; the draft candidate is not remotely qualified or integrated yet. Photo retention/deletion remains gated on owner/legal policy approval.

## Exact next development task

Continue `CFG-001`/`CFG-002`: inspect the remaining central iPad CMS categories and readiness sources, reuse the revisioned settings workflow, and leave unknown business values unset. First qualify and integrate PR #19 at its exact head; keep the Preview health-only.
