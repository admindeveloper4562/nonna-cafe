# Project status

Document version: 0.2.68
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Canonical `develop`: `1179251afabb460879ef185198d288d83ede856b`; PRs #1–#33 are merged. PR #29 exact head `49c8382d12fe5f159ccc016dae45db3ce304d3ea` passed engineering run `46743421089` and frozen-spec run `46743421262`; merge tree `5f70280ba7677a0f00aeaaaf8f746d611288862e` matches the qualified candidate.
- PR #29 consolidated the KDS partial-readiness/delay, RMS-01 approved-leave, DINE active-session merge, FUL carrier privacy and SERV priced-water regressions. Staging run `46745373591` passed exact provenance, Preview deploy and smoke on the existing Worker `nonna`; Preview URL is `https://staging-nonna.admin-developer4562.workers.dev`. Workflow smoke checks `/healthz` 200 and application routes 404. No migration was added; staging remains through 0060. Production is untouched.
- CLEAN-001 PR #34 is open as a draft on `feature/CLEAN-001-departure-notification`, based on `1179251afabb460879ef185198d288d83ede856b`. Its initial source commit `709efc4117cb2c21d4a3179bf703c8e263ead14a` passed focused Chromium 1/1 (41.5s); frozen-spec check `46748631421` passed. Draft engineering run `46748632040` correctly rejected qualification and skipped full checks. A direct Preview probe was denied by the restricted-egress CONNECT proxy (HTTP 403); the successful hosted smoke is the endpoint evidence.

## Acceptance and qualification

- Registry 0.2.68: 98 tasks — 75 complete, 22 in progress, 1 not started (76.5%). PR #29's regressions are integrated; the affected broader acceptance tasks remain in progress.
- The optimized CI runs candidate validation, static/unit/build and three isolated E2E groups concurrently, with a stable required `quality` aggregator and separate frozen-spec check. PR #29 engineering finished in 423s (7m03s), using about 15.08 runner-minutes; PR #32 took 971s (16m11s) and about 26.18 runner-minutes. Cache hit/miss state and Actions quota accounting were unavailable; no additional billing was activated.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. It was not repeated.

## Open gates

- CLOUD-001 awaits publisher-only confirmation of owner-private visibility and exact published setup/start fields. Hosted context-mode/Serena tools and hosted hook event traces are unavailable; repository fallbacks remain in use.
- TABLE-001 reserved-table assignment, RMS-01/CFG-001/CFG-002, financial, integrated workflow and privacy acceptance remain partial. Existing service requests, private events, billing, evidence, LINE, service-day and reconciliation code must be assessed against criteria rather than described as absent.
- Owner/legal privacy approval, actual restaurant settings, physical iPad acceptance, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.

## Exact next task

Finalize PR #34's checkpoint metadata, mark it ready, and qualify its exact updated head with engineering and frozen-spec checks. Merge only after required checks pass; verify exact candidate tree and guarded staging provenance. Continue remaining RMS acceptance packages; keep Preview health-only and production prohibited.
