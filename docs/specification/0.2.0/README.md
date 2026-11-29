# NONNA v0.2.0 engineering summary

The approved RMS scope extends the frozen v0.1.0 public site, reservations, CMS, marketing and BI. The versioned Notion specification governs implementation details. Business settings remain in the private configuration register until entered and approved through the iPad CMS.

| Order | Requirements | Implementation and qualification |
| --- | --- | --- |
| 0.9.0 | Existing platform and RMS-15 prerequisites | Qualify privacy, portability, staging, security and restore against the exact candidate. |
| 0.10.0 | RMS-01/02/13 | Stable employee identities, independent role-prefix allocation, retained activated IDs, permission checks, onboarding expiry, auditable role and leave changes, and typed owner-configurable CMS settings. |
| 0.11.0 | RMS-03/04 | Guard zone/table assignment, waitlist, occupancy, group moves, handoff and cleaning boundaries. Walk-in service must operate without contact details. |
| 0.12.0 | RMS-05/06 | Permanent table QR permits anonymous ordering only for an active occupied session. Apply server-side ordering state and device limits. Retain one bill, with edits gated by preparation status and pricing checked on the server. |
| 0.13.0–0.14.0 | RMS-07/08/13 | Role-scoped food and beverage queues, fulfillment, audible and visible operational events, service requests and clean-table confirmation. |
| 0.15.0 | RMS-09/10 | Integer satang, conserved splits and partial settlements, cash change, zero-allowed tip recording, restricted payment evidence, manager verification and audited corrections. |
| 0.16.0 | RMS-12/13 | Close the service day through manager reconciliation. Keep messaging delivery separate from financial state and preserve paper recovery provenance. |
| 0.17.0 | RMS-11/14 | Qualify integrated events and reservations, typed CMS and business facts, media rights and verified attribution. |
| 0.18.0–1.0.0 | RMS-15 | Independent security and restore qualification, privileged authenticator MFA, policy approval, physical iPad and owner acceptance, then exact-candidate production authorization. |

The approved occupied-only QR flow retains the copied-link risk. Enforce current-session scope without adding customer join steps or rotating table QR codes. Preserve the approved employee enrollment interaction and its expiry for synthetic qualification. Account-claim risk from a common initial setup code and predictable IDs remains a release gate. Privileged MFA and independent review are mandatory before production. Keep runtime setup values out of version control.

Trace every RMS requirement to its data model, API, role capabilities, UI and tests. Validate fresh installs and upgrades on the actual migration sequence. Use synthetic development and staging data.

Sources: [Product requirements](https://app.notion.com/p/4276d0ef3a028121adaff4939d9c89bc), [Architecture](https://app.notion.com/p/4276d0ef3a02815ea395d70b55730524), [Technical specification](https://app.notion.com/p/4276d0ef3a02815b8372d73917c4e19a), [Security and privacy](https://app.notion.com/p/4276d0ef3a028152aff9de7ec6a2c9e0), [Delivery plan](https://app.notion.com/p/4276d0ef3a0281a28c2ac6c849c8604d).
