# Project status

Document version: 0.2.73
Updated: 2026-12-02

Application version: 0.1.0 (unreleased)
Effective specification: 0.2.0 (immutable)
Engineering target: 0.19.0 — Engineering Completion and Owner Configuration Readiness; not qualified

## Integrated checkpoint

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `7a00243765971e681bdffb943987ee32f57371a1`. PRs #1–#44 are merged. Open draft PR #43 targets `develop`; current published head is `5e4e139` (full SHA recorded in the handover checkpoint) and is not qualified. PR #44 is integrated; its receipt completeness guard is migration 0063, and guarded staging run 46808703232 applied migrations 0062–0063.
- PR #40 added source-backed preparation, delivery and cleaning readiness. It added no migration.
- Post-merge staging run 46779508896 passed exact provenance and deployed the existing health-only Preview. No migrations were pending. The Preview returned HTTP 200 at /healthz and HTTP 404 at /, /admin/, /staff/, /api/v1/auth and /api/v1/admin. Production is untouched.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev

## CLOUD-001

Runtime acceptance is verified in this task: the managed environment reports connected/current and restricted/enforced outbound policy; the allowlisted npm registry returned HTTP 200 and unlisted example.org was denied at proxy CONNECT with HTTP 403. GitHub identity and Wrangler authentication succeeded with outputs suppressed. No credential values were printed.

Reusable setup/start instructions and the WebKit library workaround remain documented in docs/handover/CODEX_CLOUD.md. CLOUD-001 remains open only for publisher confirmation of owner-private visibility and exact published setup/start editor values.

## Acceptance and qualification

Registry 0.2.73 tracks 101 tasks: 91 complete, 10 in progress and 0 not started (90.1%). The v0.19 candidate adds source-backed readiness, resumable owner setup, protected bank/tax/receipt settings, waitlist and staff-entered orders, immutable receipts, weekly settlement reporting, event-deposit allocation, email verification, disabled-by-default Resend/LINE adapters and synthetic privacy restore reconciliation. Exact qualification remains pending. Owner decisions are recorded in DEC-004–DEC-007; email verification is not MFA and production identity remains gated.

PR #40 engineering verified 135 unit tests and 75 Playwright cases across Chromium, Firefox and WebKit. One cleaning-carrier case timed out once and passed on retry; the focused wait adjustment was later integrated through a qualified follow-up. The current v0.19 candidate has not run full engineering qualification. Prior clean-checkout evidence remains preserved and was not repeated.

## Milestones

| Milestone | Engineering state |
| --- | --- |
| 0.10.0 Employees and central configuration | Candidate includes resumable CMS setup, employee lifecycle and synthetic email verification; exact qualification pending |
| 0.11.0 Tables and dining sessions | Synthetic implementation integrated; not release-qualified |
| 0.12.0 QR ordering and customer service | Synthetic implementation integrated; not release-qualified |
| 0.13.0 Kitchen and beverages | Synthetic implementation integrated; not release-qualified |
| 0.14.0 Fulfillment and cleaning | Synthetic implementation integrated; not release-qualified |
| 0.15.0 Billing and payments | Synthetic implementation integrated; not release-qualified |
| 0.16.0 LINE and reconciliation | Synthetic implementation integrated; live provider remains disabled |
| 0.17.0 Integrated RMS | Synthetic integration present; RMSQA-001 remains open |
| 0.18.0 Previous RMS target | Candidate work carries forward; not independently qualified |
| 0.19.0 Engineering completion and owner configuration readiness | In progress; exact candidate qualification pending |
| 1.0.0 Production release | Not started; explicit owner approval required |

## External gates

Actual restaurant values, employee enrollment, bank/tax setup, physical iPad and printer acceptance, monitored reply-to, live Resend/LINE delivery, owner/legal privacy activation, independent security review, provider-native recovery, brand publication and production authorization remain open. Authenticator-app MFA is deferred by the owner with residual risk recorded. Synthetic acceptance does not establish staging app exposure or production qualification.

## Next task

Reconcile any final source-backed CMS/provider/acceptance gap, then qualify PR #43 at its exact ready head, integrate without rewriting history, and verify the guarded health-only staging job. See docs/handover/CURRENT_CHECKPOINT.md.
