# NONNA engineering status and continuation dossier

Updated: 2026-12-03. This is a current engineering checkpoint, not a release certificate.

## Repository and milestone

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop`, SHA `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf`, tree `ead84f433e08112ff9d00906dc8d40e1111a2fa0`.
- PR #56 exact qualified head `0712cfdba3c8472e8be90a34b617dbca429e8db1` has the same tree as its integration. Engineering run `47015021157` and frozen-spec run `47015021148` passed.
- PRs #46–#48 source commits are present in PR #49’s integrated history; GitHub marks those source PRs closed/merged by ancestry. PR #49 is the single qualification/integration boundary for that work. PR #56 is integrated. Draft PR #57 contains the current employee-roster source from `feature/v022-protected-employee-roster`, implementation commit `0fe4e94688054fb326bf58ee50a54f67c00451a2`; engineering run 47020751547 stopped at the draft guard with all application jobs skipped; frozen-spec run 47020751571 passed on its prior head. Exact ready-head qualification and integration are pending.
- Registry candidate 0.2.84: 101 tasks, 92 complete, 9 in progress, none not started. The 251 gap entries across 17 categories remain subject to row-level evidence reconciliation.
- Application version 0.1.0 is unreleased. Frozen specs 0.1.0 and 0.2.0 are unchanged. Engineering milestone 0.19.0 is **not qualified**; later v0.20–v0.22 work continues.

## Qualification evidence

PR #56 passed 244 unit tests and 88 browser tests (54 core, 7 privacy/settings, 27 restaurant-day/website), 332 total. Synthetic recovery restored 81 migrations, 8 R2 objects and 13 hashed files in 29.724 seconds. Production/provider-native recovery and RPO/RTO are unmeasured.

The integrated 310/311 service-day browser failure was corrected by PR #50. The original trace was unavailable; the fix waits on the current-day API response and persisted open-day state while preserving the Bangkok business date and UTC late-payment assertions. The scenario passed later exact runs, including PR #56 qualification.

Current employee-roster branch checks: focused API unit 6/6; focused UI Playwright 1/1; targeted ESLint, TypeScript, production build, and fresh SQLite replay through migration 0082 passed. These local checks do not qualify the exact remote candidate. One initial UI check timed out because it omitted the suite's 820×1180 viewport; the updated test sets it explicitly and passes.

## Implementation and task state

The integrated tree contains the existing public site/CMS, reservations/contact, restaurant operations, receipts and payment correction, reporting and notifications, synthetic privacy lifecycle, and a protected email/password/PIN identity foundation. PR #56 now isolates protected actor resolution behind explicit opt-in; legacy business APIs remain local-only. The current roster candidate adds a separately gated staging list/create/update path with immutable synthetic provenance, capability scope, CSRF and revision checks. It does not provision employee accounts or enable actual PIN, photo or history actions.

In-progress tasks are CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, RMSQA-001, AUTH-EMAIL-001, and RESEND-001. `TASKS.md` and `docs/implementation/tasks.json` carry the acceptance boundaries. No 251-row blanket closure is claimed.

Source-derived browser/API route inventory and user flows: [ROUTES_AND_USER_FLOWS.md](ROUTES_AND_USER_FLOWS.md). Configuration keys and consumers: [CONFIGURATION_CONSUMERS.md](../implementation/CONFIGURATION_CONSUMERS.md). Gap crosswalk: [FULL_GAP_AUDIT.md](../implementation/FULL_GAP_AUDIT.md). Readiness cards and saved values do not establish external verification or publication.

## Migrations, architecture, and staging

- Integrated and guarded-staging migration inventory: 0001–0081. Migration 0082 is candidate-only and has passed local replay, not remote qualification.
- Architecture remains one Cloudflare Worker named `nonna`, separate staging/production D1 and R2, Hono/TypeScript Worker modules, React/Vite administration and Playwright/Vitest qualification. No new provider resources are required.
- Guarded staging run `47016365454` passed provenance/binding checks, applied migrations 0079–0081, deployed the named Preview and passed the health-only smoke. `/healthz` returned 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned 404. Preview: https://staging-nonna.admin-developer4562.workers.dev.
- Staging remains health-only; protected flags are false. Production resources were untouched. No Cloudflare Access, Zero Trust, Turnstile or additional expenditure was introduced.

## Owner configuration and external gates

Actual restaurant facts, approved public copy/media, employee records, bank destinations and tax settings remain unset. The owner can enter ordinary business configuration only after an approved protected application is qualified and activated; the current Preview is not the CMS. See [IPAD_OWNER_SETUP.md](IPAD_OWNER_SETUP.md).

Pending external acceptance includes protected owner activation, actual employee enrollment, physical iPad/touch/QR/printer workflows, live Resend and LINE delivery, monitored reply-to setup, privacy/legal activation, independent security review, provider-native encrypted backup/restore, measured production RPO/RTO, CLOUD-001 publisher confirmation, actual business configuration and exact production approval. Email verification is not MFA; authenticator-app MFA is owner-deferred and remains a documented residual risk. G01–G12 are pending/partial as detailed in [RELEASE_QUALIFICATION.md](RELEASE_QUALIFICATION.md); stop at G13 for explicit approval.

## Next task and Cloud continuation

**Next exact task:** commit the PR #57 registry synchronization, refresh the exact live head, mark it ready after review, run full engineering and frozen-spec checks, then merge only through repository protections. Keep both protected flags false and staging health-only. Continue with the next dependency-ready CMS/operations acceptance gap after this slice.

From Codex Cloud, fetch `develop`, read `CURRENT_CHECKPOINT.md`, `CODEX_CLOUD.md`, this dossier and `AGENTS.md`; use a new feature branch, preserve history, and fetch live PR/check state. The active Cloud environment is connected with restricted enforced network policy and managed GitHub/Cloudflare credentials available by name; never print or copy their values. The owner does not need a local PC or local credentials for further repository engineering.
