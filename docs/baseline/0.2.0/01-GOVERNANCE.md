# Governance and configuration management

Document version: 0.2.0<br>
Source: NONNA-SPEC-01 v0.2.0, effective configuration v0.2.0<br>
Status: immutable, sanitized effective requirements

## Version and decision control

Specification v0.2.0 is independent of application release versions. Preserve v0.1.0 files and hashes. Never overwrite a published versioned document; issue a new semantic version for an approved change. Preserve historical questionnaire answers for traceability, but do not treat them as live configuration when superseded.

Every implementation task records requirement references, dependencies, acceptance criteria, affected modules, target milestone and evidence. Implementation, local verification, CI verification, staging qualification, owner acceptance and production qualification remain distinct statuses.

## Approval boundaries

The sponsor authorizes technical implementation, synthetic testing and reviewed integration to `develop`. Production promotion remains a separate manual approval for an exact candidate. Do not change DNS, expose private records, activate paid services, send real customer messages, process real transactions or deploy to production without the applicable authorization.

Protected staging must use isolated resources, synthetic records and explicit access control. `noindex` is not access control. Real bookings, discounts, notifications, external publishing and financial processing remain disabled in staging unless separately approved.

## Public repository hygiene

Public source may contain publication-safe requirements, synthetic examples and implementation evidence with sensitive values removed. Do not publish the private consolidated Q&A, customer or employee data, provider secrets, private image originals, operational credentials or unredacted financial configuration. Keep a provenance record of redaction categories without copying omitted values.

## Scope decisions

RMS-01–RMS-15 and QA-RMS-01–QA-RMS-18 govern the 1.0.0 RMS implementation. The approved occupied-only permanent QR flow and six-zero initial setup design must be implemented as specified, while their residual security risks remain visible release gates. Do not silently substitute a different customer journey. Independently qualified MFA and security review remain production requirements.

## Future scope

Deferred functions listed in the project charter are not inferred requirements. Any extension needs its own approval, traceability and versioned decision record.
