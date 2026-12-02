# Owner decision: false payment verification correction v0.3.4

**Decision date:** 2026-12-02

**Authority:** owner's selection to reverse a false verification

**Scope:** mutable engineering requirements only; frozen specifications remain unchanged

## Direction

- A correction for a payment that was incorrectly verified reverses that verification's ledger credit through an append-only, audited reversal record.
- Preserve the original payment and issued receipt. Clearly identify the original receipt as historical after reversal.
- This action is not a monetary refund and must not record cash returned or a bank transfer. A real refund remains a separate authorized financial action with its own evidence and record.
- This decision selects false-verification reversal for this correction workflow. It does not authorize a separate settled-bill overcharge adjustment under that workflow.
- Keep correction idempotent, revision-guarded, manager-authorized, auditable, and consistent across bill balances, service-day reconciliation, reports and table state.
- Engineering tests use synthetic records. Production use remains subject to the existing security, operational and release gates.

