# Project status

Document version: 0.2.72
Updated: 2026-12-02

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Engineering target: 0.18.0, not qualified

## Integrated checkpoint

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: develop at 34152edb95838988a45d77daac8d5d8f9160ee48. PRs #1–#40 are merged. Latest app candidate PR #40 head 5e26ae97105ab140336f2c40271e68c4a0f301fe passed exact engineering run 46778241920 and frozen-spec run 46778241833. The merge tree c11d57c182a9ebe80ff105f4872f97baa7e301be matches the qualified candidate tree.
- PR #40 added source-backed preparation, delivery and cleaning readiness. It added no migration.
- Post-merge staging run 46779508896 passed exact provenance and deployed the existing health-only Preview. No migrations were pending. The Preview returned HTTP 200 at /healthz and HTTP 404 at /, /admin/, /staff/, /api/v1/auth and /api/v1/admin. Production is untouched.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev

## CLOUD-001

Runtime acceptance is verified in this task: the managed environment reports connected/current and restricted/enforced outbound policy; the allowlisted npm registry returned HTTP 200 and unlisted example.org was denied at proxy CONNECT with HTTP 403. GitHub identity and Wrangler authentication succeeded with outputs suppressed. No credential values were printed.

Reusable setup/start instructions and the WebKit library workaround remain documented in docs/handover/CODEX_CLOUD.md. CLOUD-001 remains open only for publisher confirmation of owner-private visibility and exact published setup/start editor values.

## Acceptance and qualification

The registry has 98 tasks: 90 complete, 8 in progress and 0 not started (91.8%). Synthetic acceptance is complete for RMS-01, table operations, kitchen, beverages, fulfillment, billing, payments, private payment evidence, durable disabled LINE outbox, service days and reconciliation. RMSQA-001 remains in progress until the focused cleaning-carrier wait adjustment passes an exact full candidate run without a flaky retry. CFG-001, CFG-002, EMP-003, PRIV-005, QA-005 and CLOUD-001 retain open work or external gates. BI-007 is in progress on the weekly-report feature branch: immutable synthetic preparation and owner retrieval are implemented; production-only Cron is configured in source but not deployed or run, and its account-plan/quota and no-additional-charge status must be verified first.

PR #40 engineering verified 135 unit tests and 75 Playwright cases across Chromium, Firefox and WebKit. The core job reported one cleaning-carrier test flaky after an initial 5-second lookup timeout; it passed on retry. The current branch widens only that assertion to 15 seconds. No local full suite was run.

## Milestones

| Milestone | Engineering state |
| --- | --- |
| 0.10.0 Employees and central configuration | In progress: CFG-001/CFG-002 and privacy/photo policy gaps |
| 0.11.0 Tables and dining sessions | Synthetic implementation integrated; not release-qualified |
| 0.12.0 QR ordering and customer service | Synthetic implementation integrated; not release-qualified |
| 0.13.0 Kitchen and beverages | Synthetic implementation integrated; not release-qualified |
| 0.14.0 Fulfillment and cleaning | Synthetic implementation integrated; not release-qualified |
| 0.15.0 Billing and payments | Synthetic implementation integrated; not release-qualified |
| 0.16.0 LINE and reconciliation | Synthetic implementation integrated; live provider remains disabled |
| 0.17.0 Integrated RMS | Synthetic integration present; RMSQA-001 remains open |
| 0.18.0 Final qualification | In progress; not qualified |
| 1.0.0 Production release | Not started; explicit owner approval required |

## External gates

Actual restaurant values and publication, physical iPad acceptance, owner/legal privacy policy, privileged MFA, independent security review, provider-native backup/recovery, and production authorization remain open. Synthetic acceptance does not establish staging app exposure or production qualification.

## Next task

RMSQA-001: verify the focused cleaning-carrier wait adjustment on an exact full candidate with no flaky retry. Then continue CFG-001/CFG-002 through the existing revisioned CMS model, leaving unsupplied business values unset. See docs/handover/CURRENT_CHECKPOINT.md.
