# Project task register

Document version: 0.2.72

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable source is docs/implementation/tasks.json. It records acceptance, dependencies, evidence and verification status. Historical candidate evidence remains in docs/implementation/EVIDENCE.md.

## Current inventory

Registry 0.2.72 contains 98 tasks: 90 complete, 8 in progress and 0 not started (91.8%). “Complete” here means the task's synthetic engineering criteria are implemented, verified and integrated. It does not mean owner acceptance, production qualification or release approval.

| State | Tasks |
| --- | --- |
| In progress | BI-007, CLOUD-001, QA-005, CFG-001, CFG-002, EMP-003, PRIV-005, RMSQA-001 |
| Not started | None |

PRs #1–#40 are merged to develop. Current integrated SHA is 34152edb95838988a45d77daac8d5d8f9160ee48. The exact PR #40 candidate, frozen-spec check and guarded staging smoke are recorded in docs/handover/CURRENT_CHECKPOINT.md.

## Work packages

| Package | Engineering state |
| --- | --- |
| WP-01 Foundations | Complete |
| WP-02 Public experience | Complete; owner factual/publication gates remain |
| WP-03 CMS and media | Complete; owner media publication remains gated |
| WP-04 Reservations and feedback | Synthetic acceptance complete; owner/legal privacy policy remains external |
| WP-05 Campaigns and reporting | In progress: automatic weekly aggregate preparation code is ready; Cron activation awaits verified no-charge/account-quota approval |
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

RMS-01 synthetic identity, stable independent employee IDs, atomic numbering, role capabilities, enrollment/expiry, employment lifecycle and server-side session revocation are complete on develop. Production employee authentication remains blocked on privileged MFA, residual-risk acceptance and independent security review.

RMS-02 is the v0.2.0 requirement for central iPad CMS configuration; it is tracked through CFG-001 and CFG-002 and has no separate registry ID. Revisioned business settings, configuration readiness, profile/payment and preparation-station editing, reservations, zones/tables, employee, privacy, menu and content workflows are present. Remaining category coverage and actual values remain in progress. Unknown business facts stay unset.

## Current verification

PR #40 exact head 5e26ae97105ab140336f2c40271e68c4a0f301fe passed engineering run 46778241920 and frozen-spec run 46778241833. The merge commit 34152edb95838988a45d77daac8d5d8f9160ee48 retains the candidate tree. The engineering run passed 135 unit tests and 75 Playwright cases across Chromium, Firefox and WebKit; one cleaning-carrier case was marked flaky after a first-attempt timeout and passed on retry. The current focused wait change awaits exact remote verification.

Staging run 46779508896 passed provenance and the health-only smoke on the existing Preview. It applied no migration. Staging D1 is through migration 0061; production was not touched. The prior clean-checkout evidence of 56 unit tests, 35 Playwright tests, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build is preserved and was not repeated.

## Open gates

CLOUD-001 publisher-only owner-private and setup/start field confirmation; actual business values/publication; physical iPad; owner/legal privacy approval; privileged MFA; independent security review; provider-native backup/recovery; production approval. Production release remains prohibited without explicit owner approval.
