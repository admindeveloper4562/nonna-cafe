# NONNA isolated staging owner MFA — operator integration boundary

This document authorizes no deployment or credential issuance. Preserve the reviewed
staging workflow's exact candidate provenance, named/immutable host verification,
resource inventory, smoke rollback and default-off private-preview controls. Do not
change production, base configuration, providers, frozen specifications or PR #85/#87
machine-output/credential handling. Batch 13's menu is independent.

## Required qualification and one-time provisioning (separate authorization)

- Independently verify zero owners in the exact existing isolated staging D1. If a
  completed owner already exists, stop: this first-owner pathway does not replace it.
- Qualify `scripts/staging-owner-mfa-schema.sql` against a disposable migrated database.
  It is deliberately outside the normal migration directory. Provision this schema
  only in the already verified staging D1 using the existing generated staging-only
  D1 configuration, after candidate qualification and explicit schema authorization.
  Verify all three tables and constraints; do not put it into base/production migrations.
  The code fails closed if schema is absent. Do not rerun DDL blindly if it exists.
- Keep `PROTECTED_AUTH_ENABLED` and `PROTECTED_CMS_ENABLED` restricted to the existing
  owner-workspace profile. No operational flags or providers are authorized.
- Obtain separate approval for manual challenge delivery to the already independently
  verified mailbox configured by `PROTECTED_OWNER_EMAIL` only in staging. The approved human operator
  generates and delivers the Batch 12 256-bit, 15-minute challenge using the reviewed
  offline helper. The delivery attestation must be truthful. Never copy the raw challenge
  into automation, a URL, tool, log, repository, generated config, or DB.
- Extend only the authorized staging workflow's private-rollout helper to include two
  independently supplied staging-environment-only bindings in the existing atomic
  `wrangler preview --name staging --worker-name nonna --ignore-base-config --secrets-file`
  deployment. Validate all inputs before remote writes. `STAGING_OWNER_ENROLLMENT_APPROVAL`
  is the digest-only JSON from the offline helper (exact email, stable origin, canonical
  timestamps, max 15 minutes, explicit deliveryApproved and deliveryConfirmed true).
  `STAGING_OWNER_MFA_KEY` is a distinct independently provisioned 256-bit key (64 lowercase
  hex characters), separate from both outer Preview password and enrollment challenge.
  No key is generated or supplied in this patch. Key presence enables the staging-only
  MFA capability; absence disables it, including previously issued sessions.
- Carry only approved secret values in a runner-temp JSON file created with 0600 mode;
  never use argv, output, trace, build inputs or static assets. Mask values and derived
  material; do not print raw/encoded diagnostics. Clean up on every exit. Reject malformed,
  equal, expired or unauthorized values. Preserve existing Preview secret, resource scope,
  atomic deployment and smoke fallback. Do not expose any binding to the application
  through ordinary environment values. Keep approval and MFA key out of the smoke config.
- Timing matters: qualification and build should be complete before the 15-minute proof
  is generated. Do not extend or renew an expired approval without fresh authorized
  delivery. The owner uses the stable HTTPS staging alias, not the immutable hostname.
- Verify the authorized real-device flow: `/admin/`, owner setup, independent code,
  manually enter authenticator seed in trusted authenticator (SHA-1, 6 digits, 30 seconds),
  prove TOTP and create separate password, save eight single-use recovery codes offline,
  wait for a fresh time step, sign in with password and TOTP. No external QR service or
  automated sign-in; never capture secret-bearing screenshots or response bodies.
- Confirm one active named actual owner, completed singleton, verified factor, encrypted
  seed, consumed enrollment token and recovery hashes, MFA-attested session, no other
  owners. Verify normal logout, CSRF, replay and ordinary unauthenticated rejection.
  Only metadata/counts may enter evidence. Clear temporary enrollment approval in the
  next authorized atomic staging deployment; retain the distinct key. Preserve smoke
  verification. Do not delete or rotate the key casually: the old factor becomes unusable.

## Recovery and boundaries

Recovery code sign-in still requires the correct account password, an available
current encrypted factor, exact owner scope and a single unused recovery code. It is
not password-only or email-only recovery. Each code is consumed atomically with the
MFA session. New sessions revoke earlier sessions. The CSRF-protected
`POST /api/v1/auth/protected/owner/mfa/revoke` accepts a fresh TOTP in JSON and revokes
the factor and all owner sessions. Revocation is intentionally irreversible in this
patch; do not execute unless approved recovery/re-enrollment is ready. Factor replacement,
lost-key recovery, recovery-code reissue and forgotten-password recovery are separate
reviewed work, not automatic bypasses. A pre-existing password-only owner is denied even
with the key, and must undergo a separately reviewed recovery/re-enrollment design.
No database edits or fabricated verification are acceptable recovery.

This implements staging owner login MFA (RFC 6238/4226), not production acceptance or
MFA for other roles. Real-device recovery drill, integrated qualification, and further
review of sensitive-control reauthentication remain required by NONNA-08-003.
