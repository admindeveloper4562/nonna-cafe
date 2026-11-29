# Codex Cloud acceptance

Document version: 0.2.0
Updated: 2026-11-29
CLOUD-001: in progress

| Evidence area | Result |
| --- | --- |
| Repository | A fresh single-branch clone of GitHub `develop` matched `b7067a03b6e31d7aa54555d2cb60d87b135643ba`. PR #1 was merged. |
| Cloud runtime | The active saved-configuration task ran Node 24.22.3, npm 11.19.1, Python 3.12.14, Wrangler 4.168.0 and Workerd 2026-11-23 in Asia/Bangkok. Task-local XDG cache, config and Wrangler logging paths were writable. |
| Cloud test run | The fresh checkout passed locked install, the 12 frozen baseline files, both manifest checks, lint, Worker types, TypeScript, 56 unit tests, all 35 Playwright tests and the application build. Playwright exercised the public, admin and staff routes and synthetic privacy flow through the local Worker. |
| Browser host | Chromium 159, Firefox 159 and WebKit 27.2 downloaded. After the initial WebKit dependency failure, Debian packages were extracted into the task workspace and the missing libraries added to the WebKit bundle cache. The runtime user lacked root access. Playwright's host-library precheck uses the system linker cache, so the repaired run bypassed that precheck only. WebKit actually launched, rendered and passed its test. Use an image with the system packages installed for repeatable acceptance. |
| Cloud synthetic recovery | The same checkout verified D1 integrity, 23 applied migrations and byte-for-byte restoration of four local R2 objects. The setup branch also completed two consecutive synthetic seed runs. |
| Local staging smoke | The proposed Preview worker returned HTTP 200 for `GET /healthz` after local migrations with synthetic bindings. It returned HTTP 404 for public, staff, admin, authentication and non-GET probe requests. |
| Hosted CI | Engineering 46251452133 and frozen-baseline 46251452109 passed on the merged `develop` SHA above. The staging workflow is proposed on the feature branch and can run only on an eligible `develop` push. |
| Cloudflare | Account-scoped requests authenticated and confirmed the intended D1 and R2 resources. Wrangler D1 listing also succeeded with the domain-scoped managed secret. Worker `nonna` and its staged Preview await deployment from the reviewed workflow. |
| Publication | Runtime tooling confirmed an active saved configuration. It reported unrestricted egress and did not show the saved display name, visibility, setup/start text or publishing controls. |
| Physical iPad | Awaiting hands-on qualification. Browser-engine coverage and viewport simulation establish only cloud browser evidence. |

See the [current checkpoint](../handover/CURRENT_CHECKPOINT.md) and [browser-only handover](../handover/IPAD_OPERATIONS.md). Confirm the intended published configuration and allowlisted outbound policy before closing CLOUD-001. Keep staging deployment, full application security, privacy policy, physical iPad and production approval evidence separate.
