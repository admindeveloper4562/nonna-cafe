# Project status

Document version: 0.2.64
Updated: 2026-12-01

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Current target: final 0.18.0 engineering candidate; not qualified

## Repository and integration

- Canonical `develop`: `dca47d9acad7b8203bd00f8708d9b4d2f6794d8f`; PRs #1–#27 are merged. PR #27 head `47267f450a9a19375bcea640fc8a3a887e1dd78d` passed engineering run `46723308501` and frozen-spec run `46723308471`. The merge commit's parents are base `877377b93757d8ef5472aab36126d7889d7b2cbf` and candidate head; tree `0c5a117dee9dd1a88b31bb90cfd4bfae7063ef2d` matches the qualified tree.
- Staging run `46725335699` passed exact PR provenance and the existing smoke workflow. The stable Preview `https://staging-nonna.admin-developer4562.workers.dev` remains health-only (`/healthz` 200, application routes 404). Migration 0060 is applied to staging; production is untouched.
- PR #26 employee session revocation passed engineering run `46725387066` and frozen-spec run `46725387360`; its merge `dca47d9acad7b8203bd00f8708d9b4d2f6794d8f` has the exact candidate tree. Staging run `46728058671` passed the health-only smoke; no migration was added.
- ORDER-001, ORDER-002 and EVT-001 are implemented, exact-CI verified and integrated. ORDER-002 fixes the D1 trigger change-count issue by checking `RETURNING id`. QR-001/DINE-001/SERV-001 follow-up coverage is on `feature/QR-001-state-matrix`; the guest-to-staff service-request UI test passed locally (1/1, 45.4s) with targeted ESLint. The branch now merges current develop in candidate merge `08e2a46`; publish a ready PR and require exact remote qualification.

## Task inventory and remaining gaps

- Registry 0.2.59: 98 tasks — 75 complete, 22 in progress, 1 not started (76.5%). Application 0.1.0 and milestones 0.10.0–0.18.0 remain unqualified/unreleased.
- TABLE-001 still lacks the reservation-linked table assignment behavior that would use the specified `reserved` state. Do not infer a reservation-to-table assignment workflow from table occupancy at arrival; keep the requirement open until implemented and covered.
- RMS-01, CFG-001/CFG-002, financial integrity, integrated restaurant workflow and privacy acceptance still have partial criteria. Existing service requests, private events, billing, evidence, LINE, service-day and reconciliation modules are present; see the machine registry and evidence instead of stale “absent” descriptions.

## Cloud and evidence boundaries

- Staging D1/R2 are the existing resources. Migration inventory is 0001–0060; staging is through 0060. The one existing Worker and stable Preview remain health-only; production resources are untouched.
- Hosted context-mode and Serena tools and lifecycle-hook execution traces are not exposed; repository fallback skills are used. CLOUD-001 remains open for publisher confirmation of private visibility and exact published setup/start fields.
- Preserved clean-checkout evidence remains 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. It was not repeated. Latest full engineering CI is PR #27 run `46723308501`; its exact inherited suite covers reservation/private-event acceptance. Focused local service-request verification is in progress; evidence is recorded in `docs/implementation/EVIDENCE.md`.

## Exact next task

Finish exact engineering qualification for PR #26 and integrate it if the updated head passes. Then merge latest develop into `feature/QR-001-state-matrix`, publish the QR state and DINE session/order identity coverage, and qualify that exact candidate. Continue dependency-ready RMS work, starting with remaining employee lifecycle and approved operational configuration gaps; preserve the health-only staging boundary and do not deploy production.
