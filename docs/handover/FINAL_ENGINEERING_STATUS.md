# NONNA final engineering status

Updated: 2026-12-03

## Current status

Milestone 0.19.0 — Engineering Completion and Owner Configuration Readiness — is **not qualified**. PR #53 remains the latest qualified application runtime and its guarded health-only staging smoke passed. PR #55 is integrated as a docs/registry-only change after exact checks. PR #56 is an unqualified draft containing partial AUTH-G-01 session resolution, password sign-in and protected email verification. Nine registered tasks and substantial gap-register and external acceptance remain open. Application 0.1.0 is unreleased. Production deployment is prohibited.

## Repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch and SHA: develop at 2129953094ab4bda766ac9e4620ad668e488015e; tree dff78c605b243f1b576ab67879b39bc60760e653.
- PR #55 head 484ffe5d2b230a80b2ea7d93f4b5fe4ff6c7cafe has the same merge tree; exact engineering 46986306967 and frozen-spec 46986307176 passed. It updates documentation and registry only.
- PR #53 exact qualified head: 95c57250d924ce661e0e2dcc47ddaf472a9d57e9, same tree as integrated develop; merge commit bed393b3346aa5afa9226fd3c206c725457c4eaf.
- PR #50's service-day synchronization correction and PR #51's development-auth isolation regression are integrated. PR #52 is closed unmerged after its intended source was confirmed in the later integrated change. PRs #46–#48 were consolidated through #49 and are not claimed as individually merged.
- PR #56 is the only open PR. Source `47ce27498d670008cc0cc068260a30a87fb2f3c6` (tree `d4623a950b967935da77998bd4b995bc67f5a28e`) adds staging-gated protected owner/marketing email-verification request/completion before password sign-in. Focused credential-auth tests passed 11/11; targeted lint, typecheck, build and replay 0001–0080 passed locally. Frozen-spec `46998829239` passed; engineering `46998829251` validated the candidate but hit the intentional draft qualification guard, skipping application jobs. This is not an application failure or full qualification. No live email, staging deployment or production action occurred. The candidate remains draft, unqualified and unintegrated; allowlisted owner provisioning, manager/staff PIN access and sign-in UI remain missing.
- Canonical task registry 0.2.79: 101 registered tasks, 92 complete, 9 in progress, zero not started; `PRIV-005` is complete for its registered synthetic engineering scope; the status is not 251-gap closure or a release-readiness percentage.
- Application 0.1.0, unreleased; effective/frozen specification 0.2.0; frozen 0.1.0 remains unchanged.

## Service-day qualification and tests

Integrated run 46929285113 initially failed 310/311, with one failure in tests/e2e/service-days.spec.ts. The log showed the เปิดให้บริการ heading missing. GitHub returned no artifacts for that run, so the trace/error-context and original API response are unavailable.

The evidence supports a test synchronization race, not a demonstrated application or financial defect. The old test's hidden-loading assertion could pass before the workspace component's asynchronous service-day request began. The PR #50 correction waits for GET /api/v1/staff/service-days/current, requires HTTP 200 and the inserted open service-day ID, Bangkok business date and status, then checks the loaded UI card and retains the open-state and UTC late-payment assertions. It changes test synchronization only.

For exact PR #53 head, engineering run 46971570966 passed 227 unit tests in 59 files and 88 browser scenarios: core 54, privacy/settings 7, restaurant-day/website 27. One core admin workflow saw a transient socket hang-up and passed on retry; there were no final failures. Frozen-spec run 46971570959 passed. Static/audit, specification, manifests, lint, TypeScript, build, recovery and quality aggregation passed. Recovery: 78 synthetic migrations, 8 R2 objects, 13 hashed files, 35.733 seconds. Production RPO/RTO were not measured.

## Implementation and traceability

The integrated source includes the existing website/CMS, reservations and notifications; receipt/financial records, payment verification reversal, zone/QR corrections and gap crosswalk; service-day synchronization; and feedback consent tied to the current published localized privacy revision. The feedback UI/API fail closed without a published notice and reject stale consent. Synthetic fixture privacy notices are unpublished by default and are explicitly published only in tests that need them.

The current task inventory and acceptance boundaries are in [TASKS.md](../../TASKS.md) and [tasks.json](../implementation/tasks.json). Source-derived browser/API routes and role journeys are in [ROUTES_AND_USER_FLOWS.md](ROUTES_AND_USER_FLOWS.md). Configuration keys, consumers, validation, publication and missing-value behavior are in [CONFIGURATION_CONSUMERS.md](../implementation/CONFIGURATION_CONSUMERS.md). The 251-entry / 17-category crosswalk is in [FULL_GAP_AUDIT.md](../implementation/FULL_GAP_AUDIT.md); only rows with direct evidence have been updated, and no blanket closure is claimed.

Remaining registered tasks: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, RMSQA-001, AUTH-EMAIL-001, and RESEND-001. The task inventory and 251 audit entries are not a complete release qualification; synthetic aggregate CI does not establish physical, legal, production, provider or security acceptance.

## Data and infrastructure

- Integrated/staging migration inventory: 0001–0078. Candidate migrations 0079–0080 are draft-only and have not been integrated or applied to staging.
- Guarded staging run 46973219445 passed provenance and deployed the existing health-only Preview. Integrated requalification was skipped because the tree matched the exact qualified PR candidate.
- Staging migration 0078_bill_payment_verification_reversals.sql was applied in run 46957003852; the later deployment reported no migrations pending. Preview: https://staging-nonna.admin-developer4562.workers.dev.
- Runner smoke verified /healthz status ok and HTTP 404 for /, /admin/, /staff/, /api/v1/auth, and /api/v1/admin. Direct egress from this Cloud task was blocked by its proxy (403); GitHub runner smoke is the current remote observation.
- Synthetic restore evidence covers 78 migrations, 8 R2 objects, 13 hashed backup files. Provider-native production restore and RPO/RTO remain unmeasured.
- Preserve one Worker nonna, isolated staging/production D1 and R2, existing managed credentials, and THB 0 additional expenditure. Production was not modified.

## Owner decisions and external acceptance

Actual restaurant, employee, bank and tax values remain unset. Keep the approved temporary Resend sender in managed provider configuration; do not put credentials or bank details in CMS, documentation or Git. Protected verification was tested with mock delivery only; live Resend/LINE delivery remains unauthorized. Email verification is not MFA; authenticator-app MFA is owner-deferred. No Cloudflare Access, Zero Trust or Turnstile is introduced.

Pending owner/external acceptance: actual business configuration and public copy/media; protected owner account activation; physical iPad, QR and receipt-printer workflows; actual bank and tax verification; live Resend and LINE tests; privacy/legal activation; independent technical security review; provider-native encrypted backup/recovery; CLOUD-001 publisher confirmation; and exact production candidate approval.

The authoritative G01–G13 definitions and current evidence are in RELEASE_QUALIFICATION.md. Those v1.0.0-RC gates remain pending as a whole; stop at G13 for explicit owner approval. Do not label v0.19.0 qualified or release v1.0.0.

## Continuation

**Next exact task:** implement allowlisted initial owner provisioning without public enrollment/default credentials/source secrets, then protected manager/staff PIN sign-in and an iPad sign-in UI. Keep all protected-auth flags false and staging health-only until the complete path is reviewed and exactly qualified.

For Codex Cloud, fetch develop, read this document and CURRENT_CHECKPOINT.md, use the pinned setup/preflight instructions in CODEX_CLOUD.md, and continue on a new feature branch. Do not reset historical SHAs or use local-PC credentials.
