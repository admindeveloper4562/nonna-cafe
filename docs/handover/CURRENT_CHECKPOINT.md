# Current checkpoint

Document version: 0.2.1
Updated: 2026-11-29

## Integrated develop state

GitHub `develop` is `daa16f8f99abd68d42791b0ea27f4adb8ad97d82` (PR #5 merge of `feature/RMS-local-cloud-integration`). PR #2 merged as `f9547f6143112c5425b993758506324b5a6bddb6`; PR #3 merged as `4df8f93bcb091b990b8d466ea84380cb3b55031f`; PR #5 merged as `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. RMS PR #5 preserved the cloud/privacy changes and added sanitized spec v0.2.0, migrations 0024–0034, synthetic fixtures and employee/settings/restaurant-operations implementation slices.

PR #5 exact-head quality and baseline checks passed (runs 46276079173/46276079201 and 46276039622/46276039692). On merge commit `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`, quality run 46276632626 and baseline run 46276632544 passed. Staging qualification passed, but deploy-preview failed before migration or deployment. Its failed step was “Apply staging migrations and deploy the smoke Preview”; the smoke step was skipped. Earlier failure evidence shows the guarded job received empty Cloudflare token/account values. No deployment or mutation occurred.

## Environment and cloud evidence

The managed environment status is current for the active revision and reports restricted network mode as enforced. Its allowlist includes `registry.npmjs.org`, `api.github.com`, `api.cloudflare.com`, browser download hosts and `deb.debian.org`; task-bound `GH_TOKEN` and `CLOUDFLARE_API_TOKEN` are ready with API-domain restrictions, and `CLOUDFLARE_ACCOUNT_ID` is ready. Direct tests: allowlisted npm registry HTTP 200; harmless unlisted `example.org` denied HTTP 403; GitHub identity and scoped Cloudflare resource reads succeeded without printing credentials. The environment editor does not expose owner-only sharing or exact published setup/start commands to this task.

GitHub environment metadata confirms staging deployment branches are restricted to `develop`; production to `main`, with a required-reviewer rule. Secret/variable metadata read access is denied, and staging deployment receives empty Cloudflare values. Read-only Cloudflare checks find no Worker named `nonna`; existing databases and six NONNA buckets remain available. Read-only `wrangler d1 migrations list nonna-db-staging --remote` reports all migrations 0001–0034 pending. No Preview URL exists; no production resource was touched.

Repository setup/start guidance is documented (`bash scripts/cloud-setup.sh`, `bash scripts/cloud-maintenance.sh`, `bash scripts/cloud-preflight.sh`, `bash scripts/cloud-seed.sh`, `bash scripts/cloud-verify.sh`, `npm run dev`). These commands are reusable in Git, but direct confirmation that identical commands are in the owner-private published environment remains open.

## RMS-01/RMS-02 progress

The source checkpoint was `8f544dfd6c4a2e9c98e7a5ebd53e1c7f00325330`; its local integration composite `86ab2943094c3bbc28ef2748836178c4e62b76d8` passed `npm run check` (60 unit tests, 43 Playwright tests and production build), specification/baseline verification and synthetic recovery with 34 migrations, 8 backup checksums and 4 synthetic R2 objects. A disposable SQLite compatibility upgrade 0023–0034 also passed; it is not D1-specific evidence. These local results are preserved and were not repeated in this task.

RMS-01 is partially implemented: employee roster, S/R/C/M/O stable display IDs/history and scoped manager/owner operations exist. The approved protected enrollment/PIN lifecycle remains. RMS-02 is partially implemented: versioned settings and manager edit/owner approval exist, but the complete central operational configuration categories, persisted readiness states and masked provider setup remain. No 0.10.0 milestone is claimed qualified.

## Current task qualification

Previous clean-checkout evidence remains preserved: 56 unit tests; 35 Playwright tests (33 Chromium, one Firefox, one WebKit); 23-migration recovery; four R2 objects restored byte-for-byte; lint, TypeScript and build. The full suite was not repeated. The WebKit workaround is now reproducible via `scripts/cloud-webkit-bundle-deps.sh`: Debian 13 libraries were downloaded from allowlisted `deb.debian.org` into ignored task-local directories, copied into the pinned WebKit bundle, and `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1 npx playwright test tests/e2e/cross-browser.spec.ts --project=webkit --reporter=line` passed (1 test, 32.7 seconds). The full suite was not repeated. The system-configured `snapshot.debian.org` source was denied HTTP 403; the helper uses the already allowed Debian mirror.

## Exact next task

Continue `EMP-002` from current `develop`: implement approved synthetic employee enrollment and PIN lifecycle, including five-attempt/five-minute lockout, three-session cap, 30-minute inactivity, 12-hour maximum, access-change revocation and protected dev-only exposure. Then implement full `CFG-001/CFG-002` central iPad settings categories/readiness and masked provider configuration. Continue dependency-ready local work while CLOUD-001 remains open. Do not recreate migrations 0024–0034 or change production resources.

See [local/cloud synchronization](LOCAL_CLOUD_SYNC.md), [task registry](../implementation/tasks.json), [migration inventory](../implementation/MIGRATIONS.md), [verification evidence](../implementation/EVIDENCE.md) and [blockers](../implementation/BLOCKERS.md).
