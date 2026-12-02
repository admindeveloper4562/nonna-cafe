# Routes and user flows

**Inspected source:** PR #45 candidate `c7f7d73fcdd9efc8c67e88eec714ca3b85add840`. These are source routes; the current staging Preview remains health-only and is not an application-access link.

## Browser routes

The browser dispatcher is [App.tsx](../../apps/web/src/App.tsx). English public pages use the `/en` prefix. The CMS-backed pages require a published page revision for the requested slug.

| Route | Page/flow |
| --- | --- |
| `/`, `/en/` | Home |
| `/our-story`, `/en/our-story` | Story |
| `/menu`, `/en/menu` | Published menu |
| `/experiences`, `/en/experiences` | Experiences |
| `/gallery`, `/en/gallery` | Gallery |
| `/reservations`, `/en/reservations` | Reservation request |
| `/feedback`, `/en/feedback` | Feedback |
| `/promotions`, `/en/promotions` | Promotions |
| `/events`, `/en/events` | Published events page |
| `/journal`, `/en/journal` | Published journal page |
| `/visit`, `/en/visit` | Visit information |
| `/contact`, `/en/contact` | Contact form; gated on the published privacy notice and its revision |
| `/policies/privacy`, `/en/policies/privacy` | Published privacy notice |
| `/policies/terms`, `/en/policies/terms` | Published terms |
| `/order/<48-hex-locator>` | Occupied-session table ordering; no rolling locator or join challenge |
| `/admin`, `/admin/*` | Admin application; sections are in-app state, with query shortcuts for privacy/system health |
| `/staff`, `/staff/*` | Staff operations application |
| `/<slug>` and `/en/<slug>` | Published CMS-page fallback for a single lowercase slug; unpublished/unknown pages do not gain content |

## Admin and staff surfaces

Admin navigation in [AdminApp.tsx](../../apps/admin/src/AdminApp.tsx): Overview, Website, Pages, Digital Menu, Media Studio, Reservations, Employees, Zones and Tables, Marketing, Content Calendar, Content Studio, Analytics, Customer Feedback, Translations, Contact Inbox, Users and Permissions, Privacy & Data, Settings, System Health. Role/capability checks are applied in the UI and server APIs. Admin sign-in currently exposes development synthetic accounts only where development authentication is enabled; this is not production identity acceptance.

Staff navigation in [StaffApp.tsx](../../apps/staff/src/StaffApp.tsx) switches among reservations, vouchers, service requests, billing, service-day desk, table/cleaning, kitchen, beverage and fulfillment workspaces when the session has the matching capability. Staff identities use employee authentication; development login remains synthetic.

## API route mounts

[worker.ts](../../src/worker.ts) is the mount inventory. Handler suffixes and methods live in each linked module; all application API routes are under `/api/v1` except health, campaign redirects and media.

| Mount | Modules |
| --- | --- |
| `/healthz`, `/api/health` | Health response. |
| `/media/assets/:id`, `/media/*` | Approved public media only; gated by media publishing configuration and asset rights/publication state. |
| `/r/*` | Campaign-link redirect. |
| `/api/v1/public/*` | [public-api.ts](../../src/modules/public-api.ts): public pages, menu/experience and table-locator resolution. |
| `/api/v1/auth/*` | [auth.ts](../../src/modules/auth.ts), [employee-auth.ts](../../src/modules/employee-auth.ts), [credential-auth.ts](../../src/modules/credential-auth.ts): session and identity flows. |
| `/api/v1/admin/*` | [admin-api.ts](../../src/modules/admin-api.ts), marketing campaign/calendar/link modules, and admin handlers from settings, employees, users, reservations, layout, privacy, reports, system health, events, contacts and notifications. |
| `/api/v1/*` — reports and analytics | Analytics events, daily metrics and admin/analytics reports. Weekly settlement snapshots are triggered by the Worker scheduled handler, not an HTTP route. |
| `/api/v1/*` — customer and reservations | Reservations/public reservation configuration, feedback, contact, guest orders, payment-evidence intake. |
| `/api/v1/*` — restaurant operations | Employees, zones/tables/dining/waitlist, kitchen/beverages, fulfillment, service requests, service days and private events. |
| `/api/v1/*` — finance, privacy and notifications | Settings, billing/receipts/payments, privacy workflows, RMS/system notifications. |

Contact APIs are mounted at `/api/v1/contact` and `/api/v1/admin/contacts`; public submission checks consent against the published privacy revision, while owner/manager inbox actions follow the candidate's status, hold and synthetic disposition rules in [contact.ts](../../src/modules/contact.ts). Do not infer that synthetic records or retention disposition authorize real-data deletion.

## Main flows and environment boundary

- **Public content:** route resolves the matching published CMS revision and approved media. A missing/unpublished page remains unavailable.
- **Reservations:** guest reads public reservation configuration and submits a request; staff review status, assign compatible tables and record arrival/cancellation/no-show. See [reservations.ts](../../src/modules/reservations.ts).
- **Contact:** user reviews the published privacy notice, submits consent with its revision, then an owner/manager reviews the in-app inbox. No contact message body is sent in notification email.
- **Restaurant day:** staff seat a party or use the occupied table QR, take/correct orders, route to preparation, fulfill/service, settle an authoritative bill, close the session and clean the table. Staff views are capability-gated and synthetic acceptance does not establish live service readiness.
- **Owner configuration:** edit existing domain surfaces, save a revision/draft, verify/approve/publish where that domain requires it, and use readiness to identify missing input. Publication of real business facts remains owner-controlled.
- **Deployment:** staging run 46860414706 succeeded on `develop` SHA `c4d3ecf350363214a1ebb67db9182458ce37dd6c`; the app must remain health-only until application-side staging protection is qualified. No production route is authorized.
