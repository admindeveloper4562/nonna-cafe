# NONNA final engineering status

Updated: 2026-12-03 02:11 ICT

## Current status

Milestone `0.19.0` — Engineering Completion and Owner Configuration Readiness — is **not qualified**. The integrated develop run `46929285113` failed one of 311 browser checks and skipped staging. A PR #50 correction passed exact engineering and frozen-spec checks, but its refreshed documentation head must be requalified before merge. Production deployment is prohibited.

## Repository and candidate

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop`, currently `500b69078a55b3a6bd85d29a9b00765c23f06f13`.
- PR #49 is merged. Exact qualified head `de54f3770b01c81c8263bea7e23e95a64151e2c1`, tree `535dff444e2a5c086a3fd6d9804f9114f8940675`; engineering runs `46926788145` and `46928169398`, frozen-spec runs `46926788270` and `46928167496` passed.
- PRs #46–#48 were consolidated through PR #49; do not treat their original heads as individually integrated or independently qualified.
- PR #50 is open against `develop`. The last observed head before this dossier refresh was `394b2107f53856ed0731849c41d63c4a1b07c4b1`, with no exact checks; this refresh advances the head, so use live PR metadata for its exact SHA. Source correction commit is `e104dd3a4c71c3f42a30aa36108f8b2218f81e96`. Prior qualified head `3be61e7dc8287bc6327def7b393a6cd59f41c3df`, tree `731b6a81fcbe91ac24880587ab86bec5f140764a`, passed engineering `46940898697` and frozen-spec `46940898553`.
- PR #51 is open against `develop`, head `b150b4e6afde6b1fc1b6ee0df574aa5615903052`. It adds a unit-only regression verifying development authentication remains local-only. Its focused auth unit file passed 5/5; remote checks are absent.
- Current integrated registry is `0.2.75`: 101 tasks, 91 complete, 10 in progress, none not started. This PR refresh updates the mutable registry/doc version to `0.2.76` without changing task counts. Neither count represents closure of the 251-entry gap register.
- Application `0.1.0`, unreleased. Frozen specifications `0.1.0` and `0.2.0` are unchanged.

## Service-day qualification

Integrated run `46929285113` passed provenance, candidate validation, 223/223 unit tests, core browser 54/54 and privacy/settings 7/7. Restaurant-day/website was 26/27, leaving 310/311 overall; staging was skipped. The failure was the Bangkok-midnight open-service-day and late-payment attribution scenario in `tests/e2e/service-days.spec.ts`. Its logged trace/error-context files were not uploaded, so the original request body and trace could not be inspected.

PR #50 binds the test to the actual `GET /api/v1/staff/service-days/current` response and the expected open fixture, waits for the loaded service-day card, and retains the `เปิดให้บริการ` and UTC/payment-attribution assertions. It changes test synchronization, not application or financial behavior. The exact candidate run passed 58 unit-test files/223 tests and 88 browser tests: core 54, privacy/settings 7, restaurant-day/website 27; 311 total. The corrected service-day scenario passed 1/1. Static, audit, frozen-spec, manifest, lint, TypeScript, build and quality-aggregate jobs passed; npm audit reported no vulnerabilities. The candidate qualification artifact is recorded in EVIDENCE.md. Focused local E2E also passed 1/1. No result for the newer documentation head is claimed yet.

## Scope, task and gap status

The registered in-progress tasks are `CLOUD-001`, `QA-005`, `CFG-001`, `CFG-002`, `CFG-003`, `PRIV-005`, `RMSQA-001`, `EMP-003`, `AUTH-EMAIL-001` and `RESEND-001`. The current task register and per-task evidence are in [tasks.json](../implementation/tasks.json) and [TASKS.md](../../TASKS.md). PR #51’s test is a regression guard, not implementation or qualification of remote owner authentication.

The sanitized gap crosswalk contains 251 entries across 17 categories. Its row-level implementation, qualification and external-evidence reconciliation remains incomplete; no blanket gap closure is claimed. See [FULL_GAP_AUDIT.md](../implementation/FULL_GAP_AUDIT.md), [CONFIGURATION_CONSUMERS.md](../implementation/CONFIGURATION_CONSUMERS.md) and [ROUTES_AND_USER_FLOWS.md](ROUTES_AND_USER_FLOWS.md).

Implemented source is not automatically actual-operation acceptance. The integrated application already contains the website/CMS, reservations and notifications from PR #45; receipt and finance, restaurant workflows, payment-verification reversal, QR and zone changes consolidated in PR #49; and the service-day browser correction on PR #50. Do not rebuild these modules. The route inventory and role-capability details are source-derived in the linked route document; no route or capability is inferred from a task title.

## Data and infrastructure

- Repository migration inventory: `0001–0078` (78 migrations). The change in PR #50 is test-only and adds no migration.
- Staging migration state was last confirmed through `0077`; migration `0078` is not confirmed applied.
- Existing health-only Preview: https://staging-nonna.admin-developer4562.workers.dev. Prior guarded run `46914403652` verified `/healthz` HTTP 200 and application routes HTTP 404. Integrated failure `46929285113` skipped deployment. A direct Cloud-task request is blocked by restricted egress; use the guarded GitHub staging workflow for the next actual check.
- Synthetic recovery in `46929285113` passed through 78 migrations, restored 8 R2 objects and verified 13 hashed files in 30.182 seconds. Production/provider-native RPO and RTO were not measured.
- Preserve the one existing Worker `nonna`, isolated staging and production D1/R2, managed credentials and THB 0 additional spend. Production resources remain untouched. No live Resend or LINE message was sent.

## Configuration, identity and owner decisions

Ordinary restaurant configuration remains intended for the iPad CMS; the actual restaurant, employee, bank and tax values are unset. Configuration readiness and consumers are tracked in the existing revisioned model; see the configuration consumer matrix and owner setup guide. Missing values must stay missing until supplied, validated and approved.

The temporary transactional-email sender is `nonna@astarianhq.com`; live delivery remains disabled pending separate authorization and provider acceptance. Do not expose credentials in CMS. Email verification is not MFA; authenticator-app MFA is owner-deferred. Development identities and `/dev/*` authentication remain restricted to local loopback development and must not be exposed remotely. False payment verification is corrected through an audited reversal, not represented as a refund of money actually received. Permanent occupied-only table QR behavior remains; no rolling QR or additional guest challenge is introduced.

## Remaining acceptance

- **Engineering:** obtain exact checks for current PR #50/#51 heads (none are reported), merge only after qualification and applicable review, prove integrated-tree provenance and run guarded staging checks for migration `0078`, health 200 and application routes 404. Keep the health-only boundary and production untouched.
- **Owner configuration:** actual restaurant facts, menu, prices, employee enrollment, bank/payment destination, tax/receipt details, approved media and operational policies remain unsupplied.
- **External acceptance:** physical iPad/QR/printer testing; monitored reply-to and actual Resend/LINE tests; independent security review; privacy/legal activation; encrypted provider-native recovery; publisher confirmation for CLOUD-001; production-domain activation and explicit exact-candidate approval remain pending.
- **Security/release:** email verification is not MFA; production identity remains gated. No production deployment or v1.0.0 release is authorized.

The authoritative G01–G13 definitions and current evidence are in [RELEASE_QUALIFICATION.md](RELEASE_QUALIFICATION.md). All gates remain pending until their own evidence is present. G13 is the explicit owner approval stop after G01–G12; it is not automatically passed by synthetic CI.

## Continuation

Fetch live `origin/develop` and PR #50 before editing. Check the refreshed PR head’s engineering and frozen-spec workflows; do not merge a different head or bypass review. After a passing exact candidate and eligible review, merge with history preserved and verify the integrated tree. Then use the existing guarded staging workflow and record actual migration, named Preview, health and route-smoke results. Do not change network allowlists, expose development accounts, send live provider messages or deploy production. The next engineering package is protected non-local owner/manager access with strict environment separation; keep existing local synthetic guards intact while designing a separate real-account path.
