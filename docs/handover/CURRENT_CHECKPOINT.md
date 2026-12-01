# Current project checkpoint

Document version: 0.2.65
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `28fdff0718783c308198ad32a0006f5a90d53d1d`; PRs #1–#28 are merged.
- PR #28 head `b7ed8a9e3c446b63684d76ace8abb4f1771b1f97` passed engineering run `46729700712` and frozen-spec run `46729700723`. Its merge `28fdff0` has tree `e22e080ced666c35609d3cac66679920dc7fce91`, identical to the qualified candidate. Staging run `46731481717` passed exact provenance and health-only smoke.
- Application 0.1.0 remains unreleased; effective specification 0.2.0 is immutable. Migration inventory is 0001–0060; staging is through 0060.

## Active candidate

- PR #29: https://github.com/admindeveloper4562/nonna-cafe/pull/29
- Branch `feature/KDS-001-partial-readiness`, source `6b18ac8d7e066154f5149e8ca7e9c71b176ec184`, base `28fdff0718783c308198ad32a0006f5a90d53d1d`.
- The focused synthetic Chromium test passed 1/1 in 46.7s; targeted ESLint and `git diff --check` passed. It verifies one ready and one submitted item produce `partially_ready`, then both ready produce `ready`. Exact hosted qualification has not yet run for a ready candidate.

## Infrastructure, checks and gates

- Existing Worker `nonna`, staging D1/R2 and Preview are reused. Preview is health-only: `/healthz` returns 200 and application routes return 404. Production is untouched.
- PR #28 engineering wall time was 439s (7m19s), estimated 17.27 runner-minutes. Cache-hit state, GitHub quota and billing accounting were not available; no additional billing was activated.
- Preserved clean-checkout result remains 56 unit tests, 35 Playwright tests across Chromium/Firefox/WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build; no repeat was needed.
- CLOUD-001 remains open for publisher confirmation of private visibility and exact published setup/start fields. Owner/legal privacy approval, actual restaurant settings, physical iPad acceptance, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.
- The current Codex Cloud tool inventory exposes no context-mode or Serena agent tools and no hosted hook event trace. Repository fallback skills are used. The AI toolkit branch is already integrated through PR #17; it is an ancestor of current develop.

## Exact next task

Run exact full engineering and frozen-spec qualification for PR #29. If it passes, verify head/base/tree, merge with history preserved, then confirm staging provenance and health-only smoke. Continue DINE active-session merge, SERV priced-water and FUL carrier-financial projection coverage. Do not qualify a milestone or deploy production.
