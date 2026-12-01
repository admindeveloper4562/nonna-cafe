# Current project checkpoint

Document version: 0.2.44
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`; PRs #1–#16 are merged.
- Toolkit branch: `chore/ai-development-toolkit` at remote `c216c8a4a765259bb22077682d9e5eba1bad7ed8`; it has no PR yet. This task is adding the CI optimization and reconciled current records before publishing the PR.
- RMS acceptance branch: `feature/RMS-acceptance-gap-batch` at `d0410ef4e0c5b31f7e147b614fc54f21bab6660d`; push engineering and frozen-spec runs passed. No PR exists; migrations 0056–0057 remain unintegrated and undeployed.
- At the last live GitHub check, there were no open PRs. Do not rely on this after publication; inspect GitHub again before each merge.

## Current work and evidence

- The toolkit branch contains the reviewed Ponytail snapshot, pinned context-mode/Serena tools, repository fallback skills, secret-stripping wrappers, owner-approved context-mode hooks and reusable Cloud setup. Local toolkit verification and the earlier app check passed; hosted MCP tools are unavailable in this agent, and hosted hook event execution is not observable.
- The CI edit in progress removes ordinary feature-push full runs, runs one full candidate qualification for a ready PR, partitions E2E into three independent hosted jobs, keeps the `quality` aggregation and `verify-baseline` PR check, and requires exact merge ancestry/check provenance or a full integrated fallback before staging. It is not remotely qualified yet.
- The measured previous engineering run took 10m58s; per-group old E2E timings and cold/warm setup comparisons are unavailable. Do not claim the 8–15 minute goal until new Action timing evidence exists.
- Latest integrated PR #16 check evidence: exact head `e11f6bfb10f9b41c5574e14e475eaabc25f9f185`, quality `46455657196`, frozen spec `46455657214`; merge `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`, post-merge quality/staging `46459222114`, frozen spec `46459220295`.
- Preserved prior clean-checkout result: 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and build. Earlier toolkit check: 116 unit tests and 67 browser tests across three engines. This task has not repeated the full application suite.

## Cloud and infrastructure

- The current Cloud environment reported restricted/enforced egress. Credential-free allowlisted npm returned 200; harmless unlisted `example.org` was denied by the proxy with 403. GitHub and Wrangler authentication checks passed without printing credential values.
- Existing `nonna` Worker Preview remains health-only at https://staging-nonna.admin-developer4562.workers.dev. Develop contains migrations 0001–0055; migrations 0056–0057 are branch-only. No staging or production resource change was made in this task.
- CLOUD-001 remains open only for publisher confirmation of private sharing and exact published setup/start editor values. The runtime cannot inspect those settings; this does not block synthetic development.
- `VERSION` remains 0.1.0, unreleased. Registry 0.2.47: 98 tasks, 71 complete, 25 in progress and 2 not started. Milestones 0.10.0–0.18.0 are unqualified.

## Exact next development task

Finish and publish the CI/toolkit PR, verify its exact-head remote checks and integrate into `develop`. Then update the RMS candidate against the latest `develop` without rewriting history and continue RMS-01 role capabilities, employment lifecycle and revocation; proceed to the remaining 0.10.0–0.18.0 acceptance inventory. Keep production prohibited and Preview health-only.
