# Technical specification

Document version: 0.2.0<br>
Source: NONNA-SPEC-04 v0.2.0<br>
Status: immutable, publication-safe effective requirements

## Stack and repository

Keep the pinned Node.js/npm toolchain, React, TypeScript, Vite, Tailwind, Hono, Cloudflare Workers, D1, R2, Zod, Vitest, Playwright and GitHub Actions. Public, admin and staff applications remain separately buildable. Use the established shared packages and routes. Builds and tests must work without workstation paths, local database files, Cloudflare credentials or private photography.

## API and data

Retain `/api/v1`, shared Zod validation, request IDs, structured errors, parameterized SQL, capability checks, bounded payloads and no-store behavior for private data. Financial amounts are integer satang. Persist timestamps in UTC; apply `Asia/Bangkok` only for business-date calculations and display. Use additive migrations after confirming the repository's actual latest migration number.

Every state-changing operation must validate the actor, current authoritative state, requested state and expected revision. Use D1 batch/guarded mutations or a verified transactional pattern; demonstrate the actual concurrency invariant in tests instead of assuming atomicity. Protect idempotency keys and business references with unique constraints where applicable.

## iPad configuration

Ordinary business values must be editable through versioned, permission-checked CMS settings without a code edit or redeployment. Unknown values remain unset. Track readiness as missing, configured, invalid, verified or approved as appropriate. Provider credentials and keys are not ordinary settings; expose masked connection state and guided setup only.

Configuration covers business profile, brand, public content and locales, service policies, zones/tables, menu and options, preparation stations, bookings/events, employees/roles, payment and receipt controls, integrations, privacy/retention, backup, alerts, emergency features, domain and infrastructure status. Sensitive settings are excluded from public APIs.

## Authentication boundaries

Owner/marketing may share an owner identity; managers and employees use the approved employee identity flow. The approved local setup interaction uses employee ID and initial PIN `000000`, one-day setup window, two confirmations, five failed attempts then five-minute cooldown, three concurrent sessions, 30-minute inactivity and 12-hour maximum. Changes to role, PIN or access revoke applicable sessions. Owner alone creates/resets/deactivates managers. Employee self-registration is disabled.

The universal initial PIN and predictable IDs are documented risks. Demonstrate only with synthetic identities behind protected development access. Do not expose the enrollment path to unrestricted production access until independent security qualification. Privileged authenticator-app MFA remains a production gate.

## Storage and providers

Use private object storage for originals, employee media and financial evidence; publish only approved derivatives. Notification, identity, printer, POS, email and LINE adapters must be disabled or synthetic until their provider setup and policy are approved. Persist outbox attempts independently from restaurant state.

## Operations

Use migrations, deterministic synthetic fixtures, bounded queries and scoped application bundles. Protect staging with actual access control and synthetic data. A `noindex` header is not an access boundary. Do not deploy production or mutate remote production data from ordinary development CI.
