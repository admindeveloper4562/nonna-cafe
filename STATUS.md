# Project status

Document version: 0.2.65
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Canonical `develop`: `28fdff0718783c308198ad32a0006f5a90d53d1d`; PRs #1–#28 are merged.
- PR #28 head `b7ed8a9e3c446b63684d76ace8abb4f1771b1f97` passed engineering run `46729700712` and frozen-spec run `46729700723`. Merge `28fdff0` has the qualified tree `e22e080ced666c35609d3cac66679920dc7fce91`. Staging run `46731481717` passed exact provenance, deployment and health-only smoke.
- PR #29 (`feature/KDS-001-partial-readiness`) is open at `6b18ac8d7e066154f5149e8ca7e9c71b176ec184`, based on current develop. Its focused Chromium test passed 1/1 in 46.7s; exact hosted qualification is pending.
- Staging Preview `https://staging-nonna.admin-developer4562.workers.dev` remains `/healthz` 200 and application routes 404. Staging is through migration 0060. Production is untouched.

## Acceptance and qualification

- Registry 0.2.63: 98 tasks — 75 complete, 22 in progress, 1 not started (76.5%). PR #28 adds integrated QR/DINE/SERV acceptance evidence; DINE-001, SERV-001 and FUL-001 remain open only for explicit residual checks recorded in the registry. KDS-001 remains in progress.
- The optimized CI currently runs candidate validation, static/unit/build and three isolated E2E groups concurrently, with a stable required `quality` aggregator and separate frozen-spec check. PR #28 engineering wall time was 439s (7m19s), estimated 17.27 runner-minutes. Cache state and quota accounting were unavailable; no additional billing was activated.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. It was not repeated.

## Open gates

- CLOUD-001 awaits publisher-only confirmation of owner-private visibility and exact published setup/start fields. Hosted context-mode/Serena tools and hosted hook event traces are unavailable; repository fallbacks remain in use.
- TABLE-001 reserved-table assignment, RMS-01/CFG-001/CFG-002, financial, integrated workflow and privacy acceptance remain partial. Existing service requests, private events, billing, evidence, LINE, service-day and reconciliation code must be assessed against criteria rather than described as absent.
- Owner/legal privacy approval, actual restaurant settings, physical iPad acceptance, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.

## Exact next task

Run exact full engineering and frozen-spec qualification for PR #29. If it passes, integrate and verify staging; then continue the explicit DINE active-session merge, SERV priced-water and FUL financial-projection checks; keep Preview health-only and production prohibited.
