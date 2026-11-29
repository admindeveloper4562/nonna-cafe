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

- RMS source branch: `feature/SPEC-001-v0.2.0-sync`; protected local source commit: `8f544dfd6c4a2e9c98e7a5ebd53e1c7f00325330`.
- Integration branch: `feature/RMS-local-cloud-integration`, based on the fetched `develop` checkpoint `4df8f93bcb091b990b8d466ea84380cb3b55031f`.
- PR #2 and PR #3 are merged; PR #3's retention correction is inherited from `develop` and must not be replayed.
- The initial source checkpoint has migrations through 0034. RMS task acceptance and local qualification are itemized in `docs/implementation/tasks.json` and `docs/implementation/traceability-v0.2.0.csv`.
- This branch has not yet been published as a synchronization PR. The next active owner is the current local/cloud integration owner; no overlapping RMS feature task should start until the synchronization checkpoint is available on `develop`.

## Publication safety

Keep credentials, `.env` files, local databases, R2 state, backups, private media and Codex transcripts out of Git. The private recovery bundle remains outside the public repository. Keep the `node_modules` symlink ignored. Preserve the immutable `docs/baseline/0.1.0/` directory and verify both specification baselines before publication.
