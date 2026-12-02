# Project task register

Document version: 0.2.79
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The canonical machine-readable register is [docs/implementation/tasks.json](docs/implementation/tasks.json); historical and current evidence is in [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).

## Current inventory

Registry 0.2.79: 101 tasks — 92 complete, 9 in progress, 0 not started (91.1%). This counts registered engineering tasks only; it does not close the 251 NONNA-DELTA-001 entries or establish release readiness.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, RMSQA-001, AUTH-EMAIL-001, RESEND-001.

Canonical `develop` is `2129953094ab4bda766ac9e4620ad668e488015e`, tree `dff78c605b243f1b576ab67879b39bc60760e653`. PR #55 integrated with exact tree identity and exact engineering/frozen-spec checks passed. PR #56 is an open draft protected-session foundation, not integrated or qualified; its exact engineering run was rejected by the draft guard and skipped application jobs, while frozen-spec verification passed. PR #53 remains the latest qualified runtime. PR #49 is the consolidation boundary for source developed in PRs #46–#48; they are not described as independent develop integrations.

## Current verification

PR #53 engineering run `46971570966` and frozen-spec run `46971570959` passed on the exact head. It recorded 227 unit tests across 59 files and 88 browser scenarios across core (54), privacy/settings (7), and restaurant-day/website (27). One core test had a transient local-server socket reset and passed on retry; aggregate qualification passed.

Guarded staging run `46973219445` passed provenance, binding validation, deployment, and the health-only smoke. It reported no migrations pending; migration 0078 had already been applied in guarded run `46957003852`. `/healthz` returned HTTP 200 and protected application routes returned HTTP 404. Production was untouched.

PR #55 exact engineering `46986306967` and frozen-spec `46986307176` passed; it reconciles documentation and the registry and is merged. PR #56 last application-source commit `0c06d78dccdfd19ad3b0d6408cdf4b4dfd2da43c` (tree `eb5483ce9b611464192fe2bc6736454b2e265327`) adds protected owner/marketing password sign-in behind the staging-only flag and activated non-synthetic identity checks. Focused `tests/unit/auth.test.ts` passed 12/12; targeted ESLint and typecheck passed. Frozen-spec run `46995119103` passed; engineering run `46995119123` failed at the intentional draft qualification guard; static/unit and browser application jobs were skipped. This is not an application failure or a qualification result. The PR remains draft and is not qualified or integrated.

## Open task boundaries

- CLOUD-001: runtime setup and egress evidence exist; publisher-only confirmation of owner-private visibility and exact published setup/start values remains open.
- QA-005 / RMSQA-001: the latest application candidate and health-only staging smoke pass; row-by-row gap reconciliation, full acceptance inventory and external acceptance remain open.
- CFG-001 / CFG-002 / CFG-003: source-backed CMS and readiness functionality exists; actual restaurant, payment and tax values remain unset; protected owner activation and physical iPad acceptance remain pending.
- EMP-003: synthetic employee-photo lifecycle engineering is integrated; actual-data activation and legal approval remain separate.
- AUTH-EMAIL-001 / RESEND-001: email verification and disabled-by-default provider engineering remain distinct from protected remote identity and authorized real delivery. Email is not MFA.
- AUTH-G-01 (mapped to existing AUTH-001/AUTH-002, not a new registry task): PR #56 now includes gated owner/marketing password sign-in plus protected session resolution. Account provisioning, production email verification, manager/staff protected PIN, iPad sign-in UI, full qualification, independent review and owner activation remain incomplete.
- PRIV-005: registered synthetic engineering acceptance is complete; owner/legal activation and real-data disposition remain external gates.

Do not close tasks from aggregate test results alone. v0.19.0 remains unqualified; application 0.1.0 remains unreleased; production requires the outstanding gates and explicit owner approval.
