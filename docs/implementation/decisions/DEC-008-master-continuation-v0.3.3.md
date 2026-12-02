# Owner-directed master continuation v0.3.3

**Decision date:** 2026-12-02  
**Authority:** owner-directed continuation roadmap  
**Scope:** mutable delivery and acceptance records only; frozen specifications 0.1.0 and 0.2.0 remain unchanged

## Direction

- Use `NONNA-DELTA-001` as the working gap register and release roadmap. Its audit entries and proposed milestone sequence organize work; they do not silently amend the frozen specifications. Reconcile source evidence and implementation status before closing any gap.
- Continue from the actual canonical `develop` head and qualify exact candidate commits. Preserve Git history, the existing health-only staging boundary, and the production approval gate.
- The approved temporary Resend domain and email-verification direction in DEC-004 and DEC-007 remain in force. Keep authenticator-app MFA deferred for this engineering window; email verification is not MFA. Actual delivery and the residual security risk remain separate acceptance items.
- Implement internal privacy-request and verified critical-system notifications to the owner's approved internal recipient. Notifications must be minimal, durable, deduplicated, retry-bounded and auditable; never include tokens, credentials, payment evidence, private photographs or unrestricted personal data. Provider delivery remains disabled until separately authorized.
- Actual restaurant, employee, bank, tax and printer values will be supplied later through the protected owner workflow. Do not fabricate values or put private operating data in public repository records.
- This direction authorizes engineering work only. It does not qualify a milestone, approve live messaging, pass external acceptance, authorize production deployment, or release application 1.0.0.

