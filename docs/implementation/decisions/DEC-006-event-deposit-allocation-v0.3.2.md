# Owner decision: event deposit allocation v0.3.2

**Decision date:** 2026-12-02  
**Authority:** owner's answers on event deposit accounting and shared-session billing  
**Scope:** v0.19.0 synthetic engineering; frozen specifications 0.1.0 and 0.2.0 remain unchanged

## Decision

- A verified event deposit credits the final bill. Record receipt and application separately so the deposit is not recognized as revenue twice. A held advance is not settled sales revenue until applied to the final bill.
- When event and ordinary orders share one dining session, retain one authoritative bill and split its immutable lines into event and ordinary portions. Apply the event deposit only to the event portion; do not create a competing event bill or charge ordinary lines against the deposit.
- Apply each deposit at most once, preserve integer-satang conservation and financial audit history, and require ordinary manager verification of the eventual final-bill payment.
- Cancellation, no-show, refund or forfeiture disposition remains an owner/manager decision; no automatic refund or forfeiture is authorized.

This decision defines engineering behavior only. Actual deposit values, payment destination verification, legal/accounting treatment and live settlement remain external configuration and acceptance gates.
