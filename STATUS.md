# Project status

Document version: 0.2.69
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Target: 0.18.0 engineering candidate; not qualified

## Repository and integration

- Canonical `develop`: `4fded8847fac04354a46912391f2ee0ef1b6ed69`; PRs #1–#34 are merged. PR #34 head `014ae14f18e2037116d4f0a17fec6c306f338f77`, base `1179251afabb460879ef185198d288d83ede856b`, and tested tree `c3ea54ff98a706c56926efeca54da7613180fd7a` passed engineering run `46750081567` and frozen-spec run `46750081904`. The merge tree is identical.
- Staging run `46751476082` verified exact provenance and passed the health-only Preview smoke on the existing Worker `nonna`: `https://staging-nonna.admin-developer4562.workers.dev`. `/healthz` returned HTTP 200 and application routes returned HTTP 404. No migration was added; production was untouched.
- The follow-up branch `feature/RMS-acceptance-reconcile` adds a Playwright-clock regression for the existing 30-second cleaning queue poll and reconciles task evidence. Focused Chromium passed 1/1 in 42.1s; exact hosted checks are pending. No application source or migration changes are in this branch.

## Acceptance and verification

- Registry 0.2.69: 98 tasks — 79 complete, 18 in progress, 1 not started (80.6%). PRIV-001, DINE-001, QR-001 and SERV-001 now reflect their integrated synthetic acceptance. CLEAN-001 remains open until the updated polling test qualifies remotely; LINE-001 remains open because external delivery has no approved provider adapter.
- PR #34's full remote run passed candidate validation, static/unit/build, all three E2E groups, recovery and the required `quality` aggregation. It took 351 seconds wall time and about 16.77 summed runner-minutes; PR #32 previously took 971 seconds and about 26.18 runner-minutes. Cache hit/miss details and Actions quota accounting were unavailable; no additional billing was activated.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. This suite was not repeated locally. The only new local test run was the focused cleaning regression.

## Open gates

- CLOUD-001 awaits publisher-only confirmation of owner-private visibility and exact published setup/start fields. Context-mode/Serena hosted tools and hook traces remain unavailable; repository fallbacks are used.
- RMS-01, CFG-001/CFG-002, TABLE-001, operational, financial and integrated RMS acceptance remain partial. Owner/legal privacy approval, actual restaurant configuration, physical iPad acceptance, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.
- Staging stays health-only; do not expose application routes, apply unqualified migrations or touch production.

## Exact next task

After the cleaning-test candidate is remotely qualified and merged, inspect current `develop` and close the remaining RMS-01 role-capability, employment lifecycle and session-revocation gaps. Then continue CFG-001/CFG-002 central iPad CMS acceptance.
