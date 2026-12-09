# Project task register

Document version: 0.2.85 candidate
Updated: 2026-12-04

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable registry is [docs/implementation/tasks.json](docs/implementation/tasks.json); historical/current evidence is in [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).

## Current inventory

131 registered tasks: **92 complete, 39 in progress, 0 not started**. The 30 PF-01–PF-30 tasks are open implementation work; this count does not close the 251 entries in NONNA-DELTA-001 or establish release readiness.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, RMSQA-001, AUTH-EMAIL-001, RESEND-001, and PF-01 through PF-30.

Canonical `develop` was refreshed on 2026-12-04 at `999a04306de499eb0dcaf0dc3bf80854baae5440` (tree `f382c5b643153fcc35f19f8a643d65a5cb4cdbe6`). The preserved production-foundation checkpoint `68675c2257f92c35ea9c9da490a1416fca5ad41a` is directly based on that tree. The previous PR #56 evidence remains historical and is not current-candidate qualification.

## Current candidate

The dedicated candidate is `codex/production-foundation-20261204`, with first recoverable implementation commit `b663e3a8f539bd807d22cdda4b086fc80b6b10c8` and latest implementation commit `1b5e870f5b0d2c3ab8e07d8717f89db5417d2141`. Reviewable PR #83 is open; the candidate is not integrated into develop. It fixes the isolated test helper's `Env` typing, extends module readiness (PF-16/17/18/24/25), tests empty database replay (PF-08/09), enforces maintenance and publication policy (PF-07/20/21), scopes synthetic emergency suspensions and scheduled notifications, and fixes the release preflight's generated-manifest false positive. These slices do not close their full PF tasks.

Local evidence on the implementation batch: frozen specifications, release manifest, media manifest, lint, typecheck, 442/442 unit tests across 89 files, production build, empty-schema replay and synthetic recovery passed. Exact engineering/frozen-spec runs 47368075573/47368075652 passed on predecessor `0e871d2`, including hosted E2E; current PR-head qualification and review are linked from PR #83. Local Playwright startup remains blocked by the Cloud/Miniflare `Request.cf` proxy reset. Preflight remains externally blocked by missing production D1/R2 bindings. G13 remains pending. No staging or production action occurred.

Live develop has open PRs #79–#82. Preserve their branches and reconcile overlaps through existing protections. PR #79 overlaps Worker/configuration and zone-layout files; PR #80 precedes the divergent overlapping PR #81; PR #82 proposes migration 0092, to be centrally sequenced after current migration 0091. Do not duplicate or cherry-pick these changes into this candidate.

### Previous candidate snapshot

The prior PR #57 employee-roster entry is retained as historical evidence in the task registry and `docs/handover/CURRENT_CHECKPOINT_2026-12-03.md`; refresh GitHub before using any of its SHA or status details.

Focused local evidence: API unit tests 6/6; protected roster UI browser test 1/1; targeted ESLint, TypeScript, build and SQLite migration replay through 0082 passed. No remote staging migration or application exposure was performed for this branch.

## Previously qualified and staging evidence

PR #56 qualification passed 244 unit tests and 88 browser tests (54 core, 7 privacy/settings, 27 restaurant-day/website), 332 total. Synthetic recovery restored 81 migrations, 8 R2 objects and 13 hashed files in 29.724 seconds. Production recovery objectives were not measured.

Guarded staging run `47016365454` passed on the exact integrated tree, applied migrations 0079–0081 and deployed the existing health-only Preview. `/healthz` returned 200 and `/`, `/admin/`, `/staff/`, `/api/v1/auth`, and `/api/v1/admin` returned 404. Production was untouched.

## Remaining task boundaries

- CLOUD-001: runtime acceptance exists; publisher-only confirmation of private visibility and published setup/start fields remains open.
- QA-005 / RMSQA-001: PR #56 exact synthetic candidate passed, but current candidate qualification, row-level QA-RMS evidence and external acceptance remain open.
- CFG-001 / CFG-002 / CFG-003: source-backed CMS exists; actual restaurant, payment and tax values remain unset; protected actual-data operation and physical iPad acceptance remain pending.
- EMP-003: synthetic privacy lifecycle is integrated; actual employee enrollment and legal/activation acceptance remain open. The current roster slice is not qualified or enabled.
- AUTH-EMAIL-001 / RESEND-001: protected verification foundations are integrated; live delivery, real identity activation, business administration and independent review remain open. Email is not MFA.
- PRIV-005: registered synthetic lifecycle engineering is complete; owner/legal activation and actual-data disposition remain external gates.

Do not close tasks from aggregate test results alone. v0.19.0 remains unqualified; application 0.1.0 remains unreleased; production requires the applicable gates and explicit owner approval.
