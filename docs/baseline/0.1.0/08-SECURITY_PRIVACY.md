<b>Document ID:</b> NONNA-SPEC-08 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Threat model

Public spam, credential stuffing, session theft, CSRF, stored XSS through CMS, SQL injection, upload abuse, reservation race/duplication, unauthorised admin exports, accidental publication of private images, analytics manipulation, supply chain and secret leakage. External content including customer comments is untrusted data.

## Controls

Managed authentication or reviewed session implementation; MFA for privileged roles, individual accounts, least privilege and recovery process. Secure HttpOnly SameSite cookies, TLS, session rotation/revocation, rate limits, CSRF on cookie mutations, server-side resource authorization on each endpoint; validate request sizes and data types, parameterized SQL, contextual escaping, CSP, safe redirects, security headers, CORS allowlist. No hardcoded admin credentials. Turnstile or equivalent on abusive public endpoints with accessible fallback; verify server-side. Audit privileged actions and denied access without sensitive data.

## Role matrix

Owner: business settings, roles, exports, release approval. Manager: menu, reservations, operational metrics, content approvals as delegated. Marketing: draft pages/media/campaigns, aggregated analytics; no customer PII or user-role administration. Staff: assigned reservation/arrival/redemption workflow, minimum contact details. Public: published content, own opaque reservation status, limited forms. Enforce permissions server-side, not merely hidden UI.

## Media and integration

Validate MIME by content, size, dimensions, allowed formats; random object keys, signed short-lived constrained uploads; private media authorization, sanitise SVG or reject; no arbitrary URL-fetch SSRF, no public write bucket. Verify webhook signatures/replay windows; idempotency, bounded retries, redact secrets. Restrict OAuth scopes, store tokens server-side and revoke on offboarding. No automation bypassing social platform policies.

## Privacy and PDPA

Collect only needed reservation contact/party/time; explain purpose and retention, separate optional marketing consent, allow withdrawal and rights requests via owner-designated contact. No selling lists or unnecessary personal tracking; analytics minimization and consent where applicable; never log sensitive data. Define controller, processor, retention, deletion/legal hold and breach workflow with owner/legal review. Avoid personal data in fixtures and QA artifacts. Customer and staff photos require appropriate rights/consent. No claims of legal compliance certification without review.

## Release security gates

Dependency audit and review, secret scan, auth/RBAC/CSRF/XSS/injection tests, upload and idempotency tests, safe logging, owner recovery test, protected backups; critical or unresolved high-risk defects block. Security incident: disable affected feature, revoke compromised credentials via approved procedure, preserve logs, assess exposure, notify owner, follow legal obligations, issue versioned patch and verify.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded Security, privacy and abuse prevention dossier — baseline completion

<b>Version 0.1.0 — explicitly authorized completion before final freeze.</b> The original specification above is preserved. This is a defensive security specification for NONNA's own authorized development and staging environments. It defines threats, protections and acceptance evidence, not offensive testing of third-party services. Owner and qualified legal guidance must decide actual PDPA notice, controller/processor roles, retention, contact and incident duties. No claim of legal certification. Security blockers override schedule. Public content, internal drafts, restricted reservation contacts, secrets and backup data have separate trust boundaries. Use BK's security discipline, not its actual credentials or customer data.

<table-of-contents />

## Visual workflow

```mermaid
flowchart TD
    N0[Classify data and actor]
    N1[Authenticate and authorize]
    N2[Validate and limit]
    N3[Commit safe state]
    N4[Audit and monitor]
    N5[Contain and recover]
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N3 --> N4
    N4 --> N5
```

This is a conceptual workflow. Each subsequent contract provides concrete requirements, adverse cases, recovery and evidence; it is not proof that software or business processes are implemented. All examples are design targets rather than measured facts.

## Embedded overview graphic

<embed source="notion-file-block://4246d0ef-3a02-81c7-9156-f86e9be73242/6dc0714a-d551-4175-91de-2c51eb17a871?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-spec-08-visual-v0.1.0.html" />

## 08.01 — Data classification

<b>Contract ID:</b> NONNA-08-001 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Architect inventories system assets. The specific prerequisite is Public, internal, restricted, secret and recovery classes defined. The implementation or operating instruction is to map each field/object to purpose, owner, allowed role, retention and transfer; keep customer contact separate from analytics. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Public, internal, restricted, secret and recovery classes defined |
| Required treatment | Map each field/object to purpose, owner, allowed role, retention and transfer; keep customer contact separate from analytics |
| Adverse case | Data lacks classification or purpose |
| Recovery or alternative | Treat as restricted until reviewed; omit unnecessary collection |
| Acceptance evidence | Data inventory and approved policy reference |
| Invariant | Every stored field has explicit permitted use and access |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is data lacks classification or purpose. Resolve it by applying the following response: Treat as restricted until reviewed; omit unnecessary collection. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Data inventory and approved policy reference; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate data lacks classification or purpose; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Every stored field has explicit permitted use and access |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.02 — Managed identity

<b>Contract ID:</b> NONNA-08-002 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Owner selects authentication mechanism. The specific prerequisite is Supported identity provider and named user accounts. The implementation or operating instruction is to verify issuer/audience/expiry, callback state and nonce; map identity to approved account; enforce privileged MFA. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Supported identity provider and named user accounts |
| Required treatment | Verify issuer/audience/expiry, callback state and nonce; map identity to approved account; enforce privileged MFA |
| Adverse case | Forged callback or unapproved identity |
| Recovery or alternative | Deny session, generic error, sanitized audit; no automatic admin provisioning |
| Acceptance evidence | Identity integration tests and owner account review |
| Invariant | Only approved authenticated identity gains session |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is forged callback or unapproved identity. Resolve it by applying the following response: Deny session, generic error, sanitized audit; no automatic admin provisioning. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Identity integration tests and owner account review; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate forged callback or unapproved identity; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Only approved authenticated identity gains session |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.03 — Privileged MFA

<b>Contract ID:</b> NONNA-08-003 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Owner or manager accesses sensitive controls. The specific prerequisite is Named account, verified MFA/recovery process. The implementation or operating instruction is to require MFA for owner and privileged roles; reauthentication for sensitive changes where appropriate; protect recovery codes separately. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Named account, verified MFA/recovery process |
| Required treatment | Require MFA for owner and privileged roles; reauthentication for sensitive changes where appropriate; protect recovery codes separately |
| Adverse case | Lost authenticator or recovery code exposure |
| Recovery or alternative | Use approved identity recovery, revoke sessions, rotate exposed factor with owner |
| Acceptance evidence | MFA and real-device recovery drill |
| Invariant | Privileged account recoverable without shared credentials |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is lost authenticator or recovery code exposure. Resolve it by applying the following response: Use approved identity recovery, revoke sessions, rotate exposed factor with owner. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | MFA and real-device recovery drill; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate lost authenticator or recovery code exposure; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Privileged account recoverable without shared credentials |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.04 — Session security

<b>Contract ID:</b> NONNA-08-004 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Authenticated user browses admin. The specific prerequisite is Server-side session and secure cookie policy. The implementation or operating instruction is to httpOnly Secure SameSite as appropriate, rotate session on login/privilege, expiry and revocation; avoid tokens in URL/localStorage. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Server-side session and secure cookie policy |
| Required treatment | HttpOnly Secure SameSite as appropriate, rotate session on login/privilege, expiry and revocation; avoid tokens in URL/localStorage |
| Adverse case | Session stolen or stale after role change |
| Recovery or alternative | Revoke session and force reauth, inspect sanitized logs |
| Acceptance evidence | Session lifecycle and revocation tests |
| Invariant | No protected access after expiry/revocation |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is session stolen or stale after role change. Resolve it by applying the following response: Revoke session and force reauth, inspect sanitized logs. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Session lifecycle and revocation tests; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate session stolen or stale after role change; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No protected access after expiry/revocation |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.05 — RBAC and least privilege

<b>Contract ID:</b> NONNA-08-005 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Staff or marketing user invokes protected API. The specific prerequisite is Explicit role/capability matrix and resource scope. The implementation or operating instruction is to enforce server-side capability per operation and object; default deny; separate owner, manager, marketing, staff and public. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Explicit role/capability matrix and resource scope |
| Required treatment | Enforce server-side capability per operation and object; default deny; separate owner, manager, marketing, staff and public |
| Adverse case | UI hides action but direct API attempted |
| Recovery or alternative | Reject 403 without partial write, audit denial where useful |
| Acceptance evidence | Cross-role and object-level test matrix |
| Invariant | No privilege inferred from client fields or navigation |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is uI hides action but direct API attempted. Resolve it by applying the following response: Reject 403 without partial write, audit denial where useful. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Cross-role and object-level test matrix; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate uI hides action but direct API attempted; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No privilege inferred from client fields or navigation |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.06 — Owner account protection

<b>Contract ID:</b> NONNA-08-006 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Administrator changes user roles. The specific prerequisite is Last active owner protection and approved delegation. The implementation or operating instruction is to validate role subset, preserve active owner, revoke/revalidate affected sessions, log reason. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Last active owner protection and approved delegation |
| Required treatment | Validate role subset, preserve active owner, revoke/revalidate affected sessions, log reason |
| Adverse case | Attempt removes last owner or self escalates |
| Recovery or alternative | Deny conflict, use authorized recovery process |
| Acceptance evidence | Role change audit and last-owner test |
| Invariant | System retains legitimate owner access |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is attempt removes last owner or self escalates. Resolve it by applying the following response: Deny conflict, use authorized recovery process. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Role change audit and last-owner test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate attempt removes last owner or self escalates; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | System retains legitimate owner access |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.07 — CSRF protection

<b>Contract ID:</b> NONNA-08-007 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Browser submits cookie-authenticated mutation. The specific prerequisite is Valid session and route-specific CSRF strategy. The implementation or operating instruction is to verify origin/token or equivalent reviewed protection; safe methods read-only; reject cross-site state-changing request. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Valid session and route-specific CSRF strategy |
| Required treatment | Verify origin/token or equivalent reviewed protection; safe methods read-only; reject cross-site state-changing request |
| Adverse case | Invalid or absent token/origin |
| Recovery or alternative | Deny with safe message; no mutation; prompt legitimate reauth/retry |
| Acceptance evidence | Controlled invalid-token and cross-origin tests |
| Invariant | External site cannot cause authorized browser mutation |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is invalid or absent token/origin. Resolve it by applying the following response: Deny with safe message; no mutation; prompt legitimate reauth/retry. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Controlled invalid-token and cross-origin tests; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate invalid or absent token/origin; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | External site cannot cause authorized browser mutation |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.08 — Input validation

<b>Contract ID:</b> NONNA-08-008 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Public or admin submits request data. The specific prerequisite is Typed schema, allowlists and body limits. The implementation or operating instruction is to validate lengths, enum, identifiers, numbers, locale, dates and unknown fields before service; parameterize queries. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Typed schema, allowlists and body limits |
| Required treatment | Validate lengths, enum, identifiers, numbers, locale, dates and unknown fields before service; parameterize queries |
| Adverse case | Malformed type, oversized body or unexpected privileged property |
| Recovery or alternative | 400/413/422 and no side effects; generic request ID |
| Acceptance evidence | Validation cases and response snapshots |
| Invariant | Server enforces all consequential constraints |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is malformed type, oversized body or unexpected privileged property. Resolve it by applying the following response: 400/413/422 and no side effects; generic request ID. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Validation cases and response snapshots; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate malformed type, oversized body or unexpected privileged property; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Server enforces all consequential constraints |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.09 — SQL injection prevention

<b>Contract ID:</b> NONNA-08-009 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Repository builds query. The specific prerequisite is Prepared statement or bound parameter API. The implementation or operating instruction is to allowlist sort columns and filters, never concatenate untrusted input; review dynamic query construction. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Prepared statement or bound parameter API |
| Required treatment | Allowlist sort columns and filters, never concatenate untrusted input; review dynamic query construction |
| Adverse case | Unexpected query value or malformed identifier |
| Recovery or alternative | Reject, log sanitized reason and preserve DB state |
| Acceptance evidence | Static review and controlled negative tests |
| Invariant | Input cannot modify query structure or access unauthorized rows |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is unexpected query value or malformed identifier. Resolve it by applying the following response: Reject, log sanitized reason and preserve DB state. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Static review and controlled negative tests; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate unexpected query value or malformed identifier; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Input cannot modify query structure or access unauthorized rows |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.10 — XSS and content rendering

<b>Contract ID:</b> NONNA-08-010 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: CMS or feedback displays user text. The specific prerequisite is Structured content schema and contextual escape. The implementation or operating instruction is to render text safely; sanitize approved rich-text subset, reject arbitrary script and unsafe URLs, CSP review. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Structured content schema and contextual escape |
| Required treatment | Render text safely; sanitize approved rich-text subset, reject arbitrary script and unsafe URLs, CSP review |
| Adverse case | Malicious HTML submitted to comment or page block |
| Recovery or alternative | Reject or neutralize; never execute in admin or public view |
| Acceptance evidence | Stored/reflected injection tests on synthetic input |
| Invariant | Untrusted content remains inert |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is malicious HTML submitted to comment or page block. Resolve it by applying the following response: Reject or neutralize; never execute in admin or public view. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Stored/reflected injection tests on synthetic input; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate malicious HTML submitted to comment or page block; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Untrusted content remains inert |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.11 — Security headers and browser policy

<b>Contract ID:</b> NONNA-08-011 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Worker sends response. The specific prerequisite is Route classification and reviewed policies. The implementation or operating instruction is to tLS, CSP, frame restrictions, referrer policy, MIME sniff prevention and appropriate caching; no-store protected responses. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Route classification and reviewed policies |
| Required treatment | TLS, CSP, frame restrictions, referrer policy, MIME sniff prevention and appropriate caching; no-store protected responses |
| Adverse case | Third-party embed breaks CSP or private response cached |
| Recovery or alternative | Restrict integration, correct headers and purge affected cache |
| Acceptance evidence | Header audit and cache isolation tests |
| Invariant | No unnecessary frame, script or data exposure |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is third-party embed breaks CSP or private response cached. Resolve it by applying the following response: Restrict integration, correct headers and purge affected cache. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Header audit and cache isolation tests; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate third-party embed breaks CSP or private response cached; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No unnecessary frame, script or data exposure |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.12 — CORS and redirect validation

<b>Contract ID:</b> NONNA-08-012 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Client or integration calls API. The specific prerequisite is Approved origins and destinations. The implementation or operating instruction is to allowlist exact origins and methods, no wildcard credentialed CORS; validate redirect destination and scheme. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved origins and destinations |
| Required treatment | Allowlist exact origins and methods, no wildcard credentialed CORS; validate redirect destination and scheme |
| Adverse case | Unapproved origin or arbitrary redirect parameter |
| Recovery or alternative | Deny or use fixed safe default destination |
| Acceptance evidence | Origin and redirect test matrix |
| Invariant | No data transfer or redirect to unapproved target |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is unapproved origin or arbitrary redirect parameter. Resolve it by applying the following response: Deny or use fixed safe default destination. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Origin and redirect test matrix; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate unapproved origin or arbitrary redirect parameter; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No data transfer or redirect to unapproved target |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.13 — Public abuse control

<b>Contract ID:</b> NONNA-08-013 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Bot floods reservation/feedback/event endpoints. The specific prerequisite is Rate limits and accessible verification strategy. The implementation or operating instruction is to limit body, request and resource usage; verify Turnstile or equivalent server-side if used; separate public analytics from booking. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Rate limits and accessible verification strategy |
| Required treatment | Limit body, request and resource usage; verify Turnstile or equivalent server-side if used; separate public analytics from booking |
| Adverse case | Token invalid, bursts or accessibility barrier |
| Recovery or alternative | Return bounded retry/fallback contact; do not disable security silently |
| Acceptance evidence | Controlled staging rate-limit and accessible fallback test |
| Invariant | Abuse constrained without blocking legitimate essential access |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is token invalid, bursts or accessibility barrier. Resolve it by applying the following response: Return bounded retry/fallback contact; do not disable security silently. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Controlled staging rate-limit and accessible fallback test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate token invalid, bursts or accessibility barrier; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Abuse constrained without blocking legitimate essential access |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.14 — Reservation race safety

<b>Contract ID:</b> NONNA-08-014 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Two staff confirm overlapping requests. The specific prerequisite is Actual capacity rule and guarded atomic mutation. The implementation or operating instruction is to check current state/revision and allocation consistently, idempotency for retries, audit event. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Actual capacity rule and guarded atomic mutation |
| Required treatment | Check current state/revision and allocation consistently, idempotency for retries, audit event |
| Adverse case | Parallel confirmations or cancelled request |
| Recovery or alternative | Conflict and reload; never overbook on stale read |
| Acceptance evidence | Concurrency test with synthetic capacity |
| Invariant | No duplicate allocation or unintended lost booking |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is parallel confirmations or cancelled request. Resolve it by applying the following response: Conflict and reload; never overbook on stale read. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Concurrency test with synthetic capacity; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate parallel confirmations or cancelled request; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No duplicate allocation or unintended lost booking |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.15 — Voucher replay protection

<b>Contract ID:</b> NONNA-08-015 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Staff scans code twice. The specific prerequisite is Approved campaign, expiry, usage and unique idempotency. The implementation or operating instruction is to validate code digest and campaign, atomic usage guard and redemption event; reconcile repeated scans. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved campaign, expiry, usage and unique idempotency |
| Required treatment | Validate code digest and campaign, atomic usage guard and redemption event; reconcile repeated scans |
| Adverse case | Reused code or conflicting payload |
| Recovery or alternative | Return exact existing receipt or conflict; no extra redemption |
| Acceptance evidence | Parallel replay and usage limit test |
| Invariant | No artificial revenue or guest count |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is reused code or conflicting payload. Resolve it by applying the following response: Return exact existing receipt or conflict; no extra redemption. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Parallel replay and usage limit test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate reused code or conflicting payload; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No artificial revenue or guest count |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.16 — Upload access boundary

<b>Contract ID:</b> NONNA-08-016 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Marketing uploads private asset. The specific prerequisite is Authorized role, signed target, type/size/dimension caps. The implementation or operating instruction is to random immutable object key, bounded expiry, verify bytes, reject unsafe executable/SVG, private original storage. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Authorized role, signed target, type/size/dimension caps |
| Required treatment | Random immutable object key, bounded expiry, verify bytes, reject unsafe executable/SVG, private original storage |
| Adverse case | Forged key, MIME mismatch or oversized object |
| Recovery or alternative | Deny/quarantine; no public serving; cleanup approved orphan |
| Acceptance evidence | Private object and upload validation tests |
| Invariant | No arbitrary upload or private object access |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is forged key, MIME mismatch or oversized object. Resolve it by applying the following response: Deny/quarantine; no public serving; cleanup approved orphan. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Private object and upload validation tests; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate forged key, MIME mismatch or oversized object; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No arbitrary upload or private object access |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.17 — Media rights and consent

<b>Contract ID:</b> NONNA-08-017 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Publisher considers photo with guest. The specific prerequisite is Rights evidence, current accuracy and subject restrictions. The implementation or operating instruction is to require approval before public derivative; track revocation and remove affected references/cache; prefer consented people. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Rights evidence, current accuracy and subject restrictions |
| Required treatment | Require approval before public derivative; track revocation and remove affected references/cache; prefer consented people |
| Adverse case | Permission absent or withdrawn |
| Recovery or alternative | Restrict and replace; document incident if published |
| Acceptance evidence | Rights and cache invalidation review |
| Invariant | Copyright and privacy respected; public source not automatic license |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is permission absent or withdrawn. Resolve it by applying the following response: Restrict and replace; document incident if published. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Rights and cache invalidation review; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate permission absent or withdrawn; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Copyright and privacy respected; public source not automatic license |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.18 — SSRF and external URL safety

<b>Contract ID:</b> NONNA-08-018 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Admin enters external source or link. The specific prerequisite is Approved HTTPS destination policy and no arbitrary fetch requirement. The implementation or operating instruction is to store source links as metadata; if fetching needed, allowlist verified hosts, block internal networks and redirects, enforce time/size limit. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved HTTPS destination policy and no arbitrary fetch requirement |
| Required treatment | Store source links as metadata; if fetching needed, allowlist verified hosts, block internal networks and redirects, enforce time/size limit |
| Adverse case | URL points to private/internal service |
| Recovery or alternative | Reject and record generic error; use direct owner upload |
| Acceptance evidence | Controlled safe boundary tests |
| Invariant | No arbitrary server-side fetch of protected infrastructure |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is uRL points to private/internal service. Resolve it by applying the following response: Reject and record generic error; use direct owner upload. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Controlled safe boundary tests; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate uRL points to private/internal service; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No arbitrary server-side fetch of protected infrastructure |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.19 — Webhook and provider security

<b>Contract ID:</b> NONNA-08-019 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Approved LINE/email integration receives event. The specific prerequisite is Scoped token, verified signature, timestamp and replay ledger. The implementation or operating instruction is to verify authentic provider per current docs, reject malformed/expired event, idempotent processing, redact payloads. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Scoped token, verified signature, timestamp and replay ledger |
| Required treatment | Verify authentic provider per current docs, reject malformed/expired event, idempotent processing, redact payloads |
| Adverse case | Wrong signature, duplicate callback, provider timeout |
| Recovery or alternative | Deny or acknowledge known event; retry bounded and reconcile |
| Acceptance evidence | Provider sandbox/negative signature tests |
| Invariant | Unverified webhook cannot change business state |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is wrong signature, duplicate callback, provider timeout. Resolve it by applying the following response: Deny or acknowledge known event; retry bounded and reconcile. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Provider sandbox/negative signature tests; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate wrong signature, duplicate callback, provider timeout; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Unverified webhook cannot change business state |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.20 — Secrets management

<b>Contract ID:</b> NONNA-08-020 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Developer configures environment bindings. The specific prerequisite is Separate staging/production managed secret store. The implementation or operating instruction is to store values only in secret manager, docs list names not values, least privilege CI token, audit access and offboard. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Separate staging/production managed secret store |
| Required treatment | Store values only in secret manager, docs list names not values, least privilege CI token, audit access and offboard |
| Adverse case | Secret found in commit/log/Notion |
| Recovery or alternative | Contain, revoke/rotate with owner, remove exposure and review downstream access |
| Acceptance evidence | Secret scan, rotation record without values |
| Invariant | No live keys or recovery codes in source/docs |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is secret found in commit/log/Notion. Resolve it by applying the following response: Contain, revoke/rotate with owner, remove exposure and review downstream access. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Secret scan, rotation record without values; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate secret found in commit/log/Notion; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No live keys or recovery codes in source/docs |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.21 — Dependency and supply chain

<b>Contract ID:</b> NONNA-08-021 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Developer adds library/action. The specific prerequisite is Reviewed license, lockfile and supported runtime. The implementation or operating instruction is to pin dependencies, review advisory severity, package scripts and GitHub Actions; avoid unreviewed executable downloads. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Reviewed license, lockfile and supported runtime |
| Required treatment | Pin dependencies, review advisory severity, package scripts and GitHub Actions; avoid unreviewed executable downloads |
| Adverse case | Critical advisory or unknown script |
| Recovery or alternative | Block release, update/remove or explicitly assess residual risk; never ignore blocker |
| Acceptance evidence | Lockfile diff, audit and review record |
| Invariant | Reproducible and reviewed build dependencies |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is critical advisory or unknown script. Resolve it by applying the following response: Block release, update/remove or explicitly assess residual risk; never ignore blocker. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Lockfile diff, audit and review record; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate critical advisory or unknown script; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Reproducible and reviewed build dependencies |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.22 — Analytics privacy

<b>Contract ID:</b> NONNA-08-022 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Visitor interacts with public website. The specific prerequisite is Approved consent and minimal event schema. The implementation or operating instruction is to allowlisted event fields, no raw contacts, fingerprint or full URLs containing PII; aggregation and opt-out where applicable. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Approved consent and minimal event schema |
| Required treatment | Allowlisted event fields, no raw contacts, fingerprint or full URLs containing PII; aggregation and opt-out where applicable |
| Adverse case | Tracking disabled or event contains personal detail |
| Recovery or alternative | Drop data, continue customer flow, redact diagnostics |
| Acceptance evidence | Event payload review and disable test |
| Invariant | Analytics does not become customer surveillance |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is tracking disabled or event contains personal detail. Resolve it by applying the following response: Drop data, continue customer flow, redact diagnostics. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Event payload review and disable test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate tracking disabled or event contains personal detail; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Analytics does not become customer surveillance |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.23 — Reservation privacy and retention

<b>Contract ID:</b> NONNA-08-023 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Guest submits request. The specific prerequisite is Notice, minimal contact, operational purpose and retention decision. The implementation or operating instruction is to use limited contact and time/party data, restrict staff access; separate marketing opt-in; status token opaque and expiring. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Notice, minimal contact, operational purpose and retention decision |
| Required treatment | Use limited contact and time/party data, restrict staff access; separate marketing opt-in; status token opaque and expiring |
| Adverse case | Requester wants deletion or token exposed |
| Recovery or alternative | Verify request without overcollection, revoke token, apply approved retention and audit |
| Acceptance evidence | Data map, status access and retention test |
| Invariant | No unnecessary identity or unauthorized marketing |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is requester wants deletion or token exposed. Resolve it by applying the following response: Verify request without overcollection, revoke token, apply approved retention and audit. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Data map, status access and retention test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate requester wants deletion or token exposed; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No unnecessary identity or unauthorized marketing |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.24 — Data subject request and offboarding

<b>Contract ID:</b> NONNA-08-024 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Customer withdraws consent or staff leaves. The specific prerequisite is Verified request/owner authority and retention policy. The implementation or operating instruction is to restrict access, process approved deletion or correction, revoke staff account/sessions, propagate to integrations where applicable. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Verified request/owner authority and retention policy |
| Required treatment | Restrict access, process approved deletion or correction, revoke staff account/sessions, propagate to integrations where applicable |
| Adverse case | Legal hold or backup retains record |
| Recovery or alternative | Document exception, restrict access and reconcile on restore; seek legal guidance |
| Acceptance evidence | Rights request record and offboarding evidence |
| Invariant | No unauthorized disclosure or retained active privilege |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is legal hold or backup retains record. Resolve it by applying the following response: Document exception, restrict access and reconcile on restore; seek legal guidance. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Rights request record and offboarding evidence; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate legal hold or backup retains record; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No unauthorized disclosure or retained active privilege |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.25 — Logging and audit redaction

<b>Contract ID:</b> NONNA-08-025 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Operator investigates error. The specific prerequisite is Request ID, environment, route category and approved log policy. The implementation or operating instruction is to log outcome/error class, actor ID where needed, redacted metadata; never raw passwords, tokens, contact or full request body. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Request ID, environment, route category and approved log policy |
| Required treatment | Log outcome/error class, actor ID where needed, redacted metadata; never raw passwords, tokens, contact or full request body |
| Adverse case | Sensitive data appears in diagnostic |
| Recovery or alternative | Restrict and redact, contain exposure, review cause |
| Acceptance evidence | Log inspection and audit coverage test |
| Invariant | Logs useful for diagnosis without exposing sensitive data |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is sensitive data appears in diagnostic. Resolve it by applying the following response: Restrict and redact, contain exposure, review cause. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Log inspection and audit coverage test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate sensitive data appears in diagnostic; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Logs useful for diagnosis without exposing sensitive data |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.26 — Backup protection

<b>Contract ID:</b> NONNA-08-026 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Recovery operator stores export. The specific prerequisite is Authorized backup destination and recovery key custody. The implementation or operating instruction is to encrypt exports where applicable, restrict access, separate recovery secrets, checksum and isolated restore; no customer data in public repo. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Authorized backup destination and recovery key custody |
| Required treatment | Encrypt exports where applicable, restrict access, separate recovery secrets, checksum and isolated restore; no customer data in public repo |
| Adverse case | Backup misrouted, key missing or corrupted |
| Recovery or alternative | Stop release, restrict object, obtain approved recovery and verify isolated restore |
| Acceptance evidence | Backup inventory and access test |
| Invariant | Recovery copy cannot be publicly accessed |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is backup misrouted, key missing or corrupted. Resolve it by applying the following response: Stop release, restrict object, obtain approved recovery and verify isolated restore. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Backup inventory and access test; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate backup misrouted, key missing or corrupted; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Recovery copy cannot be publicly accessed |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.27 — Incident response

<b>Contract ID:</b> NONNA-08-027 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Owner learns of suspected security failure. The specific prerequisite is Severity triage, contact and affected system identified. The implementation or operating instruction is to contain feature, preserve sanitized evidence, revoke/rotate approved credentials, assess exposure, notify owner and follow applicable legal duties, patch and verify. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Severity triage, contact and affected system identified |
| Required treatment | Contain feature, preserve sanitized evidence, revoke/rotate approved credentials, assess exposure, notify owner and follow applicable legal duties, patch and verify |
| Adverse case | Uncertain breach or external provider unavailable |
| Recovery or alternative | Do not speculate publicly; preserve evidence and use manual fallback; qualified legal review |
| Acceptance evidence | Timeline, decision, mitigation and verification |
| Invariant | Incident resolved or clearly open with responsible owner |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is uncertain breach or external provider unavailable. Resolve it by applying the following response: Do not speculate publicly; preserve evidence and use manual fallback; qualified legal review. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Timeline, decision, mitigation and verification; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate uncertain breach or external provider unavailable; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | Incident resolved or clearly open with responsible owner |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## 08.28 — Security release gate

<b>Contract ID:</b> NONNA-08-028 · <b>Version:</b> 0.1.0.

### Context and design requirement

Initiator or audience: Reviewer qualifies candidate. The specific prerequisite is Exact SHA, threat map, security test catalog and owner approval. The implementation or operating instruction is to run role/session/CSRF/input/upload/replay/privacy/secret/dependency tests in isolated staging; resolve critical/high blockers. Establish whether this is an approved production value or merely a proposed design choice before applying it. The original Thai-first product requirements and owner approval boundaries remain applicable. The result must be observable in the relevant UI, media record, configuration or security evidence, not simply asserted by a developer.

| Requirement dimension | Detailed contract |
| --- | --- |
| Prerequisites | Exact SHA, threat map, security test catalog and owner approval |
| Required treatment | Run role/session/CSRF/input/upload/replay/privacy/secret/dependency tests in isolated staging; resolve critical/high blockers |
| Adverse case | Deadline or test result incomplete |
| Recovery or alternative | Hold feature or release; never skip security gate; record evidence |
| Acceptance evidence | Versioned security report and failed/passed cases |
| Invariant | No critical or unresolved high-risk release blocker |

### Execution and review procedure

Before starting, record the source and intended use or affected capability, and verify the current authoritative revision. Use the designated role and limit the operation to the explicitly approved scope. Implement the normal case using the requirement in the table, preserving any prior approved state until the replacement is actually verified. A reviewer should be able to compare the intended result with the exact output on the relevant device or environment. For a browser feature, include both portrait and landscape iPad review when it affects operation, plus mobile customer review when public. For a media workflow, retain the source and derivative identities. For a security control, verify the server-side effect and not merely the displayed screen. Review evidence must not include live secrets, raw personal data or unauthorized content.

### Adverse path and resolution

The failure to plan for is deadline or test result incomplete. Resolve it by applying the following response: Hold feature or release; never skip security gate; record evidence. Do not hide the failure with a fake success state, a misleading replacement or an unreviewed workaround. If the relevant source, rights, configuration or permission is uncertain, keep the result private, disabled or unqualified as appropriate. Verify the recovery independently and retain a record of what was changed and what remains unresolved. If a proposed solution changes the frozen requirement, use a separate approved change request instead of editing this specification.

### Qualification record

| Review | Expected evidence |
| --- | --- |
| Normal case | Versioned security report and failed/passed cases; show the actual outcome and its relevant source or configuration. |
| Boundary case | Deliberately remove or invalidate the prerequisite in a controlled example; verify no unauthorized publication, mutation or misleading result. |
| Failure case | Reproduce or simulate deadline or test result incomplete; confirm recovery without weakening the invariant. |
| Device and accessibility | Verify relevant touch/keyboard operation, legible content and safe error/recovery state; record exact device/browser if applicable. |
| Traceability | Link contract ID, exact code or asset revision, evidence date, environment and reviewer. |
| Final acceptance | No critical or unresolved high-risk release blocker |

The acceptance decision is based on evidence rather than aesthetic preference, number of implemented components or deadline. Document any missing business fact or external dependency as open, and retain the latest approved state. This control is complete only when the stated invariant is actually verified; the frozen specification itself is not proof of implementation.

## Cross-document review and baseline closure

| Related document | Review dependency |
| --- | --- |
| Governance | Immutable v0.1.0 and explicit approval |
| PRD | Scope, actor, priority and acceptance |
| Architecture and technical | Application boundaries, runtime and data ownership |
| API/Data | Validated contracts, constraints and state integrity |
| Design | Thai-first accessibility and real device experience |
| Media | Original provenance, rights and factual accuracy |
| Security | Least privilege, privacy and safe recovery |
| QA | Exact candidate evidence, no blocker bypass |
| Marketing | Verified content and actual business evidence |
| Delivery | Owner acceptance, iPad readiness and handover |

Original specification remains immutable after this authorized completion. Future changes require separate versioned proposals, approval and new immutable records. No production release, commercial rights, legal certification or business outcome is established by this document.
