# PROJECT NONNA

Document version: 0.1.1

Application candidate: 0.1.0 (local checkpoint; unreleased)

Target milestone: 0.2.0

Premium contemporary Isan countryside hospitality website and future operating tools for NONNA. The immutable 0.1.0 specification set is preserved under `docs/baseline/0.1.0/`.

## Local development

Requirements: Node.js 24.22.3 and npm 11.19.1.

```sh
npm ci
npm run dev
```

The development website uses an English route at `/en/` and Thai at `/`. The Worker exposes `/healthz`, shared versioned API contracts and an allowlisted local media route. Selected private photography is imported to local R2 only by the validated `npm run media:import` command. Without the archive, the application remains buildable and its browser tests use manifest URLs without requiring private media.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run verify:baseline
npm run check
```

After importing the private archive locally, `NONNA_REQUIRE_LOCAL_MEDIA=true npm run test:e2e` also verifies that the real hero derivative loads. `npm run visual:capture` saves five viewport screenshots and one full-page capture under `.local/evidence/visual-review`; set `NONNA_SCREENSHOT_DIR` to choose another local output directory. This capture command requires local media and Playwright Chromium.

Read `AGENTS.md`, `TASKS.md`, `STATUS.md` and `docs/implementation/CODEX_CLOUD.md` before continuing work. Do not edit the frozen baseline, commit private photography or archives, deploy, or mutate remote Cloudflare resources. Commercial use of the selected images is sponsor-authorized, but restaurant-owner publication acceptance and factual business details remain pending.
