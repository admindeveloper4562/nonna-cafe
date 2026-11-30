# Local and Cloud engineering protocol

Document version: 0.2.8
Updated: 2026-11-30

## Current authority

- By the owner's 2026-11-30 direction, local Codex is the sole active implementation authority. The active environment is LOCAL.
- Codex Cloud is PAUSED as a standby environment. Preserve NONNA-Development, its settings, scripts, credentials, workflows and Cloudflare resources. Do not disable it or assign new Cloud implementation tasks.
- GitHub `develop` is the canonical integrated source. Use feature branches and reviewed PRs; never force-push or rewrite published history.
- Finish only the current CFG-001/CFG-002 business-profile readiness slice, verify its exact-head CI, integrate it under existing authorization, and complete the handover. Do not start another implementation task in the Cloud handover.
- Follow `docs/handover/CLOUD_TO_LOCAL.md` for the exact current commit, PR, verification and next local task.

## General development sequence

1. Fetch `origin`, inspect latest `develop`, open PRs, task registry and this checkpoint.
2. Continue an existing partial implementation; inspect current schemas and migrations before reserving a migration.
3. Implement one focused slice under an existing task ID with synthetic data.
4. Run focused checks for changed behavior. Preserve qualification evidence and avoid rerunning complete historical suites without a release or integration reason.
5. Update task evidence, blockers, `STATUS.md`, `TASKS.md`, `CHANGELOG.md`, migrations and handover.
6. Review the complete diff for credentials, customer data, private media, local databases, caches and machine-specific disclosures.
7. Commit and push without force; create or update a PR into `develop`. Verify exact-head CI and review requirements.
8. Merge only under existing authorization, then record the integrated SHA, CI, staging state, migration count and route-isolation evidence.
9. Production remains prohibited without explicit candidate-specific owner approval.

## Current checkpoint — 2026-11-30

- Latest integrated `develop`: `0519c05ef0c59044954d520c6199b33ac61e0ca2`; PRs #1–#9 merged. PR #9 exact-head engineering/frozen runs `46335882581`/`46335882578` and post-merge run `46337179907` passed. Existing staging Preview remains health-only.
- Current Cloud branch: `feature/CFG-001-opening-hours-readiness`, based on the develop SHA above. Source commits `02a12330b979f6f53469abed7ef8ba9bdb4282c2` and `45219835d19a4894460910ac16707d8f1d614641` implement opening-hours completeness and owner-only revision-scoped business-profile verification using existing schema/audit storage. No migration or actual business information was added. Focused typecheck, ESLint, readiness unit, Chromium settings E2E, specification verification and build passed.
- Current cloud task: finish PR #10, exact-head CI, reviewed integration and the local handover. Do not start another module in Cloud.
- Registry version 0.2.37: 97 task IDs; 71 complete, 14 in progress, 12 not started. EMP-002 is complete; RMS-01, CFG-001 and CFG-002 remain partial/in progress.
- Cloud acceptance recorded restricted/enforced outbound egress, successful GitHub/Cloudflare authentication without printing credentials, reusable setup/start and the WebKit library workaround. The owner reports environment privacy; exact published setup/start editor values remain outstanding under CLOUD-001.
- Existing staging Worker `nonna`, isolated Preview `staging`, D1/R2 resources and GitHub environments are preserved. Preview URL: `https://staging-nonna.admin-developer4562.workers.dev`; migrations 0001–0035 are applied, none pending; production untouched.
- Preserve historical local qualification (56 unit, 35 Playwright across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte R2 restores, lint/typecheck/build) and newer hosted PR #9 evidence (65 unit, 46 Playwright, 35 migration recovery, eight hashed backups and four restored R2 objects).

## Prior cloud-only authority (retired 2026-11-30)

The owner previously designated Codex Cloud as the sole active implementation environment. That model is retired for now. Its task evidence remains valid for work performed in Cloud and must not be relabeled as local execution. The environment remains available as standby for a future owner-directed return.

## Environment and publication safety

Keep credentials, `.env` files, local databases, R2 state, backups, private media and Codex transcripts out of Git. Keep dependencies and Cloud caches ignored. Preserve `docs/baseline/0.1.0/` and `docs/baseline/0.2.0/` unchanged and verify them before publication. Production remains isolated.
