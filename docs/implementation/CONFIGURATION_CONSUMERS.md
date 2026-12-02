# Configuration consumers

**Source snapshot:** PR #45 candidate `c7f7d73fcdd9efc8c67e88eec714ca3b85add840` (2 December 2026). This is a source map, not an owner-acceptance or release claim.

NONNA uses revisioned settings for settings that need draft/verify/approve/publish history, alongside domain-owned records for CMS pages, menus, tables, employees, campaigns and privacy. The readiness API returns schema `0.2.0`, environment `synthetic`, and masked provider states. A `configured` card means its source predicate is present; it does not prove real restaurant data, external delivery, legal acceptance or production readiness.

## Revisioned settings and consumers

| Persisted source | CMS/API writer | Runtime consumers and evidence |
| --- | --- | --- |
| `restaurant_profile` | [business-settings.ts](../../src/modules/business-settings.ts): revisioned draft, owner verification, approval and publication; UI [RestaurantSettingsManagement.tsx](../../apps/admin/src/RestaurantSettingsManagement.tsx) | Public projection at `/api/v1/public/restaurant-settings`; guest ordering reads published service/payment policy; service requests and RMS notifications read the published profile. The public projection filters payment destinations to enabled, verified methods. |
| `preparation_stations` | Same module; station drafts, verification and publish; [ConfigurationManagement.tsx](../../apps/admin/src/ConfigurationManagement.tsx) | [kitchen-api.ts](../../src/modules/kitchen-api.ts) uses published stations for staff queues and operations. |
| `reservation_policy` | [reservations.ts](../../src/modules/reservations.ts) revisioned policy endpoints; [ReservationManagement.tsx](../../apps/admin/src/ReservationManagement.tsx) | Public reservation-configuration projection and reservation validation use the published policy. |
| `private_event_policy` | [private-events.ts](../../src/modules/private-events.ts) draft/verify/publish endpoints; [PrivateEventManagement.tsx](../../apps/admin/src/PrivateEventManagement.tsx) | Event creation, preorder and deposit rules retain the policy revision used. |
| `qr_ordering_emergency` | [business-settings.ts](../../src/modules/business-settings.ts) owner-controlled revisioned suspension | [guest-ordering.ts](../../src/modules/guest-ordering.ts) fails closed while published suspension is active. |

Other CMS domains use their existing records and revision tables rather than being duplicated into those settings keys:

| Domain source | Editing surface | Consumer |
| --- | --- | --- |
| Page revisions/publications | Admin Website and Pages; [admin-api.ts](../../src/modules/admin-api.ts) | [public-api.ts](../../src/modules/public-api.ts) and the published-page route in [App.tsx](../../apps/web/src/App.tsx). |
| Menu categories/items and localized revisions | Admin Digital Menu; menu endpoints in [admin-api.ts](../../src/modules/admin-api.ts) | Public menu, ordering/pricing and kitchen routing; [orders.ts](../../src/modules/orders.ts), [public-api.ts](../../src/modules/public-api.ts). |
| Zones, tables and compatibility | Admin Zones and Tables; [zone-layout.ts](../../src/modules/zone-layout.ts) | Reservation assignment, dining sessions, waitlist, QR locators and table operations. |
| Employee records, classifications and role capabilities | Admin Employees and Users; [employees-admin.ts](../../src/modules/employees-admin.ts), [users-admin.ts](../../src/modules/users-admin.ts) | Employee authentication and server-side capability checks. |
| Campaigns, calendar, vouchers and attribution | Admin Marketing, Content Calendar, Content Studio and Analytics | Public promotions, voucher flows and analytics/reporting modules mounted in [worker.ts](../../src/worker.ts). |
| Privacy inventory, requests, holds and retention policies | Owner Privacy & Data; [privacy.ts](../../src/modules/privacy.ts) | Access checks, lifecycle eligibility, audited disposition and restore reconciliation. |

## Fifteen readiness categories

The category labels and draft setup navigation are in [ConfigurationManagement.tsx](../../apps/admin/src/ConfigurationManagement.tsx); status derivation is in `GET /api/v1/admin/configuration/readiness` in [business-settings.ts](../../src/modules/business-settings.ts).

| Category | Source-backed readiness predicate |
| --- | --- |
| Governance | Published restaurant-profile revision with owner audit evidence. |
| Business identity | Latest profile parses and required restaurant identity/opening fields are configured. |
| Privacy lifecycle | Personal-data inventory has an active synthetic retention policy for each included record type; not legal approval. |
| Brand, media and website | At least one Thai page publication exists; this does not establish approved final artwork or venue accuracy. |
| Identity, security and access | Explicitly `externally_blocked` in the current projection. |
| Employees and permissions | Active synthetic employee record and the expected role-permission definitions exist. |
| Reservations and events | Reservation and private-event policy revisions parse and have applicable configured states. |
| Zones, tables and dining | At least one active synthetic zone/table is present. |
| QR, orders and service | Published Thai/English menu routing covers food and beverage plus a table locator. |
| Preparation, delivery and cleaning | Preparation-station readiness combined with configured ice and packaging policy. |
| Billing, settlement and evidence | Derived from the restaurant payment policy and audit evidence for required verification. |
| Dashboards and iPad CMS | Latest restaurant-profile and preparation-station revisions combined; not a physical-device test. |
| Marketing and BI | Active synthetic campaign, synthetic analytics event and owner-approved synthetic daily metric exist. |
| Infrastructure and integrations | Marked configured when DB, public media and private-media bindings exist; this is not provider acceptance. |
| Backup, continuity and handover | Explicitly `externally_blocked` pending external recovery/handover evidence. |

Resend and LINE readiness is a masked view of runtime flags/binding presence. The adapter being reported as installed does not mean live delivery is enabled, messages were sent, or delivery was verified. Secrets are not configuration fields and readiness does not return them.

The existing guided setup maps these 15 categories to existing admin sections and can show incomplete readiness. It does not make all domains one settings document: edit each domain in its listed CMS surface. Actual owner-supplied business facts remain unset until supplied.
