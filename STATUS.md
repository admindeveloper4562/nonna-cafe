# Project status

Document version: 0.2.50
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). `develop` is canonical at `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`; PRs #1–#16 are merged.
- PR #17 for the AI toolkit/CI integration is open from `chore/ai-development-toolkit` first tested at `278a120453e7ea790b7c30a1748e29d41401011c`; corrective code commit `8cc572d9a7f0275c218ff38a150a16e970ddb7a8` is ready for publication into `develop` `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`. The reviewed Ponytail skill, pinned context-mode and Serena packages, project configuration, approved secret-stripping hooks, reusable setup scripts and fallback skills are preserved.
- A separate published acceptance batch `feature/RMS-acceptance-gap-batch` is at `d0410ef4e0c5b31f7e147b614fc54f21bab6660d`, based on `develop`; its push engineering and frozen-spec checks passed. It contains migrations 0056–0057 and service-day recovery, event deposit policy, KDS, and fulfillment coverage. It has no PR and is not integrated or deployed.
- Registry 0.2.48 records 98 tasks: 71 complete, 25 in progress, 2 not started (72.4% complete). Five previously “not started” tasks are now accurately “in progress” because corresponding source and privacy foundations already exist; AI-001 also remains in progress until the branch is qualified and integrated. Remaining acceptance is still open. Milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Current sprint

- PR #17 first exact-head runs `46577931113` (engineering) and `46577931174` (frozen specification) failed. The static/unit/build job passed with 116 unit tests; core browser tests passed 45/45; privacy/settings passed 4/4. Recovery revealed two Miniflare R2 stores; the operations group stopped before tests because its configured name was invalid; the frozen-spec workflow guarded its own intended edit. Corrective commit `8cc572d9a7f0275c218ff38a150a16e970ddb7a8` contains the fixes; focused multi-store recovery passed locally and exact hosted requalification is pending publication.
- Last measured old quality job: 10m55s wall time, including 4s npm pinning, 12s `npm ci`, 43s browser installation, 585s `npm run check`, and 4s synthetic recovery. On PR #16, the identical head ran full quality on both `push` and `pull_request`: 16m17s plus 9m41s, about 26 runner-minutes before the short baseline jobs. Per-group old timings and cold/warm comparisons are unknown. No performance target is claimed until the new workflow runs.
- This task has not rerun the full application suite locally. Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and build. PR #17’s failed first attempt took 5m19s wall time and about 9.3 runner-minutes; that is not a passing performance result. Latest measured groups and exact failures are recorded in `docs/implementation/EVIDENCE.md`.

## Cloud, toolkit and staging

- The selected task environment reported connected/current with restricted, enforced egress. A credential-free request to allowlisted `registry.npmjs.org` returned HTTP 200; the harmless unlisted `example.org` request was denied by the proxy with HTTP 403. GitHub and Wrangler authentication checks succeeded without printing or transmitting credential values.
- Toolkit setup, local MCP protocol checks, context-mode execution, Serena symbol search, secret-stripping wrapper checks, language-server setup and the WebKit shared-library workaround passed in the prior toolkit task. The hosted agent inventory in this task exposes neither context-mode nor Serena; use the repository fallback skills. Local hook smoke checks passed, but hosted lifecycle-hook execution is not observable.
- The owner approved the reviewed context-mode hooks. The official Ponytail snapshot and license are pinned. No AI tool receives repository secrets.
- The existing Worker `nonna` remains health-only on Preview at https://staging-nonna.admin-developer4562.workers.dev. The most recent recorded post-merge run verified the current boundary. `develop` has migrations 0001–0055; candidate migrations 0056–0057 are not deployed. No production resource or application deployment was changed.
- CLOUD-001 remains open only for publisher confirmation of owner-private visibility and the exact published setup/start editor values. This does not block synthetic development.

## Exact next development task

Publish and qualify the PR #17 follow-up by fast-forward, verify exact candidate provenance, and integrate it into `develop` under the existing authorization. Then bring `feature/RMS-acceptance-gap-batch` forward without rewriting history, create its PR, and continue the RMS-01 role-capability, employment lifecycle and revocation gaps. Do not deploy production; retain the health-only Preview boundary.
