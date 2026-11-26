<b>Document ID:</b> NONNA-SPEC-05 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## API conventions

Version prefix /api/v1; JSON with stable IDs; validated query/page limits; standard error \{code,message,requestId,fieldErrors?\}; HTTP 400 malformed, 401 unauthenticated, 403 forbidden, 404 absent, 409 conflict, 422 invalid transition, 429 limited, 503 unavailable. Do not leak internals. Mutation endpoints enforce role/CSRF or authenticated integration signature; idempotency keys for reservation/create/redemption; optimistic revision checks for CMS. Public inputs size-limited.

| Endpoint | Method / policy |
| --- | --- |
| /api/v1/public/pages/:slug | GET published locale only |
| /api/v1/public/menu | GET published categories/items; locale filters |
| /api/v1/public/experiences | GET approved published content |
| /api/v1/reservations | POST public, abuse control, consent notice |
| /api/v1/reservations/:token | GET limited status using opaque expiring token |
| /api/v1/staff/reservations | GET authorised staff, date filter |
| /api/v1/staff/reservations/:id/status | PATCH role/transition/capacity checked |
| /api/v1/admin/content/:id | GET/PATCH revision checked |
| /api/v1/admin/content/:id/publish | POST approved locale and rights checked |
| /api/v1/admin/menu/items | CRUD authorised |
| /api/v1/admin/media/uploads | POST signed constrained upload; verify type/size |
| /api/v1/admin/media/:id/approve | POST rights reviewer |
| /api/v1/admin/campaigns | CRUD authorised marketing |
| /api/v1/admin/campaigns/:id/redeem | POST authorised staff, idempotent |
| /api/v1/events | POST allowlisted minimal analytics, rate limit |
| /api/v1/admin/metrics/daily | GET/PUT manager, provenance required |
| /api/v1/admin/reports | GET authorised filtered aggregates/export |
| /api/v1/feedback | POST public minimal data |
| /api/v1/admin/audit | GET owner or authorised auditor |
| /healthz | GET minimal liveness; protected detailed readiness |

## Logical schema

users(id, email, role, status, created\_at); sessions(id, user\_id, token\_hash, expires\_at, revoked\_at); role\_permissions(role, capability); audit\_events(id, actor\_id, action, entity\_type, entity\_id, request\_id, timestamp, redacted\_details).<br />pages(id, slug, status); content\_revisions(id, page\_id, locale, revision, body\_json, seo\_json, state, author\_id, published\_at); menu\_categories(id, sort\_order, active); menu\_items(id, category\_id, price\_satang, currency, available, image\_id, revision); menu\_translations(item\_id, locale, name, description, allergen\_note, state). Unique entity/locale/revision; public queries only published snapshots.<br />media\_assets(id, original\_key, checksum, mime, dimensions, source\_url, rights\_holder, rights\_state, approval\_actor, ai\_enhanced, captured\_at); media\_derivatives(id, media\_id, variant, object\_key, width, height); media\_translations(media\_id, locale, alt, caption); placements(page\_revision\_id, media\_id, focal\_x, focal\_y).<br />zones(id, name, capacity, active); reservation\_requests(id, start\_utc, party\_size, zone\_id nullable, contact\_encrypted\_or\_protected, state, source\_campaign\_id, idempotency\_key, revision, created\_at); reservation\_events(id, reservation\_id, prior\_state, next\_state, actor\_id, at); allocation records with capacity consistency; do not store unnecessary birthdates/IDs.<br />campaigns(id, slug, platform, active\_from, active\_to, budget\_satang, state); vouchers(id, campaign\_id, code\_hash, usage\_limit, valid\_until); redemptions(id, voucher\_id, booking\_id nullable, transaction\_ref, redeemed\_at, idempotency\_key); content\_calendar(id, campaign\_id, scheduled\_at, platform, caption, state, source\_link); analytics\_events(id, event\_type, event\_key, campaign\_id, route, locale, occurred\_at); daily\_metrics(date, revenue\_satang, guests, transactions, ad\_cost\_satang, contribution\_margin\_bps nullable, source, verification\_state, revision); feedback(id, rating, category, optional\_comment, created\_at).

## State rules

Reservation pending -> confirmed / declined / cancelled / expired; confirmed -> arrived / no\_show / cancelled; arrived terminal. Use atomic guarded writes and audit; prevent duplicate confirm beyond actual capacity; public request never guarantees table. Explicit permission for corrections as append-only audit events.<br />Content draft -> review -> approved -> published -> archived; publishing requires approved media, locale and current revision. Rights unknown -> review -> approved / restricted / rejected; restricted never public. Campaign draft -> approved -> active -> ended; voucher redemption guarded against concurrent reuse.

## Data safeguards

Foreign keys, check constraints, unique business keys and indexes on date/state/slug/source. Additive migrations only; never edit applied migration. Test clean setup and upgrade from prior release. Define retention/deletion with owner and legal guidance; no PII in analytics, use aggregates and minimise identifiers; access-controlled exports. Separate backups from public media.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded API, data model and state machines dossier — baseline completion

<b>Version 0.1.0 — explicitly authorised in-place completion before final freeze.</b> Original content above is preserved. This is a detailed contract catalogue for the existing API and logical data model. It clarifies data authority, state transitions, error semantics, validation and migration evidence. It does not deploy endpoints or claim exact platform transaction support. Route names beyond the original API table are illustrative internal refinements; incompatible contract changes require approved change control. Currency is integer satang and THB, instants UTC, business dates Asia/Bangkok, identifiers opaque, revisions guarded. D1 and R2 are separate resources; no cross-resource atomicity is presumed.

<table-of-contents />

## End-to-end operating flow

```mermaid
flowchart TD
    N0[Validated HTTP request]
    N1[Identity and policy]
    N2[Domain state guard]
    N3[Atomic persistence]
    N4[Typed response and outbox]
    N5[Audit and reconciliation]
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N3 --> N4
    N4 --> N5
```

The diagram is a conceptual operating flow, not proof of deployed infrastructure or owner approval. Each following scenario defines a traceable control and evidence obligation. The system remains quality-first and Thai-first, with iPad-only maintenance and a separate change register after baseline completion.

## Visual overview

<embed source="notion-file-block://4246d0ef-3a02-81ef-a7bf-c086730d8c65/ca9f63b8-13db-40f3-83cc-8f6590ffd91e?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-spec-05-visual-v0.1.0.html" />

## 05.01 — Published page GET

<b>Control / scenario ID:</b> NONNA-05-001 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Public visitor requests /api/v1/public/pages/:slug. Before this operation can begin, the following prerequisite must be established: Published locale and validated route slug. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is read-only request cannot mutate content or reveal draft data. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Read current approved content revision, approved placement metadata and SEO; return safe projection with revision and cache validator. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Public visitor requests /api/v1/public/pages/:slug |
| Required input and authority | Published locale and validated route slug |
| Normal outcome | Read-only request cannot mutate content or reveal draft data |
| Adverse condition | Unknown slug, draft or unreviewed locale |
| Safe recovery | Return 404 or explicitly approved fallback; never expose internal notes |
| Evidence retained | Page revision ID, route, locale and public response fixture |

### Exception handling and review

The adverse path is specifically unknown slug, draft or unreviewed locale. The recovery obligation is to return 404 or explicitly approved fallback; never expose internal notes. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Unknown slug, draft or unreviewed locale. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture page revision ID, route, locale and public response fixture with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Read-only request cannot mutate content or reveal draft data |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Read-only request cannot mutate content or reveal draft data</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.02 — Menu GET

<b>Control / scenario ID:</b> NONNA-05-002 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Customer calls /api/v1/public/menu. Before this operation can begin, the following prerequisite must be established: Active categories and reviewed translations. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no unreviewed translations, unapproved prices or private media. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Return bounded pagination, stable sort, normalized search, priceSatang integer, THB and availability. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Customer calls /api/v1/public/menu |
| Required input and authority | Active categories and reviewed translations |
| Normal outcome | No unreviewed translations, unapproved prices or private media |
| Adverse condition | Invalid query, unknown category or unavailable database |
| Safe recovery | Return 400/404/503 as appropriate; last approved cached view if safe |
| Evidence retained | Response schema and category/locale fixtures |

### Exception handling and review

The adverse path is specifically invalid query, unknown category or unavailable database. The recovery obligation is to return 400/404/503 as appropriate; last approved cached view if safe. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Invalid query, unknown category or unavailable database. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture response schema and category/locale fixtures with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No unreviewed translations, unapproved prices or private media |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No unreviewed translations, unapproved prices or private media</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.03 — Menu item write

<b>Control / scenario ID:</b> NONNA-05-003 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Authorized manager changes menu item. Before this operation can begin, the following prerequisite must be established: Capability menu.write, expected revision and valid category. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is concurrent write cannot overwrite newer approved price. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Validate integer satang, currency, item fields and rights, guarded revision update and audit. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Authorized manager changes menu item |
| Required input and authority | Capability menu.write, expected revision and valid category |
| Normal outcome | Concurrent write cannot overwrite newer approved price |
| Adverse condition | Stale revision or negative price |
| Safe recovery | 409 conflict or 422 validation; preserve current values |
| Evidence retained | Before/after row and audit ID |

### Exception handling and review

The adverse path is specifically stale revision or negative price. The recovery obligation is to 409 conflict or 422 validation; preserve current values. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Stale revision or negative price. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture before/after row and audit ID with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Concurrent write cannot overwrite newer approved price |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Concurrent write cannot overwrite newer approved price</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.04 — Content revision write

<b>Control / scenario ID:</b> NONNA-05-004 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Marketing edits draft page. Before this operation can begin, the following prerequisite must be established: Capability, page ID, locale, expected revision and structured blocks. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is draft is never visible to unauthenticated readers. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Insert new immutable draft revision, validate block types, links, title/meta and asset references. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Marketing edits draft page |
| Required input and authority | Capability, page ID, locale, expected revision and structured blocks |
| Normal outcome | Draft is never visible to unauthenticated readers |
| Adverse condition | Unsupported block or stale edit |
| Safe recovery | 422 or 409; preserve published pointer and safe draft |
| Evidence retained | Content revision row and validation fixture |

### Exception handling and review

The adverse path is specifically unsupported block or stale edit. The recovery obligation is to 422 or 409; preserve published pointer and safe draft. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Unsupported block or stale edit. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture content revision row and validation fixture with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Draft is never visible to unauthenticated readers |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Draft is never visible to unauthenticated readers</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.05 — Content publish

<b>Control / scenario ID:</b> NONNA-05-005 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Reviewer approves exact draft. Before this operation can begin, the following prerequisite must be established: Current source review, rights and publication capability. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is only approved revision exposed in correct locale. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Atomically update published pointer, record prior revision and audit, invalidate relevant route cache. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Reviewer approves exact draft |
| Required input and authority | Current source review, rights and publication capability |
| Normal outcome | Only approved revision exposed in correct locale |
| Adverse condition | Revoked asset, stale review, concurrent publish |
| Safe recovery | Reject with conflict or validation; keep last safe publication |
| Evidence retained | Publication event, cache probe and rights records |

### Exception handling and review

The adverse path is specifically revoked asset, stale review, concurrent publish. The recovery obligation is to reject with conflict or validation; keep last safe publication. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Revoked asset, stale review, concurrent publish. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture publication event, cache probe and rights records with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Only approved revision exposed in correct locale |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Only approved revision exposed in correct locale</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.06 — Media upload

<b>Control / scenario ID:</b> NONNA-05-006 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Marketing POSTs upload initiation. Before this operation can begin, the following prerequisite must be established: Authenticated uploader, file size/type, source and rights metadata. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is user cannot write arbitrary key or access another private upload. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Allocate random private object key, pending asset row, bounded signed target and expiry. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Marketing POSTs upload initiation |
| Required input and authority | Authenticated uploader, file size/type, source and rights metadata |
| Normal outcome | User cannot write arbitrary key or access another private upload |
| Adverse condition | Oversize, invalid MIME or expired upload target |
| Safe recovery | 413/415/410; reject or retry with new target, no public object |
| Evidence retained | Upload ledger, object metadata and request ID |

### Exception handling and review

The adverse path is specifically oversize, invalid MIME or expired upload target. The recovery obligation is to 413/415/410; reject or retry with new target, no public object. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Oversize, invalid MIME or expired upload target. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture upload ledger, object metadata and request ID with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | User cannot write arbitrary key or access another private upload |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>User cannot write arbitrary key or access another private upload</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.07 — Media finalize

<b>Control / scenario ID:</b> NONNA-05-007 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Uploader verifies transferred bytes. Before this operation can begin, the following prerequisite must be established: Pending asset, completion token and expected checksum. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no public derivative until verified content and rights. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Verify file signature, size, dimensions, checksum; create derivative job and update status. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Uploader verifies transferred bytes |
| Required input and authority | Pending asset, completion token and expected checksum |
| Normal outcome | No public derivative until verified content and rights |
| Adverse condition | Checksum mismatch, dangerous content, missing object |
| Safe recovery | Quarantine and 422; cleanup only approved orphan; retry processing idempotently |
| Evidence retained | Original checksum, validated metadata and job result |

### Exception handling and review

The adverse path is specifically checksum mismatch, dangerous content, missing object. The recovery obligation is to quarantine and 422; cleanup only approved orphan; retry processing idempotently. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Checksum mismatch, dangerous content, missing object. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture original checksum, validated metadata and job result with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No public derivative until verified content and rights |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No public derivative until verified content and rights</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.08 — Media approval

<b>Control / scenario ID:</b> NONNA-05-008 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Authorized reviewer grants/revokes rights. Before this operation can begin, the following prerequisite must be established: Evidence source, allowed channels, reviewer capability and revision. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is revoked asset no longer served publicly. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Persist permission record, restrict public projection; invalidate affected placements on revocation. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Authorized reviewer grants/revokes rights |
| Required input and authority | Evidence source, allowed channels, reviewer capability and revision |
| Normal outcome | Revoked asset no longer served publicly |
| Adverse condition | Unknown permission or stale state |
| Safe recovery | Deny publication and retain private reference |
| Evidence retained | Rights review, affected placement IDs and audit |

### Exception handling and review

The adverse path is specifically unknown permission or stale state. The recovery obligation is to deny publication and retain private reference. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Unknown permission or stale state. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture rights review, affected placement IDs and audit with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Revoked asset no longer served publicly |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Revoked asset no longer served publicly</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.09 — Reservation creation

<b>Control / scenario ID:</b> NONNA-05-009 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Visitor POSTs /api/v1/reservations. Before this operation can begin, the following prerequisite must be established: Configured booking rules, local date/time, party size, minimal contact, notice and idempotency key. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is request acknowledged as pending only. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Convert instant to UTC, validate business date, create pending row plus event and opaque reference. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Visitor POSTs /api/v1/reservations |
| Required input and authority | Configured booking rules, local date/time, party size, minimal contact, notice and idempotency key |
| Normal outcome | Request acknowledged as pending only |
| Adverse condition | Duplicate key with different payload, invalid date, rate limit |
| Safe recovery | 409/422/429; exact replay returns original receipt |
| Evidence retained | Request hash, reservation ID, event ID, expected state |

### Exception handling and review

The adverse path is specifically duplicate key with different payload, invalid date, rate limit. The recovery obligation is to 409/422/429; exact replay returns original receipt. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Duplicate key with different payload, invalid date, rate limit. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture request hash, reservation ID, event ID, expected state with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Request acknowledged as pending only |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Request acknowledged as pending only</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.10 — Status lookup

<b>Control / scenario ID:</b> NONNA-05-010 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Guest GETs /api/v1/reservations/:token. Before this operation can begin, the following prerequisite must be established: High entropy token digest and expiry. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no enumeration or cross-customer information. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Read limited status projection, no-store, no contact or internal notes. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Guest GETs /api/v1/reservations/:token |
| Required input and authority | High entropy token digest and expiry |
| Normal outcome | No enumeration or cross-customer information |
| Adverse condition | Expired or incorrect token |
| Safe recovery | Generic 404, rate limit and approved manual contact |
| Evidence retained | Token expiry test and response fixture |

### Exception handling and review

The adverse path is specifically expired or incorrect token. The recovery obligation is to generic 404, rate limit and approved manual contact. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Expired or incorrect token. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture token expiry test and response fixture with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No enumeration or cross-customer information |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No enumeration or cross-customer information</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.11 — Reservation queue

<b>Control / scenario ID:</b> NONNA-05-011 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff lists date range. Before this operation can begin, the following prerequisite must be established: Authenticated staff capability and bounded query. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is only authorized scoped staff sees operational details. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Filter by scope, date, status, stable cursor; return minimum contact and current revision. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff lists date range |
| Required input and authority | Authenticated staff capability and bounded query |
| Normal outcome | Only authorized scoped staff sees operational details |
| Adverse condition | Unauthorized marketing user or excessive date range |
| Safe recovery | 403/400; no unbounded export |
| Evidence retained | Role query test and pagination fixture |

### Exception handling and review

The adverse path is specifically unauthorized marketing user or excessive date range. The recovery obligation is to 403/400; no unbounded export. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Unauthorized marketing user or excessive date range. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture role query test and pagination fixture with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Only authorized scoped staff sees operational details |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Only authorized scoped staff sees operational details</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.12 — Confirmation allocation

<b>Control / scenario ID:</b> NONNA-05-012 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff PATCHs state to confirmed. Before this operation can begin, the following prerequisite must be established: Pending row, expected revision and owner-approved capacity policy. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is confirmed seats cannot exceed approved capacity rule. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Guard state and allocation atomically using verified supported mechanism; write event and notification intent. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff PATCHs state to confirmed |
| Required input and authority | Pending row, expected revision and owner-approved capacity policy |
| Normal outcome | Confirmed seats cannot exceed approved capacity rule |
| Adverse condition | Concurrent approval exceeds capacity or request already cancelled |
| Safe recovery | 409; reload queue; no automatic overbooking |
| Evidence retained | Parallel test, committed allocation and event revision |

### Exception handling and review

The adverse path is specifically concurrent approval exceeds capacity or request already cancelled. The recovery obligation is to 409; reload queue; no automatic overbooking. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Concurrent approval exceeds capacity or request already cancelled. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture parallel test, committed allocation and event revision with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Confirmed seats cannot exceed approved capacity rule |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Confirmed seats cannot exceed approved capacity rule</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.13 — Cancellation and expiry

<b>Control / scenario ID:</b> NONNA-05-013 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff or approved process cancels/expiring pending request. Before this operation can begin, the following prerequisite must be established: Allowed state, actor or scheduled job and revision. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is cancellation never erases historical event. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Guard transition, release allocation when applicable, append reason event and notification intent. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff or approved process cancels/expiring pending request |
| Required input and authority | Allowed state, actor or scheduled job and revision |
| Normal outcome | Cancellation never erases historical event |
| Adverse condition | Already arrived or repeated cancellation |
| Safe recovery | Reject invalid transition; exact retry no duplicate release |
| Evidence retained | State machine tests and allocation count |

### Exception handling and review

The adverse path is specifically already arrived or repeated cancellation. The recovery obligation is to reject invalid transition; exact retry no duplicate release. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Already arrived or repeated cancellation. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture state machine tests and allocation count with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Cancellation never erases historical event |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Cancellation never erases historical event</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.14 — Arrival/no-show

<b>Control / scenario ID:</b> NONNA-05-014 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff records actual attendance. Before this operation can begin, the following prerequisite must be established: Confirmed reservation, actor, observed guest count and policy. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is arrival and booking confirmation remain distinct metrics. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Transition to arrived or no\_show, record actual count, event and source. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff records actual attendance |
| Required input and authority | Confirmed reservation, actor, observed guest count and policy |
| Normal outcome | Arrival and booking confirmation remain distinct metrics |
| Adverse condition | Duplicate or unconfirmed arrival |
| Safe recovery | Reject or idempotent replay; approved correction as separate audit |
| Evidence retained | Arrival event and daily reconciliation |

### Exception handling and review

The adverse path is specifically duplicate or unconfirmed arrival. The recovery obligation is to reject or idempotent replay; approved correction as separate audit. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Duplicate or unconfirmed arrival. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture arrival event and daily reconciliation with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Arrival and booking confirmation remain distinct metrics |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Arrival and booking confirmation remain distinct metrics</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.15 — Campaign CRUD

<b>Control / scenario ID:</b> NONNA-05-015 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Marketing drafts campaign. Before this operation can begin, the following prerequisite must be established: Authorized role, unique slug, valid date window, approved destination. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no unapproved offer activated. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Store draft, review terms and budget separately, activate after approval. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Marketing drafts campaign |
| Required input and authority | Authorized role, unique slug, valid date window, approved destination |
| Normal outcome | No unapproved offer activated |
| Adverse condition | Duplicate slug or invalid interval |
| Safe recovery | 409/422; keep nonpublic draft |
| Evidence retained | Campaign row, approval record and UTM test |

### Exception handling and review

The adverse path is specifically duplicate slug or invalid interval. The recovery obligation is to 409/422; keep nonpublic draft. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Duplicate slug or invalid interval. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture campaign row, approval record and UTM test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No unapproved offer activated |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No unapproved offer activated</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.16 — Voucher redemption

<b>Control / scenario ID:</b> NONNA-05-016 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff validates code. Before this operation can begin, the following prerequisite must be established: Active approved campaign, code digest, usage cap and idempotency key. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no duplicate counted redemption. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Guard validity and usage atomically, insert unique redemption and event, record optional transaction ref. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff validates code |
| Required input and authority | Active approved campaign, code digest, usage cap and idempotency key |
| Normal outcome | No duplicate counted redemption |
| Adverse condition | Concurrent final usage, expired code or conflicting replay |
| Safe recovery | 409/422 or return prior exact receipt; reconcile manual correction |
| Evidence retained | Redemption rows, counter and parallel test |

### Exception handling and review

The adverse path is specifically concurrent final usage, expired code or conflicting replay. The recovery obligation is to 409/422 or return prior exact receipt; reconcile manual correction. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Concurrent final usage, expired code or conflicting replay. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture redemption rows, counter and parallel test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No duplicate counted redemption |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No duplicate counted redemption</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.17 — Analytics ingestion

<b>Control / scenario ID:</b> NONNA-05-017 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Public site sends allowlisted event. Before this operation can begin, the following prerequisite must be established: Privacy policy, event enum, key, route, locale and bounded timestamp. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no customer contact or fingerprint stored. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Validate and dedupe, strip unknown fields, record minimal event only if enabled. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Public site sends allowlisted event |
| Required input and authority | Privacy policy, event enum, key, route, locale and bounded timestamp |
| Normal outcome | No customer contact or fingerprint stored |
| Adverse condition | PII field, spam or duplicate |
| Safe recovery | Reject/drop invalid event; site continues without tracking |
| Evidence retained | Synthetic event fixture and no-PII logs |

### Exception handling and review

The adverse path is specifically pII field, spam or duplicate. The recovery obligation is to reject/drop invalid event; site continues without tracking. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: PII field, spam or duplicate. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture synthetic event fixture and no-PII logs with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No customer contact or fingerprint stored |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No customer contact or fingerprint stored</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.18 — Daily metric upsert

<b>Control / scenario ID:</b> NONNA-05-018 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Manager PUTs daily source totals. Before this operation can begin, the following prerequisite must be established: Authorized capability, ICT date, integer amounts, nullable guest/transaction counts and provenance. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is corrected totals retain audit history. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Guard expected revision; retain previous metric snapshot; validate currency and source. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Manager PUTs daily source totals |
| Required input and authority | Authorized capability, ICT date, integer amounts, nullable guest/transaction counts and provenance |
| Normal outcome | Corrected totals retain audit history |
| Adverse condition | Duplicate import, negative values or missing denominator |
| Safe recovery | 409/422; unknown remains null, no fabricated zero |
| Evidence retained | Source reference, revision and reconciliation |

### Exception handling and review

The adverse path is specifically duplicate import, negative values or missing denominator. The recovery obligation is to 409/422; unknown remains null, no fabricated zero. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Duplicate import, negative values or missing denominator. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture source reference, revision and reconciliation with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Corrected totals retain audit history |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Corrected totals retain audit history</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.19 — Report aggregation

<b>Control / scenario ID:</b> NONNA-05-019 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Manager GETs report. Before this operation can begin, the following prerequisite must be established: Authorized scope, bounded date range, definitions and verified data. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is attribution is not causal incrementality. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Aggregate committed events and metrics, calculate safe denominators, label estimates and CSV exports. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Manager GETs report |
| Required input and authority | Authorized scope, bounded date range, definitions and verified data |
| Normal outcome | Attribution is not causal incrementality |
| Adverse condition | Zero denominator or missing period |
| Safe recovery | Return undefined ratio and completeness flag; sanitize CSV cells |
| Evidence retained | Reconciled totals and export tests |

### Exception handling and review

The adverse path is specifically zero denominator or missing period. The recovery obligation is to return undefined ratio and completeness flag; sanitize CSV cells. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Zero denominator or missing period. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture reconciled totals and export tests with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Attribution is not causal incrementality |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Attribution is not causal incrementality</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.20 — Feedback insert

<b>Control / scenario ID:</b> NONNA-05-020 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Visitor POSTs anonymous form. Before this operation can begin, the following prerequisite must be established: Rating 1–5, approved category, optional bounded comment and notice. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no raw feedback exposed publicly. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Validate, sanitize display, persist minimal record, rate limit and flag moderation. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Visitor POSTs anonymous form |
| Required input and authority | Rating 1–5, approved category, optional bounded comment and notice |
| Normal outcome | No raw feedback exposed publicly |
| Adverse condition | Script or excessive comment, personal data accidentally supplied |
| Safe recovery | Reject or redact/restrict according to policy |
| Evidence retained | Feedback row, moderation and abuse tests |

### Exception handling and review

The adverse path is specifically script or excessive comment, personal data accidentally supplied. The recovery obligation is to reject or redact/restrict according to policy. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Script or excessive comment, personal data accidentally supplied. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture feedback row, moderation and abuse tests with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No raw feedback exposed publicly |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No raw feedback exposed publicly</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.21 — Identity session

<b>Control / scenario ID:</b> NONNA-05-021 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Managed identity callback establishes session. Before this operation can begin, the following prerequisite must be established: Verified issuer, audience, state/nonce, expiry and account assignment. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no client-provided role trusted. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Validate assertion, derive actor, MFA for privilege, rotate session, set secure cookie and audit. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Managed identity callback establishes session |
| Required input and authority | Verified issuer, audience, state/nonce, expiry and account assignment |
| Normal outcome | No client-provided role trusted |
| Adverse condition | Expired or forged assertion, disabled user |
| Safe recovery | 401/403; safe generic error; no session created |
| Evidence retained | Session metadata and identity validation fixture |

### Exception handling and review

The adverse path is specifically expired or forged assertion, disabled user. The recovery obligation is to 401/403; safe generic error; no session created. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Expired or forged assertion, disabled user. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture session metadata and identity validation fixture with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No client-provided role trusted |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No client-provided role trusted</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.22 — Role update

<b>Control / scenario ID:</b> NONNA-05-022 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner changes delegated access. Before this operation can begin, the following prerequisite must be established: Authorized role administrator, target ID, expected revision. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is privilege change applies on next protected action. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Validate capability subset, preserve active owner, revoke affected sessions, audit. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner changes delegated access |
| Required input and authority | Authorized role administrator, target ID, expected revision |
| Normal outcome | Privilege change applies on next protected action |
| Adverse condition | Self escalation or removing final owner |
| Safe recovery | 403/409; no partial update |
| Evidence retained | User revision and session revocation test |

### Exception handling and review

The adverse path is specifically self escalation or removing final owner. The recovery obligation is to 403/409; no partial update. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Self escalation or removing final owner. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture user revision and session revocation test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Privilege change applies on next protected action |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Privilege change applies on next protected action</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.23 — Business settings revision

<b>Control / scenario ID:</b> NONNA-05-023 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner updates approved schedule and flags. Before this operation can begin, the following prerequisite must be established: Settings capability, typed allowlist and expected revision. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no direct infrastructure changes through CMS. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Validate opening exceptions and feature prerequisites; publish current projection and audit. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner updates approved schedule and flags |
| Required input and authority | Settings capability, typed allowlist and expected revision |
| Normal outcome | No direct infrastructure changes through CMS |
| Adverse condition | Invalid hours or enabling unqualified feature |
| Safe recovery | 422/409; preserve last valid configuration |
| Evidence retained | Revision, public settings fixture and flag probe |

### Exception handling and review

The adverse path is specifically invalid hours or enabling unqualified feature. The recovery obligation is to 422/409; preserve last valid configuration. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Invalid hours or enabling unqualified feature. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture revision, public settings fixture and flag probe with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No direct infrastructure changes through CMS |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No direct infrastructure changes through CMS</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.24 — Notification outbox

<b>Control / scenario ID:</b> NONNA-05-024 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Committed business event requests message. Before this operation can begin, the following prerequisite must be established: Unique event ID, approved template, destination reference and provider authorization. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is delivery state separate from confirmed booking. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Persist intent with business transition when integrity requires; lease job, bounded retry, provider result. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Committed business event requests message |
| Required input and authority | Unique event ID, approved template, destination reference and provider authorization |
| Normal outcome | Delivery state separate from confirmed booking |
| Adverse condition | Provider timeout after send or duplicate callback |
| Safe recovery | Reconcile receipt and retry only safely; manual follow-up when uncertain |
| Evidence retained | Outbox and provider-event records |

### Exception handling and review

The adverse path is specifically provider timeout after send or duplicate callback. The recovery obligation is to reconcile receipt and retry only safely; manual follow-up when uncertain. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Provider timeout after send or duplicate callback. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture outbox and provider-event records with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Delivery state separate from confirmed booking |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Delivery state separate from confirmed booking</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.25 — Job lease and aggregation

<b>Control / scenario ID:</b> NONNA-05-025 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Scheduler starts daily job. Before this operation can begin, the following prerequisite must be established: Job period, environment, cursor and valid lease. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no duplicate counts after retry. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Guard unique run key, process bounded batch, commit checkpoint and derived results. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Scheduler starts daily job |
| Required input and authority | Job period, environment, cursor and valid lease |
| Normal outcome | No duplicate counts after retry |
| Adverse condition | Overlapping trigger or partial batch failure |
| Safe recovery | No-op duplicate or resume from durable checkpoint |
| Evidence retained | Job ledger, checkpoint and aggregate test |

### Exception handling and review

The adverse path is specifically overlapping trigger or partial batch failure. The recovery obligation is to no-op duplicate or resume from durable checkpoint. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Overlapping trigger or partial batch failure. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture job ledger, checkpoint and aggregate test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No duplicate counts after retry |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No duplicate counts after retry</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.26 — Audit record

<b>Control / scenario ID:</b> NONNA-05-026 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Protected mutation changes state. Before this operation can begin, the following prerequisite must be established: Actor, entity, action, request ID and timestamp. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no secret or full contact in audit details. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Write redacted audit with consequential mutation, retain prior revision reference. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Protected mutation changes state |
| Required input and authority | Actor, entity, action, request ID and timestamp |
| Normal outcome | No secret or full contact in audit details |
| Adverse condition | Audit write fails or log contains sensitive data |
| Safe recovery | Fail critical operation safely; redact diagnostic output |
| Evidence retained | Audit coverage and transaction failure fixture |

### Exception handling and review

The adverse path is specifically audit write fails or log contains sensitive data. The recovery obligation is to fail critical operation safely; redact diagnostic output. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Audit write fails or log contains sensitive data. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture audit coverage and transaction failure fixture with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No secret or full contact in audit details |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No secret or full contact in audit details</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.27 — Retention and deletion

<b>Control / scenario ID:</b> NONNA-05-027 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Authorized operator executes approved privacy action. Before this operation can begin, the following prerequisite must be established: Verified request and approved purpose-specific retention. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no broad destructive deletion or unauthorized disclosure. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Dry run, scope records and derivative/backup implications, delete or anonymize only authorized data. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Authorized operator executes approved privacy action |
| Required input and authority | Verified request and approved purpose-specific retention |
| Normal outcome | No broad destructive deletion or unauthorized disclosure |
| Adverse condition | Legal hold, unverified requester or dependency conflict |
| Safe recovery | Hold deletion; record reason and approved reconciliation |
| Evidence retained | Retention ledger, deletion test and restore reconciliation |

### Exception handling and review

The adverse path is specifically legal hold, unverified requester or dependency conflict. The recovery obligation is to hold deletion; record reason and approved reconciliation. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Legal hold, unverified requester or dependency conflict. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture retention ledger, deletion test and restore reconciliation with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No broad destructive deletion or unauthorized disclosure |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No broad destructive deletion or unauthorized disclosure</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.28 — Schema migration

<b>Control / scenario ID:</b> NONNA-05-028 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Developer adds D1 table or column. Before this operation can begin, the following prerequisite must be established: Ordered migration, reviewed constraint and exact version. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is old valid records remain intact. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Apply additive schema, seed synthetic test, upgrade prior state and verify row relationships. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Developer adds D1 table or column |
| Required input and authority | Ordered migration, reviewed constraint and exact version |
| Normal outcome | Old valid records remain intact |
| Adverse condition | Applied migration edited or data loss risk |
| Safe recovery | Reject history rewrite; create forward migration, require approval |
| Evidence retained | SQL hashes, schema inventory and restore test |

### Exception handling and review

The adverse path is specifically applied migration edited or data loss risk. The recovery obligation is to reject history rewrite; create forward migration, require approval. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Applied migration edited or data loss risk. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture sQL hashes, schema inventory and restore test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Old valid records remain intact |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Old valid records remain intact</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.29 — Error envelope

<b>Control / scenario ID:</b> NONNA-05-029 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Client receives invalid or failed request. Before this operation can begin, the following prerequisite must be established: Stable error codes and localization catalog. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no sensitive internals in public errors. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Return code, message, requestId and safe fieldErrors; appropriate 4xx/5xx. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Client receives invalid or failed request |
| Required input and authority | Stable error codes and localization catalog |
| Normal outcome | No sensitive internals in public errors |
| Adverse condition | Unexpected stack, SQL or token exposure |
| Safe recovery | Map to generic 500/503, redact logs, preserve correlation |
| Evidence retained | Response snapshots and negative security tests |

### Exception handling and review

The adverse path is specifically unexpected stack, SQL or token exposure. The recovery obligation is to map to generic 500/503, redact logs, preserve correlation. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Unexpected stack, SQL or token exposure. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture response snapshots and negative security tests with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No sensitive internals in public errors |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No sensitive internals in public errors</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 05.30 — Pagination and caching

<b>Control / scenario ID:</b> NONNA-05-030 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Client fetches large list or cached public view. Before this operation can begin, the following prerequisite must be established: Bounded limit, stable sort cursor and route cache policy. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no skipped/duplicated records from unstable pagination. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Return next cursor and immutable revision; protected responses no-store; public keyed by locale. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Client fetches large list or cached public view |
| Required input and authority | Bounded limit, stable sort cursor and route cache policy |
| Normal outcome | No skipped/duplicated records from unstable pagination |
| Adverse condition | Stale cursor or mixed user cache |
| Safe recovery | Reject invalid cursor or reload; invalidate after publication |
| Evidence retained | Page boundary and cache isolation tests |

### Exception handling and review

The adverse path is specifically stale cursor or mixed user cache. The recovery obligation is to reject invalid cursor or reload; invalidate after publication. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Stale cursor or mixed user cache. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture page boundary and cache isolation tests with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No skipped/duplicated records from unstable pagination |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No skipped/duplicated records from unstable pagination</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## Baseline closure and cross-document traceability

| Linked document | Review relationship |
| --- | --- |
| Governance 01 | Frozen version and approval authority |
| PRD 02 | Product scope and priority |
| Architecture 03 | System boundary and ownership |
| Technical 04 | Implementation and release evidence |
| API/Data 05 | Contract and integrity |
| Design 06 | Thai-first experience and accessibility |
| Media 07 | Provenance and rights |
| Security 08 | Access, privacy and trust |
| QA 09 | Qualification, rollback and physical iPad evidence |
| Marketing 10 | Verified campaign and business measures |
| Delivery 11 | Dependencies, gates and owner acceptance |

Any inconsistency between an implementation detail and the approved baseline must be recorded as a separate change proposal, not resolved by modifying the frozen page. Existing and future evidence records are separate from the requirements. No claim of implementation, deployment, legal certification or financial success is made by this specification.
