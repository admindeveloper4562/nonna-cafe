# Project task register

Document version: 0.2.77
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The canonical machine-readable register is [docs/implementation/tasks.json](docs/implementation/tasks.json); historical and current evidence is in [docs/implementation/EVIDENCE.md](docs/implementation/EVIDENCE.md).

## Current inventory

Registry 0.2.77: 101 tasks — 92 complete, 9 in progress, 0 not started (91.1%). This counts registered engineering tasks only; it does not close the 251 NONNA-DELTA-001 entries or establish release readiness.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, RMSQA-001, AUTH-EMAIL-001, RESEND-001.

Canonical `develop` is `75bdeeecb52c3650a774bf5a107c547401fef5c6`, tree `a88a2e36f481b1b6d80c5482540d52e7094944c2`. PR #54 exact head `6ee97f0c387e47d1917a051db0034ed1a885e2f2` has the same tree. PR #53 is the latest qualified application runtime; PR #54 adds test/documentation only. PR #49 is the consolidation boundary for source developed in PRs #46–#48; they are not described as independent develop integrations. No PR is open at this checkpoint.

## Current verification

PR #53 engineering run `46971570966` and frozen-spec run `46971570959` passed on the exact head. It recorded 227 unit tests across 59 files and 88 browser scenarios across core (54), privacy/settings (7), and restaurant-day/website (27). One core test had a transient local-server socket reset and passed on retry; aggregate qualification passed.

Guarded staging run `46973219445` passed provenance, binding validation, deployment, and the health-only smoke. It reported no migrations pending; migration 0078 had already been applied in guarded run `46957003852`. `/healthz` returned HTTP 200 and protected application routes returned HTTP 404. Production was untouched.

PR #54 engineering run `46981058019` and frozen-spec run `46981057830` passed; Codex review on exact head completed without findings. It adds a regression test that the staging Worker exposes only `GET /healthz` and updates selected AUTH-G evidence. It changed no runtime source and did not require another staging deploy.

## Open task boundaries

- CLOUD-001: runtime setup and egress evidence exist; publisher-only confirmation of owner-private visibility and exact published setup/start values remains open.
- QA-005 / RMSQA-001: the latest application candidate and health-only staging smoke pass; row-by-row gap reconciliation, full acceptance inventory and external acceptance remain open.
- CFG-001 / CFG-002 / CFG-003: source-backed CMS and readiness functionality exists; actual restaurant, payment and tax values remain unset; protected owner activation and physical iPad acceptance remain pending.
- EMP-003: synthetic employee-photo lifecycle engineering is integrated; actual-data activation and legal approval remain separate.
- AUTH-EMAIL-001 / RESEND-001: email verification and disabled-by-default provider engineering remain distinct from protected remote identity and authorized real delivery. Email is not MFA.
- PRIV-005: registered synthetic engineering acceptance is complete; owner/legal activation and real-data disposition remain external gates.

Do not close tasks from aggregate test results alone. v0.19.0 remains unqualified; application 0.1.0 remains unreleased; production requires the outstanding gates and explicit owner approval.
