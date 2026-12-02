# Project task register

Document version: 0.2.73

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable source is docs/implementation/tasks.json. It records acceptance, dependencies, evidence and verification status. Historical candidate evidence remains in docs/implementation/EVIDENCE.md.

## Current inventory

Registry 0.2.73 contains 101 tasks: 91 complete, 10 in progress and 0 not started (90.1%). “Complete” means the task's applicable engineering criteria are implemented, verified and integrated. It does not mean external acceptance, production qualification or release approval.

| State | Tasks |
| --- | --- |
| In progress | CLOUD-001, QA-005, CFG-001, CFG-002, EMP-003, PRIV-005, RMSQA-001, CFG-003, AUTH-EMAIL-001, RESEND-001 |
| Not started | None |

PRs #1–#44 are merged to develop. Current integrated SHA is 7a00243765971e681bdffb943987ee32f57371a1. Draft PR #43 is at `12dc1babf21f1d5cde48810a6dca8f3e01cf0c6c`; exact full qualification is pending. PR #44's receipt completeness guard is integrated as migration 0063 and staging-applied in run 46808703232.

## Work packages

| Package | Engineering state |
| --- | --- |
| WP-01 Foundations | Complete |
| WP-02 Public experience | Complete; owner factual/publication gates remain |
| WP-03 CMS and media | Complete; owner media publication remains gated |
| WP-04 Reservations and feedback | Synthetic acceptance complete; owner/legal privacy policy remains external |
| WP-05 Campaigns and reporting | Implemented; actual source data and external publication remain gated |
| WP-06 Hardening and operations | In progress: CLOUD-001 publisher confirmation and QA-005 exact candidate qualification |
| WP-07 Employees and access | RMS-01 and EMP-001/002 complete; EMP-003 retention and privacy disposition remain open |
| WP-08 Central iPad configuration | Candidate includes 15 readiness categories, resumable owner setup and protected payment/tax settings; exact qualification and actual owner configuration remain |
| WP-09 Zones, tables and dining | Synthetic acceptance complete |
| WP-10 QR ordering | Synthetic acceptance complete |
| WP-11 Kitchen and beverages | Synthetic acceptance complete |
| WP-12 Fulfillment and cleaning | Synthetic acceptance complete |
| WP-13 Billing and payments | Synthetic acceptance complete |
| WP-14 Evidence and messaging | Synthetic acceptance complete; actual retention/legal approval and live LINE delivery remain external |
| WP-15 Service-day management | Synthetic acceptance complete |
| WP-16 Integrated RMS QA | In progress; exact candidate run and remaining scenario evidence are pending |
| WP-17 AI development tooling | Complete and integrated through PR #17 |

## RMS-01 and RMS-02

RMS-01 synthetic identity, stable independent employee IDs, atomic numbering, role capabilities, enrollment/expiry, employment lifecycle and server-side session revocation are complete on develop. Owner amendment DEC-004 approves email verification for applicable identities and defers authenticator-app MFA. Email verification is not MFA; production identity remains gated on actual activation and independent security acceptance.

RMS-02 is the v0.2.0 requirement for central iPad CMS configuration. CFG-001/CFG-002 and new CFG-003 cover revisioned settings, all 15 readiness categories, resumable owner onboarding and protected payment/tax configuration. Actual unknown values remain unset until owner-supplied and approved; the work remains in progress.

## Current verification

PR #40 exact head 5e26ae97105ab140336f2c40271e68c4a0f301fe passed engineering run 46778241920 and frozen-spec run 46778241833. The merge commit 34152edb95838988a45d77daac8d5d8f9160ee48 retains the candidate tree. The engineering run passed 135 unit tests and 75 Playwright cases across Chromium, Firefox and WebKit; one cleaning-carrier case timed out once then passed on retry. That focused wait adjustment was later integrated in a qualified follow-up. PR #43 has not completed current-candidate full qualification.

PR #43 candidate head `12dc1babf21f1d5cde48810a6dca8f3e01cf0c6c` is draft and not qualified. Draft guard run `46827441155` intentionally skipped application jobs and failed the draft quality guard; frozen baseline `46827441154` passed. These are not qualification evidence. Current exact-ready-head engineering/frozen checks are pending. PR #43 adds year-long aggregate reporting, an approved payment-QR picker and bounded privacy restore pagination; the added report/CMS browser tests remain pending remote CI.

Staging run 46808703232 passed provenance and the health-only smoke on the existing Preview and applied migrations 0062–0063. Staging D1 is through migration 0063; candidate migrations 0064–0074 are not applied remotely. Production was not touched. The prior clean-checkout evidence of 56 unit tests, 35 Playwright tests, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build is preserved and was not repeated.

## Open gates

CLOUD-001 publisher-only owner-private and setup/start field confirmation; actual business values/publication; physical iPad; owner/legal privacy approval; independent security review; provider-native backup/recovery; live provider acceptance; production approval. Authenticator-app MFA is owner-deferred with residual risk recorded. Production release remains prohibited without explicit owner approval.
