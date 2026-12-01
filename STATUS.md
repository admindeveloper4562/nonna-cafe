# Project status

Document version: 0.2.57
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Repository: [admindeveloper4562/nonna-cafe](https://github.com/admindeveloper4562/nonna-cafe). Canonical `develop` is `44e906b7542ae2dac0d9c51258c5b86fd73ca24f`; PRs #1–#21 are merged. PR #21 head `a9ac2eab45c95f5abbf3478224fe924904a9d56f` and merge tree `416a4984bb3c016eea193e1c08f274e9505eab07` are identical.
- PR #21 exact engineering run `46680074570` and frozen-spec run `46680074605` passed. It passed 126 unit tests/45 files, 72 Playwright test instances across Chromium, Firefox and WebKit, lint, typecheck, build, quality aggregation, and synthetic recovery over 58 migrations, 8 R2 objects and 13 hashed backup files.
- Staging run `46682693432` verified provenance, reused Worker `nonna` and existing staging bindings, found no migrations to apply, and passed `/healthz` HTTP 200 plus application-route HTTP 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- PR #22 is the sole open PR: [CFG-001 central readiness](https://github.com/admindeveloper4562/nonna-cafe/pull/22), currently draft. Its published head `574b9773692c7ddf6d4cbf6e125599a175366f62` predates the local develop merge and documentation checkpoint. The old draft run skipped full jobs; exact current-head qualification is pending.

## Current CMS slice

- PR #22 combines reservation-policy and private-event deposit readiness using their existing revisioned settings and audit sources. It adds no migration or business facts. Focused local settings and private-event E2E tests passed 1/1 each, along with typecheck, targeted ESLint and `git diff --check`. Full remote qualification has not run for the current branch head.
- Registry 0.2.54 contains 98 tasks: 72 complete, 25 in progress and 1 not started (73.5% complete). AI-001 is complete. RMS-01, CFG-001/002 and operational acceptance remain partial; milestones 0.10.0–0.18.0 and application 0.1.0 remain unqualified/unreleased.

## Cloud and evidence boundaries

- In this task, managed status reported connected/running with restricted/enforced egress. Credential-free `https://api.github.com/` returned HTTP 200; unlisted `https://example.org/` was denied at proxy CONNECT with HTTP 403. No credentials were sent. `gh api /user` and `wrangler whoami` passed with outputs suppressed; no credential values were printed. A generic Cloudflare token-verification endpoint returned HTTP 401 and is not counted as successful verification. Direct task-side requests to the staging hostname are blocked by egress; the guarded staging workflow supplied the remote health/404 evidence.
- `bash scripts/cloud-preflight.sh` passed; local Vite start served HTTP 200 and was stopped. The WebKit bundle workaround syntax check passed; the prior focused WebKit smoke and reusable setup path remain preserved in historical evidence. Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across all three engines, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build.
- Hosted context-mode/Serena tools and lifecycle-hook execution traces are not exposed; repository fallbacks were used. Owner/publisher confirmation of private sharing and exact published setup/start values remains open under CLOUD-001.
- Staging D1 is through migration 0058. The Preview remains health-only; application routes return 404. No production resource changed.

## Exact next task

Publish the current PR #22 branch head with the latest develop history and this checkpoint, mark it ready, and wait for exact-head engineering/frozen-spec checks to pass before merge. While hosted checks run, continue the next independent source-backed RMS acceptance slice; keep all unknown business values unset and the staging Preview health-only.
