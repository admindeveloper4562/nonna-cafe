# Project status

Document version: 0.2.51
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). Canonical `develop` is `82823411a76715479585d046798c0939e078be8f`; PRs #1–#17 are integrated. PR #18 is open from `feature/RMS-acceptance-gap-batch`; it is based on the latest `develop` and contains migrations 0056–0058.
- PR #17 integrated the AI toolkit and optimized CI. Exact head `8cc3a27ea2dc6c8937937f1dbd6fa2edcff8e981` passed engineering run `46584254396` and frozen-spec run `46584254378`; merge `82823411…` has a successful staging workflow `46642355680`.
- Registry 0.2.49 contains 98 tasks: 72 complete, 25 in progress, 1 not started (73.5% complete). AI-001 is complete; EMP-003 and RMS-01 remain partial. Milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Qualification and CI performance

- Exact PR #17 checks passed 116 unit tests, 67 Playwright tests across Chromium/Firefox/WebKit, lint, TypeScript, build, both frozen specs and synthetic recovery of 55 migrations, 5 R2 objects and 10 backup files. The optimized run took 5m51s wall time / 12.25 runner-minutes with an npm cache hit; the measured previous full workflow took 10m55s. Per-group timings and quota accounting are recorded in `docs/implementation/EVIDENCE.md`; no additional billing was activated.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and build. The current RMS branch has only focused local verification; full exact-head PR checks have not run yet.

## Cloud and staging

- In this newly launched task, the managed environment reported restricted/enforced egress. Credential-free `registry.npmjs.org` returned HTTP 200; unlisted `example.org` CONNECT was denied with HTTP 403. GitHub identity and Cloudflare authentication were verified without printing credential values. Hosted context-mode/Serena tools and lifecycle-hook traces are unavailable; repository fallbacks remain documented.
- Existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. Successful deployment run `46642355680` used immutable Preview `https://14fad9cb-nonna.admin-developer4562.workers.dev`, returned health 200, required application routes to return 404, and found no migrations to apply. No production resource changed.
- `develop` contains migrations 0001–0055. Candidate migrations 0056–0058 have passed local synthetic recovery only; no remote database migration or application deployment from PR #18 has occurred.
- CLOUD-001 remains open only for publisher confirmation of private-sharing and exact published setup/start values. That external check does not block synthetic development.

## Current RMS slice

- PR #18 draft implementation commit is `be353d19a2dcb811cbf32521a918c6dc5ddc306c`, based on `develop` `82823411a76715479585d046798c0939e078be8f`. Migration 0058 adds private employee photo metadata, audited consent attestation, scope-limited reads/replacement, and history. Focused Chromium E2E passed 1/1; request-body unit tests passed 2/2; targeted ESLint, TypeScript and `git diff --check` passed. The exact full candidate checks are pending; the PR is not yet qualified.
- Photo retention/deletion remains disabled until owner/legal policy approval. No production deployment or production resource action is authorized.

## Exact next development task

Continue RMS-01: finish owner-scoped role-capability changes, employment lifecycle transitions and immediate revocation acceptance with synthetic tests. Then continue central iPad CMS readiness. Synchronize the draft PR checkpoint and run full remote qualification only when the candidate is ready for review; keep the Preview health-only.
