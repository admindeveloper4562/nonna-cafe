<b>Document ID:</b> NONNA-SPEC-01 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Authority and scope

GOV-001: Original frozen specification baseline is 0.1.0. No agent or maintainer may edit, delete, overwrite or replace it after publication. A change request records ID, baseline reference, affected requirement IDs, rationale, alternatives, security/data/UX impact, tests, migration, owner approval and effective release. An approved new snapshot is a separate immutable page/file; unapproved requests do not modify obligations.<br />GOV-002: Every maintained document, schema contract, API contract, design system and code release uses three numeric components (MAJOR.MINOR.PATCH, no zero padding). Major denotes stable release or breaking contract; minor denotes compatible update; patch denotes compatible correction. Initial development 0.x; 1.0.0 requires full stable release acceptance. Document versions are independent of application versions; release manifest maps document IDs/versions to exact hashes and code SHA. No version reuse, mutable release tags or history rewriting.<br />GOV-003: Freeze original Notion pages by policy; owner may additionally restrict edit permissions and lock pages manually. Mirror approved documents as Markdown in Git; generate SHA-256 manifest, protected release tags and automated baseline diff checks. Record changes in append-only CHANGELOG and ADR files. No secret values or personal customer data in Notion/Git.

## Workflow

- Branch feature/\<ticket>, fix/\<ticket>; PR into develop, staging qualification, approved release to main. Exact SHA, review, checks, evidence, owner decision; no automatic production publication.
- Use conventional commits, version manifest, migration inventory, feature flags, dependency lockfile, reproducible builds. Every deployable release has unique version and immutable artifact; development commits carry SHA plus declared target version.
- Change request template: CR-ID, date, proposed version, affected documents/requirements, reason, compatibility, acceptance tests, rollback, approver, status. No backdating; approved decisions append records only.
- Code/document version examples: 0.1.0 initial baseline, 0.1.1 compatible correction, 0.2.0 update, 1.0.0 first stable release, 2.0.0 incompatible major release.

## Roles and acceptance

Project sponsor/user approves scope and technical decisions; restaurant owner controls business facts, branding, production authorisation and spending; developer implements and operates; reviewers verify evidence. Actual named owners to be confirmed. No owner approval implied by this specification.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded Governance and configuration management dossier — baseline completion

<b>Version 0.1.0 — explicitly authorised in-place completion before final freeze.</b> Original content above is preserved. This expansion defines decision rights, immutable specification handling, release identity, change and exception control. It does not confer restaurant owner approval, create actual GitHub protections or lock Notion pages. The original v0.1.0 pages remain the source of truth. The only authorized in-place completion is the user's present request; after completion, preserve original baseline snapshots permanently. Major, minor and patch semantics apply to each document and every code release; individual development commits also retain their SHA and declared version. No version may identify two different published artifacts.

<table-of-contents />

## End-to-end operating flow

```mermaid
flowchart TD
    N0[Proposed change]
    N1[Impact and compatibility review]
    N2[Explicit approval]
    N3[Versioned implementation]
    N4[Qualified immutable release]
    N5[Evidence archive]
    N0 --> N1
    N1 --> N2
    N2 --> N3
    N3 --> N4
    N4 --> N5
```

The diagram is a conceptual operating flow, not proof of deployed infrastructure or owner approval. Each following scenario defines a traceable control and evidence obligation. The system remains quality-first and Thai-first, with iPad-only maintenance and a separate change register after baseline completion.

## Visual overview

<embed source="notion-file-block://4246d0ef-3a02-815b-910a-ec007adde059/6793f3c9-a180-43d6-a916-5564761aa6f3?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-spec-01-visual-v0.1.0.html" />

## 01.01 — Baseline capture

<b>Control / scenario ID:</b> NONNA-01-001 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Project sponsor finalizes specification set. Before this operation can begin, the following prerequisite must be established: All eleven v0.1.0 pages complete and reviewed for contradictions. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is a second export normalized by documented rules yields identical digests. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Export canonical Markdown, record document ID, version, page URL, hash, date and approver in immutable manifest. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Project sponsor finalizes specification set |
| Required input and authority | All eleven v0.1.0 pages complete and reviewed for contradictions |
| Normal outcome | A second export normalized by documented rules yields identical digests |
| Adverse condition | Page was edited during export or attachments cannot be exported |
| Safe recovery | Stop capture, compare readback, reconcile with explicit sponsor before freezing |
| Evidence retained | Exact export bytes, SHA-256 digests, manifest, page-lock evidence |

### Exception handling and review

The adverse path is specifically page was edited during export or attachments cannot be exported. The recovery obligation is to stop capture, compare readback, reconcile with explicit sponsor before freezing. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Page was edited during export or attachments cannot be exported. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture exact export bytes, SHA-256 digests, manifest, page-lock evidence with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | A second export normalized by documented rules yields identical digests |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>A second export normalized by documented rules yields identical digests</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.02 — Notion freeze

<b>Control / scenario ID:</b> NONNA-01-002 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Authorized workspace owner restricts editing. Before this operation can begin, the following prerequisite must be established: Completed baseline and separate change register. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is attempted ordinary editor modification fails or is detected before release. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Lock pages where supported, restrict ordinary editor access, preserve owner recovery, keep navigation mutable only. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Authorized workspace owner restricts editing |
| Required input and authority | Completed baseline and separate change register |
| Normal outcome | Attempted ordinary editor modification fails or is detected before release |
| Adverse condition | Owner retains edit capability or lock cannot be enforced |
| Safe recovery | Treat lock as advisory and use Git integrity verification and access review |
| Evidence retained | Permission screenshots and integrity check result |

### Exception handling and review

The adverse path is specifically owner retains edit capability or lock cannot be enforced. The recovery obligation is to treat lock as advisory and use Git integrity verification and access review. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Owner retains edit capability or lock cannot be enforced. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture permission screenshots and integrity check result with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Attempted ordinary editor modification fails or is detected before release |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Attempted ordinary editor modification fails or is detected before release</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.03 — Document identity

<b>Control / scenario ID:</b> NONNA-01-003 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Maintainer introduces a document. Before this operation can begin, the following prerequisite must be established: Unique ID allocation and purpose defined. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no ambiguous document identity or mutable historical version. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Assign stable document ID, independent SemVer, title, baseline relation, author role, date and status; register path and digest. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Maintainer introduces a document |
| Required input and authority | Unique ID allocation and purpose defined |
| Normal outcome | No ambiguous document identity or mutable historical version |
| Adverse condition | Duplicate ID or version associated with different content |
| Safe recovery | Reject publication and allocate a new identifier or approved version |
| Evidence retained | Manifest diff and document registry |

### Exception handling and review

The adverse path is specifically duplicate ID or version associated with different content. The recovery obligation is to reject publication and allocate a new identifier or approved version. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Duplicate ID or version associated with different content. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture manifest diff and document registry with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No ambiguous document identity or mutable historical version |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No ambiguous document identity or mutable historical version</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.04 — Semantic patch

<b>Control / scenario ID:</b> NONNA-01-004 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Maintainer fixes compatible defect. Before this operation can begin, the following prerequisite must be established: Existing approved version and defect evidence. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is existing valid callers remain compatible and no frozen source modified. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Bump PATCH, retain major and minor, append changelog, link original issue and qualification; document correction separately. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Maintainer fixes compatible defect |
| Required input and authority | Existing approved version and defect evidence |
| Normal outcome | Existing valid callers remain compatible and no frozen source modified |
| Adverse condition | Fix unexpectedly changes API or requirements |
| Safe recovery | Escalate compatibility classification; no silent patch redefinition |
| Evidence retained | Before/after contract tests and version diff |

### Exception handling and review

The adverse path is specifically fix unexpectedly changes API or requirements. The recovery obligation is to escalate compatibility classification; no silent patch redefinition. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Fix unexpectedly changes API or requirements. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture before/after contract tests and version diff with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Existing valid callers remain compatible and no frozen source modified |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Existing valid callers remain compatible and no frozen source modified</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.05 — Semantic minor

<b>Control / scenario ID:</b> NONNA-01-005 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Sponsor approves compatible capability. Before this operation can begin, the following prerequisite must be established: Change request with compatibility review. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is existing accepted workflows work unchanged unless expressly superseded. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Bump MINOR, reset PATCH, record feature flag and new acceptance criteria; preserve old callers. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Sponsor approves compatible capability |
| Required input and authority | Change request with compatibility review |
| Normal outcome | Existing accepted workflows work unchanged unless expressly superseded |
| Adverse condition | New feature breaks old client or permissions |
| Safe recovery | Redesign compatibility or classify major with migration plan |
| Evidence retained | Approved CR, compatibility evidence and release manifest |

### Exception handling and review

The adverse path is specifically new feature breaks old client or permissions. The recovery obligation is to redesign compatibility or classify major with migration plan. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: New feature breaks old client or permissions. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture approved CR, compatibility evidence and release manifest with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Existing accepted workflows work unchanged unless expressly superseded |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Existing accepted workflows work unchanged unless expressly superseded</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.06 — Major release

<b>Control / scenario ID:</b> NONNA-01-006 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Sponsor plans stable or breaking release. Before this operation can begin, the following prerequisite must be established: Complete release goals, risks and migration strategy. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no stable label before actual required gates. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Bump MAJOR, reset minor and patch; first stable 1.0.0 only after full acceptance. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Sponsor plans stable or breaking release |
| Required input and authority | Complete release goals, risks and migration strategy |
| Normal outcome | No stable label before actual required gates |
| Adverse condition | Major label used solely for deadline or marketing |
| Safe recovery | Hold release; distinguish prerelease candidate from stable qualification |
| Evidence retained | Owner UAT, release record and migration/rollback evidence |

### Exception handling and review

The adverse path is specifically major label used solely for deadline or marketing. The recovery obligation is to hold release; distinguish prerelease candidate from stable qualification. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Major label used solely for deadline or marketing. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture owner UAT, release record and migration/rollback evidence with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No stable label before actual required gates |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No stable label before actual required gates</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.07 — Code commit identity

<b>Control / scenario ID:</b> NONNA-01-007 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Developer creates focused commit. Before this operation can begin, the following prerequisite must be established: Target version, work ticket and clean branch. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is candidate can be reproduced from repository and lockfile. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Conventional commit, exact Git SHA, linked requirement and tests; do not equate commit with production release. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Developer creates focused commit |
| Required input and authority | Target version, work ticket and clean branch |
| Normal outcome | Candidate can be reproduced from repository and lockfile |
| Adverse condition | Untracked changes or generated files differ from candidate |
| Safe recovery | Rebuild from clean checkout and document SHA |
| Evidence retained | Diff, CI run, commit metadata |

### Exception handling and review

The adverse path is specifically untracked changes or generated files differ from candidate. The recovery obligation is to rebuild from clean checkout and document SHA. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Untracked changes or generated files differ from candidate. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture diff, CI run, commit metadata with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Candidate can be reproduced from repository and lockfile |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Candidate can be reproduced from repository and lockfile</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.08 — Change request intake

<b>Control / scenario ID:</b> NONNA-01-008 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Stakeholder proposes requirement change. Before this operation can begin, the following prerequisite must be established: Original specification remains available. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is original baseline untouched and decision unambiguous. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Assign CR-ID and standalone version, describe baseline clauses, rationale, alternatives, cost, security, tests and effective release. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Stakeholder proposes requirement change |
| Required input and authority | Original specification remains available |
| Normal outcome | Original baseline untouched and decision unambiguous |
| Adverse condition | Unapproved request presented as new requirement |
| Safe recovery | Mark proposed and exclude from implementation obligations |
| Evidence retained | Request record, explicit approval or rejection |

### Exception handling and review

The adverse path is specifically unapproved request presented as new requirement. The recovery obligation is to mark proposed and exclude from implementation obligations. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Unapproved request presented as new requirement. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture request record, explicit approval or rejection with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Original baseline untouched and decision unambiguous |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Original baseline untouched and decision unambiguous</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.09 — Approval scope

<b>Control / scenario ID:</b> NONNA-01-009 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner or sponsor approves a change. Before this operation can begin, the following prerequisite must be established: Named authority and exact proposal revision. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no approval extends to unrelated deployment, spending or data access. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Record what is approved, limitations, date, approver role and affected release; separate business from engineering authority. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner or sponsor approves a change |
| Required input and authority | Named authority and exact proposal revision |
| Normal outcome | No approval extends to unrelated deployment, spending or data access |
| Adverse condition | Approval vague or from unauthorized person |
| Safe recovery | Ask owner for precise authority before mutation; hold blocked action |
| Evidence retained | Decision record and linked candidate/version |

### Exception handling and review

The adverse path is specifically approval vague or from unauthorized person. The recovery obligation is to ask owner for precise authority before mutation; hold blocked action. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Approval vague or from unauthorized person. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture decision record and linked candidate/version with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No approval extends to unrelated deployment, spending or data access |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No approval extends to unrelated deployment, spending or data access</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.10 — Decision record

<b>Control / scenario ID:</b> NONNA-01-010 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Architect selects an implementation approach. Before this operation can begin, the following prerequisite must be established: Options, requirements, constraints and tradeoffs identified. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is future maintainer can reconstruct rationale without chat history. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Create ADR ID, status, date, alternatives, chosen option, consequences, review trigger and links. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Architect selects an implementation approach |
| Required input and authority | Options, requirements, constraints and tradeoffs identified |
| Normal outcome | Future maintainer can reconstruct rationale without chat history |
| Adverse condition | Decision contradicts frozen PRD or implies unsupported provider capabilities |
| Safe recovery | Create CR if requirement changes; validate official documentation and test |
| Evidence retained | ADR and evidence links |

### Exception handling and review

The adverse path is specifically decision contradicts frozen PRD or implies unsupported provider capabilities. The recovery obligation is to create CR if requirement changes; validate official documentation and test. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Decision contradicts frozen PRD or implies unsupported provider capabilities. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture aDR and evidence links with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Future maintainer can reconstruct rationale without chat history |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Future maintainer can reconstruct rationale without chat history</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.11 — Requirements traceability

<b>Control / scenario ID:</b> NONNA-01-011 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Reviewer maps feature to baseline. Before this operation can begin, the following prerequisite must be established: PRD and relevant architecture/security/QA IDs known. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is each released P0 feature has requirement and evidence references. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Record requirement -> task -> PR -> tests -> evidence -> release version. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Reviewer maps feature to baseline |
| Required input and authority | PRD and relevant architecture/security/QA IDs known |
| Normal outcome | Each released P0 feature has requirement and evidence references |
| Adverse condition | Orphan feature or tests without requirement mapping |
| Safe recovery | Clarify scope, defer unrelated work, register missing evidence |
| Evidence retained | Traceability matrix and failed orphan check |

### Exception handling and review

The adverse path is specifically orphan feature or tests without requirement mapping. The recovery obligation is to clarify scope, defer unrelated work, register missing evidence. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Orphan feature or tests without requirement mapping. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture traceability matrix and failed orphan check with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Each released P0 feature has requirement and evidence references |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Each released P0 feature has requirement and evidence references</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.12 — Branch lifecycle

<b>Control / scenario ID:</b> NONNA-01-012 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Developer starts feature or repair. Before this operation can begin, the following prerequisite must be established: Clean develop baseline and ticket. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no direct production development or destructive history rewrite. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Create short-lived branch; rebase or merge carefully; PR review; retain necessary tags, retire merged branch safely. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Developer starts feature or repair |
| Required input and authority | Clean develop baseline and ticket |
| Normal outcome | No direct production development or destructive history rewrite |
| Adverse condition | Parallel agents conflict on migration or shared contract |
| Safe recovery | Coordinate ownership, stop overlapping edits, reconcile in reviewed PR |
| Evidence retained | Branch history, PR and migration list |

### Exception handling and review

The adverse path is specifically parallel agents conflict on migration or shared contract. The recovery obligation is to coordinate ownership, stop overlapping edits, reconcile in reviewed PR. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Parallel agents conflict on migration or shared contract. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture branch history, PR and migration list with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No direct production development or destructive history rewrite |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No direct production development or destructive history rewrite</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.13 — Review discipline

<b>Control / scenario ID:</b> NONNA-01-013 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Reviewer receives PR. Before this operation can begin, the following prerequisite must be established: Diff scoped and exact candidate known. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is critical and high blockers resolved or feature disabled. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Inspect caller contracts, data/security, UI impact, migrations, docs, tests and dependency changes; record findings. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Reviewer receives PR |
| Required input and authority | Diff scoped and exact candidate known |
| Normal outcome | Critical and high blockers resolved or feature disabled |
| Adverse condition | Review only checks superficial green indicators |
| Safe recovery | Reject incomplete review; remediate findings and rerun affected tests |
| Evidence retained | Review comments and resolution evidence |

### Exception handling and review

The adverse path is specifically review only checks superficial green indicators. The recovery obligation is to reject incomplete review; remediate findings and rerun affected tests. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Review only checks superficial green indicators. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture review comments and resolution evidence with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Critical and high blockers resolved or feature disabled |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Critical and high blockers resolved or feature disabled</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.14 — CI gate ownership

<b>Control / scenario ID:</b> NONNA-01-014 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Maintainer configures workflow. Before this operation can begin, the following prerequisite must be established: Version manifest and test catalog established. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is a failing required test cannot qualify candidate. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Require lint, typecheck, build, secret scan, unit/integration and baseline integrity; pin actions and dependencies. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Maintainer configures workflow |
| Required input and authority | Version manifest and test catalog established |
| Normal outcome | A failing required test cannot qualify candidate |
| Adverse condition | Runner unavailable or test flaky |
| Safe recovery | Investigate; rerun with evidence; never remove required gate for deadline |
| Evidence retained | Workflow logs, required-check configuration |

### Exception handling and review

The adverse path is specifically runner unavailable or test flaky. The recovery obligation is to investigate; rerun with evidence; never remove required gate for deadline. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Runner unavailable or test flaky. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture workflow logs, required-check configuration with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | A failing required test cannot qualify candidate |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>A failing required test cannot qualify candidate</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.15 — Staging qualification

<b>Control / scenario ID:</b> NONNA-01-015 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: QA lead evaluates candidate. Before this operation can begin, the following prerequisite must be established: Exact artifact and isolated test environment. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is release uses same artifact that passed staging. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Run controlled realistic workflows, security, visual, iPad and recovery checks; retain results. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | QA lead evaluates candidate |
| Required input and authority | Exact artifact and isolated test environment |
| Normal outcome | Release uses same artifact that passed staging |
| Adverse condition | Artifact rebuilt after tests or staging has production data |
| Safe recovery | Reject evidence; restore isolation, qualify exact new candidate |
| Evidence retained | Artifact digest, run IDs, fixture and device report |

### Exception handling and review

The adverse path is specifically artifact rebuilt after tests or staging has production data. The recovery obligation is to reject evidence; restore isolation, qualify exact new candidate. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Artifact rebuilt after tests or staging has production data. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture artifact digest, run IDs, fixture and device report with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Release uses same artifact that passed staging |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Release uses same artifact that passed staging</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.16 — Production approval

<b>Control / scenario ID:</b> NONNA-01-016 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Restaurant owner considers launch. Before this operation can begin, the following prerequisite must be established: Business facts, rights, UAT, backup and QA all approved. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no production deploy without current owner decision. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Review release note, SHA, migrations, risks, fallback and costs; explicitly approve exact action. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Restaurant owner considers launch |
| Required input and authority | Business facts, rights, UAT, backup and QA all approved |
| Normal outcome | No production deploy without current owner decision |
| Adverse condition | Approval refers to branch rather than exact candidate |
| Safe recovery | Hold until precise candidate and authorized migration are confirmed |
| Evidence retained | Approval record, release version, artifact hash |

### Exception handling and review

The adverse path is specifically approval refers to branch rather than exact candidate. The recovery obligation is to hold until precise candidate and authorized migration are confirmed. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Approval refers to branch rather than exact candidate. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture approval record, release version, artifact hash with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No production deploy without current owner decision |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No production deploy without current owner decision</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.17 — Release tag protection

<b>Control / scenario ID:</b> NONNA-01-017 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Maintainer creates qualified release. Before this operation can begin, the following prerequisite must be established: Unique SemVer and approved SHA. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is same version always maps to identical approved artifact. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Create immutable tag and artifact manifest, protect tag where supported, verify provenance. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Maintainer creates qualified release |
| Required input and authority | Unique SemVer and approved SHA |
| Normal outcome | Same version always maps to identical approved artifact |
| Adverse condition | Tag reused or moved to new commit |
| Safe recovery | Reject and issue fresh version; preserve disputed evidence |
| Evidence retained | Tag SHA and protection evidence |

### Exception handling and review

The adverse path is specifically tag reused or moved to new commit. The recovery obligation is to reject and issue fresh version; preserve disputed evidence. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Tag reused or moved to new commit. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture tag SHA and protection evidence with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Same version always maps to identical approved artifact |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Same version always maps to identical approved artifact</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.18 — Rollback governance

<b>Control / scenario ID:</b> NONNA-01-018 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Operations owner sees regression. Before this operation can begin, the following prerequisite must be established: Known affected release and prior compatible artifact. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is recovery does not sacrifice valid committed records without approval. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Classify impact, disable feature or revert compatible code, assess data migration before restore. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Operations owner sees regression |
| Required input and authority | Known affected release and prior compatible artifact |
| Normal outcome | Recovery does not sacrifice valid committed records without approval |
| Adverse condition | Prior schema incompatible or rollback loses new bookings |
| Safe recovery | Stop destructive restore; use forward fix or approved reconciliation |
| Evidence retained | Incident, decision, smoke and data reconciliation |

### Exception handling and review

The adverse path is specifically prior schema incompatible or rollback loses new bookings. The recovery obligation is to stop destructive restore; use forward fix or approved reconciliation. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Prior schema incompatible or rollback loses new bookings. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture incident, decision, smoke and data reconciliation with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Recovery does not sacrifice valid committed records without approval |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Recovery does not sacrifice valid committed records without approval</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.19 — Database migration authority

<b>Control / scenario ID:</b> NONNA-01-019 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Developer proposes schema change. Before this operation can begin, the following prerequisite must be established: Ordered additive migration and staging upgrade test. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is upgrade works and existing valid data is preserved. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Review constraints, compatibility, backup and restore; approval before remote mutation. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Developer proposes schema change |
| Required input and authority | Ordered additive migration and staging upgrade test |
| Normal outcome | Upgrade works and existing valid data is preserved |
| Adverse condition | Migration modifies already applied history or destroys fields |
| Safe recovery | Reject and write forward migration; isolate rehearsal |
| Evidence retained | SQL digest, schema versions and restore evidence |

### Exception handling and review

The adverse path is specifically migration modifies already applied history or destroys fields. The recovery obligation is to reject and write forward migration; isolate rehearsal. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Migration modifies already applied history or destroys fields. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture sQL digest, schema versions and restore evidence with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Upgrade works and existing valid data is preserved |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Upgrade works and existing valid data is preserved</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.20 — Secret and account governance

<b>Control / scenario ID:</b> NONNA-01-020 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner delegates access. Before this operation can begin, the following prerequisite must be established: Named individual accounts and least privilege. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no secret or recovery material in documentation or artifacts. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Keep secrets in managed store, enable MFA, review scoped access, offboard and rotate with permission. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner delegates access |
| Required input and authority | Named individual accounts and least privilege |
| Normal outcome | No secret or recovery material in documentation or artifacts |
| Adverse condition | Credential appears in commit or Notion |
| Safe recovery | Contain exposure, revoke/rotate with owner, preserve sanitized incident evidence |
| Evidence retained | Access inventory and rotation record without values |

### Exception handling and review

The adverse path is specifically credential appears in commit or Notion. The recovery obligation is to contain exposure, revoke/rotate with owner, preserve sanitized incident evidence. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Credential appears in commit or Notion. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture access inventory and rotation record without values with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No secret or recovery material in documentation or artifacts |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No secret or recovery material in documentation or artifacts</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.21 — Media and rights approval

<b>Control / scenario ID:</b> NONNA-01-021 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Marketing requests use of social image. Before this operation can begin, the following prerequisite must be established: Source, copyright holder and intended channels identified. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no unauthorized media in public release. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Record permission and review current accuracy; publish derivative only after approval. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Marketing requests use of social image |
| Required input and authority | Source, copyright holder and intended channels identified |
| Normal outcome | No unauthorized media in public release |
| Adverse condition | Public post but copyright or customer consent uncertain |
| Safe recovery | Quarantine reference; obtain original or approved replacement |
| Evidence retained | Rights evidence and asset ID |

### Exception handling and review

The adverse path is specifically public post but copyright or customer consent uncertain. The recovery obligation is to quarantine reference; obtain original or approved replacement. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Public post but copyright or customer consent uncertain. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture rights evidence and asset ID with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No unauthorized media in public release |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No unauthorized media in public release</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.22 — Budget and provider changes

<b>Control / scenario ID:</b> NONNA-01-022 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner considers ads or paid services. Before this operation can begin, the following prerequisite must be established: Written cost estimate, usage assumptions and alternatives. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no spending without informed authorization. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Approve maximum spend, period, owner billing account and cancellation policy. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner considers ads or paid services |
| Required input and authority | Written cost estimate, usage assumptions and alternatives |
| Normal outcome | No spending without informed authorization |
| Adverse condition | New feature silently incurs charges |
| Safe recovery | Disable integration and reconcile charges; require specific approval |
| Evidence retained | Budget record and provider usage report |

### Exception handling and review

The adverse path is specifically new feature silently incurs charges. The recovery obligation is to disable integration and reconcile charges; require specific approval. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: New feature silently incurs charges. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture budget record and provider usage report with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No spending without informed authorization |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No spending without informed authorization</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.23 — Privacy and retention decision

<b>Control / scenario ID:</b> NONNA-01-023 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner reviews collection purposes. Before this operation can begin, the following prerequisite must be established: Data inventory and applicable legal review. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no claim of certified compliance or unapproved tracking. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Approve purpose, retention, access, consent, deletion and incident contacts; record separately. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner reviews collection purposes |
| Required input and authority | Data inventory and applicable legal review |
| Normal outcome | No claim of certified compliance or unapproved tracking |
| Adverse condition | Policy unresolved or proposed excessive data |
| Safe recovery | Minimize collection and disable unnecessary features pending review |
| Evidence retained | Approved policy, data map and audit |

### Exception handling and review

The adverse path is specifically policy unresolved or proposed excessive data. The recovery obligation is to minimize collection and disable unnecessary features pending review. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Policy unresolved or proposed excessive data. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture approved policy, data map and audit with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No claim of certified compliance or unapproved tracking |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No claim of certified compliance or unapproved tracking</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.24 — Emergency exception

<b>Control / scenario ID:</b> NONNA-01-024 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Operator faces urgent defect. Before this operation can begin, the following prerequisite must be established: Incident severity and affected records identified. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is temporary exception not treated as permanent specification amendment. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Disable affected functionality immediately if authorized; obtain approvals for production mutation, record exception scope and expiry. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Operator faces urgent defect |
| Required input and authority | Incident severity and affected records identified |
| Normal outcome | Temporary exception not treated as permanent specification amendment |
| Adverse condition | Emergency used as excuse to skip durable QA |
| Safe recovery | Keep temporary mitigation; patch through required gates before reopening |
| Evidence retained | Incident timeline, scope, expiry and follow-up |

### Exception handling and review

The adverse path is specifically emergency used as excuse to skip durable QA. The recovery obligation is to keep temporary mitigation; patch through required gates before reopening. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Emergency used as excuse to skip durable QA. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture incident timeline, scope, expiry and follow-up with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Temporary exception not treated as permanent specification amendment |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Temporary exception not treated as permanent specification amendment</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.25 — Evidence retention

<b>Control / scenario ID:</b> NONNA-01-025 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: QA or maintainer archives release. Before this operation can begin, the following prerequisite must be established: Exact release identity and approved retention. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is reviewer can reproduce outcome without exposed secrets. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Store sanitized logs, tests, screenshots, migration hashes and approvals; restrict access. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | QA or maintainer archives release |
| Required input and authority | Exact release identity and approved retention |
| Normal outcome | Reviewer can reproduce outcome without exposed secrets |
| Adverse condition | Evidence contains PII or token |
| Safe recovery | Redact securely, replace evidence with sanitized reference and record issue |
| Evidence retained | Archive index and access controls |

### Exception handling and review

The adverse path is specifically evidence contains PII or token. The recovery obligation is to redact securely, replace evidence with sanitized reference and record issue. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Evidence contains PII or token. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture archive index and access controls with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Reviewer can reproduce outcome without exposed secrets |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Reviewer can reproduce outcome without exposed secrets</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.26 — Dependency and license review

<b>Control / scenario ID:</b> NONNA-01-026 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Developer adds library or template. Before this operation can begin, the following prerequisite must be established: Business justification, supported runtime and license. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is dependency lawful, compatible and necessary. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Assess license, security advisories, maintainability, bundle cost; pin reviewed version. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Developer adds library or template |
| Required input and authority | Business justification, supported runtime and license |
| Normal outcome | Dependency lawful, compatible and necessary |
| Adverse condition | No commercial license or vulnerable unmaintained package |
| Safe recovery | Choose alternative or obtain permission; do not copy proprietary code |
| Evidence retained | Dependency decision and lockfile diff |

### Exception handling and review

The adverse path is specifically no commercial license or vulnerable unmaintained package. The recovery obligation is to choose alternative or obtain permission; do not copy proprietary code. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: No commercial license or vulnerable unmaintained package. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture dependency decision and lockfile diff with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Dependency lawful, compatible and necessary |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Dependency lawful, compatible and necessary</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.27 — Issue prioritization

<b>Control / scenario ID:</b> NONNA-01-027 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Sponsor reviews backlog. Before this operation can begin, the following prerequisite must be established: Requirement IDs, severity and dependencies. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is no incomplete feature reported as released. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Order P0 coherent scope before P1; record blocker and deferral, never redefine required tests. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Sponsor reviews backlog |
| Required input and authority | Requirement IDs, severity and dependencies |
| Normal outcome | No incomplete feature reported as released |
| Adverse condition | Deadline pressure causes undocumented scope change |
| Safe recovery | Hold affected feature and preserve staging; sponsor approves scope decision |
| Evidence retained | TASKS records and owner gate |

### Exception handling and review

The adverse path is specifically deadline pressure causes undocumented scope change. The recovery obligation is to hold affected feature and preserve staging; sponsor approves scope decision. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Deadline pressure causes undocumented scope change. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture tASKS records and owner gate with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | No incomplete feature reported as released |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>No incomplete feature reported as released</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.28 — Operational handover

<b>Control / scenario ID:</b> NONNA-01-028 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner receives service. Before this operation can begin, the following prerequisite must be established: Approved release, access and browser runbook. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is owner can operate qualified workflows independently. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Verify account ownership, MFA recovery, backup, iPad-only controls, fallback and support contact. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner receives service |
| Required input and authority | Approved release, access and browser runbook |
| Normal outcome | Owner can operate qualified workflows independently |
| Adverse condition | Developer PC is required for essential task |
| Safe recovery | Treat as launch blocker; provide browser alternative or disable affected feature |
| Evidence retained | PC-off UAT and handover checklist |

### Exception handling and review

The adverse path is specifically developer PC is required for essential task. The recovery obligation is to treat as launch blocker; provide browser alternative or disable affected feature. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Developer PC is required for essential task. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture pC-off UAT and handover checklist with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Owner can operate qualified workflows independently |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Owner can operate qualified workflows independently</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.29 — January evaluation governance

<b>Control / scenario ID:</b> NONNA-01-029 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Owner decides business continuation. Before this operation can begin, the following prerequisite must be established: Baseline, costs, verified visits and uncertainty documented. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is owner retains decision authority; no manufactured financial outcomes. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Separate business decision from software success; compare evidence and limitations, record options and decision. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Owner decides business continuation |
| Required input and authority | Baseline, costs, verified visits and uncertainty documented |
| Normal outcome | Owner retains decision authority; no manufactured financial outcomes |
| Adverse condition | Views or attributed revenue presented as profit or causality |
| Safe recovery | Correct report with explicit definitions, missing values and scenarios |
| Evidence retained | Decision brief and evidence register |

### Exception handling and review

The adverse path is specifically views or attributed revenue presented as profit or causality. The recovery obligation is to correct report with explicit definitions, missing values and scenarios. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Views or attributed revenue presented as profit or causality. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture decision brief and evidence register with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Owner retains decision authority; no manufactured financial outcomes |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Owner retains decision authority; no manufactured financial outcomes</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

## 01.30 — Baseline audit

<b>Control / scenario ID:</b> NONNA-01-030 · <b>Baseline:</b> 0.1.0.

### Purpose and operating context

The initiating situation is: Maintainer prepares later release. Before this operation can begin, the following prerequisite must be established: Original hash manifest and approved addenda. Treat missing evidence as a blocked or unverified condition rather than assuming it is satisfied. The intended outcome is every release references immutable approved requirements. This scenario refines the existing baseline; it is not a new owner approval, and implementation details that alter an existing contract must go through the frozen specification's change process. In particular, a successful interface demonstration or a claimed completion status cannot replace durable evidence of the actual underlying operation.

### Procedure and decision boundaries

Compare frozen document bytes, ensure append-only changes, verify version uniqueness and applicable CRs. The responsible actor must be able to distinguish the current state, requested state, and final accepted state. Before proceeding, confirm that the action is within their delegated scope and that the input or source is current. Where two people act on the same record or candidate, the operation must use the latest authoritative reference and detect conflicts. If a business decision, external permission, or actual restaurant fact is necessary, obtain it before making a consequential change. Keep draft, reviewed, approved and live status distinct; do not communicate that work is published, verified or complete until that status is supported by the relevant record.

| Contract element | Definition |
| --- | --- |
| Initiator | Maintainer prepares later release |
| Required input and authority | Original hash manifest and approved addenda |
| Normal outcome | Every release references immutable approved requirements |
| Adverse condition | Baseline digest mismatch or unapproved supersession |
| Safe recovery | Fail CI; investigate and restore canonical copy; record incident |
| Evidence retained | Integrity report and release manifest |

### Exception handling and review

The adverse path is specifically baseline digest mismatch or unapproved supersession. The recovery obligation is to fail CI; investigate and restore canonical copy; record incident. A failure must be recorded with a clear reason, the affected entity or candidate identity and the next authorized action. Preserve the last valid state or record where appropriate. If the outcome is uncertain, describe it as uncertain and reconcile against authoritative evidence instead of blindly retrying. A temporary workaround must not quietly expand access, alter the requirements, bypass quality checks or establish a permanent undocumented practice. Confirm recovery by rechecking the relevant invariant and record whether external coordination is still pending.

### Qualification and evidence matrix

| Case | Review method and expected result |
| --- | --- |
| Normal scenario | Establish prerequisite, perform the documented action, then independently verify the resulting state. |
| Missing prerequisite | Deliberately omit a prerequisite in an isolated fixture; the operation must stop or return an explicit unverified state. |
| Adverse scenario | Reproduce: Baseline digest mismatch or unapproved supersession. Verify the safe recovery path rather than merely checking for an error message. |
| Repeat and conflict | Repeat the action where meaningful, or attempt it against an obsolete reference; ensure no unintended duplicate or unauthorized overwrite. |
| Evidence | Capture integrity report and release manifest with exact version, date, environment and responsible role; redact sensitive data. |
| Acceptance invariant | Every release references immutable approved requirements |

### Handover and completion criteria

The evidence package must be understandable to a reviewer who was not present when the operation was performed. It must identify the exact version or revision being evaluated, the relevant prerequisite, the observed result and any remaining dependency. Where this scenario is operationally important, include a browser-accessible route or documented manual procedure suitable for the iPad-only period. Where it is a code-level contract, link the corresponding automated test and staging evidence rather than claiming a manual screenshot proves data integrity. If qualification fails, retain the issue and actual result; do not waive a blocking defect to satisfy the one-week PC window. The completion condition is explicitly <b>Every release references immutable approved requirements</b>. Record implementation evidence separately from this immutable specification so that future releases can be compared without editing the original requirement.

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
