# Delivery plan and agent contract

Document version: 0.2.0<br>
Source: NONNA-SPEC-11 v0.2.0<br>
Status: immutable, publication-safe effective requirements

## Milestones

| Candidate | Intended scope |
| --- | --- |
| 0.9.0 | Existing platform qualification and cloud readiness. |
| 0.10.0 | Employee management and central configuration foundation. |
| 0.11.0 | Zones, tables and dining sessions. |
| 0.12.0 | Customer QR ordering and service requests. |
| 0.13.0 | Kitchen and beverage preparation. |
| 0.14.0 | Reception, fulfillment and cleaning. |
| 0.15.0 | Billing, settlement and payment evidence. |
| 0.16.0 | Approved LINE adapter and service-day reconciliation. |
| 0.17.0 | Integrated restaurant management. |
| 0.18.0 | Full qualification and handover. |
| 1.0.0 | Stable production release, only after all applicable acceptance and authorization gates. |

These are target milestones, not completed releases. Specification versioning is independent of application versioning; preserve current package version until release rules are met.

## Delivery control

Use WP-07–WP-16 and task IDs for employee, configuration, seating, dining, QR, ordering, preparation, fulfillment, finance, messaging, service-day and integrated qualification. Every task must identify RMS/QA requirement, dependency, acceptance, modules, target, evidence and status. Preserve completed Phase 1–7 evidence and only mark a new requirement complete when demonstrated.

Use the existing modular monolith and shared contracts. Inspect the exact migration head before allocating an additive migration. Tests use synthetic data and local D1/R2. Do not add external services or dependencies without a verified need.

## Owner onboarding

Ordinary business configuration will be provided later through the iPad CMS. The repository must therefore support unset values and actionable readiness states instead of seeking repeated answers. Provider setup may require guided external account configuration; show masked status and preserve credentials outside ordinary settings.

## Acceptance roles

Technical verification, owner UAT, privacy/legal review, provider qualification, physical iPad acceptance and production authorization are separate decisions. Candidate release manifests identify exact source, migrations, artifacts, flags, evidence and limitations. Keep historical source versions intact.
