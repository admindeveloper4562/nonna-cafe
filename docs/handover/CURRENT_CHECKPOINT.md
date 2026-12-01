# Current project checkpoint

Document version: 0.2.68
Updated: 2026-12-01

## Repository and qualification

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `1179251afabb460879ef185198d288d83ede856b`; PRs #1–#33 are merged. PR #29 head `49c8382d12fe5f159ccc016dae45db3ce304d3ea` passed engineering `46743421089` and frozen-spec `46743421262`; integrated tree `5f70280ba7677a0f00aeaaaf8f746d611288862e` matches the qualified candidate.
- PR #29 post-merge staging run `46745373591` passed exact provenance, Preview deployment and smoke on the existing Worker `nonna`. Actual Preview URL: `https://staging-nonna.admin-developer4562.workers.dev`; hosted smoke verified `/healthz` HTTP 200 and application routes HTTP 404. No migration was added; staging remains through 0060. Production was untouched.
- Application remains 0.1.0 unreleased; effective specification 0.2.0 is immutable. CLEAN-001 PR #34 is a test-only draft based on develop `1179251`; its initial source commit `709efc4117cb2c21d4a3179bf703c8e263ead14a` has focused Chromium evidence. Frozen-spec draft run `46748631421` passed; engineering run `46748632040` rejected draft qualification and skipped full jobs as intended. Exact ready-head checks are pending.

## Current environment

- Existing Worker `nonna`, staging D1/R2 and Preview are reused. Preview remains health-only: `/healthz` returns HTTP 200 and application routes return HTTP 404. Production is untouched.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. This suite was not repeated.
- The hosted tool inventory does not expose context-mode or Serena agent tools or hook execution traces. Repository fallback skills remain in use; AI toolkit PR #17 is integrated.

## Remaining gates and next task

- CLOUD-001 still needs publisher confirmation of owner-private visibility and exact published setup/start fields. Physical iPad acceptance, owner publication/settings, owner/legal privacy approval, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.
- Finalize PR #34 registry metadata, mark it ready and qualify the exact head; merge only after required checks and exact candidate provenance pass. Then continue dependency-ready employee authorization/lifecycle and central-CMS acceptance. Direct task-side Preview requests are blocked at the restricted-egress proxy; use the successful hosted staging workflow as endpoint evidence.
- Keep production prohibited; do not expose application routes on staging, apply unqualified migrations, or create duplicate infrastructure.
