# DEC-002 — Public specification rendition

Decision version: 0.1.0<br>
Date: 2026-11-29<br>
Status: accepted for repository publication

## Decision

Use a curated, sanitized effective rendition of specification v0.2.0 in the public repository. Keep the original v0.1.0 baseline intact and keep the authoritative consolidated business configuration and full historical questionnaire register in protected storage.

The v0.2.0 repository snapshot preserves the effective technical and product requirements needed for public development, records source provenance and redaction categories, and provides a value-free configuration readiness schema plus synthetic example. It does not reproduce private contacts, employee/financial values, provider credentials, private media, or the 843-row questionnaire.

## Rationale

The repository is public. Publishing the full private configuration would expose business and operational details unrelated to public source-code review. A sanitized, checksummed snapshot gives contributors a stable implementation contract without moving the protected source of record.

## Verification limits

The connected Notion source pages were returned with connector verification state `unverified`. No truncation or unknown-block indicators were returned for the 12 specification pages. This decision does not assert that the connector independently certified completeness or that every protected configuration value has been reconciled. The manifest records source page IDs, retrieval date, omissions and this limitation.

## Consequences

- `docs/baseline/0.2.0/` is immutable once published and is verified separately from v0.1.0.
- Changes require a later semantic specification version.
- The full business configuration remains private; runtime ordinary settings must be supplied through the authorized iPad CMS.
- Owner/legal acceptance, implementation evidence, staging qualification and production release remain separate.
