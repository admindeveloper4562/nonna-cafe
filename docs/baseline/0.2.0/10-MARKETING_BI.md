# Marketing and business intelligence

Document version: 0.2.0<br>
Source: NONNA-SPEC-10 v0.2.0; preserved non-conflicting v0.1.0 marketing requirements<br>
Status: immutable, publication-safe effective requirements

## Marketing continuity

The existing campaign, calendar, content studio, promotion, voucher and tracking-link work remains part of the platform. Keep planning, approval, local publication, external publication and paid activation as separate states. External social publishing and advertising remain disabled until approved. Media rights and factual restaurant claims require the relevant review.

## First-party measurement

Collect only allowlisted, validated events needed for reporting. Deduplicate event identifiers, timestamp server-side, rate limit and configure retention. Reservation requests, actual arrivals, voucher redemptions and financial settlements come from authoritative server-side records; client clicks are not proof of a visit or sale. Avoid fingerprinting and unnecessary personal data.

## Funnel and attribution

Report website engagement, menu/experience engagement, reservation action/request/confirmation/arrival and verified settlement as distinct stages. A request is not a confirmed booking, arrival is not a transaction and QR scan is not a customer visit. Where records cannot be linked, report separate aggregates, not a falsely joined cohort. Distinguish associated revenue, estimated incrementality and causal contribution.

## Finance and reports

Keep actual, imported, estimated, projected and synthetic data separate. Use integer satang, validated source records, clear date windows, zero-denominator unavailable states and formula-safe exports. Revenue must derive from verified settlement exactly once. Missing data remains null/unavailable, not zero. Marketing roles receive only authorized aggregates, not reservation contacts or unrestricted financial detail.

## Owner decisions

Actual marketing expenditure, operating data, margin assumptions, campaign publication and reporting access remain configurable and approval controlled. Scenarios are projections, not actuals or promises. Reports state sources, definitions, period and known limitations.
