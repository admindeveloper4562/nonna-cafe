# QA, release, recovery and iPad acceptance

Document version: 0.2.0<br>
Source: NONNA-SPEC-09 v0.2.0<br>
Status: immutable, publication-safe effective requirements

## Qualification states

Track implementation, local tests, hosted CI, protected staging, owner UAT and production authorization separately. Bind every release record, test receipt and artifact checksum to an exact source commit and version. An unavailable or canceled scanner is not a pass. Local browser viewport simulation is not physical iPad acceptance.

## RMS qualification coverage

| ID | Required verification area |
| --- | --- |
| QA-RMS-01 | Employee identity, numbering, role change, deactivation and session revocation. |
| QA-RMS-02 | PIN setup, authentication rate limits, session boundaries, MFA and explicit enrollment-risk gate. |
| QA-RMS-03 | Configuration validation, revision conflicts, role restrictions and readiness states. |
| QA-RMS-04 | Table state transitions, combinations, moves, waits and allocation races. |
| QA-RMS-05 | Current-session QR access, device limits and cross-session isolation. |
| QA-RMS-06 | Order pricing, options, idempotency, edits and kitchen-acceptance race. |
| QA-RMS-07 | Station routing, preparation, rejection, outage and sold-out restoration. |
| QA-RMS-08 | Beverage queue and receptionist-only beverage actions. |
| QA-RMS-09 | Partial fulfillment, issue reporting, arrival/departure and cleaning. |
| QA-RMS-10 | Shared bill, split conservation, tips, corrections and duplicate payment defense. |
| QA-RMS-11 | Restricted evidence upload, access denial and manual verification. |
| QA-RMS-12 | Reservations/events, arrival, allocation, deposits and bill linkage. |
| QA-RMS-13 | Bangkok service-day rollover and open/close reconciliation. |
| QA-RMS-14 | Paper recovery provenance and duplicate record/revenue prevention. |
| QA-RMS-15 | Privacy requests, retention gate, legal holds, tombstones and restored-backup reconciliation. |
| QA-RMS-16 | iPad CMS, accessibility, responsive routes and provider setup states. |
| QA-RMS-17 | Performance, bounded queries, public bundle isolation and observability. |
| QA-RMS-18 | Full synthetic restaurant-day rehearsal, backup restore and staged rollback. |

## Integrated rehearsal

Use synthetic users, fixtures, orders, bills, payment evidence and provider adapters. Verify persisted database state and the corresponding API response at each step. Include successful and adverse paths: stale revisions, duplicate requests, capacity conflicts, denied roles, failed notifications, rejected evidence, partial settlement, outage recovery, and retry safety.

## Browser and accessibility

Qualify critical public, admin, staff and guest flows in Chromium, Firefox and WebKit where supported. Inspect actual screenshots for every major surface at desktop, tablet landscape, tablet portrait and mobile. Use keyboard, screen-reader semantics, reduced motion, text zoom, contrast and accessible chart alternatives. Complete separate owner testing on an actual iPad.

## Recovery and release

Use isolated synthetic D1/R2 resources for restore tests. Record encryption, access, retention, restore version and migration compatibility requirements for provider operations; do not claim production RPO/RTO without provider evidence. Disable features safely and reconcile after outage. Production release requires all applicable independent security, MFA, owner configuration, privacy/legal, backup, staging and manual sponsor gates.
