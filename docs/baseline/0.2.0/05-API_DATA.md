# API, data model and state machines

Document version: 0.2.0<br>
Source: NONNA-SPEC-05 v0.2.0<br>
Status: immutable, publication-safe effective requirements

## API contract

Use the existing `/api/v1` prefix, structured error envelope, request correlation ID, locale validation and shared schemas. Return only after authoritative persistence. Enforce capability and object-level authorization on the server. Use `400` for malformed requests, `401` unauthenticated, `403` insufficient capability, `404` unavailable/private object, `409` stale or competing state, `422` validated business-rule rejection, `429` throttling and `503` unavailable provider/dependency.

Route groups are additive and include `/admin/employees`, `/admin/settings`, `/admin/zones`, `/admin/tables`, `/admin/stations`, `/staff/dining-sessions`, `/staff/tables`, `/public/tables`, `/public/dining`, `/public/orders`, `/staff/preparation`, `/staff/fulfillment`, `/staff/billing`, `/staff/payments`, `/staff/evidence`, `/staff/service-days` and bounded operational reports. Existing CMS, menu, reservation, marketing, analytics and privacy routes remain authoritative for their current domains.

## Data domains

Reuse existing users, sessions, role permissions, audit events, settings revisions, menu, media, reservations, privacy, analytics, campaigns, vouchers and feedback tables. Add only missing entities for employees and ID history, physical zones/tables/compatibility, service days, dining sessions/allocations, guest devices, orders/items/options, preparation and fulfillment events, service/cleaning requests, bills/lines/portions, payment records/allocations/evidence, tips/adjustments/refunds, and reconciliation provenance.

Every relation uses foreign keys and indexes appropriate to lookup and retention. Financial snapshots use integer satang and never trust client totals. Store only necessary customer information. Restrict private payment evidence and account records by role.

## Required state machines

- **Table:** available, reserved, occupied, paying, paid, vacant-needs-cleaning, cleaning, unavailable. Only completed cleaning returns it to available; payment alone does not.
- **Dining session:** requested/open/closed states must prevent orders outside a valid occupied session and retain historical table allocation.
- **Order item:** submitted, accepted, preparing, ready, delivered, rejected, cancelled or corrected under actor-specific rules. Preparation start blocks customer self-cancellation; manager approval is required for applicable corrections.
- **Bill/payment:** bill remains outstanding until verified allocations equal the amount due; uploaded evidence is pending review, not settlement.
- **Service day:** open, closing and closed. After midnight, transactions belong to the prior open service day until manager close, while actual timestamps remain unchanged.

Exact enumerations and transition maps belong in shared contracts and server domain functions. Illegal transitions return a conflict and create no partial side effects.

## Consistency rules

One active dining session has one shared bill. Combined tables share that session/bill. Moves preserve IDs and history. Split rounding must conserve satang. Payment allocations cannot exceed unpaid balances or be duplicated. Idempotent retries return the first persisted result. Audit records identify the actor and transition without copying personal data unnecessarily.
