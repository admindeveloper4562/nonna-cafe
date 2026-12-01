# Project status

Document version: 0.2.70
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Target: 0.18.0 engineering candidate; not qualified

## Repository and integration

- Canonical `develop`: `fc51098704b6530f34c50389738fc6fe34269b82`; PRs #1–#35 are merged. PR #35 head `ebd8d6da73e02d9bbbd5e23dca1dffea160e0b82` passed engineering run `46755594197` and frozen-spec run `46755594134`; merge tree `394802abc008631a7d236ea1fd4b911d9c8107f5` matches the candidate tree.
- Post-merge staging run `46757145508` passed provenance, deployed the existing `nonna` health-only Preview and passed the immutable smoke check at `https://staging-nonna.admin-developer4562.workers.dev`: `/healthz` HTTP 200; application routes HTTP 404. No migration was added; production was untouched.
- Branch `feature/CFG-001-brand-readiness` is published at source commit `af79e6c3c0260c1e11a0cf902f03784275b62025`, based on this develop. It derives brand/media/website readiness from existing published Thai CMS pages and labels the status as synthetic configuration, not owner acceptance. TypeScript, targeted ESLint, diff check, and focused Chromium passed (1/1 in 48.3s). Exact hosted checks are pending; no migration was added.

## Acceptance and verification

- Registry 0.2.70: 98 tasks — 81 complete, 16 in progress, 1 not started (82.7%). PR #35 completed the clock-controlled cleaning-poll regression and reconciled CLEAN-001's declared synthetic acceptance. RMS-01 stable IDs, role capabilities, PIN enrollment/expiry, employment lifecycle and server-side revocation acceptance is complete on develop. CFG-001/CFG-002, LINE-001 and broader RMS acceptance remain in progress.
- PR #34's full remote run passed candidate validation, static/unit/build, all three E2E groups, recovery and the required `quality` aggregation. It took 351 seconds wall time and about 16.77 summed runner-minutes; PR #32 previously took 971 seconds and about 26.18 runner-minutes. Cache hit/miss details and Actions quota accounting were unavailable; no additional billing was activated.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. This suite was not repeated locally. New focused local checks were the cleaning regression and one settings-readiness Chromium test; typecheck and targeted lint also passed for the current configuration candidate.

## Open gates

- CLOUD-001 awaits publisher-only confirmation of owner-private visibility and exact published setup/start fields. Context-mode/Serena hosted tools and hook traces remain unavailable; repository fallbacks are used.
- RMS-01 synthetic engineering acceptance is complete; privileged MFA, residual-risk review and production employee authentication remain external gates. CFG-001/CFG-002, TABLE-001, operational, financial and integrated RMS acceptance remain partial. Owner/legal privacy approval, actual restaurant configuration, physical iPad acceptance, independent security review, provider-native recovery and production approval remain separate gates.
- Staging stays health-only; do not expose application routes, apply unqualified migrations or touch production.

## Exact next task

Finish exact-head qualification and integration of `feature/CFG-001-brand-readiness`. Then continue CFG-001/CFG-002 by adding the next source-backed iPad CMS readiness slice through existing revisioned settings, keeping unsupplied business facts unset.
