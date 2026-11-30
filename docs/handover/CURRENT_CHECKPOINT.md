# Current project checkpoint

Updated: 2026-11-30

## Authority and repository

- Repository: `admindeveloper4562/nonna-cafe`.
- Local Codex is the active implementation authority by the owner's latest direction. Codex Cloud is paused as a preserved standby environment; do not start new Cloud implementation.
- GitHub `develop` is the canonical integrated branch at `0519c05ef0c59044954d520c6199b33ac61e0ca2`; PRs #1–#9 are merged.
- Current cloud handover task: CFG-001/CFG-002 business-profile readiness on `feature/CFG-001-opening-hours-readiness`, based on the latest develop above. Source head: `45219835d19a4894460910ac16707d8f1d614641`. PR #10 is being prepared; exact-head CI remains pending publication.
- Registry version: 0.2.37. Counts: 97 unique tasks, 71 complete, 14 in progress, 12 not started. Application 0.1.0 remains unreleased; specification 0.2.0 is effective; target milestone 0.10.0 is not qualified.

## Current implementation

- Commit `02a12330b979f6f53469abed7ef8ba9bdb4282c2` makes business-identity readiness require a profile name and explicit open/closed values for all seven weekdays. Unknown weekdays remain unknown; no real hours are fabricated.
- Commit `45219835d19a4894460910ac16707d8f1d614641` adds owner-only, revision-scoped verification for a complete latest business-profile draft. Incomplete/stale revisions reject; repeat requests are idempotent; existing audit storage persists the verification timestamp; published verified revisions retain it.
- The implementation reuses existing settings revisions, contracts and `audit_events`; it adds no migration, provider credential or actual restaurant fact.
- EMP-002's protected synthetic employee PIN lifecycle is already complete on develop and staging. Stable role-prefixed IDs, atomic allocation/history, owner/manager scoping, employment lifecycle, PIN cooldown, three-session cap, expiry and revocation exist. RMS-01 remains in progress because broader milestone acceptance and production security/MFA gates remain.
- CFG-001 and CFG-002 remain partial. The revisioned settings foundation, station labels, 15-category readiness, source-backed reservation policy, preparation-station verification and current profile verification are present; other configuration categories and full iPad acceptance remain.

## Verification and cloud infrastructure

- Current candidate focused checks passed: `npm run typecheck`; targeted ESLint; `npx vitest run tests/unit/configuration-readiness.test.ts` (1 test); `env -u CI npx playwright test --project=chromium tests/e2e/settings.spec.ts` (1 Chromium test); `npm run verify:specifications`; and `npm run build`. Full qualification was not repeated.
- PR #9 exact-head engineering/frozen checks `46335882581`/`46335882578` passed; post-merge run `46337179907` passed quality, synthetic recovery, staging qualification and deployment. Staging used the existing Worker `nonna`, health-only Preview `staging`, existing staging D1/R2 bindings, and migrations 0001–0035; none were pending.
- Preview URL: `https://staging-nonna.admin-developer4562.workers.dev`. The hosted smoke returned `GET /healthz` HTTP 200 and HTTP 404 for application routes. Production resources remain untouched.
- Historical clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-for-byte R2 restores, lint, TypeScript and build. PR #9's newer hosted qualification passed 65 unit and 46 Playwright tests and synthetic recovery for 35 migrations, eight hashed backups and four R2 objects.
- Fresh cloud network checks: allowed `registry.npmjs.org` returned HTTP 200; unlisted `example.org` was rejected during proxy CONNECT with HTTP 403, without credentials. GitHub identity and project Wrangler authentication passed without credential output. The owner reports private visibility; runtime tools cannot inspect exact published setup/start editor values.
- CLOUD-001 remains open for exact published setup/start values. The Cloud environment, network settings, credentials, scripts and infrastructure remain available as standby.

## Blockers and local continuation

- Do not change production or expose the restaurant application through the health-only staging Preview.
- Exact owner/publisher setup/start values remain outstanding for CLOUD-001; this does not block local development.
- Independent staging security, owner/legal privacy approval, privileged MFA, provider-native recovery and physical iPad acceptance remain separate gates.
- Exact next local task after PR #10 integration: CFG-001/CFG-002 — connect `zones-tables-dining` readiness to existing synthetic zone/table sources. Dependencies: effective specification 0.2.0 and existing CFG-001 configuration foundation. Expected acceptance: reuse current persisted zone/table schema and authorization, preserve unknown business facts, add focused readiness/API/UI coverage, keep provider secrets out of clients and retain health-only staging.
