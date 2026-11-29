# Local and cloud synchronization protocol

Document version: 0.1.0
Updated: 2026-11-29

## Authority

- GitHub `develop` is the canonical integrated source state. A local feature branch or an open PR is not yet the integrated checkpoint.
- Fetch remote refs before every coding session. Inspect the current branch, working tree, active task ownership and open PRs before editing.
- Assign each task to one active implementation owner. If ownership is uncertain, do read-only analysis or testing.
- Coordinate migration numbering, shared contracts and integration through one owner. Never allocate a migration based only on a stale checkout.
- Keep local commits and private recovery material. Do not rewrite or force-push published history.

## Session handoff

1. Read `AGENTS.md`, `STATUS.md`, `TASKS.md`, `docs/implementation/tasks.json`, `docs/implementation/BLOCKERS.md` and this file.
2. Run `git fetch origin`; inspect `origin/develop`, open PRs and any task already in progress before claiming work.
3. Work in a focused feature branch from the latest `develop`. Preserve uncommitted user changes and use explicit path lists when staging.
4. Run focused checks, record exact results and update the task registry/evidence before handing work across environments.
5. Push only reviewed publication-safe changes using the authorized PR workflow. Do not merge competing implementations of the same task.
6. After merge, update `docs/handover/CURRENT_CHECKPOINT.md` with the exact integrated SHA and leave unfinished task ownership explicit.

## Current synchronization context

- The preserved RMS source checkpoint is `8f544dfd6c4a2e9c98e7a5ebd53e1c7f00325330`; PR #5 merged it into `develop` at `daa16f8f99abd68d42791b0ea27f4adb8ad97d82` with migrations 0024–0034 and sanitized specification v0.2.0.
- PR #2, #3 and #5 are merged. Latest exact PR #5 and develop merge quality/baseline CI passed. The staging deploy job failed before mutation because GitHub staging received empty Cloudflare values.
- The registry has 97 tasks; RMS-01 and RMS-02 are partial. Work dependency-ready items on a focused feature branch; do not duplicate migrations or modules.
- Current next task: `EMP-002` protected synthetic employee enrollment/PIN lifecycle, then `CFG-001/CFG-002` central operational configuration categories and readiness. Respect v0.2.0 immutable requirements and preserve task ownership in the registry.

## Publication safety

Keep credentials, `.env` files, local databases, R2 state, backups, private media and Codex transcripts out of Git. The private recovery bundle remains outside the public repository. Keep the `node_modules` symlink ignored. Preserve the immutable `docs/baseline/0.1.0/` directory and verify both specification baselines before publication.
