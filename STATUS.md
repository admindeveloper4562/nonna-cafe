# Project status

Document version: 0.2.59
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). Canonical `develop` is `038e23d149604e566861947deef8f316b540b259`; PRs #1–#23 are merged. PR #23's qualified candidate tree equals develop tree `ca3cd11e7e673c3c796f8f0d7690a72ee2e6ccb5`.
- PR #23 exact head `34b28418411d922deed77f3d9e8ef0162d5729d0` passed engineering run `46700235130` and frozen-spec run `46700234870`. Staging run `46705917870` verified provenance, reused Worker `nonna` and existing bindings, applied migration 0059, and passed `/healthz` HTTP 200 plus application-route HTTP 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- PR #24 ([RMS role-boundary regressions](https://github.com/admindeveloper4562/nonna-cafe/pull/24)) remains a draft and is based on the prior develop commit; its two focused authorization E2E tests passed before the latest develop merge. Exact-head qualification is pending.
- Draft PR #25 ([ORDER-001](https://github.com/admindeveloper4562/nonna-cafe/pull/25)) adds CMS-configured bilingual menu choices, server-priced selections and immutable order snapshots in migration 0060. The focused menu-options E2E passed on the merged develop plus 0060 local migration chain. Exact-head remote qualification is pending; 0060 is not staged.

## Current RMS slices

- PR #23 adds access and retention classes to the existing privacy inventory for employees, profile photos and payment evidence. Migration 0059 is integrated and staged; evidence remains private, disposal is manual, and an active legal hold blocks it. No actual retention policy or automatic purge is enabled.
- Registry 0.2.56 contains 98 tasks: 72 complete, 25 in progress and 1 not started (73.5% complete). AI-001 is complete. RMS-01, CFG-001/002 and operational acceptance remain partial; milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Cloud and evidence boundaries

- In this task, managed status reported connected/running with restricted/enforced egress. Credential-free `https://api.github.com/` returned HTTP 200; unlisted `https://example.org/` was denied at proxy CONNECT with HTTP 403. No credentials were sent. `gh api /user` and `wrangler whoami` passed with outputs suppressed; no credential values were printed. A generic Cloudflare token-verification endpoint returned HTTP 401 and is not counted as successful verification. Direct task-side requests to the staging hostname are blocked by egress; the guarded staging workflow supplied the remote health/404 evidence.
- `bash scripts/cloud-preflight.sh` passed; local Vite start served HTTP 200 and was stopped. The WebKit bundle workaround syntax check passed; the prior focused WebKit smoke and reusable setup path remain preserved in historical evidence. Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across all three engines, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build.
- Hosted context-mode/Serena tools and lifecycle-hook execution traces are not exposed; repository fallbacks were used. Owner/publisher confirmation of private sharing and exact published setup/start values remains open under CLOUD-001.
- Staging D1 is through migration 0059. The Preview remains health-only; application routes return 404. Candidate migration 0060 is local-only. No production resource changed.

## Exact next task

Finish PR #25's task/migration record, mark it ready and require exact-head engineering and frozen-spec checks. Update PR #24 against current develop and qualify its exact head. Continue dependency-ready RMS authorization, configuration and financial acceptance while hosted checks run; keep unknown business values unset and staging health-only.
