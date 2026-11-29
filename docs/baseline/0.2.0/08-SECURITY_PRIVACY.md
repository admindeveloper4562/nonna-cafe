# Security and privacy

Document version: 0.2.0<br>
Source: NONNA-SPEC-08 v0.2.0 and effective configuration v0.2.0<br>
Status: immutable, publication-safe effective requirements

## Identity and authorization

Use individual identities, server-side role and object authorization, protected owner accounts, session expiration/revocation, CSRF, rate limits and audit records. Owner controls manager account lifecycle; managers cannot elevate themselves or modify owner-protected settings. Reception may perform seating and upload evidence; cooks prepare food; carriers deliver and clean; financial and customer details remain restricted. UI visibility never substitutes for server checks.

The selected staff setup uses employee ID and a one-time universal initial PIN. That design creates a known enrollment risk. Keep it in synthetic protected environments, record the risk and require independent review plus privileged MFA before production. Do not expose development credentials or production secrets in source or logs.

## Privacy engineering

Map each personal-data class to purpose, source, access, retention trigger, correction/deletion path and backup treatment. Collect no guest identity/contact for anonymous walk-in QR ordering. Reservation and employee data are role restricted. Audit events avoid retaining deleted personal data. Data access, correction, deletion/anonymization, verification, legal hold, retention exception and token revocation are audited and idempotent.

Retention periods are controlled configuration, not a legal conclusion. Production execution stays disabled until an authorized policy exists. A restore must reapply deletion and revocation tombstones so erased records or revoked tokens/accounts do not silently return. Legal review and controller approval remain separate from engineering evidence.

## Guest QR and abuse boundary

Permanent QR locators resolve only to the current valid occupied session. No previous party data is returned. Apply configured device limits and request throttling. The QR design does not prove physical proximity; a copied QR remains an explicit residual risk requiring protected staging and independent security review.

## Financial evidence

Transfer slips are private evidence, not proof of funds. Limit uploads to transfer slip images, not full statements or banking credentials. Restrict retrieval to authorized reception upload and manager/owner review. No private evidence is delivered through public R2 URLs. Retention is manual owner review with legal holds; automatic deletion remains disabled until an approved policy is activated.

## Operational security

Bound request bodies and queries, validate actual image bytes, parameterize SQL, encode untrusted output, guard redirects and state transitions, use no-store for private responses, sanitize logs, protect CSV exports and isolate staging. Never infer legal compliance from automated tests.
