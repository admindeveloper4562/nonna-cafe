# D1 migration inventory

Document version: 0.1.25 candidate
Updated: 2026-12-04 candidate

Canonical develop is `8650a01dff0a6cfeb314a6164893b1e9fad586ce` and contains migrations 0001–0090. Guarded staging run `47269758542` passed the health-only Preview on earlier integrated SHA `af56487c2bc21421921444321359d17497028e77`; it does not establish that current develop migrations were applied to staging. Production D1 is untouched and live provider delivery remains disabled. PR #77 proposes 0091; PR #82 proposes 0092 and depends on 0091.

| Number | File | Scope / checkpoint |
| ---: | --- | --- |
| 0001 | `0001_content_media.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0002 | `0002_persistent_platform.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0003 | `0003_media_catalog_metadata.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0004 | `0004_media_studio_workflow.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0005 | `0005_menu_categories.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0006 | `0006_media_browser_uploads.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0007 | `0007_media_replacements.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0008 | `0008_media_replacement_projection.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0009 | `0009_reservations.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0010 | `0010_feedback_notifications.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0011 | `0011_user_revisions.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0012 | `0012_reservation_schedule_revisions.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0013 | `0013_campaigns.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0014 | `0014_content_calendar.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0015 | `0015_content_studio_fields.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0016 | `0016_campaign_offers_vouchers.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0017 | `0017_campaign_tracking_links.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0018 | `0018_analytics_events.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0019 | `0019_daily_metrics.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0020 | `0020_daily_metric_bounds.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0021 | `0021_campaign_attribution.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0022 | `0022_reservation_source_notice.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0023 | `0023_privacy_controls.sql` | Existing pre-RMS schema; preserved from prior checkpoint; Existing migration; preserved unchanged |
| 0024 | `0024_employee_roster.sql` | Employee ID sequences, roster and display-ID history; RMS extension; merged in develop, isolated local qualification only |
| 0025 | `0025_settings_capability.sql` | Settings capabilities; RMS extension; merged in develop, isolated local qualification only |
| 0026 | `0026_dining_tables.sql` | Dining tables and compatibility; RMS extension; merged in develop, isolated local qualification only |
| 0027 | `0027_table_operations.sql` | Guarded table operations; RMS extension; merged in develop, isolated local qualification only |
| 0028 | `0028_dining_sessions.sql` | Dining sessions and table allocations; RMS extension; merged in develop, isolated local qualification only |
| 0029 | `0029_dining_session_moves.sql` | Compare-and-swap session moves; RMS extension; merged in develop, isolated local qualification only |
| 0030 | `0030_guest_device_sessions.sql` | Guest device sessions; RMS extension; merged in develop, isolated local qualification only |
| 0031 | `0031_dining_session_close.sql` | Dining-session close and cleaning transitions; RMS extension; merged in develop, isolated local qualification only |
| 0032 | `0032_shared_orders.sql` | Shared orders and item snapshots; RMS extension; merged in develop, isolated local qualification only |
| 0033 | `0033_order_preparation_events.sql` | Audited order-preparation events; RMS extension; merged in develop, isolated local qualification only |
| 0034 | `0034_food_fulfillment.sql` | Food fulfillment and fulfillment events; RMS extension; merged in develop, isolated local qualification only |
| 0035 | `0035_employee_pin_auth.sql` | Protected employee PIN credentials, session method/cap and safe reuse of expired never-activated IDs; merged and staging-applied through PR #6 |
| 0036 | `0036_shared_billing.sql` | Shared session bills, immutable lines, portions, payment records and settlement guards |
| 0037 | `0037_preparation_station_controls.sql` | Preparation-station controls and configuration |
| 0038 | `0038_paid_table_departure.sql` | Paid table departure and cleaning state transitions |
| 0039 | `0039_billing_snapshot_guards.sql` | Bill snapshot identity and revision guards |
| 0040 | `0040_payment_evidence.sql` | Private payment-evidence metadata and review state |
| 0041 | `0041_service_days.sql` | Asia/Bangkok service-day records and transaction attribution |
| 0042 | `0042_audited_bill_discounts.sql` | Audited bill discounts |
| 0043 | `0043_service_day_reconciliation.sql` | Service-day cash and transfer reconciliation records |
| 0044 | `0044_audited_bill_refunds.sql` | Audited bill refunds |
| 0045 | `0045_service_requests.sql` | Customer service requests and staff transitions |
| 0046 | `0046_service_day_refund_reconciliation.sql` | Refund reconciliation state and service-day reporting |
| 0047 | `0047_guarded_order_changes.sql` | Guarded order amendments and cancellation transitions |
| 0048 | `0048_rms_line_outbox.sql` | Disabled-by-default durable LINE notification outbox |
| 0049 | `0049_single_payment_allocation.sql` | One bill allocation per payment, preventing cross-portion reuse |
| 0050 | `0050_pre_settlement_bill_reopen.sql` | Guarded synthetic pre-settlement reopen, bill amendment and reclose |
| 0051 | `0051_included_service_request_policies.sql` | Included-service request policies |
| 0052 | `0052_reservation_dining_sessions.sql` | Reservation-to-dining-session handoff |
| 0053 | `0053_payment_evidence_legal_holds.sql` | Legal holds for private payment evidence |
| 0054 | `0054_service_day_recovery_provenance.sql` | Service-day recovery provenance |
| 0055 | `0055_private_events_and_preorders.sql` | Private event and preorder records; in develop |
| 0056 | `0056_paper_bill_recovery.sql` | Synthetic paper-bill recovery; integrated in PR #18 and applied to staging |
| 0057 | `0057_private_event_deposit_policy.sql` | Private event deposit-policy revisions; integrated in PR #18 and applied to staging |
| 0058 | `0058_employee_profile_photos.sql` | Private employee-photo metadata, scope and history; integrated in PR #18 and applied to staging |
| 0059 | `0059_privacy_rms_inventory.sql` | Access and retention classes for employee and private payment-evidence inventory; integrated by PR #23 and applied to staging in run `46705917870`; production untouched |
| 0060 | `0060_menu_item_options.sql` | Published menu choice definitions and immutable order-item choice snapshots; merged through PR #25 and applied to staging in guarded run `46713388879`; production untouched |
| 0061 | `0061_reservation_table_assignments.sql` | Audited reservation table assignment, reassignment, release and arrival allocation guards; merged and applied to staging through PR #37 run `46768850265`; production untouched |
| 0062 | `0062_billing_receipt_snapshots.sql` | Immutable payment receipt snapshots and Bangkok-dated references; integrated through PR #44, staging-applied by guarded run `46808703232` |
| 0063 | `0063_receipt_line_completeness.sql` | Reject bills above the supported snapshot line limit and prevent incomplete immutable receipt snapshots; integrated through PR #44, staging-applied by guarded run `46808703232` |
| 0064 | `0064_waitlist.sql` | Synthetic no-contact waitlist entries with revision and seated-session guards; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0065 | `0065_staff_manual_orders.sql` | Audited employee-entered orders with trusted origin provenance; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0066 | `0066_private_event_preorder_conversion.sql` | Synthetic manager conversion of an arrived event's approved preorder into a server-priced dining-session order; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0067 | `0067_auth_email_recovery.sql` | Development-only owner/marketing email verification and recovery plus manager verified-email PIN recovery; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0068 | `0068_weekly_settlement_report_snapshots.sql` | Idempotent synthetic weekly Bangkok-week settlement snapshots; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0069 | `0069_private_event_deposit_holds.sql` | Event-deposit holds and one-time allocation to the event portion of a shared bill; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0070 | `0070_employee_retention_dispositions.sql` | Synthetic-only two-phase employee-photo disposition and owner-controlled former-employee metadata minimization; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0071 | `0071_line_provider_acceptance.sql` | Distinct provider-accepted state and provider-attempt evidence while preserving the synthetic outbox; no live delivery enabled; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0072 | `0072_auth_email_provider_acceptance.sql` | Persist bounded per-token delivery attempt and provider-acceptance state for local synthetic auth; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0073 | `0073_reservation_email_provider_acceptance.sql` | Add bounded provider acceptance evidence for synthetic reservation confirmation/update email events; delivery remains disabled without its flag and managed Resend configuration; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0074 | `0074_privacy_payment_evidence_requests.sql` | Extend shared privacy requests for access-only synthetic payment-evidence requests; no financial/evidence deletion operation; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |

| 0075 | `0075_guest_reservation_cancellation.sql` | Guest self-cancellation, token revocation and outbox supersession; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0076 | `0076_system_notifications.sql` | Durable privacy and system notifications with bounded dispatch state; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0077 | `0077_contact_workflow.sql` | Consent-backed synthetic contact workflow with holds and disposition guards; integrated in develop; PR #45 guarded migration/deploy run `46914403652` passed; earlier guarded run `46973219445` reported none pending at that 0078 checkpoint; guarded run `47016365454` later applied 0079–0081 |
| 0078 | 0078_bill_payment_verification_reversals.sql | Append-only manager correction for false payment verification; integrated through PR #49; staging applied in guarded run 46957003852, with no migrations pending in 46973219445 |

## Fixture order

npm run db:fixtures:local applies synthetic fixtures 0001–0010 after migrations. The browser harness uses its ignored .local/e2e-state directory and replays its fixtures for an isolated run. Employee and menu-routing fixtures are 0008-synthetic-employees.sql, 0009-synthetic-menu-routing.sql and 0010-synthetic-rms-operators.sql. Browser-only 0011-synthetic-feedback-privacy.sql seeds synthetic notice revisions without publishing them by default; only the feedback/reservation tests that require a notice publish it explicitly. It is not a numbered D1 migration. No fixture contains real employee or customer data.

## Recent migration status

| Number | File | Scope / checkpoint |
| ---: | --- | --- |
| 0079 | `0079_protected_auth_identity_resolution.sql` | Integrated through PR #56 exact-qualified head `0712cfdba3c8472e8be90a34b617dbca429e8db1`; guarded staging run `47016365454` applied it. Synthetic identity provenance remains explicit and immutable. |
| 0080 | `0080_protected_auth_email_verification.sql` | Integrated through PR #56 and applied by guarded staging run `47016365454`; preserves provenance-matched verification state and synthetic isolation. |
| 0081 | `0081_protected_owner_bootstrap.sql` | Integrated through PR #56 and applied by guarded staging run `47016365454`; verified, single-use proof is required before protected password creation. Feature flags remain false and no owner identity was provisioned. |
| 0082 | `0082_employee_roster_provenance.sql` | Integrated in current develop; staging application on the current develop revision is not established by the earlier health-only workflow. |
| 0083 | `0083_manager_privacy_read_capability.sql` | Integrated in current develop; current staging application is unverified. |
| 0084 | `0084_protected_page_provenance.sql` | Integrated in current develop; current staging application is unverified. |
| 0085 | `0085_order_item_provenance_guard.sql` | Integrated in current develop; current staging application is unverified. |
| 0086 | `0086_protected_staff_orders.sql` | Integrated in current develop; current staging application is unverified. |
| 0087 | `0087_financial_scope_link_guards.sql` | Integrated in current develop; current staging application is unverified. |
| 0088 | `0088_protected_actual_service_days.sql` | Integrated in current develop; PR #80 adds reporting consumers. Current staging application is unverified. |
| 0089 | `0089_protected_actual_guest_orders.sql` | Integrated in current develop; current staging application is unverified. |
| 0090 | `0090_protected_employee_photo_dispositions.sql` | Integrated in current develop; current staging application is unverified. |
| 0091 | `0091_reservation_allocation_provenance.sql` | Candidate in PR #77 at `675075549dfa98345aeaf60b1bdf347257d7f025`; exact engineering/frozen-spec checks passed, current independent review pending. Not integrated or staged. |
| 0092 | `0092_private_event_coordinator.sql` | First proposed in draft PR #82 at `b0d61ab429a1354c89de85b89bfab4330d273f5c`, then incorporated after 0091 in the PR #83 candidate; synthetic coordinator assignment only. Not applied to staging or production. |
| 0093 | `0093_protected_employee_pin_setup.sql` | PR #83 candidate; hash-only one-use employee PIN setup code and revision binding. Not applied to staging or production. |
| 0094 | `0094_protected_manager_email_change.sql` | PR #83 candidate; actual manager email change requests, one-use verification binding, and database guards for atomic user/employee email updates. Not applied to staging or production. |
| 0095 | `0095_scope_manager_email_change_guards.sql` | PR #83 candidate; narrows the 0094 guards to linked, non-synthetic manager identities and permits email anonymization only through an approved, scoped offboarding tombstone. Not applied to staging or production. |

## Safety

Never edit a migration already shared through develop; add a new numbered migration after reviewing all active candidate branches. Migration 0050 was tested on fresh synthetic initialization and in a local SQLite simulation that applied 0001–0049, all ten fixtures, then 0050; this is not D1-specific upgrade qualification. It drops and recreates `bill_portion_insert_guard`, `bill_identity_guard`, `bill_revision_guard`, and `bill_payment_insert_guard`. Before any upgrade, verify the exact migration history and those trigger names, then check for duplicate payment allocations with `SELECT payment_id, COUNT(*) FROM bill_payment_allocations GROUP BY payment_id HAVING COUNT(*) > 1;`. If rows are returned, stop and investigate; never delete financial history to force migration success. Guarded staging run `47016365454` applied 0079–0081 at its then-current SHA; it does not prove current develop migrations were applied. Run `47269758542` is health-only, so the current staging migration checkpoint remains unknown. Apply candidates only through the existing guarded workflow after exact qualification. The Cron is configured only in the production environment file but has not been deployed or run; the staging Preview config has no Cron. Verify account-plan quota and no-additional-charge status before any production deployment. Production remains untouched.
