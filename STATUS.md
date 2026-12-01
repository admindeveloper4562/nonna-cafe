# Project status

Document version: 0.2.66
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Canonical `develop`: `04033041eb380aa7ab4d7e8e3872ccf35e33dfc7`; PRs #1–#28 and #32 are merged. PR #32 exact engineering/frozen checks passed and staging run `46740986652` passed provenance and health-only smoke.
- PR #29 (`feature/KDS-001-partial-readiness`) is the consolidated acceptance candidate refreshed to develop `0403304`. It includes KDS partial readiness and manager-acknowledged delay, RMS-01 approved-leave access, DINE active-session merge rejection, FUL carrier-field exclusion and SERV configured priced-water regressions. Focused tests passed per slice; exact combined hosted qualification is pending.
- Staging Preview `https://staging-nonna.admin-developer4562.workers.dev` remains `/healthz` 200 and application routes 404. Staging is through migration 0060. Production is untouched.

## Acceptance and qualification

- Registry 0.2.64: 98 tasks — 75 complete, 22 in progress, 1 not started (76.5%). PR #29 adds focused evidence for KDS, RMS-01, DINE, SERV and FUL but does not close these broader tasks.
- The optimized CI runs candidate validation, static/unit/build and three isolated E2E groups concurrently, with a stable required `quality` aggregator and separate frozen-spec check. PR #32 engineering wall time was 971s (16m11s), summed runner time approximately 26.18 minutes. Browser-cache state and quota accounting were unavailable; no additional billing was activated.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. It was not repeated.

## Open gates

- CLOUD-001 awaits publisher-only confirmation of owner-private visibility and exact published setup/start fields. Hosted context-mode/Serena tools and hosted hook event traces are unavailable; repository fallbacks remain in use.
- TABLE-001 reserved-table assignment, RMS-01/CFG-001/CFG-002, financial, integrated workflow and privacy acceptance remain partial. Existing service requests, private events, billing, evidence, LINE, service-day and reconciliation code must be assessed against criteria rather than described as absent.
- Owner/legal privacy approval, actual restaurant settings, physical iPad acceptance, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.

## Exact next task

Run exact full engineering and frozen-spec qualification for the refreshed PR #29 head. If it passes, prove exact head/base/tree provenance, integrate with merge history preserved, and verify guarded staging provenance and health-only smoke. Then continue remaining RMS acceptance; keep Preview health-only and production prohibited.
