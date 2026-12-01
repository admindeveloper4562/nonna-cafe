# Current project checkpoint

Document version: 0.2.66
Updated: 2026-12-01

## Repository and qualification

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `04033041eb380aa7ab4d7e8e3872ccf35e33dfc7`; PRs #1–#28 and #32 are merged. PR #32 exact engineering run `46737620458` and frozen-spec run `46737619878` passed; staging run `46740986652` passed provenance, deployment and health-only smoke.
- PR #29 is the active consolidated candidate on `feature/KDS-001-partial-readiness`, refreshed to the current develop base. It groups KDS partial readiness/delay, employee leave access, active dining-session merge rejection, carrier projection privacy and configured priced-water coverage. Exact combined engineering and frozen-spec qualification is pending.
- Application remains 0.1.0 unreleased; effective specification 0.2.0 is immutable. Migrations 0001–0060 are integrated and staging-applied. No migration is included in PR #29.

## Current environment

- Existing Worker `nonna`, staging D1/R2 and Preview are reused. Preview remains health-only: `/healthz` returns HTTP 200 and application routes return HTTP 404. Production is untouched.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. This suite was not repeated.
- The hosted tool inventory does not expose context-mode or Serena agent tools or hook execution traces. Repository fallback skills remain in use; AI toolkit PR #17 is integrated.

## Remaining gates and next task

- CLOUD-001 still needs publisher confirmation of owner-private visibility and exact published setup/start fields. Physical iPad acceptance, owner publication/settings, owner/legal privacy approval, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.
- Run exact full engineering and frozen-spec checks for the current ready PR #29 head. On success, verify head/base/tree and required-check provenance, merge with history preserved, and verify guarded staging provenance and health-only smoke. Continue dependency-ready RMS acceptance afterward.
- Keep production prohibited; do not expose application routes on staging, apply unqualified migrations, or create duplicate infrastructure.
