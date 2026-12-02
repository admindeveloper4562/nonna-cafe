# Owner-directed amendments v0.3.0

**Decision date:** 2026-12-02  
**Authority:** owner-approved amendments to NONNA effective requirements  
**Scope:** engineering milestone 0.19.0; frozen NONNA specifications 0.1.0 and 0.2.0 remain unchanged

## Decisions

1. **Engineering target.** Define v0.19.0 as Engineering Completion and Owner Configuration Readiness: dependency-ready implementation, ordinary iPad CMS workflows, approved synthetic RMS acceptance, exact remote qualification, GitHub synchronization, owner onboarding and Cloud continuation readiness. The label does not itself qualify the milestone, authorize production, or release application 1.0.0.
2. **Email provider.** Temporarily use the owner's existing verified `astarianhq.com` domain for NONNA transactional email. Proposed sender: `NONNA Café <nonna@astarianhq.com>`. Keep the public website domain `nonnacafe.cc.cd`. Owner-reported provider status on 2026-12-02: verified, sending and receiving enabled, `ap-northeast-1`, open and click tracking disabled. A monitored reply-to address remains to be configured separately.
3. **Live delivery.** Provider adapters remain disabled by default. Use synthetic or mocked delivery in engineering. Do not send a verification email or other live message until the owner separately authorizes and verifies the workflow.
4. **Identity.** Implement the approved email-verification workflow for applicable owner/marketing email identities and manager recovery email. Verification is not MFA. Authenticator-app MFA and recovery codes are explicitly deferred by the owner for this milestone; record the residual risk and keep production identity gated by applicable technical security and activation acceptance.
5. **Actual business facts.** NONNA-12 restaurant operating information, actual menu/prices/capacities, employee enrollment, bank/payment details and tax information will be supplied later by the owner. Leave these values missing until supplied and approved. Engineering may use clearly synthetic fixture data only.
6. **Retention and privacy.** Employee photographs remain private; current photos are retained while necessary for active employment, replacements become eligible after 30 days, and former-employee photos after 90 days from termination, subject to legal holds. Minimized employee account metadata retains the existing 365-day rule. Verified/rejected payment slips use the approved 360-day rule after the applicable event/case closure; disposition remains owner-controlled and manual. Financial/tax retention remains unresolved and records must not be automatically destroyed.
7. **External acceptance.** Physical iPad acceptance, actual configuration, live provider delivery, bank and tax verification, printer testing, independent security assessment, provider-native recovery, legal privacy activation, brand publication and production approval remain distinct post-engineering gates.
8. **Deployment and spending.** Do not deploy production, expose the full application through health-only staging, modify unrelated DNS/provider configuration, enable unauthorized external messaging, or incur new charges.

## Required implementation effect

- Update the mutable effective requirements, task registry, traceability, blocker register, owner guide and current checkpoint to cite this decision.
- Keep credentials in managed runtime secrets. Never put provider credentials or bank account data in CMS-readable settings or public Git.
- Keep ordinary business setup available from the iPad CMS; no terminal, source edit, hand-authored JSON, manual SQL, rebuild or redeployment for routine configuration.
- Distinguish policy approval, configuration, technical verification, legal acceptance, external testing and production authorization in status and reports.

