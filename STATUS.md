# Project status

Document version: 0.2.58
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). Canonical `develop` is `5dd1ab185e5dd547ae3f9c824d47b41adb927116`; PRs #1–#22 are merged. PR #22 exact head `ba18ff68843ac651a8eb3c763b9d93197a0dbe23` passed engineering run `46687283132` and frozen-spec run `46687283212`; merge tree `1aaa8e693f691e83ee3c346a4cf979654df57de4` matches the qualified candidate tree.
- PR #22 passed static/unit, all three isolated E2E groups and the required `quality` aggregator. Staging run `46690945219` verified provenance, reused Worker `nonna` and existing bindings, applied no migrations, and passed `/healthz` HTTP 200 plus application-route HTTP 404. Staging remains through migration 0058. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- Draft PR #23 ([PRIV-005](https://github.com/admindeveloper4562/nonna-cafe/pull/23)) adds migration 0059 to classify the RMS privacy inventory. It is synthetic/local only; exact remote qualification and staging migration are pending. Focused privacy and payment-evidence E2E tests each passed 1/1 locally, plus TypeScript, targeted lint and diff checks. Retention policy activation and purge remain disabled pending owner/legal approval.
- Draft PR #24 ([RMS role-boundary regressions](https://github.com/admindeveloper4562/nonna-cafe/pull/24)) adds denial coverage for manager-only kitchen issues and receptionist finance/menu actions. Two focused Chromium E2E tests passed on its source tree; exact-head remote qualification is pending.

## Current RMS slices

- PR #22 combines reservation-policy and private-event deposit readiness using existing revisioned settings and audit sources. It adds no migration or business facts. Exact remote checks and merge-tree identity passed; all RMS milestones remain unqualified.
- PR #23 adds access and retention classes to the existing privacy inventory for employees, profile photos and payment evidence. Evidence stays private, manual owner disposition is shown, and an active legal hold blocks disposal. Migration 0059 is local to the draft candidate; no real retention period or automatic purge was added.
- Registry 0.2.55 contains 98 tasks: 72 complete, 25 in progress and 1 not started (73.5% complete). AI-001 is complete. RMS-01, CFG-001/002 and operational acceptance remain partial; milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Cloud and evidence boundaries

- In this task, managed status reported connected/running with restricted/enforced egress. Credential-free `https://api.github.com/` returned HTTP 200; unlisted `https://example.org/` was denied at proxy CONNECT with HTTP 403. No credentials were sent. `gh api /user` and `wrangler whoami` passed with outputs suppressed; no credential values were printed. A generic Cloudflare token-verification endpoint returned HTTP 401 and is not counted as successful verification. Direct task-side requests to the staging hostname are blocked by egress; the guarded staging workflow supplied the remote health/404 evidence.
- `bash scripts/cloud-preflight.sh` passed; local Vite start served HTTP 200 and was stopped. The WebKit bundle workaround syntax check passed; the prior focused WebKit smoke and reusable setup path remain preserved in historical evidence. Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across all three engines, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build.
- Hosted context-mode/Serena tools and lifecycle-hook execution traces are not exposed; repository fallbacks were used. Owner/publisher confirmation of private sharing and exact published setup/start values remains open under CLOUD-001.
- Staging D1 is through migration 0058. The Preview remains health-only; application routes return 404. No production resource changed.

## Exact next task

Finish the PR #23 evidence and migration checkpoint, publish its latest-develop branch, then require exact-head engineering and frozen-spec checks before merge. Continue independent authorization and RMS acceptance work while hosted checks run; keep unknown business values unset and the staging Preview health-only.
