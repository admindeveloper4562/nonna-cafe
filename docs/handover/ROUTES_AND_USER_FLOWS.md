# Routes and user flows

Source snapshot: canonical develop `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf`, tree `ead84f433e08112ff9d00906dc8d40e1111a2fa0`. PR #56 exact head `0712cfdba3c8472e8be90a34b617dbca429e8db1` is integrated with the same tree; exact engineering 47015021157 and frozen-spec 47015021148 passed. Protected identity routes are integrated behind disabled gates; legacy business APIs remain development/synthetic guarded. The separate employee-roster source branch at `0fe4e94688054fb326bf58ee50a54f67c00451a2` is not yet part of develop or remotely qualified. The health-only staging Preview still returns 404 for application routes. This route inventory derives from apps/web/src/App.tsx, apps/admin/src/AdminApp.tsx, apps/staff/src/StaffApp.tsx and router mounts in src/worker.ts. API paths use module declarations as exact method/path authority; CMS sections are client-side state.

## Browser routes

| Actual path pattern | Purpose and users | Access, configuration and current state |
| --- | --- | --- |
| `/`, `/our-story`, `/menu`, `/experiences`, `/gallery`, `/reservations`, `/feedback`, `/promotions`, `/events`, `/journal`, `/visit`, `/contact`, `/policies/privacy`, `/policies/terms` | Public site; visitors and guests. Thai is the default locale. | CMS pages use published revisions; content is absent/unavailable when no public revision or required policy exists. Business settings and payment display use the public projection, which currently reports synthetic development settings. No actual restaurant facts are supplied by source defaults. |
| `/en/` and `/en` plus the English equivalents of the public paths above | English public content. | Locale prefixes are recognized by the client. English content is still subject to its published/reviewed state; Thai remains the source locale. |
| `/:slug` for a single lowercase alphanumeric/hyphen segment not already mapped | CMS-backed public page lookup; otherwise not-found. | `GET /api/v1/public/pages/:slug`; unpublished or unknown pages return the not-found/unavailable state, not a draft. The same rule applies to `/en/:slug`. |
| `/order/:locator` where `locator` is 48 lowercase hexadecimal characters | Permanent table QR ordering; a guest scans an occupied table's permanent code. | `POST /api/v1/public/tables/:locator/resolve` and guest-order endpoints enforce the active table/session contract. No rolling QR or extra join challenge. Detailed internal preparation tracking is not exposed. Actual QR print/scan acceptance remains external. |
| `/admin/` and `/admin/?section=privacy` or `?section=system-health` | Owner/manager/marketing administration plus capability-scoped admin views. Sections include Overview, Website, Pages, Digital Menu, Media Studio, Reservations, Employees, Zones and Tables, Marketing, Content Calendar, Content Studio, Analytics, Customer Feedback, Contact Inbox, Translations, Users and Permissions, Privacy & Data, Settings and System Health. | The shipped app currently uses development authentication and synthetic data; `/admin` is not qualified for remote actual operation. Handlers enforce role/capability checks; owner-only areas remain restricted. Staging stays health-only. |
| `/staff/` | Employee shift desk and capability-specific workspaces: reservations, table/service requests, billing, service days, tables/cleaning, vouchers, kitchen, beverages and fulfillment. | Current implementation exposes development sign-in only. Employee capabilities gate workspaces and API handlers; production PIN/identity activation remains externally gated. |
| `/healthz`, `/api/health` | Runtime health contracts. | `/healthz` returns the structured health response when the Worker is deployed. The staging boundary allows health only; application routes are expected to return 404. |
| `/media/assets/:id`, `/media/*` | Published/approved public media routes. | Require media publishing enabled, configured bindings, approved asset rights/publication and a selected derivative. Missing or unapproved media returns 404. Private employee photos and payment evidence do not use public routes. |
| `/r/:code` | Campaign link redirect and attribution. | Redirect handler validates the stored campaign link; analytics are event counts, not proof of a person or visit. |

## API mount inventory

All exact route suffixes are defined by the module named below and mounted in `src/worker.ts`. Public content and anonymous guest paths use explicit public handlers; staff/admin handlers require a valid session plus their capability checks. The current remote staging Preview does not mount this complete application surface.

| Mounted path | Module(s) and purpose | Access boundary |
| --- | --- | --- |
| `/api/v1/public/*` | `public-api.ts`: published pages, experiences, menu, public settings and table-locator resolution | Public projections only; unpublished/private data is filtered in server queries. |
| `/api/v1/auth/*` | `auth.ts`, `employee-auth.ts`, `credential-auth.ts`: development session, employee PIN, protected identity bootstrap/session and credential/email verification | PR #56 integrated protected auth endpoints behind `PROTECTED_AUTH_ENABLED=false` defaults; explicit same-origin checks and protected actor resolution apply. Exact PR #56 engineering/frozen-spec runs `47015021157`/`47015021148` passed. Staging does not expose them: `/api/v1/auth` remains 404. Live email and protected identity activation are not enabled. Email is not MFA. |
| `/api/v1/admin/*` | `admin-api.ts`, `business-settings.ts`, `marketing-campaigns.ts`, `marketing-calendar.ts`, `campaign-links.ts` | Admin session plus handler capability/role; development/synthetic guards apply to these settings workflows. Secrets are never returned from readiness APIs. |
| `/api/v1/*` reservations and contact | `reservations.ts`, `contact.ts`, `feedback-notifications.ts`, `system-notifications.ts` | Anonymous read/submission only where explicitly defined and policy/consent gates are met; operational changes require staff capabilities. |
| `/api/v1/*` employees, zones and privacy | `users-admin.ts`, `employees-admin.ts`, `zone-layout.ts`, `privacy.ts` | Current develop employee/zone/privacy APIs retain local/synthetic guards; private photo/evidence records are no-store and are not public media. A separately gated, provenance-filtered employee roster path is on the unqualified `feature/v022-protected-employee-roster` branch only; migration 0082 and its flag have not been integrated or staged. |
| `/api/v1/*` restaurant operations | `orders.ts`, `kitchen-api.ts`, `fulfillment-api.ts`, `service-requests.ts`, `private-events.ts` | Guest order actions are bound to valid table/dining-session state; staff mutations are role/capability checked. |
| `/api/v1/*` finance | `billing.ts`, `payment-evidence.ts`, `service-days.ts`, `admin-reports.ts`, `analytics-reports.ts`, `daily-metrics.ts` | Manager/owner or specific billing/service-day capability. Transfer verification is manual; private evidence is purpose-scoped. Financial changes are audited and use integer satang. |
| `/api/v1/*` marketing and monitoring | `marketing-vouchers.ts`, `analytics.ts`, `system-health.ts`, `rms-notifications.ts` | Capability-gated admin/staff operations; public analytics inputs are minimized and not treated as identity proof. |
| `/r/*` | `campaign-links.ts`: redirect lookup | Public redirect only; only the stored link's approved target is used. |

## Error and unavailable states

- Unknown browser paths and missing CMS publications resolve to a localized 404/unavailable page; draft content is not exposed.
- Public reservation/contact submission fails closed when the required published privacy notice or operating policy is absent.
- `/admin/` and `/staff/` show sign-in or unavailable states when the synthetic development session cannot be obtained; this does not establish protected remote access.
- Private or unapproved media/evidence returns not-found rather than exposing object existence or storage keys.
- The staging Preview permits `/healthz` and rejects application routes; do not infer full application readiness from its health response.

## User journeys

1. **Website visitor:** opens Thai root or an English-prefixed route; reads only published CMS/menu projections; uses configured contact or directions only when present. Unknown settings remain in a pending state.
2. **Reservation guest:** opens `/reservations`, reviews the published privacy notice and booking policy, submits only when enabled; receives a minimal status reference/token; checks or cancels within the server-enforced deadline. No phone is required for walk-in seating.
3. **Private-event guest:** reads published event information on `/events` and may use the public contact path when its privacy notice and consent gates are enabled. Source inspection found no anonymous private-event request API; private-event records, preorders and deposits are currently owner/manager operational workflows. Do not imply that a guest can submit an event booking through a dedicated form.
4. **Walk-in/receptionist:** employee opens `/staff/`, uses the authorized identity, assigns a table or compatible group, and records guest service actions. A walk-in does not need to provide a phone number.
5. **QR-ordering guest:** scans a permanent table QR, resolves it to an active occupied dining session, reviews server-priced menu/options and submits shared orders. The server enforces session and edit eligibility; no customer preparation tracker is provided.
6. **Receptionist:** reservation queue and dining/table workspace are capability-gated; seating, table state, service requests and permitted manual orders are persisted and audited.
7. **Cook:** kitchen workspace exposes food preparation queue and kitchen issue/delay operations when the assigned capabilities allow them.
8. **Beverage preparation:** beverage workspace filters the beverage station and its applicable workflow; kitchen role separation is retained.
9. **Food carrier:** fulfillment queue supports pickup/delivery state changes without granting unrelated billing or kitchen controls.
10. **Manager:** manages reservations/events, verifies payments, handles approved billing corrections, reviews private evidence and closes service days subject to reconciliation blockers.
11. **Owner:** manages revisioned business/menu/media/settings, users and permissions, privacy policy workflows and owner approvals. Actual facts must be entered later through the CMS; remote owner access is not yet qualified.
12. **Marketing:** accesses campaign/content tools only through its limited capabilities and does not inherit owner or finance powers.
13. **Finance/reporting:** owner/manager reviews reports derived from verified settlement records, separating cash, transfers, deposits, refunds, discounts, tips and recovered references.
14. **Privacy administration:** authorized owner/manager accesses purpose-scoped request, hold, retention and restore evidence; deletion remains manual/owner-controlled where required. Legal activation and production disposition remain external gates.

## Acceptance evidence and limitations

PR #45's exact engineering run `46889635359` passed its browser groups and unit suite; staging run `46914403652` passed the guarded health-only smoke. PR #49 consolidated the false-verification correction, zone/QR safeguards and gap crosswalk originally developed through PRs #46–#48. PR #53's application source passed exact engineering/frozen-spec checks and the guarded staging smoke; PR #54 added a health-only boundary regression with passing exact checks. No entry here claims physical iPad, real provider, independent security/legal, production backup/recovery or production release acceptance.
