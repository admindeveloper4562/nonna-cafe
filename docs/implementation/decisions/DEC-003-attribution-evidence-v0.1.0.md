# Campaign attribution evidence rules

Decision version: 0.1.0  
Recorded: 2026-11-28  
Authority: NONNA-SPEC-05 §05.19, NONNA-SPEC-10 §§10.22–10.25, Phase 5 implementation directive

The frozen baseline remains unchanged. This decision makes attribution windows and evidence precedence explicit for local implementation.

## Eligible evidence

- A server redirect event is a link or QR **open**. The unique event key deduplicates ingestion; the row does not identify a person, prove a visit, or establish campaign reach.
- A reservation receives a campaign association only when its submission carries exactly one syntactically valid content ID that resolves to an active campaign link, an active campaign within its dates, and the same locale-specific reservation destination. The association is captured on that request only; there is no cookie, cross-page identity, session stitching, or lookback window. The URL parameter is user-controlled, so the match is not proof of a click or visit.
- An optional self-reported source is stored as a fixed enum. It is never mapped to a campaign by itself. If it differs from the matching link source, retain both and count a conflict; the campaign association follows the matching link parameter.
- A staff-recorded voucher redemption is associated through the voucher's campaign foreign key and idempotency key. It is a redemption count, not a transaction amount or revenue.

## Windows and conflicts

- Reports use the requested Asia/Bangkok business-date range, bounded to 93 dates. Redirects and redemptions are counted by their server timestamps in that range.
- Reservation requests are grouped by creation time. Confirmation and arrival milestones are counted only for that same request and only when their recorded transition occurred before the report's exclusive end instant. They are separate stages, not visitor cohorts.
- Invalid, duplicate, paused, expired, wrong-locale, wrong-destination, or otherwise unmatched content IDs receive no campaign association. The reservation remains processable and any fixed-choice source answer remains separately reportable.
- A reservation can hold at most one campaign-link foreign key; event keys and voucher redemption idempotency keys prevent repeated evidence rows. Different evidence types remain separate in reporting and are never summed into a unique-customer count.

## Financial interpretation

Daily financial records are date-level aggregates and cannot be joined to an individual campaign, reservation, or voucher. Therefore campaign-attributed revenue remains null, even when total daily revenue exists. Voucher redemption and reservation attendance are not sales. Estimated incrementality is not measured, causal contribution is not established, and neither is calculated from attributed revenue. Total restaurant revenue remains in the separate approved daily-metrics report.

Reservation source choices are optional and summarized for aggregate reporting. Reports do not return guest names, contact details, or reservation identifiers. No tracking parameter persists beyond the URL and the single reservation request.
