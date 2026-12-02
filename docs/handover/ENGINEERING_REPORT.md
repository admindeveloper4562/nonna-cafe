# PROJECT NONNA engineering report

Report date: 2026-12-02
Scope: historical sections retain earlier checkpoints; current v0.19.0 candidate addendum is below
Repository: https://github.com/admindeveloper4562/nonna-cafe

## v0.19.0 candidate addendum — 2026-12-02

Milestone 0.19.0 is **Engineering Completion and Owner Configuration Readiness**, not a release or qualification claim. Application version remains 0.1.0 and frozen specification 0.2.0 is unchanged. Owner decisions DEC-004–DEC-007 approve synthetic engineering for the ordinary iPad CMS, protected payment/tax configuration, email verification and reviewed privacy lifecycles; authenticator-app MFA is deferred. Actual restaurant, employee, bank and tax values remain unset.

- Canonical `develop` is `7a00243765971e681bdffb943987ee32f57371a1`; PRs #1–#44 are merged. PR #44's immutable receipts and migration 0063 completeness guard are integrated. Draft PR #43 is currently at `12dc1babf21f1d5cde48810a6dca8f3e01cf0c6c`; it adds source-backed 15-category readiness, resumable iPad setup, an approved payment-QR picker, year-long aggregate reporting and privacy restore pagination. Exact remote qualification is pending.
- The candidate includes migrations 0064–0074 for waitlist, staff-entered orders, event conversion/deposits, email and provider acceptance, weekly settlement snapshots, employee privacy and synthetic payment-evidence access/restore. Candidate migrations are not applied remotely.
- Registry 0.2.73 contains 101 tasks: 91 complete, 10 in progress, 0 not started. RESEND-001 remains partial because privacy requests lack an approved requester-address contract and system health has no incident/escalation source. RMSQA-001 remains partial until the exact scenario evidence is reconciled.
- Latest staging evidence is run `46808703232`: existing Worker `nonna`, Preview `https://staging-nonna.admin-developer4562.workers.dev`, migrations 0062–0063, `/healthz` HTTP 200 and application routes HTTP 404. Production is untouched. The health-only boundary remains mandatory.
- Current draft guard engineering run `46827441155` intentionally skipped application checks; its failed `quality` guard is not an application failure or qualification. Frozen-spec run `46827441154` passed. Full engineering/frozen-spec qualification for the exact ready PR #43 head remains pending. Source-package test results and their limits are recorded in `docs/implementation/EVIDENCE.md`.

See [`FINAL_ENGINEERING_STATUS.md`](FINAL_ENGINEERING_STATUS.md) for the final exact candidate, test runs, implementation matrices and owner handover once the current qualification completes.

## Executive checkpoint

The latest integrated application candidate is PR #40 on develop. Its exact candidate checks passed and the post-merge staging workflow preserved the health-only boundary. PR #40 added no migration and did not touch production.

The engineering workflow reported 135 passing unit tests and 75 Playwright cases across Chromium, Firefox and WebKit. One cleaning-carrier browser case was flaky: it timed out on the first attempt and passed on retry. A focused 15-second assertion wait is being prepared; it is not verified until its exact candidate run completes without a flaky retry.

Application version 0.1.0 is unreleased. The 0.18.0 RMS milestone and 1.0.0 production release are not qualified. Current runtime verification does not replace physical iPad, owner/legal, independent security, provider recovery or production approval.

## Repository

| Item | State |
| --- | --- |
| Repository | admindeveloper4562/nonna-cafe |
| Canonical branch | develop |
| Latest integrated SHA | 34152edb95838988a45d77daac8d5d8f9160ee48 |
| Integrated tree | c11d57c182a9ebe80ff105f4872f97baa7e301be |
| Latest application PR | #40, merged |
| Exact PR candidate | 5e26ae97105ab140336f2c40271e68c4a0f301fe |
| PR base | 55b04196a305b7f52831e9cd823eeb9d2bf0247b |
| Candidate qualification | Engineering run 46778241920; frozen-spec run 46778241833 |
| Post-merge staging | Run 46779508896 |
| Migrations | 0001–0061, 61 total |
| Application version | 0.1.0, unreleased |
| Effective specification | 0.2.0; specifications 0.1.0 and 0.2.0 are frozen |

PR #40 used a two-parent merge commit; its resulting tree equals the exact candidate tree. PRs #1–#40 are merged. No open application PR was observed before preparing this checkpoint. The current task branch is chore/nonna-final-checkpoint, based on develop at 34152edb95838988a45d77daac8d5d8f9160ee48; it contains a focused Playwright wait change and checkpoint documentation awaiting publication and remote qualification.

### Source inventory

The tracked source count is 362 files and 49,096 lines. It includes tests, migrations and scripts; it excludes generated files, dependencies, documentation and JSON configuration/lockfiles.

| Language | Files | Lines |
| --- | ---: | ---: |
| TypeScript and TSX | 247 | 38,687 |
| CSS | 21 | 2,672 |
| JavaScript and MJS | 7 | 252 |
| HTML | 1 | 45 |
| SQL | 71 | 6,312 |
| Shell | 11 | 485 |
| Python | 4 | 643 |

## Task completion

Registry 0.2.71 contains 98 tasks: 91 complete, 7 in progress, 0 not started (92.9%).

Complete synthetic engineering acceptance is integrated for RMS-01, table state and reservation allocation, dining sessions and event arrival, QR orders, customer service, kitchen preparation, beverages, fulfillment, cleaning, billing, manual payments, private evidence review, the disabled LINE outbox, service-day operations and reconciliation. These statuses do not imply live owner configuration, application exposure or production qualification.

| State | Task IDs |
| --- | --- |
| In progress | CLOUD-001, QA-005, CFG-001, CFG-002, EMP-003, PRIV-005, RMSQA-001 |
| Not started | None |

RMS-01 is implemented, verified and integrated for synthetic employee identity and lifecycle: independent S/R/C/M/O number sequences, atomic allocation, stable/history-preserving IDs, owner-scoped role/capability changes, PIN enrollment/expiry, suspension/resignation and session revocation. Privileged MFA, accepted residual risk and independent production security review remain external.

RMS-02 is the specification requirement for central iPad CMS configuration; it is tracked through CFG-001 and CFG-002 rather than a separate registry ID. Revisioned profile/payment settings, preparation stations, reservation/event policy, zones/tables, employee, privacy, menu and content settings use existing domain workflows. CFG-001/CFG-002 remain open for remaining category coverage and actual supplied business values. Unknown values remain unset.

### Milestone matrix

| Milestone | Engineering status | Qualification |
| --- | --- | --- |
| 0.2.0–0.8.0 | Historical local milestones | Locally qualified only; not application releases |
| 0.9.0 | Candidate | Not qualified: privacy, staging security and external release gates |
| 0.10.0 Employees/configuration | In progress | CFG-001/CFG-002, EMP-003 and PRIV-005 remain open |
| 0.11.0 Tables/dining | Synthetic implementation integrated | Not release-qualified |
| 0.12.0 QR/service | Synthetic implementation integrated | Not release-qualified |
| 0.13.0 Kitchen/beverages | Synthetic implementation integrated | Not release-qualified |
| 0.14.0 Fulfillment/cleaning | Synthetic implementation integrated | Not release-qualified |
| 0.15.0 Billing/payments | Synthetic implementation integrated | Not release-qualified |
| 0.16.0 LINE/reconciliation | Synthetic implementation integrated; provider disabled | Not release-qualified |
| 0.17.0 Integrated RMS | Integrated synthetic flows exist | RMSQA-001 remains open |
| 0.18.0 Final qualification | In progress | Not qualified |
| 1.0.0 | Not started | Requires all applicable production gates and explicit owner approval |

## Implemented modules

The application contains these integrated areas:

- Thai-first public website, published-page CMS, bilingual menu, media library, uploads and review.
- Reservations, service windows, blackout dates, arrivals, table assignment and event/preorder workflows.
- Employee roster, stable identifiers, role capabilities, protected synthetic PIN lifecycle and session revocation.
- Revisioned restaurant profile, payment policy, preparation stations and 15-category configuration readiness.
- Table zones, dining sessions, occupied-only QR resolution, guest orders and service requests.
- Food and beverage queues, station controls, partial readiness, delivery and cleaning.
- Shared bills, split portions, payment allocations, tips, adjustments, refunds and private transfer evidence.
- Asia/Bangkok service days, settlement reconciliation and synthetic paper recovery.
- Durable notification outboxes with bounded retries; Resend and LINE delivery are not integrated or enabled.
- Privacy inventory, requests, holds, tombstones, retention exceptions and restored-data reconciliation.
- Campaigns, calendar, content studio, vouchers, analytics, daily metrics and reports.

### API route inventory

Worker entry points include /healthz, /api/health, /media/assets/:id, /media/*, /r/:code, /api/v1/public, /api/v1/auth, /api/v1/admin and feature endpoints mounted under /api/v1.

Mounted feature route modules cover:

- Public pages, experiences, menus, table QR resolution, guest ordering and service requests.
- Admin pages, menu/categories, media upload/review, settings/readiness, users/employees, zones/tables and system health.
- Authentication, employee enrollment/login, reservations, private events, arrival and allocation.
- Marketing campaigns, calendar, links, vouchers, analytics, funnel/trends/attribution, daily metrics and reports.
- Kitchen/beverage queues and controls, fulfillment, dining sessions, billing, payments, evidence and legal holds.
- Privacy requests and retention, service-day open/close/reconciliation/recovery, and RMS notification outbox.

Representative module sources are src/worker.ts and src/modules/*.ts. The application includes structured errors and no-store controls on sensitive projections. Production route exposure remains prohibited.

### UI route inventory

Public routes are localized at Thai paths and their /en counterparts: /, /our-story, /menu, /experiences, /gallery, /reservations, /feedback, /promotions, /events, /journal, /visit, /contact, /policies/privacy and /policies/terms. Published CMS pages are routed from persisted publications.

Admin and staff entry routes are /admin/ and /staff/. Admin sections include Overview, Pages, Digital Menu, Media Studio, Reservations, Employees, Zones and Tables, Marketing, Content Calendar, Content Studio, Analytics, Customer Feedback, Users and Permissions, Privacy and Data, Settings, and System Health. Website and Translations navigation remain marked unavailable. Staff workspaces include reservations, tables/cleaning, kitchen, beverages, fulfillment, billing, service requests, vouchers and service days.

## Role-capability matrix

Employee classes map to system roles: O to owner, M to manager, and S/R/C to staff. Authorization is enforced server-side from persisted role capabilities.

| Role | Capability summary |
| --- | --- |
| Owner | Wildcard administrative capability plus explicit private evidence review/disposition controls |
| Manager | Operational, content, employee and reporting access: analytics; beverage; billing and evidence review; campaigns; content; dining; employees; feedback; fulfillment; kitchen; media; menu; metrics; notifications; payment submit/verify; promotions; reports; reservations; RMS notifications; service days/requests; settings; tables; vouchers; zones |
| Marketing | Analytics read; campaign and content read/write; aggregate feedback; media upload/read/write; menu read; promotions read/write |
| Staff | Dining read/write; menu read; reservation read/write; voucher redemption |

Owner-only actions include privileged capability changes and private evidence disposition. Manager authorization is scoped by the employee classification and domain capability. Exact persisted capabilities are seeded additively in migrations 0002 and later feature migrations; source enforcement is in src/modules/auth.ts and employee modules.

## Database, migration and storage inventory

All 61 tracked migrations apply in an in-memory synthetic SQLite replay and define 103 application tables. The exact table inventory is:

analytics_events, analytics_ingest_guard, audit_events, bill_adjustments, bill_amendments, bill_lines, bill_payment_allocations, bill_payment_evidence, bill_payments, bill_portion_lines, bill_portion_sets, bill_portions, bill_reference_sequences, bill_refunds, bill_reopen_requests, bill_reopen_tables, bill_tips, bills, campaign_channels, campaign_links, campaign_revisions, campaign_translations, campaigns, content_calendar, content_calendar_revisions, content_page_revisions, customer_feedback, daily_metric_imports, daily_metric_revisions, daily_metrics, dining_sessions, dining_tables, employee_auth_credentials, employee_id_history, employee_id_reuse_pool, employee_id_sequences, employee_profile_photos, employee_records, feedback_idempotency, feedback_rate_limits, guest_device_sessions, media_asset_records, media_derivatives, media_replacements, media_translations, media_uploads, menu_categories, menu_category_revisions, menu_category_translations, menu_item_revisions, menu_items, menu_translations, notification_attempts, notification_outbox, notification_provider_events, order_change_history, order_item_events, order_item_fulfillment, order_item_fulfillment_events, order_items, orders, page_publications, pages, payment_evidence_legal_holds, placements, preparation_item_availability, preparation_station_controls, privacy_data_inventory, privacy_legal_holds, privacy_requests, privacy_retention_exceptions, privacy_token_revocations, privacy_tombstones, private_event_preorders, private_events, redemptions, reservation_allocations, reservation_blackouts, reservation_events, reservation_idempotency, reservation_rate_limits, reservation_requests, reservation_service_windows, reservation_table_allocations, retention_policies, rms_notification_attempts, rms_notification_outbox, role_permissions, service_day_attributions, service_day_paper_recovery_intents, service_day_reconciliations, service_day_recoveries, service_day_refund_attributions, service_days, service_request_events, service_requests, sessions, settings_revisions, table_allocations, table_compatibility, users, vouchers, zones.

The existing environment has two D1 databases and six R2 buckets. The staging Preview binds nonna-db-staging and the existing nonna-media-staging, nonna-private-staging and nonna-backup-staging buckets. No Worker, D1 database or R2 bucket was duplicated.

No migration was added by PR #40 or by the current focused test change. Staging is through migration 0061. Production databases and buckets were not modified.

## Configuration readiness

The Settings workspace exposes persisted status categories: governance; business identity; privacy lifecycle; brand/media/website; identity/security/access; employees/permissions; reservations/events; zones/tables/dining; QR/orders/service; preparation/delivery/cleaning; billing/settlement/evidence; dashboards/iPad CMS; marketing/BI; infrastructure/integrations; backup/continuity/handover.

Source-backed projections currently cover business profile, privacy inventory/retention records, published Thai CMS page, employee/capability records, reservation and event policies, active zones/tables, bilingual orderable menu plus QR, preparation stations and service policies, and payment policy. Statuses reflect persisted synthetic or owner-supplied state; no business facts are inferred.

Governance, identity/security, physical iPad acceptance, marketing data, provider integrations and provider-native backup remain missing or externally gated until evidence exists. Resend and LINE report not_integrated. Provider secrets are not ordinary CMS values and are not returned to clients.

## Verification

### Latest exact candidate checks

| Workflow | Run | SHA | Result |
| --- | ---: | --- | --- |
| NONNA engineering checks | 46778241920 | 5e26ae97105ab140336f2c40271e68c4a0f301fe | Passed required checks; one flaky retry |
| Frozen specification v0.1.0 | 46778241833 | 5e26ae97105ab140336f2c40271e68c4a0f301fe | Passed |
| NONNA staging Preview | 46779508896 | 34152edb95838988a45d77daac8d5d8f9160ee48 | Passed provenance/deploy/smoke; no migration pending |

The remote engineering run passed npm audit, specification/manifest checks, lint, TypeScript, 135 unit tests, production build, 75 Playwright cases, synthetic recovery and the required quality aggregator. E2E included Chromium, Firefox and WebKit coverage. One test was marked flaky after a first-attempt timeout and then passed on retry; do not describe the E2E run as retry-free. No coverage percentage was produced.

Earlier local focused PR #40 checks passed typecheck, targeted ESLint, diff check and the settings-readiness Chromium test 1/1. This current task did not run a local full suite. The modified cleaning-carrier wait is pending exact remote verification.

Historical clean-checkout evidence remains 56 unit tests, 35 Playwright tests across three browsers, 23 migrations, four byte-identical R2 restores, lint, TypeScript and build. It was preserved without rerunning.

### CI performance

| Measure | Latest run 46778241920 |
| --- | ---: |
| Wall time | 393s (6m33s) |
| Estimated summed runner use | 12.87 minutes |
| npm ci | 6–9s per runner; cache hit in all four setup jobs |
| Playwright install | 13–76s per E2E runner |
| E2E core / privacy+settings / restaurant-day | 254s / 79s / 198s |
| Unit tests / production build | 6.89s Vitest duration / 2s build step |
| Synthetic recovery | 28.487s |
| Browser cache comparison | Not available |
| Actions quota accounting | Not available; no billing enabled |

Exact previous comparison: run 46737620458 took 971s wall time and about 26.18 runner-minutes. The latest run used 59.5% less wall time. The earlier approximate 30-minute duration was not independently measured. No cold/warm comparison is claimed.

### Security and limitations

npm audit reported zero vulnerabilities in the exact candidate run. No independent security assessment or application-side staging exposure was performed. The Preview intentionally serves only health; application routes return 404. Production authentication remains disabled pending privileged MFA, residual-risk acceptance and review. Local synthetic recovery does not establish provider backup encryption, retention, RPO or RTO. No real user, restaurant, payment, customer or production data was used.

## Infrastructure and owner gates

| Area | State |
| --- | --- |
| Worker | Existing Worker nonna and isolated health-only staging Preview reused |
| Preview URL | https://staging-nonna.admin-developer4562.workers.dev |
| Staging migrations | 61; PR #40 found none pending |
| D1/R2 inventory | Existing two D1 databases and six R2 buckets; staging uses its existing D1 and three existing R2 bindings |
| Resend / LINE | Accounts exist per owner direction; in-app provider integration is not enabled |
| Managed credential names | GH_TOKEN, CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID; values not reported |
| Network | Current managed task reports restricted/enforced; registry allowed 200, unlisted example.org denied 403 |
| Codex Cloud package/handoff | Existing reusable setup/start commands and WebKit workaround documented |
| Physical iPad | Not accepted |
| Owner publication and actual business settings | Not accepted/configured |
| Legal privacy policy | Owner/legal approval outstanding |
| Privileged MFA / independent security review | Outstanding |
| Provider-native backup/recovery | Not qualified |
| Production | Untouched; production deployment prohibited without explicit owner approval |

CLOUD-001 runtime acceptance is verified. The remaining owner/publisher gate is confirmation of private-sharing and the exact published setup/start editor values, which are not observable from the runtime.

## AI development toolkit

PR #17 integrated repository skills and reusable setup. The Ponytail skill is available in .agents/skills/ponytail and was used as the default coding approach. context-mode is pinned in the project setup; Serena is pinned through uv/Python with language-server setup. Project MCP declarations and owner-approved context-mode hooks are present.

In this task, the actual agent inventory exposed no native context-mode or Serena MCP tools. Repository fallback skills and bounded rg/shell queries were used. Installed packages or config declarations are not counted as available agent tools. Hook execution traces were unavailable, so lifecycle hook execution is not claimed. The current report did not rerun AI toolkit installation.

## Handover

Current canonical app SHA: 34152edb95838988a45d77daac8d5d8f9160ee48. Read docs/handover/CURRENT_CHECKPOINT.md, docs/implementation/tasks.json and docs/implementation/BLOCKERS.md before resuming.

Next task: verify the 15-second cleaning-carrier wait on an exact full candidate without a flaky retry, close RMSQA-001 only if its acceptance passes, then continue CFG-001/CFG-002 from the next spec-backed iPad CMS gap. Keep unknown values missing and external gates separate.
