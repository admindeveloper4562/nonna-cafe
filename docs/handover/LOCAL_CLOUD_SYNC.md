# Local and Cloud engineering protocol

Document version: 0.2.10
Updated: 2026-12-01

> Historical protocol, superseded by the owner’s 2026-12-01 Cloud-only sprint directive. The local-sole-authority and paused-Cloud instructions below are retained only as historical evidence. Current authority and live state: [STATUS.md](../../STATUS.md) and [CURRENT_CHECKPOINT.md](CURRENT_CHECKPOINT.md).

## Current authority

- By the owner's 2026-11-30 direction, local Codex is the sole active implementation authority. The active environment is LOCAL.
- Codex Cloud is PAUSED as a standby environment. Preserve NONNA-Development, its settings, scripts, credentials, workflows and Cloudflare resources. Do not disable it or assign new Cloud implementation tasks.
- GitHub `develop` is the canonical integrated source. Use feature branches and reviewed PRs; never force-push or rewrite published history.
- CFG-001/CFG-002 profile readiness is integrated through PR #10. The Cloud handover is now documentation-only; do not start another application task during it. Local Codex owns any future implementation after the handover.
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

- Latest integrated application-source develop: b73d00ec57f0a33c9c26968ea0fc15df4d765f89, PR #10 merge. PRs #1–#10 are merged. PR #10 head 625ceb19bc87d7194e3b4cc428cb7c38ea4a111d; source commits 02a12330b979f6f53469abed7ef8ba9bdb4282c2 and 45219835d19a4894460910ac16707d8f1d614641.
- PR #10 exact-head runs 46341290727/46341290775 and post-merge runs 46341851030/46341850938 passed. Post-merge staging reused the single health-only nonna Preview and existing bindings, completed the migration/deploy step, and passed health 200/application-route 404 smoke. Migrations 0001–0035 remain; no migration was added.
- The current handover is a documentation-only closeout based on the PR #10 merge. Local Codex is the sole active authority; Cloud is paused as preserved standby. Fetch the latest origin/develop after the docs closeout is integrated.
- Task registry version 0.2.38 contains 97 tasks: 71 complete, 14 in progress, 12 not started. EMP-002 is complete; RMS-01, CFG-001 and CFG-002 remain partial/in progress.
- CLOUD-001 egress, GitHub/Cloudflare authentication, setup/start reproducibility and the WebKit library workaround are evidenced. Exact published setup/start editor values remain open for publisher confirmation. This does not block local work.
- Preserved historical clean-checkout evidence: 56 unit tests; 35 Playwright tests across Chromium/Firefox/WebKit; 23 migrations; four byte-for-byte restored R2 objects; lint, TypeScript and build. PR #9 hosted qualification passed 65 unit tests, 46 Playwright tests and recovery for 35 migrations, eight hashed backups and four R2 objects.
- Exact next local task, not started here: CFG-001 with CFG-002 coverage — connect zones-tables-dining readiness to existing synthetic zone/table sources. Keep unknown facts unset, reuse existing persistence and authorization, add focused coverage, and retain the health-only staging boundary.

## Prior cloud-only authority (retired 2026-11-30)

The owner previously designated Codex Cloud as the sole active implementation environment. That model is retired for now. Its task evidence remains valid for work performed in Cloud and must not be relabeled as local execution. The environment remains available as standby for a future owner-directed return.

## Environment and publication safety

Keep credentials, `.env` files, local databases, R2 state, backups, private media and Codex transcripts out of Git. Keep dependencies and Cloud caches ignored. Preserve `docs/baseline/0.1.0/` and `docs/baseline/0.2.0/` unchanged and verify them before publication. Production remains isolated.
