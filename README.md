# PROJECT NONNA

Document version: 0.1.3

Application candidate: 0.1.0 (local checkpoint; unreleased)

Specification baseline: 0.2.0 (sanitized; immutable)
Target milestone: 0.10.0

Premium contemporary Isan countryside hospitality website and restaurant management platform for NONNA. Specification `0.1.0` remains immutable under `docs/baseline/0.1.0/`; the sanitized effective specification `0.2.0` is under `docs/baseline/0.2.0/`. The protected business configuration remains in its source of record and is not mirrored into this public repository.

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
npm run verify:specifications
npm run check
```

After importing the private archive locally, `NONNA_REQUIRE_LOCAL_MEDIA=true npm run test:e2e` also verifies that the real hero derivative loads. `npm run visual:capture` saves five viewport screenshots and one full-page capture under `.local/evidence/visual-review`; set `NONNA_SCREENSHOT_DIR` to choose another local output directory. This capture command requires local media and Playwright Chromium.

Read `AGENTS.md`, `TASKS.md`, `STATUS.md`, `docs/implementation/tasks.json` and `docs/implementation/CODEX_CLOUD.md` before continuing work. Use the precedence in `docs/baseline/0.2.0/01-GOVERNANCE.md`. Keep ordinary restaurant configuration in the iPad CMS; leave unknown business values unset. Do not edit either frozen specification directory, commit private photography or archives, deploy production, or mutate remote production resources. Commercial use of selected images is sponsor-authorized, but restaurant-owner publication acceptance and factual business details remain separate gates.

For cross-environment continuation, read `docs/handover/CURRENT_CHECKPOINT.md` and `docs/handover/LOCAL_CLOUD_SYNC.md` before claiming a task. GitHub `develop` is the integrated source of truth; the current RMS synchronization checkpoint must complete its PR workflow before overlapping implementation resumes.
