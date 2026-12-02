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
- Branch `feature/v022-auth-g01-session-isolation`; last application-source commit `0c06d78dccdfd19ad3b0d6408cdf4b4dfd2da43c`; application tree `eb5483ce9b611464192fe2bc6736454b2e265327`. The PR branch includes documentation-only checkpoint commits; fetch the live PR #56 head before resuming.
- Draft, partial and unintegrated. It adds the staging-only gated resolver and a staging-flag-gated owner/marketing password endpoint for activated non-synthetic identities. It does not implement safe provisioning, production email-verification issuance, manager/staff PIN access or the iPad sign-in UI.
- Local focused evidence on the latest source: auth tests 12/12, targeted ESLint and `npm run typecheck`. A fresh in-memory SQLite replay of 0001–0079 passed on the prior source commit; this slice adds no migration. `npm run ops:recovery:verify` could not run because its isolated `.local/e2e-state` prerequisite is absent.
- For the prior resolver source, engineering run `46991256883` stopped at the intentional draft guard and skipped app jobs; frozen-spec `46991256784` passed. For the current source, frozen-spec `46995119103` passed and engineering `46995119123` failed at the intentional draft qualification guard; static/unit and browser application jobs were skipped. This is not an application failure or a qualification result. This is not full candidate qualification. Migration 0079 is not integrated or staged.
- `PROTECTED_AUTH_ENABLED` remains false in development, staging and production. Local synthetic routes remain loopback-only. No staging deployment or production action was performed.

## Remaining external gates

Actual restaurant, employee, bank and tax information; physical iPad/printer/QR acceptance; owner account activation; live Resend/LINE acceptance; privacy/legal activation; independent security review; provider-native recovery; CLOUD-001 publisher confirmation; and exact production candidate approval remain open. Email verification is not MFA; authenticator-app MFA is deferred. Do not expose the full application through the health-only Preview or deploy production.

## Exact next task

Continue AUTH-G-01: implement safe verified owner provisioning and protected email-verification issuance, then manager/staff PIN auth and the iPad sign-in UI without public enrollment, default credentials or bootstrap secrets in source. Keep the feature disabled, preserve synthetic account isolation, and require exact remote qualification plus the applicable independent security and owner activation gates before any non-local exposure.
