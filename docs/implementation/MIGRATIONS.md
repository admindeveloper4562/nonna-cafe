# D1 migration inventory

Document version: 0.1.2
Updated: 2026-11-30

The repository contains 35 additive SQL migrations numbered consecutively from 0001 through 0035. Migrations 0001–0023 are the existing public platform, marketing, reservation and privacy history. Migrations 0024–0035 are merged RMS additions in develop. The E2E harness applies the full ordered set to an isolated synthetic D1 database. PR #10 added no migration. Its post-merge staging run 46341851030 passed existing-binding validation, migration/deploy and the immutable Preview smoke. Production was untouched. Upgrade-from-0023 SQLite compatibility evidence is not D1-specific qualification.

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

## Fixture order

`npm run db:fixtures:local` applies synthetic fixtures 0001–0010 after migrations. The browser harness uses its own ignored `.local/e2e-state` directory and replays all fixtures for an isolated run. Employee and menu-routing fixtures are `0008-synthetic-employees.sql`, `0009-synthetic-menu-routing.sql` and `0010-synthetic-rms-operators.sql`. No fixture contains real employee or customer data.

## Safety

Never edit a migration already shared through develop; add a new numbered migration after reviewing the current maximum. The latest source migration is 0035_employee_pin_auth.sql. Migrations 0001–0035 are present in the repository and applied in staging; PR #10's integrated profile-readiness changes add none. Any upgrade verification must use an isolated synthetic database; no production migration has been applied.
