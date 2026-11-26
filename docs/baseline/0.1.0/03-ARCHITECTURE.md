<b>Document ID:</b> NONNA-SPEC-03 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Summary

One deployable modular monolith at Cloudflare edge; React/Vite/TypeScript frontend, server-rendered or prerendered public pages where needed for SEO, Hono Worker API, D1 authoritative relational state, R2 public-approved derivatives and private originals/backup storage, scheduled jobs, optional Durable Objects only when concurrency/realtime warrants. GitHub Actions qualifies artifacts and deploys approved releases; no local PC dependency.

```txt
Customer browser / iPad admin / staff device
  -> HTTPS custom domain, CDN/WAF
  -> Worker routing + public assets / React app
     -> authentication, policy, validation
     -> content/menu/media/reservations/campaigns/analytics
     -> D1 | R2 | cron | optional durable coordination
     -> LINE / email / analytics adapters (approved only)
GitHub PR -> CI -> staging -> approval -> production
```

## ADR register (baseline design choices)

- ADR-001: Cloudflare Worker modular monolith over microservices: low operational burden; modules enforce explicit contracts. Avoid BK's accumulating compatibility layers.
- ADR-002: React/Vite over BK's multiple standalone HTML/JS pages: shared UI and CMS reuse; ensure important pages have indexable HTML.
- ADR-003: D1 plus ordered additive migrations; no separate database server; storage identifiers isolated by environment. SQL constraints and transactional capacity checks where applicable.
- ADR-004: R2 for original and derivative assets; private assets inaccessible through public URLs; separate backups and credentials.
- ADR-005: Thai root locale, English /en/, German /de/, Simplified Chinese /zh/ unpublished until reviewed. Persist explicit language choice; do not force locale redirects.
- ADR-006: Reservation requests before guaranteed real-time seats; staff confirmation authoritative; capacity policy verified. Use Durable Objects only for demonstrated need.
- ADR-007: Native platform tools for social publication initially; no scraping/private API bypass. Integrations behind interfaces and flags; no social tokens in browser.
- ADR-008: Staging separate from production, exact release SHA, protected approvals, migration and restore evidence. Production rollback does not automatically roll back data.

## BK evidence

Reference [v3/develop](https://github.com/admindeveloper4562/bk-sports-complex/tree/v3/develop), inspected SHA 8b2e9b75; default main adae3003; v2/develop 81f8ba5e. BK uses native Worker, D1/R2, Durable Objects, static assets, extensive QA and release controls. Historical QA 369 unit + 3600 scenarios; not rerun. Reuse patterns only after review and rights clearance; no BK customer data/secrets/configuration. Current BK runtime entry differs from older docs, so enforce manifest and documentation consistency.

## Risks

Cloudflare/provider limits and billing, owner approvals, social API access, physical tablet behaviour, old media, attribution bias and deadline. Validate service configuration against current official documentation before implementation.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded architecture dossier — baseline completion

This is the explicitly authorised completion of the existing version 0.1.0, requested before its final freeze. The previously recorded architecture summary and ADRs remain intact above. The material below supplies implementation-level architectural decisions, ownership boundaries, contracts and review evidence. It is not evidence that any code has been implemented or deployed. Requirements that depend on the restaurant owner's business decisions remain gated; examples are illustrative and must never be inserted as verified restaurant facts.

<table-of-contents />

## Architectural context and trust boundaries

```mermaid
flowchart TB
    C[Thai and English visitors] --> E[Cloudflare edge HTTPS]
    S[Restaurant staff] --> E
    A[Owner and marketing iPad] --> E
    E --> W[Worker routing and policy]
    W --> P[Public rendered content]
    W --> M[Authenticated application modules]
    M --> D[(D1 authoritative state)]
    M --> R[(R2 private media)]
    P --> O[(Approved media derivatives)]
    M --> J[Job and notification outbox]
    J --> X[Approved external adapters]
    G[GitHub review and qualification] --> E
```

The edge is a routing and policy boundary, not a substitute for application permissions. Public routes read only approved projections; staff and admin operations traverse identity, capability, resource and transition checks. The server is authoritative for all consequential decisions. Provider outages must not block unrelated public content. A deployment is independent from the developer's PC. No customer database, bucket, secret or account is inherited from BK.

| Trust zone | Data permitted | Boundary |
| --- | --- | --- |
| Unauthenticated browser | Public copy, approved assets, opaque booking reference | No private records or credentials |
| Staff browser | Assigned operational record, minimal contact | Capability and record scope |
| Marketing browser | Draft media and campaigns, aggregated reporting | No booking contacts |
| Owner browser | Approved management and export capabilities | MFA and audit |
| Worker runtime | Validated data and managed credentials | Least privilege environment bindings |
| External providers | Minimum data needed for approved purpose | Signed requests, scoped token, consent |
| CI and staging | Synthetic fixtures, versioned artifacts | Separate bindings, no production data |
| Recovery storage | Restricted encrypted backup and checksums | Separate access and verified restore |

## Architectural constraints and system-wide invariants

The seven-day PC window is a delivery constraint, not permission to abandon review. A smaller coherent release may qualify, while incomplete features remain off. Public website and CMS must remain useful if reservations, notifications, analytics or optional integration are unavailable. The architecture does not assume a particular restaurant POS, seating configuration, financial position, event programme, image license or social account access. The owner controls facts and business decisions; technical implementation may not manufacture those inputs. Code artifacts and immutable specification snapshots use independent semantic versions, tied by a release manifest.

The system distinguishes discovery, intent, reservation, verified arrival, attributed transaction and incrementality. Reports must not join these as if equivalent. A Thai-first authoring process precedes English translation; German and Simplified Chinese remain unpublished until reviewed. The application must remain operable in Safari on the physical iPad with no terminal. Native social publishing remains a legitimate fallback. All consequential data mutations must be attributable, revisioned and authorized. No hidden dependence on an individual's computer, home network or ephemeral session.

## Architecture responsibility catalogue

Each following chapter describes a bounded capability, its upstream trigger and downstream output, persistence, state and failure contract, and traceable qualification evidence. The module named here owns its business invariants; other modules may call its public service interface, not manipulate its storage directly. The listed evidence is a minimum acceptance obligation, not a claim of tests passed.

## 01 — Public edge delivery

<b>Architecture contract ARC-001 · Traceability:</b> PRD-01,03.

### Purpose and ownership

The public content router owns this capability. Its primary initiating scenario is Thai or English visitor with a bookmarked or campaign-linked URL. The architectural responsibility is to transform validated locale, slug, published revision, safe assets into canonical HTML, correct metadata, navigation and actionable CTA. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | Thai or English visitor with a bookmarked or campaign-linked URL |
| Inputs | validated locale, slug, published revision, safe assets |
| Authoritative persistence | Worker route resolution, D1 published projection and immutable R2 derivatives |
| State change | publish a new page revision only after content and rights review |
| Observable result | canonical HTML, correct metadata, navigation and actionable CTA |
| Exposure constraint | public HTML must never include internal notes, unpublished copy, draft media or reservation contact information |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include stale edge cache, broken old links, malformed locale, disabled language. The required recovery design is to serve last valid published revision if safe; otherwise render branded 404 or maintenance message; never expose draft. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: public HTML must never include internal notes, unpublished copy, draft media or reservation contact information. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are page render latency, cache hit ratio, 404 and 5xx rates. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes locale-route parity, redirect loops, stale metadata, unpublished locale and no-JS menu access. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 02 — Thai-first localization

<b>Architecture contract ARC-002 · Traceability:</b> PRD-01,02,05.

### Purpose and ownership

The localization service and content module owns this capability. Its primary initiating scenario is owner-approved translator preparing English copy and later German or Simplified Chinese. The architectural responsibility is to transform Thai source revision, locale catalog, translated text, reviewer status into locale-specific immutable published revision with linked source and translation completeness. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | owner-approved translator preparing English copy and later German or Simplified Chinese |
| Inputs | Thai source revision, locale catalog, translated text, reviewer status |
| Authoritative persistence | content\_revisions, menu\_translations, i18n manifests and SEO sitemap projection |
| State change | Thai source update invalidates translation review status without silently changing the live translated version |
| Observable result | locale-specific immutable published revision with linked source and translation completeness |
| Exposure constraint | never machine publish legal, dietary or health claims; Thai copy remains authoritative |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include missing translation, malformed Thai vowel positioning, long German labels, CJK line breaks. The required recovery design is to show explicit Thai fallback only where policy permits; hide unreleased locale and omit it from hreflang. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never machine publish legal, dietary or health claims; Thai copy remains authoritative. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are translation completeness, stale source versions, locale page error rate. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes mixed locale route, translated allergen review, language persistence, language-specific keyboard and text zoom. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 03 — Navigation and discovery

<b>Architecture contract ARC-003 · Traceability:</b> PRD-01,03.

### Purpose and ownership

The website application shell owns this capability. Its primary initiating scenario is mobile customer from Facebook trying to reach menu or directions with weak connectivity. The architectural responsibility is to transform route metadata, active navigation, current locale, approved contact methods into accessible menu, sticky action controls, meaningful page headings and usable directions links. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | mobile customer from Facebook trying to reach menu or directions with weak connectivity |
| Inputs | route metadata, active navigation, current locale, approved contact methods |
| Authoritative persistence | shared component package, route manifest and CMS business settings |
| State change | publish updated navigation with link validity and feature flag checks |
| Observable result | accessible menu, sticky action controls, meaningful page headings and usable directions links |
| Exposure constraint | never rely on hover or forced animation to disclose essential information |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include broken deep link, screen reader focus loss, mobile menu trapped, obsolete booking link. The required recovery design is to offer static contact methods and menu navigation without requiring an animation or script to finish. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never rely on hover or forced animation to disclose essential information. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are navigation interactions, broken route counts and menu open errors. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes keyboard Escape, focus restoration, no scroll lock leak, device rotation, large text and screen reader landmarks. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 04 — Menu and pricing

<b>Architecture contract ARC-004 · Traceability:</b> PRD-02.

### Purpose and ownership

The menu bounded context owns this capability. Its primary initiating scenario is staff marking a dish sold out or manager changing its approved price. The architectural responsibility is to transform category, stable dish ID, localized name, price integer satang, availability, approved image into current published menu with currency and clear unavailable state. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | staff marking a dish sold out or manager changing its approved price |
| Inputs | category, stable dish ID, localized name, price integer satang, availability, approved image |
| Authoritative persistence | menu\_items, menu\_translations, categories and revision audit |
| State change | manager changes fields through revision-checked edit; availability update atomic and audited |
| Observable result | current published menu with currency and clear unavailable state |
| Exposure constraint | never infer actual price, allergens, ingredients or availability from a photo or language model |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include wrong currency, negative price, stale concurrent edit, deleted image, unavailable dish. The required recovery design is to reject invalid updates; keep last valid price; show availability unknown only if explicitly approved. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never infer actual price, allergens, ingredients or availability from a photo or language model. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are menu fetch errors, item availability edits and popular category views. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes price round trip, Thai/English name search, decimal conversion, concurrent edit conflict, sold-out visibility. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 05 — Content lifecycle

<b>Architecture contract ARC-005 · Traceability:</b> PRD-03,05.

### Purpose and ownership

The content bounded context owns this capability. Its primary initiating scenario is marketing writer preparing homepage or promotion without immediately going live. The architectural responsibility is to transform page identifier, locale, structured blocks, revision number, SEO, rights-approved placements into draft preview or explicitly approved published snapshot. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | marketing writer preparing homepage or promotion without immediately going live |
| Inputs | page identifier, locale, structured blocks, revision number, SEO, rights-approved placements |
| Authoritative persistence | content\_revisions, pages, placement references and audit log |
| State change | draft -> review -> approved -> published; atomically change current pointer and record prior version |
| Observable result | draft preview or explicitly approved published snapshot |
| Exposure constraint | public rendering is allowlisted structured blocks, not arbitrary executable HTML from CMS |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include concurrent editing, expired event copy, script injection, reviewer rejects. The required recovery design is to preserve last published version; return conflict with safe draft comparison; no raw HTML execution. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: public rendering is allowlisted structured blocks, not arbitrary executable HTML from CMS. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are draft age, publish failures, preview requests and revision conflicts. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes preview auth, revision conflicts, failed rights check, rollback by new audited revision, time-bound offer expiration. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 06 — Media rights and ingest

<b>Architecture contract ARC-006 · Traceability:</b> PRD-06.

### Purpose and ownership

The media bounded context owns this capability. Its primary initiating scenario is marketing staff uploads a historical social image through iPad Files. The architectural responsibility is to transform file bytes, declared source and ownership, capture date, consent and permitted channels into private original, checksum, pending review record and derivative processing status. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | marketing staff uploads a historical social image through iPad Files |
| Inputs | file bytes, declared source and ownership, capture date, consent and permitted channels |
| Authoritative persistence | private R2, media\_assets and derivative job ledger in D1 |
| State change | object upload followed by verified finalize; rights review separates uploader from publisher where possible |
| Observable result | private original, checksum, pending review record and derivative processing status |
| Exposure constraint | public availability of an image does not establish permission; no unapproved identifiable guests in public marketing |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include oversized payload, MIME mismatch, interrupted upload, duplicate bytes, missing owner permission. The required recovery design is to quarantine suspect object; allow resumable retry or fresh signed target; keep unknown rights nonpublic. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: public availability of an image does not establish permission; no unapproved identifiable guests in public marketing. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are upload failure rate, pending rights backlog, orphan object count and processing latency. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes malformed upload, SVG safety, duplicate hash, lost connection, unauthorized original fetch and rights rejection. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 07 — Image derivative serving

<b>Architecture contract ARC-007 · Traceability:</b> PRD-01,06.

### Purpose and ownership

The media delivery boundary owns this capability. Its primary initiating scenario is browser selects an efficient image for viewport and device pixel ratio. The architectural responsibility is to transform approved asset revision, role, derivative format and requested width from fixed allowlist into immutable optimized URL, correct cache headers, dimensions and accessible text. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | browser selects an efficient image for viewport and device pixel ratio |
| Inputs | approved asset revision, role, derivative format and requested width from fixed allowlist |
| Authoritative persistence | separate approved R2 derivatives, placement metadata and edge cache |
| State change | publish only verified derived objects referenced by an approved content revision |
| Observable result | immutable optimized URL, correct cache headers, dimensions and accessible text |
| Exposure constraint | do not send unrestricted original files or sensitive EXIF to visitors |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include missing WebP derivative, focal crop loses dish, cache stale after replacement, large hero transfer. The required recovery design is to use verified fallback derivative; maintain reserved aspect ratio; avoid public original fallback. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: do not send unrestricted original files or sensitive EXIF to visitors. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are image bytes by role, 404 rate, derivative availability and hero LCP. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes responsive srcset, crop fidelity, expired approval, missing asset and slow mobile LCP. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 08 — Reservation request

<b>Architecture contract ARC-008 · Traceability:</b> PRD-04.

### Purpose and ownership

The reservation bounded context owns this capability. Its primary initiating scenario is family requests dinner for a specified date and party size. The architectural responsibility is to transform local date/time, party size, minimal contact, optional note, consent notice version and idempotency token into opaque reference and explicit pending status; no guarantee before staff confirmation. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | family requests dinner for a specified date and party size |
| Inputs | local date/time, party size, minimal contact, optional note, consent notice version and idempotency token |
| Authoritative persistence | reservation\_requests, reservation\_events and optional allocation record |
| State change | validate opening schedule and lead-time policy then insert request and event atomically |
| Observable result | opaque reference and explicit pending status; no guarantee before staff confirmation |
| Exposure constraint | do not expose internal capacity guesses or contact details on public status endpoint |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include network retry, abuse flood, impossible date, duplicate submit or notification provider failure. The required recovery design is to return original receipt for same idempotency key, reject conflicting payload, preserve pending when notification fails. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: do not expose internal capacity guesses or contact details on public status endpoint. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are request conversion, duplicate rate, pending age and notification failure. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes date conversion, duplicate key replay, rate limit, disabled bookings, invalid party size and accessible errors. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 09 — Staff confirmation and capacity

<b>Architecture contract ARC-009 · Traceability:</b> PRD-04,10.

### Purpose and ownership

The reservation service owns this capability. Its primary initiating scenario is authorized staff reviews pending requests against real seating and restaurant policy. The architectural responsibility is to transform request ID, expected revision, action, approved capacity/zone, actor into confirmed or declined state plus audit and customer notification job. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | authorized staff reviews pending requests against real seating and restaurant policy |
| Inputs | request ID, expected revision, action, approved capacity/zone, actor |
| Authoritative persistence | D1 reservation state and allocation constraints; optional coordination service if required |
| State change | guard transition and capacity atomically; record actual local seating policy; confirm only if available |
| Observable result | confirmed or declined state plus audit and customer notification job |
| Exposure constraint | do not invent table inventory; actual layout, capacity and interval policy must be owner-approved |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include two staff approve overlapping requests, zone closed, request cancelled between reads. The required recovery design is to return conflict, reload authoritative state, leave pending rather than overbook; manual phone fallback. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: do not invent table inventory; actual layout, capacity and interval policy must be owner-approved. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are confirmation latency, conflict rate, occupancy against approved capacity. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes parallel confirmation, cancellation release, invalid transition, no-show, reopening and audit integrity. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 10 — Arrival and campaign redemption

<b>Architecture contract ARC-010 · Traceability:</b> PRD-04,07,08.

### Purpose and ownership

The staff operations and campaigns owns this capability. Its primary initiating scenario is staff verifies a reserved party has arrived or a valid campaign voucher is presented. The architectural responsibility is to transform reservation ID, guest count, voucher code, transaction reference if available and expected revision into arrived or redeemed event, guest count and link to campaign with provenance. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | staff verifies a reserved party has arrived or a valid campaign voucher is presented |
| Inputs | reservation ID, guest count, voucher code, transaction reference if available and expected revision |
| Authoritative persistence | reservation\_events, redemptions, daily metrics and audit |
| State change | validate status and voucher validity, enforce unique redemption and actor authorization |
| Observable result | arrived or redeemed event, guest count and link to campaign with provenance |
| Exposure constraint | never mark link click as visit or force customer to provide extra personal data to redeem |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include double scan, reused code, no matching campaign, wrong party size, POS unavailable. The required recovery design is to return previous receipt for same idempotency key; reject unrelated reuse; permit authorized correction through event. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never mark link click as visit or force customer to provide extra personal data to redeem. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are arrived parties, arrived guests, verified redemption and unmatched transaction references. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes concurrent redemption, expired campaign, count correction, cancelled request and duplicate transaction. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 11 — Campaign planning

<b>Architecture contract ARC-011 · Traceability:</b> PRD-07.

### Purpose and ownership

The marketing bounded context owns this capability. Its primary initiating scenario is marketing lead designs a Thai-first weekend promotion. The architectural responsibility is to transform campaign slug, platform, audience hypothesis, date window, approved offer terms, content draft and spend proposal into versioned approved campaign, UTM URL and printable QR with validity dates. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | marketing lead designs a Thai-first weekend promotion |
| Inputs | campaign slug, platform, audience hypothesis, date window, approved offer terms, content draft and spend proposal |
| Authoritative persistence | campaigns, content\_calendar, vouchers and immutable audit records |
| State change | manager/owner approves actual offer and budget before activation; system checks dates and link target |
| Observable result | versioned approved campaign, UTM URL and printable QR with validity dates |
| Exposure constraint | no automated spending or unauthorized social account posting |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include campaign target removed, expired terms, wrong prices, duplicate slug, budget not authorized. The required recovery design is to pause or end campaign; redirect old link to truthful current page with expired notice; retain historical attribution. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: no automated spending or unauthorized social account posting. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are active campaigns, approval backlog, invalid links, cost by campaign. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes QR scanning, date boundaries, campaign approval, slug conflict, safe redirect and offer withdrawal. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 12 — Content production and social handoff

<b>Architecture contract ARC-012 · Traceability:</b> PRD-07,11.

### Purpose and ownership

The content planner and provider adapter owns this capability. Its primary initiating scenario is remote iPad creator prepares video from owner-approved restaurant footage. The architectural responsibility is to transform caption draft, media approval, platform format, schedule, owner approval and source attribution into ready-to-publish package and actual external permalink once posted. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | remote iPad creator prepares video from owner-approved restaurant footage |
| Inputs | caption draft, media approval, platform format, schedule, owner approval and source attribution |
| Authoritative persistence | content\_calendar, media asset refs and optional integration outbox |
| State change | draft, review, approve then publish manually or supported API; record result from actual platform |
| Observable result | ready-to-publish package and actual external permalink once posted |
| Exposure constraint | never scrape restricted account data, bypass API or treat an AI draft as posted |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include token revoked, scheduling unsupported, platform compression, content rights changed. The required recovery design is to export caption/media package and use native app; mark publication unverified until link recorded. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never scrape restricted account data, bypass API or treat an AI draft as posted. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are posts approved/published, integration error, schedule delay and link completeness. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes role approval, failed integration, timezone, link reconciliation and edit version. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 13 — Analytics event collection

<b>Architecture contract ARC-013 · Traceability:</b> PRD-08.

### Purpose and ownership

The analytics ingestion boundary owns this capability. Its primary initiating scenario is anonymous visitor opens menu or clicks directions. The architectural responsibility is to transform allowlisted event type, campaign code, locale, route, timestamp and random event key subject to policy into deduped minimal event or safe acknowledgement when disabled. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | anonymous visitor opens menu or clicks directions |
| Inputs | allowlisted event type, campaign code, locale, route, timestamp and random event key subject to policy |
| Authoritative persistence | analytics\_events and aggregated daily rollups |
| State change | validate event allowlist, sanitize fields, dedupe keys and rate limit writes |
| Observable result | deduped minimal event or safe acknowledgement when disabled |
| Exposure constraint | no fingerprinting, unrestricted URLs, free text or customer contacts in analytics events |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include spam, repeated browser retry, bot traffic, malformed UTM and opt-out. The required recovery design is to discard invalid/duplicate events, disable collection independently of site, no impact on reservation. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: no fingerprinting, unrestricted URLs, free text or customer contacts in analytics events. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are event rejection, duplicate rate, daily aggregation lag and unattributed events. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes dedupe, consent/opt-out, malformed event, no PII in payload/logs, analytics outage. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 14 — Business reporting and provenance

<b>Architecture contract ARC-014 · Traceability:</b> PRD-08.

### Purpose and ownership

The reporting and daily metrics owns this capability. Its primary initiating scenario is manager enters previous day's totals or imports approved POS export. The architectural responsibility is to transform date in Asia/Bangkok, revenue satang, guests, transactions, marketing cost, source and verification state into revisioned metrics and derived report with assumptions and missing-data warnings. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | manager enters previous day's totals or imports approved POS export |
| Inputs | date in Asia/Bangkok, revenue satang, guests, transactions, marketing cost, source and verification state |
| Authoritative persistence | daily\_metrics, source provenance, aggregated events and redemptions |
| State change | validate nonnegative totals and currency, approve correction as new revision, distinguish estimate from verified |
| Observable result | revisioned metrics and derived report with assumptions and missing-data warnings |
| Exposure constraint | do not report attribution as causal lift or contribution as net profit |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include duplicate import, missing guest count, changed POS definitions, holiday season comparison. The required recovery design is to preserve raw source reference and old revision; mark missing denominator rather than zero; no automatic extrapolation. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: do not report attribution as causal lift or contribution as net profit. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are data completeness, verified coverage, export success, aggregate reconciliation. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes day boundary, integer currency, duplicate imports, zero denominator, provenance and authorization. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 15 — Customer feedback

<b>Architecture contract ARC-015 · Traceability:</b> PRD-09.

### Purpose and ownership

The feedback bounded context owns this capability. Its primary initiating scenario is visitor submits anonymous satisfaction score after dining. The architectural responsibility is to transform rating, category, optional limited comment, notice, abuse-control proof into acknowledged feedback without public exposure of comment. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | visitor submits anonymous satisfaction score after dining |
| Inputs | rating, category, optional limited comment, notice, abuse-control proof |
| Authoritative persistence | feedback table and aggregate score projection |
| State change | validate rating/category/comment, sanitize, persist and allow authorized moderation |
| Observable result | acknowledged feedback without public exposure of comment |
| Exposure constraint | never condition rewards on positive feedback or expose private complaint information |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include spam, personal information in comment, abusive text, duplicate survey. The required recovery design is to quarantine or redact sensitive content under policy; neutral acknowledgement; do not require positive score. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never condition rewards on positive feedback or expose private complaint information. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are survey count, moderation backlog and themes by category. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes anonymous submission, malformed rating, HTML input, unauthorized list and privacy deletion. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 16 — Identity and recovery

<b>Architecture contract ARC-016 · Traceability:</b> PRD-10.

### Purpose and ownership

The authentication bounded context owns this capability. Its primary initiating scenario is owner or marketing staff signs in from iPad after losing local PC. The architectural responsibility is to transform managed identity assertion, MFA proof where required, session credentials, role assignment into secure session with limited capabilities and recoverable owner access. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | owner or marketing staff signs in from iPad after losing local PC |
| Inputs | managed identity assertion, MFA proof where required, session credentials, role assignment |
| Authoritative persistence | identity provider plus users/sessions and audit records |
| State change | validate issuer/expiry and session, rotate after privilege change, revoke on logout or offboarding |
| Observable result | secure session with limited capabilities and recoverable owner access |
| Exposure constraint | never expose reset secrets in Notion or logs; no shared generic administrator credentials |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include lost authenticator, stolen cookie, repeated login attempts, owner lockout. The required recovery design is to document recovery with separate secure channel and named owner; revoke compromised sessions; preserve last active owner. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never expose reset secrets in Notion or logs; no shared generic administrator credentials. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are auth failures, unusual privileged actions and recovery status. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes expired session, MFA failure, session fixation, revoked role, last owner protection and recovery drill. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 17 — Authorization and boundary enforcement

<b>Architecture contract ARC-017 · Traceability:</b> PRD-10.

### Purpose and ownership

The policy middleware owns this capability. Its primary initiating scenario is marketing user attempts to view reservation contact or staff attempts to change owner role. The architectural responsibility is to transform authenticated actor, capability, resource ID, action and environment into allow only explicitly delegated operation, deny by default. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | marketing user attempts to view reservation contact or staff attempts to change owner role |
| Inputs | authenticated actor, capability, resource ID, action and environment |
| Authoritative persistence | role\_permissions, account status and immutable audit event |
| State change | perform server-side object-level check before repository mutation; recheck during sensitive transition |
| Observable result | allow only explicitly delegated operation, deny by default |
| Exposure constraint | frontend menu visibility is convenience, not an authorization control |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include horizontal access, stale permission cache, forged admin route, mass assignment. The required recovery design is to return generic denial without revealing resource; invalidate sessions/permissions on revocation. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: frontend menu visibility is convenience, not an authorization control. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are denied actions, role changes and privileged access anomalies. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes cross-role matrix, ID substitution, direct API calls, forbidden fields, disabled user and audit. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 18 — Audit trail

<b>Architecture contract ARC-018 · Traceability:</b> PRD-05,08,10.

### Purpose and ownership

The operations audit boundary owns this capability. Its primary initiating scenario is manager publishes a menu change or staff corrects an arrival. The architectural responsibility is to transform actor, action, entity, request ID, time, before/after redacted references into append-only event trace and reviewer access under capability. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | manager publishes a menu change or staff corrects an arrival |
| Inputs | actor, action, entity, request ID, time, before/after redacted references |
| Authoritative persistence | audit\_events plus revisioned business records |
| State change | write audit with business change where consistency is needed; never log secrets or full contacts |
| Observable result | append-only event trace and reviewer access under capability |
| Exposure constraint | retention and deletion must reconcile audit obligations with PDPA; do not use audit as a PII warehouse |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include audit write failure, missing actor, log injection, unauthorized export. The required recovery design is to fail critical writes safely if audit integrity cannot be maintained; noncritical diagnostics separately buffered. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: retention and deletion must reconcile audit obligations with PDPA; do not use audit as a PII warehouse. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are audit write failures, missing correlation ID, privileged mutation count. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes atomic change+audit, redaction, tamper checks, authorized export and time ordering. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 19 — Configuration and flags

<b>Architecture contract ARC-019 · Traceability:</b> PRD-05,10.

### Purpose and ownership

The business settings and release control owns this capability. Its primary initiating scenario is owner changes hours or disables reservations during a staffing shortage. The architectural responsibility is to transform typed settings, environment, feature state, reason, expected revision and actor into new validated business configuration and audit record. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | owner changes hours or disables reservations during a staffing shortage |
| Inputs | typed settings, environment, feature state, reason, expected revision and actor |
| Authoritative persistence | D1 settings revisions, worker environment flags and published projections |
| State change | validate settings and feature prerequisites; emergency switch immediate and reversible; production infrastructure separately approved |
| Observable result | new validated business configuration and audit record |
| Exposure constraint | business CMS cannot change infrastructure credentials, billing, DNS or execute arbitrary SQL |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include invalid schedule, stale edit, enabled incomplete feature, conflicting locale configuration. The required recovery design is to keep last valid config; disable affected feature and show approved contact fallback. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: business CMS cannot change infrastructure credentials, billing, DNS or execute arbitrary SQL. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are feature state, config changes and disabled feature traffic. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes opening hours exceptions, disable flag propagation, role checks, stale revision and rollback. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 20 — Notification integration

<b>Architecture contract ARC-020 · Traceability:</b> PRD-04,11.

### Purpose and ownership

The notification outbox and adapters owns this capability. Its primary initiating scenario is staff confirms a booking and optional email or LINE delivery is authorized. The architectural responsibility is to transform event reference, approved template/locale, minimal destination and provider config into queued notification, provider delivery status or manual contact task. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | staff confirms a booking and optional email or LINE delivery is authorized |
| Inputs | event reference, approved template/locale, minimal destination and provider config |
| Authoritative persistence | outbox job ledger and provider adapter, minimal contact reference |
| State change | commit business transition before send; worker claims unique outbox job; bounded retry and dedupe |
| Observable result | queued notification, provider delivery status or manual contact task |
| Exposure constraint | no marketing opt-in inferred from booking; no message to unauthorized destination |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include provider timeout, revoked token, duplicate webhook, permanent delivery failure. The required recovery design is to keep business status; record delivery failure and surface staff manual contact option; no infinite retry. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: no marketing opt-in inferred from booking; no message to unauthorized destination. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are delivery success, retry counts and oldest pending notification. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes provider sandbox, duplicate callbacks, timeout, malformed signature, retry exhaustion. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 21 — Scheduled tasks and concurrency

<b>Architecture contract ARC-021 · Traceability:</b> PRD-08,10.

### Purpose and ownership

The operations scheduler owns this capability. Its primary initiating scenario is Cloudflare cron starts daily aggregation or retention job. The architectural responsibility is to transform job name, scheduled period, environment, lease token and last checkpoint into idempotent completed job result or resumable failure. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | Cloudflare cron starts daily aggregation or retention job |
| Inputs | job name, scheduled period, environment, lease token and last checkpoint |
| Authoritative persistence | job\_runs, lease records and aggregate tables |
| State change | acquire guarded lease, process bounded batch, persist cursor, release lease with outcome |
| Observable result | idempotent completed job result or resumable failure |
| Exposure constraint | do not perform destructive retention without approved policy, dry-run and safeguards |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include overlapping triggers, partial failure, execution time limit, delayed job or lost lease. The required recovery design is to retry safely from checkpoint; no overlapping ownership; alert on stalled job. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: do not perform destructive retention without approved policy, dry-run and safeguards. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are job age, last successful execution, failure count and processing backlog. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes duplicate schedules, lease expiry, retry after partial commit, day rollover and dry run. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 22 — Backup and isolated restore

<b>Architecture contract ARC-022 · Traceability:</b> PRD-10.

### Purpose and ownership

The recovery subsystem owns this capability. Its primary initiating scenario is approved operator prepares a migration or investigates corrupted data. The architectural responsibility is to transform release version, schema version, authorised backup configuration, encrypted storage target and recovery key access into verified backup inventory and independently restored isolated evidence. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | approved operator prepares a migration or investigates corrupted data |
| Inputs | release version, schema version, authorised backup configuration, encrypted storage target and recovery key access |
| Authoritative persistence | D1 backup/export, restricted backup R2/account, version manifest and checksum ledger |
| State change | capture before migration and on agreed cadence; validate hash and restore to isolated target before qualifying release |
| Observable result | verified backup inventory and independently restored isolated evidence |
| Exposure constraint | never assume application rollback restores data; never overwrite production as default recovery |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include missing key, corrupted export, incomplete object inventory, accidental production restore. The required recovery design is to stop release, preserve current data, restore only isolated copy until owner approves impact plan. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never assume application rollback restores data; never overwrite production as default recovery. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are backup age, restore drill date, verification errors and recovery time. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes checksum mismatch, restore foreign keys, missing object, permission boundary and recovery access on iPad. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 23 — Observability and incident response

<b>Architecture contract ARC-023 · Traceability:</b> PRD-10.

### Purpose and ownership

The operations monitoring owns this capability. Its primary initiating scenario is owner or maintainer sees elevated reservation failures on dashboard. The architectural responsibility is to transform sanitized logs, request ID, route category, error class, environment, release SHA and metrics into actionable alert, incident record, scoped mitigation and verification. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | owner or maintainer sees elevated reservation failures on dashboard |
| Inputs | sanitized logs, request ID, route category, error class, environment, release SHA and metrics |
| Authoritative persistence | Cloudflare telemetry, health probes and incident evidence register |
| State change | detect threshold, classify impact, disable feature or rollback with approval as applicable, reconcile and document |
| Observable result | actionable alert, incident record, scoped mitigation and verification |
| Exposure constraint | health endpoint is minimal public liveness; detailed internals require authorization |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include log outage, alert fatigue, false positive, correlated external service failure. The required recovery design is to fallback manual checks; keep customer message truthful; escalate to owner when booking/data affected. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: health endpoint is minimal public liveness; detailed internals require authorization. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are latency, errors, booking failure, job age, backup age and release status. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes health degradation, alert delivery, 5xx simulation staging, rollback smoke and PII redaction. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 24 — Delivery and release promotion

<b>Architecture contract ARC-024 · Traceability:</b> PRD-10.

### Purpose and ownership

The CI/CD and release governance owns this capability. Its primary initiating scenario is maintainer reviews a qualified candidate from Safari. The architectural responsibility is to transform exact Git SHA, artifact hash, SemVer, document manifest, test evidence, migration plan and approvals into same tested release artifact promoted to production with audit record. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | maintainer reviews a qualified candidate from Safari |
| Inputs | exact Git SHA, artifact hash, SemVer, document manifest, test evidence, migration plan and approvals |
| Authoritative persistence | GitHub Actions artifacts, protected branch/tag rules and Cloudflare deploy history |
| State change | build once, qualify staging, confirm restore point, approve and promote; record smoke |
| Observable result | same tested release artifact promoted to production with audit record |
| Exposure constraint | no automated production mutation solely because a commit reaches a branch |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include different artifact rebuilt, migration failure, missing owner approval, stale candidate. The required recovery design is to halt deployment; disable flag or revert exact prior compatible artifact after impact assessment. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: no automated production mutation solely because a commit reaches a branch. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are build success, qualification failure, deployment duration and rollback count. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes manifest mismatch, stale approval, failed test, rollback with compatible schema and post-release smoke. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 25 — Browser-only operational control

<b>Architecture contract ARC-025 · Traceability:</b> PRD-05,10.

### Purpose and ownership

The admin application and handover owns this capability. Its primary initiating scenario is maintainer uses iPad without PC or terminal to update menu and respond to incident. The architectural responsibility is to transform authenticated browser, business settings, supported Photos/Files upload, approved runbook into all essential maintenance actions with clear status and recovery options. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | maintainer uses iPad without PC or terminal to update menu and respond to incident |
| Inputs | authenticated browser, business settings, supported Photos/Files upload, approved runbook |
| Authoritative persistence | admin UI, GitHub web workflow, Cloudflare dashboard and external native apps |
| State change | edit and preview on iPad; review cloud pipeline; perform owner-approved recovery with no local binary |
| Observable result | all essential maintenance actions with clear status and recovery options |
| Exposure constraint | never require a local shell for critical post-handover operations; cloud coding is optional not runtime dependency |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include Safari memory pressure, keyboard covers controls, expired session, poor network, file selection issue. The required recovery design is to preserve local unsaved draft where safe, offer retry and manual fallback, document actions that require owner/provider assistance. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: never require a local shell for critical post-handover operations; cloud coding is optional not runtime dependency. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are device workflow success, failed upload, session recovery and incident response time. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes physical device portrait/landscape, upload, keyboard, export, sign-in, restore workflow and feature switches. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 26 — SEO and social preview

<b>Architecture contract ARC-026 · Traceability:</b> PRD-01,03,07.

### Purpose and ownership

The public projection and metadata service owns this capability. Its primary initiating scenario is search crawler or social link preview fetches a published page. The architectural responsibility is to transform locale, canonical route, published metadata, approved OG image and index policy into indexable HTML, sitemap, robots directives, canonical/hreflang and valid sharing preview. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | search crawler or social link preview fetches a published page |
| Inputs | locale, canonical route, published metadata, approved OG image and index policy |
| Authoritative persistence | published revision projection and route manifest |
| State change | generate metadata from current publication; update sitemap and cache when published locale changes |
| Observable result | indexable HTML, sitemap, robots directives, canonical/hreflang and valid sharing preview |
| Exposure constraint | no invented ratings, hours, claims or structured data; staging protected from indexing |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include duplicate locale canonical, draft indexed, expired offer, invalid structured data. The required recovery design is to remove unpublished URLs from sitemap, return appropriate status, keep safe default metadata. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: no invented ratings, hours, claims or structured data; staging protected from indexing. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are indexed page coverage, crawl errors and preview quality. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes crawler no-JS HTML, hreflang reciprocity, OG link, sitemap and staging noindex. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 27 — Performance and accessibility

<b>Architecture contract ARC-027 · Traceability:</b> PRD-01,05,10.

### Purpose and ownership

The shared UI and platform performance owns this capability. Its primary initiating scenario is visitor using slow mobile network or accessibility settings. The architectural responsibility is to transform device capability, viewport, reduced motion setting, published content and network conditions into responsive usable interface, stable layout, meaningful focus and efficient asset delivery. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | visitor using slow mobile network or accessibility settings |
| Inputs | device capability, viewport, reduced motion setting, published content and network conditions |
| Authoritative persistence | design tokens, component library, hashed bundles and performance evidence |
| State change | prefer progressive enhancement; lazy load below fold; motion optional; enforce layout and budget checks |
| Observable result | responsive usable interface, stable layout, meaningful focus and efficient asset delivery |
| Exposure constraint | quality and accessibility are release requirements, not optional decoration |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include heavy hero video, JS crash, long Thai strings, low contrast, layout shift. The required recovery design is to show still image and static CTA, suppress motion, retain semantic content and retry feedback. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: quality and accessibility are release requirements, not optional decoration. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are LCP, INP, CLS, JS errors and long tasks. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes keyboard, reduced motion, contrast, zoom, p75 field metrics when enough traffic, lab mobile budgets. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 28 — Privacy and retention

<b>Architecture contract ARC-028 · Traceability:</b> PRD-04,08,09,10.

### Purpose and ownership

The data lifecycle governance owns this capability. Its primary initiating scenario is customer requests deletion or withdraws optional marketing consent. The architectural responsibility is to transform verified request, purpose category, applicable retention policy and approval into authorized record correction/deletion or documented lawful retention decision. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | customer requests deletion or withdraws optional marketing consent |
| Inputs | verified request, purpose category, applicable retention policy and approval |
| Authoritative persistence | purpose-specific D1 records, consent ledger and restricted backup lifecycle |
| State change | separate marketing consent from reservation necessity; apply approved deletion/anonymization with audit and restore reconciliation |
| Observable result | authorized record correction/deletion or documented lawful retention decision |
| Exposure constraint | owner/legal review required; do not claim certified PDPA compliance |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include unverified requester, backup contains deleted record, legal hold, integration retains copy. The required recovery design is to do not disclose record to unverified request; restrict access, propagate approved deletion and track exceptions. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: owner/legal review required; do not claim certified PDPA compliance. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are retention exceptions, requests processed, stale data and privacy incidents. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes consent withdrawal, role-restricted export, deletion dry run, restored data reconciliation and log privacy. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## 29 — Optional loyalty and ordering

<b>Architecture contract ARC-029 · Traceability:</b> PRD-11,12.

### Purpose and ownership

The future bounded contexts behind flags owns this capability. Its primary initiating scenario is owner considers repeat-customer rewards or one-zone QR ordering pilot. The architectural responsibility is to transform approved reward rules, opt-in, verified POS/kitchen workflow and capacity into isolated pilot scope with staff fallback and measured outcomes. This is an explicit boundary: callers submit intent, not a direct instruction to overwrite storage. A successful presentation in the browser does not establish that the authoritative state has changed. The server must return the outcome that was actually committed, and interfaces must distinguish pending, successful and failed results.

### Data and control flow

| Contract element | Specification |
| --- | --- |
| Entry condition | owner considers repeat-customer rewards or one-zone QR ordering pilot |
| Inputs | approved reward rules, opt-in, verified POS/kitchen workflow and capacity |
| Authoritative persistence | separate loyalty/order tables and explicit adapter contracts only after approval |
| State change | new CR and compatible version; disabled by default; no direct production dependency for core website |
| Observable result | isolated pilot scope with staff fallback and measured outcomes |
| Exposure constraint | no live payments or POS replacement under baseline; no unapproved marketing profiles |

```mermaid
flowchart LR
    T[Request or event] --> V[Validate and authorise]
    V --> B[Capability service]
    B --> D[(Authoritative state)]
    D --> B
    B --> O[Result or durable job]
    V --> F[Safe rejection]
    O --> U[Caller or operator]
```

The flow represents the logical boundary; a read-only operation does not need a mutation or durable job. The persistence listed above defines the source of truth. Projections and caches are derived, not independently editable records. For a mutation, validate the latest state and any expected revision before committing. For a read, return only the permitted representation and ensure the cache cannot mix identities or locales. Where an asynchronous action is needed, persist its intent before acknowledging it and record its actual completion separately. Do not use browser-generated success states to substitute for authoritative evidence.

### Failure model and recovery

Likely failure conditions include POS mismatch, double order, invalid rewards, customer without phone, kitchen unavailable. The required recovery design is to turn off pilot; staff-assisted ordering and paper menu remain available; reconcile rather than delete. An error must not silently broaden permissions, turn a pending business action into a completed one, or weaken data integrity. Return the appropriate typed error with a correlation identifier, preserve valid state, and provide the operator a retry or escalation path when needed. External dependencies must have bounded timeouts and retries; if an external operation cannot be confirmed, report it as unknown or pending instead of claiming success. In case of repeated failure, isolate the affected capability so that unrelated public pages remain usable.

### Security, observability and acceptance

The governing exposure rule is: no live payments or POS replacement under baseline; no unapproved marketing profiles. Review inputs for injection and inappropriate personal data; verify capability and object scope before accessing protected data. Logs and metrics must identify failure patterns without storing secrets or raw customer contact details. The operating indicators are pilot adoption, error rate, fulfillment time and incremental repeat visits. Define baselines and alert thresholds using staging observations and owner-approved operational expectations rather than invented traffic figures. Link release evidence to the exact candidate SHA and scenario IDs. Acceptance coverage includes idempotent pilot orders, cancellation, stale price, reward reversal, staff fallback and POS reconciliation. A passing happy path alone is insufficient: demonstrate the failure and recovery branches on a controlled environment. Document any manual dependency and verify the relevant browser workflow on a real iPad before declaring this capability production-ready.

## Deployment, environments and operational responsibility

| Environment | Data | Publication | Authority |
| --- | --- | --- | --- |
| Local | Synthetic only, isolated local bindings | Developer preview | Developer |
| Staging | Synthetic fixtures and approved test media | Private candidate, no search indexing | Reviewer |
| Production | Owner-authorised real data | Approved artifact only | Owner |
| Isolated recovery | Restricted restored copy | No external communication or public routing | Authorised recovery operator |

```mermaid
flowchart TD
    A[Feature branch] --> B[PR and baseline integrity check]
    B --> C{Checks pass?}
    C -- No --> A
    C -- Yes --> D[Build candidate and record hash]
    D --> E[Staging and synthetic UAT]
    E --> F{Owner approval and recovery evidence?}
    F -- No --> H[Hold candidate]
    F -- Yes --> G[Promote exact artifact]
    G --> I[Production smoke and monitor]
    I --> J{Regression?}
    J -- Yes --> K[Feature off or compatible rollback]
    J -- No --> L[Release record]
```

A release candidate must have a single immutable identity. Never approve a branch name without the exact SHA and evidence. A change to the candidate invalidates its earlier qualification. Migrations must be designed for compatibility with the prior application when rollback is expected. For high impact migrations, verify fresh backup, inspect planned changes, perform staging rehearsal, obtain approval, then apply only the approved set. A code rollback may leave a newer database schema, so compatibility must be designed intentionally; restoring data is a separate decision with potential loss of later valid reservations. A production release record identifies the operator, approver, SHA, semantic version, artifact hash, documentation hashes, migrations, observed health and rollback decision. No credentials appear in it.

### Capacity and workload model

Unknown restaurant traffic must not be replaced by invented capacity. Measure request rates, payload sizes, API duration, write contention, object storage volume and job backlog from staging and actual operations. Model the public website as read-heavy, reservations and staff actions as low-volume consistency-sensitive writes, uploads as large object operations, and analytics as bounded event ingestion. Load tests are synthetic and isolated. Begin with a realistic expected range supplied by the owner and add a burst case; define concurrent confirmation tests separately from generic throughput. Avoid adding Durable Objects solely because BK uses them. If write contention or real-time requirements justify coordination, document the consistency model, object key partition, retry behaviour and migration path before introducing them.

### System data classification

| Class | Examples | Storage and access |
| --- | --- | --- |
| Public | Approved page copy, price, image derivative | Cacheable projection only |
| Internal | Draft campaign, financial aggregates, unapproved content | Authenticated scoped application |
| Restricted | Reservation contact, consent and feedback with personal detail | Minimal retention, encrypted transport, restricted access |
| Secret | Signing keys, tokens, recovery codes | Managed secret store, never Git or Notion |
| Recovery | Encrypted exports and inventory | Separate restricted destination and restore audit |

Data moves between these classes only through explicit policy. Uploading a photograph does not make it public; a reviewed derivative becomes eligible for publication when the rights status and placement are approved. A contact captured for a booking does not become a marketing contact without separate consent where required. An internal figure does not become a public success claim without verification and approval. These separations are critical to both architecture and trust.

## Cross-context consistency and event contracts

```mermaid
sequenceDiagram
    participant U as Visitor
    participant W as Worker API
    participant D as D1
    participant S as Staff
    participant Q as Outbox
    U->>W: Reservation request with idempotency key
    W->>D: Insert pending request and event
    D-->>W: Committed reference
    W-->>U: Pending, not confirmed
    S->>W: Confirm expected revision
    W->>D: Guard state and capacity, commit
    W->>Q: Durable notification intent
    Q-->>S: Delivery or manual follow-up status
```

Do not make business truth depend on delivery of a notification. An application-level event carries event ID, occurrence time, entity ID, revision, actor category, correlation ID and event kind. Sensitive payloads remain in the owning context and are retrieved only by authorized consumers. If an event is retried, its key must yield the same result or a clearly identified conflict. Report aggregation consumes committed facts and records its last processed checkpoint. Event order is not guaranteed across unrelated entities; use per-entity revision and explicit transition guards. A consumer must tolerate duplicate delivery, delayed execution and retry after a partial failure. A failed side effect must not roll back a previously communicated confirmed state without an explicit business correction.

## Architecture review questions and release matrix

| Review domain | Required evidence | Stop condition |
| --- | --- | --- |
| UX and accessibility | Actual Thai/English pages, keyboard and iPad proof | Essential action unusable |
| Consistency | Reservation and voucher concurrency test | Duplicate or lost allocation |
| Security | Capability matrix, session and upload tests | Unauthorized disclosure |
| Privacy | Retention decisions, minimization and export checks | Unapproved collection |
| Reliability | Isolated backup restore and rollback rehearsal | No recoverable verified copy |
| Data correctness | Source reconciliation and currency/time tests | Incorrect public price or report |
| Commercial readiness | Real approved menu, photos, policy and accounts | Fabricated or unauthorized content |
| Operations | PC-off iPad acceptance and fallback procedure | Essential task requires terminal |

### Explicit non-goals

No payment gateway, accounting replacement, inventory system, surveillance, scraping private social accounts, biometric identification, automated ad spending, or predictive AI decision on business closure. No full real-time ordering until a separately approved pilot. No public claims of organic ingredients, special events, guaranteed savings or actual restaurant capacities without proof. No version drift through ad hoc edits in Notion.

### Evidence references

The existing BK architecture, release, QA, security and backup documents are engineering references only. Consult [BK v3/develop](https://github.com/admindeveloper4562/bk-sports-complex/tree/v3/develop) and check current [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/), [D1 documentation](https://developers.cloudflare.com/d1/), [R2 documentation](https://developers.cloudflare.com/r2/), [GitHub Actions documentation](https://docs.github.com/actions), and [WCAG 2.2](https://www.w3.org/TR/WCAG22/) before coding platform-specific details. The links are reference destinations, not assertions that current provider limits have been verified.

## Visual architecture reference — v0.1.0

<embed source="notion-file-block://4246d0ef-3a02-81d8-8fa3-d105480f9c55/ce1d5a7a-b0f2-44c2-8ecb-fe3ff89bc777?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-architecture-visual-v0.1.0.html" />

Diagram is a design reference, not evidence of deployed infrastructure.
