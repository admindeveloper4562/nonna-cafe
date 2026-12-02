# Current project checkpoint

Document version: 0.2.72
Updated: 2026-12-02

## Git and candidate

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `988a1405a1e3720b9ca173f35fe95aaba3a3486a` (PRs #1–#42 merged).
- Draft integration PR #43: `835ea97b043c3996e0c1fd6ac4d77855229470ac`, based on current develop; full checks have not run on this exact head.
- Draft PR #44 receipt documents: `b73f0e94de3e6c6ec6c6edcc018edca183d64502`; exact engineering run `46792622495` and frozen-spec run `46792622489` passed. Review found receipt line truncation above 200 lines; fix the invariant before integration.
- Working branch `codex/dec02-final-engineering-package` is published and clean at the stated PR #43 head. No force push or production deploy.

## Owner amendment and target

Owner amendment DEC-004 and mutable effective requirements v0.19.0 are published in this candidate. Target 0.19.0 is **Engineering Completion and Owner Configuration Readiness**, not a qualification claim. The registry is 0.2.72 with 101 tasks: 91 complete, 10 in progress and 0 not started.

Email verification is approved for applicable owner/marketing identities and manager recovery. Authenticator-app MFA is owner-deferred; email verification is not MFA. Use the owner's verified `astarianhq.com` domain and fixed proposed sender `NONNA Café <nonna@astarianhq.com>` with live delivery disabled. Do not expose secrets or send actual messages. Unknown restaurant, employee, bank and tax values remain unset.

## Infrastructure and migration state

- Existing staging Preview: https://staging-nonna.admin-developer4562.workers.dev
- The Preview remains health-only: `/healthz` returns HTTP 200 and application routes return HTTP 404. Production resources are untouched.
- Integrated develop and staging D1 are through migration 0061. Candidate PR #43 contains 0062 receipt documents and 0063 waitlist. Migrations 0064–0067 are reserved for staff orders, event conversion/ledger and email verification; no remote migration has been applied.
- CLOUD-001 runtime network policy is verified `restricted`/`enforced`; the allowlisted registry was reachable, the harmless unlisted destination was denied, and GitHub/Wrangler authentication passed with output suppressed. Publisher confirmation of exact published Codex Cloud setup/start fields and private visibility remains open.

## Work in progress

- PR #43 combines reporting, readiness, table/waitlist/QR operations, receipt code, provider adapters and owner decision records. It is not qualified.
- Feature work is in isolated branches for CMS/onboarding, manual staff orders/event conversion, deposit and receipt integrity, employee email verification, provider adapters and operational notifications.
- Full E2E, migration and release qualification must run remotely against the final exact candidate. Existing evidence is preserved in `docs/implementation/EVIDENCE.md`; unchanged suites were not repeated locally.

## External gates

Actual restaurant setup, employee enrollment, physical iPad/printer testing, bank/tax verification, monitored reply-to, live Resend/LINE delivery, privacy/legal activation, independent security review, provider-native recovery, media publication and production authorization remain pending. Production application exposure and release 1.0.0 remain prohibited.

## Exact next task

Integrate the line-cap completeness guard with the receipt candidate, then continue the iPad setup wizard and protected payment/tax editors while email verification and provider work proceed. Qualify only a coherent exact candidate; keep staging health-only and production untouched.
