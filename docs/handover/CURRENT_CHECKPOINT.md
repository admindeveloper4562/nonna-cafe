# Current project checkpoint

Document version: 0.2.47
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `82823411a76715479585d046798c0939e078be8f`; PRs #1–#17 are integrated. Application version 0.1.0 remains unreleased; effective specification 0.2.0 is immutable.
- AI toolkit PR #17 exact head `8cc3a27ea2dc6c8937937f1dbd6fa2edcff8e981` passed engineering `46584254396` and frozen-spec `46584254378`; merge commit `82823411…` passed health-only staging workflow `46642355680`.
- Current RMS PR #18 is open and ready for review from `feature/RMS-acceptance-gap-batch`, based on latest `develop`. It preserves earlier branch commits and adds employee profile photos through migration 0058. Its first full qualification exposed order-dependent employee-ID assertions; local fix `c327ba2b6a459e266260fe5c2a4cd3b6e70bfd42` is ready for publication and exact-head requalification.

## Evidence and boundaries

- CI optimization: previous full workflow 10m55s; PR #17 exact engineering run 5m51s wall / 12.25 runner-minutes with a warm npm cache. It passed 116 unit tests, 67 cross-browser tests, lint, TypeScript, build, both frozen specs and synthetic 55-migration recovery (5 R2 objects, 10 backup files). No additional billing was activated.
- Previous PR #18 engineering run `46649437492` failed in `e2e-core` because `employees.spec.ts` expected fixed `R002` and `C002` values after the photo test allocated an employee first. Static/unit/build, privacy/settings, restaurant-day and frozen-spec run `46649437504` passed. The test now resolves the record by synthetic email and checks generated ID prefixes/history; focused Chromium E2E passed 1/1 with targeted ESLint and diff check. Corrected exact-head remote qualification remains pending. Photo retention deletion remains disabled pending owner/legal approval.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev. Immutable deployment: https://14fad9cb-nonna.admin-developer4562.workers.dev. It exposes `/healthz` only; latest run returned health 200 and app routes 404. `develop` migrations 0001–0055 are applied; branch migrations 0056–0058 are unintegrated and unapplied.
- This task verified restricted egress (allowlisted npm 200, unlisted `example.org` denied 403) and GitHub/Cloudflare authentication without credential output. Owner-private publisher settings remain unobservable and are the only CLOUD-001 acceptance gap.

## Status and next task

Registry 0.2.49: 98 tasks, 72 complete, 25 in progress, 1 not started. AI-001 is complete. RMS milestones 0.10.0–0.18.0 remain unqualified; production remains prohibited.

Exact next development task: publish the PR #18 ID-order fix and synchronized evidence, then verify exact-head remote checks. Continue RMS-01 owner-scoped capability, employment lifecycle and immediate revocation acceptance with synthetic tests; then complete central iPad CMS readiness.
