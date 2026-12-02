# Full gap audit

**Snapshot:** 2026-12-02. This preserves the Notion audit baseline; row statuses below are the original classification, not a current code or qualification verdict.

**Source:** [NONNA-DELTA-001 gap register](https://app.notion.com/p/42a6d0ef3a02814d80d1c6a0d57994c3), retrieved from its available page content (last edited timestamp unavailable; connector metadata marked the page unverified). All 251 unique IDs, baseline classifications, work items and completion evidence are retained below.

**Repository snapshot:** live `develop` was `c4d3ecf350363214a1ebb67db9182458ce37dd6c`; PR #45 was open at `c7f7d73fcdd9efc8c67e88eec714ca3b85add840`. Its exact engineering workflow was still running; see [release qualification](RELEASE_QUALIFICATION.md). The inherited registry in this candidate says 0.2.73 (101 tasks: 91 complete, 10 in progress) but its checkpoint points at `7a00243765971e681bdffb943987ee32f57371a1`; those registry counts are a stale snapshot, not a live completion claim.

## Crosswalk status

The Notion source contains no per-row repository task ID, source file, test, PR, SHA or reviewer mapping. No complete row-level NONNA-DELTA-to-repository crosswalk was available at this inspection. Keep the 251 source rows intact and reconcile links against [TASKS.md](../../TASKS.md), [tasks.json](tasks.json), [EVIDENCE.md](EVIDENCE.md) and [BLOCKERS.md](BLOCKERS.md); do not infer that a baseline status describes current source. The Notion page itself says “Verify” is not proof of absence and asks that implementation evidence be tied to exact candidate SHAs.

## Baseline summary

| Original classification | Rows |
| --- | ---: |
| Missing | 29 |
| Partial | 43 |
| Verify | 91 |
| Owner input | 9 |
| External | 41 |
| Development-only | 34 |
| Owner decision | 1 |
| Pending | 2 |
| Owner approval | 1 |

Total: **251 unique IDs**.

## A. Public website and content (29)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| WEB-01 | Missing | Events page /events | Render approved event content and inquiry navigation. |
| WEB-02 | Missing | Journal /journal | Published article listing, article navigation and unpublish handling. |
| WEB-03 | Missing | Contact /contact | Verified contact information and usable contact form. |
| WEB-04 | Missing | Privacy /policies/privacy | Render approved versioned Thai policy. |
| WEB-05 | Missing | Terms /policies/terms | Render approved terms; no invented legal text. |
| WEB-06 | Missing | English equivalents of five pages | All corresponding /en routes render reviewed translations. |
| WEB-07 | Partial | Homepage prototype notices | Environment/content-state-aware; retain synthetic warnings in test. |
| WEB-08 | Partial | Internal image IDs in captions | Approved captions replace internal IDs/pending copy in published mode. |
| WEB-09 | Partial | Hardcoded homepage text | Revisioned CMS controls headline, introduction and story copy. |
| WEB-10 | Partial | Hardcoded hero photo | Select approved hero media in CMS. |
| WEB-11 | Partial | Hardcoded featured gallery | Published gallery selections control public placement. |
| WEB-12 | Verify | Static media manifest and replacement | Archive/replace approved asset and verify every public reference updates. |
| WEB-13 | Partial | Story pending copy | Published story rendered in both languages. |
| WEB-14 | Partial | Experiences pending copy | Published experience content rendered in both languages. |
| WEB-15 | Partial | Static branding | Approved logo/brand asset selection controls all relevant surfaces. |
| WEB-16 | Owner input | Final logo artwork | Original reviewed horizontal, vertical, icon and monochrome versions. |
| WEB-17 | Owner input | Brand manual | Versioned manual with actual approved artwork, typography, colors and usage. |
| WEB-18 | Verify | Public announcements | Create, schedule, publish, expire and withdraw with revision history. |
| WEB-19 | Verify | Bilingual content | Reviewed Thai/English copy and explicit missing-translation states. |
| WEB-20 | Verify | Dynamic SEO title/description | Approved page metadata applied to every public route. |
| WEB-21 | Verify | Social preview metadata | Approved Open Graph image and description. |
| WEB-22 | Verify | Production canonical origin | Use approved website origin, not staging. |
| WEB-23 | Verify | hreflang | Correct th/en alternate URLs. |
| WEB-24 | Verify | Sitemap | Only eligible published routes and articles. |
| WEB-25 | Verify | Robots | Private/unpublished/test routes excluded; access controls remain independent. |
| WEB-26 | Verify | Structured data | Verified business facts only. |
| WEB-27 | Verify | Not-found behavior | Unknown, removed, unpublished routes have suitable response and no index. |
| WEB-28 | Verify | Navigation/footer CMS | Approved changes propagate without source edits. |
| WEB-29 | External | Actual mobile navigation and language switching | Hands-on device acceptance. |

## B. Reservations (12)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| RES-01 | Missing | Dynamic reservation times | Published service windows, valid time slots and timezone. |
| RES-02 | Missing | Party-size options | Use approved configurable min/max; test 1–20 where configured. |
| RES-03 | Missing | Seating preferences | Fetch eligible published options; remove test-zone IDs. |
| RES-04 | Partial | Booking horizon, holidays and blackouts | Unavailable dates/periods not offered; server enforces same policy. |
| RES-05 | Partial | Privacy notice | Fetch active version, accept current text, store version; stale submission rejected. |
| RES-06 | Partial | Contact model | Reconcile mandatory phone and optional email with approved contract; correct input type. |
| RES-07 | Missing | Customer cancellation | Authorized private status-token path; isolate other reservations. |
| RES-08 | Missing | Cancellation deadline | Enforce configured deadline, default two hours before booking. |
| RES-09 | Verify | Status and cancellation UX | Clear lookup, expiry and recovery behavior without exposing secrets. |
| RES-10 | Development-only | Public reservation API | Qualified actual environment path; protected staged tests before live. |
| RES-11 | External | Reservation email | Authorized controlled delivery; no live customer mail during development. |
| RES-12 | Partial | Private-event inquiry | Public event content linked to actual approved inquiry workflow. |

## C. Contact and feedback (8)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| PUB-01 | Missing | Public contact form | Validated, localized, bounded request submission and current notice. |
| PUB-02 | Verify | Contact records and admin queue | Owner-authorized record management, purpose and minimal data. |
| PUB-03 | Verify | Acknowledgement | Accurate submission result and approved delivery where applicable. |
| PUB-04 | Verify | Resolution/audit | Authorized status transitions and history. |
| PUB-05 | Verify | Contact retention | 90 days after resolution subject to holds and approved activation. |
| PUB-06 | Partial | Feedback notice | Active approved notice revision, not hardcoded synthetic version. |
| PUB-07 | Development-only | Actual feedback submission | Actual data path protected by publication and privacy gates. |
| PUB-08 | Development-only | Actual feedback moderation | Scoped real records and aggregate-only marketing access. |

## D. Admin CMS (18)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| CMS-01 | Missing | Website section | Enable real workspace reusing Pages and media; no coming-soon screen. |
| CMS-02 | Missing | Translations section | Review/edit Thai and English, translation completeness and publication. |
| CMS-03 | Partial | Homepage settings | Edit all ordinary homepage content without redeploy. |
| CMS-04 | Partial | Brand configuration | CMS-selected reviewed assets and identity. |
| CMS-05 | Verify | Global navigation editor | Editable approved link order and labels. |
| CMS-06 | Verify | Footer editor | Editable approved links and business information. |
| CMS-07 | Verify | Announcements | End-to-end publication and expiry. |
| CMS-08 | Verify | Publication preview | Draft previews scoped to authorized accounts and not publicly indexed. |
| CMS-09 | Partial | Admin locale | Thai default and English option across workspaces. |
| CMS-10 | Verify | Light/dark/system | Persist selected admin theme and accessible contrast. |
| CMS-11 | Verify | Fullscreen | Touch-accessible workspace control; device fallback. |
| CMS-12 | Verify | Global search | Scope-filtered search; no restricted result leakage. |
| CMS-13 | Verify | Dashboard widgets | Owner/manager customization and correct capabilities. |
| CMS-14 | Partial | Navigation capabilities | Filter all applicable sections, server independently enforces permissions. |
| CMS-15 | Development-only | Actual readiness | Derive from actual environment evidence, not synthetic counts. |
| CMS-16 | Development-only | Environment labels | Correct labels for development, protected staging and actual mode. |
| CMS-17 | Verify | Guided onboarding | All 15 categories navigate to working editors; save/resume. |
| CMS-18 | Development-only | Actual settings activation | Approved actual revisions consumed without PC/terminal. |

## E. Configuration propagation (8)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| CFG-G-01 | Partial | Field-to-consumer matrix | Every ordinary setting mapped to schema, editor, publication, server consumer, UI and test. |
| CFG-G-02 | Verify | Persistence and validation | Draft, verify, approve, publish, stale revision and authorization tested. |
| CFG-G-03 | Verify | Public projections | Only approved effective settings rendered; no private field leakage. |
| CFG-G-04 | Verify | Operational enforcement | New orders/reservations/payments obey current effective settings. |
| CFG-G-05 | Verify | Historical snapshot invariants | Settings updates cannot rewrite old order prices, payments or receipts. |
| CFG-G-06 | Partial | Actual vs synthetic readiness | Separate data provenance and verified status; unknown not zero. |
| CFG-G-07 | Verify | No routine terminal work | Owner can edit business data via iPad without code or redeploy. |
| CFG-G-08 | Verify | Propagation tests | Change setting and demonstrate API plus UI effect and denied invalid action. |

## F. Authentication and protected access (14)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| AUTH-G-01 | Development-only | Session resolver | Implement qualified non-local actor resolution; preserve isolated local sessions. |
| AUTH-G-02 | Missing | Initial owner provisioning | Secure authorized bootstrap, no public enrollment or default account. |
| AUTH-G-03 | Development-only | Owner password sign-in | Actual account path with throttling and session controls. |
| AUTH-G-04 | Development-only | Email verification | One-use expiring credentials and verified recipient; no MFA claim. |
| AUTH-G-05 | Development-only | Password recovery | Verified recovery, session revocation and audit. |
| AUTH-G-06 | Development-only | Manager email/PIN recovery | Preserve owner hierarchy and revocation. |
| AUTH-G-07 | Development-only | Employee setup/sign-in | Actual approved ID/PIN lifecycle; no public synthetic account claims. |
| AUTH-G-08 | Verify | Logout/revocation | Actual expiry, role change and disabled/resigned account tests. |
| AUTH-G-09 | External | Protected remote staging | Application-side access qualification, synthetic only. |
| AUTH-G-10 | Verify | Identity separation | No development provider or session accepted in actual mode. |
| AUTH-G-11 | External | Universal setup PIN risk | Independent review of approved 000000/24-hour policy. |
| AUTH-G-12 | External | Permanent QR risk | Independent review of copied-link/occupied-session residual risks. |
| AUTH-G-13 | Owner decision | Deferred MFA release policy | Resolve frozen production gate explicitly; email verification is not MFA. |
| AUTH-G-14 | External | Independent technical review | Candidate-bound findings resolved and documented. |

## G. Restaurant operations (16)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| RMS-G-01 | Development-only | Actual operational mode | Explicit authorized execution scope; preserve current synthetic safety. |
| RMS-G-02 | Development-only | Zone/table creation | Actual isolated records and stable IDs. |
| RMS-G-03 | Development-only | Service-day management | Actual opening, closing and reconciliation. |
| RMS-G-04 | Development-only | Arrival and occupancy | Actual reserved/walk-in arrival, atomic allocation. |
| RMS-G-05 | Development-only | Guest ordering | Actual occupied-only resolution, device limits and order rules. |
| RMS-G-06 | Development-only | Manual staff orders | Actual authorized actor and audit, server prices. |
| RMS-G-07 | Development-only | Kitchen/beverages | Actual station queues and role-limited transitions. |
| RMS-G-08 | Development-only | Fulfillment/cleaning | Actual pickup, delivery, issues and clean-before-available. |
| RMS-G-09 | Development-only | Settlement | Actual verified payments, immutable financial ledger. |
| RMS-G-10 | Development-only | Employee authorization | Actual role, employment and session checks. |
| RMS-G-11 | Verify | Environment isolation | No synthetic/actual or staging/production cross-read/write. |
| RMS-G-12 | Partial | QR export origin | Verified canonical production origin and matching production locator; label staging QR clearly. |
| RMS-G-13 | Verify | Stale connection and recovery | Visible failed/pending/committed states; paper fallback. |
| RMS-G-14 | Verify | Notifications | Audible and visible role events with blocked-audio fallback. |
| RMS-G-15 | Verify | Manager overview | Occupancy, delayed orders, pending bills and operational exceptions. |
| RMS-G-16 | External | Restaurant rehearsal | All roles complete full service-day script with evidence. |

## H. Private events (9)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| EVT-G-01 | Missing | Public inquiry | Events page and approved event request flow. |
| EVT-G-02 | Partial | Custom event menus | Event-specific approved pricing/items rather than only ordinary menu preorders. |
| EVT-G-03 | Verify | Assigned coordinator | Authorized manager assignment and visibility. |
| EVT-G-04 | Partial | Separate event-table bills | Support per-table settlement without duplicate financial recognition; event/ordinary partition alone insufficient. |
| EVT-G-05 | Partial | Deposit cancellation | Explicit owner-review state and policy-driven resolution. |
| EVT-G-06 | Verify | Deposit refund | Audited disposition linked to original verified deposit. |
| EVT-G-07 | Verify | Deposit forfeiture | Only approved policy and authorized accounting disposition; no automatic forfeiture. |
| EVT-G-08 | Development-only | Actual event settlement | Isolated actual data and verified allocations. |
| EVT-G-09 | External | Event accounting acceptance | Real policy, reconciliation and rehearsal. |

## I. Finance and receipts (14)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| FIN-G-01 | Partial | Payment method enforcement | Published enabled methods drive UI and server; reject disabled methods. |
| FIN-G-02 | Partial | Payment destination presentation | Verified approved destination only; never expose unrelated bank details. |
| FIN-G-03 | Verify | Official PromptPay QR | Approved current asset shown to eligible customer/staff; no auto banking verification. |
| FIN-G-04 | Verify | VAT calculation | Implement applicable configured treatment after legal/accounting review; unknown not zero. |
| FIN-G-05 | Verify | Inclusive/exclusive tax | Integer satang, documented rounding and historical snapshots. |
| FIN-G-06 | Partial | Receipt issuer identity | Approved issuer details included in immutable receipt snapshot and output. |
| FIN-G-07 | Partial | Registered address | Configured address in applicable receipt fields. |
| FIN-G-08 | Partial | Taxpayer/branch fields | Render only applicable approved values; ordinary receipt not falsely tax invoice. |
| FIN-G-09 | Verify | Paper width | Configurable print layout with manual fallback; physical printer later. |
| FIN-G-10 | Verify | Customer digital receipt | Scoped delivery/retrieval without leaking another session or collecting new unnecessary data. |
| FIN-G-11 | Partial | Incorrect settled-bill correction | Audited manager correction preserving receipts and payment history; existing reopen only outstanding. |
| FIN-G-12 | Development-only | Actual verification | Actual manager/owner verifies funds; receipt issued once. |
| FIN-G-13 | External | Physical receipt printer | Actual paper, browser and device acceptance. |
| FIN-G-14 | Owner input | Tax invoice compliance | Supply actual tax data and qualified requirements before activation. |

## J. BI and reporting (16)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| BI-G-01 | Development-only | Actual settlement reports | Actual data query currently returns empty; implement source-backed verified totals. |
| BI-G-02 | Development-only | Weekly snapshots | Synthetic basis hardcoded; separate actual report generation. |
| BI-G-03 | Partial | Quarterly reporting | Correct calendar aggregation and comparable periods. |
| BI-G-04 | Partial | Yearly reporting | Correct calendar aggregation and safe bounded ranges. |
| BI-G-05 | Verify | Longer-period comparisons | Prior-period coverage and unknown versus zero. |
| BI-G-06 | Verify | Actual headcount | Arrival/occupancy source, no double count combined tables/events. |
| BI-G-07 | Verify | Table utilization | Define denominator and actual occupied duration. |
| BI-G-08 | Verify | Menu sales/product mix | Accepted/served/cancelled items separated from settlement revenue. |
| BI-G-09 | Verify | Preparation performance | Station timing, delay and delivery metrics. |
| BI-G-10 | Verify | Unresolved payment dashboard | Unpaid bills, exceptions and close checklist. |
| BI-G-11 | Partial | Event deposit liabilities | Held vs applied/refunded and actual reconciliation. |
| BI-G-12 | Verify | Executive financial widgets | Actual verified sales, methods, tips, adjustments and deposits. |
| BI-G-13 | Verify | Acquisition/ordering funnel | Separate marketing engagement and restaurant operations. |
| BI-G-14 | Verify | Manual metrics vs RMS dedup | No duplicate revenue from manual/POS/recovered records. |
| BI-G-15 | Owner input | Actual campaign ROI | Actual spend, margins and attributable outcomes; no invented causal lift. |
| BI-G-16 | External | iPad export/printing | Actual CSV/PDF workflow and role-scoped access. |

## K. Resend and communication (14)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| MSG-01 | Missing | New privacy request notification | Minimal reference and authorized CMS link to approved internal recipient. |
| MSG-02 | Missing | Privacy owner action required | Deduplicated event trigger and bounded delivery. |
| MSG-03 | Missing | Privacy lifecycle updates | Approved internal status transitions only; no requester disclosure. |
| MSG-04 | Missing | Critical incident alert | Trigger from persisted verified incident, sanitized summary. |
| MSG-05 | Missing | Backup failure alert | Trigger from actual or mocked authoritative backup result. |
| MSG-06 | Missing | Recovery failure alert | Trigger from actual or mocked authoritative recovery result. |
| MSG-07 | Development-only | Reservation confirmation | Actual scoped delivery behind approved flags. |
| MSG-08 | Development-only | Reservation updates | Actual confirmed/declined/cancelled notification with consent and current address. |
| MSG-09 | Development-only | Credential emails | Actual verification/recovery security, no secrets in logs. |
| MSG-10 | Owner input | Reply-to | Verified monitored mailbox; sender domain alone does not establish receiving. |
| MSG-11 | Partial | Automatic dispatch | Durable processor invoked through authorized scheduled path; no competing outbox. |
| MSG-12 | Partial | Scheduled retries | Bounded retry, lease recovery, idempotency and terminal failures. |
| MSG-13 | Verify | Failed notification management | Operator review/retry without financial mutation. |
| MSG-14 | External | Provider delivery | Controlled authorized test, accepted versus delivered distinguished. |

## L. LINE integration (8)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| LINE-G-01 | Partial | Upload notification dispatch | Timely automatic attempt from persisted evidence event. |
| LINE-G-02 | Partial | Verification notification dispatch | Outbox and adapter connected to authorized dispatcher. |
| LINE-G-03 | Partial | Rejection notification dispatch | Same durable workflow, no settlement side effects. |
| LINE-G-04 | Development-only | Optional cash summary | Actual scoped service-day totals and correct setting. |
| LINE-G-05 | Verify | Secure evidence URL | Correct approved origin and authorized access; no public slip attachment. |
| LINE-G-06 | Owner input | Restricted group | Correct channel and owner/manager membership; secrets managed. |
| LINE-G-07 | External | Actual delivery | Controlled authorized test and acceptance evidence. |
| LINE-G-08 | External | Free-tier quota | Verify quota, retry budget and no paid upgrade. |

## M. Privacy (15)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| PRIV-G-01 | Missing | Thai policy | Approved text rendered through public CMS route. |
| PRIV-G-02 | Missing | English policy | Reviewed translation rendered. |
| PRIV-G-03 | Partial | Reservation notice | Active revision and recorded acceptance. |
| PRIV-G-04 | Partial | Feedback notice | Active revision and recorded acceptance. |
| PRIV-G-05 | Missing | Contact privacy | Purpose, data minimization, retention and request linkage. |
| PRIV-G-06 | Missing | Internal notifications | Use owner-approved Gmail address; no sensitive payload. |
| PRIV-G-07 | Verify | Requester response | Owner verifies requester against recorded contact before disclosure. |
| PRIV-G-08 | Partial | Automatic eligible retention | Scheduled approved nonfinancial/non-slip processing; dry-run first. |
| PRIV-G-09 | Verify | Dry-run and approval | Eligibility, holds, exceptions, audit, safe repeat execution. |
| PRIV-G-10 | Development-only | Employee photos | Actual disposition only after approved activation; 30/90-day policy. |
| PRIV-G-11 | Development-only | Employee metadata | Actual minimization after approved 365-day policy. |
| PRIV-G-12 | Development-only | Payment evidence | Actual restricted access and manual disposition only. |
| PRIV-G-13 | Owner input | Financial retention | Separate legal/accounting decision; no automated financial destruction. |
| PRIV-G-14 | External | Restore privacy reconciliation | Do not reactivate deleted data or revoked accounts/tokens. |
| PRIV-G-15 | External | Legal activation | Applicable owner/legal review and versioned authorization. |

## N. Monitoring and incidents (10)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| OPS-G-01 | Verify | Persistent incident history | Reuse existing health records; implement smallest missing durable record. |
| OPS-G-02 | Verify | Severity classification | Defined critical conditions and source evidence. |
| OPS-G-03 | Missing | Alert triggers | Verified incident events, not invented incidents. |
| OPS-G-04 | Verify | Acknowledgement | Authorized actor/time and status. |
| OPS-G-05 | Verify | Resolution | Audited closure and residual action. |
| OPS-G-06 | Missing | Critical email | Approved internal recipient and sanitized payload. |
| OPS-G-07 | Verify | Queue health | Provider counts, age, retries, terminal failures without credentials. |
| OPS-G-08 | Partial | Backup health | Last successful actual backup and integrity evidence. |
| OPS-G-09 | Partial | Recovery status | Actual recovery record and measured outcome. |
| OPS-G-10 | External | Usage monitoring | Actual Worker/D1/R2 limits, alerts and budget evidence. |

## O. Backup and recovery (12)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| BAK-G-01 | External | Daily 03:00 ICT backup | Actual scheduled execution with approved resources. |
| BAK-G-02 | External | Sunday integrity check | Actual checksum and completeness evidence. |
| BAK-G-03 | External | Encrypted backup | Verify encryption and authorized key/access handling. |
| BAK-G-04 | External | 30-day retention | Verify retention enforcement and legal holds. |
| BAK-G-05 | Verify | D1/R2 completeness | Synthetic passed; actual inventory and financial invariants required. |
| BAK-G-06 | External | Isolated provider restore | Restore without overwriting active data. |
| BAK-G-07 | External | RPO | Measure and meet 24-hour target. |
| BAK-G-08 | External | RTO | Measure and meet four-hour target. |
| BAK-G-09 | External | Privacy reconciliation | Deletion markers and revoked identities preserved after restore. |
| BAK-G-10 | Missing | Backup failure notices | Connect authoritative failure to alert workflow. |
| BAK-G-11 | External | Rollback rehearsal | Candidate, schema compatibility and recovery plan tested. |
| BAK-G-12 | External | Capacity and cost | Free-tier fit and no unauthorized expenditure. |

## P. Infrastructure (16)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| INF-G-01 | Pending | Integrate PR #43 | Review exact tests and merge-tree provenance. |
| INF-G-02 | Pending | Guarded staging migrations | Apply qualified 0064–0074 or later verified inventory; health smoke. |
| INF-G-03 | Verify | Upgrade path | Fresh and existing database migration tests, not only clean install. |
| INF-G-04 | Partial | Worker naming | Reconcile wrangler base names with one existing nonna Worker and named preview. |
| INF-G-05 | External | D1 isolation | Verify distinct correct staging/production bindings. |
| INF-G-06 | External | R2 isolation | Verify separate media, private and backup bindings. |
| INF-G-07 | External | Protected remote access | Application-side gate; never expose unqualified application. |
| INF-G-08 | Development-only | Production identity configuration | Complete and qualify actual path. |
| INF-G-09 | Owner input | Production origin | Approved [nonnacafe.cc.cd](http://nonnacafe.cc.cd) configuration; separate email domain. |
| INF-G-10 | External | DNS/TLS/routing | Verify actual domain control, HTTPS and intended Worker routes. |
| INF-G-11 | Owner input | Runtime secrets | Managed scoped credentials; no API key in CMS or public Git. |
| INF-G-12 | Verify | Activation flags | Fail closed; independent staging and actual activation controls. |
| INF-G-13 | External | Scheduled execution | Actual reports, notifications, retention and backup schedule. |
| INF-G-14 | External | Codex Cloud editor | Publisher confirms actual private visibility and setup/start fields. |
| INF-G-15 | External | Cost and quota | Actual free-tier and resource headroom; no paid change. |
| INF-G-16 | Owner approval | Exact candidate release | Final gate only after all prerequisites. |

## Q. Qualification extensions (32)

| ID | Baseline | Work item | Completion evidence stated in source |
| --- | --- | --- | --- |
| QA-G-01 | Verify | 28 localized public routes | Route, content, SEO and missing/unpublished behavior. |
| QA-G-02 | Verify | No placeholder on approved public content | Synthetic warnings preserved only where appropriate. |
| QA-G-03 | Verify | Homepage CMS publishing | Draft invisible, published effective, rollback tested. |
| QA-G-04 | Verify | Media replacement/archival | Public placements update and old private objects protected. |
| QA-G-05 | Verify | Website/Translations admin | Scoped edits, review and publication. |
| QA-G-06 | Verify | Dynamic booking settings | Change windows, party size, zones and blackout; API agrees. |
| QA-G-07 | Verify | Public cancellation | Token scope, deadline, replay and state transitions. |
| QA-G-08 | Verify | Contact lifecycle | Submit, review, resolve, retention and abuse handling. |
| QA-G-09 | Verify | Settings consumers | Field-to-consumer matrix with regression evidence. |
| QA-G-10 | Verify | Payment method control | UI plus API rejection of disabled method. |
| QA-G-11 | Verify | Payment destination | Only current approved verified values exposed. |
| QA-G-12 | Verify | Tax and receipt fields | Approved policy, rounding and immutable history. |
| QA-G-13 | Verify | Digital receipt access | Correct recipient/session and no historical leakage. |
| QA-G-14 | Verify | Settled-bill correction | Authorized, idempotent, audited and conserved. |
| QA-G-15 | Verify | Event custom menu | Approved scope and immutable price snapshots. |
| QA-G-16 | Verify | Per-table event settlement | Conservation and deposit allocated once. |
| QA-G-17 | Verify | Actual financial aggregation | Actual records, refunds, tips, deposit liabilities and dedup. |
| QA-G-18 | Verify | Quarterly/yearly reports | Calendar boundaries, previous period, exports. |
| QA-G-19 | Verify | Notification dispatch | Scheduled retries, dedup and terminal state. |
| QA-G-20 | Verify | Privacy/critical alerts | Approved recipient, minimal content and synthetic delivery. |
| QA-G-21 | Verify | Retention scheduling | Dry-run, approval, legal holds and no auto slip/financial deletion. |
| QA-G-22 | Verify | Non-local authentication | Authorized actual path, secure sessions and denied invalid requests. |
| QA-G-23 | Verify | Environment isolation | Staging/actual isolation and no local bypass. |
| QA-G-24 | External | Physical iPad | Portrait/landscape and full owner/staff workflow. |
| QA-G-25 | External | QR scanning/printing | Correct origin and physical label/session isolation. |
| QA-G-26 | External | Actual printer | Print receipt and manual fallback. |
| QA-G-27 | External | Actual Resend/LINE | Controlled approved delivery, restricted group and quota. |
| QA-G-28 | External | Independent security | Exact candidate report and no unresolved critical/high findings. |
| QA-G-29 | External | Provider restore | Encrypted isolated restore, RPO/RTO and rollback. |
| QA-G-30 | External | Full restaurant rehearsal | Customer-to-finance and outage recovery with all roles. |
| QA-G-31 | External | Final performance/accessibility | Current exact candidate, actual device/network and reduced motion. |
| QA-G-32 | Verify | Test correction strength | Review fixture/selector changes against original invariants. |
