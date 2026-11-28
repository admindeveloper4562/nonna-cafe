# Codex Cloud handover

Document version: 0.2.3
Updated: 2026-11-28

This repository is designed to build and test without the sponsor's workstation or private media archive. The lockfile, `.npmrc` install-script allowlist, Node/npm pins, baseline verifier, tests, metadata-only selected-media fixtures and static-media fallback are the portable inputs.

## Setup

Use Node.js 24.22.3 from `.nvmrc` and npm 11.19.1, then run:

```sh
npm run setup:cloud
npm run check
```

`setup:cloud` validates the runtime and runs `npm ci` from the lockfile. It has no dependency on workstation-specific caches, Cloudflare credentials or private media. The user may set `npm_config_cache` or `PLAYWRIGHT_BROWSERS_PATH` in their own environment to relocate caches.

## Development

- `npm run dev` starts the local Vite and Cloudflare Worker environment.
- `npm run media:import` requires the private archive and imports validated display derivatives only to local R2 persistence. `npm run visual:capture` also requires those locally imported photos; neither is part of cloud setup.
- Unit tests use synthetic Worker/R2 fixtures. Browser checks start local D1 migrations and synthetic fixtures and require no private archive or Cloudflare authentication; the real-media browser assertion is opt-in with `NONNA_REQUIRE_LOCAL_MEDIA=true`.
- Local Wrangler persistence is recreated by `npm run db:migrate:local` and `npm run db:fixtures:local`. These commands use local state only; do not add `--remote` in CI or cloud setup.
- The public site, customer menu, typed content APIs and admin application build without workstation paths. `npm run media:import` alone depends on the private approved archive and writes local responsive derivatives only.
- CI pins Node via `.nvmrc` and installs npm 11.19.1 before `npm ci`. The workflow is configured but has not yet been executed on GitHub.
- No staging/production resource IDs or secrets are committed. Do not run deploy or mutate remote resources as part of setup.

## Current synchronization preflight — 2026-11-28

- The `origin` URL is credential-free HTTPS. `gh auth status` succeeded without displaying or recording a token. `git ls-remote --heads origin` returned `main` only; there is no `develop` branch.
- The reviewed local code checkpoint is `b32e5a02e42e41d7b63da9b0751cdd22f4acbff1`. No push, remote branch creation, PR, merge or deployment is authorized or performed.
- The full local history range since the frozen specification commit was reviewed by a static scan and source-list checks. No secret values, customer data, database files or private photographic bytes were identified. Older commits contain path-only workstation/cache references; BLK-010 remains open for sponsor review before publication.
- Hosted GitHub Actions and a clean-cloud checkout have not been executed. Local setup and the workflow configuration are not proof of hosted behavior.

The sponsor should confirm the PR base, inspect BLK-010 and explicitly authorize synchronization. The remote currently has no `develop`; create/approve that branch through the reviewed GitHub workflow before opening the PR. After authorization, the operator can run:

```sh
gh auth status
git fetch origin --prune
git ls-remote --heads origin
git push --dry-run origin feature/INIT-001-engineering-foundation
git push --set-upstream origin feature/INIT-001-engineering-foundation
gh pr create --base develop --head feature/INIT-001-engineering-foundation
```

Do not run the push or PR commands until the target branch, history review and sponsor authorization are resolved. If GitHub authentication expires, use `gh auth login --hostname github.com --web --git-protocol https`; never put a token in a remote URL.

## Clean-checkout verification procedure

This procedure remains unverified in a separate cloud checkout. It does not use the private photography archive or Cloudflare credentials:

```sh
git clone https://github.com/admindeveloper4562/nonna-cafe.git nonna-cafe-cloud-check
cd nonna-cafe-cloud-check
npm run setup:cloud
npm run db:migrate:local
npm run db:fixtures:local
npm run check
npm run ops:recovery:verify
```

For the feature candidate, use an authorized feature-branch checkout rather than `main`. Record the exact SHA, runtime versions, workflow commands, test totals and any unsupported browser dependencies. Do not describe the procedure as passed until it has actually run in the target cloud environment.

## Repository memory

Read `AGENTS.md`, `TASKS.md`, `STATUS.md` and `docs/implementation/tasks.json` before resuming. Keep the task registry, blocker/evidence registers and versioned decisions current. Treat `docs/baseline/0.1.0/` as immutable and run `npm run verify:baseline`.
