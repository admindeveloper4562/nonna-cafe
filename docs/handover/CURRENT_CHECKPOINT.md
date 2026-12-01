# Current project checkpoint

Document version: 0.2.54
Updated: 2026-12-01

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `038e23d149604e566861947deef8f316b540b259`; PRs #1–#23 are merged. PR #23 exact checks passed; the merge tree matches its qualified candidate.
- PR #23 staging run `46705917870` applied migration 0059 and passed `/healthz` HTTP 200 plus application-route HTTP 404 at https://staging-nonna.admin-developer4562.workers.dev. The Preview remains health-only; production was untouched.
- Application version 0.1.0 is unreleased. Specification 0.2.0 remains frozen.

## Active candidates

- PR #25: https://github.com/admindeveloper4562/nonna-cafe/pull/25, draft, branch `feature/ORDER-001-menu-options`, head `d05b163ce59e2a3ff688c0023e97b92133879c6d`. Adds iPad CMS option choices and server-priced immutable snapshots in migration 0060. Focused menu-options E2E passed 1/1 after current develop merge; exact-head CI is pending. Migration 0060 is local-only.
- PR #24: https://github.com/admindeveloper4562/nonna-cafe/pull/24, draft, branch `feature/RMS-role-boundary-regressions`, head `47aab4bc036b27f04247f676ef5691727ec362cc`. Two focused authorization E2E tests passed on its older source; merge current develop and qualify its new exact head before integration.
- Registry 0.2.56: 98 tasks; 72 complete, 25 in progress, 1 not started. The traceability matrix now records existing synthetic billing, evidence, service-day, notification and integrated restaurant-day modules as partial work rather than absent.

## Environment and gates

- The staging Preview uses the existing Worker and existing resources. Application routes return 404; no application exposure or production deployment occurred.
- CLOUD-001 remains open for publisher confirmation of owner-private visibility and exact published setup/start values. Preserved historical clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build; that qualification was not repeated.
- Owner/legal privacy approval, physical iPad acceptance, privileged MFA, independent security review, provider-native recovery and production approval remain separate gates.

## Exact next task

Finish the registry and handover checkpoint for PR #25, mark it ready and require exact-head engineering/frozen-spec checks. Update PR #24 against current develop and qualify it. Then continue the dependency-ready employee lifecycle/revocation, central CMS and financial acceptance work. Keep migration 0060 unapplied remotely, unknown business values unset, and staging health-only.
