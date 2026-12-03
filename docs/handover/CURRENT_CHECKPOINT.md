# Current project checkpoint

Updated: 2026-12-03

## Canonical state

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop`
- Integrated SHA: `2129953094ab4bda766ac9e4620ad668e488015e`
- Integrated tree: `dff78c605b243f1b576ab67879b39bc60760e653`
- Application: 0.1.0, unreleased. Frozen specifications 0.1.0 and 0.2.0 are unchanged.
- Engineering milestone: v0.19.0, not qualified. Registry 0.2.79: 101 tasks, 92 complete, 9 in progress, 0 not started. This is not closure of the 251-entry NONNA-DELTA-001 register.
- PR #55 merged at the integrated SHA; exact tree identity. Engineering `46986306967` and frozen-spec `46986307176` passed. This was a docs/registry-only change.

## Qualified runtime and staging boundary

- Latest qualified application runtime remains PR #53 head `95c57250d924ce661e0e2dcc47ddaf472a9d57e9`, integrated at `bed393b3346aa5afa9226fd3c206c725457c4eaf`. Exact engineering `46971570966` passed 227 unit tests and 88 browser scenarios; frozen-spec `46971570959` passed.
- PR #53 synthetic recovery restored 78 migrations, 8 R2 objects and 13 hashed files in 35.733 seconds. Production recovery RPO/RTO are unmeasured.
- Guarded staging `46973219445` passed provenance and health-only Preview smoke. Migration 0078 was applied in `46957003852`; the later run reported no migrations pending. `/healthz` returned 200; `/`, `/admin/`, `/staff/`, `/api/v1/auth` and `/api/v1/admin` returned 404. Preview: https://staging-nonna.admin-developer4562.workers.dev. Production was untouched.
- The 310/311 integrated failure was isolated to the service-day browser scenario. The original trace artifact was unavailable. PR #50 added API-state synchronization while retaining the open-state, Bangkok business-date and UTC late-payment assertions; the corrected scenario passed in exact PR #53 run `46971570966`. Evidence supports a test startup race; it did not establish a production financial defect.
- Integrated and staging migration inventory: 0001–0078. Do not apply candidate migrations remotely outside the guarded workflow.

## Active candidate

- PR #56: https://github.com/admindeveloper4562/nonna-cafe/pull/56
- Branch `feature/v022-auth-g01-session-isolation`; latest source commit `47ce27498d670008cc0cc068260a30a87fb2f3c6`, tree `d4623a950b967935da77998bd4b995bc67f5a28e`. Draft PR #56 now includes protected email-verification issuance/completion plus the prior session resolver/password sign-in. Fetch GitHub for the exact live PR head and workflow runs before resuming.
- Draft, partial and unintegrated. Migrations 0079–0080 add immutable provenance, protected identity mapping and provenance-matched non-synthetic owner/marketing verification tokens. Protected verification and password routes require staging flags and same-origin JSON. Safe owner provisioning, manager/staff PIN access and the iPad sign-in UI remain incomplete; flags remain false.
- Local focused evidence on source 47ce274: `tests/unit/credential-auth.test.ts` 11/11; targeted ESLint; `npm run typecheck`; `npm run build`; in-memory replay of 0001–0080 with zero foreign-key violations. These are local checks only, not exact remote qualification. No live email was sent.
- Exact source runs: frozen-spec `46998829239` passed; engineering `46998829251` passed candidate validation but stopped at the intentional draft guard, skipping static/unit/browser application jobs. This is not a candidate test failure or full qualification. Migrations 0079–0080 remain candidate-only and are not staged.
- `PROTECTED_AUTH_ENABLED` remains false in development, staging and production. Local synthetic routes remain loopback-only. No staging deployment or production action was performed.

## Remaining external gates

Actual restaurant, employee, bank and tax information; physical iPad/printer/QR acceptance; owner account activation; live Resend/LINE acceptance; privacy/legal activation; independent security review; provider-native recovery; CLOUD-001 publisher confirmation; and exact production candidate approval remain open. Email verification is not MFA; authenticator-app MFA is deferred. Do not expose the full application through the health-only Preview or deploy production.

## Exact next task

Continue AUTH-G-01: implement allowlisted owner provisioning without public enrollment, default credentials or source secrets, then protected manager/staff PIN sign-in and the iPad sign-in UI. Keep all flags false and staging health-only. Keep the feature disabled, preserve synthetic account isolation, and require exact remote qualification plus the applicable independent security and owner activation gates before any non-local exposure.
