# Current project checkpoint

Document version: 0.2.69
Updated: 2026-12-01

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `4fded8847fac04354a46912391f2ee0ef1b6ed69`. PRs #1–#34 are merged. Application 0.1.0 remains unreleased; specification 0.2.0 is immutable.
- PR #34 exact head `014ae14f18e2037116d4f0a17fec6c306f338f77`, base `1179251afabb460879ef185198d288d83ede856b`, and tested tree `c3ea54ff98a706c56926efeca54da7613180fd7a` passed engineering run `46750081567` and frozen-spec run `46750081904`. Merge `4fded8847fac04354a46912391f2ee0ef1b6ed69` preserves the tested tree.
- Staging run `46751476082` passed exact provenance, Preview deployment and health-only smoke on the existing Worker `nonna`: `https://staging-nonna.admin-developer4562.workers.dev`. `/healthz` is HTTP 200; application routes are HTTP 404. No migration was added; staging remains through 0060 and production was untouched.

## Current work

- Follow-up branch `feature/RMS-acceptance-reconcile` is based on the canonical SHA above. It changes the cleaning regression to advance Playwright time by 30 seconds, exercising the existing automatic queue poll. Focused Chromium passed 1/1 in 42.1 seconds. Exact hosted checks are pending; this branch changes no application source or migration.
- Registry 0.2.69 records 98 tasks: 79 complete, 18 in progress, 1 not started. Synthetic acceptance for PRIV-001, DINE-001, QR-001 and SERV-001 is complete and integrated. CLEAN-001 and LINE-001 remain open for their separately listed work.
- PR #34 engineering elapsed 351 seconds (5m51s) and used about 16.77 summed runner-minutes. Cache hit/miss and Actions quota data were unavailable. The preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build; it was not rerun locally.

## Gates and next task

- CLOUD-001 still awaits publisher-only confirmation of owner-private visibility and exact published setup/start values. Hosted context-mode/Serena tools and hook execution traces are unavailable; repository fallback skills remain in use.
- Physical iPad acceptance, owner publication and actual business settings, owner/legal privacy approval, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates. Production stays prohibited; the Preview remains health-only.
- After the cleaning regression gets exact remote qualification and merges, continue RMS-01: inspect the latest employee role-capability, employment lifecycle and session-revocation acceptance, implement remaining gaps with focused tests, then continue CFG-001/CFG-002 CMS acceptance.
