<b>Document ID:</b> NONNA-SPEC-02 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Product purpose

Thai-first website and digital growth platform for นอนนา คาเฟ่ ขอนแก่น. Convert local discovery into menu views, reservation requests, actual visits and repeat customers; measure contribution to owner-led continuation decision on 31 January 2027. Customer segments (hypotheses): families, couples, working adults, students, visitors, private events. No assumed demographics or verified revenue.

## Requirements and priorities

| ID | Priority | Requirement and acceptance |
| --- | --- | --- |
| PRD-01 | P0 | Public responsive site with current approved facts; Thai default, English reviewed, locale metadata and accessible navigation. |
| PRD-02 | P0 | Menu categories, searchable names, descriptions, photos, THB prices, sold-out state, optional verified dietary/allergen notes; staff changes reflected without deploy. |
| PRD-03 | P0 | Story, experiences, gallery, visit/directions, event/promotions, contact and legal pages; all editable in CMS. |
| PRD-04 | P0 | Reservation request form, date/time/party size, contact and privacy notice; staff confirms/declines; never imply request is confirmed. |
| PRD-05 | P0 | CMS draft/preview/publish, version history, audit log and restore of content revision; role permissions, no terminal needed. |
| PRD-06 | P0 | Media library upload, crop/focal point, alt text per language, rights approval, safe serving, replace without deployment. |
| PRD-07 | P0 | Campaign codes, UTM links, printable QR, calendar, caption drafts and approval; native social publishing fallback. |
| PRD-08 | P0 | First-party analytics, aggregated source attribution, manually entered/imported daily sales, customers, spend and campaign redemption; distinguish estimates and verified results. |
| PRD-09 | P0 | Feedback survey with minimal data; neutral invitations, no incentives conditioned on positive reviews. |
| PRD-10 | P0 | Owner/admin/staff/marketing access, monitoring, backup, rollback, browser-only maintenance and owner handover. |
| PRD-11 | P1 | LINE notification integration if authorised, loyalty opt-in and AI caption/translation drafts. |
| PRD-12 | P1 | QR ordering pilot only after POS and kitchen acceptance; no payment/POS replacement in initial baseline. |

## Journeys

Discovery via Google, Facebook, TikTok, Instagram -> locale-specific landing -> menu/experience -> reservation or directions -> verified arrival or voucher -> optional opt-in return campaign. Staff receives pending request, confirms actual availability, logs attendance/cancellation. Marketing uploads approved media, creates content, obtains approval, publishes and records links/costs. Owner reviews verified sales and contribution.

## Boundaries

No real-time guarantee until concurrency qualification; no unverified events, menus, opening hours, ingredients or facilities; no delivery, payment, inventory or full POS replacement as P0. If PC window ends with incomplete work, keep those features disabled and retain qualified staging. No compulsory customer account.

## Acceptance

Every P0 requirement has an ID-linked test and owner UAT record; no critical defects; mobile and physical iPad Safari workflows verified; published content authorised; real operational staff understand booking and fallback. Business success is not guaranteed. Record actual baseline and owner break-even threshold before judging growth.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded Product requirements and user journeys dossier — baseline completion

<b>Version 0.1.0 — explicitly authorised in-place completion before final freeze.</b> Original content above is preserved. The product is a Thai-first customer discovery and digital marketing platform. English launches after review; German and Simplified Chinese remain unpublished until approved. Core product scope is the existing PRD-01 through PRD-10; PRD-11 and PRD-12 are conditional P1. This catalogue decomposes those existing requirements rather than creating new launch commitments. It defines the experience for visitors, owner, managers, staff and marketing. Audience segments are hypotheses; actual menu, prices, promotions, seating, hours, customer counts and revenue are not established.

<table-of-contents />

## End-to-end operating flow

```mermaid
flowchart TD
    N0[Discover NONNA]
    N1[Explore approved content]
    N2[Request or contact]
    N3[Staff verifies availability]
    N4[Visit and redeem]
    N5[Measure and improve]
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N3 --> N4
    N4 --> N5
```

The diagram is a conceptual operating flow, not proof of deployed infrastructure or owner approval. Each following scenario defines a traceable control and evidence obligation. The system remains quality-first and Thai-first, with iPad-only maintenance and a separate change register after baseline completion.

## Visual overview

<embed source="notion-file-block://4246d0ef-3a02-81c3-83a7-d07a6a877945/f03f33be-1412-4108-873d-447eb43cef17?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-spec-02-visual-v0.1.0.html" />

## 02.01 — Homepage discovery PRD-01

<b>Control / scenario ID:</b> NONNA-02-001 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: First-time Thai visitor from Facebook. Before this operation can begin, the following prerequisite must be established: Approved logo, current venue photo, Thai copy and public route. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is visitor identifies venue and reaches menu or contact without scrolling through decorative intro. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Show immersive but accessible hero, menu and booking/directions actions, atmosphere, story and contact; no forced animation. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | First-time Thai visitor from Facebook |
| Required input and authority | Approved logo, current venue photo, Thai copy and public route |
| Normal outcome | Visitor identifies venue and reaches menu or contact without scrolling through decorative intro |
| Adverse condition | Slow network or hero asset unavailable |
| Safe recovery | Use lightweight still image and semantic text with visible actions |
| Evidence retained | Mobile screenshot, no-JS meaningful content and LCP lab trace |

### Exception handling and review

The adverse path is specifically slow network or hero asset unavailable. The recovery obligation is to use lightweight still image and semantic text with visible actions. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Slow network or hero asset unavailable. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture mobile screenshot, no-JS meaningful content and LCP lab trace with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Visitor identifies venue and reaches menu or contact without scrolling through decorative intro |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Visitor identifies venue and reaches menu or contact without scrolling through decorative intro</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.02 — English discovery PRD-01

<b>Control / scenario ID:</b> NONNA-02-002 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: International visitor opens shared English link. Before this operation can begin, the following prerequisite must be established: Reviewed English copy and locale published. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is language switch persists and correct route remains accessible. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Present equivalent approved content, THB prices, locale switch and canonical metadata. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | International visitor opens shared English link |
| Required input and authority | Reviewed English copy and locale published |
| Normal outcome | Language switch persists and correct route remains accessible |
| Adverse condition | English translation stale or missing |
| Safe recovery | Show explicit approved fallback or hide unpublished content; never silently invent translation |
| Evidence retained | Locale parity test and content approval |

### Exception handling and review

The adverse path is specifically english translation stale or missing. The recovery obligation is to show explicit approved fallback or hide unpublished content; never silently invent translation. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: English translation stale or missing. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture locale parity test and content approval with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Language switch persists and correct route remains accessible |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Language switch persists and correct route remains accessible</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.03 — Future locale PRD-01

<b>Control / scenario ID:</b> NONNA-02-003 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Translator prepares German or Simplified Chinese. Before this operation can begin, the following prerequisite must be established: Locale configured but unpublished. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no incomplete locale discoverable as live site. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Draft independently, preserve Thai source revision, review text and layouts, publish only after approval. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Translator prepares German or Simplified Chinese |
| Required input and authority | Locale configured but unpublished |
| Normal outcome | No incomplete locale discoverable as live site |
| Adverse condition | Incomplete translation or CJK font coverage |
| Safe recovery | Keep locale hidden from navigation and sitemap |
| Evidence retained | Unpublished route test, translation review |

### Exception handling and review

The adverse path is specifically incomplete translation or CJK font coverage. The recovery obligation is to keep locale hidden from navigation and sitemap. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Incomplete translation or CJK font coverage. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture unpublished route test, translation review with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No incomplete locale discoverable as live site |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No incomplete locale discoverable as live site</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.04 — Menu browsing PRD-02

<b>Control / scenario ID:</b> NONNA-02-004 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Family compares meals before visiting. Before this operation can begin, the following prerequisite must be established: Approved categories, dishes, prices and availability. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no invented dishes, price, allergen or serving size. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Search Thai and English names, filter categories, display actual prices, photo and sold-out state. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Family compares meals before visiting |
| Required input and authority | Approved categories, dishes, prices and availability |
| Normal outcome | No invented dishes, price, allergen or serving size |
| Adverse condition | Missing photo or item unavailable |
| Safe recovery | Use neutral placeholder, mark unavailable, preserve verified price |
| Evidence retained | Menu test on phone/iPad, owner sample check |

### Exception handling and review

The adverse path is specifically missing photo or item unavailable. The recovery obligation is to use neutral placeholder, mark unavailable, preserve verified price. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Missing photo or item unavailable. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture menu test on phone/iPad, owner sample check with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No invented dishes, price, allergen or serving size |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No invented dishes, price, allergen or serving size</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.05 — Dietary information PRD-02

<b>Control / scenario ID:</b> NONNA-02-005 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Guest checks allergy or dietary needs. Before this operation can begin, the following prerequisite must be established: Owner-approved verified ingredient/allergen information. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is unverified food safety claims never presented as fact. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Show only reviewed notes and advise contact for uncertainty; translate carefully. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Guest checks allergy or dietary needs |
| Required input and authority | Owner-approved verified ingredient/allergen information |
| Normal outcome | Unverified food safety claims never presented as fact |
| Adverse condition | No verified ingredient information |
| Safe recovery | State unavailable and direct to staff rather than infer |
| Evidence retained | Review sign-off and negative missing-data test |

### Exception handling and review

The adverse path is specifically no verified ingredient information. The recovery obligation is to state unavailable and direct to staff rather than infer. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: No verified ingredient information. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture review sign-off and negative missing-data test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Unverified food safety claims never presented as fact |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Unverified food safety claims never presented as fact</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.06 — Story and brand PRD-03

<b>Control / scenario ID:</b> NONNA-02-006 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Visitor wants to understand restaurant identity. Before this operation can begin, the following prerequisite must be established: Approved business history, photos and tone. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is story reflects actual restaurant and approved facts. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Narrate actual atmosphere, local context and hospitality, no false organic or sourcing claims. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Visitor wants to understand restaurant identity |
| Required input and authority | Approved business history, photos and tone |
| Normal outcome | Story reflects actual restaurant and approved facts |
| Adverse condition | Historical photo differs from current premises |
| Safe recovery | Label historical reference internally, use current approved media |
| Evidence retained | Copy review and asset provenance |

### Exception handling and review

The adverse path is specifically historical photo differs from current premises. The recovery obligation is to label historical reference internally, use current approved media. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Historical photo differs from current premises. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture copy review and asset provenance with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Story reflects actual restaurant and approved facts |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Story reflects actual restaurant and approved facts</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.07 — Experiences PRD-03

<b>Control / scenario ID:</b> NONNA-02-007 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Couple chooses daytime, sunset or evening visit. Before this operation can begin, the following prerequisite must be established: Verified current experience and seating zones. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is experience page inspires visit without fabricating facilities. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Present day-to-night sections, practical details and related menu/booking actions. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Couple chooses daytime, sunset or evening visit |
| Required input and authority | Verified current experience and seating zones |
| Normal outcome | Experience page inspires visit without fabricating facilities |
| Adverse condition | Weather, closure or seasonal change |
| Safe recovery | Use truthful current notice and optional contact; no guarantee of scenery |
| Evidence retained | Content review, locale and visual tests |

### Exception handling and review

The adverse path is specifically weather, closure or seasonal change. The recovery obligation is to use truthful current notice and optional contact; no guarantee of scenery. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Weather, closure or seasonal change. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture content review, locale and visual tests with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Experience page inspires visit without fabricating facilities |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Experience page inspires visit without fabricating facilities</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.08 — Gallery PRD-03

<b>Control / scenario ID:</b> NONNA-02-008 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Customer explores photo opportunities. Before this operation can begin, the following prerequisite must be established: Approved derivatives with captions and consent. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is all gallery images approved and correctly described. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Responsive gallery, accessible lightbox, focal crops, no unapproved images. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Customer explores photo opportunities |
| Required input and authority | Approved derivatives with captions and consent |
| Normal outcome | All gallery images approved and correctly described |
| Adverse condition | Rights revoked or broken image |
| Safe recovery | Remove image from publication and show approved fallback |
| Evidence retained | Asset approval test and keyboard gallery smoke |

### Exception handling and review

The adverse path is specifically rights revoked or broken image. The recovery obligation is to remove image from publication and show approved fallback. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Rights revoked or broken image. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture asset approval test and keyboard gallery smoke with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | All gallery images approved and correctly described |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>All gallery images approved and correctly described</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.09 — Visit and directions PRD-03

<b>Control / scenario ID:</b> NONNA-02-009 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Driver needs exact location and current hours. Before this operation can begin, the following prerequisite must be established: Owner-verified address, map and contact details. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no outdated or guessed address or opening times. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Show operating hours, directions, phone/LINE as authorized, parking only if verified. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Driver needs exact location and current hours |
| Required input and authority | Owner-verified address, map and contact details |
| Normal outcome | No outdated or guessed address or opening times |
| Adverse condition | Temporary closure or wrong map link |
| Safe recovery | Owner CMS updates notice and verified destination; provide fallback |
| Evidence retained | Owner test of direction link and hours |

### Exception handling and review

The adverse path is specifically temporary closure or wrong map link. The recovery obligation is to owner CMS updates notice and verified destination; provide fallback. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Temporary closure or wrong map link. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture owner test of direction link and hours with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No outdated or guessed address or opening times |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No outdated or guessed address or opening times</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.10 — Promotions PRD-03,07

<b>Control / scenario ID:</b> NONNA-02-010 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Local customer sees campaign link. Before this operation can begin, the following prerequisite must be established: Approved offer terms, valid period and campaign ID. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is customer never sees inactive offer as currently redeemable. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Show clear eligibility, expiry, booking or menu action and applicable restrictions. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Local customer sees campaign link |
| Required input and authority | Approved offer terms, valid period and campaign ID |
| Normal outcome | Customer never sees inactive offer as currently redeemable |
| Adverse condition | Offer expired or withdrawn |
| Safe recovery | Mark expired, preserve attribution, redirect only to truthful relevant page |
| Evidence retained | Date boundary, approved offer review |

### Exception handling and review

The adverse path is specifically offer expired or withdrawn. The recovery obligation is to mark expired, preserve attribution, redirect only to truthful relevant page. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Offer expired or withdrawn. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture date boundary, approved offer review with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Customer never sees inactive offer as currently redeemable |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Customer never sees inactive offer as currently redeemable</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.11 — Reservation request PRD-04

<b>Control / scenario ID:</b> NONNA-02-011 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Family requests table from phone. Before this operation can begin, the following prerequisite must be established: Owner-approved hours, party limits, booking policy and staff workflow. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is request is never presented as confirmed. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Choose date/time/party size, minimal contact, notice, submit and receive pending reference. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Family requests table from phone |
| Required input and authority | Owner-approved hours, party limits, booking policy and staff workflow |
| Normal outcome | Request is never presented as confirmed |
| Adverse condition | Network failure or double tap |
| Safe recovery | Preserve safe input, retry with idempotency, show contact fallback |
| Evidence retained | E2E duplicate submit and pending receipt |

### Exception handling and review

The adverse path is specifically network failure or double tap. The recovery obligation is to preserve safe input, retry with idempotency, show contact fallback. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Network failure or double tap. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture e2E duplicate submit and pending receipt with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Request is never presented as confirmed |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Request is never presented as confirmed</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.12 — Staff confirmation PRD-04

<b>Control / scenario ID:</b> NONNA-02-012 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff processes pending request. Before this operation can begin, the following prerequisite must be established: Authenticated staff and real capacity policy. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no double allocation or unsupported guarantee. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Review queue, check date and capacity, confirm or decline with reason, record customer contact attempt. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff processes pending request |
| Required input and authority | Authenticated staff and real capacity policy |
| Normal outcome | No double allocation or unsupported guarantee |
| Adverse condition | Concurrent staff edit or capacity unavailable |
| Safe recovery | Reload authoritative state and leave pending or decline |
| Evidence retained | Concurrency and staff UAT |

### Exception handling and review

The adverse path is specifically concurrent staff edit or capacity unavailable. The recovery obligation is to reload authoritative state and leave pending or decline. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Concurrent staff edit or capacity unavailable. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture concurrency and staff UAT with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No double allocation or unsupported guarantee |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No double allocation or unsupported guarantee</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.13 — Customer status PRD-04

<b>Control / scenario ID:</b> NONNA-02-013 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Guest checks request status. Before this operation can begin, the following prerequisite must be established: Opaque limited status token or approved contact channel. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no other guest or internal information exposed. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Show pending/confirmed/declined/cancelled and clear next step in correct locale. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Guest checks request status |
| Required input and authority | Opaque limited status token or approved contact channel |
| Normal outcome | No other guest or internal information exposed |
| Adverse condition | Token expired or lost |
| Safe recovery | Generic not-found and approved contact route |
| Evidence retained | Access boundary and expired-token test |

### Exception handling and review

The adverse path is specifically token expired or lost. The recovery obligation is to generic not-found and approved contact route. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Token expired or lost. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture access boundary and expired-token test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No other guest or internal information exposed |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No other guest or internal information exposed</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.14 — Arrival and no-show PRD-04,08

<b>Control / scenario ID:</b> NONNA-02-014 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff records actual visit. Before this operation can begin, the following prerequisite must be established: Confirmed booking and staff authorization. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is arrival is distinct from reservation confirmation. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Mark arrived, count actual guests and optionally link transaction; record no-show only after policy. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff records actual visit |
| Required input and authority | Confirmed booking and staff authorization |
| Normal outcome | Arrival is distinct from reservation confirmation |
| Adverse condition | Wrong party or duplicate action |
| Safe recovery | Authorized correction with reason, original event retained |
| Evidence retained | State and reconciliation test |

### Exception handling and review

The adverse path is specifically wrong party or duplicate action. The recovery obligation is to authorized correction with reason, original event retained. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Wrong party or duplicate action. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture state and reconciliation test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Arrival is distinct from reservation confirmation |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Arrival is distinct from reservation confirmation</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.15 — CMS authoring PRD-05

<b>Control / scenario ID:</b> NONNA-02-015 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Marketing edits Thai homepage on iPad. Before this operation can begin, the following prerequisite must be established: Named account, draft rights and approved content blocks. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no source code or terminal needed for routine updates. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Draft, preview, save revision, request review, publish by authorized reviewer. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Marketing edits Thai homepage on iPad |
| Required input and authority | Named account, draft rights and approved content blocks |
| Normal outcome | No source code or terminal needed for routine updates |
| Adverse condition | Stale edit or Safari loses connection |
| Safe recovery | Show unsaved/conflict status and recover safe draft |
| Evidence retained | Physical iPad draft and publish test |

### Exception handling and review

The adverse path is specifically stale edit or Safari loses connection. The recovery obligation is to show unsaved/conflict status and recover safe draft. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Stale edit or Safari loses connection. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture physical iPad draft and publish test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No source code or terminal needed for routine updates |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No source code or terminal needed for routine updates</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.16 — CMS business settings PRD-05,10

<b>Control / scenario ID:</b> NONNA-02-016 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Manager updates holiday hours or stops bookings. Before this operation can begin, the following prerequisite must be established: Delegated settings permission and owner-approved values. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is changes propagate without deploy. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Edit schedule and notice, validate, preview, publish, emergency disable flag. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Manager updates holiday hours or stops bookings |
| Required input and authority | Delegated settings permission and owner-approved values |
| Normal outcome | Changes propagate without deploy |
| Adverse condition | Invalid schedule or incomplete feature |
| Safe recovery | Keep last valid settings and show fallback contact |
| Evidence retained | Revision conflict, disabled booking and public cache test |

### Exception handling and review

The adverse path is specifically invalid schedule or incomplete feature. The recovery obligation is to keep last valid settings and show fallback contact. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Invalid schedule or incomplete feature. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture revision conflict, disabled booking and public cache test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Changes propagate without deploy |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Changes propagate without deploy</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.17 — Content history PRD-05

<b>Control / scenario ID:</b> NONNA-02-017 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner restores previous approved page. Before this operation can begin, the following prerequisite must be established: Prior immutable content revision and rights still valid. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is previous valid content restored without rewriting history. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Compare revisions, choose rollback, record actor and reason, revalidate media. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner restores previous approved page |
| Required input and authority | Prior immutable content revision and rights still valid |
| Normal outcome | Previous valid content restored without rewriting history |
| Adverse condition | Old page includes revoked image or invalid offer |
| Safe recovery | Block restore until safe replacement approved |
| Evidence retained | Rollback audit and rights check |

### Exception handling and review

The adverse path is specifically old page includes revoked image or invalid offer. The recovery obligation is to block restore until safe replacement approved. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Old page includes revoked image or invalid offer. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture rollback audit and rights check with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Previous valid content restored without rewriting history |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Previous valid content restored without rewriting history</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.18 — Media ingestion PRD-06

<b>Control / scenario ID:</b> NONNA-02-018 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Creator imports social photos from iPad. Before this operation can begin, the following prerequisite must be established: Original file, provenance and usage permission status. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is unknown-rights asset cannot appear publicly. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Upload to private library, classify, add alt text and focal point, request approval. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Creator imports social photos from iPad |
| Required input and authority | Original file, provenance and usage permission status |
| Normal outcome | Unknown-rights asset cannot appear publicly |
| Adverse condition | Interrupted file transfer or unknown license |
| Safe recovery | Retry safely; keep asset private and show review state |
| Evidence retained | Files/Photos test and private access test |

### Exception handling and review

The adverse path is specifically interrupted file transfer or unknown license. The recovery obligation is to retry safely; keep asset private and show review state. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Interrupted file transfer or unknown license. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture files/Photos test and private access test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Unknown-rights asset cannot appear publicly |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Unknown-rights asset cannot appear publicly</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.19 — Media placement PRD-06

<b>Control / scenario ID:</b> NONNA-02-019 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Designer selects hero image. Before this operation can begin, the following prerequisite must be established: Reviewed photo and optimized derivatives. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no altered factual representation of venue. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Choose locale caption, desktop and mobile crop, preview, publish with rights gate. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Designer selects hero image |
| Required input and authority | Reviewed photo and optimized derivatives |
| Normal outcome | No altered factual representation of venue |
| Adverse condition | Bad crop or large source file |
| Safe recovery | Select approved derivative or safe fallback; preserve original |
| Evidence retained | Visual fidelity, dimensions and mobile performance test |

### Exception handling and review

The adverse path is specifically bad crop or large source file. The recovery obligation is to select approved derivative or safe fallback; preserve original. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Bad crop or large source file. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture visual fidelity, dimensions and mobile performance test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No altered factual representation of venue |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No altered factual representation of venue</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.20 — Campaign planner PRD-07

<b>Control / scenario ID:</b> NONNA-02-020 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Marketing schedules seasonal promotion. Before this operation can begin, the following prerequisite must be established: Owner-approved terms and asset permissions. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is campaign traceable without unauthorized auto-posting. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Create campaign ID, UTM link, QR, content calendar and draft captions. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Marketing schedules seasonal promotion |
| Required input and authority | Owner-approved terms and asset permissions |
| Normal outcome | Campaign traceable without unauthorized auto-posting |
| Adverse condition | Platform publish API unavailable |
| Safe recovery | Export ready-to-post materials and use native app; record permalink |
| Evidence retained | QR scan, campaign approval and native handoff |

### Exception handling and review

The adverse path is specifically platform publish API unavailable. The recovery obligation is to export ready-to-post materials and use native app; record permalink. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Platform publish API unavailable. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture qR scan, campaign approval and native handoff with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Campaign traceable without unauthorized auto-posting |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Campaign traceable without unauthorized auto-posting</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.21 — Campaign redemption PRD-07,08

<b>Control / scenario ID:</b> NONNA-02-021 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Staff verifies visitor voucher. Before this operation can begin, the following prerequisite must be established: Approved active campaign, valid code and usage rules. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no duplicate redemption or manufactured visit. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Scan or enter code, verify validity, record one redemption and actual visit if known. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Staff verifies visitor voucher |
| Required input and authority | Approved active campaign, valid code and usage rules |
| Normal outcome | No duplicate redemption or manufactured visit |
| Adverse condition | Code expired, reused or malformed |
| Safe recovery | Reject clearly or return prior idempotent receipt |
| Evidence retained | Concurrent and expired redemption tests |

### Exception handling and review

The adverse path is specifically code expired, reused or malformed. The recovery obligation is to reject clearly or return prior idempotent receipt. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Code expired, reused or malformed. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture concurrent and expired redemption tests with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No duplicate redemption or manufactured visit |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No duplicate redemption or manufactured visit</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.22 — Analytics consent PRD-08

<b>Control / scenario ID:</b> NONNA-02-022 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Visitor browses without consenting optional tracking. Before this operation can begin, the following prerequisite must be established: Approved analytics policy and minimal event schema. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no unnecessary identifier or blocking tracking. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Collect only permitted anonymous/aggregate data; honor disable or opt-out. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Visitor browses without consenting optional tracking |
| Required input and authority | Approved analytics policy and minimal event schema |
| Normal outcome | No unnecessary identifier or blocking tracking |
| Adverse condition | Tracking endpoint unavailable or bot spam |
| Safe recovery | Website and booking continue unaffected; drop invalid events |
| Evidence retained | No-PII payload test, disabled collection smoke |

### Exception handling and review

The adverse path is specifically tracking endpoint unavailable or bot spam. The recovery obligation is to website and booking continue unaffected; drop invalid events. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Tracking endpoint unavailable or bot spam. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture no-PII payload test, disabled collection smoke with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No unnecessary identifier or blocking tracking |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No unnecessary identifier or blocking tracking</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.23 — Daily metrics PRD-08

<b>Control / scenario ID:</b> NONNA-02-023 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Manager enters authorized POS totals. Before this operation can begin, the following prerequisite must be established: Actual source records and date definitions. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is report distinguishes verified figures from estimates. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Record revenue, guests, transactions, marketing cost, provenance and correction history. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Manager enters authorized POS totals |
| Required input and authority | Actual source records and date definitions |
| Normal outcome | Report distinguishes verified figures from estimates |
| Adverse condition | Guest count unknown or duplicate source import |
| Safe recovery | Keep null, not zero; flag missing denominator and reconcile |
| Evidence retained | Roundtrip, duplicate import and audit test |

### Exception handling and review

The adverse path is specifically guest count unknown or duplicate source import. The recovery obligation is to keep null, not zero; flag missing denominator and reconcile. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Guest count unknown or duplicate source import. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture roundtrip, duplicate import and audit test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Report distinguishes verified figures from estimates |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Report distinguishes verified figures from estimates</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.24 — Weekly report PRD-08

<b>Control / scenario ID:</b> NONNA-02-024 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner reviews digital marketing performance. Before this operation can begin, the following prerequisite must be established: Approved date range, sources and verified counts. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is owner can identify real evidence and uncertainty. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Show reach, visits, bookings, arrivals, revenue, cost and attribution definitions. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner reviews digital marketing performance |
| Required input and authority | Approved date range, sources and verified counts |
| Normal outcome | Owner can identify real evidence and uncertainty |
| Adverse condition | Missing data or holiday season confound |
| Safe recovery | Label gaps and comparison limits; no causal claim |
| Evidence retained | Report reconciliation and export test |

### Exception handling and review

The adverse path is specifically missing data or holiday season confound. The recovery obligation is to label gaps and comparison limits; no causal claim. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Missing data or holiday season confound. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture report reconciliation and export test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Owner can identify real evidence and uncertainty |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Owner can identify real evidence and uncertainty</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.25 — Feedback PRD-09

<b>Control / scenario ID:</b> NONNA-02-025 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Guest gives anonymous dining feedback. Before this operation can begin, the following prerequisite must be established: Approved survey and privacy notice. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no rewards conditional on positive feedback. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Short neutral form with rating/category, optional comment, acknowledgement. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Guest gives anonymous dining feedback |
| Required input and authority | Approved survey and privacy notice |
| Normal outcome | No rewards conditional on positive feedback |
| Adverse condition | Spam or comment contains personal data |
| Safe recovery | Rate limit and moderation; never expose raw comment publicly |
| Evidence retained | Anonymous form and role boundary test |

### Exception handling and review

The adverse path is specifically spam or comment contains personal data. The recovery obligation is to rate limit and moderation; never expose raw comment publicly. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Spam or comment contains personal data. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture anonymous form and role boundary test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No rewards conditional on positive feedback |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No rewards conditional on positive feedback</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.26 — Account roles PRD-10

<b>Control / scenario ID:</b> NONNA-02-026 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner invites manager, marketing and staff. Before this operation can begin, the following prerequisite must be established: Approved named users and role matrix. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is marketing never sees protected booking contacts. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Delegate narrow capabilities, MFA for privileged access, revoke on departure. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner invites manager, marketing and staff |
| Required input and authority | Approved named users and role matrix |
| Normal outcome | Marketing never sees protected booking contacts |
| Adverse condition | Wrong role or last owner lockout |
| Safe recovery | Deny escalation and preserve recovery path |
| Evidence retained | Role matrix and real device recovery test |

### Exception handling and review

The adverse path is specifically wrong role or last owner lockout. The recovery obligation is to deny escalation and preserve recovery path. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Wrong role or last owner lockout. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture role matrix and real device recovery test with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Marketing never sees protected booking contacts |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Marketing never sees protected booking contacts</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.27 — Health and maintenance PRD-10

<b>Control / scenario ID:</b> NONNA-02-027 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Maintainer notices issue from iPad. Before this operation can begin, the following prerequisite must be established: Monitoring and documented browser recovery. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no essential operational task relies on PC. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Inspect health, disable optional feature, review CI/staging and escalate approved rollback. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Maintainer notices issue from iPad |
| Required input and authority | Monitoring and documented browser recovery |
| Normal outcome | No essential operational task relies on PC |
| Adverse condition | Cloud coding unavailable or database recovery needed |
| Safe recovery | Use dashboard/manual fallback and owner-approved isolated restore procedure |
| Evidence retained | PC-off acceptance and restore drill |

### Exception handling and review

The adverse path is specifically cloud coding unavailable or database recovery needed. The recovery obligation is to use dashboard/manual fallback and owner-approved isolated restore procedure. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Cloud coding unavailable or database recovery needed. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture pC-off acceptance and restore drill with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No essential operational task relies on PC |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No essential operational task relies on PC</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.28 — LINE and AI P1 PRD-11

<b>Control / scenario ID:</b> NONNA-02-028 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner considers notification or caption assistant. Before this operation can begin, the following prerequisite must be established: Authorised account, reviewed templates and privacy/usage limits. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no auto marketing or unreviewed publication. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Draft translations/captions, optional verified notification, opt-in retention; human approval. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner considers notification or caption assistant |
| Required input and authority | Authorised account, reviewed templates and privacy/usage limits |
| Normal outcome | No auto marketing or unreviewed publication |
| Adverse condition | Token revoked or AI produces unsupported claim |
| Safe recovery | Native manual fallback, reject inaccurate draft, disable feature |
| Evidence retained | Provider sandbox and review evidence |

### Exception handling and review

The adverse path is specifically token revoked or AI produces unsupported claim. The recovery obligation is to native manual fallback, reject inaccurate draft, disable feature. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Token revoked or AI produces unsupported claim. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture provider sandbox and review evidence with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No auto marketing or unreviewed publication |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No auto marketing or unreviewed publication</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.29 — Ordering pilot P1 PRD-12

<b>Control / scenario ID:</b> NONNA-02-029 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner tests one seating zone QR orders. Before this operation can begin, the following prerequisite must be established: Approved POS/kitchen workflow and pilot scope. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no payment/POS replacement or unsafe launch under baseline. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Show verified menu and request/order state, staff confirms, manual ordering remains. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner tests one seating zone QR orders |
| Required input and authority | Approved POS/kitchen workflow and pilot scope |
| Normal outcome | No payment/POS replacement or unsafe launch under baseline |
| Adverse condition | Duplicate order, sold-out item or kitchen outage |
| Safe recovery | Disable pilot and reconcile accepted orders; staff handles manually |
| Evidence retained | Pilot idempotency and staff acceptance |

### Exception handling and review

The adverse path is specifically duplicate order, sold-out item or kitchen outage. The recovery obligation is to disable pilot and reconcile accepted orders; staff handles manually. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Duplicate order, sold-out item or kitchen outage. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture pilot idempotency and staff acceptance with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No payment/POS replacement or unsafe launch under baseline |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No payment/POS replacement or unsafe launch under baseline</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 02.30 — January decision PRD-08,10

<b>Control / scenario ID:</b> NONNA-02-030 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner evaluates continuation. Before this operation can begin, the following prerequisite must be established: November baseline, holiday comparison, real costs and verified visits. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is platform supports decision but does not decide whether café closes. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Review actual outcomes, contribution assumptions, missing data and options; record owner decision. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner evaluates continuation |
| Required input and authority | November baseline, holiday comparison, real costs and verified visits |
| Normal outcome | Platform supports decision but does not decide whether café closes |
| Adverse condition | Social views mistaken for revenue or incrementality |
| Safe recovery | Reconcile with POS and compare like periods; explain uncertainty |
| Evidence retained | Business review and source register |

### Exception handling and review

The adverse path is specifically social views mistaken for revenue or incrementality. The recovery obligation is to reconcile with POS and compare like periods; explain uncertainty. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Social views mistaken for revenue or incrementality. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture business review and source register with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Platform supports decision but does not decide whether café closes |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Platform supports decision but does not decide whether café closes</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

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
