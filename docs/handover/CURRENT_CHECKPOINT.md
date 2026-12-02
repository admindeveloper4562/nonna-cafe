# Current project checkpoint

Updated: 2026-12-03

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Branch: develop; SHA bed393b3346aa5afa9226fd3c206c725457c4eaf; tree 72b7c6e6972d9db6418e85008f4d4b95cc06be0b.
- Registry 0.2.76: 101 tasks, 91 complete, 10 in progress, none not started. The 251-entry, 17-category gap register remains partially reconciled.
- PR #49 integrated the consolidated PR #46–#48 source. PR #50 integrated the service-day test synchronization fix. PR #51's local-only auth regression is present. PR #53 merged the feedback-consent revision. PR #46–#48 are not described as individual merges; PR #52 was closed unmerged after source preservation. No open PRs were returned by the current GitHub CLI query.
- PR #53 qualified head 95c57250d924ce661e0e2dcc47ddaf472a9d57e9, tree 72b7c6e6972d9db6418e85008f4d4b95cc06be0b, equals integrated develop's tree.

## Service-day failure and correction

Integrated run 46929285113 passed 310/311; the one failing scenario was the Bangkok-midnight service-day browser test. The log reports a missing เปิดให้บริการ heading. Its trace and error-context were not uploaded, so the original request response cannot be recovered from that run.

The evidence supports a test synchronization race: the service-day component loads status asynchronously after the workspace button is selected, while the prior hidden-loading assertion could pass before the component/request was active. PR #50 changed only the test: wait for GET /api/v1/staff/service-days/current, require HTTP 200 and the expected seeded open record, then check the loaded card and existing heading/date/UTC payment assertions. The API returns the open day before closed days, and the test seeds the previous Bangkok business date using Asia/Bangkok; midnight handling and financial behavior are unchanged. The corrected scenario passed in exact remote qualification.

## Exact candidate qualification

- PR #53 exact engineering run 46971570966: static/unit 227/227 across 59 files; browser 88 successful scenarios (54 core, 7 privacy/settings, 27 restaurant-day/website). One core admin workflow encountered a socket hang-up on its first attempt and passed on retry; zero final failures. Aggregate quality passed.
- Frozen-spec run 46971570959: passed for the same PR #53 head.
- Synthetic recovery in the engineering run: 78 migrations, 8 R2 objects, 13 hashed files, 35.733 seconds. Production RPO/RTO were not measured.
- Integrated tree provenance is exact: merge commit bed393b3346aa5afa9226fd3c206c725457c4eaf has the same tree as PR #53 head 95c57250d924ce661e0e2dcc47ddaf472a9d57e9.

## Staging and infrastructure

- Guarded staging workflow 46973219445 passed exact-tree provenance, binding validation, deployment and smoke. Integrated requalification was skipped because the integrated tree matched the qualified candidate.
- Migration 0078_bill_payment_verification_reversals.sql had been applied in guarded run 46957003852; run 46973219445 reported no migrations pending.
- Preview: https://staging-nonna.admin-developer4562.workers.dev. The successful GitHub runner smoke verified GET /healthz status ok and HTTP 404 for /, /admin/, /staff/, /api/v1/auth, and /api/v1/admin. The current Cloud task's direct proxy request to this host is blocked with 403; the runner's deployment smoke is the current remote evidence.
- Production Worker, D1 and R2 were untouched. No live Resend/LINE messages were sent. No additional resource or spend was introduced.

## Remaining gates and next task

Actual restaurant/employee/bank/tax values, approved public content, protected owner activation, physical iPad/QR/printer acceptance, live provider verification, privacy/legal activation, independent security review, provider-native encrypted recovery, CLOUD-001 publisher confirmation, and exact production release approval remain pending. Email verification is not MFA; authenticator-app MFA is owner-deferred. Keep staging health-only and production undeployed.

**Next task:** design and implement the protected non-local owner/manager authentication path behind explicit disabled-by-default activation, preserving local synthetic-only endpoints and strict staging/production data isolation. Do not expose the full app before security qualification.
