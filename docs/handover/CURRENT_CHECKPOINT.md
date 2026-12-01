# Current project checkpoint

Document version: 0.2.70
Updated: 2026-12-01

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `fc51098704b6530f34c50389738fc6fe34269b82`. PRs #1–#35 are merged. Application 0.1.0 remains unreleased; specification 0.2.0 is immutable.
- PR #34 exact head `014ae14f18e2037116d4f0a17fec6c306f338f77`, base `1179251afabb460879ef185198d288d83ede856b`, and tested tree `c3ea54ff98a706c56926efeca54da7613180fd7a` passed engineering run `46750081567` and frozen-spec run `46750081904`. Merge `4fded8847fac04354a46912391f2ee0ef1b6ed69` preserves the tested tree.
- Staging run `46751476082` passed exact provenance, Preview deployment and health-only smoke on the existing Worker `nonna`: `https://staging-nonna.admin-developer4562.workers.dev`. `/healthz` is HTTP 200; application routes are HTTP 404. No migration was added; staging remains through 0060 and production was untouched.

- PR #35 head `ebd8d6da73e02d9bbbd5e23dca1dffea160e0b82` passed engineering `46755594197` and frozen-spec `46755594134`, then merged as `fc51098704b6530f34c50389738fc6fe34269b82` with matching tree `394802abc008631a7d236ea1fd4b911d9c8107f5`. Staging run `46757145508` passed provenance, health-only deployment and smoke on the same Preview; no migration was added.

## Current work

- PR #36 is open from `feature/CFG-001-brand-readiness` on the canonical SHA above. Implementation source `af79e6c3c0260c1e11a0cf902f03784275b62025` derives brand/media/website readiness from published Thai CMS pages. TypeScript, targeted ESLint, diff check and focused Chromium passed 1/1 in 48.3 seconds; exact ready-head hosted qualification is pending. No migration was added.
- Registry 0.2.70 records 98 tasks: 81 complete, 16 in progress, 1 not started. PRIV-001, DINE-001, QR-001, SERV-001, CLEAN-001 and RMS-01 declared synthetic acceptance is complete; LINE-001 and broader RMS qualification remain open.
- PR #34 engineering elapsed 351 seconds (5m51s) and used about 16.77 summed runner-minutes. Cache hit/miss and Actions quota data were unavailable. The preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build; it was not rerun locally.

## Gates and next task

- CLOUD-001 still awaits publisher-only confirmation of owner-private visibility and exact published setup/start values. Hosted context-mode/Serena tools and hook execution traces are unavailable; repository fallback skills remain in use.
- Physical iPad acceptance, owner publication and actual business settings, owner/legal privacy approval, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates. Production stays prohibited; the Preview remains health-only.
- Finish exact-head qualification and integration of `feature/CFG-001-brand-readiness`, then continue CFG-001/CFG-002 remaining source-backed iPad CMS acceptance through the existing revision model.
