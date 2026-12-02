# Current project checkpoint

Updated: 2026-12-03

## Canonical state

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- `develop`: `75bdeeecb52c3650a774bf5a107c547401fef5c6`; tree `a88a2e36f481b1b6d80c5482540d52e7094944c2`.
- Application 0.1.0, unreleased. Frozen specifications 0.1.0 and 0.2.0 remain unchanged.
- Registry 0.2.77: 101 tasks, 92 complete, 9 in progress, 0 not started. This counts engineering tasks only; the 251-gap register is not fully reconciled.
- No open PRs in the latest GitHub query. PR #54 merged at the current SHA. No force-push or production action occurred.

## Exact candidate evidence

- PR #53 application candidate head `95c57250d924ce661e0e2dcc47ddaf472a9d57e9`, merge commit `bed393b3346aa5afa9226fd3c206c725457c4eaf`, exact tree `72b7c6e6972d9db6418e85008f4d4b95cc06be0b`. Engineering `46971570966` and frozen-spec `46971570959` passed. The engineering run passed 227 unit tests and 88 browser scenarios; one transient socket error passed on retry.
- Guarded staging run `46973219445` passed provenance, binding validation, named Preview deployment and health-only smoke. No migrations were pending after migration 0078. `/healthz` returned HTTP 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned HTTP 404. Production was untouched.
- PR #54 head `6ee97f0c387e47d1917a051db0034ed1a885e2f2`, merge commit `75bdeeecb52c3650a774bf5a107c547401fef5c6`, has the same tree `a88a2e36f481b1b6d80c5482540d52e7094944c2`. Engineering `46981058019` and frozen-spec `46981057830` passed; Codex review found no issues. PR #54 adds a regression test for the health-only staging Worker and updates authentication gap evidence; it has no runtime change.
- PR #49 consolidated the implementation originating in PRs #46–#48. PRs #46–#48 are not represented as independent develop integrations. PRs #50, #51 and #53 are integrated; PR #52 was closed unmerged after source preservation. The service-day correction and local-auth regression are integrated through later qualified changes.
- Integrated migrations: 0001–0078. Staging: 0001–0078, with the guarded workflow reporting no migrations pending. Synthetic recovery: 78 migrations, 8 R2 objects, 13 hashed files, 35.733 seconds. Production RPO/RTO are unmeasured.

## Current boundaries

- The existing Preview is health-only at https://staging-nonna.admin-developer4562.workers.dev. Do not expose the full application or modify production resources.
- `PRIV-005` engineering acceptance is complete; automatic deletion remains disabled and real-data retention activation requires owner/legal approval.
- Actual restaurant, employee, bank and tax values remain unset. No actual provider message has been sent. Email verification is not MFA; authenticator-app MFA is owner-deferred.
- CLOUD-001 publisher confirmation, physical iPad/printer acceptance, live provider acceptance, independent security review, legal/privacy activation, provider-native recovery, owner configuration and production release approval remain pending.
- v0.19.0 is not qualified. G01–G12 are not all complete; G13 remains the explicit owner release decision. Application 0.1.0 is unreleased.

## Exact next task

Implement AUTH-G-01 protected non-local owner/manager session resolution as a separate, disabled-by-default path. Preserve loopback-only development endpoints and synthetic data isolation, deny public owner enrollment, and add focused tests for environment separation, session expiry, revocation and role changes. Keep staging health-only and production untouched until application-side security review and owner activation pass.

For Codex Cloud, fetch `develop`, read `AGENTS.md`, this checkpoint, `docs/handover/CODEX_CLOUD.md`, and the relevant repository skills; create a new feature branch from the fetched canonical head. Do not reset historical SHAs or use local-PC credentials.
