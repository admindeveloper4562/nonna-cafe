# Current project checkpoint

Document version: 0.2.73
Updated: 2026-12-02

## Git and candidate

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `7a00243765971e681bdffb943987ee32f57371a1` (PRs #1–#44 merged).
- Draft integration PR #43: current coherent candidate is being published to `develop` and is not yet qualified. The earlier draft-guard run on `4a5a0343ab3c31056fb71768044386ac4b9c5a34` deliberately skipped application qualification and is not a pass. Record the exact ready-head SHA and run IDs after qualification.
- PR #44 receipt documents are integrated. Exact engineering run `46792622495` and frozen-spec run `46792622489` passed its prior head; migration 0063 adds the receipt completeness invariant and was applied to staging by guarded run `46808703232`.
- Candidate branch `codex/dec02-final-engineering-package` is published. Candidate merge commit `5e4e139` includes the synthetic payment-evidence access/restore slice; no force push or production deploy.

## Owner amendment and target

Owner decisions DEC-004–DEC-007 and mutable effective requirements v0.19.0 are published in this candidate. Target 0.19.0 is **Engineering Completion and Owner Configuration Readiness**, not a qualification claim. The registry is 0.2.73 with 101 tasks: 91 complete, 10 in progress and 0 not started.

Email verification is approved for applicable owner/marketing identities and manager recovery. Authenticator-app MFA is owner-deferred; email verification is not MFA. Use the owner's verified `astarianhq.com` domain and fixed proposed sender `NONNA Café <nonna@astarianhq.com>` with live delivery disabled. Do not expose secrets or send actual messages. Unknown restaurant, employee, bank and tax values remain unset.

## Infrastructure and migration state

- Existing staging Preview: https://staging-nonna.admin-developer4562.workers.dev
- The Preview remains health-only: `/healthz` returns HTTP 200 and application routes return HTTP 404. Production resources are untouched.
- Integrated develop and staging D1 are through migration 0063. Candidate PR #43 contains migrations 0064–0074 for waitlist, staff-entered orders, event conversion/deposits, email/provider acceptance, weekly reports, employee privacy and synthetic payment-evidence access/restore. These are candidate-only and not applied remotely.
- CLOUD-001 runtime network policy is verified `restricted`/`enforced`; the allowlisted registry was reachable, the harmless unlisted destination was denied, and GitHub/Wrangler authentication passed with output suppressed. Publisher confirmation of exact published Codex Cloud setup/start fields and private visibility remains open.

## Work in progress

- PR #43 combines reporting, readiness, table/waitlist/QR operations, receipts, employee lifecycle, email/provider adapters, operational notifications, settlement/deposit reporting, and synthetic privacy restore. It is not qualified.
- Exact full CI and frozen-spec verification are the next merge gate. After integration, run the authorized staging migration/smoke workflow and confirm the same health-only URL boundary.
- Full E2E, migration and release qualification must run remotely against the final exact candidate. Existing evidence is preserved in `docs/implementation/EVIDENCE.md`; unchanged suites were not repeated locally.

## External gates

Actual restaurant setup, employee enrollment, physical iPad/printer testing, bank/tax verification, monitored reply-to, live Resend/LINE delivery, privacy/legal activation, independent security review, provider-native recovery, media publication and production authorization remain pending. Production application exposure and release 1.0.0 remain prohibited.

## Exact next task

Reconcile any final source-backed CMS/provider/acceptance gap, then qualify PR #43 at its exact ready head, integrate and check the guarded staging migration/health-only run. The next development task after v0.19 engineering is external owner configuration through the protected iPad CMS, not production deployment. See `docs/handover/IPAD_OWNER_SETUP.md`.
