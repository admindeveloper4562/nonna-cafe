# Current project checkpoint

Document version: 0.2.52
Updated: 2026-12-01

## Repository and exact integration

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `44e906b7542ae2dac0d9c51258c5b86fd73ca24f`; PRs #1–#21 are merged. Application 0.1.0 is unreleased; specification 0.2.0 is immutable.
- PR #21 head `a9ac2eab45c95f5abbf3478224fe924904a9d56f` passed engineering run `46680074570` and frozen-spec run `46680074605`. Merge tree `416a4984bb3c016eea193e1c08f274e9505eab07` equals the qualified head tree. The run passed 126 unit tests/45 files, 72 Playwright instances across Chromium/Firefox/WebKit, lint, typecheck, build, recovery over 58 migrations/8 R2 objects/13 hashed backup files and the required quality aggregator. Wall time was 8m48s; runner use was about 16.7 minutes.
- Staging run `46682693432` verified exact qualification provenance, reused Worker `nonna` and existing staging D1/R2, found no migrations to apply and passed `/healthz` 200/application routes 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.

## Active candidate

- PR #22: https://github.com/admindeveloper4562/nonna-cafe/pull/22, branch `feature/CFG-001-central-readiness-continuation`, draft. Published head `574b9773692c7ddf6d4cbf6e125599a175366f62` is behind the local branch merge with latest develop. Focused settings and private-event E2E each passed 1/1; typecheck, targeted ESLint and diff check passed. The slice joins both existing revisioned policy sources and adds no migration.
- Existing draft run `46681238449` skipped full engineering groups; its aggregator did not qualify the draft. Frozen-spec run `46681238350` passed for the earlier published head. Current branch head requires fresh exact ready-head qualification.

## Cloud and gates

- This task verified restricted/enforced network policy with no credentials transmitted: `api.github.com` returned 200 and unlisted `example.org` CONNECT was denied with 403. `gh api /user` and `wrangler whoami` passed with output suppressed. A generic Cloudflare verification endpoint returned 401 and is not treated as auth evidence. `bash scripts/cloud-preflight.sh` passed and local app start served HTTP 200. Direct Preview requests are denied by task egress; the staging workflow is the endpoint evidence.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. No unnecessary rerun was made.
- CLOUD-001 remains open only for publisher confirmation of owner-private visibility and exact setup/start editor values. Hosted context-mode/Serena tools and lifecycle-hook traces were unavailable; repository fallbacks were used.
- Staging remains health-only through migration 0058. No production resource changed. Owner/legal privacy, privileged MFA, independent security review, physical iPad, provider recovery and production approval remain external gates.

## Exact next task

Publish the updated PR #22 branch checkpoint with history preserved, mark it ready, and merge only after exact-head engineering and frozen-spec checks pass. Continue a separate dependency-ready RMS acceptance slice while those remote checks run.
