# Project task register

Document version: 0.2.84 candidate
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable registry is [docs/implementation/tasks.json](docs/implementation/tasks.json); historical/current evidence is in [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).

## Current inventory

101 registered tasks: **92 complete, 9 in progress, 0 not started**. This counts engineering tasks only. It does not close the 251 entries in NONNA-DELTA-001 or establish release readiness.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, RMSQA-001, AUTH-EMAIL-001, RESEND-001.

Canonical `develop` is `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf` (tree `ead84f433e08112ff9d00906dc8d40e1111a2fa0`). PR #56 exact head `0712cfdba3c8472e8be90a34b617dbca429e8db1` has the same tree and passed engineering run `47015021157` and frozen-spec run `47015021148`. It is integrated. PRs #46–#48 are closed/merged in GitHub through source ancestry in PR #49; do not treat them as separately qualified integration boundaries.

## Current candidate

Draft PR #57 on `feature/v022-protected-employee-roster` adds a separate disabled-by-default staging roster path with employee provenance isolation. Source implementation commit: `0fe4e94688054fb326bf58ee50a54f67c00451a2`; migration 0082 is candidate-only. Run 47020751547 hit the intentional draft guard; static/unit and browser jobs were skipped, so exact application qualification remains open. Frozen-spec run 47020751571 passed on the earlier draft head. After registry sync, fetch the exact head and run full ready-PR checks. Protected application activation, actual employee provisioning and independent security review remain separate gates.

Focused local evidence: API unit tests 6/6; protected roster UI browser test 1/1; targeted ESLint, TypeScript, build and SQLite migration replay through 0082 passed. No remote staging migration or application exposure was performed for this branch.

## Current qualified and staging evidence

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
