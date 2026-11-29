# Privacy policy decisions for owner and legal review

Document version: 0.1.1
Updated: 2026-11-29
Approval status: v0.2.0 retention decisions approved in Notion; production policy inactive

The approved v0.2.0 policy supplies retention decisions. This sheet tracks implementation and outstanding activation requirements for `PRIV-001`. The test fixtures remain synthetic. See [v0.2.0 Security, Privacy & Abuse Prevention](https://app.notion.com/p/4276d0ef3a028152aff9de7ec6a2c9e0).

| Decision | Required answer | Status |
| --- | --- | --- |
| Data purposes | Confirm purposes for reservation contact details, feedback and staff identities; add/remove inventory entries as needed | Pending owner/legal review |
| Reservation retention | 90 days after terminal status | Approved in Notion. Dashboard eligibility uses the terminal transition, with last update as a conservative legacy fallback. |
| Feedback retention | 180 days for identifiable feedback and 24 months for anonymous aggregates | Approved in Notion. Validate data-class implementation before activation. |
| Staff account retention | 365 days for former-employee metadata and minimized security audit | Approved in Notion. Validate lifecycle timing and minimization before activation. |
| Request authority | Who may act for a customer, acceptable proof methods and who verifies identity | Pending owner/legal review |
| Correction and erasure | Which fields may be corrected, deleted or anonymized; who approves and executes the action | Pending owner/legal review |
| Legal holds | Review every 30 days | Cadence approved in Notion. Confirm role, reason and lifting procedures. |
| Retention exceptions | Allowed operational reasons, maximum duration and renewal authority | Pending owner/legal review |
| Backup reconciliation | Encrypted backup target of 30 days. Retain markers for all restorable affected backups plus 30 days | Approved in Notion. Verify provider capability and restoration evidence before activation. |
| Customer contact | Privacy contact channel and the notice version shown to customers | Pending owner approval |
| Policy activation | Named owner/legal approver and effective date for each record type | Pending; production gate remains closed |

## What the local candidate demonstrates

- Synthetic policies, identity verification records, guarded requests, access/correction/deletion/anonymization/offboarding/token-revocation workflows, legal holds, retention exceptions, audit events and restore reconciliation are exercised with synthetic records.
- Production policy activation requires a non-synthetic approved policy and the explicit `PRIVACY_POLICY_APPROVED=true` runtime configuration. The repository does not set it. The development login is unavailable outside local development.
- No automatic retention purge runs. No real customer data was used. The private R2 restore ledger contains hashed identifiers and operation metadata only; provider restore and marker-lifetime enforcement still need qualification.

Record the approving person, date, decision scope and notice version in an approved policy record before enabling production processing. This sheet and automated tests do not establish legal compliance.
