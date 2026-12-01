# Current project checkpoint

Document version: 0.2.45
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`; PRs #1–#16 are merged.
- Toolkit PR #17: open from `chore/ai-development-toolkit` at `b7d35137f5e72aead74c55dcdac9f206de0d9075`, base develop `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`. Engineering run `46582815413` and frozen-spec run `46582815300` passed on this exact candidate. It used 5m23s wall time and about 12.3 runner-minutes; 116 unit tests, 67 browser tests across Chromium/Firefox/WebKit, 55-migration synthetic recovery, lint, TypeScript and build passed. This was a cold npm cache run. The next local follow-up removes an unused GitHub token and unnecessary pull-request read permission from the candidate workflow; its exact hosted checks are pending.
- RMS acceptance branch: `feature/RMS-acceptance-gap-batch` at `d0410ef4e0c5b31f7e147b614fc54f21bab6660d`; push engineering and frozen-spec runs passed. No PR exists; migrations 0056–0057 remain unintegrated and undeployed.
- PR #17 is open; inspect its live head and checks again before merging.

## Current work and evidence

- The toolkit branch contains the reviewed Ponytail snapshot, pinned context-mode/Serena tools, repository fallback skills, secret-stripping wrappers, owner-approved context-mode hooks and reusable Cloud setup. Local toolkit verification and the earlier app check passed; hosted MCP tools are unavailable in this agent, and hosted hook event execution is not observable.
- PR #17 first qualification: static/unit/build passed (116 unit tests); core Playwright passed 45 tests before local R2 recovery rejected two stores; privacy/settings passed 4; operations did not launch because its group name was wrong; frozen-spec rejected its own edited workflow. Follow-up run `46582003156` found critical advisory `GHSA-ghv9-86vm-4v8m` in cross-spawn 7.0.6. Lockfile 7.1.2 plus corrected recovery/group/baseline logic passed exact-head run `46582815413`; `46582815300` verified the frozen baseline. CI took 5m23s wall/12.3 runner-minutes, ran 116 unit and 67 browser tests, recovered synthetic state across 55 migrations, and passed lint, typecheck and build. The next local candidate cleanup removes an unused read-only token scope and awaits a fresh run.
- The measured previous engineering run took 10m58s; per-group old E2E timings and cold/warm setup comparisons are unavailable. Do not claim the 8–15 minute goal until new Action timing evidence exists.
- Latest integrated PR #16 check evidence: exact head `e11f6bfb10f9b41c5574e14e475eaabc25f9f185`, quality `46455657196`, frozen spec `46455657214`; merge `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`, post-merge quality/staging `46459222114`, frozen spec `46459220295`.
- Preserved prior clean-checkout result: 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and build. Earlier toolkit check: 116 unit tests and 67 browser tests across three engines. This task has not repeated the full application suite.

## Cloud and infrastructure

- The current Cloud environment reported restricted/enforced egress. Credential-free allowlisted npm returned 200; harmless unlisted `example.org` was denied by the proxy with 403. GitHub and Wrangler authentication checks passed without printing credential values.
- Existing `nonna` Worker Preview remains health-only at https://staging-nonna.admin-developer4562.workers.dev. Develop contains migrations 0001–0055; migrations 0056–0057 are branch-only. No staging or production resource change was made in this task.
- CLOUD-001 remains open only for publisher confirmation of private sharing and exact published setup/start editor values. The runtime cannot inspect those settings; this does not block synthetic development.
- `VERSION` remains 0.1.0, unreleased. Registry 0.2.48: 98 tasks, 71 complete, 25 in progress and 2 not started. Milestones 0.10.0–0.18.0 are unqualified.

## Exact next development task

Publish the PR #17 credential-scope cleanup by fast-forward, pass exact-head remote checks and integrate into `develop`. Then update the RMS candidate against latest `develop` without rewriting history and continue remaining acceptance. Keep production prohibited and Preview health-only.
