# Project task register

Document version: 0.2.72

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable source is docs/implementation/tasks.json. It records acceptance, dependencies, evidence and verification status. Historical candidate evidence remains in docs/implementation/EVIDENCE.md.

## Current inventory

Registry 0.2.72 contains 101 tasks: 91 complete, 10 in progress and 0 not started (90.1%). Three newly registered tasks capture owner-approved v0.19.0 scope. “Complete” means the task's applicable engineering criteria are implemented, verified and integrated. It does not mean external acceptance, production qualification or release approval.

| State | Tasks |
| --- | --- |
| In progress | CLOUD-001, QA-005, CFG-001, CFG-002, EMP-003, PRIV-005, RMSQA-001, CFG-003, AUTH-EMAIL-001, RESEND-001 |
| Not started | None |

PRs #1–#42 are merged to develop. Current integrated SHA is 988a1405a1e3720b9ca173f35fe95aaba3a3486a. Draft PR #43 is at 835ea97b043c3996e0c1fd6ac4d77855229470ac. PR #44's exact runs passed on b73f0e94, but receipt completeness review found a >200-line edge requiring a safe guard before integration.

## Work packages

| Package | Engineering state |
| --- | --- |
| WP-01 Foundations | Complete |
| WP-02 Public experience | Complete; owner factual/publication gates remain |
| WP-03 CMS and media | Complete; owner media publication remains gated |
| WP-04 Reservations and feedback | Synthetic acceptance complete; owner/legal privacy policy remains external |
| WP-05 Campaigns and reporting | Implemented; actual source data and external publication remain gated |
| WP-06 Hardening and operations | In progress: CLOUD-001 publisher confirmation and QA-005 release gates |
| WP-07 Employees and access | RMS-01 and EMP-001/002 complete; EMP-003 retention and privacy disposition remain open |
| WP-08 Central iPad configuration | CFG-001/CFG-002 and PRIV-005 remain open |
| WP-09 Zones, tables and dining | Synthetic acceptance complete |
| WP-10 QR ordering | Synthetic acceptance complete |
| WP-11 Kitchen and beverages | Synthetic acceptance complete |
| WP-12 Fulfillment and cleaning | Synthetic acceptance complete |
| WP-13 Billing and payments | Synthetic acceptance complete |
| WP-14 Evidence and messaging | Synthetic acceptance complete; actual retention/legal approval and live LINE delivery remain external |
| WP-15 Service-day management | Synthetic acceptance complete |
| WP-16 Integrated RMS QA | In progress; exact clean-candidate rerun remains |
| WP-17 AI development tooling | Complete and integrated through PR #17 |

## RMS-01 and RMS-02

RMS-01 synthetic identity, stable independent employee IDs, atomic numbering, role capabilities, enrollment/expiry, employment lifecycle and server-side session revocation are complete on develop. Owner amendment DEC-004 approves email verification for applicable identities and defers authenticator-app MFA. Email verification is not MFA; production identity remains gated on actual activation and independent security acceptance.

RMS-02 is the v0.2.0 requirement for central iPad CMS configuration. CFG-001/CFG-002 and new CFG-003 cover revisioned settings, all 15 readiness categories, resumable owner onboarding and protected payment/tax configuration. Actual unknown values remain unset until owner-supplied and approved; the work remains in progress.

## Current verification

PR #40 exact head 5e26ae97105ab140336f2c40271e68c4a0f301fe passed engineering run 46778241920 and frozen-spec run 46778241833. The merge commit 34152edb95838988a45d77daac8d5d8f9160ee48 retains the candidate tree. The engineering run passed 135 unit tests and 75 Playwright cases across Chromium, Firefox and WebKit; one cleaning-carrier case was marked flaky after a first-attempt timeout and passed on retry. The current focused wait change awaits exact remote verification.

Staging run 46779508896 passed provenance and the health-only smoke on the existing Preview. It applied no migration. Staging D1 is through migration 0061; production was not touched. The prior clean-checkout evidence of 56 unit tests, 35 Playwright tests, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build is preserved and was not repeated.

## Open gates

CLOUD-001 publisher-only owner-private and setup/start field confirmation; actual business values/publication; physical iPad; owner/legal privacy approval; independent security review; provider-native backup/recovery; live provider acceptance; production approval. Authenticator-app MFA is owner-deferred with residual risk recorded. Production release remains prohibited without explicit owner approval.
