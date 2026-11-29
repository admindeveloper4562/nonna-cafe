# Privacy policy decisions for owner and legal review

Document version: 0.1.0
Updated: 2026-11-29
Approval status: pending; no production policy is active

This is the short business decision sheet for `PRIV-001`. The application can store approved policy values, but engineering examples are synthetic and must not be treated as a legal or restaurant policy.

| Decision | Required answer | Status |
| --- | --- | --- |
| Data purposes | Confirm purposes for reservation contact details, feedback and staff identities; add/remove inventory entries as needed | Pending owner/legal review |
| Reservation retention | Number of days after which eligible terminal reservation records may be considered for a request or deletion | Pending; no default |
| Feedback retention | Number of days and whether any feedback should be retained after de-identification | Pending; no default |
| Staff account retention | How long disabled account metadata and access audit references are retained | Pending; no default |
| Request authority | Who may act for a customer, acceptable proof methods and who verifies identity | Pending owner/legal review |
| Correction and erasure | Which fields may be corrected, deleted or anonymized; who approves and executes the action | Pending owner/legal review |
| Legal holds | Authorized roles, reason categories, expiry/review cadence and lifting authority | Pending owner/legal review |
| Retention exceptions | Allowed operational reasons, maximum duration and renewal authority | Pending owner/legal review |
| Backup reconciliation | How long hashed deletion/revocation markers must remain to cover retained backups and when they may be retired | Pending owner/legal review |
| Customer contact | Privacy contact channel and the notice version shown to customers | Pending owner approval |
| Policy activation | Named owner/legal approver and effective date for each record type | Pending; production gate remains closed |

## What the local candidate demonstrates

- Synthetic policies, identity verification records, guarded requests, access/correction/deletion/anonymization/offboarding/token-revocation workflows, legal holds, retention exceptions, audit events and restore reconciliation are exercised with synthetic records.
- Production policy activation requires a non-synthetic approved policy and the explicit `PRIVACY_POLICY_APPROVED=true` runtime secret. This secret is not configured in the repository. The development login is unavailable outside local development.
- No automatic retention purge runs. No real customer data was used. The private R2 restore ledger contains hashed identifiers and operation metadata only; its retention period remains a policy decision.

Record the approving person, date, decision scope and notice version in an approved policy record before enabling production processing. This sheet and automated tests do not establish legal compliance.
