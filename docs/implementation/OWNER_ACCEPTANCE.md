# Restaurant owner acceptance checklist

Document version: 0.1.3
Updated: 2026-12-02
Status: pending owner review of actual business configuration and external acceptance; owner decisions are recorded in DEC-004–DEC-007

This checklist gathers evidence needed to replace development examples with approved restaurant information. Unchecked values remain unpublished or clearly identified as development content.

## Business identity and public content

- [ ] Official Thai and English business names, logo and brand use.
- [ ] Current menu, descriptions, prices, ingredients and allergen wording.
- [ ] Opening hours, address, directions, phone/email and approved contact channels.
- [ ] Thai-first public copy and reviewed English translations for each published page.
- [ ] Experiences, facilities, events and venue claims verified against the current site.
- [ ] Selected photographs reviewed individually for venue accuracy, provenance, attribution and image-level restrictions; approved placements recorded.

## Operations and privacy

- [ ] Seating zones, real capacity, service windows, reservation duration, cancellation and no-show policies.
- [ ] Public reservation acceptance, status lookup, customer notice and minimum contact fields.
- [ ] Reservation, feedback and analytics retention periods, correction/deletion authority, legal holds and restore reconciliation.
- [ ] Staff roles, verified recovery email, authorized access and account recovery acceptance; authenticator-app MFA is deferred by the owner for v0.19.0 and remains a separately recorded production risk.
- [ ] Feedback moderation and follow-up policy.
- [ ] Privacy controller/contact details, consent requirements and approved tracking boundaries.
- [ ] Decide the privacy fields in [PRIVACY_POLICY_DECISIONS.md](PRIVACY_POLICY_DECISIONS.md): purposes, retention periods, requester authority/verification, correction/deletion authority, legal holds, exceptions and backup-marker retirement. All are pending; there is no production retention default.

## Marketing and finance

- [ ] Promotion terms, eligibility, limits, discount values and approval authority before activation.
- [ ] Marketing expenditure limits, campaign approval and external publication process.
- [ ] Financial-report access, data sources, CSV import owner and approval/revision process.
- [ ] Confirm actual-versus-estimated data labels, attribution limits and report recipients.

## Infrastructure and launch

- [ ] Domain ownership and DNS operator.
- [ ] Production identity activation, email delivery, account recovery and independent security reviewer. Authenticator-app MFA remains owner-deferred; do not imply email verification is MFA.
- [ ] Cloudflare resources, paid-service budget, secrets owner, staging access and noindex controls.
- [ ] Provider-native encrypted backup, retention and restore authorization.
- [ ] Monitoring provider, escalation contacts and alert thresholds.
- [ ] Physical iPad acceptance completed and recorded separately.
- [ ] Explicit written staging and production deployment authorization.

## Privacy policy approval record

| Record type / decision area | Approver | Date | Version / scope | Status |
| --- | --- | --- | --- | --- |
| Reservations: purpose, retention, access/correction/deletion | — | — | — | Pending owner/legal review |
| Feedback: purpose, retention, access/correction/deletion | — | — | — | Pending owner/legal review |
| Staff identity: retention and offboarding | — | — | — | Pending owner/security review |
| Legal holds, retention exceptions and backup reconciliation | — | — | — | Pending owner/legal review |
| Production activation and customer notice | — | — | — | Pending; feature remains disabled |

Record each decision with the approving owner, date, scope and document version. A development candidate, sponsor media-use authorization or local test does not replace restaurant-owner publication acceptance.
