# Architecture and domain boundaries

Document version: 0.2.0<br>
Source: NONNA-SPEC-03 v0.2.0<br>
Status: immutable, publication-safe effective requirements

## Application shape

Continue as a modular monolith: React, TypeScript, Vite, Tailwind, shared Zod contracts, TanStack Query, Hono, Cloudflare Workers, D1 and R2. Keep domain logic separate from HTTP adapters, persistence and provider adapters. Use additive D1 migrations and the existing design system. Do not create microservices or an alternate source of truth without an approved architectural decision.

The public website, customer QR interface, owner/manager administration, reception, kitchen, beverage and fulfillment surfaces may be separately routed or bundled, but share validated contracts, localization and authorization. Operational libraries must remain out of the ordinary public entry bundle.

## Authoritative domains

- **Identity and employees:** immutable account IDs, employee records, role and employment history, sessions and audit records.
- **Configuration:** versioned settings and readiness state. Public projections expose only approved public fields; secrets use provider bindings, never ordinary CMS fields.
- **Floor operations:** zones, tables, compatibility, sessions, allocations, service day and waitlist.
- **Ordering:** guest device session, order, line-item price snapshot, options, preparation routing and state history.
- **Fulfillment:** preparation and delivery states, service requests and cleaning records.
- **Financial operations:** bill, line snapshots, portions, payments, allocations, tips, adjustments, refunds and evidence. One bill is authoritative per active dining session.
- **Notifications:** durable outbox independent from the committed business action.
- **Privacy and recovery:** retention configuration, access/correction/deletion requests, legal holds, tombstones and backup reconciliation markers.

## Core invariants

The server validates every transition and capability. Use guarded, revision-aware mutations for table allocation, table moves, guest ordering, order-versus-kitchen acceptance, duplicate redemptions, payment allocation and service-day close. A failed provider notification does not undo a committed business decision. A transfer slip is not proof of funds. A paid table stays paid until departure and cleaning states are explicitly completed.

Internal identifiers are immutable and are not authorization secrets. Display employee and bill references may change only under their explicit history rules. Preserve actual UTC timestamps and separately derive Asia/Bangkok service dates.

## Table and dining-session rules

Only compatible available tables can be combined. Every combined table maps to one active dining session and one bill. A move changes allocation but preserves the session, orders and financial history. Do not merge occupied sessions or split a live combined group.

## Failure handling

Persist state before returning success. Use idempotency keys where retries could duplicate orders, payments or recovery entries. Return explicit conflict responses for stale revisions or competing allocations. If a provider or database outcome is uncertain, reconcile authoritative records rather than retrying blindly.
