# Private staging owner password + email-code option (Batch 16)

This is not production MFA acceptance. It is an explicit staging-only alternative for the unfinished singleton owner, with no automatic conversion of an enrolled or revoked authenticator factor. The old proof and factor record are retained; the old invite must be expired or revoked before a new email enrollment is permitted. No fresh owner record is created by this option. If the existing pending singleton is absent, stop for a reviewed first-owner enrollment.

## Scope and provisioning (operator-only; not executed by this patch)

* Exact stable HTTPS staging origin, existing private Preview Basic wall, staging/maintenance/isolated/staging runtime, protected auth and CMS flags, configured `PROTECTED_OWNER_EMAIL` exactly equal to the existing unfinished singleton owner. Preserve all global provider, production, customer and operation flags as false. No ordinary provider secret is set.
* Existing staging MFA schema and existing `STAGING_OWNER_MFA_KEY` remain required by the shared wrapper capability; the old encrypted TOTP factor is not changed. Apply `scripts/staging-owner-email-code-schema.sql` only to the existing verified staging D1 after explicit authorization. No new regular migration.
* `STAGING_OWNER_EMAIL_ENABLED=true` and `STAGING_OWNER_EMAIL_DELIVERY_APPROVED=true` are separate staging-only controls; absent/false disables the option. `STAGING_OWNER_EMAIL_RESEND_API_KEY` is a separately scoped provider credential. `STAGING_OWNER_EMAIL_CODE_KEY` is a 32-byte randomly generated lowercase hex HMAC key, distinct from the wall, provider key and TOTP key. Never echo or put these in arguments, URLs, chat, build inputs or source. Use the reviewed existing staging Preview secret-file rollout mechanism; preserve atomic deployment and cleanup. The guarded rollout reads the email feature switches only from GitHub staging variables prefixed NONNA_; sensitive values come from staging environment secrets. It validates isolation, checks the email schema without applying it, and binds email secrets only through the existing private Preview deployment. Disabled mode never binds email secrets. No global `RESEND_API_KEY`, `AUTH_EMAIL_LIVE_ENABLED`, reservation or notification delivery flags may be enabled.
* For enrollment only, `STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL` is bounded JSON: `{ "approvalId": "<fresh 32 lowercase hex identifier>", "approved": true, "email": "<exact configured owner email>", "origin": "<exact stable staging origin>", "issuedAt": "<canonical UTC ISO timestamp>", "expiresAt": "<canonical UTC ISO timestamp, no more than 15 minutes later>" }`. This authorizes issuance, not possession or verification. It contains no code. Remove the approval after successful enrollment. Do not reuse the TOTP invite or revive a completed/revoked account.
* Separate owner-only email transport must be approved and verified by Aether before any real send. Existing Resend adapter is reused with the recipient and reply-to fixed to the configured owner. Provider acceptance only permits code redemption; no provider request ID is retained. No code is returned by any endpoint or logged. The code is delivered only in the approved message, and the user enters it in the private page. Use the fake transport for local qualification.

## Lifecycle and endpoints

All endpoints below are POST JSON under `/api/v1/auth/protected/owner/email-code/`. Exact stable origin and existing outer auth are mandatory. Enrollment and login never create a session before independent code verification. Requests have a 60-second account-wide cooldown and five-per-hour limit, five-minute validity, five attempts per challenge. Delivery failure remains ineligible. An operation ID uniquely binds consumption and its guarded writes in a D1 batch.

| Endpoint | Body | Success |
|---|---|---|
| enrollment/request | `{}` | 202 `{challengeId}` |
| enrollment/complete | `{challengeId,code,password,passwordConfirmation}` | 200 `{verified:true,passwordCreated:true}` (no session) |
| login/request | `{email,password}` | 202 `{challengeId,requestId}` |
| login/complete | `{email,password,challengeId,requestId,code}` | 201 existing AdminSession + secure cookie, revoke older sessions |
| revoke/request | `{}` with current email-attested session and CSRF | 202 `{challengeId}` |
| revoke/complete | `{challengeId,code}` with same session and CSRF | 200 `{revoked:true}`, clear cookie and revoke all owner sessions and outstanding challenge eligibility |

The browser email-code option is visible only on the stable staging hostname. It uses same-origin credentials and no persistent browser storage. Existing TOTP sign-in remains available for existing enrolled factors. Revocation is exposed through the API and client helper, not yet a dashboard button. Password recovery, replacement of a revoked factor, changing the configured email, and production privileged MFA remain separate and unimplemented here. Recovery requires an independent reviewed process; no password-only exception. Existing protected CMS mutations retain session and CSRF checks; this patch does not introduce fresh-code reauthentication to every CMS mutation. The explicit sensitive factor-revocation path requires a new code. Do not claim complete sensitive-action MFA coverage.

## Qualification

Use `tests/unit/staging-owner-email-code.test.ts` with repository dependencies. It migrates a disposable SQLite/D1-shaped fixture and uses only an injected fake provider transport. Run existing staging owner enrollment and credential tests as well. Verify generated client and normal worker bundles contain no real credentials or data. Confirm old invite cannot convert, no extra account, no session without attestation, stale/replayed code rejection, wrong origin/disabled gate, failure and expiry, concurrency, session/key invalidation, CSRF, and revocation. No tests or deployments have been executed by the implementation agent.
