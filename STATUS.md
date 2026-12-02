# Project status

Document version: 0.2.72
Updated: 2026-12-02

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; not qualified

## Integrated checkpoint

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: develop at 988a1405a1e3720b9ca173f35fe95aaba3a3486a. PRs #1–#42 are merged. Draft PR #43 is published at 835ea97b043c3996e0c1fd6ac4d77855229470ac; its current head has not had full qualification. PR #44 head b73f0e94de3e6c6ec6c6edcc018edca183d64502 passed engineering run 46792622495 and frozen-spec run 46792622489, but integration is held for a >200-line receipt completeness guard.
- PR #40 added source-backed preparation, delivery and cleaning readiness. It added no migration.
- Post-merge staging run 46779508896 passed exact provenance and deployed the existing health-only Preview. No migrations were pending. The Preview returned HTTP 200 at /healthz and HTTP 404 at /, /admin/, /staff/, /api/v1/auth and /api/v1/admin. Production is untouched.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev

## CLOUD-001

Runtime acceptance is verified in this task: the managed environment reports connected/current and restricted/enforced outbound policy; the allowlisted npm registry returned HTTP 200 and unlisted example.org was denied at proxy CONNECT with HTTP 403. GitHub identity and Wrangler authentication succeeded with outputs suppressed. No credential values were printed.

Reusable setup/start instructions and the WebKit library workaround remain documented in docs/handover/CODEX_CLOUD.md. CLOUD-001 remains open only for publisher confirmation of owner-private visibility and exact published setup/start editor values.

## Acceptance and qualification

Registry 0.2.72 tracks 101 tasks: 91 complete, 10 in progress and 0 not started (90.1%). Three owner-approved v0.19.0 tasks now cover iPad owner setup/payment-tax configuration, email verification and transactional Resend readiness. The draft candidate includes source-backed readiness, table/QR operations, reporting, receipt documents and provider adapters; exact current-candidate qualification remains pending. The owner-approved email identity and MFA amendment is recorded in DEC-004; email verification is not MFA and production identity remains gated.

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
| 0.18.0 Previous RMS target | In progress; not qualified |
| 0.19.0 Engineering completion and owner configuration readiness | In progress; not qualified |
| 1.0.0 Production release | Not started; explicit owner approval required |

## External gates

Actual restaurant values, employee enrollment, bank/tax setup, physical iPad and printer acceptance, monitored reply-to, live Resend/LINE delivery, owner/legal privacy activation, independent security review, provider-native recovery, brand publication and production authorization remain open. Authenticator-app MFA is deferred by the owner with residual risk recorded. Synthetic acceptance does not establish staging app exposure or production qualification.

## Next task

Continue the published v0.19 work packages: finish CMS onboarding/readiness and protected financial settings; complete email verification and disabled-by-default provider delivery contracts; resolve receipt completeness before integration; then qualify the exact integrated candidate. See docs/handover/CURRENT_CHECKPOINT.md.
