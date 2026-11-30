# Current checkpoint

Updated: 2026-11-30

## Repository and integration

- Repository: `admindeveloper4562/nonna-cafe`; Codex Cloud is the sole active implementation environment. The local Codex CLI is retired.
- Latest integrated `develop`: `7f865982b86cc63889f5dd6fe077c52c1a046776`; PRs #1–#6 are merged. Develop engineering run `46321830821` and frozen-spec run `46321830822` passed.
- Active branch: `feature/CFG-001-central-settings`, based on `7f865982b86cc63889f5dd6fe077c52c1a046776`. PR #7 is open with exact-head CI pending. Implementation source checkpoint: `263abc771d51d6628761741051f7ec649b2c5b80`; docs follow as separate commits on the branch.
- Registry: 0.2.32; 97 unique tasks, 71 complete, 14 in progress, 12 not started. EMP-002 is complete after hosted integration and staging migration 0035. RMS-01 and CFG-001/CFG-002 remain in progress; milestone 0.10.0 is not qualified.

## Current CFG implementation

- Reuses `settings_revisions`; no migration was added. Managers can draft Thai/English food and beverage station labels with optimistic revisions and audit events. Only the owner can approve and publish. The synthetic staff queues display published labels.
- The admin Settings view presents all 15 v0.2.0 configuration readiness categories. It derives current states from persisted effective published revisions for the connected categories; a newer draft does not replace a published status. Other categories remain missing until their source workflows are connected.
- Resend and LINE are described as not integrated with the app and link to their official setup pages. No provider credential field or value is returned. Business facts remain unset unless entered as synthetic development data.
- This is a focused architecture slice, not full CFG-001/CFG-002 completion. Verified evidence workflows and the remaining editable categories are still open.

## Cloud acceptance and staging

- Current environment status: connected/current with outbound policy `restricted`/`enforced`. Allowed `registry.npmjs.org` returned HTTP 200; harmless unlisted `example.org` was denied by proxy CONNECT with HTTP 403. GitHub identity and scoped Cloudflare D1/R2 inventory reads succeeded without printing credential values.
- `bash scripts/cloud-preflight.sh` passed. The first `cloud-setup.sh` run identified missing host `libGLESv2.so.2`; after the task-local bundle helper and focused WebKit smoke passed, `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 bash scripts/cloud-setup.sh` completed, launched Chromium 159.0.8154.6, Firefox 159.0 and WebKit 27.2, verified the frozen baseline and seeded local synthetic fixtures. No system packages were installed. Vite's first start attempt found a stale project lock tied to a defunct PID; after confirming it was not live, the documented start command with `--bypass-lock` served HTTP 200 at `127.0.0.1:5173`.
- PR #6's post-merge staging job on develop passed the secret guard, migration/deploy step and immutable health 200/application 404 smoke. The stable Preview URL is `https://staging-nonna.admin-developer4562.workers.dev`. Direct `workers.dev` requests from this task are blocked by the task's restricted egress, so the successful GitHub workflow smoke is the remote endpoint evidence.
- A fresh read-only Wrangler migration listing reports no pending migrations after 0035: staging has migrations 0001–0035 applied. The existing `nonna` Worker remains health-only with the existing staging D1/R2 resources. No production resource was modified and no duplicate or paid resource was created.
- CLOUD-001 remains open only for publisher-side confirmation of owner-private environment visibility and exact published setup/start editor values. This external confirmation does not block dependency-ready CFG work.

## Actual checks for the CFG source checkpoint

- `npm run typecheck` passed.
- Targeted ESLint passed for the changed TypeScript files.
- `npx vitest run tests/unit/configuration-readiness.test.ts`: 1 test passed.
- `NO_COLOR=1 npx playwright test --config=.local/cache/playwright-settings-system.config.mjs tests/e2e/settings.spec.ts`: 1 Chromium workflow passed. It covers manager draft/owner approval and publication, persisted readiness, secret-free provider status, staff labels, iPad portrait and landscape viewport simulations, and horizontal overflow.
- `npm run build` passed. The setup/preflight and local dev start also passed as described above.
- `scripts/cloud-webkit-bundle-deps.sh` completed without installing system packages; `PLAYWRIGHT_BROWSERS_PATH="$PWD/.local/cloud/cache/ms-playwright" PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 npx playwright test tests/e2e/cross-browser.spec.ts --project=webkit` passed (1 test, 34.9 seconds).
- No full suite was repeated. Historical clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte restored R2 objects, lint, TypeScript and application build. The later hosted RMS checkpoint passed 60 unit and 46 Playwright tests; PR #6's develop merge checks passed.

## Exact next development task

Continue CFG-001 by connecting the next dependency-ready ordinary settings category to the existing revision model, retaining owner approval, optimistic concurrency, audit, Thai-first iPad layout and unset unknown facts. Continue CFG-002 by adding persisted verification evidence and source-backed readiness for connected categories. Keep all development values synthetic and all app routes inaccessible outside the synthetic development environment. Do not wait for CLOUD-001 publisher confirmation or expose the complete restaurant application publicly. Production deployment remains prohibited without explicit owner approval.
