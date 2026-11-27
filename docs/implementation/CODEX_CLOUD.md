# Codex Cloud handover

Document version: 0.2.0
Updated: 2026-11-27

This repository is designed to build and test without the sponsor's workstation or private media archive. The lockfile, `.npmrc` install-script allowlist, Node/npm pins, baseline verifier, tests, metadata-only selected-media fixtures and static-media fallback are the portable inputs.

## Setup

Use Node.js 24.22.3 from `.nvmrc` and npm 11.19.1, then run:

```sh
npm run setup:cloud
npm run check
```

`setup:cloud` validates the runtime and runs `npm ci` from the lockfile. It has no dependency on `/opt/nonna-development/`, a home-directory cache, Cloudflare credentials or private media. The user may set `npm_config_cache` or `PLAYWRIGHT_BROWSERS_PATH` in their own environment to relocate caches.

## Development

- `npm run dev` starts the local Vite and Cloudflare Worker environment.
- `npm run media:import` requires the private archive and imports validated display derivatives only to local R2 persistence. `npm run visual:capture` also requires those locally imported photos; neither is part of cloud setup.
- Unit tests use synthetic Worker/R2 fixtures. Browser checks start local D1 migrations and synthetic fixtures and require no private archive or Cloudflare authentication; the real-media browser assertion is opt-in with `NONNA_REQUIRE_LOCAL_MEDIA=true`.
- Local Wrangler persistence is recreated by `npm run db:migrate:local` and `npm run db:fixtures:local`. These commands use local state only; do not add `--remote` in CI or cloud setup.
- The public site, customer menu, typed content APIs and admin application build without workstation paths. `npm run media:import` alone depends on the private approved archive and writes local responsive derivatives only.
- CI pins Node via `.nvmrc` and installs npm 11.19.1 before `npm ci`. The workflow is configured but has not yet been executed on GitHub.
- No staging/production resource IDs or secrets are committed. Do not run deploy or mutate remote resources as part of setup.

## Repository memory

Read `AGENTS.md`, `TASKS.md`, `STATUS.md` and `docs/implementation/tasks.json` before resuming. Keep the task registry, blocker/evidence registers and versioned decisions current. Treat `docs/baseline/0.1.0/` as immutable and run `npm run verify:baseline`.
