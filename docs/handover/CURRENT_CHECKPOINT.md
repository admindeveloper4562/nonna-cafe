# Current project checkpoint

Document version: 0.2.48
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `d77a4910775a8e101cac3ff24d711f985d7b7d98`; PRs #1–#18 are integrated. Application version 0.1.0 remains unreleased; effective specification 0.2.0 is immutable.
- PR #18 head `d53adae79d26b3c52401208a53c92f921c331d8d` passed engineering `46652554176` and frozen-spec `46652553809`; merge `d77a491…` passed health-only staging workflow `46653897146`. The merge tree equals the qualified candidate tree. Staging migrations are 0001–0058; production is untouched.
- PR #19 is a draft from `feature/RMS-employee-lifecycle`, currently at code commit `f751c296a4f36ab0d3d542be6b4c5ef0c719e0a0`, based on develop `d77a491…`. It includes employee lifecycle/revocation, iPad landscape settings, payment-reference matching, atomic stale-bill guards and persisted deposit-policy display. No migration is added; exact remote qualification is pending.

## Evidence and boundaries

- PR #18 exact engineering wall time was 6m46s, with approximate runner use of 14.4 minutes; job logs/counts were not available through the read-only connector. The previous full workflow was 10m55s. Preserved clean-checkout evidence remains 56 unit tests, 35 cross-browser tests, 23 migrations, four byte-identical restored R2 objects, lint, TypeScript and build.
- PR #19 focused local evidence: employee lifecycle 4 Chromium tests; settings readiness 1 Chromium test across portrait and landscape; paper-payment/private-event unit files 8 tests; owner deposit-policy reload 1 Chromium test; targeted ESLint, TypeScript and diff checks passed. Full remote qualification remains pending.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev. It remains health-only; run `46653897146` applied the integrated migration set through 0058, returned health 200 and application-route 404. The run-specific immutable URL was unavailable from the read-only job-log result.
- This task verified restricted egress (allowlisted npm 200, unlisted `example.org` denied 403) and GitHub/Cloudflare authentication without credential output. Owner-private publisher settings remain unobservable and are the only CLOUD-001 acceptance gap.

## Status and next task

Registry 0.2.50: 98 tasks, 72 complete, 25 in progress, 1 not started. AI-001 is complete. RMS milestones 0.10.0–0.18.0 remain unqualified; production remains prohibited.

Exact next development task: continue `CFG-001`/`CFG-002` central iPad CMS source-backed readiness, reusing the revisioned settings model and leaving unknown facts unset. First mark PR #19 ready and qualify its exact head; continue independent CMS work on a separate branch while checks run.
