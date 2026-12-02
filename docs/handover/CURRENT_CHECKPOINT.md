# Current project checkpoint

Document version: 0.2.73
Updated: 2026-12-02

## Git and candidate

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `7a00243765971e681bdffb943987ee32f57371a1`; PRs #1–#44 are merged.
- PR #43 targets `develop`; published application candidate head: `12dc1babf21f1d5cde48810a6dca8f3e01cf0c6c`. Draft-guard engineering run `46828151999` validated the candidate metadata but intentionally skipped application jobs and failed the draft quality guard; it is not qualification. Frozen-spec run `46828152009` passed on this head. Full qualification has not run.
- PR #44 immutable receipts and receipt-line migration 0063 are integrated. Prior exact PR #44 engineering/frozen runs `46792622495` / `46792622489` passed; staging run `46808703232` applied 0062–0063.
- No force push was used. Candidate migrations 0064–0074 are not applied remotely.

## Owner amendment and target

Owner decisions DEC-004–DEC-007 and effective requirements v0.19.0 are published. The target means **Engineering Completion and Owner Configuration Readiness**, not qualification, a 1.0.0 release, or production authorization.

The owner approved email verification and deferred authenticator-app MFA. Email verification is not MFA. The temporary Resend sender is `NONNA Café <nonna@astarianhq.com>`; monitored reply-to remains unsupplied. Actual business, menu, employee, bank, tax and media values remain unset. No live provider message was sent.

## Infrastructure and migration state

- Existing health-only staging Preview: https://staging-nonna.admin-developer4562.workers.dev
- Previously verified boundary: `/healthz` returns HTTP 200; application routes return HTTP 404. Production is untouched.
- Canonical develop and staging D1 are through 0063. PR #43 candidate contains 0064–0074 for waitlist, manual orders, private-event conversion/deposits, email/provider acceptance, weekly reporting, employee privacy dispositions and synthetic payment-evidence access/restore.
- No candidate migration, full application exposure, production deployment, unrelated DNS/provider change, new resource, or additional charge has occurred.

## CLOUD-001

Runtime acceptance is verified in this task: restricted/enforced egress, allowed registry HTTP 200, harmless unlisted `example.org` denied at proxy CONNECT with HTTP 403, GitHub and Wrangler authentication successful with output suppressed. No credential value was printed. Publisher-only confirmation of owner-private visibility and exact published setup/start editor values remains open.

## Candidate work and verification

PR #43 includes source-backed readiness for 15 configuration categories, resumable iPad owner setup, an approved payment-QR picker, protected bank/tax/receipt settings, waitlist and staff-entered orders, weekly/year-long aggregate reporting, event deposit credit, email verification, disabled-by-default Resend/LINE adapters, privacy pagination and synthetic restore reconciliation. Source tests were added for year-long monthly reporting and CMS/media selection.

Full engineering and exact-candidate qualification are pending. Focused privacy checks passed on its isolated source branch; the new report and CMS browser assertions have not yet run remotely. Full local suites were not repeated because dependencies are absent.

## Remaining external gates

Actual restaurant configuration and employee enrollment; protected application activation; physical iPad/printer acceptance; bank/tax verification; monitored reply-to; live Resend/LINE delivery; owner/legal privacy activation; independent security assessment; provider-native encrypted recovery; branding/media publication; production domain and explicit production approval. Authenticator-app MFA remains owner-deferred with residual risk. Production deployment and application release 1.0.0 remain prohibited.

## Next action

Finish the concise status/documentation checkpoint, mark PR #43 ready, qualify its exact head remotely, resolve only actual failures, integrate without rewriting history, then verify the existing guarded staging migration/health-only workflow. See [IPAD_OWNER_SETUP.md](IPAD_OWNER_SETUP.md) for the owner continuation path.
