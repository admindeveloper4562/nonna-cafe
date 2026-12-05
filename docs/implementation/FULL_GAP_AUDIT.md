# NONNA — Full gap audit crosswalk

Document revision: 0.1.13 candidate | Date: 2026-12-03 | Task: TRACE-001 follow-up / QA-005.

This is the sanitized repository crosswalk for the owner's private NONNA-DELTA-001 v0.1.0 working delivery addendum. The original frozen specifications and business configuration remain unchanged and authoritative. This inventory contains 251 audit entries across 17 categories; overlapping entries are not 251 independent features. No private configuration values, secrets, actual employee/customer records or private Notion page content beyond this sanitized engineering register are included.

## Baseline and evidence

- Integrated develop: `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf`, tree `ead84f433e08112ff9d00906dc8d40e1111a2fa0`; PR #56 exact head `0712cfdba3c8472e8be90a34b617dbca429e8db1` has the same tree and passed engineering `47015021157` and frozen-spec `47015021148` (244 unit + 88 browser tests). PR #56 migrations 0079–0081 were applied by guarded staging run `47016365454`; staging remains health-only. Service-day synchronization is corrected in PR #50 and passes later exact browser runs. Registry 0.2.84 is a candidate checkpoint with 92/101 tasks complete; this is not release readiness or closure of the 251 audit entries. Draft PR #57 on `feature/v022-protected-employee-roster`, source `0fe4e94688054fb326bf58ee50a54f67c00451a2`, proposes migration 0082 and a separately gated employee roster. Focused local unit 6/6, UI browser 1/1, lint, typecheck, build, and fresh 0001–0082 SQLite replay pass. Engineering run `47020751547` was draft-guard-only and is not application qualification; frozen-spec run `47020751571` passed on its earlier head. Exact ready-head qualification is pending; flags remain false.
- PR [#45](https://github.com/admindeveloper4562/nonna-cafe/pull/45), source `8b1f72df5d3de9f40a574aa8792d432b65bad765`, is merged; its merge has the same tree. Engineering [46889635359](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/46889635359) passed 220 unit and 87 browser tests; frozen-spec run `46889635484` passed. Staging run `46914403652` passed the migration/deploy and health-only smoke steps.
- PR #49 is the single qualification/integration boundary for implementation originally developed through PRs #46–#48. Their source commits are ancestors of the integrated #49 head, so GitHub marks the source PRs closed/merged by ancestry; they are not separate qualification boundaries. PR #50 corrected service-day test synchronization. PR #56 exact head `0712cfdba3c8472e8be90a34b617dbca429e8db1` is integrated at `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf`, same tree `ead84f433e08112ff9d00906dc8d40e1111a2fa0`; engineering 47015021157 and frozen-spec 47015021148 passed. Guarded staging run 47016365454 applied 0079–0081 and kept health-only behavior. Active roster branch migration 0082 is not qualified or staged.
- Owner configuration, real provider delivery, actual protected access, independent security, physical acceptance, actual backup/restore and production approval remain separate. No production deployment or live messaging is authorized by this file.

## Reading the register

Baseline classifications reproduce the audit's original finding types, not final verdicts. The routing column points to existing canonical tasks for implementation reuse and evidence discovery. It is provisional, not a claim that those tasks cover each gap. A completed task may have synthetic acceptance while actual-operation acceptance remains open. PR #49, #53–#56 are integrated; PR #50 corrected the reported 1/311 service-day test synchronization issue. Only rows with directly inspected evidence are updated below. Successful aggregate CI does not certify every row. Do not overwrite original classifications. This is not a completed 251-row independent audit; unresolved rows remain open.

## Proposed milestone routing

0.19.0: preserve and integrate qualified baseline. 0.20.0: website/CMS/configuration. 0.21.0: finance/events/reporting/communications/privacy engineering. 0.22.0: protected remote and actual operation. 0.23.0: verified actual owner configuration. 0.24.0: devices and provider acceptance. 0.25.0: independent security/privacy/recovery. 0.26.0: restaurant rehearsal. v1.0.0-RC: G01–G12 complete, stop at G13 final owner approval. Milestone assignments are proposed sequencing, not release evidence.


## WEB — target 0.20.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| WEB-01 | Missing | Events page /events | Render approved event content and inquiry navigation. | WEB-005, CMS-001, EVT-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| WEB-02 | Missing | Journal /journal | Published article listing, article navigation and unpublish handling. | WEB-005, CMS-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| WEB-03 | Missing | Contact /contact | Verified contact information and usable contact form. | WEB-005, CMS-001, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| WEB-04 | Missing | Privacy /policies/privacy | Render approved versioned Thai policy. | WEB-005, PRIV-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| WEB-05 | Missing | Terms /policies/terms | Render approved terms; no invented legal text. | WEB-005, CMS-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| WEB-06 | Missing | English equivalents of five pages | All corresponding /en routes render reviewed translations. | WEB-005, I18N-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| WEB-07 | Partial | Homepage prototype notices | Environment/content-state-aware; retain synthetic warnings in test. | WEB-001, CFG-001 | Unreconciled |
| WEB-08 | Partial | Internal image IDs in captions | Approved captions replace internal IDs/pending copy in published mode. | MEDIA-005, WEB-003 | Unreconciled |
| WEB-09 | Partial | Hardcoded homepage text | Revisioned CMS controls headline, introduction and story copy. | WEB-001, CMS-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| WEB-10 | Partial | Hardcoded hero photo | Select approved hero media in CMS. | WEB-001, MEDIA-006 | Unreconciled |
| WEB-11 | Partial | Hardcoded featured gallery | Published gallery selections control public placement. | WEB-003, CMS-001 | Unreconciled |
| WEB-12 | Verify | Static media manifest and replacement | Archive/replace approved asset and verify every public reference updates. | MEDIA-005, MEDIA-006 | Unreconciled |
| WEB-13 | Partial | Story pending copy | Published story rendered in both languages. | WEB-002, CMS-001 | Unreconciled |
| WEB-14 | Partial | Experiences pending copy | Published experience content rendered in both languages. | WEB-002, CMS-001 | Unreconciled |
| WEB-15 | Partial | Static branding | Approved logo/brand asset selection controls all relevant surfaces. | DESIGN-001, CFG-001 | Unreconciled |
| WEB-16 | Owner input | Final logo artwork | Original reviewed horizontal, vertical, icon and monochrome versions. | DESIGN-001 | Unreconciled |
| WEB-17 | Owner input | Brand manual | Versioned manual with actual approved artwork, typography, colors and usage. | DESIGN-001 | Unreconciled |
| WEB-18 | Verify | Public announcements | Create, schedule, publish, expire and withdraw with revision history. | CMS-001, WEB-005 | Unreconciled |
| WEB-19 | Verify | Bilingual content | Reviewed Thai/English copy and explicit missing-translation states. | I18N-001, CMS-001 | Unreconciled |
| WEB-20 | Verify | Dynamic SEO title/description | Approved page metadata applied to every public route. | SEO-001, CMS-001 | Unreconciled |
| WEB-21 | Verify | Social preview metadata | Approved Open Graph image and description. | SEO-001, MEDIA-005 | Unreconciled |
| WEB-22 | Verify | Production canonical origin | Use approved website origin, not staging. | SEO-001, CFG-003 | Unreconciled |
| WEB-23 | Verify | hreflang | Correct th/en alternate URLs. | SEO-001, I18N-001 | Unreconciled |
| WEB-24 | Verify | Sitemap | Only eligible published routes and articles. | SEO-001, WEB-005 | Unreconciled |
| WEB-25 | Verify | Robots | Private/unpublished/test routes excluded; access controls remain independent. | SEO-001, SEC-001 | Unreconciled |
| WEB-26 | Verify | Structured data | Verified business facts only. | SEO-001, CFG-001 | Unreconciled |
| WEB-27 | Verify | Not-found behavior | Unknown, removed, unpublished routes have suitable response and no index. | WEB-005, SEO-001 | Unreconciled |
| WEB-28 | Verify | Navigation/footer CMS | Approved changes propagate without source edits. | DESIGN-002, CMS-001 | Unreconciled |
| WEB-29 | External | Actual mobile navigation and language switching | Hands-on device acceptance. | QA-005, I18N-001 | Unreconciled |

## RES — target 0.20.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| RES-01 | Missing | Dynamic reservation times | Published service windows, valid time slots and timezone. | RES-001, WEB-006, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-02 | Missing | Party-size options | Use approved configurable min/max; test 1–20 where configured. | RES-001, WEB-006, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-03 | Missing | Seating preferences | Fetch eligible published options; remove test-zone IDs. | RES-001, WEB-006, ZONE-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-04 | Partial | Booking horizon, holidays and blackouts | Unavailable dates/periods not offered; server enforces same policy. | RES-001, RES-003, WEB-006 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-05 | Partial | Privacy notice | Fetch active version, accept current text, store version; stale submission rejected. | PRIV-001, WEB-006, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-06 | Partial | Contact model | Reconcile mandatory phone and optional email with approved contract; correct input type. | RES-002, WEB-006 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-07 | Missing | Customer cancellation | Authorized private status-token path; isolate other reservations. | RES-002, RES-003, WEB-006 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-08 | Missing | Cancellation deadline | Enforce configured deadline, default two hours before booking. | RES-003, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-09 | Verify | Status and cancellation UX | Clear lookup, expiry and recovery behavior without exposing secrets. | RES-002, WEB-006 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| RES-10 | Development-only | Public reservation API | Qualified actual environment path; protected staged tests before live. | RES-002, AUTH-EMAIL-001 | Unreconciled |
| RES-11 | External | Reservation email | Authorized controlled delivery; no live customer mail during development. | RESEND-001, NOTIFY-001 | Unreconciled |
| RES-12 | Partial | Private-event inquiry | Public event content linked to actual approved inquiry workflow. | EVT-001, WEB-005 | Unreconciled |

## PUB — target 0.20.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| PUB-01 | Missing | Public contact form | Validated, localized, bounded request submission and current notice. | WEB-005, CMS-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PUB-02 | Verify | Contact records and admin queue | Owner-authorized record management, purpose and minimal data. | CFG-001, PRIV-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PUB-03 | Verify | Acknowledgement | Accurate submission result and approved delivery where applicable. | NOTIFY-001, RESEND-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PUB-04 | Verify | Resolution/audit | Authorized status transitions and history. | PRIV-005, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PUB-05 | Verify | Contact retention | 90 days after resolution subject to holds and approved activation. | PRIV-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PUB-06 | Partial | Feedback notice | Active approved notice revision, not hardcoded synthetic version. | FEEDBACK-001, PRIV-005 | PR #53 is integrated at bed393b3346aa5afa9226fd3c206c725457c4eaf. UI/API bind consent to the currently published localized revision, fail closed without a notice and reject stale consent; exact engineering/frozen-spec runs 46971570966/46971570959 passed. Owner/legal notice approval remains external. |
| PUB-07 | Development-only | Actual feedback submission | Actual data path protected by publication and privacy gates. | FEEDBACK-001, PRIV-005 | Unreconciled |
| PUB-08 | Development-only | Actual feedback moderation | Scoped real records and aggregate-only marketing access. | FEEDBACK-002, PRIV-005 | Unreconciled |

## CMS — target 0.20.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| CMS-01 | Missing | Website section | Enable real workspace reusing Pages and media; no coming-soon screen. | ADMIN-001, CMS-001, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| CMS-02 | Missing | Translations section | Review/edit Thai and English, translation completeness and publication. | I18N-001, CMS-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| CMS-03 | Partial | Homepage settings | Edit all ordinary homepage content without redeploy. | ADMIN-001, CMS-001, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| CMS-04 | Partial | Brand configuration | CMS-selected reviewed assets and identity. | CFG-001, MEDIA-006 | Unreconciled |
| CMS-05 | Verify | Global navigation editor | Editable approved link order and labels. | ADMIN-001, CMS-001, CFG-001 | Unreconciled |
| CMS-06 | Verify | Footer editor | Editable approved links and business information. | ADMIN-001, CMS-001, CFG-001 | Unreconciled |
| CMS-07 | Verify | Announcements | End-to-end publication and expiry. | ADMIN-001, CMS-001, CFG-001 | Unreconciled |
| CMS-08 | Verify | Publication preview | Draft previews scoped to authorized accounts and not publicly indexed. | CMS-001, SEC-001 | Unreconciled |
| CMS-09 | Partial | Admin locale | Thai default and English option across workspaces. | ADMIN-001, I18N-001 | Unreconciled |
| CMS-10 | Verify | Light/dark/system | Persist selected admin theme and accessible contrast. | ADMIN-001, DESIGN-001 | Unreconciled |
| CMS-11 | Verify | Fullscreen | Touch-accessible workspace control; device fallback. | ADMIN-001, DESIGN-002 | Unreconciled |
| CMS-12 | Verify | Global search | Scope-filtered search; no restricted result leakage. | ADMIN-001, SEC-001 | Unreconciled |
| CMS-13 | Verify | Dashboard widgets | Owner/manager customization and correct capabilities. | ADMIN-001, BI-005 | Unreconciled |
| CMS-14 | Partial | Navigation capabilities | Filter all applicable sections, server independently enforces permissions. | ADMIN-001, AUTH-002 | Unreconciled |
| CMS-15 | Development-only | Actual readiness | Derive from actual environment evidence, not synthetic counts. | CFG-002 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| CMS-16 | Development-only | Environment labels | Correct labels for development, protected staging and actual mode. | CFG-002, ADMIN-001 | Unreconciled |
| CMS-17 | Verify | Guided onboarding | All 15 categories navigate to working editors; save/resume. | CFG-003 | Unreconciled |
| CMS-18 | Development-only | Actual settings activation | Approved actual revisions consumed without PC/terminal. | CFG-003, CFG-001 | Unreconciled |

## CFG-G — target 0.20.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| CFG-G-01 | Partial | Field-to-consumer matrix | Every ordinary setting mapped to schema, editor, publication, server consumer, UI and test. | CFG-001, CFG-002, CFG-003 | Unreconciled |
| CFG-G-02 | Verify | Persistence and validation | Draft, verify, approve, publish, stale revision and authorization tested. | CFG-001, SETTINGS-001 | Unreconciled |
| CFG-G-03 | Verify | Public projections | Only approved effective settings rendered; no private field leakage. | CFG-001, SETTINGS-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| CFG-G-04 | Verify | Operational enforcement | New orders/reservations/payments obey current effective settings. | CFG-001, SETTINGS-001 | The exact-qualified integrated tree includes the previously reviewed PR #45 and #49 implementation; candidate-level checks passed in 46971570966. This row still needs per-setting consumer/role and missing-value evidence before closure. |
| CFG-G-05 | Verify | Historical snapshot invariants | Settings updates cannot rewrite old order prices, payments or receipts. | CFG-001, BILL-001, PAY-001 | Unreconciled |
| CFG-G-06 | Partial | Actual vs synthetic readiness | Separate data provenance and verified status; unknown not zero. | CFG-002 | Unreconciled |
| CFG-G-07 | Verify | No routine terminal work | Owner can edit business data via iPad without code or redeploy. | CFG-003 | Unreconciled |
| CFG-G-08 | Verify | Propagation tests | Change setting and demonstrate API plus UI effect and denied invalid action. | CFG-001, RMSQA-001 | Unreconciled |

## AUTH-G — target 0.22.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| AUTH-G-01 | Development-only | Session resolver | Implement qualified non-local actor resolution; preserve isolated local sessions. | AUTH-001, AUTH-002, AUTH-EMAIL-001, SEC-001 | Partial, integrated foundation: PR #56 exact head `0712cfd` is integrated and qualified (engineering 47015021157; frozen-spec 47015021148). Protected identity resolution, allowlisted owner bootstrap, verified-email password session and employee-PIN session are present behind staging flags. The auth session endpoint opts in explicitly; legacy business APIs remain local-only. Protected business administration, actual account provisioning, independent review and activation remain open; flags are false. |
| AUTH-G-02 | Missing | Initial owner provisioning | Secure authorized bootstrap, no public enrollment or default account. | AUTH-002, AUTH-EMAIL-001 | Partial, integrated and qualified under disabled staging flags: PR #56 implements a single allowlisted owner bootstrap that requires one-use verified email proof before password creation (migration 0081; `src/modules/credential-auth.ts`). No actual owner was provisioned; real email delivery, protected application access and independent review remain pending. |
| AUTH-G-03 | Development-only | Owner password sign-in | Actual account path with throttling and session controls. | AUTH-EMAIL-001 | Partial, integrated foundation: protected `/password/session` requires staging enablement, same-origin request, activated non-synthetic owner/marketing identity and verified current email; existing throttling/session controls are reused. Flags remain false and no actual identity was exercised (`src/modules/credential-auth.ts`; PR #56 exact CI). |
| AUTH-G-04 | Development-only | Email verification | One-use expiring credentials and verified recipient; no MFA claim. | AUTH-EMAIL-001, RESEND-001 | Partial, integrated and qualified synthetic engineering: PR #56 adds hashed, single-use, expiring and audited protected verification/recovery paths. Exact engineering/frozen-spec passed; provider calls are mocked and live Resend delivery remains disabled. No real message or account activation is claimed. Email is not MFA. |
| AUTH-G-05 | Development-only | Password recovery | Verified recovery, session revocation and audit. | AUTH-EMAIL-001 | Partial, integrated foundation: PR #56 adds gated protected owner/marketing password recovery with verified-email checks, single-use tokens and session revocation. Exact candidate qualification passed, but the path remains disabled and no real identity/recovery message was exercised. |
| AUTH-G-06 | Development-only | Manager email/PIN recovery | Preserve owner hierarchy and revocation. | EMP-002, AUTH-EMAIL-001 | Partial: manager recovery-email checks are enforced for protected employee-PIN sign-in, and the existing own-PIN recovery foundation remains scoped. Actual manager enrollment/recovery and independent review are not accepted; protected flags remain false. |
| AUTH-G-07 | Development-only | Employee setup/sign-in | Actual approved ID/PIN lifecycle; no public synthetic account claims. | EMP-002, RMS-01 | Partial, gated: PR #56 adds protected PIN session issuance for an already provisioned non-synthetic employee and exact CI passed. Actual employee provisioning/setup remains incomplete. The separate roster candidate does not provision credentials and is not qualified; hosted staging still returns 404. |
| AUTH-G-08 | Verify | Logout/revocation | Actual expiry, role change and disabled/resigned account tests. | AUTH-002, RMS-01 | Local synthetic behavior: session expiry/idle bounds and employment/session revocation are implemented and tested. Non-local identity lifecycle remains unimplemented (`src/modules/auth.ts`; `tests/unit/auth.test.ts`; `tests/unit/employee-auth.test.ts`). |
| AUTH-G-09 | External | Protected remote staging | Application-side access qualification, synthetic only. | CLOUD-001, SEC-001 | Externally pending: guarded staging run 46973219445 deploys the health-only worker and verifies app routes return 404. No protected application staging candidate has been exposed or qualified. |
| AUTH-G-10 | Verify | Identity separation | No development provider or session accepted in actual mode. | AUTH-001, SEC-001 | Partial, fail-closed: `getActor` remains local-only by default; PR #56 opts in only the protected auth/session paths. Existing business APIs remain local-only. The separate roster candidate has not been qualified or merged. Staging still returns 404 for application routes (`src/modules/auth.ts`; PR #56 tests and run 47016365454). |
| AUTH-G-11 | External | Universal setup PIN risk | Independent review of approved temporary enrollment policy. | EMP-002, SEC-001 | Externally pending: the synthetic setup flow is covered; independent review and actual identity acceptance have not occurred. |
| AUTH-G-12 | External | Permanent QR risk | Independent review of copied-link/occupied-session residual risks. | QR-001, SEC-001 | Externally pending: the approved occupied-only permanent QR design remains; copied-link risk has not received independent review. |
| AUTH-G-13 | Owner decision | Deferred MFA release policy | Resolve frozen production gate explicitly; email verification is not MFA. | AUTH-EMAIL-001, SEC-001 | Owner decision recorded in DEC-004 and DEC-007: authenticator-app MFA is deferred for engineering; email verification is not MFA. Production residual-risk acceptance remains a release gate. |
| AUTH-G-14 | External | Independent technical review | Candidate-bound findings resolved and documented. | SEC-001, QA-005 | Externally pending: no candidate-bound independent security report is recorded. |

## RMS-G — target 0.22.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| RMS-G-01 | Development-only | Actual operational mode | Explicit authorized execution scope; preserve current synthetic safety. | RMSQA-001, CFG-003, SEC-001 | Unreconciled |
| RMS-G-02 | Development-only | Zone/table creation | Actual isolated records and stable IDs. | ZONE-001, TABLE-001 | Unreconciled |
| RMS-G-03 | Development-only | Service-day management | Actual opening, closing and reconciliation. | DAY-001, RECON-001 | Unreconciled |
| RMS-G-04 | Development-only | Arrival and occupancy | Actual reserved/walk-in arrival, atomic allocation. | DINE-001, RES-003, EVT-001 | Unreconciled |
| RMS-G-05 | Development-only | Guest ordering | Actual occupied-only resolution, device limits and order rules. | QR-001, ORDER-001, ORDER-002 | Unreconciled |
| RMS-G-06 | Development-only | Manual staff orders | Actual authorized actor and audit, server prices. | ORDER-001, ORDER-002 | Unreconciled |
| RMS-G-07 | Development-only | Kitchen/beverages | Actual station queues and role-limited transitions. | KDS-001, BEV-001 | Unreconciled |
| RMS-G-08 | Development-only | Fulfillment/cleaning | Actual pickup, delivery, issues and clean-before-available. | FUL-001, CLEAN-001 | Unreconciled |
| RMS-G-09 | Development-only | Settlement | Actual verified payments, immutable financial ledger. | BILL-001, PAY-001 | Unreconciled |
| RMS-G-10 | Development-only | Employee authorization | Actual role, employment and session checks. | RMS-01, AUTH-EMAIL-001 | Unreconciled |
| RMS-G-11 | Verify | Environment isolation | No synthetic/actual or staging/production cross-read/write. | AUTH-001, SEC-001 | Unreconciled |
| RMS-G-12 | Partial | QR export origin | Verified canonical production origin and matching production locator; label staging QR clearly. | ZONE-001, QR-001 | Zone-prefix preservation and synthetic QR safeguards from consolidated PR #49 are in the exact-qualified integrated tree (engineering 46971570966, frozen specs 46971570959). Actual production-origin QR and physical printing acceptance remain open. |
| RMS-G-13 | Verify | Stale connection and recovery | Visible failed/pending/committed states; paper fallback. | RECON-001, RMSQA-001 | Unreconciled |
| RMS-G-14 | Verify | Notifications | Audible and visible role events with blocked-audio fallback. | KDS-001, BEV-001, SERV-001, FUL-001, CLEAN-001 | Unreconciled |
| RMS-G-15 | Verify | Manager overview | Occupancy, delayed orders, pending bills and operational exceptions. | ADMIN-001, BI-005 | Unreconciled |
| RMS-G-16 | External | Restaurant rehearsal | All roles complete full service-day script with evidence. | RMSQA-001 | Unreconciled |

## EVT-G — target 0.21.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| EVT-G-01 | Missing | Public inquiry | Events page and approved event request flow. | EVT-001, WEB-005 | Unreconciled |
| EVT-G-02 | Partial | Custom event menus | Event-specific approved pricing/items rather than only ordinary menu preorders. | EVT-001, MENU-002 | Unreconciled |
| EVT-G-03 | Verify | Assigned coordinator | Authorized manager assignment and visibility. | EVT-001, RMS-01 | Implemented but unqualified (blue): PR #82 source commit `b0d61ab429a1354c89de85b89bfab4330d273f5c` adds revisioned owner/manager assignment, active synthetic-manager validation, name-only visibility, and audit evidence. API/UI tests passed 7/7, TypeScript, targeted ESLint, diff check, and fresh local migration replay passed. Exact remote engineering/frozen-spec qualification and independent review are pending. Synthetic/local only; integrate after PR #77 migration 0091. |
| EVT-G-04 | Partial | Separate event-table bills | Support per-table settlement without duplicate financial recognition; event/ordinary partition alone insufficient. | EVT-001, BILL-001 | Unreconciled |
| EVT-G-05 | Partial | Deposit cancellation | Explicit owner-review state and policy-driven resolution. | EVT-001, PAY-001 | Unreconciled |
| EVT-G-06 | Verify | Deposit refund | Audited disposition linked to original verified deposit. | EVT-001, PAY-001 | Unreconciled |
| EVT-G-07 | Verify | Deposit forfeiture | Only approved policy and authorized accounting disposition; no automatic forfeiture. | EVT-001, PAY-001 | Unreconciled |
| EVT-G-08 | Development-only | Actual event settlement | Isolated actual data and verified allocations. | EVT-001, BILL-001, PAY-001 | Unreconciled |
| EVT-G-09 | External | Event accounting acceptance | Real policy, reconciliation and rehearsal. | EVT-001, RECON-001, RMSQA-001 | Unreconciled |

## FIN-G — target 0.21.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| FIN-G-01 | Partial | Payment method enforcement | Published enabled methods drive UI and server; reject disabled methods. | PAY-001, CFG-003 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| FIN-G-02 | Partial | Payment destination presentation | Verified approved destination only; never expose unrelated bank details. | PAY-001, CFG-003 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| FIN-G-03 | Verify | Official PromptPay QR | Approved current asset shown to eligible customer/staff; no auto banking verification. | PAY-001, CFG-003 | Unreconciled |
| FIN-G-04 | Verify | VAT calculation | Implement applicable configured treatment after legal/accounting review; unknown not zero. | BILL-001, CFG-003 | Unreconciled |
| FIN-G-05 | Verify | Inclusive/exclusive tax | Integer satang, documented rounding and historical snapshots. | BILL-001, CFG-003 | Unreconciled |
| FIN-G-06 | Partial | Receipt issuer identity | Approved issuer details included in immutable receipt snapshot and output. | BILL-001, CFG-003 | Unreconciled |
| FIN-G-07 | Partial | Registered address | Configured address in applicable receipt fields. | BILL-001, CFG-003 | Unreconciled |
| FIN-G-08 | Partial | Taxpayer/branch fields | Render only applicable approved values; ordinary receipt not falsely tax invoice. | BILL-001, CFG-003 | Unreconciled |
| FIN-G-09 | Verify | Paper width | Configurable print layout with manual fallback; physical printer later. | BILL-001, CFG-003 | Unreconciled |
| FIN-G-10 | Verify | Customer digital receipt | Scoped delivery/retrieval without leaking another session or collecting new unnecessary data. | BILL-001, QR-001 | Unreconciled |
| FIN-G-11 | Partial | Incorrect settled-bill correction | Audited manager correction preserving receipts and payment history; existing reopen only outstanding. | BILL-001, PAY-001, RECON-001 | PR #49 consolidated PR #46's audited false-verification reversal; migration 0078 records the correction without deleting original payment or receipt history. The integrated tree and staging migration are verified in runs 46971570966 and 46973219445. This reverses a false verification; it is not a customer refund. |
| FIN-G-12 | Development-only | Actual verification | Actual manager/owner verifies funds; receipt issued once. | PAY-001, EVID-001 | Unreconciled |
| FIN-G-13 | External | Physical receipt printer | Actual paper, browser and device acceptance. | BILL-001, RMSQA-001 | Unreconciled |
| FIN-G-14 | Owner input | Tax invoice compliance | Supply actual tax data and qualified requirements before activation. | CFG-003, BILL-001 | Unreconciled |

## BI-G — target 0.21.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| BI-G-01 | Development-only | Actual settlement reports | Actual data query currently returns empty; implement source-backed verified totals. | BI-007, RECON-001 | The integrated query in src/modules/admin-reports.ts calculates verified settlement totals and separates methods, tips, discounts, refunds, deposits and recovered records for synthetic service days. Its is_synthetic = 1 guards mean actual-operation reporting remains unqualified; no live data acceptance is claimed. |
| BI-G-02 | Development-only | Weekly snapshots | Synthetic basis hardcoded; separate actual report generation. | BI-007, OPS-002 | Unreconciled |
| BI-G-03 | Partial | Quarterly reporting | Correct calendar aggregation and comparable periods. | BI-007 | Unreconciled |
| BI-G-04 | Partial | Yearly reporting | Correct calendar aggregation and safe bounded ranges. | BI-007 | Unreconciled |
| BI-G-05 | Verify | Longer-period comparisons | Prior-period coverage and unknown versus zero. | BI-007 | Unreconciled |
| BI-G-06 | Verify | Actual headcount | Arrival/occupancy source, no double count combined tables/events. | BI-005, DINE-001 | Unreconciled |
| BI-G-07 | Verify | Table utilization | Define denominator and actual occupied duration. | BI-005, TABLE-001 | Unreconciled |
| BI-G-08 | Verify | Menu sales/product mix | Accepted/served/cancelled items separated from settlement revenue. | BI-005, ORDER-001 | Unreconciled |
| BI-G-09 | Verify | Preparation performance | Station timing, delay and delivery metrics. | BI-005, KDS-001, FUL-001 | Unreconciled |
| BI-G-10 | Verify | Unresolved payment dashboard | Unpaid bills, exceptions and close checklist. | BI-005, BILL-001 | Unreconciled |
| BI-G-11 | Partial | Event deposit liabilities | Held vs applied/refunded and actual reconciliation. | BI-007, EVT-001 | Unreconciled |
| BI-G-12 | Verify | Executive financial widgets | Actual verified sales, methods, tips, adjustments and deposits. | BI-005, PAY-001 | Unreconciled |
| BI-G-13 | Verify | Acquisition/ordering funnel | Separate marketing engagement and restaurant operations. | BI-002, BI-004 | Unreconciled |
| BI-G-14 | Verify | Manual metrics vs RMS dedup | No duplicate revenue from manual/POS/recovered records. | BI-003, RECON-001 | Unreconciled |
| BI-G-15 | Owner input | Actual campaign ROI | Actual spend, margins and attributable outcomes; no invented causal lift. | BI-004, BI-006 | Unreconciled |
| BI-G-16 | External | iPad export/printing | Actual CSV/PDF workflow and role-scoped access. | BI-007, RMSQA-001 | Unreconciled |

## MSG — target 0.21.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| MSG-01 | Missing | New privacy request notification | Minimal reference and authorized CMS link to approved internal recipient. | RESEND-001, PRIV-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| MSG-02 | Missing | Privacy owner action required | Deduplicated event trigger and bounded delivery. | RESEND-001, PRIV-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| MSG-03 | Missing | Privacy lifecycle updates | Approved internal status transitions only; no requester disclosure. | RESEND-001, PRIV-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| MSG-04 | Missing | Critical incident alert | Trigger from persisted verified incident, sanitized summary. | RESEND-001, OPS-002 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| MSG-05 | Missing | Backup failure alert | Trigger from actual or mocked authoritative backup result. | RESEND-001, OPS-001 | Unreconciled |
| MSG-06 | Missing | Recovery failure alert | Trigger from actual or mocked authoritative recovery result. | RESEND-001, OPS-001 | Unreconciled |
| MSG-07 | Development-only | Reservation confirmation | Actual scoped delivery behind approved flags. | RESEND-001, RES-002 | Unreconciled |
| MSG-08 | Development-only | Reservation updates | Actual confirmed/declined/cancelled notification with consent and current address. | RESEND-001, RES-003 | Unreconciled |
| MSG-09 | Development-only | Credential emails | Actual verification/recovery security, no secrets in logs. | RESEND-001, AUTH-EMAIL-001 | Unreconciled |
| MSG-10 | Owner input | Reply-to | Verified monitored mailbox; sender domain alone does not establish receiving. | RESEND-001, CFG-003 | Unreconciled |
| MSG-11 | Partial | Automatic dispatch | Durable processor invoked through authorized scheduled path; no competing outbox. | NOTIFY-001, RESEND-001, LINE-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| MSG-12 | Partial | Scheduled retries | Bounded retry, lease recovery, idempotency and terminal failures. | NOTIFY-001, RESEND-001, LINE-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| MSG-13 | Verify | Failed notification management | Operator review/retry without financial mutation. | OPS-002, NOTIFY-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| MSG-14 | External | Provider delivery | Controlled authorized test, accepted versus delivered distinguished. | RESEND-001, QA-005 | Unreconciled |

## LINE-G — target 0.21.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| LINE-G-01 | Partial | Upload notification dispatch | Timely automatic attempt from persisted evidence event. | LINE-001, EVID-001 | Unreconciled |
| LINE-G-02 | Partial | Verification notification dispatch | Outbox and adapter connected to authorized dispatcher. | LINE-001, EVID-001 | Unreconciled |
| LINE-G-03 | Partial | Rejection notification dispatch | Same durable workflow, no settlement side effects. | LINE-001, EVID-001 | Unreconciled |
| LINE-G-04 | Development-only | Optional cash summary | Actual scoped service-day totals and correct setting. | LINE-001, DAY-001 | Unreconciled |
| LINE-G-05 | Verify | Secure evidence URL | Correct approved origin and authorized access; no public slip attachment. | LINE-001, EVID-001, SEC-001 | Unreconciled |
| LINE-G-06 | Owner input | Restricted group | Correct channel and owner/manager membership; secrets managed. | LINE-001, CFG-003 | Unreconciled |
| LINE-G-07 | External | Actual delivery | Controlled authorized test and acceptance evidence. | LINE-001, RMSQA-001 | Unreconciled |
| LINE-G-08 | External | Free-tier quota | Verify quota, retry budget and no paid upgrade. | LINE-001, CLOUD-001 | Unreconciled |

## PRIV-G — target 0.21.0 / 0.25.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| PRIV-G-01 | Missing | Thai policy | Approved text rendered through public CMS route. | PRIV-005, WEB-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PRIV-G-02 | Missing | English policy | Reviewed translation rendered. | PRIV-005, WEB-005, I18N-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PRIV-G-03 | Partial | Reservation notice | Active revision and recorded acceptance. | PRIV-001, WEB-006 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PRIV-G-04 | Partial | Feedback notice | Active revision and recorded acceptance. | PRIV-005, FEEDBACK-001 | PR #53 head 95c57250d924ce661e0e2dcc47ddaf472a9d57e9 is integrated at bed393b3346aa5afa9226fd3c206c725457c4eaf; current-locale publication is required, missing policy fails closed and stale consent is rejected. Exact engineering/frozen-spec runs 46971570966/46971570959 passed. Actual notice approval and production activation remain external. |
| PRIV-G-05 | Missing | Contact privacy | Purpose, data minimization, retention and request linkage. | PRIV-005, CFG-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PRIV-G-06 | Missing | Internal notifications | Use owner-approved Gmail address; no sensitive payload. | PRIV-005, RESEND-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| PRIV-G-07 | Verify | Requester response | Owner verifies requester against recorded contact before disclosure. | PRIV-005, SEC-001 | Unreconciled |
| PRIV-G-08 | Partial | Automatic eligible retention | Scheduled approved nonfinancial/non-slip processing; dry-run first. | PRIV-005, OPS-002 | Unreconciled |
| PRIV-G-09 | Verify | Dry-run and approval | Eligibility, holds, exceptions, audit, safe repeat execution. | PRIV-005 | Unreconciled |
| PRIV-G-10 | Development-only | Employee photos | Actual disposition only after approved activation; 30/90-day policy. | EMP-003, PRIV-005 | Unreconciled |
| PRIV-G-11 | Development-only | Employee metadata | Actual minimization after approved 365-day policy. | EMP-001, PRIV-005 | Unreconciled |
| PRIV-G-12 | Development-only | Payment evidence | Actual restricted access and manual disposition only. | EVID-001, PRIV-005 | Unreconciled |
| PRIV-G-13 | Owner input | Financial retention | Separate legal/accounting decision; no automated financial destruction. | PRIV-005, CFG-003 | Unreconciled |
| PRIV-G-14 | External | Restore privacy reconciliation | Do not reactivate deleted data or revoked accounts/tokens. | OPS-001, PRIV-005 | Unreconciled |
| PRIV-G-15 | External | Legal activation | Applicable owner/legal review and versioned authorization. | PRIV-005, QA-005 | Unreconciled |

## OPS-G — target 0.21.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| OPS-G-01 | Verify | Persistent incident history | Reuse existing health records; implement smallest missing durable record. | OPS-002, RESEND-001 | Unreconciled |
| OPS-G-02 | Verify | Severity classification | Defined critical conditions and source evidence. | OPS-002, RESEND-001 | Unreconciled |
| OPS-G-03 | Missing | Alert triggers | Verified incident events, not invented incidents. | OPS-002, RESEND-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| OPS-G-04 | Verify | Acknowledgement | Authorized actor/time and status. | OPS-002, RESEND-001 | Unreconciled |
| OPS-G-05 | Verify | Resolution | Audited closure and residual action. | OPS-002, RESEND-001 | Unreconciled |
| OPS-G-06 | Missing | Critical email | Approved internal recipient and sanitized payload. | OPS-002, RESEND-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| OPS-G-07 | Verify | Queue health | Provider counts, age, retries, terminal failures without credentials. | OPS-002, NOTIFY-001, LINE-001 | Unreconciled |
| OPS-G-08 | Partial | Backup health | Last successful actual backup and integrity evidence. | OPS-002, OPS-001 | Unreconciled |
| OPS-G-09 | Partial | Recovery status | Actual recovery record and measured outcome. | OPS-002, OPS-001 | Unreconciled |
| OPS-G-10 | External | Usage monitoring | Actual Worker/D1/R2 limits, alerts and budget evidence. | OPS-002, CLOUD-001 | Unreconciled |

## BAK-G — target 0.25.0

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| BAK-G-01 | External | Daily 03:00 ICT backup | Actual scheduled execution with approved resources. | OPS-001, QA-005 | Unreconciled |
| BAK-G-02 | External | Sunday integrity check | Actual checksum and completeness evidence. | OPS-001, QA-005 | Unreconciled |
| BAK-G-03 | External | Encrypted backup | Verify encryption and authorized key/access handling. | OPS-001, QA-005 | Unreconciled |
| BAK-G-04 | External | 30-day retention | Verify retention enforcement and legal holds. | OPS-001, QA-005 | Unreconciled |
| BAK-G-05 | Verify | D1/R2 completeness | Synthetic passed; actual inventory and financial invariants required. | OPS-001, QA-005 | Unreconciled |
| BAK-G-06 | External | Isolated provider restore | Restore without overwriting active data. | OPS-001, QA-005 | Unreconciled |
| BAK-G-07 | External | RPO | Measure and meet 24-hour target. | OPS-001, QA-005 | Unreconciled |
| BAK-G-08 | External | RTO | Measure and meet four-hour target. | OPS-001, QA-005 | Unreconciled |
| BAK-G-09 | External | Privacy reconciliation | Deletion markers and revoked identities preserved after restore. | OPS-001, PRIV-005, AUTH-002 | Unreconciled |
| BAK-G-10 | Missing | Backup failure notices | Connect authoritative failure to alert workflow. | OPS-001, RESEND-001 | Unreconciled |
| BAK-G-11 | External | Rollback rehearsal | Candidate, schema compatibility and recovery plan tested. | OPS-001, QA-005 | Unreconciled |
| BAK-G-12 | External | Capacity and cost | Free-tier fit and no unauthorized expenditure. | OPS-001, CLOUD-001 | Unreconciled |

## INF-G — target 0.19.0 / 0.22.0 / RC

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| INF-G-01 | Pending | Integrate PR #43 | Review exact tests and merge-tree provenance. | QA-005 | PR #43 is merged; exact row-level qualification evidence remains to be reconciled. |
| INF-G-02 | Pending | Guarded staging migrations | Apply qualified 0064–0074 or later verified inventory; health smoke. | QA-005, CLOUD-001 | Unreconciled |
| INF-G-03 | Verify | Upgrade path | Fresh and existing database migration tests, not only clean install. | QA-005, OPS-001 | Unreconciled |
| INF-G-04 | Partial | Worker naming | Reconcile wrangler base names with one existing nonna Worker and named preview. | FOUNDATION-005, CLOUD-001 | Unreconciled |
| INF-G-05 | External | D1 isolation | Verify distinct correct staging/production bindings. | FOUNDATION-005, CLOUD-001 | Unreconciled |
| INF-G-06 | External | R2 isolation | Verify separate media, private and backup bindings. | FOUNDATION-005, CLOUD-001 | Unreconciled |
| INF-G-07 | External | Protected remote access | Application-side gate; never expose unqualified application. | CLOUD-001, SEC-001 | Unreconciled |
| INF-G-08 | Development-only | Production identity configuration | Complete and qualify actual path. | AUTH-EMAIL-001, SEC-001 | Unreconciled |
| INF-G-09 | Owner input | Production origin | Approved approved canonical origin configuration; separate email domain. | CFG-003, CLOUD-001 | Unreconciled |
| INF-G-10 | External | DNS/TLS/routing | Verify actual domain control, HTTPS and intended Worker routes. | CLOUD-001, REL-002 | Unreconciled |
| INF-G-11 | Owner input | Runtime secrets | Managed scoped credentials; no API key in CMS or public Git. | CLOUD-001, CFG-003 | Unreconciled |
| INF-G-12 | Verify | Activation flags | Fail closed; independent staging and actual activation controls. | REL-002, SEC-001 | Unreconciled |
| INF-G-13 | External | Scheduled execution | Actual reports, notifications, retention and backup schedule. | OPS-001, OPS-002, NOTIFY-001, BI-007 | Unreconciled |
| INF-G-14 | External | Codex Cloud editor | Publisher confirms actual private visibility and setup/start fields. | CLOUD-001 | Unreconciled |
| INF-G-15 | External | Cost and quota | Actual free-tier and resource headroom; no paid change. | CLOUD-001, OPS-002 | Unreconciled |
| INF-G-16 | Owner approval | Exact candidate release | Final gate only after all prerequisites. | REL-002, QA-005 | Unreconciled |

## QA-G — target All milestones

| Gap ID | Original classification | Requirement | Completion criterion | Existing task routing | Candidate review |
| --- | --- | --- | --- | --- | --- |
| QA-G-01 | Verify | 28 localized public routes | Route, content, SEO and missing/unpublished behavior. | QA-005, WEB-005, I18N-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-02 | Verify | No placeholder on approved public content | Synthetic warnings preserved only where appropriate. | QA-005, WEB-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-03 | Verify | Homepage CMS publishing | Draft invisible, published effective, rollback tested. | CMS-001, QA-005 | Unreconciled |
| QA-G-04 | Verify | Media replacement/archival | Public placements update and old private objects protected. | MEDIA-006, QA-005 | Unreconciled |
| QA-G-05 | Verify | Website/Translations admin | Scoped edits, review and publication. | ADMIN-001, I18N-001, QA-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-06 | Verify | Dynamic booking settings | Change windows, party size, zones and blackout; API agrees. | RES-001, WEB-006, QA-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-07 | Verify | Public cancellation | Token scope, deadline, replay and state transitions. | RES-002, RES-003, QA-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-08 | Verify | Contact lifecycle | Submit, review, resolve, retention and abuse handling. | PRIV-005, QA-005 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-09 | Verify | Settings consumers | Field-to-consumer matrix with regression evidence. | CFG-001, RMSQA-001 | Unreconciled |
| QA-G-10 | Verify | Payment method control | UI plus API rejection of disabled method. | PAY-001, RMSQA-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-11 | Verify | Payment destination | Only current approved verified values exposed. | CFG-003, PAY-001 | Unreconciled |
| QA-G-12 | Verify | Tax and receipt fields | Approved policy, rounding and immutable history. | CFG-003, BILL-001 | Unreconciled |
| QA-G-13 | Verify | Digital receipt access | Correct recipient/session and no historical leakage. | BILL-001, QR-001 | Unreconciled |
| QA-G-14 | Verify | Settled-bill correction | Authorized, idempotent, audited and conserved. | PAY-001, BILL-001, RECON-001 | Migration 0078 provides an audited false-verification reversal and preserves payment/receipt history. Exact integrated tree passed in PR #53 engineering run 46971570966. This row remains open pending row-specific authorization/conservation review; the action does not refund funds actually received. |
| QA-G-15 | Verify | Event custom menu | Approved scope and immutable price snapshots. | EVT-001, MENU-002 | Unreconciled |
| QA-G-16 | Verify | Per-table event settlement | Conservation and deposit allocated once. | EVT-001, BILL-001 | Unreconciled |
| QA-G-17 | Verify | Actual financial aggregation | Actual records, refunds, tips, deposit liabilities and dedup. | BI-007, RECON-001 | Unreconciled |
| QA-G-18 | Verify | Quarterly/yearly reports | Calendar boundaries, previous period, exports. | BI-007 | Unreconciled |
| QA-G-19 | Verify | Notification dispatch | Scheduled retries, dedup and terminal state. | NOTIFY-001, RESEND-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-20 | Verify | Privacy/critical alerts | Approved recipient, minimal content and synthetic delivery. | PRIV-005, RESEND-001 | PR #45 integrated; review this row against its own acceptance evidence; do not auto-close. |
| QA-G-21 | Verify | Retention scheduling | Dry-run, approval, legal holds and no auto slip/financial deletion. | PRIV-005 | Unreconciled |
| QA-G-22 | Verify | Non-local authentication | Authorized actual path, secure sessions and denied invalid requests. | AUTH-EMAIL-001, SEC-001 | Partial, integrated synthetic qualification: PR #56 exact candidate passed 244 unit + 88 browser tests and frozen-spec verification. Protected auth paths remain disabled by default; business APIs, employee provisioning, real email, activation and independent review are outstanding. The separate roster branch is candidate-only. |
| QA-G-23 | Verify | Environment isolation | Staging/actual isolation and no local bypass. | SEC-001, RMSQA-001 | Unreconciled |
| QA-G-24 | External | Physical iPad | Portrait/landscape and full owner/staff workflow. | RMSQA-001, CFG-003 | Unreconciled |
| QA-G-25 | External | QR scanning/printing | Correct origin and physical label/session isolation. | QR-001, ZONE-001, RMSQA-001 | Synthetic QR export labeling and zone-prefix preservation are in the exact-qualified integrated tree (engineering 46971570966, frozen specs 46971570959). Physical QR scanning/printing remains untested. |
| QA-G-26 | External | Actual printer | Print receipt and manual fallback. | BILL-001, RMSQA-001 | Unreconciled |
| QA-G-27 | External | Actual Resend/LINE | Controlled approved delivery, restricted group and quota. | RESEND-001, LINE-001, RMSQA-001 | Unreconciled |
| QA-G-28 | External | Independent security | Exact candidate report and no unresolved critical/high findings. | SEC-001, QA-005 | Unreconciled |
| QA-G-29 | External | Provider restore | Encrypted isolated restore, RPO/RTO and rollback. | OPS-001, QA-005 | Unreconciled |
| QA-G-30 | External | Full restaurant rehearsal | Customer-to-finance and outage recovery with all roles. | RMSQA-001 | Unreconciled |
| QA-G-31 | External | Final performance/accessibility | Current exact candidate, actual device/network and reduced motion. | PERF-002, QA-005 | Unreconciled |
| QA-G-32 | Verify | Test correction strength | Review fixture/selector changes against original invariants. | QA-005 | PR #50 waits for and asserts the service-day API's expected open record, then checks the loaded heading and retains Bangkok-midnight/UTC payment assertions. Exact integrated tree PR #53 passed engineering 46971570966 and frozen-spec 46971570959. The original failing trace is unavailable; no broader QA row is auto-closed. |

## Next engineering actions

1. Preserve and review live PRs #79–#82 without duplicating their implementation. Integrate #79 only through existing protections, then reconcile the candidate's `wrangler.jsonc`, `packages/contracts/src/index.ts` and `src/modules/zone-layout.ts` overlaps.
2. Sequence overlapping report work: qualify/integrate #80 before reconciling divergent #81, then run exact-head checks again.
3. Centrally sequence PR #82's proposed migration 0092 after the current integrated migration inventory 0001–0091; do not apply it to production.
4. Submit the dedicated Production Foundation candidate based on live develop for exact remote engineering/frozen-spec checks and independent review. Continue WP-19 PF-01–PF-30 while keeping all operational and provider gates closed.
5. Extend the existing row-level gap review with source, exact-test, integration and external evidence; do not bulk-close entries from a PR merge or aggregate test count.
6. Close release gates only with exact package evidence and stop at G13 for explicit owner approval. Keep the staging boundary health-only and production untouched.

Limitations: this document is a complete ID-level import with provisional existing-task routing, not a fresh line-by-line 251-item audit or an independent release qualification. Per-row source/test links and canonical status updates are still required as work is accepted. All confidential owner values remain in protected configuration.

## 2026-12-04 Production Foundation directive supplement

Owner decision DEC-010 added PF-01 through PF-30 as a distinct implementation work package in `docs/implementation/tasks.json` (`WP-19`, registry 0.2.85). All 30 tasks remain in progress; this supplement does not close or reclassify any of the 251 NONNA-DELTA-001 entries, RMS requirements, QA-RMS requirements or prior decisions.

The candidate slices for PF-06, PF-07, PF-08, PF-16, PF-17, PF-18, PF-20, PF-21, PF-24 and PF-25 are **BLUE**: preflight excludes its generated manifest from client-secret scanning; production operations and public routes fail closed during maintenance/unconfigured state while owner access is retained; empty schema replay is tested; and module readiness/dependencies use separated request/authorization/effective state. Emergency suspension now reaches supported local synthetic workflows, scheduled notifications are filtered by provenance before limiting, and manager resumption is preserved in the authorized local synthetic workspace. Implementation commit `1b5e870f5b0d2c3ab8e07d8717f89db5417d2141` passed local lint/typecheck/build and 442/442 unit tests; current exact-head hosted checks and review status are linked from PR #83. Predecessor `0e871d2` passed exact PR engineering and frozen-spec CI. These changes do not complete their PF tasks; provider/native recovery, upgrade-path and full 18-step acceptance, external configuration and fresh independent review remain open. `runtimeModules` reports implementation status as unassessed and qualification as unverified; it does not infer either from a flag.

PF-01–PF-05, PF-09–PF-15, PF-19, PF-22–PF-23 and PF-26–PF-30 remain **WHITE for this supplement**: related source may exist, but this handoff did not complete feature-by-feature acceptance mapping and verification for those items. PF-09 has fresh replay evidence only; upgrade-path validation remains open. All 30 tasks remain individually open in WP-19. See [the exact 2026-12-04 Production Foundation handoff](../handover/PRODUCTION_FOUNDATION_HANDOFF_2026-12-04.md) for the candidate, test evidence, preflight blockers and integration order. No production action occurred; G13 remains a separate pending owner gate.
