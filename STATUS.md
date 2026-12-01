# Project status

Document version: 0.2.50
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). `develop` is canonical at `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`; PRs #1–#16 are merged.
- PR #17 for the AI toolkit/CI integration is open from `chore/ai-development-toolkit` at `b7d35137f5e72aead74c55dcdac9f206de0d9075`, based on `develop` `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`. Exact candidate run `46582815413` and frozen-spec run `46582815300` passed. A final local workflow hardening removes an unused token from the candidate shell; the next exact-head run is pending. The reviewed Ponytail skill, pinned context-mode and Serena packages, project configuration, approved secret-stripping hooks, reusable setup scripts and fallback skills are preserved.
- A separate published acceptance batch `feature/RMS-acceptance-gap-batch` is at `d0410ef4e0c5b31f7e147b614fc54f21bab6660d`, based on `develop`; its push engineering and frozen-spec checks passed. It contains migrations 0056–0057 and service-day recovery, event deposit policy, KDS, and fulfillment coverage. It has no PR and is not integrated or deployed.
- Registry 0.2.48 records 98 tasks: 71 complete, 25 in progress, 2 not started (72.4% complete). Five previously “not started” tasks are now accurately “in progress” because corresponding source and privacy foundations already exist; AI-001 also remains in progress until the branch is qualified and integrated. Remaining acceptance is still open. Milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Current sprint

- PR #17 first exact-head runs `46577931113` (engineering) and `46577931174` (frozen specification) failed; the second engineering attempt `46582003156` found critical advisory `GHSA-ghv9-86vm-4v8m` in `cross-spawn` 7.0.6. Exact candidate `b7d35137f5e72aead74c55dcdac9f206de0d9075` then passed run `46582815413` and frozen-spec run `46582815300`: 116 unit tests, 67 browser tests across Chromium/Firefox/WebKit, lint, TypeScript, build, full frozen-spec verification and 55-migration synthetic D1/R2 recovery. It took 5m23s wall time and about 12.3 runner-minutes. This was a cold npm cache run; warm measurements will come from the final candidate. The optimized wall-time target was met. A small follow-up removes unused `GH_TOKEN` and pull-request read permission from the candidate workflow before final exact-head qualification.
- Last measured old quality job: 10m55s wall time, including 4s npm pinning, 12s `npm ci`, 43s browser installation, 585s `npm run check`, and 4s synthetic recovery. On PR #16, the identical head ran full quality on both `push` and `pull_request`: 16m17s plus 9m41s, about 26 runner-minutes before the short baseline jobs. Per-group old timings and cold/warm comparisons are unknown. No performance target is claimed until the new workflow runs.
- This task has not rerun the full application suite locally. Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and build. PR #17’s failed first attempt took 5m19s wall time and about 9.3 runner-minutes; that is not a passing performance result. Latest measured groups and exact failures are recorded in `docs/implementation/EVIDENCE.md`.

## Cloud, toolkit and staging

- The selected task environment reported connected/current with restricted, enforced egress. A credential-free request to allowlisted `registry.npmjs.org` returned HTTP 200; the harmless unlisted `example.org` request was denied by the proxy with HTTP 403. GitHub and Wrangler authentication checks succeeded without printing or transmitting credential values.
- Toolkit setup, local MCP protocol checks, context-mode execution, Serena symbol search, secret-stripping wrapper checks, language-server setup and the WebKit shared-library workaround passed in the prior toolkit task. The hosted agent inventory in this task exposes neither context-mode nor Serena; use the repository fallback skills. Local hook smoke checks passed, but hosted lifecycle-hook execution is not observable.
- The owner approved the reviewed context-mode hooks. The official Ponytail snapshot and license are pinned. No AI tool receives repository secrets.
- The existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. The most recent recorded post-merge run verified the current boundary. `develop` has migrations 0001–0055; candidate migrations 0056–0057 are not deployed. No production resource or application deployment was changed.
- CLOUD-001 remains open only for publisher confirmation of owner-private visibility and the exact published setup/start editor values. This does not block synthetic development.

## Exact next development task

Publish the final PR #17 credential-scope cleanup by fast-forward, qualify the exact head and verify candidate provenance, then integrate into `develop` under existing authorization. Bring the RMS branch forward without rewriting history, publish its acceptance work, and continue implementation. Do not deploy production; retain the health-only Preview boundary.
