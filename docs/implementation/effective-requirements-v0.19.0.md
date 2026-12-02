# Effective requirements v0.19.0

Updated 2026-12-02. This mutable engineering supplement consolidates owner amendments without changing frozen specifications 0.1.0 or 0.2.0. The version number is a target, not a qualification claim.

## Owner amendments

Apply the owner confirmation in [DEC-007](decisions/DEC-007-v0.19-owner-confirmation.md), together with [DEC-004](decisions/DEC-004-owner-amendments-v0.3.0.md), [DEC-005](decisions/DEC-005-protected-payment-configuration-v0.3.1.md), and [DEC-006](decisions/DEC-006-event-deposit-allocation-v0.3.2.md). In particular, use owner-approved email verification while authenticator-app MFA remains deferred; use `astarianhq.com` only for disabled-by-default NONNA transactional email; leave actual restaurant, bank, tax, employee and provider-delivery values unset until supplied and externally accepted. Protected bank/payment destination fields may be stored in revisioned settings accessible only to authorized roles; bank login and provider credentials remain outside the CMS.

## Milestone 0.19.0

Engineering Completion and Owner Configuration Readiness means:

- Dependency-ready application behavior is implemented and exact-candidate remote engineering checks pass.
- Ordinary restaurant operations and later business setup are manageable from the iPad CMS with resumable drafts and source-backed readiness.
- Financial records, receipts, settlement and reports remain authoritative, integer-satang, auditable and non-duplicative.
- Email verification and disabled-by-default Resend/LINE adapters have synthetic engineering coverage.
- Applicable synthetic privacy and integrated RMS acceptance is completed.
- Owner onboarding and Codex Cloud continuation instructions are published.

It does not mean actual restaurant configuration, physical iPad acceptance, live provider delivery, legal privacy activation, independent security review, provider-native recovery or production release is complete. Production deployment and application release 1.0.0 require their existing gates and explicit authorization.

## Status vocabulary

Use `missing`, `configured`, `invalid`, `pending_verification`, `verified`, `approved`, and `externally_blocked` where applicable. A source-backed `configured` state describes persisted configuration only. It must not imply that an external provider, actual device, owner/legal policy, security review, recovery path or production deployment has passed.

## iPad owner setup

All ordinary business information must be editable through the protected CMS using existing revisioned settings and domain workflows. The owner must not need terminal access, source edits, manual SQL/JSON changes, rebuilds or Worker redeployments for routine configuration. Unknown actual values stay missing. Bank/payment destination details may use protected owner/manager settings as described in DEC-005; authentication credentials and provider secrets are never exposed through CMS settings.

## Reporting and records

Settlement reporting derives only from verified payment allocations and approved recovery provenance. Event deposits credit the final bill and remain a subset of settled revenue. Tax-invoice issuance stays disabled until actual business/tax requirements are configured and accepted; ordinary receipts must not claim tax-invoice status. Historical issued documents remain immutable.

## False payment verification correction

Apply [DEC-009](decisions/DEC-009-false-payment-verification-reversal-v0.3.4.md): an incorrectly verified payment may be corrected only through an append-only, audited ledger reversal. Preserve the original payment and receipt, label the receipt historical, and do not represent the reversal as a cash refund or bank transfer. A real refund remains a separate action; overcharged-bill adjustments are outside this correction workflow.
