# Product requirements

Document version: 0.2.0<br>
Source: NONNA-SPEC-02 v0.2.0<br>
Status: immutable, publication-safe effective requirements

## Product contract

The existing Thai-first public site, CMS, menu, reservations, marketing and business intelligence platform continues as the customer acquisition and content surface. Application 1.0.0 adds a complete restaurant operating system with the following requirements.

| ID | Required capability |
| --- | --- |
| RMS-01 | Employee records, role-aware access and account lifecycle. |
| RMS-02 | Central iPad CMS for business, menu, seating, service, payment, privacy and integration configuration. |
| RMS-03 | Zone and table layout, compatible combinations, moves, waiting list and occupancy. |
| RMS-04 | Walk-in headcount plus existing reservation and private-event arrival workflows. |
| RMS-05 | Permanent table QR ordering for an occupied, current dining session, without customer registration or contact collection. |
| RMS-06 | Shared table orders, menu options, service requests, additional orders and bill requests. |
| RMS-07 | Distinct food preparation and receptionist-managed beverage queues. |
| RMS-08 | Food delivery, issue reporting, departure, cleaning and return-to-service workflow. |
| RMS-09 | One authoritative bill per dining session, splitting, partial settlement, discounts, refunds and tips. |
| RMS-10 | Manual payment evidence capture, manager verification and restricted notification integration. |
| RMS-11 | Reservation and event arrival, compatible seating, preorders and approved deposit policy support. |
| RMS-12 | Bangkok-time service-day opening, closing, reconciliation and paper-record recovery. |
| RMS-13 | Owner, manager, receptionist, cook, carrier and guest surfaces with scoped records and actions. |
| RMS-14 | Truthful public business content, approved menu and media, localization and measurable marketing. |
| RMS-15 | Privacy, secure access, resilience and exact-candidate qualification. |

## Walk-in journey

Reception selects one or more compatible available tables, records party size without requiring guest identity, and opens the dining session. Guests scan the permanent QR locator. The server resolves the current occupied session and permits orders only while its state allows ordering. Food and beverage requests reach separate role queues, delivery is acknowledged, and the guest may request additional service or a bill. Reception brings the physical bill; management verifies payment. After guests leave, cleaning is recorded before the tables become available again.

Reserved and event guests use the same service workflow after actual arrival. A reservation alone does not occupy a table. A move preserves the dining session, orders and bill. Active sessions cannot be combined or split.

## Customer ordering limits

Guests do not register or supply names, phone numbers or email to place a walk-in order. A configurable device limit applies per current session. Customers cannot see a previous party's bill or orders. Available, dirty, cleaning, unavailable and paid tables reject orders; a paying session stops ordering unless reception reopens it before settlement. The permanent QR can be copied; this documented limitation requires protected staging and independent review before production.

## Operational exclusions

No automatic payment processing, full POS replacement, payroll, attendance, shifts, ingredient inventory, customer accounts or automatic offline synchronization is included. During an outage, staff use paper orders and bills; an authorized manager later enters recovered records with original event time, recovery time and provenance.

## Information quality

Actual operating hours, menu, prices, capacity, payment details, tax setup, discounts, public identity, provider connections and customer claims are editable through authorized CMS workflows when supplied. Until then they remain unset or clearly synthetic. A click, QR visit, reservation request or arrival is not itself a verified sale.
