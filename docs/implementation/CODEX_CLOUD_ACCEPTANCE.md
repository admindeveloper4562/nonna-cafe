# Codex Cloud acceptance

Document version: 0.2.1
Updated: 2026-11-29
CLOUD-001: in progress

| Evidence area | Result |
| --- | --- |
| Repository | PR #2 and PR #3 are merged into `develop`, now `4df8f93bcb091b990b8d466ea84380cb3b55031f`. PR #3 updated head `d90da5c58136c5113d7fad2effb7296c3db7f102` passed exact-head hosted checks before merge. |
| Runtime and reusable setup | Runtime was Node 24.22.3 and npm 11.19.1. PR #2's clean-checkout install, 56 unit/35 Playwright checks, build and recovery evidence remain preserved. The published owner-private setup/start editor values are not visible to this task and still need direct inspection. |
| Network policy | Allowed `registry.npmjs.org` returned HTTP 200. Harmless unlisted `example.org` was denied by the outbound proxy with HTTP 403. Neither request carried credentials. |
| Authentication | GitHub `/user` identity returned HTTP 200 for `admindeveloper4562`. Cloudflare account-scoped Worker, D1 and R2 reads returned HTTP 200. Generic Cloudflare token verification returned 401, but the intended account-scoped reads succeeded. No credential values printed. |
| Browser host | Pinned Chromium 159, Firefox 159 and WebKit 27.2 were installed under writable task-local `PLAYWRIGHT_BROWSERS_PATH`. Focused Chromium privacy E2E passed after this install. WebKit launch is still blocked by missing host shared libraries (`libgtk-4`, `libgraphene`, `libharfbuzz-icu`, `libmanette`, `libhyphen`, `libGLESv2`). The prior successful extracted-library workaround remains in the earlier evidence, but it was not reproduced in this task. |
| Preserved qualification | Prior clean checkout passed 56 unit tests, 35 Playwright tests (33 Chromium, one Firefox, one WebKit), 23 migrations and byte-for-byte restore of four R2 objects, lint, TypeScript and production build. The full suite was not repeated here. |
| Hosted CI | PR #2 merge: engineering quality/recovery 46269300037 and baseline 46269300006 passed. PR #3 exact updated head passed quality and baseline on push and PR (46269584125, 46269584173, 46269579351, 46269579362), then merged to develop. |
| Staging Preview | Staging qualification passed. Deploy-preview stopped before D1 migrations/deployment because GitHub's `staging` Environment yielded empty `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. No remote mutation, Worker creation or Preview URL occurred. See BLK-017. |
| Publication | The active task verified network allow/deny behavior but cannot inspect the environment editor's owner-private visibility, published version or exact setup/start configuration. |
| RMS synchronization | No local Codex integration branch or PR containing migrations 0024–0034 was visible among the fetched GitHub branches/PRs. The remote registry has 71 task IDs. Wait for the actual implementation source, then review and reconcile it; do not create duplicate RMS migrations. |
| Physical iPad | Awaiting hands-on qualification. Browser-engine and viewport results are not physical-device evidence. |

CLOUD-001 remains open until the owner-private environment publication/setup details are verified, GitHub staging secrets are available under the expected names, and the actual isolated Preview URL passes health/404 smoke checks. Full RMS application staging security, privacy policy activation, physical iPad and production approval remain separate gates.
