# Codex Cloud development

Use the owner-private NONNA-Development environment for `admindeveloper4562/nonna-cafe` and branch from `develop`. The repository pins Node in `.nvmrc` and npm in `package.json`. Use Python 3.12, SQLite support and Asia/Bangkok.

| Lifecycle | Command |
| --- | --- |
| Setup | `bash scripts/cloud-setup.sh` |
| Setup with system package installation available | `bash scripts/cloud-setup.sh --with-deps` |
| Cached maintenance | `bash scripts/cloud-maintenance.sh` |
| Preflight | `bash scripts/cloud-preflight.sh` |
| Reapply local migrations and synthetic fixtures | `bash scripts/cloud-seed.sh` |
| Acceptance | `bash scripts/cloud-verify.sh` |
| Development server | `npm run dev` |

The repository setup and start commands are the portable Cloud task procedures. Keep writable caches task-local and inspect `.local` as ignored runtime state. Configure the image's Playwright system libraries during setup if the runtime user has no system package access. The three browsers must launch under the runtime user. The verification command runs the complete browser suite and uses its D1/R2 state for the synthetic restore drill.

The scripts default to writable ignored directories and honor explicitly configured XDG paths, `WRANGLER_LOG_PATH` and `PLAYWRIGHT_BROWSERS_PATH`. If the service persists a writable cache between runs, set those paths under the cache during both setup and start. Keep production credentials and private archives outside development. Allow repository and managed API traffic to `github.com`, `api.github.com` and `api.cloudflare.com`, and npm traffic to `registry.npmjs.org`. The pinned Playwright browser downloads start at `cdn.playwright.dev` and redirected to `storage.googleapis.com` and `playwright.download.prss.microsoft.com` during this run. If the image setup needs Debian packages, allow the image’s trusted Debian package mirror during setup.

### WebKit without system package installation

Some managed images lack root access and Playwright WebKit shared libraries. On Debian 13 x86_64 with `deb.debian.org` allowlisted, run:

```sh
bash scripts/cloud-webkit-bundle-deps.sh
PLAYWRIGHT_BROWSERS_PATH="$PWD/.local/cloud/cache/ms-playwright" \
  PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 \
  npx playwright test tests/e2e/cross-browser.spec.ts --project=webkit
```

The helper uses task-local apt state/cache and clears the host post-update cleanup hooks, downloads packages only, extracts them under ignored `.local/cloud/cache`, and copies the libraries into the pinned Playwright WebKit bundle. It never installs system packages. The skip flag bypasses Playwright's host `ldconfig` precheck; count success only after the actual WebKit smoke passes. Do not use `snapshot.debian.org` unless it is allowlisted.

Historical evidence records a task that observed unrestricted outbound policy. In the newly launched NONNA-Development task on 2026-11-30, managed status reports revision 1 as current and outbound policy as restricted/enforced. A credential-free request to `registry.npmjs.org` returned 200; the proxy refused an unlisted `example.org` CONNECT with 403. The repository setup/start procedures above remain reusable and passed shell syntax and start-command checks in this task. Runtime status does not expose owner-only sharing or the exact published setup/start editor fields, so publisher-side confirmation remains outstanding. Preserve API-domain restrictions on Cloudflare and GitHub managed credentials.
