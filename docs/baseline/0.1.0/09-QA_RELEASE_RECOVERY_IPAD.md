<b>Document ID:</b> NONNA-SPEC-09 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Quality policy

No speed-over-quality, no fake passes or skipped blocker checks. Test critical business flows rather than copying BK's historical 3600 test count. Evidence links exact SHA, version, environment, fixture, date, expected/actual, pass/fail and reviewer. Staging only for destructive/load tests unless explicitly approved.

## Acceptance catalog

QA-01 typecheck/lint/build/lockfile/reproducibility; QA-02 unit money, dates, locale, transition and attribution; QA-03 D1 migrations new and upgrade, R2 private/public boundaries; QA-04 public home/menu/gallery/locale/navigation and mobile; QA-05 booking request/duplicate/concurrent confirm/decline/arrive/no-show; QA-06 CMS draft/preview/publish/rollback and stale revision; QA-07 image upload failures, approved vs unknown rights, alt text; QA-08 campaign links/QR/unique redemption and verified reports; QA-09 auth recovery, RBAC, CSRF, XSS, SQL injection, rate limiting; QA-10 browser WebKit and physical iPad Safari portrait/landscape, touch keyboard uploads and exports; QA-11 accessibility keyboard, focus, contrast, zoom, reduced motion; QA-12 performance lab and staging concurrency; QA-13 backup to isolated restore and rollback; QA-14 monitoring/alerts/provider outage; QA-15 owner UAT and approved content; QA-16 production smoke non-destructive after approval.

## Release gates

All P0 tests pass; no critical/high blocker defects; documented lab performance and accessibility evidence; no secret leakage; migration plan; tested restore; physical iPad test; authorised owner approval; precise version SHA and artifact, changelog and document manifest. Field Core Web Vitals targets only verified after sufficient traffic. P1 behind disabled flags until acceptance.

## Pipeline

PR checks -> review -> merge develop under approval -> staging artifact -> qualify exact SHA -> release record -> approval -> verify backup -> additive migrations -> deploy same artifact -> domain/API/menu/admin/booking smoke -> monitor -> record status. Production secrets/DNS/migrations/billing require authority. Rollback if elevated 5xx, auth failure, lost bookings, incorrect published pricing or data exposure: disable feature, revert app artifact, restore data only after impact review because valid new transactions can be lost.

## Backup and DR

Proposed daily encrypted D1 backup plus pre-migration snapshot; R2 inventory/checksum and separate restricted backup; preserve version/SHA/schema and separate recovery credentials. Test restore into isolated environment before launch, check counts/relationships/assets and critical workflows. Proposed RPO ≤24h, RTO ≤4h subject to tested feasibility/owner approval, not SLA. Report last backup, restore evidence and alert failures. Never expose backups publicly or overwrite production by default.

## iPad-only checklist

- Owner and maintainer sign in with recovery method; verify roles.
- Edit Thai/English page and menu, upload from Photos/Files, preview/publish, revert revision.
- Confirm/cancel/arrive booking, disable booking switch, export report.
- Review campaign, create QR, enter daily figures, retrieve weekly report.
- Inspect CI/PR and staging from Safari, approve authorised release, verify rollback controls.
- Inspect Cloudflare monitoring, backup status, isolated restore procedure and fallback contact.
- Test with PC powered off; failure blocks affected release feature.<br />Fallback: official Facebook/LINE/phone, paper menu, manual reservations, daily records; reconcile once recovered. Cloud coding access optional, not an essential runtime dependency.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded QA, release, backup and iPad runbook dossier — baseline completion

<b>Version 0.1.0 — explicitly authorized completion before final freeze.</b> Original content above remains intact. Quality is a release condition, not a deadline trade-off. BK's documented extensive QA is a process reference, not a requirement to duplicate 3600 cases. Every result must trace exact candidate SHA, artifact, version, environment, fixture, expected and observed result. P0 failures block the affected release scope; P1 remains disabled until qualified. Only synthetic data and authorized isolated staging for destructive and load testing; production smoke is non-destructive and separately approved. Proposed RPO ≤24h and RTO ≤4h are subject to verified feasibility and owner approval, not an SLA.

<table-of-contents />

## Operating lifecycle

```mermaid
flowchart TD
    N0[Exact candidate SHA]
    N1[Automated qualification]
    N2[Staging and physical iPad]
    N3[Owner approval and restore proof]
    N4[Production smoke]
    N5[Monitor or recover]
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N3 --> N4
    N4 --> N5
```

All subsequent cases are design and operating requirements with explicit evidence. Actual outcomes are recorded separately. No deadline permits bypassing approval, security, rights, restoration or quality gates.

## Embedded overview graphic

<embed source="notion-file-block://4246d0ef-3a02-8119-b2a2-d356439cbb2c/532d5bb9-b7cf-4d46-b16f-d7dc97d0f196?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-spec-09-visual-v0.1.0.html" />

## 09.01 — QA-01 reproducible build

<b>Scenario / task ID:</b> NONNA-09-001 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer opens pull request. Before proceeding, establish exact SHA, lockfile, supported Node and pinned tools. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Clean checkout, dependency install, typecheck, lint, build, test and hash artifact; record versions and build output. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer opens pull request |
| Prerequisites | Exact SHA, lockfile, supported Node and pinned tools |
| Action | Clean checkout, dependency install, typecheck, lint, build, test and hash artifact; record versions and build output |
| Adverse condition | Untracked file, lock mismatch or build fails |
| Recovery | Stop candidate, fix in focused PR, rebuild and qualify new SHA |
| Evidence | CI logs, artifact hash and manifest |
| Completion condition | Build reproducible from exact source and no hidden local dependency |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is untracked file, lock mismatch or build fails. The prescribed response is Stop candidate, fix in focused PR, rebuild and qualify new SHA. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review untracked file, lock mismatch or build fails; confirm the documented recovery or escalation. |
| Evidence record | CI logs, artifact hash and manifest; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Build reproducible from exact source and no hidden local dependency |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.02 — QA-01 baseline integrity

<b>Scenario / task ID:</b> NONNA-09-002 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: CI validates release documents. Before proceeding, establish frozen v0.1.0 canonical export and SHA-256 manifest. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Compare immutable docs, SemVer and release mapping; ensure addenda separately versioned and approved. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | CI validates release documents |
| Prerequisites | Frozen v0.1.0 canonical export and SHA-256 manifest |
| Action | Compare immutable docs, SemVer and release mapping; ensure addenda separately versioned and approved |
| Adverse condition | Frozen file differs or version reused |
| Recovery | Fail check; investigate canonical snapshot and register incident |
| Evidence | Manifest diff, checksum report and version test |
| Completion condition | No silent baseline edit reaches release |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is frozen file differs or version reused. The prescribed response is Fail check; investigate canonical snapshot and register incident. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review frozen file differs or version reused; confirm the documented recovery or escalation. |
| Evidence record | Manifest diff, checksum report and version test; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No silent baseline edit reaches release |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.03 — QA-02 unit money and dates

<b>Scenario / task ID:</b> NONNA-09-003 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Backend developer tests calculations. Before proceeding, establish synthetic satang values, THB and ICT date fixtures. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Assert integer validation, rounding at presentation, local-to-UTC conversion, day boundaries, null denominator and invalid input. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Backend developer tests calculations |
| Prerequisites | Synthetic satang values, THB and ICT date fixtures |
| Action | Assert integer validation, rounding at presentation, local-to-UTC conversion, day boundaries, null denominator and invalid input |
| Adverse condition | Negative or fractional satang, midnight mismatch |
| Recovery | Reject invalid values, correct implementation and rerun unit/integration |
| Evidence | Deterministic fixture assertions |
| Completion condition | Money and calendar semantics remain consistent |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is negative or fractional satang, midnight mismatch. The prescribed response is Reject invalid values, correct implementation and rerun unit/integration. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review negative or fractional satang, midnight mismatch; confirm the documented recovery or escalation. |
| Evidence record | Deterministic fixture assertions; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Money and calendar semantics remain consistent |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.04 — QA-02 transition and idempotency

<b>Scenario / task ID:</b> NONNA-09-004 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: QA tests booking and redemption domain. Before proceeding, establish synthetic pending/confirmed/cancelled and unique request keys. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Assert allowed and forbidden transitions, repeated matching key, conflicting payload and event revision order. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | QA tests booking and redemption domain |
| Prerequisites | Synthetic pending/confirmed/cancelled and unique request keys |
| Action | Assert allowed and forbidden transitions, repeated matching key, conflicting payload and event revision order |
| Adverse condition | Duplicate action changes state twice |
| Recovery | Block release, repair guarded operation and test persistence |
| Evidence | State matrix and committed row assertions |
| Completion condition | No unauthorized transition or duplicate committed outcome |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is duplicate action changes state twice. The prescribed response is Block release, repair guarded operation and test persistence. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review duplicate action changes state twice; confirm the documented recovery or escalation. |
| Evidence record | State matrix and committed row assertions; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No unauthorized transition or duplicate committed outcome |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.05 — QA-03 fresh schema and migrations

<b>Scenario / task ID:</b> NONNA-09-005 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Maintainer tests database evolution. Before proceeding, establish ordered additive SQL migrations and previous schema fixture. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Create clean DB, apply migrations sequentially, verify constraints, indexes, row counts and upgrade from prior release. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Maintainer tests database evolution |
| Prerequisites | Ordered additive SQL migrations and previous schema fixture |
| Action | Create clean DB, apply migrations sequentially, verify constraints, indexes, row counts and upgrade from prior release |
| Adverse condition | Migration edits history or breaks prior valid data |
| Recovery | Write forward repair, restore isolated fixture, repeat clean and upgrade tests |
| Evidence | Migration hashes, schema inventory and checks |
| Completion condition | Schema reproducible and existing valid records preserved |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is migration edits history or breaks prior valid data. The prescribed response is Write forward repair, restore isolated fixture, repeat clean and upgrade tests. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review migration edits history or breaks prior valid data; confirm the documented recovery or escalation. |
| Evidence record | Migration hashes, schema inventory and checks; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Schema reproducible and existing valid records preserved |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.06 — QA-03 R2 isolation

<b>Scenario / task ID:</b> NONNA-09-006 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Tester uploads synthetic media. Before proceeding, establish separate private originals and approved derivative path. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Verify object key scope, upload token expiry, private access rejection, approved public derivative and no public listing. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Tester uploads synthetic media |
| Prerequisites | Separate private originals and approved derivative path |
| Action | Verify object key scope, upload token expiry, private access rejection, approved public derivative and no public listing |
| Adverse condition | Private original reachable or wrong environment binding |
| Recovery | Disable affected path, fix policy, invalidate cache and retest |
| Evidence | Storage access matrix and binding verification |
| Completion condition | Private assets inaccessible publicly |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is private original reachable or wrong environment binding. The prescribed response is Disable affected path, fix policy, invalidate cache and retest. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review private original reachable or wrong environment binding; confirm the documented recovery or escalation. |
| Evidence record | Storage access matrix and binding verification; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Private assets inaccessible publicly |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.07 — QA-04 public route and locale

<b>Scenario / task ID:</b> NONNA-09-007 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Tester visits website without login. Before proceeding, establish approved synthetic Thai and English content, future locales disabled. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Verify homepage/menu/story/experience/gallery/visit pages, canonical path, metadata, no-JS essential content and direct links. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Tester visits website without login |
| Prerequisites | Approved synthetic Thai and English content, future locales disabled |
| Action | Verify homepage/menu/story/experience/gallery/visit pages, canonical path, metadata, no-JS essential content and direct links |
| Adverse condition | Missing page or unpublished locale indexed |
| Recovery | Fix route/projection, staging noindex and sitemap; retest |
| Evidence | Route matrix, screenshots and HTML assertions |
| Completion condition | All qualified routes expose approved locale content only |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is missing page or unpublished locale indexed. The prescribed response is Fix route/projection, staging noindex and sitemap; retest. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review missing page or unpublished locale indexed; confirm the documented recovery or escalation. |
| Evidence record | Route matrix, screenshots and HTML assertions; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | All qualified routes expose approved locale content only |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.08 — QA-04 menu workflow

<b>Scenario / task ID:</b> NONNA-09-008 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Customer explores actual-like synthetic dishes. Before proceeding, establish categories, reviewed translations, price and availability fixtures. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Search Thai/English, filter, open item, sold-out state, price change through CMS and cache update. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Customer explores actual-like synthetic dishes |
| Prerequisites | Categories, reviewed translations, price and availability fixtures |
| Action | Search Thai/English, filter, open item, sold-out state, price change through CMS and cache update |
| Adverse condition | Wrong price, broken search or old sold-out state |
| Recovery | Hold feature, fix data binding and cache invalidation |
| Evidence | E2E UI plus database and public response comparison |
| Completion condition | Menu reflects authoritative approved data |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is wrong price, broken search or old sold-out state. The prescribed response is Hold feature, fix data binding and cache invalidation. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review wrong price, broken search or old sold-out state; confirm the documented recovery or escalation. |
| Evidence record | E2E UI plus database and public response comparison; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Menu reflects authoritative approved data |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.09 — QA-05 reservation submission

<b>Scenario / task ID:</b> NONNA-09-009 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Tester requests table on mobile. Before proceeding, establish owner policy represented by approved staging configuration and synthetic contact. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Submit valid local time/party, verify pending receipt and durable row; double tap and retry same key. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Tester requests table on mobile |
| Prerequisites | Owner policy represented by approved staging configuration and synthetic contact |
| Action | Submit valid local time/party, verify pending receipt and durable row; double tap and retry same key |
| Adverse condition | No row despite success or duplicate pending requests |
| Recovery | Repair acknowledgment and idempotency; clear synthetic fixtures |
| Evidence | Browser trace, request ID and DB assertions |
| Completion condition | One valid pending request, never false confirmation |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is no row despite success or duplicate pending requests. The prescribed response is Repair acknowledgment and idempotency; clear synthetic fixtures. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review no row despite success or duplicate pending requests; confirm the documented recovery or escalation. |
| Evidence record | Browser trace, request ID and DB assertions; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | One valid pending request, never false confirmation |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.10 — QA-05 concurrent confirmation

<b>Scenario / task ID:</b> NONNA-09-010 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Two authorized staff sessions act simultaneously. Before proceeding, establish synthetic constrained capacity and pending requests. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Parallel confirm same and overlapping requests; verify exactly allowed allocation, conflicts and no lost events. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Two authorized staff sessions act simultaneously |
| Prerequisites | Synthetic constrained capacity and pending requests |
| Action | Parallel confirm same and overlapping requests; verify exactly allowed allocation, conflicts and no lost events |
| Adverse condition | Overbooking or stale write accepted |
| Recovery | Block reservation feature, qualify atomic guard or coordination design |
| Evidence | Parallel execution evidence and allocation invariants |
| Completion condition | Capacity policy respected under concurrency |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is overbooking or stale write accepted. The prescribed response is Block reservation feature, qualify atomic guard or coordination design. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review overbooking or stale write accepted; confirm the documented recovery or escalation. |
| Evidence record | Parallel execution evidence and allocation invariants; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Capacity policy respected under concurrency |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.11 — QA-05 booking recovery

<b>Scenario / task ID:</b> NONNA-09-011 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Staff confirms/declines/cancels/arrives. Before proceeding, establish allowed state transitions and simulated provider failure. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Verify committed state, release capacity, no-show and arrival counts; notification outbox failure independent. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Staff confirms/declines/cancels/arrives |
| Prerequisites | Allowed state transitions and simulated provider failure |
| Action | Verify committed state, release capacity, no-show and arrival counts; notification outbox failure independent |
| Adverse condition | Provider unavailable or duplicate callback |
| Recovery | Show manual follow-up, retain authoritative state and retry safely |
| Evidence | State transitions, outbox and staff UI trace |
| Completion condition | Booking status not coupled to message delivery |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is provider unavailable or duplicate callback. The prescribed response is Show manual follow-up, retain authoritative state and retry safely. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review provider unavailable or duplicate callback; confirm the documented recovery or escalation. |
| Evidence record | State transitions, outbox and staff UI trace; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Booking status not coupled to message delivery |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.12 — QA-06 CMS draft and publication

<b>Scenario / task ID:</b> NONNA-09-012 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Marketing and reviewer use admin. Before proceeding, establish named synthetic roles and content revisions. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Draft, preview, review, approve, publish; verify public pointer and audit; attempt unapproved publication. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Marketing and reviewer use admin |
| Prerequisites | Named synthetic roles and content revisions |
| Action | Draft, preview, review, approve, publish; verify public pointer and audit; attempt unapproved publication |
| Adverse condition | Marketing publishes without permission or draft leaks |
| Recovery | Block release, correct authorization and publication query |
| Evidence | Role matrix, revision records and public response |
| Completion condition | Only approved current revision is public |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is marketing publishes without permission or draft leaks. The prescribed response is Block release, correct authorization and publication query. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review marketing publishes without permission or draft leaks; confirm the documented recovery or escalation. |
| Evidence record | Role matrix, revision records and public response; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Only approved current revision is public |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.13 — QA-06 stale edit and rollback

<b>Scenario / task ID:</b> NONNA-09-013 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Two editors update same page. Before proceeding, establish expected revision and prior approved snapshot. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Save first edit, submit stale second edit, verify conflict; restore previous allowed revision with audit. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Two editors update same page |
| Prerequisites | Expected revision and prior approved snapshot |
| Action | Save first edit, submit stale second edit, verify conflict; restore previous allowed revision with audit |
| Adverse condition | Silent overwrite or revoked asset restored |
| Recovery | Fix optimistic control and rights recheck |
| Evidence | Conflict and rollback trace |
| Completion condition | History immutable, no unsafe restoration |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is silent overwrite or revoked asset restored. The prescribed response is Fix optimistic control and rights recheck. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review silent overwrite or revoked asset restored; confirm the documented recovery or escalation. |
| Evidence record | Conflict and rollback trace; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | History immutable, no unsafe restoration |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.14 — QA-07 upload validation

<b>Scenario / task ID:</b> NONNA-09-014 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Creator uploads from Files/Photos. Before proceeding, establish synthetic approved and malformed image fixtures. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Test normal upload, interrupted transfer, checksum, oversized, MIME mismatch, expiry and private original access. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Creator uploads from Files/Photos |
| Prerequisites | Synthetic approved and malformed image fixtures |
| Action | Test normal upload, interrupted transfer, checksum, oversized, MIME mismatch, expiry and private original access |
| Adverse condition | Bad file publicly available or success before finalize |
| Recovery | Quarantine and correct validation; verify safe retry |
| Evidence | Upload ledger, object verification and actual iPad test |
| Completion condition | Unverified media remains private |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is bad file publicly available or success before finalize. The prescribed response is Quarantine and correct validation; verify safe retry. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review bad file publicly available or success before finalize; confirm the documented recovery or escalation. |
| Evidence record | Upload ledger, object verification and actual iPad test; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Unverified media remains private |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.15 — QA-07 media fidelity and rights

<b>Scenario / task ID:</b> NONNA-09-015 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Reviewer assesses photo placement. Before proceeding, establish source, derivative, rights and alt metadata. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Compare before/after, desktop/mobile crop, approved vs unknown/revoked rights and cache behavior. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Reviewer assesses photo placement |
| Prerequisites | Source, derivative, rights and alt metadata |
| Action | Compare before/after, desktop/mobile crop, approved vs unknown/revoked rights and cache behavior |
| Adverse condition | Invented facility or revoked media remains visible |
| Recovery | Reject derivative, replace with approved actual source, invalidate affected placement |
| Evidence | Visual review, rights audit and public URL check |
| Completion condition | Accurate authorized image only |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is invented facility or revoked media remains visible. The prescribed response is Reject derivative, replace with approved actual source, invalidate affected placement. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review invented facility or revoked media remains visible; confirm the documented recovery or escalation. |
| Evidence record | Visual review, rights audit and public URL check; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Accurate authorized image only |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.16 — QA-08 campaign and QR

<b>Scenario / task ID:</b> NONNA-09-016 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Marketing creates approved synthetic campaign. Before proceeding, establish unique slug, active period, terms and destination. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Generate UTM/QR, scan mobile, test expiry and pause, record source and native publish fallback. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Marketing creates approved synthetic campaign |
| Prerequisites | Unique slug, active period, terms and destination |
| Action | Generate UTM/QR, scan mobile, test expiry and pause, record source and native publish fallback |
| Adverse condition | Invalid redirect, expired promotion still active |
| Recovery | Correct destination/expiry and preserve truthful archived route |
| Evidence | QR decode, link and campaign state evidence |
| Completion condition | Customer lands on accurate campaign page |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is invalid redirect, expired promotion still active. The prescribed response is Correct destination/expiry and preserve truthful archived route. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review invalid redirect, expired promotion still active; confirm the documented recovery or escalation. |
| Evidence record | QR decode, link and campaign state evidence; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Customer lands on accurate campaign page |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.17 — QA-08 redemption and reports

<b>Scenario / task ID:</b> NONNA-09-017 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Staff records voucher and manager enters figures. Before proceeding, establish synthetic campaign, unique code, transaction reference and daily metrics. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Test parallel redemption, duplicate code, missing denominator and CSV output; reconcile totals. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Staff records voucher and manager enters figures |
| Prerequisites | Synthetic campaign, unique code, transaction reference and daily metrics |
| Action | Test parallel redemption, duplicate code, missing denominator and CSV output; reconcile totals |
| Adverse condition | Double-counted visit or estimate presented verified |
| Recovery | Repair dedupe, provenance and calculations; rerun |
| Evidence | DB and report reconciliation, export fixture |
| Completion condition | Report uses actual source definitions |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is double-counted visit or estimate presented verified. The prescribed response is Repair dedupe, provenance and calculations; rerun. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review double-counted visit or estimate presented verified; confirm the documented recovery or escalation. |
| Evidence record | DB and report reconciliation, export fixture; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Report uses actual source definitions |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.18 — QA-09 authentication and roles

<b>Scenario / task ID:</b> NONNA-09-018 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: QA tests each account capability. Before proceeding, establish synthetic owner/manager/marketing/staff/public accounts. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Login, MFA where required, session revoke, last-owner protection, direct API access denial and scoped data. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | QA tests each account capability |
| Prerequisites | Synthetic owner/manager/marketing/staff/public accounts |
| Action | Login, MFA where required, session revoke, last-owner protection, direct API access denial and scoped data |
| Adverse condition | Marketing sees contacts or disabled user active |
| Recovery | Block release, contain access and fix server policy |
| Evidence | Role matrix, session tests and sanitized audit |
| Completion condition | Least privilege enforced server-side |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is marketing sees contacts or disabled user active. The prescribed response is Block release, contain access and fix server policy. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review marketing sees contacts or disabled user active; confirm the documented recovery or escalation. |
| Evidence record | Role matrix, session tests and sanitized audit; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Least privilege enforced server-side |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.19 — QA-09 abuse and input

<b>Scenario / task ID:</b> NONNA-09-019 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Tester exercises negative security cases in staging. Before proceeding, establish authorized controlled fixture and limits. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Test CSRF, invalid input, XSS rendering, parameterized SQL, rate limiting, redirect and error redaction. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Tester exercises negative security cases in staging |
| Prerequisites | Authorized controlled fixture and limits |
| Action | Test CSRF, invalid input, XSS rendering, parameterized SQL, rate limiting, redirect and error redaction |
| Adverse condition | Untrusted input executes or changes unauthorized state |
| Recovery | Block release, fix underlying control and rerun negative tests |
| Evidence | Security test results and logs without PII |
| Completion condition | No critical/high-risk unresolved defect |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is untrusted input executes or changes unauthorized state. The prescribed response is Block release, fix underlying control and rerun negative tests. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review untrusted input executes or changes unauthorized state; confirm the documented recovery or escalation. |
| Evidence record | Security test results and logs without PII; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No critical/high-risk unresolved defect |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.20 — QA-10 physical iPad admin

<b>Scenario / task ID:</b> NONNA-09-020 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Maintainer turns PC off. Before proceeding, establish real iPad Safari, named test accounts and staging. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Edit Thai/English copy, upload, crop, publish, change menu, confirm/cancel, create QR, report/export, feature disable and sign-in recovery. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Maintainer turns PC off |
| Prerequisites | Real iPad Safari, named test accounts and staging |
| Action | Edit Thai/English copy, upload, crop, publish, change menu, confirm/cancel, create QR, report/export, feature disable and sign-in recovery |
| Adverse condition | Keyboard overlay, Safari reload or PC-only step |
| Recovery | Fix touch flow or documented browser alternative; disable feature if essential failure |
| Evidence | Device/OS/browser, screenshots and full checklist |
| Completion condition | All essential operations work without local terminal |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is keyboard overlay, Safari reload or PC-only step. The prescribed response is Fix touch flow or documented browser alternative; disable feature if essential failure. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review keyboard overlay, Safari reload or PC-only step; confirm the documented recovery or escalation. |
| Evidence record | Device/OS/browser, screenshots and full checklist; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | All essential operations work without local terminal |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.21 — QA-10 cloud maintenance

<b>Scenario / task ID:</b> NONNA-09-021 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Maintainer uses browser to review release. Before proceeding, establish gitHub/Cloudflare access and least privilege, staging workflow. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Inspect PR, CI logs, artifact, staging, approved workflow dispatch and rollback interface; verify recovery account access. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Maintainer uses browser to review release |
| Prerequisites | GitHub/Cloudflare access and least privilege, staging workflow |
| Action | Inspect PR, CI logs, artifact, staging, approved workflow dispatch and rollback interface; verify recovery account access |
| Adverse condition | Cloud coding unavailable or dashboard requires inaccessible login |
| Recovery | Use native web controls/manual authorized fallback; no local PC reliance |
| Evidence | PC-off workflow proof and account recovery evidence |
| Completion condition | Cloud coding optional; core operations independently accessible |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is cloud coding unavailable or dashboard requires inaccessible login. The prescribed response is Use native web controls/manual authorized fallback; no local PC reliance. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review cloud coding unavailable or dashboard requires inaccessible login; confirm the documented recovery or escalation. |
| Evidence record | PC-off workflow proof and account recovery evidence; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Cloud coding optional; core operations independently accessible |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.22 — QA-11 accessibility

<b>Scenario / task ID:</b> NONNA-09-022 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Reviewer tests critical public/admin routes. Before proceeding, establish wCAG 2.2 AA target, semantic controls and reduced-motion path. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Keyboard order, focus, screen reader labels, contrast, zoom, reduced motion, dialog close and touch targets. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Reviewer tests critical public/admin routes |
| Prerequisites | WCAG 2.2 AA target, semantic controls and reduced-motion path |
| Action | Keyboard order, focus, screen reader labels, contrast, zoom, reduced motion, dialog close and touch targets |
| Adverse condition | Animation hides CTA or focus trapped |
| Recovery | Disable decorative motion and repair semantics; retest |
| Evidence | Manual audit plus automated scan and screenshots |
| Completion condition | No essential workflow inaccessible |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is animation hides CTA or focus trapped. The prescribed response is Disable decorative motion and repair semantics; retest. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review animation hides CTA or focus trapped; confirm the documented recovery or escalation. |
| Evidence record | Manual audit plus automated scan and screenshots; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No essential workflow inaccessible |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.23 — QA-12 performance and capacity

<b>Scenario / task ID:</b> NONNA-09-023 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: QA runs approved isolated workload. Before proceeding, establish realistic traffic assumptions recorded, synthetic fixtures and no production load. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Measure mobile lab LCP/CLS/interaction proxy, image bytes, API latency, concurrency and job backlog; separate field metrics. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | QA runs approved isolated workload |
| Prerequisites | Realistic traffic assumptions recorded, synthetic fixtures and no production load |
| Action | Measure mobile lab LCP/CLS/interaction proxy, image bytes, API latency, concurrency and job backlog; separate field metrics |
| Adverse condition | Unrealistic load or heavy hero video |
| Recovery | Optimize assets/split bundles, bound workload, repeat same fixture |
| Evidence | Lab config, trace, results and assumptions |
| Completion condition | No misleading field p75 claim before sufficient traffic |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is unrealistic load or heavy hero video. The prescribed response is Optimize assets/split bundles, bound workload, repeat same fixture. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review unrealistic load or heavy hero video; confirm the documented recovery or escalation. |
| Evidence record | Lab config, trace, results and assumptions; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No misleading field p75 claim before sufficient traffic |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.24 — QA-13 backup inventory

<b>Scenario / task ID:</b> NONNA-09-024 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Authorized recovery operator prepares release. Before proceeding, establish current schema/release, approved restricted destination and keys. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Capture provider-supported backup/export, R2 inventory, checksums, encryption status and timestamp; validate access. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Authorized recovery operator prepares release |
| Prerequisites | Current schema/release, approved restricted destination and keys |
| Action | Capture provider-supported backup/export, R2 inventory, checksums, encryption status and timestamp; validate access |
| Adverse condition | Corrupt copy, missing object or inaccessible key |
| Recovery | Stop release; create verified backup and resolve recovery ownership |
| Evidence | Backup manifest and checksum/access evidence |
| Completion condition | Backup exists and is recoverable, not just a job green check |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is corrupt copy, missing object or inaccessible key. The prescribed response is Stop release; create verified backup and resolve recovery ownership. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review corrupt copy, missing object or inaccessible key; confirm the documented recovery or escalation. |
| Evidence record | Backup manifest and checksum/access evidence; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Backup exists and is recoverable, not just a job green check |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.25 — QA-13 isolated restore drill

<b>Scenario / task ID:</b> NONNA-09-025 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Recovery reviewer tests backup. Before proceeding, establish separate recovery environment, no outbound messages or public routes. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Restore database and assets, verify row counts/relationships, media keys and critical workflows; measure actual RPO/RTO. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Recovery reviewer tests backup |
| Prerequisites | Separate recovery environment, no outbound messages or public routes |
| Action | Restore database and assets, verify row counts/relationships, media keys and critical workflows; measure actual RPO/RTO |
| Adverse condition | Restore fails, stale backup or wrong target |
| Recovery | Do not touch production; repair backup method and rerun isolation drill |
| Evidence | Restore logs, verification checklist and timings |
| Completion condition | Verified isolated restore before release |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is restore fails, stale backup or wrong target. The prescribed response is Do not touch production; repair backup method and rerun isolation drill. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review restore fails, stale backup or wrong target; confirm the documented recovery or escalation. |
| Evidence record | Restore logs, verification checklist and timings; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Verified isolated restore before release |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.26 — QA-13 rollback rehearsal

<b>Scenario / task ID:</b> NONNA-09-026 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Maintainer tests prior compatible artifact. Before proceeding, establish approved candidate, prior artifact and schema compatibility evidence. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Disable affected feature, revert exact prior artifact in staging, run public/admin smoke and reconcile changes. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Maintainer tests prior compatible artifact |
| Prerequisites | Approved candidate, prior artifact and schema compatibility evidence |
| Action | Disable affected feature, revert exact prior artifact in staging, run public/admin smoke and reconcile changes |
| Adverse condition | Previous artifact incompatible with new migration |
| Recovery | Use forward fix or approved recovery plan; no blind data restore |
| Evidence | Rollback SHA, smoke and compatibility report |
| Completion condition | Rollback preserves valid committed data |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is previous artifact incompatible with new migration. The prescribed response is Use forward fix or approved recovery plan; no blind data restore. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review previous artifact incompatible with new migration; confirm the documented recovery or escalation. |
| Evidence record | Rollback SHA, smoke and compatibility report; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Rollback preserves valid committed data |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.27 — QA-14 monitoring and outage

<b>Scenario / task ID:</b> NONNA-09-027 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Operator simulates dependency degradation. Before proceeding, establish staging probes, alert channel and sanitized logs. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Simulate D1/R2/provider/job errors, observe health/readiness, alert and manual fallback; verify recovery. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Operator simulates dependency degradation |
| Prerequisites | Staging probes, alert channel and sanitized logs |
| Action | Simulate D1/R2/provider/job errors, observe health/readiness, alert and manual fallback; verify recovery |
| Adverse condition | Alert absent or public health leaks internals |
| Recovery | Fix threshold/routing/redaction and retest |
| Evidence | Alert receipt, incident trace and recovery smoke |
| Completion condition | Operator can detect and mitigate issue from iPad |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is alert absent or public health leaks internals. The prescribed response is Fix threshold/routing/redaction and retest. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review alert absent or public health leaks internals; confirm the documented recovery or escalation. |
| Evidence record | Alert receipt, incident trace and recovery smoke; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Operator can detect and mitigate issue from iPad |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.28 — QA-15 owner UAT

<b>Scenario / task ID:</b> NONNA-09-028 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Restaurant owner reviews staging. Before proceeding, establish actual approved content, capacity, accounts, cost and privacy decisions. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Review Thai/English pages, price accuracy, reservation workflow, marketing and reports, staff fallback and recovery. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Restaurant owner reviews staging |
| Prerequisites | Actual approved content, capacity, accounts, cost and privacy decisions |
| Action | Review Thai/English pages, price accuracy, reservation workflow, marketing and reports, staff fallback and recovery |
| Adverse condition | Owner rejects content or business workflow unresolved |
| Recovery | Hold affected feature; record gaps and approved scope; no assumed sign-off |
| Evidence | Named owner acceptance record and exact candidate |
| Completion condition | Business owner approves actual qualified release |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is owner rejects content or business workflow unresolved. The prescribed response is Hold affected feature; record gaps and approved scope; no assumed sign-off. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review owner rejects content or business workflow unresolved; confirm the documented recovery or escalation. |
| Evidence record | Named owner acceptance record and exact candidate; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Business owner approves actual qualified release |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.29 — QA-16 production release and smoke

<b>Scenario / task ID:</b> NONNA-09-029 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Authorized operator deploys approved artifact. Before proceeding, establish exact SHA/digest, migration approval, fresh backup, QA and UAT passed. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Deploy exact candidate, verify domain/TLS, homepage/menu, safe API, admin auth and non-destructive booking status; monitor. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Authorized operator deploys approved artifact |
| Prerequisites | Exact SHA/digest, migration approval, fresh backup, QA and UAT passed |
| Action | Deploy exact candidate, verify domain/TLS, homepage/menu, safe API, admin auth and non-destructive booking status; monitor |
| Adverse condition | Unexpected 5xx, wrong price, auth or data regression |
| Recovery | Stop, disable feature or approved compatible rollback; reconcile data separately |
| Evidence | Production release record, smoke and telemetry |
| Completion condition | Only approved artifact live and verified |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is unexpected 5xx, wrong price, auth or data regression. The prescribed response is Stop, disable feature or approved compatible rollback; reconcile data separately. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review unexpected 5xx, wrong price, auth or data regression; confirm the documented recovery or escalation. |
| Evidence record | Production release record, smoke and telemetry; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Only approved artifact live and verified |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 09.30 — Incident and post-release follow-up

<b>Scenario / task ID:</b> NONNA-09-030 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Operator receives issue report. Before proceeding, establish severity, release and affected capability identified. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Record timeline, contain, notify owner, collect sanitized evidence, identify cause, fix via versioned patch, verify recovery. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Operator receives issue report |
| Prerequisites | Severity, release and affected capability identified |
| Action | Record timeline, contain, notify owner, collect sanitized evidence, identify cause, fix via versioned patch, verify recovery |
| Adverse condition | Uncertain impact or recurrence |
| Recovery | Keep incident open, restrict feature and escalate; no premature closure |
| Evidence | Incident record, patch evidence and follow-up |
| Completion condition | Root cause and recovery evidence recorded separately from frozen specification |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is uncertain impact or recurrence. The prescribed response is Keep incident open, restrict feature and escalate; no premature closure. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review uncertain impact or recurrence; confirm the documented recovery or escalation. |
| Evidence record | Incident record, patch evidence and follow-up; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Root cause and recovery evidence recorded separately from frozen specification |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## Final review and cross-document traceability

| Evidence class | Required reference |
| --- | --- |
| Baseline and approvals | Governance 01, versioned change request |
| Scope and customer journeys | PRD 02 |
| System design and implementation | Architecture 03, Technical 04 |
| Data integrity and APIs | API/Data 05 |
| Visual and language qualification | Design 06 |
| Rights and accuracy | Media 07 |
| Privacy and authorization | Security 08 |
| Qualification and recovery | QA 09 |
| Campaigns and actual business evidence | Marketing 10 |
| Work packages and owner gates | Delivery 11 |

The baseline is immutable after authorized completion. Future updates are separate versioned records and require explicit approval before superseding a requirement. No actual production deployment, owner acceptance, verified business performance or technical implementation is implied by this specification. Preserve the original document and evidence, including failures, rather than changing the requirement after testing.
