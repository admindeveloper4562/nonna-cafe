# Codex Cloud development

Use the owner-private NONNA-Development environment for `admindeveloper4562/nonna-cafe` and branch from `develop`. The repository pins Node in `.nvmrc` and npm in `package.json`. Use Python 3.12, SQLite support and Asia/Bangkok.

For the current integrated SHA, pull request, staging and next development task, read [`CURRENT_CHECKPOINT.md`](CURRENT_CHECKPOINT.md) before resuming.

## Persistent AI development toolkit

The Cloud setup command `bash scripts/cloud-setup.sh` and the lighter `bash scripts/codex-cloud-setup.sh` both invoke `scripts/setup-ai-tools.sh`. It installs the pinned context-mode npm package and Serena through uv/Python 3.13.5, then prefetches the pinned TypeScript, BasedPyright and Bash language servers. Run `bash scripts/verify-ai-tools.sh` to check the package versions, local MCP protocol, context-mode execution, and Serena symbol search.

Runtime dependencies and caches stay under ignored `.local/cloud/ai-tools/`; a clean task recreates them from the repository's pinned manifests and setup script without local-computer credentials. `.codex/config.toml` declares project-scoped stdio servers for trusted Codex CLI workspaces. The current hosted Codex tool inventory did not expose context-mode or Serena. Check the actual inventory in each task and use `.agents/skills/context-efficient/` and `.agents/skills/semantic-development/` as repository fallbacks unless the tools appear.

Owner-approved context-mode 2.2.4 Codex hooks are configured in `.codex/hooks.json` through `scripts/run-ai-hook.sh`; the wrapper strips inherited environment variables. Serena's separate hook executable is not registered. Codex project trust controls may need to approve the reviewed hook file in a fresh CLI environment. AI tools are not a production deploy prerequisite and do not alter Cloudflare resources.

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

If Vite reports another project process on port 5179, check whether the named PID is actually live. A stale/dead Vite lock was observed in the 2026-11-30 task; after confirming no server process remains, `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort --bypass-lock` started the app and returned HTTP 200. Stop that one-off verification server afterward. A Miniflare `Request.cf` fallback warning can occur under restricted egress without preventing the local page from serving.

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

On an image without `libGLESv2.so.2` and without system-package installation, `bash scripts/cloud-setup.sh` may install the browser bundles and then stop when Playwright launches WebKit. In that case, run `bash scripts/cloud-webkit-bundle-deps.sh`, verify the focused WebKit smoke above, then rerun setup with `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 bash scripts/cloud-setup.sh`. The second setup reuses the downloaded bundles, launches all three engines, verifies the frozen baseline, and seeds only local synthetic fixtures. This exact recovery path passed in this 2026-12-01 task: the focused WebKit smoke passed 1/1, all three engines launched, all 12 frozen baseline documents verified, and local D1 fixtures were seeded. The initial setup failure was specifically the host library check; no system packages were installed.

Historical evidence records a task that observed unrestricted outbound policy. In the newly launched NONNA-Development task on 2026-11-30, managed status reports revision 1 as current and outbound policy as restricted/enforced. A credential-free request to `registry.npmjs.org` returned 200; the proxy refused an unlisted `example.org` CONNECT with 403. Setup/preflight and the development start command were exercised; the one stale Vite lock was bypassed only after confirming its PID was defunct. The WebKit dependency workaround remains reproducible. Runtime status does not expose owner-only sharing or the exact published setup/start editor fields, so publisher-side confirmation remains outstanding. Preserve API-domain restrictions on Cloudflare and GitHub managed credentials.


In the newly launched NONNA-Development task on 2026-12-01, restricted/enforced outbound policy was rechecked without credentials: the allowlisted npm registry returned HTTP 200 and unlisted `example.org` was denied at CONNECT with HTTP 403. GitHub identity and Cloudflare authentication succeeded with values suppressed. Cloud environment status showed managed credentials available only to their configured API domains. Reusable setup/start commands and the pinned WebKit dependency workaround remain the supported iPad/Cloud path. Publisher-only private-sharing and exact editor-field confirmation are still open under CLOUD-001.

## 2026-12-02 current environment acceptance

The managed NONNA-Development environment status is connected/current and reports outbound mode restricted with enforcement active. A credential-free request to the allowlisted npm registry returned HTTP 200; a harmless request to unlisted example.org was denied during proxy CONNECT with HTTP 403. GitHub identity and Cloudflare Wrangler authentication succeeded with their output suppressed. No credentials were transmitted with the network probes or printed.

The current integrated application checkpoint is develop 34152edb95838988a45d77daac8d5d8f9160ee48. Staging run 46779508896 verified exact PR provenance, reported no migrations pending and passed the health-only smoke on https://staging-nonna.admin-developer4562.workers.dev. Production was untouched. The smoke asserts /healthz HTTP 200 and HTTP 404 for /, /admin/, /staff/, /api/v1/auth and /api/v1/admin.

Do not rerun the historical clean-checkout qualification just because a new task starts. Follow scripts/cloud-setup.sh, scripts/cloud-preflight.sh and npm run dev when environment setup or onboarding requires them. For WebKit on an image without root/system packages, use the reproducible scripts/cloud-webkit-bundle-deps.sh recovery path above.

Publisher-only confirmation of owner-private sharing and the exact published setup/start editor fields remains open under CLOUD-001. The current agent tool inventory exposed no native context-mode or Serena MCP tools; use the repository fallback skills unless a later task actually exposes those tools. Package declarations and hook configuration do not prove that hosted tools or lifecycle hooks ran.


## 2026-12-03 post-PC continuation

Live develop is bed393b3346aa5afa9226fd3c206c725457c4eaf, tree 72b7c6e6972d9db6418e85008f4d4b95cc06be0b. PR #53 exact head 95c57250d924ce661e0e2dcc47ddaf472a9d57e9 is integrated with the same tree; engineering run 46971570966 and frozen-spec run 46971570959 passed. The integrated staging workflow 46973219445 passed provenance, named health-only Preview deployment and smoke. Migration 0078 is on staging; the latest workflow reported no migration pending. Production is untouched.

When resuming, fetch develop, read CURRENT_CHECKPOINT.md and FINAL_ENGINEERING_STATUS.md, then create a fresh feature branch. Keep synthetic development authentication local-only. The next task is protected non-local owner/manager authentication behind explicit disabled-by-default activation, with strict environment/data isolation; do not expose the application before applicable security review and owner activation.

The remote workflow verified /healthz status ok and 404 responses for /, /admin/, /staff/, /api/v1/auth, and /api/v1/admin. This task's direct proxy request to the Preview host was blocked with 403, so use the GitHub staging workflow as the current remote smoke evidence. No app preview has been opened from this task.

Publisher-only owner-private sharing and exact published setup/start editor confirmation remain pending under CLOUD-001. Current Codex tool inventory exposed no native context-mode or Serena MCP tools; use repository fallback skills unless a later task actually exposes those tools. Package installation/configuration does not prove hosted tool availability or lifecycle-hook execution.
