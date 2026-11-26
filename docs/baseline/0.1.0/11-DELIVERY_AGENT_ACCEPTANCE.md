<b>Document ID:</b> NONNA-SPEC-11 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Time constraint

Assumed PC access 27 Nov–3 Dec 2026. 4 Dec–31 Jan iPad only. Quality gates override calendar. Cloud maintenance tested before departure; if P0 cannot qualify, ship only coherent approved scope or hold staging; social/LINE fallback.

## Milestones and dependency order

D1: confirm owner access/brand/menu/rights and requirements, audit BK reference and build immutable docs manifest; infrastructure/local/staging separation. D2: design tokens, Thai-first typography, component/motion prototype, CI/auth foundation. D3: public website, approved menu, locale/SEO, performance. D4: CMS/content revisions, media uploads/rights, translation, campaign calendar. D5: reservation requests/staff confirmation, attribution and daily metrics; integration fallback. D6: security/integration/visual/performance QA, migrations and isolated restore. D7: physical iPad-only UAT, documentation, owner release acceptance, approved production or staging freeze. Avoid major new features final day. P1 optional after qualification, no POS replacement.

## Work packages

- WP-01 foundations (GOV, architecture, CI, environments).
- WP-02 public UI, design system, multilingual content/menu.
- WP-03 CMS and rights-managed media.
- WP-04 reservations, staff roles and feedback.
- WP-05 campaign/content planner, attribution and reporting.
- WP-06 hardening, QA, backup/restore, deployment, iPad runbook.<br />Each ticket includes requirement IDs, acceptance evidence, dependencies, implementation branch, version target, owner gates and status. No blanket “complete” without evidence.

## [AGENTS.md](http://AGENTS.md) contract

Read frozen PRD, architecture, technical, design, security, QA and relevant contract before changes. Verify current repo, no speculative production claims. Work focused branches, small reviewed diffs, protect compatibility, add tests, document exact SHA and version. Never modify frozen baseline; create separate CR/addendum, approval first. Never copy BK secrets/customer data or unauthorised photo assets. Do not deploy, mutate remote DB, change DNS, rotate prod secrets, incur charges or publish business claims without permission. Never remove security gates to pass tests. Mark blocked tasks honestly; no silent scope changes. Record progress in versioned records and TASKS tracking.

## Owner acceptance

Confirm actual restaurant identity, domain, hours, menu/prices, logo, rights, seating/capacity, reservation policy and staff workflow; approve Thai/English copy, privacy/retention, account roles, expenses and advertising. Review staging on phone and iPad, critical QA, isolated backup restore, recovery and fallback. Approve exact release/version, production credentials/access and launch. Handover owner-owned accounts, admin manual, rollback, incident contacts and report schedule. No implicit approval.

## Open blockers

Official Instagram account, Facebook original archive, media permission, current menus and premises, POS capabilities, sales/cost baseline, ad budget, domains, provider authorisations and staff participation. Register each as separate versioned decision or evidence record; do not invent values.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded Delivery plan, agent contract and owner acceptance dossier — baseline completion

<b>Version 0.1.0 — explicitly authorized completion before final freeze.</b> Original content above remains intact. Assumed PC access 27 November–3 December 2026, followed by iPad-only operation through 31 January 2027. The date constrains scope, not quality. No PC/terminal dependency for essential operation; cloud coding access is optional and must be verified if used. Work packages and tasks are planning requirements, not claims of implementation or fixed estimates. Owner approval is needed for actual content, accounts, paid services, production deployment and data changes. Use BK as engineering reference; never copy secrets, live data or proprietary assets.

<table-of-contents />

## Operating lifecycle

```mermaid
flowchart TD
    N0[Confirm facts and scope]
    N1[Design and foundations]
    N2[Implement P0 vertical slices]
    N3[Qualify and recover]
    N4[Owner accepts or holds]
    N5[iPad operation and January review]
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N3 --> N4
    N4 --> N5
```

All subsequent cases are design and operating requirements with explicit evidence. Actual outcomes are recorded separately. No deadline permits bypassing approval, security, rights, restoration or quality gates.

## Embedded overview graphic

<embed source="notion-file-block://4246d0ef-3a02-817c-bc5f-c832a53e10ad/61009c95-0fc6-4a07-9287-fb222caa7583?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-spec-11-visual-v0.1.0.html" />

## 11.01 — D1 project initiation

<b>Scenario / task ID:</b> NONNA-11-001 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Sponsor and developer start work. Before proceeding, establish frozen v0.1.0 specification set and known owner dependencies. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Export docs, checksum manifest, define P0/P1, create task register, assign tentative responsibility, record unknown facts and acceptance gates. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Sponsor and developer start work |
| Prerequisites | Frozen v0.1.0 specification set and known owner dependencies |
| Action | Export docs, checksum manifest, define P0/P1, create task register, assign tentative responsibility, record unknown facts and acceptance gates |
| Adverse condition | Conflicting requirement or missing owner authorization |
| Recovery | Record blocker or separate CR; proceed only with safe local synthetic work |
| Evidence | Baseline manifest and task IDs |
| Completion condition | No agent improvises scope or edits baseline |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is conflicting requirement or missing owner authorization. The prescribed response is Record blocker or separate CR; proceed only with safe local synthetic work. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review conflicting requirement or missing owner authorization; confirm the documented recovery or escalation. |
| Evidence record | Baseline manifest and task IDs; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No agent improvises scope or edits baseline |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.02 — D1 BK reference audit

<b>Scenario / task ID:</b> NONNA-11-002 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer studies existing BK repository. Before proceeding, establish authorized GitHub access and inspected branch/SHA. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Review architecture, QA/release/security/backup patterns, identify reusable ideas and avoid obsolete runtime/document drift; record differences. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer studies existing BK repository |
| Prerequisites | Authorized GitHub access and inspected branch/SHA |
| Action | Review architecture, QA/release/security/backup patterns, identify reusable ideas and avoid obsolete runtime/document drift; record differences |
| Adverse condition | Reference code contains customer data or secrets |
| Recovery | Do not copy; review abstract patterns and independent implementation |
| Evidence | Reference notes, branch SHA and ADR links |
| Completion condition | NONNA separate resources and canonical architecture |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is reference code contains customer data or secrets. The prescribed response is Do not copy; review abstract patterns and independent implementation. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review reference code contains customer data or secrets; confirm the documented recovery or escalation. |
| Evidence record | Reference notes, branch SHA and ADR links; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | NONNA separate resources and canonical architecture |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.03 — D1 business fact collection

<b>Scenario / task ID:</b> NONNA-11-003 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Owner supplies actual restaurant details. Before proceeding, establish owner-authorized contact and data sources. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Verify logo, hours/address, current menu/prices, seating zones, booking rules, official accounts, photo archive and rights. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Owner supplies actual restaurant details |
| Prerequisites | Owner-authorized contact and data sources |
| Action | Verify logo, hours/address, current menu/prices, seating zones, booking rules, official accounts, photo archive and rights |
| Adverse condition | Information missing or historical source inaccurate |
| Recovery | Mark pending, use synthetic staging only, block affected publication |
| Evidence | Fact register and owner confirmation |
| Completion condition | No unverified production facts |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is information missing or historical source inaccurate. The prescribed response is Mark pending, use synthetic staging only, block affected publication. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review information missing or historical source inaccurate; confirm the documented recovery or escalation. |
| Evidence record | Fact register and owner confirmation; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No unverified production facts |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.04 — D1 repository and environment setup

<b>Scenario / task ID:</b> NONNA-11-004 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer initializes code workspace. Before proceeding, establish approved private repo and owner-owned infrastructure plan. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Create workspace layout, lockfile, version manifest, local/staging/prod bindings, no production secrets, GitHub CI and access roles. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer initializes code workspace |
| Prerequisites | Approved private repo and owner-owned infrastructure plan |
| Action | Create workspace layout, lockfile, version manifest, local/staging/prod bindings, no production secrets, GitHub CI and access roles |
| Adverse condition | Cloudflare credentials or billing approval absent |
| Recovery | Use local/synthetic environment and record access blocker |
| Evidence | Repo SHA, local build and binding inventory |
| Completion condition | Separate environments and no secret committed |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is cloudflare credentials or billing approval absent. The prescribed response is Use local/synthetic environment and record access blocker. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review cloudflare credentials or billing approval absent; confirm the documented recovery or escalation. |
| Evidence record | Repo SHA, local build and binding inventory; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Separate environments and no secret committed |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.05 — D2 design system

<b>Scenario / task ID:</b> NONNA-11-005 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Designer implements original visual foundation. Before proceeding, establish approved palette direction, Thai-first type and Platter motion reference. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Build tokens, reusable components, responsive prototypes and reduced motion; validate Thai glyphs and accessibility. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Designer implements original visual foundation |
| Prerequisites | Approved palette direction, Thai-first type and Platter motion reference |
| Action | Build tokens, reusable components, responsive prototypes and reduced motion; validate Thai glyphs and accessibility |
| Adverse condition | Template license unclear or visual prototype heavy |
| Recovery | Original implementation, no proprietary copying; optimize and test |
| Evidence | Design screenshots, tokens and review |
| Completion condition | Consistent premium original design |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is template license unclear or visual prototype heavy. The prescribed response is Original implementation, no proprietary copying; optimize and test. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review template license unclear or visual prototype heavy; confirm the documented recovery or escalation. |
| Evidence record | Design screenshots, tokens and review; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Consistent premium original design |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.06 — D2 authentication foundation

<b>Scenario / task ID:</b> NONNA-11-006 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer builds identity/policy layer. Before proceeding, establish named roles, chosen supported auth and environment isolation. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Implement secure sessions, MFA where required, server capability checks, CSRF, owner recovery and audit. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer builds identity/policy layer |
| Prerequisites | Named roles, chosen supported auth and environment isolation |
| Action | Implement secure sessions, MFA where required, server capability checks, CSRF, owner recovery and audit |
| Adverse condition | Managed identity blocked or weak fallback proposed |
| Recovery | Hold protected feature; no insecure auth workaround |
| Evidence | Auth integration and role tests |
| Completion condition | Privileged access safe and recoverable |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is managed identity blocked or weak fallback proposed. The prescribed response is Hold protected feature; no insecure auth workaround. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review managed identity blocked or weak fallback proposed; confirm the documented recovery or escalation. |
| Evidence record | Auth integration and role tests; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Privileged access safe and recoverable |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.07 — D3 public website

<b>Scenario / task ID:</b> NONNA-11-007 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer builds customer-facing vertical slice. Before proceeding, establish approved route map, source facts/media or synthetic staging. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Thai default home, story, experiences, gallery, visit, menu/reserve actions; English reviewed routes and SEO, future locales disabled. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer builds customer-facing vertical slice |
| Prerequisites | Approved route map, source facts/media or synthetic staging |
| Action | Thai default home, story, experiences, gallery, visit, menu/reserve actions; English reviewed routes and SEO, future locales disabled |
| Adverse condition | Media rights absent or actual hours unknown |
| Recovery | Stage with labeled synthetic content, no public release; request originals |
| Evidence | Route tests, visual review and content approval |
| Completion condition | Indexable accessible pages with accurate approved content |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is media rights absent or actual hours unknown. The prescribed response is Stage with labeled synthetic content, no public release; request originals. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review media rights absent or actual hours unknown; confirm the documented recovery or escalation. |
| Evidence record | Route tests, visual review and content approval; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Indexable accessible pages with accurate approved content |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.08 — D3 digital menu

<b>Scenario / task ID:</b> NONNA-11-008 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer connects menu UI and data. Before proceeding, establish approved item schema and real owner menu for production. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Implement categories, Thai/English search, integer THB prices, availability, reviewed media, manager edits and cache invalidation. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer connects menu UI and data |
| Prerequisites | Approved item schema and real owner menu for production |
| Action | Implement categories, Thai/English search, integer THB prices, availability, reviewed media, manager edits and cache invalidation |
| Adverse condition | Prices unverified or search broken |
| Recovery | Keep staging synthetic, fix critical workflow and verify actual menu |
| Evidence | Menu test, owner sample and DB evidence |
| Completion condition | Customers see authoritative current prices and availability |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is prices unverified or search broken. The prescribed response is Keep staging synthetic, fix critical workflow and verify actual menu. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review prices unverified or search broken; confirm the documented recovery or escalation. |
| Evidence record | Menu test, owner sample and DB evidence; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Customers see authoritative current prices and availability |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.09 — D4 CMS and localization

<b>Scenario / task ID:</b> NONNA-11-009 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer builds iPad editor. Before proceeding, establish content revisions, structured blocks and role policy. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Draft/preview/review/publish, Thai source, English translations, future locale flags, revision conflict and rollback. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer builds iPad editor |
| Prerequisites | Content revisions, structured blocks and role policy |
| Action | Draft/preview/review/publish, Thai source, English translations, future locale flags, revision conflict and rollback |
| Adverse condition | Stale edit silently overwrites or draft leaks |
| Recovery | Block release and repair revision/rights boundary |
| Evidence | CMS E2E and physical iPad proof |
| Completion condition | Owner/marketing can update without terminal |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is stale edit silently overwrites or draft leaks. The prescribed response is Block release and repair revision/rights boundary. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review stale edit silently overwrites or draft leaks; confirm the documented recovery or escalation. |
| Evidence record | CMS E2E and physical iPad proof; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Owner/marketing can update without terminal |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.10 — D4 media studio

<b>Scenario / task ID:</b> NONNA-11-010 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer and creator implement library. Before proceeding, establish r2 private/public separation, rights metadata and approved originals. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Files/Photos upload, validation, checksum, derivative, crop, alt, rights approval, replacement and audit. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer and creator implement library |
| Prerequisites | R2 private/public separation, rights metadata and approved originals |
| Action | Files/Photos upload, validation, checksum, derivative, crop, alt, rights approval, replacement and audit |
| Adverse condition | Unsupported upload processing or unauthorized assets |
| Recovery | Use safe approved preprocessed derivative workflow; keep unknown media private |
| Evidence | Upload tests, asset manifest and rights approval |
| Completion condition | No public unauthorized or fabricated media |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is unsupported upload processing or unauthorized assets. The prescribed response is Use safe approved preprocessed derivative workflow; keep unknown media private. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review unsupported upload processing or unauthorized assets; confirm the documented recovery or escalation. |
| Evidence record | Upload tests, asset manifest and rights approval; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No public unauthorized or fabricated media |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.11 — D4 campaign calendar

<b>Scenario / task ID:</b> NONNA-11-011 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Marketing and developer connect workflow. Before proceeding, establish approved campaign schema and account access plan. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Draft campaigns, UTM/QR, content calendar, owner approval and native social publication handoff. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Marketing and developer connect workflow |
| Prerequisites | Approved campaign schema and account access plan |
| Action | Draft campaigns, UTM/QR, content calendar, owner approval and native social publication handoff |
| Adverse condition | Social API permission unavailable |
| Recovery | Export assets/captions and publish using authorized native tools; record permalink |
| Evidence | Campaign link tests and operational runbook |
| Completion condition | Marketing useful without custom social API |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is social API permission unavailable. The prescribed response is Export assets/captions and publish using authorized native tools; record permalink. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review social API permission unavailable; confirm the documented recovery or escalation. |
| Evidence record | Campaign link tests and operational runbook; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Marketing useful without custom social API |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.12 — D5 reservation workflow

<b>Scenario / task ID:</b> NONNA-11-012 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer and staff test booking requests. Before proceeding, establish owner capacity, hours, party limits and staff handling policy. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Pending form, idempotency, staff queue, guarded confirmation/cancel/arrive/no-show, notification fallback. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer and staff test booking requests |
| Prerequisites | Owner capacity, hours, party limits and staff handling policy |
| Action | Pending form, idempotency, staff queue, guarded confirmation/cancel/arrive/no-show, notification fallback |
| Adverse condition | Real capacity or staff policy absent |
| Recovery | Keep booking disabled and use approved phone/LINE, preserve synthetic staging |
| Evidence | Concurrency and staff UAT |
| Completion condition | No confirmed booking without actual staff approval |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is real capacity or staff policy absent. The prescribed response is Keep booking disabled and use approved phone/LINE, preserve synthetic staging. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review real capacity or staff policy absent; confirm the documented recovery or escalation. |
| Evidence record | Concurrency and staff UAT; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No confirmed booking without actual staff approval |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.13 — D5 analytics and daily reporting

<b>Scenario / task ID:</b> NONNA-11-013 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer and manager implement measures. Before proceeding, establish approved minimal event schema and source daily records. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Track campaign intent, verified arrivals/redemptions, daily revenue/guests/cost, provenance, CSV and report; null unknown. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer and manager implement measures |
| Prerequisites | Approved minimal event schema and source daily records |
| Action | Track campaign intent, verified arrivals/redemptions, daily revenue/guests/cost, provenance, CSV and report; null unknown |
| Adverse condition | No POS baseline or inconsistent source |
| Recovery | Manual authorized entry and gap labels; no invented data |
| Evidence | Reconciliation tests and report preview |
| Completion condition | Real source evidence separated from vanity metrics |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is no POS baseline or inconsistent source. The prescribed response is Manual authorized entry and gap labels; no invented data. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review no POS baseline or inconsistent source; confirm the documented recovery or escalation. |
| Evidence record | Reconciliation tests and report preview; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Real source evidence separated from vanity metrics |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.14 — D5 feedback and contact fallback

<b>Scenario / task ID:</b> NONNA-11-014 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Developer builds neutral feedback and support. Before proceeding, establish approved contact methods and privacy notice. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Anonymous minimal survey, rate limit, moderated comments, approved contact route when features disabled. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Developer builds neutral feedback and support |
| Prerequisites | Approved contact methods and privacy notice |
| Action | Anonymous minimal survey, rate limit, moderated comments, approved contact route when features disabled |
| Adverse condition | Privacy policy unresolved or abuse |
| Recovery | Disable survey until reviewed, direct approved contact, maintain public browsing |
| Evidence | Feedback validation and fallback test |
| Completion condition | No unapproved collection or deceptive reviews |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is privacy policy unresolved or abuse. The prescribed response is Disable survey until reviewed, direct approved contact, maintain public browsing. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review privacy policy unresolved or abuse; confirm the documented recovery or escalation. |
| Evidence record | Feedback validation and fallback test; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No unapproved collection or deceptive reviews |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.15 — D6 integration and dependency review

<b>Scenario / task ID:</b> NONNA-11-015 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Reviewer examines release candidate. Before proceeding, establish exact SHA, locked dependencies, P0 workflow evidence. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Typecheck, lint, build, unit/integration, review migration and provider contracts, secret scan and dependency/license review. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Reviewer examines release candidate |
| Prerequisites | Exact SHA, locked dependencies, P0 workflow evidence |
| Action | Typecheck, lint, build, unit/integration, review migration and provider contracts, secret scan and dependency/license review |
| Adverse condition | Failing CI or unreviewed dependency |
| Recovery | Fix in focused PR, rerun qualification; no bypass for deadline |
| Evidence | CI evidence and review findings |
| Completion condition | Candidate reproducible and no unresolved blocker |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is failing CI or unreviewed dependency. The prescribed response is Fix in focused PR, rerun qualification; no bypass for deadline. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review failing CI or unreviewed dependency; confirm the documented recovery or escalation. |
| Evidence record | CI evidence and review findings; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Candidate reproducible and no unresolved blocker |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.16 — D6 security and visual QA

<b>Scenario / task ID:</b> NONNA-11-016 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: QA lead tests staging. Before proceeding, establish synthetic environment, role accounts and approved test fixtures. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Run auth, CSRF, permissions, input/upload, replay, concurrency, accessibility, responsive and reduced motion tests. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | QA lead tests staging |
| Prerequisites | Synthetic environment, role accounts and approved test fixtures |
| Action | Run auth, CSRF, permissions, input/upload, replay, concurrency, accessibility, responsive and reduced motion tests |
| Adverse condition | Critical defect or visual failure prevents action |
| Recovery | Hold affected feature, fix and retest exact candidate |
| Evidence | QA/security evidence and screenshots |
| Completion condition | P0 essential workflows meet gates |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is critical defect or visual failure prevents action. The prescribed response is Hold affected feature, fix and retest exact candidate. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review critical defect or visual failure prevents action; confirm the documented recovery or escalation. |
| Evidence record | QA/security evidence and screenshots; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | P0 essential workflows meet gates |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.17 — D6 backup and recovery

<b>Scenario / task ID:</b> NONNA-11-017 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Authorized operator tests recovery. Before proceeding, establish approved staging backups, separate restore destination and access. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Verify D1/R2 inventory/checksum, restore isolated copy, check relationships/media and rollback compatibility; document iPad recovery. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Authorized operator tests recovery |
| Prerequisites | Approved staging backups, separate restore destination and access |
| Action | Verify D1/R2 inventory/checksum, restore isolated copy, check relationships/media and rollback compatibility; document iPad recovery |
| Adverse condition | Backup missing key or restore fails |
| Recovery | Block production, correct recovery method; never restore over live data |
| Evidence | Restore evidence and timings |
| Completion condition | Backup proven recoverable before release |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is backup missing key or restore fails. The prescribed response is Block production, correct recovery method; never restore over live data. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review backup missing key or restore fails; confirm the documented recovery or escalation. |
| Evidence record | Restore evidence and timings; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Backup proven recoverable before release |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.18 — D7 physical iPad acceptance

<b>Scenario / task ID:</b> NONNA-11-018 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Maintainer turns PC off. Before proceeding, establish real iPad Safari and staging accounts. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Run sign-in recovery, CMS, upload, menu, booking, campaign, reports, flag controls, GitHub review and Cloudflare dashboard; no terminal. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Maintainer turns PC off |
| Prerequisites | Real iPad Safari and staging accounts |
| Action | Run sign-in recovery, CMS, upload, menu, booking, campaign, reports, flag controls, GitHub review and Cloudflare dashboard; no terminal |
| Adverse condition | Any essential step requires PC |
| Recovery | Repair browser flow or defer affected feature; no feature promise |
| Evidence | PC-off checklist with device/browser details |
| Completion condition | Core operations feasible independently from iPad |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is any essential step requires PC. The prescribed response is Repair browser flow or defer affected feature; no feature promise. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review any essential step requires PC; confirm the documented recovery or escalation. |
| Evidence record | PC-off checklist with device/browser details; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Core operations feasible independently from iPad |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.19 — D7 owner acceptance

<b>Scenario / task ID:</b> NONNA-11-019 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Owner reviews exact candidate. Before proceeding, establish approved facts, QA, rights, privacy, backup and iPad proof. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Review actual Thai/English site, real menu, staff reservation workflow, metrics, account ownership, expenses and fallback; approve or hold exact release. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Owner reviews exact candidate |
| Prerequisites | Approved facts, QA, rights, privacy, backup and iPad proof |
| Action | Review actual Thai/English site, real menu, staff reservation workflow, metrics, account ownership, expenses and fallback; approve or hold exact release |
| Adverse condition | Owner unavailable or rejects scope |
| Recovery | Hold staging; use official social/LINE, record blocked acceptance |
| Evidence | Owner decision record and exact SHA |
| Completion condition | No implicit production permission |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is owner unavailable or rejects scope. The prescribed response is Hold staging; use official social/LINE, record blocked acceptance. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review owner unavailable or rejects scope; confirm the documented recovery or escalation. |
| Evidence record | Owner decision record and exact SHA; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No implicit production permission |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.20 — D7 release or hold

<b>Scenario / task ID:</b> NONNA-11-020 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Authorized operator considers production. Before proceeding, establish exact qualified artifact and explicit approval, backup/migration plan. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Promote same artifact and version, non-destructive smoke, monitor; if not ready retain staging and publish no unsafe feature. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Authorized operator considers production |
| Prerequisites | Exact qualified artifact and explicit approval, backup/migration plan |
| Action | Promote same artifact and version, non-destructive smoke, monitor; if not ready retain staging and publish no unsafe feature |
| Adverse condition | Deployment error, missing approval, wrong data |
| Recovery | Stop or approved compatible rollback; reconcile data separately |
| Evidence | Release/hold record and smoke evidence |
| Completion condition | Quality over deployment speed |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is deployment error, missing approval, wrong data. The prescribed response is Stop or approved compatible rollback; reconcile data separately. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review deployment error, missing approval, wrong data; confirm the documented recovery or escalation. |
| Evidence record | Release/hold record and smoke evidence; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Quality over deployment speed |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.21 — Agent task ownership

<b>Scenario / task ID:</b> NONNA-11-021 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Codex or developer claims work item. Before proceeding, establish task ID, requirement references, dependencies and branch. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Read frozen docs/current repo, plan smallest coherent change, state expected tests and risk, avoid overlapping files/migrations. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Codex or developer claims work item |
| Prerequisites | Task ID, requirement references, dependencies and branch |
| Action | Read frozen docs/current repo, plan smallest coherent change, state expected tests and risk, avoid overlapping files/migrations |
| Adverse condition | Agent begins unrelated refactor or modifies baseline |
| Recovery | Stop and split work; revert unauthorized diff through review |
| Evidence | Task record, branch and PR |
| Completion condition | Agents remain within approved requirement and scope |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is agent begins unrelated refactor or modifies baseline. The prescribed response is Stop and split work; revert unauthorized diff through review. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review agent begins unrelated refactor or modifies baseline; confirm the documented recovery or escalation. |
| Evidence record | Task record, branch and PR; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Agents remain within approved requirement and scope |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.22 — Agent change discipline

<b>Scenario / task ID:</b> NONNA-11-022 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Coding agent implements feature. Before proceeding, establish focused branch, current callers and data contract. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Use typed boundaries, additive migrations, tests, version target, update separate implementation evidence; no test weakening. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Coding agent implements feature |
| Prerequisites | Focused branch, current callers and data contract |
| Action | Use typed boundaries, additive migrations, tests, version target, update separate implementation evidence; no test weakening |
| Adverse condition | Agent claims completion without running evidence |
| Recovery | Mark partial/blocked, run required tests and record actual results |
| Evidence | Diff, tests and exact SHA |
| Completion condition | No fake pass or unauthorized production mutation |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is agent claims completion without running evidence. The prescribed response is Mark partial/blocked, run required tests and record actual results. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review agent claims completion without running evidence; confirm the documented recovery or escalation. |
| Evidence record | Diff, tests and exact SHA; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No fake pass or unauthorized production mutation |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.23 — Agent blocker escalation

<b>Scenario / task ID:</b> NONNA-11-023 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Agent encounters owner gate. Before proceeding, establish required permission or external fact identified. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Record blocker type, reason, affected requirements, safe alternative and specific decision needed; continue independent safe tasks. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Agent encounters owner gate |
| Prerequisites | Required permission or external fact identified |
| Action | Record blocker type, reason, affected requirements, safe alternative and specific decision needed; continue independent safe tasks |
| Adverse condition | Agent guesses password, price or authorization |
| Recovery | Stop unsafe action and request owner decision; no bypass |
| Evidence | Blocker register and evidence |
| Completion condition | No secrets, facts or permissions fabricated |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is agent guesses password, price or authorization. The prescribed response is Stop unsafe action and request owner decision; no bypass. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review agent guesses password, price or authorization; confirm the documented recovery or escalation. |
| Evidence record | Blocker register and evidence; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No secrets, facts or permissions fabricated |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.24 — Parallel work coordination

<b>Scenario / task ID:</b> NONNA-11-024 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Multiple agents implement independent slices. Before proceeding, establish task dependency graph and module ownership. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Assign separate branches/modules, reserve shared schema/contract edits for coordinated review, merge only approved focused PRs. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Multiple agents implement independent slices |
| Prerequisites | Task dependency graph and module ownership |
| Action | Assign separate branches/modules, reserve shared schema/contract edits for coordinated review, merge only approved focused PRs |
| Adverse condition | Conflicting migration or divergent contract |
| Recovery | Pause affected agents, reconcile one canonical change and retest |
| Evidence | Coordination record and integration tests |
| Completion condition | No accidental competing schema or baseline change |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is conflicting migration or divergent contract. The prescribed response is Pause affected agents, reconcile one canonical change and retest. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review conflicting migration or divergent contract; confirm the documented recovery or escalation. |
| Evidence record | Coordination record and integration tests; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | No accidental competing schema or baseline change |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.25 — Acceptance and handover documentation

<b>Scenario / task ID:</b> NONNA-11-025 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Maintainer prepares owner manual. Before proceeding, establish qualified feature scope, named roles and approved workflows. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Document browser links, daily operations, contacts, account recovery, flags, reports, fallback and incident process; no secret values. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Maintainer prepares owner manual |
| Prerequisites | Qualified feature scope, named roles and approved workflows |
| Action | Document browser links, daily operations, contacts, account recovery, flags, reports, fallback and incident process; no secret values |
| Adverse condition | Procedure depends on PC or unknown owner account |
| Recovery | Test with iPad and owner, revise implementation runbook separately; keep feature off if blocked |
| Evidence | Handover checklist and recovery proof |
| Completion condition | Owner can maintain qualified platform independently |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is procedure depends on PC or unknown owner account. The prescribed response is Test with iPad and owner, revise implementation runbook separately; keep feature off if blocked. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review procedure depends on PC or unknown owner account; confirm the documented recovery or escalation. |
| Evidence record | Handover checklist and recovery proof; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Owner can maintain qualified platform independently |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.26 — December remote operation

<b>Scenario / task ID:</b> NONNA-11-026 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Marketing runs Dec campaigns from iPad. Before proceeding, establish approved official access, content and site or social fallback. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Batch footage, edit, schedule, handle authorized inquiries, verify visits and daily figures, weekly reports; avoid unreviewed spend. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Marketing runs Dec campaigns from iPad |
| Prerequisites | Approved official access, content and site or social fallback |
| Action | Batch footage, edit, schedule, handle authorized inquiries, verify visits and daily figures, weekly reports; avoid unreviewed spend |
| Adverse condition | On-site footage unavailable or system incident |
| Recovery | Use approved evergreen assets/manual fallback, record incident and data gaps |
| Evidence | Weekly campaign records and issue log |
| Completion condition | Operations continue truthfully without PC |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is on-site footage unavailable or system incident. The prescribed response is Use approved evergreen assets/manual fallback, record incident and data gaps. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review on-site footage unavailable or system incident; confirm the documented recovery or escalation. |
| Evidence record | Weekly campaign records and issue log; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Operations continue truthfully without PC |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.27 — January optimization

<b>Scenario / task ID:</b> NONNA-11-027 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Owner and marketing evaluate learning. Before proceeding, establish verified weekly measures and approved budget. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Compare like days, refine strongest content/CTA, track actual arrivals and costs, maintain security/reliability, no big risky feature launch. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Owner and marketing evaluate learning |
| Prerequisites | Verified weekly measures and approved budget |
| Action | Compare like days, refine strongest content/CTA, track actual arrivals and costs, maintain security/reliability, no big risky feature launch |
| Adverse condition | Low engagement or incomplete financial data |
| Recovery | Review hypothesis, collect source evidence, stop unprofitable approved test |
| Evidence | Weekly experiments and reconciliation |
| Completion condition | Growth efforts based on measured results |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is low engagement or incomplete financial data. The prescribed response is Review hypothesis, collect source evidence, stop unprofitable approved test. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review low engagement or incomplete financial data; confirm the documented recovery or escalation. |
| Evidence record | Weekly experiments and reconciliation; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Growth efforts based on measured results |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.28 — January 31 business review

<b>Scenario / task ID:</b> NONNA-11-028 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Owner decides continuation. Before proceeding, establish actual sales/costs, verified digital visits, seasonal context and cash flow. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Present evidence of qualified digital platform, marketing performance, contribution scenarios, limitations and options; document actual decision. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Owner decides continuation |
| Prerequisites | Actual sales/costs, verified digital visits, seasonal context and cash flow |
| Action | Present evidence of qualified digital platform, marketing performance, contribution scenarios, limitations and options; document actual decision |
| Adverse condition | Evidence insufficient or losses exceed marketing impact |
| Recovery | State uncertainty, owner/financial review; do not declare business saved |
| Evidence | Final report and owner decision |
| Completion condition | Decision belongs to restaurant owner |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is evidence insufficient or losses exceed marketing impact. The prescribed response is State uncertainty, owner/financial review; do not declare business saved. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review evidence insufficient or losses exceed marketing impact; confirm the documented recovery or escalation. |
| Evidence record | Final report and owner decision; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Decision belongs to restaurant owner |

The reviewer must be able to determine whether the scenario is complete, blocked, deferred, or still in progress. Record limitations and the next responsible action. Do not imply that proposed targets, a calendar milestone or this specification alone establish completion. Where release scope is affected, keep the feature disabled or staging-only until its quality gate is satisfied. Where a marketing or business result is involved, distinguish planned activity from actual published content and verified business outcome.

## 11.29 — Post-baseline maintenance

<b>Scenario / task ID:</b> NONNA-11-029 · <b>Version:</b> 0.1.0.

### Objective and prerequisites

Responsible initiating role or audience: Maintainer proposes later change. Before proceeding, establish frozen docs and unique SemVer release record. This prerequisite is an explicit readiness condition rather than an assumption. The required work is: Open CR/addendum, review compatibility/security, implement in branch, qualify and deploy only with approval, retain previous versions. Scope remains subject to the original product requirements and owner approvals. The goal is not to maximize activity count, but to establish an observable, repeatable and trustworthy outcome. An unknown value, unverified external result or incomplete test must be recorded as such rather than converted to a positive status.

| Work record | Required detail |
| --- | --- |
| Initiator | Maintainer proposes later change |
| Prerequisites | Frozen docs and unique SemVer release record |
| Action | Open CR/addendum, review compatibility/security, implement in branch, qualify and deploy only with approval, retain previous versions |
| Adverse condition | Pressure to edit frozen page or reuse version |
| Recovery | Reject in-place edit, create new versioned record, run integrity check |
| Evidence | Change register and release manifest |
| Completion condition | Original v0.1.0 remains immutable |

### Operating procedure

Record the exact date, environment, version and relevant source before executing. Confirm the person has the authority to perform the specific operation and identify any dependency that must be supplied by the restaurant owner. Execute the required action using the approved workflow, with synthetic data when testing. Distinguish a planned action, attempted execution, successful completion and separately verified outcome. Check actual resulting state, relevant public-facing copy or business metric, not merely the displayed success message. If the task is performed remotely after the PC window, use the browser, approved native app or documented fallback; an essential task that needs a local terminal remains a blocker. Keep evidence separately from this frozen specification, and avoid sharing private customer information, secret values or unauthorized assets in evidence.

### Exception and stop condition

The expected adverse case is pressure to edit frozen page or reuse version. The prescribed response is Reject in-place edit, create new versioned record, run integrity check. If the outcome cannot be verified, retain the last known valid state or explicitly record unknown status; do not fabricate success, approval, test results, revenue or customer visits. Escalate genuine owner, provider or infrastructure dependencies with a specific decision request. A temporary fallback must be safe, limited and documented; it cannot create an unapproved business claim, incur charges, weaken security or bypass a release blocker. If the failure implies a change to the requirements, submit a separate versioned proposal and retain the frozen original.

### Verification and completion

| Check | Expected evidence |
| --- | --- |
| Readiness | Confirm prerequisite and role authority, reference actual source or synthetic fixture. |
| Normal outcome | Complete action and compare with the specified acceptance condition. |
| Adverse outcome | Simulate or review pressure to edit frozen page or reuse version; confirm the documented recovery or escalation. |
| Evidence record | Change register and release manifest; include version, date, owner/reviewer role and outcome, with redacted sensitive fields. |
| Reconciliation | Compare authoritative records or native platform evidence with reported result; explain missing or uncertain data. |
| Acceptance | Original v0.1.0 remains immutable |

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
