<b>Document ID:</b> NONNA-SPEC-04 · <b>Version:</b> 0.1.0 · <b>Baseline:</b> 0.1.0 · <b>Status:</b> frozen specification (owner acceptance pending)

Created <date start="2026-11-26" />. Do not edit this page after publication; submit a separately versioned change request. Related: <mention url="https://app.notion.com/p/4246d0ef3a028150a577f65da34c8993">PROJECT NONNA — Digital Transformation & Growth | v0.1.0</mention>.

## Stack and build

React, Vite, TypeScript strict, Tailwind, shadcn/ui where suitable, Motion, TanStack Query, Zod, Hono, Wrangler, D1, R2, Vitest, Playwright, GitHub Actions. Pin supported versions and lockfile after compatibility check; do not guess current versions. Node LTS supported by toolchain. Keep dependencies minimal.

```txt
apps/web, apps/admin, apps/staff
packages/ui, design-tokens, i18n, contracts, validation
src/worker.ts, routes/, middleware/, modules/, integrations/
migrations/, tests/unit, integration, e2e, security, performance
scripts/, docs/, .github/workflows/
PRD.md, AGENTS.md, TASKS.md, CHANGELOG.md, release-manifest.json
```

## Modules and contracts

Auth owns identity/session/RBAC; content owns page revisions and publication; menu owns categories/items/translations/availability; media owns rights, keys and derivatives; reservation owns request state and capacity; campaign owns source codes and redemptions; analytics owns deduped events and aggregated metrics; feedback owns surveys; operations owns audit/health/jobs/export. Routes call services, services call repositories, adapters isolate providers. Shared validation schemas and generated types prevent frontend/backend drift. No module bypasses authorisation.

## Runtime behaviour

Static hashed assets immutable cache; HTML revalidation with locale and content revision keys; admin and PII no-store; safe image resizing and lazy loading; fallback when integrations fail. Avoid client secrets and public database endpoints. All timestamps UTC, display Asia/Bangkok; money integer satang, currency THB; IANA locale names; identifiers UUID or equivalent stable opaque IDs. Use request IDs, structured sanitized logging and bounded retries with jitter. Jobs idempotent and observable; retries never duplicate bookings or redemptions.

## iPad maintenance

Browser CMS supports all public settings, media, translation and reports. GitHub PR review, browser editing and cloud coding when available; Actions run build/test without local terminal. Cloudflare dashboard rollback and documented isolated restore; no arbitrary SQL console exposed to marketing staff. Export CSV and printable reports. Test authentication recovery without PC.

## Config

Separate local/staging/prod bindings, database and buckets; environment flags, feature flags default off until approved. Secret variables names only: session signing, optional LINE token, email API key, backup encryption key, monitoring webhook. Store in managed secret store. No secret dump in logs. Build pipeline pins SHA and release version, validates manifest, checks migrations and deploys immutable candidate.

## Nonfunctional

Target LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 at p75 after sufficient field data; prelaunch lab proxies, not false field claims. WCAG 2.2 AA target; keyboard/touch, reduced motion, text zoom. No critical vulnerability; budget for images and scripts. Proposed 99.9% uptime target, not SLA. Backup/recovery objectives to be agreed.

## Version history

0.1.0 — Initial immutable specification. Proposed design/targets require owner validation where indicated.

# Expanded technical implementation dossier — v0.1.0

This is the explicitly authorized baseline completion before the final specification freeze. The initial technical summary above is preserved. This expansion is a normative design and implementation contract, not completed software. Existing PRD priorities and owner approval requirements are unchanged. Proposed thresholds and example payload values are synthetic and not actual café data. Exact dependency versions and provider limits must be verified during implementation, pinned in the lockfile, and tested in the chosen runtime.

<table-of-contents />

## 1. Repository and build contract

Use a TypeScript workspace with three application surfaces sharing design tokens and contracts, one Worker deployment and separate environment bindings. The source hierarchy must communicate domain ownership. Avoid duplicate V1/V2 compatibility code from the BK reference; legacy compatibility is introduced only for an actual contract migration. Use a single dependency lockfile. Developer Node LTS, package manager version and Wrangler version are recorded in the manifest; avoid global-tool assumptions. Browser admin and public assets are separately split to avoid loading heavy dashboard libraries on customer pages.

```txt
nonna/
  apps/web/src/{routes,components,content,styles}
  apps/admin/src/{features,forms,layout,queries}
  apps/staff/src/{reservations,redemptions,layout}
  packages/ui/{components,tokens,motion}
  packages/contracts/{api,events,errors,schemas}
  packages/i18n/{catalogs,formatters,locale-manifest}
  src/worker.ts
  src/middleware/{request-id,auth,policy,csrf,limits,errors}
  src/modules/{auth,content,menu,media,reservation,campaign,analytics,feedback,operations}
  src/integrations/{line,email,provider-common}
  migrations/
  tests/{unit,integration,e2e,security,performance}
  docs/baseline/0.1.0/
  docs/changes/
  scripts/{verify-baseline,release-manifest,smoke}
  .github/workflows/{pr,staging,release,backup-verify}
  package.json
  package-lock.json
  wrangler.jsonc
  tsconfig.json
  AGENTS.md
```

| Layer | Required dependency direction | Forbidden shortcut |
| --- | --- | --- |
| React UI | Typed client and shared schemas | Direct D1 access or server secrets |
| Route handlers | Middleware then service | Business rules duplicated in handlers |
| Domain service | Domain contracts and repository ports | Direct access to another module's tables |
| Repository | Parameterized SQL, transactions or guarded statements | Concatenated user input into SQL |
| Integration adapter | Provider-specific transport | Direct client-side provider credential |
| Scheduled jobs | Idempotent domain service or outbox | Untracked arbitrary data mutations |
| Tests | Synthetic environment | Production data fixtures |
| Build workflow | Exact SHA and lockfile | Mutable unreviewed artifact |

## 2. Runtime pipeline

```mermaid
flowchart TD
    R[Incoming request] --> I[Request ID and error boundary]
    I --> L[Route classification and limits]
    L --> A{Protected route?}
    A -- Yes --> S[Session and capability]
    A -- No --> V[Public input validation]
    S --> C[CSRF and resource scope]
    C --> V
    V --> D[Domain service]
    D --> Q[Repository or adapter]
    Q --> D
    D --> O[Typed response]
    O --> H[Cache and security headers]
    H --> R2[Browser]
```

Middleware order must be tested rather than assumed. Error boundary catches internal exceptions, logs redacted request context, then returns stable public code and correlation ID. Authentication derives actor from server-side session, never request JSON. Capability and resource checks precede writes. Body validation and size limits are applied before large parsing. Security headers are route appropriate; protected responses are no-store. Public requests without cookies must not accidentally receive authenticated content. Public static assets use hashed filenames and immutable caching; dynamic content uses revision-based validators and locale-aware revalidation.

## 3. Shared type conventions

```ts
type Locale = "th-TH" | "en" | "de-DE" | "zh-Hans";
type Money = { currency: "THB"; amountSatang: number };
type ReservationState =
  | "pending" | "confirmed" | "declined" | "cancelled"
  | "expired" | "arrived" | "no_show";
type ErrorEnvelope = {
  code: string;
  message: string;
  requestId: string;
  fieldErrors?: Record<string, string>;
};
type MutationResult<T> = {
  data: T;
  revision: number;
  requestId: string;
};
```

All public-facing dates use explicit Thai local display, persisted UTC for instants; business dates are separate calendar fields. Monetary values are safe integer satang with validation, no floating-point persistence. Null means unknown or not applicable; zero means observed zero. IDs are opaque, stable and not authority. Revisions are positive monotonically increasing values per entity; API input is validated even when TypeScript compiles. Reject unexpected privileged fields. Public responses contain only an explicit allowlist. Stable error codes are localized by clients; human-readable Thai and English copy must not leak internals.

## 4. Endpoint and workflow implementation catalogue

The following contracts refine the existing API and technical baseline. Internal route names are proposed implementation details and must be aligned with the frozen API document; any incompatible change requires explicit change control. No endpoint is assumed deployed. Each contract provides role, input, output, persistence, error and recovery semantics. Limits shown as configuration must be established with actual business and platform requirements before enabling the feature.

## T01 — Public page rendering

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | GET / and GET /api/v1/public/pages/:slug |
| Required actor | public |
| Request fields | locale enum th-TH/en/de-DE/zh-Hans; slug ASCII normalized; route supplied by manifest |
| Successful response | 200 with published page id, revision, locale, structured blocks, SEO metadata and approved media refs; 404 for unknown/unpublished locale |
| Persistence and dependencies | pages, content\_revisions, media\_derivatives, placements |
| Failure statuses | unknown slug -> 404; incomplete locale -> 404 or explicit approved fallback; upstream failure -> safe maintenance or last known valid published content |
| Cache, retry and recovery | Cache only public responses by canonical URL, locale, revision and encoding; purge or revalidate on publish; never cache authenticated previews |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: resolve locale and canonical route; validate slug; fetch published revision and permitted assets; render indexable HTML; emit appropriate cache validator. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is pages, content\_revisions, media\_derivatives, placements. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: unknown slug -> 404; incomplete locale -> 404 or explicit approved fallback; upstream failure -> safe maintenance or last known valid published content. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. Cache only public responses by canonical URL, locale, revision and encoding; purge or revalidate on publish; never cache authenticated previews. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | Render Thai root without JS, English canonical path, unavailable German/Chinese, stale revision after publish, invalid slug and injection attempt |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | public-page-render duration, response status, cache age, revision and route id |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Do not publish unverified hours, location, business claims or assets.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T02 — Menu list and search

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | GET /api/v1/public/menu |
| Required actor | public |
| Request fields | locale, optional category id, search query up to 80 chars, bounded cursor or page size |
| Successful response | 200 categories, localized items, priceSatang, currency THB, availability, approved derivative and dietary note only if reviewed |
| Persistence and dependencies | menu\_categories, menu\_items, menu\_translations, media\_assets |
| Failure statuses | 400 invalid query; 404 unknown category if required; 503 unavailable with safe fallback |
| Cache, retry and recovery | public cache short-lived by locale and revision; sold-out changes invalidate menu cache; never reuse unapproved draft prices |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: read active categories and published translations; normalize Unicode for search; stable sort; use bound query parameters; serialize safe integer values. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is menu\_categories, menu\_items, menu\_translations, media\_assets. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 400 invalid query; 404 unknown category if required; 503 unavailable with safe fallback. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. public cache short-lived by locale and revision; sold-out changes invalidate menu cache; never reuse unapproved draft prices. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | Thai combining marks search, English search, zero price only if explicitly allowed, unavailable item and large query |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | menu route p95, item count, search empty result, revision age |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> No allergens inferred; no invented food or prices.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T03 — Menu item admin edits

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | PATCH /api/v1/admin/menu/items/:id |
| Required actor | manager or owner capability menu.write |
| Request fields | id, expectedRevision integer, categoryId, priceSatang integer, availability boolean, translation patch; reject unknown fields |
| Successful response | 200 new revision and persisted values, actor audit ref; 409 conflict with latest safe revision |
| Persistence and dependencies | menu\_items, menu\_translations, audit\_events |
| Failure statuses | 403 missing role; 409 stale revision; 422 invalid price or category; 503 write failure |
| Cache, retry and recovery | no-store; publish approved translation separately if review required; preserve current public values when approval missing |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate allowed fields and category, image rights and currency; check revision in guarded write; append audit; return new projection. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is menu\_items, menu\_translations, audit\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 403 missing role; 409 stale revision; 422 invalid price or category; 503 write failure. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. no-store; publish approved translation separately if review required; preserve current public values when approval missing. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | two managers edit same item, malformed money, negative and fractional satang, denied marketing role, disabled dish |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | revision conflicts, failed validation, availability updates and audit record coverage |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> A stale browser cannot overwrite a newer approved price without reloading and review.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T04 — CMS draft editing

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | PATCH /api/v1/admin/content/:id |
| Required actor | content.write |
| Request fields | expectedRevision, locale, ordered allowlisted block objects, title, slug, meta, referenced asset IDs |
| Successful response | 200 draft revision, validation messages and last saved time; 409 if stale |
| Persistence and dependencies | pages, content\_revisions, placements, audit\_events |
| Failure statuses | 422 invalid block or unsupported external link; 409 stale; 403 restricted; 413 oversized |
| Cache, retry and recovery | private no-store preview; local draft only if safe non-PII; server returns last durable save state |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: verify author capability; validate structural block schema and link URLs; create revision; save safe draft; keep published pointer unchanged. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is pages, content\_revisions, placements, audit\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 422 invalid block or unsupported external link; 409 stale; 403 restricted; 413 oversized. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. private no-store preview; local draft only if safe non-PII; server returns last durable save state. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | edit from iPad, autosave interruption, stale edit from another device, stored XSS payload, unpublished locale |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | draft save latency, conflicting edits and draft recovery rate |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Never execute arbitrary custom HTML or JavaScript in CMS blocks.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T05 — CMS publish and rollback

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/admin/content/:id/publish |
| Required actor | content.publish |
| Request fields | revisionId, locale, approval evidence, expectedCurrentRevision, optional publish schedule |
| Successful response | 200 published revision, prior revision, canonical route and cache invalidation result |
| Persistence and dependencies | content\_revisions, pages published pointer, media rights, audit\_events |
| Failure statuses | 409 stale published pointer; 422 missing rights or translation review; 403 no publisher; 503 retry safe |
| Cache, retry and recovery | old version preserved; rollback is an audited new publication pointer to a permitted revision; invalidate route and sitemap |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate approved text and every placement; ensure revision not superseded; atomic pointer change with audit; trigger cache invalidation idempotently. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is content\_revisions, pages published pointer, media rights, audit\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 409 stale published pointer; 422 missing rights or translation review; 403 no publisher; 503 retry safe. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. old version preserved; rollback is an audited new publication pointer to a permitted revision; invalidate route and sitemap. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | publish rights-approved photo; reject draft asset; old/new parallel publication; rollback after changed hours; public cache refresh |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | publishing failures, revision pointer and invalidation delay |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Rollback must not expose an asset whose permission has since been revoked.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T06 — Media upload initiation

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/admin/media/uploads |
| Required actor | media.upload |
| Request fields | filename metadata, declared type, size bytes, checksum optional, source URL, rights state, permitted scope; use max-size configuration |
| Successful response | 201 asset id, private upload target or signed URL with short expiry, limits, completion token |
| Persistence and dependencies | media\_assets pending record, R2 private object, upload ledger |
| Failure statuses | 413 size; 415 unsupported type; 429 quota; 403 invalid role; 410 expired upload |
| Cache, retry and recovery | private no-store; never expose bucket credentials; expired uploads cleaned under approved retention |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: authorize actor, check size/type and quota, create pending record with random key, grant limited upload, verify completion independently. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is media\_assets pending record, R2 private object, upload ledger. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 413 size; 415 unsupported type; 429 quota; 403 invalid role; 410 expired upload. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. private no-store; never expose bucket credentials; expired uploads cleaned under approved retention. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | upload from iPad Files and Photos, oversized file, forged key, expired target, interrupted connection and duplicate checksum |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | upload attempts, rejected payload, orphan age and transfer errors |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Declared extension is not evidence of safe file content.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T07 — Media finalization and derivatives

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/admin/media/:id/finalize |
| Required actor | media.upload |
| Request fields | asset ID, completion token, checksum, byte count; server validates content type, dimensions and permitted format |
| Successful response | 200 verified private asset and derivative status; 202 when processing remains pending |
| Persistence and dependencies | R2 original, media\_assets, media\_derivatives, job\_runs |
| Failure statuses | 422 checksum or malformed bytes; 409 duplicate or state conflict; 503 processing failure |
| Cache, retry and recovery | retry idempotently by asset ID and derivative version; never serve original as public fallback |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: read object metadata and safe header; verify hash and dimensions within limits; quarantine unsafe input; queue bounded derivative generation; record actual output checksums. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is R2 original, media\_assets, media\_derivatives, job\_runs. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 422 checksum or malformed bytes; 409 duplicate or state conflict; 503 processing failure. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. retry idempotently by asset ID and derivative version; never serve original as public fallback. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | spoofed MIME, decompression bomb bounds, duplicate finalize, missing object and interrupted derivative job |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | derivative backlog, processing duration and checksum mismatch |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> AI enhancement uses uploaded authorized source and preserves reality; do not manufacture real venue details.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T08 — Media rights and publication

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/admin/media/:id/approve |
| Required actor | media.approve |
| Request fields | rightsHolder, evidenceReference, allowedChannels, approval decision, expiry optional, reviewer and expected revision |
| Successful response | 200 rights state and audit reference; eligible public derivatives only if approved |
| Persistence and dependencies | media\_assets rights record, media\_derivatives, placements |
| Failure statuses | 422 incomplete permission; 409 stale review; 403 unauthorized; revoked rights -> block new publication |
| Cache, retry and recovery | rights revocation disables public serving and triggers review of affected pages; preserve private provenance |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: separate upload from approval; validate evidence, reviewer role and consent restrictions; record review; invalidate references on restriction. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is media\_assets rights record, media\_derivatives, placements. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 422 incomplete permission; 409 stale review; 403 unauthorized; revoked rights -> block new publication. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. rights revocation disables public serving and triggers review of affected pages; preserve private provenance. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | unknown permission cannot publish, revoked rights affects old page, identifiable customer restriction and expired license |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | pending review age, revoked asset exposure and affected pages |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Historical Facebook/Instagram/public web photos are not automatically commercially licensed.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T09 — Reservation create

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/reservations |
| Required actor | public with abuse controls |
| Request fields | date local ISO, time HH:mm, partySize integer within approved limits, name/contact minimal, optional short note, consent notice version, idempotency key |
| Successful response | 201 pending reference, public status token, requested local time and explicit not-confirmed message |
| Persistence and dependencies | reservation\_requests, reservation\_events, idempotency ledger, optional notification outbox |
| Failure statuses | 400 malformed; 422 closed date or invalid party; 409 same key different payload; 429 abuse; 503 unavailable |
| Cache, retry and recovery | return same response for exact replay; pending state survives provider failure; show approved phone/LINE fallback |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate calendar/time and business config, normalize local time to UTC, enforce lead window, atomically store pending and event; never promise availability. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is reservation\_requests, reservation\_events, idempotency ledger, optional notification outbox. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 400 malformed; 422 closed date or invalid party; 409 same key different payload; 429 abuse; 503 unavailable. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. return same response for exact replay; pending state survives provider failure; show approved phone/LINE fallback. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | midnight boundary, same-key retries, malformed contact, disabled booking, closed day and consent notice |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | pending creation latency, failed submissions, duplicate replay and source attribution completeness |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Public token is opaque, high entropy, expiry-bound; no sensitive data in URL query.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T10 — Public reservation status

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | GET /api/v1/reservations/:token |
| Required actor | public bearer token limited to its own status |
| Request fields | opaque URL-safe token hashed at rest; reject invalid length/format; no contact search |
| Successful response | 200 requested date/time, party size if allowed, status and public-facing next steps; no internal notes |
| Persistence and dependencies | reservation\_requests, token digest and expiry |
| Failure statuses | 404 for missing/expired/invalid token, 429 abuse, 503 outage |
| Cache, retry and recovery | no-store, avoid referrer leakage, generic not-found; allow approved manual contact route |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: hash token, match expiry, read limited projection; never reveal identity or other reservations. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is reservation\_requests, token digest and expiry. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 404 for missing/expired/invalid token, 429 abuse, 503 outage. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. no-store, avoid referrer leakage, generic not-found; allow approved manual contact route. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | guessing token, expired token, another party data, cancelled booking and safe referrer policy |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | status reads, rate-limit hits, token lookup failures |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Do not expose customer name, phone, staff notes or internal capacity.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T11 — Staff reservation queue

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | GET /api/v1/staff/reservations |
| Required actor | [staff.read](http://staff.read) scoped |
| Request fields | date range bounded, state filter, zone optional, pagination cursor; role and venue scope from session |
| Successful response | 200 authorized queue with minimal contact, status and revision, counts and next cursor |
| Persistence and dependencies | reservation\_requests, zones, role\_permissions |
| Failure statuses | 401 expired session; 403 scope; 400 range too broad; 503 DB unavailable |
| Cache, retry and recovery | no-store; manual approved schedule fallback; never export unrestricted queue to marketing user |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: apply scope in query, return stable pagination; sort by requested time and created time; omit unnecessary personal info. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is reservation\_requests, zones, role\_permissions. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 401 expired session; 403 scope; 400 range too broad; 503 DB unavailable. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. no-store; manual approved schedule fallback; never export unrestricted queue to marketing user. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | cross-role access, date boundaries, large page size, stale filters and staff iPad portrait layout |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | queue latency, stale requests and pending counts |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> No customer contacts visible to marketing or analytics roles.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T12 — Confirm, decline and cancel

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | PATCH /api/v1/staff/reservations/:id/status |
| Required actor | reservation.manage |
| Request fields | action enum confirm/decline/cancel/arrive/no\_show; expectedRevision; actual zone/capacity for confirm; reason code |
| Successful response | 200 committed status, new revision, allocation and notification intent status; 409 current revision/state conflict |
| Persistence and dependencies | reservation\_requests, reservation\_events, allocations, outbox, audit\_events |
| Failure statuses | 409 concurrent state/capacity conflict; 422 invalid transition; 403 forbidden; 503 write failure |
| Cache, retry and recovery | reload actual status; no manual override of overcapacity without approved policy; failed notification leaves committed state visible |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: check actor scope; validate legal transition; capacity guard and write atomic; unique event identity; enqueue notify intent after durable state. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is reservation\_requests, reservation\_events, allocations, outbox, audit\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 409 concurrent state/capacity conflict; 422 invalid transition; 403 forbidden; 503 write failure. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. reload actual status; no manual override of overcapacity without approved policy; failed notification leaves committed state visible. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | two staff confirm same request, two overlap bookings, cancel releases capacity, repeated arrival, expired request |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | confirmation time, conflicts, lost-notification count, status transition errors |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Reservation availability is owner-configured; pending is not allocated or guaranteed.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T13 — Campaign create and activate

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/admin/campaigns |
| Required actor | campaign.write then campaign.approve for activation |
| Request fields | slug, Thai title, locale variants, platform, approved offer terms, start/end UTC, budget satang, destination allowlist |
| Successful response | 201 draft campaign; activation returns approved state, UTM URL, QR export and audit |
| Persistence and dependencies | campaigns, vouchers, content\_calendar, audit\_events |
| Failure statuses | 409 duplicate slug; 422 invalid dates/terms; 403 budget approval absent; 503 failure |
| Cache, retry and recovery | paused/ended links preserve attribution and show honest expired offer; no redirect to arbitrary destination |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: normalize unique slug; validate valid interval and approved destination; separate draft from activation; generate link server-side. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is campaigns, vouchers, content\_calendar, audit\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 409 duplicate slug; 422 invalid dates/terms; 403 budget approval absent; 503 failure. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. paused/ended links preserve attribution and show honest expired offer; no redirect to arbitrary destination. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | QR decode, unique slug, invalid destination, expiry, disabled promotion, unauthorized activation |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | active campaign count, broken links, approval delay and tracked landing visits |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> No automated budget spend, no offer promised without owner authorization.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T14 — Voucher redemption

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/admin/campaigns/:id/redeem |
| Required actor | redemption.write staff |
| Request fields | voucher code, optional reservation ID, optional POS transaction reference, guest count, idempotency key |
| Successful response | 200/201 redemption receipt with eligibility and count; replay returns same committed receipt |
| Persistence and dependencies | vouchers, redemptions, reservation\_requests, audit\_events |
| Failure statuses | 409 used/limit/conflict; 422 expired or wrong campaign; 403 denied; 503 retryable |
| Cache, retry and recovery | do not double-count repeated scans; correction through authorized append-only event; reconciliation report |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: hash normalized code; check validity, campaign active and usage constraints; guarded atomic insert and counter update if applicable. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is vouchers, redemptions, reservation\_requests, audit\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 409 used/limit/conflict; 422 expired or wrong campaign; 403 denied; 503 retryable. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. do not double-count repeated scans; correction through authorized append-only event; reconciliation report. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | concurrent redemption final slot, duplicate key, expired code, invalid campaign, manual correction |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | redemptions, duplicate attempts, unmatched transaction refs and rejected codes |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Voucher is not proof of profit or incrementality; report provenance.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T15 — Analytics collection

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/events |
| Required actor | public minimal, rate limited |
| Request fields | event enum page\_view/menu\_view/reservation\_start/directions\_click and approved others; route id, locale, campaign code, event key, timestamp bounded |
| Successful response | 202 or 204 accepted/disabled; no private data returned |
| Persistence and dependencies | analytics\_events, dedupe key, aggregate projection |
| Failure statuses | 400 invalid; 429 limit; 503 optional collection unavailable; client must not block customer journey |
| Cache, retry and recovery | best-effort client, no repeated infinite send; honor collection disable/consent; no raw query/referrer containing PII |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate enum and shape, strip unapproved fields, limit body and rate, dedupe, write asynchronously only if durable semantics clear. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is analytics\_events, dedupe key, aggregate projection. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 400 invalid; 429 limit; 503 optional collection unavailable; client must not block customer journey. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. best-effort client, no repeated infinite send; honor collection disable/consent; no raw query/referrer containing PII. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | duplicate event keys, malformed timestamps, injected contact data, bot burst, analytics disabled |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | rejection and dedupe rate, aggregation lag, collection coverage |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> No device fingerprint or customer contact storage in analytics.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T16 — Daily metrics entry

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | PUT /api/v1/admin/metrics/daily/:date |
| Required actor | metrics.write manager |
| Request fields | date ICT, revenueSatang integer, guests/transactions optional integers, adCostSatang, source type and reference, verification state, expectedRevision |
| Successful response | 200 revisioned daily metrics and computed derived values only when denominator known |
| Persistence and dependencies | daily\_metrics, audit\_events, provenance ledger |
| Failure statuses | 409 stale revision; 422 invalid source/negative count; 403 marketing write not delegated |
| Cache, retry and recovery | unknown values remain null, not zero; protect raw source files; never overwrite historic verified figures silently |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate currency, date, nonnegative values and source, enforce unique date/revision, retain correction history. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is daily\_metrics, audit\_events, provenance ledger. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 409 stale revision; 422 invalid source/negative count; 403 marketing write not delegated. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. unknown values remain null, not zero; protect raw source files; never overwrite historic verified figures silently. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | zero guests, missing spend, duplicate entry, late correction, timezone date and role rejection |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | verified days, missing fields, reconciliation difference and edit count |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Owner's POS or approved evidence is authoritative; no fake baseline.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T17 — Reporting and export

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | GET /api/v1/admin/reports |
| Required actor | [report.read](http://report.read) with aggregate or owner export scope |
| Request fields | date range, granularity, source/campaign filter, metric names; bounded page/export |
| Successful response | 200 aggregate and provenance, denominator definitions, missing data flags, CSV or printable output by explicit choice |
| Persistence and dependencies | daily\_metrics, aggregated analytics, redemptions, reservation events |
| Failure statuses | 400 range or unknown metric; 403 forbidden detailed export; 503 query failure |
| Cache, retry and recovery | no-store; cache only scoped derived aggregates if safe; no claim of causal lift from source attribution |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: compute integer totals, ratios safely, distinguish source and verified visits; authorized export; neutralize CSV formula cells. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is daily\_metrics, aggregated analytics, redemptions, reservation events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 400 range or unknown metric; 403 forbidden detailed export; 503 query failure. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. no-store; cache only scoped derived aggregates if safe; no claim of causal lift from source attribution. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | zero denominator, holiday comparison, CSV formula injection, no PII marketing export and rounding |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | report generation p95, missing days, failed export and reconciliation checks |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Contribution estimate = incremental revenue × approved margin minus incremental cost; not net profit.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T18 — Feedback submit

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/feedback |
| Required actor | public with abuse limit |
| Request fields | rating integer 1–5, approved category, optional comment max configured length, notice version |
| Successful response | 201 acknowledgement and anonymous reference if needed |
| Persistence and dependencies | feedback, moderation status and aggregate projection |
| Failure statuses | 422 invalid rating; 429 rate limit; 413 large comment; 503 unavailable |
| Cache, retry and recovery | do not force identity; staff follow-up optional only through approved consent; no public raw comment |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate rating/category, sanitize display, reject oversized input, store minimal optional comment; flag sensitive/abusive comment. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is feedback, moderation status and aggregate projection. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 422 invalid rating; 429 rate limit; 413 large comment; 503 unavailable. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. do not force identity; staff follow-up optional only through approved consent; no public raw comment. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | HTML/script payload, contact accidentally entered, anonymous submit, missing rating and abuse burst |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | feedback volume, moderation backlog and aggregate rating |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Invite all customers neutrally; never reward positive-only reviews.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T19 — Authentication and session

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/auth/session or approved managed identity callback |
| Required actor | identity provider and application session middleware |
| Request fields | verified provider assertion or code, state/nonce, PKCE where applicable, issuer/audience/expiry, CSRF and redirect allowlist |
| Successful response | session cookie HttpOnly Secure appropriate SameSite and server-side session record, safe redirect |
| Persistence and dependencies | users, sessions, role permissions, provider config secrets |
| Failure statuses | 401 invalid or expired; 403 disabled/unapproved user; 429 rate limit; 503 provider unavailable |
| Cache, retry and recovery | no-store; do not leak whether arbitrary email exists; documented owner recovery via approved channel |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate provider response, bind account to approved identity, enforce MFA for privileged roles, rotate session, record audit. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is users, sessions, role permissions, provider config secrets. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 401 invalid or expired; 403 disabled/unapproved user; 429 rate limit; 503 provider unavailable. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. no-store; do not leak whether arbitrary email exists; documented owner recovery via approved channel. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | expired assertion, forged state, session fixation, logout/revocation, MFA recovery and disabled user |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | auth errors, session age, recovery test and suspicious login events |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Do not build weak custom password authentication simply to meet deadline.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T20 — Role changes and owner protection

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | PATCH /api/v1/admin/users/:id |
| Required actor | owner or explicitly delegated identity administrator |
| Request fields | role enum, active boolean, expectedRevision, reason, confirmation and capability |
| Successful response | 200 role/status revision and audit; affected sessions revoked or revalidated |
| Persistence and dependencies | users, role\_permissions, sessions, audit\_events |
| Failure statuses | 403 attempted privilege escalation; 409 concurrent update or last owner; 422 unsupported role |
| Cache, retry and recovery | no-store; user notified through approved channel if appropriate; preserve prior role in audit |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: check administrator authority, prevent last active owner removal, validate capability subset, atomically update and revoke. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is users, role\_permissions, sessions, audit\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 403 attempted privilege escalation; 409 concurrent update or last owner; 422 unsupported role. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. no-store; user notified through approved channel if appropriate; preserve prior role in audit. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | last owner disable, self-escalation, role revocation active session, marketing denied user listing |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | role change events, denied escalation and stale sessions |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Staff never inherit owner rights through UI defaults.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T21 — Business configuration and feature switch

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | PATCH /api/v1/admin/settings |
| Required actor | settings.write owner/manager as delegated |
| Request fields | expectedRevision, approved field allowlist: hours, contact, venue display, booking enabled, capacity policy and locale publish state |
| Successful response | 200 validated settings revision, effective flags and audit record |
| Persistence and dependencies | settings\_revisions, public projection, feature flag state |
| Failure statuses | 422 invalid schedule; 409 stale; 403 unsafe field; 503 failure |
| Cache, retry and recovery | retain prior valid config; emergency disable booking independent of deployment; record reason |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: validate schedule exceptions and current approved facts, ensure capability prerequisites, persist new revision; invalidate dependent public views. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is settings\_revisions, public projection, feature flag state. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 422 invalid schedule; 409 stale; 403 unsafe field; 503 failure. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. retain prior valid config; emergency disable booking independent of deployment; record reason. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | closed days, midweek hours, invalid capacity, enable unqualified feature, disabled reservations and cache propagation |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | config revision, emergency switch propagation and validation errors |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> No CMS controls for DNS, secret values, billing or raw SQL.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T22 — Notification outbox

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | scheduled internal job; approved webhook route /api/v1/integrations/:provider/webhook |
| Required actor | internal scheduled identity or verified provider |
| Request fields | event id, template id, locale, destination ref, provider receipt; signed webhook and bounded timestamp |
| Successful response | durable job outcome queued/sent/delivered/failed/manual\_followup; webhook safe ack |
| Persistence and dependencies | outbox, job\_runs, provider\_events, reservation\_events |
| Failure statuses | provider timeout -> retry; permanent refusal -> manual; invalid signature -> 401; duplicate callback -> ack existing |
| Cache, retry and recovery | bounded exponential backoff and maximum attempts; dead letter/manual queue; no duplicate confirmation |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: claim lease and idempotency key, fetch minimal destination, render approved template, call provider with timeout, persist result; verify callbacks. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is outbox, job\_runs, provider\_events, reservation\_events. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: provider timeout -> retry; permanent refusal -> manual; invalid signature -> 401; duplicate callback -> ack existing. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. bounded exponential backoff and maximum attempts; dead letter/manual queue; no duplicate confirmation. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | duplicate callback, wrong signature, timeout after send, revoked provider, no consent for marketing |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | oldest outbox, delivery failures, retries and manual followup count |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> No notification claim until delivery evidence; business status independent from provider.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T23 — Scheduled aggregate and retention jobs

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | scheduled Worker handler |
| Required actor | internal runtime |
| Request fields | job type, schedule timestamp, environment, period/cursor, lease and approved retention config |
| Successful response | job result with status, counters, checkpoint and failure reason |
| Persistence and dependencies | job\_runs, aggregate tables, retention ledger |
| Failure statuses | duplicate scheduler -> no-op; expired lease -> guarded retry; failure -> alert; missing retention policy -> no deletion |
| Cache, retry and recovery | retry from checkpoint with unique period key; never erase real records without approved policy and dry run |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: acquire guarded lease, process bounded batches, commit cursor and idempotent outputs, release lease; record dry-run for deletions. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is job\_runs, aggregate tables, retention ledger. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: duplicate scheduler -> no-op; expired lease -> guarded retry; failure -> alert; missing retention policy -> no deletion. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. retry from checkpoint with unique period key; never erase real records without approved policy and dry run. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | overlap job, partial batch crash, stale lease, timezone aggregation, retention disabled and dry run |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | last successful run, backlog, duration, error counts and lease age |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Scheduled jobs cannot mutate production beyond approved capabilities.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T24 — Backup manifest and recovery

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | approved scheduled/export workflow and restricted recovery dashboard |
| Required actor | owner-authorized recovery operator |
| Request fields | environment binding identifiers, schema and release version, backup date, object inventory, checksum and encryption reference |
| Successful response | verified backup manifest, isolated restore evidence, RPO/RTO observed, no exposed backup content |
| Persistence and dependencies | restricted backup destination, D1 supported export/backup, R2 inventory, release manifest |
| Failure statuses | missing key or mismatch -> stop; failed restore -> release blocked; wrong target -> deny |
| Cache, retry and recovery | manual recovery runbook on iPad; production restore separately approved after impact review; reconcile subsequent valid writes |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: use approved provider-supported method, verify checksum, encrypt export if applicable, record object inventory; restore into separate environment with integrations disabled. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is restricted backup destination, D1 supported export/backup, R2 inventory, release manifest. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: missing key or mismatch -> stop; failed restore -> release blocked; wrong target -> deny. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. manual recovery runbook on iPad; production restore separately approved after impact review; reconcile subsequent valid writes. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | restore clean database, verify critical relationships, media keys, backup access, no outbound notifications and owner recovery |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | backup age, last restore date, restore duration and verification result |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Do not expose arbitrary restore endpoint or destructive DB console in CMS.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T25 — Health and incident signals

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | GET /healthz; GET /api/v1/admin/health |
| Required actor | public liveness; [operations.read](http://operations.read) for detailed status |
| Request fields | request ID and environment; protected query with role; no user supplied probe destinations |
| Successful response | public minimal ok/unavailable; admin status of D1/R2/job/backup/feature flags and release SHA |
| Persistence and dependencies | health checks, sanitized logs, job and release records |
| Failure statuses | timeout -> degraded; telemetry provider unavailable -> manual checks; invalid role -> deny |
| Cache, retry and recovery | short-lived safe status cache; no secret env dumps; feature-level fallback not global failure |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: perform bounded dependency checks with no destructive side effects, redact details, return appropriate 503 for readiness when relevant. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is health checks, sanitized logs, job and release records. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: timeout -> degraded; telemetry provider unavailable -> manual checks; invalid role -> deny. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. short-lived safe status cache; no secret env dumps; feature-level fallback not global failure. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | public health disclosure, broken dependency, stale probe, job age, denied details and request ID |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | 5xx, dependency latency, health state, backup age, alert delivery |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> A healthy liveness response is not proof that bookings or database writes work.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T26 — Release artifact and documentation integrity

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | GitHub Actions workflow\_dispatch after approved PR |
| Required actor | authorized maintainers and protected environment |
| Request fields | target SemVer, exact SHA, lockfile hash, immutable specification manifest hashes, migration list, artifact digest, approval record |
| Successful response | candidate artifact, evidence bundle, release record, production smoke status |
| Persistence and dependencies | Git repository, Actions artifacts, protected tags, Cloudflare deploy metadata |
| Failure statuses | missing version/manifest mismatch -> fail; test failure -> block; stale approval -> block; migration failure -> halt |
| Cache, retry and recovery | previous compatible artifact and feature flags; database restore separately authorized; never rewrite baseline or release tag |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: checkout exact SHA, install pinned lockfile, typecheck/lint/test/build, verify baseline hashes, qualify staging, require approval then deploy exact artifact. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is Git repository, Actions artifacts, protected tags, Cloudflare deploy metadata. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: missing version/manifest mismatch -> fail; test failure -> block; stale approval -> block; migration failure -> halt. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. previous compatible artifact and feature flags; database restore separately authorized; never rewrite baseline or release tag. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | attempt edit frozen doc, duplicate version, mismatched SHA, failing QA, protected deployment and rollback rehearsal |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | workflow state, artifact digest, release and rollback record completeness |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> The owner controls production mutation, paid services, remote schema and domain changes.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T27 — Localization review and publishing

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | POST /api/v1/admin/translations/:id/approve |
| Required actor | [translation.review](http://translation.review) and content.publish as appropriate |
| Request fields | entityId, locale, sourceRevision, translationRevision, reviewer, review decisions |
| Successful response | approved translation state; public visibility only after explicit locale publication |
| Persistence and dependencies | content\_revisions, menu\_translations, locale settings and audit |
| Failure statuses | 409 source changed; 422 missing required fields; 403 not reviewer; unsupported locale -> reject |
| Cache, retry and recovery | retain previous reviewed translation if safe; mark stale; unpublished German/Chinese hidden; no forced language redirect |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: Thai source is canonical; validate translation references current or explicitly accepted source; independent per-locale publish; update hreflang/sitemap. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is content\_revisions, menu\_translations, locale settings and audit. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: 409 source changed; 422 missing required fields; 403 not reviewer; unsupported locale -> reject. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. retain previous reviewed translation if safe; mark stale; unpublished German/Chinese hidden; no forced language redirect. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | Thai source updates after English review, missing allergen translation, CJK text, German wrap and language persistence |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | translation completeness and source drift; locale route errors |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> Machine translation is draft only for legal, allergens and factual business claims.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## T28 — iPad CMS offline and error UX

### Interface contract

| Item | Specification |
| --- | --- |
| Route / operation | admin routes and client mutation hooks |
| Required actor | authenticated role with browser session |
| Request fields | safe form draft, expectedRevision, network state, file selection and action confirmation |
| Successful response | clear unsaved/saving/saved/conflict status and retry action; committed server revision |
| Persistence and dependencies | browser ephemeral draft where safe; authoritative D1; media upload ledger |
| Failure statuses | offline, Safari tab eviction, expired session, upload interruption and iPad keyboard overlap |
| Cache, retry and recovery | prompt retry/re-auth; never store private contacts in localStorage; use explicit manual fallback; touch navigation works portrait/landscape |

### Implementation procedure

The route handler for this operation must first classify the request, enforce the indicated actor capability and validate the complete input contract. The actual operation sequence is: use typed API client and validated responses; disable duplicate submit; do not show saved until response; reload on conflict; preserve non-PII draft. The domain service must be usable from integration tests without a browser, while the HTTP adapter tests confirm route parsing, authentication and response serialization. Repositories shall use prepared statements or an equivalent parameterized API; a caller-provided identifier must never determine a table or unrestricted SQL expression. Ensure storage changes required for the operation are complete before reporting successful persistence. A response must distinguish completion, queued external side effects and uncertain outcomes. No optimistic UI action may permanently imply a committed business result when the server returns an error.

The storage contract is browser ephemeral draft where safe; authoritative D1; media upload ledger. Model unique keys, foreign references and revision checks explicitly. A mutation should identify its prior valid state and guard the change against stale reads; a read returns a safe projection. For any multiple-record operation whose integrity depends on all writes succeeding together, use a verified atomic mechanism supported by the actual environment or restructure the model to enforce the invariant in a single guarded operation. Do not assume an arbitrary SQLite transaction API is available in the Worker binding. Simulate failure after each consequential stage in integration tests. If the storage mechanism cannot meet the required concurrency semantics, hold the feature disabled until a separately reviewed coordination design is qualified.

### Validation and error semantics

Expected error branches: offline, Safari tab eviction, expired session, upload interruption and iPad keyboard overlap. Invalid inputs receive stable machine-readable codes and localized, actionable explanations. Unexpected infrastructure errors produce a generic message and correlation ID, not SQL, stack traces, provider credentials or customer details. Apply size and format limits before processing expensive payloads. Validate enum, date, identifier, integer and text constraints at the server boundary, not solely in browser controls. If an operation supports idempotency, associate the key with the operation and normalized request identity; a matching retry returns the prior outcome and a conflicting payload is rejected. Do not make a non-idempotent request automatically retryable without a safe contract.

### Browser and operations contract

The UI must handle loading, empty, success, validation error, authorization denial, conflict, and dependency failure as applicable. prompt retry/re-auth; never store private contacts in localStorage; use explicit manual fallback; touch navigation works portrait/landscape. On a conflict show that the authoritative state changed and provide a reload or safe reconciliation option; do not silently overwrite another user's work. Present progress for uploads and long-running tasks, and separate request acknowledgement from eventual delivery. A confirmation dialog is required for destructive or high-impact actions where the user would otherwise accidentally commit. Test with touch input, keyboard and mobile screen readers; status changes must be communicated accessibly. Do not introduce a PC-only procedure for essential workflow repair.

### Verification matrix

| Test category | Evidence obligation |
| --- | --- |
| Functional and edge cases | physical iPad PC-off workflow, Files/Photos upload, browser tab reload, failed save, conflict, text zoom and CSV export |
| Authorization | Exercise required actor and a denied actor or unauthorized resource; confirm no partial mutation. |
| Persistence | Read committed state after operation; test restart or retry where applicable. |
| Error UX | Inspect the Thai and English error copy; verify retry or fallback without data leakage. |
| Observability | failed mutations, save retry, real device workflow evidence |
| Release condition | Actual staging test evidence linked to exact SHA and version; any unresolved high-impact failure blocks this feature. |

<b>Invariant:</b> No essential workflow requires developer console, terminal, remote desktop or PC.

An acceptance test fixture must use synthetic identities, costs, booking records and media. The expected outcome must be independently asserted from server response and durable state, not merely a screenshot of a success toast. Record fixture setup, action, result, cleanup and test evidence. For read-only endpoints, check no unintended writes. For protected writes, exercise failure and permission denial before accepting happy-path evidence. This requirement is traceable to the original 0.1.0 product, security and QA documents.

## Database implementation details and migration discipline

The logical data model in NONNA-SPEC-05 remains canonical. The following is an illustrative schema fragment for developers to refine against D1 support and the confirmed restaurant booking policy. It is not a production migration. Every table migration has a sequential identifier, version, purpose, owner-approved impact plan and tested upgrade path. Use an additive migration wherever possible, backfill in bounded batches, and avoid removing historical fields before the new application is proven compatible with the previous deployed artifact. Never edit an applied production migration.

```sql
CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES menu_categories(id),
  price_satang INTEGER NOT NULL CHECK(price_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK(currency = 'THB'),
  available INTEGER NOT NULL DEFAULT 1 CHECK(available IN (0,1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1),
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_menu_category_available
ON menu_items(category_id, available);

CREATE TABLE IF NOT EXISTS reservation_events (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservation_requests(id),
  event_key TEXT NOT NULL UNIQUE,
  prior_state TEXT,
  next_state TEXT NOT NULL,
  actor_id TEXT,
  occurred_at TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision >= 1),
  UNIQUE(reservation_id, revision)
);
```

Use storage constraints to protect invariants even if a second route or scheduled job is introduced. An atomic guarded update may compare an expected revision and allowed previous state. The service must inspect affected rows; zero rows is a conflict or absent record, not successful confirmation. If two allocations compete for the same capacity, use an explicitly tested capacity representation and atomic rule; do not rely on a read-then-write in separate uncoordinated calls. Where a platform transaction/batch is used, verify its guarantees in current official docs and real integration tests.

| Migration stage | Engineering obligation |
| --- | --- |
| Design | Identify tables, constraints, indexes and compatibility |
| Local | Create schema from empty and synthetic fixtures |
| Staging upgrade | Apply from prior candidate, verify counts and integrity |
| Pre-release | Fresh approved backup, restore evidence, exact migration list |
| Production | Explicit approval, controlled execution, smoke |
| Recovery | Prefer forward repair or compatible artifact rollback; no blind destructive restore |

## Booking sequence and consistency proof

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as Worker
  participant D as D1
  participant S as Staff
  participant N as Notification job
  B->>W: Submit request and key
  W->>D: Commit pending and event
  D-->>W: Reference and revision
  W-->>B: Pending request receipt
  S->>W: Confirm with expected revision
  W->>D: Guard state and capacity
  alt accepted
    D-->>W: Confirmed revision
    W-->>S: Confirmed
    W->>N: Durable notification intent
  else conflict
    D-->>W: Conflict
    W-->>S: Reload authoritative queue
  end
```

A booking request is not a seat allocation. Confirmations require real capacity policy and authorized staff action. Test cancellation, no-show, duplicate submit, date boundary and notification failure. A booking status correction must carry reason and audit; do not simply delete records. The public receipt uses a reference that reveals no customer identity. Contact retention is owner-approved. Any feature that introduces payment, automatic deposits, live availability guarantee or POS writes falls outside the baseline unless separately approved.

## Media lifecycle and performance

```mermaid
flowchart LR
  A[Original upload] --> Q[Private quarantine]
  Q --> V{Valid content?}
  V -- No --> X[Reject or quarantine]
  V -- Yes --> D[Derivatives]
  D --> H{Rights and accuracy review}
  H -- No --> P[Private only]
  H -- Yes --> S[Approved derivative]
  S --> C[CMS placement and publication]
  C --> E[Public edge cache]
```

Use immutable object keys and a metadata manifest rather than replacing the bytes behind an already cached URL. Derivative processing must not consume unbounded memory in the Worker; evaluate actual runtime limits, choose supported image transformation service or preprocessed upload workflow, and test failure paths. Keep sources private. A landscape master and vertical crop are distinct placements; preserve focal point, dimensions, alt text and approved rights. Record AI enhancement as a separate derivative, never replace the original. Rescaling cannot recover original detail reliably. Owner approval and fidelity inspection are required before an altered photo is public.

### Frontend performance budgets (proposed qualification targets)

| Measure | Target and measurement |
| --- | --- |
| LCP | ≤2.5s p75 after sufficient field data; prelaunch simulated mobile lab |
| INP | ≤200ms p75 after field data; lab interaction proxy |
| CLS | ≤0.1 p75; reserve dimensions for media |
| Public JS | Establish measured gzip budget after prototype; defer dashboard code |
| Hero | Optimized responsive still image; video optional, never forced |
| Motion | Transform/opacity where practical, reduced-motion path |
| Accessibility | WCAG 2.2 AA target, automated and manual checks |

Do not report Lighthouse score as field Core Web Vitals. Measure actual device and weak network conditions. Avoid high-resolution originals in page payload. Font subset strategy must support all Thai marks and Chinese glyph coverage when enabled; verify font licenses. Use explicit image dimensions, prioritized hero, lazy loading below fold and a meaningful no-animation experience. Avoid blocking navigation on an intro animation. Preserve focus after route transitions and mobile menus.

## CI/CD, specification freeze and evidence

```mermaid
flowchart TD
  C[Commit with target version] --> M[Verify lockfile and baseline manifest]
  M --> T[Typecheck lint unit integration]
  T --> B[Build and artifact hash]
  B --> V[Visual accessibility and security checks]
  V --> S[Staging qualification exact artifact]
  S --> A{Approved release?}
  A -- No --> H[Hold staging]
  A -- Yes --> P[Backup and migration review]
  P --> D[Deploy exact candidate]
  D --> Q[Smoke and telemetry]
```

Required PR checks include baseline integrity, version syntax, lint, typecheck, unit tests, integration against isolated bindings, build, secret scan and dependency review. Staging checks include real browser and mobile layout, E2E booking/CMS/media flows, security checks, iPad acceptance, backup and recovery evidence. Record exact versions of Node/toolchain in reproducible build. For production, use explicit protected environment approval and least-privilege credentials; where the available GitHub plan cannot enforce a specific protection, use an independently verified manual approval gate and document limitation. Do not claim protection is configured until it is tested.

```json
{
  "applicationVersion": "0.1.0",
  "specificationBaseline": "0.1.0",
  "documents": [
    {"id": "NONNA-SPEC-03", "version": "0.1.0", "sha256": "COMPUTE_FROM_FROZEN_FILE"},
    {"id": "NONNA-SPEC-04", "version": "0.1.0", "sha256": "COMPUTE_FROM_FROZEN_FILE"}
  ],
  "commitSha": "REPLACE_WITH_REAL_COMMIT",
  "artifactSha256": "COMPUTE_FROM_ARTIFACT",
  "migrations": [],
  "qualificationStatus": "pending",
  "productionApproval": "pending"
}
```

This is a synthetic example, never a valid release manifest. Generate hashes from canonical exported Markdown and deterministic newline normalization. Retain immutable original Notion baseline; Git mirror checksum and manifest verify no unexpected edits. Addenda are separate files with independent version, change ID, approval and applicable release. The code version cannot be reused for different deployed bits. Versioned artifacts and changelog specify changes and compatibility. Every document version is tracked separately; code changes do not require altering a frozen specification.

## iPad maintenance and handover

PC-off acceptance includes sign-in and recovery, editing Thai and English copy, menu change, upload from Files and Photos, rights review, content publication, stale edit conflict, reservation confirmation and cancellation, campaign QR export, daily metrics correction, weekly report, flag disable, GitHub review, staging preview and approved recovery/rollback procedure. Record device model, OS/Safari version and date, not personal account credentials. Staff and owner must have their own accounts. Browser-only tools must support zoom, touch input, portrait/landscape and no hidden hover actions. A failed acceptance item remains open and the affected feature must not be promised to the owner. Native Facebook/LINE/manual reservation fallback is legitimate.

## Open dependencies and final qualification

Obtain approved business facts, exact real menu/prices, current logo, media rights and original files, seating capacity, booking rules, official social account access, contact information, historical sales and contribution assumptions, privacy policy, authorized domain and Cloudflare/GitHub accounts. Verify platform-specific behaviour against official [Workers](https://developers.cloudflare.com/workers/), [D1](https://developers.cloudflare.com/d1/), [R2](https://developers.cloudflare.com/r2/), [GitHub Actions](https://docs.github.com/actions), and [WCAG 2.2](https://www.w3.org/TR/WCAG22/) documentation during implementation. This dossier does not claim those service versions or limits are currently verified. If deadline conflicts with quality, scope is deferred and staging retained rather than releasing an unsafe system.

## Visual architecture reference — v0.1.0

<embed source="notion-file-block://4246d0ef-3a02-81a9-90b6-cb192db064c7/d4312e71-5543-47c9-b6e1-7da2e557d834?space_id=5226d0ef-3a02-8137-934c-0003df2b614f&name=NONNA-technical-visual-v0.1.0.html" />

Diagram is a design reference, not evidence of deployed infrastructure.

<p />
