# Owner-directed protected payment configuration v0.3.1

**Decision date:** 2026-12-02  
**Authority:** owner's explicit v0.19.0 engineering directive  
**Scope:** refines payment-configuration handling in DEC-004; frozen NONNA specifications 0.1.0 and 0.2.0 remain unchanged

## Decision

Ordinary bank and payment destination details may be configured through the existing protected, revisioned CMS workflow by authorized owner/manager roles. This refines DEC-004's broader prohibition on bank data in CMS-readable settings: restricted payment-destination fields are allowed; provider credentials, bank-login credentials, and unrelated private financial data remain prohibited.

The protected configuration may support accepted payment methods, bank/payee display names, masked account destination details, official payment QR asset references, customer instructions, verification state, owner approval, enable/disable state, and revision history. Keep every actual value unset until supplied and accepted by the owner. An unverified destination cannot be enabled. Customer-facing responses may expose only the approved destination information needed to pay.

Tax identity, tax treatment, VAT status/rate, receipt presentation, and printer settings follow the same protected, revisioned configuration model. Unknown tax status remains unresolved; it must not default to zero. Ordinary receipts must not claim tax-invoice status. Existing issued receipts remain immutable.

This decision authorizes engineering support for protected configuration only. It does not establish actual bank/tax facts, verify a payment destination, approve legal tax treatment, authorize live payment-provider integration, or pass external acceptance.
