# NONNA v1.0.0-RC release qualification

Updated: 2026-12-03 01:04 ICT

This is a gate tracker, not release approval. The gate names and definitions below are copied from the authoritative [NONNA-DELTA-001 Notion roadmap](https://app.notion.com/p/42a6d0ef3a02814d80d1c6a0d57994c3) (page content fetched 2026-12-02 18:45 ICT). The Notion snapshot marked every gate `Pending`. This repository note records current evidence without changing those definitions or treating deferred acceptance as a pass.

| Gate | Authoritative definition | Status | Current evidence / remaining action |
| --- | --- | --- | --- |
| G01 Scope | All mandatory RMS/PRD/config/QA and gap entries resolved, or verified not applicable with approved rationale; no placeholders on approved public routes. | Pending | 101 registered engineering tasks are not the full 251-entry audit. Row-level evidence reconciliation and approved actual public content remain incomplete. |
| G02 Source | Exact reviewed integrated release SHA, artifact checksum, build versions, migration inventory, frozen-spec checks. | Pending | Develop is `500b69078a55b3a6bd85d29a9b00765c23f06f13`. PR #49 exact candidate passed, but integrated qualification failed one browser test. PR #50 is unqualified. No release artifact/checksum is recorded. |
| G03 Engineering | All required exact-candidate unit, browser, integration, migration upgrade, security regression, accessibility and performance evidence. | Pending | PR #49 exact run passed 311 tests; integrated run `46929285113` was 310/311. PR #50 remote checks have not appeared. Full v1.0.0-RC evidence remains outstanding. |
| G04 Actual configuration | Approved revision IDs/hashes, current restaurant facts, menu/layout, employees, policies, bank/tax/receipt; no fabricated defaults. | Pending | Actual values are intentionally unset until supplied and reviewed through an approved protected application. |
| G05 Identity and security | Actual identity path, independent report, no unresolved high/critical findings, explicit deferred-MFA release decision and accepted residual risks. | Pending | Authenticator-app MFA is deferred; email verification is not MFA. Production identity remains gated pending protected-path qualification, independent review and documented owner risk acceptance. |
| G06 Privacy/legal | Applicable approved notices, retention, request/hold safeguards and legal/accounting acceptance. | Pending | Synthetic privacy workflows exist; owner/legal activation and financial retention approval remain outstanding. No actual records were purged. |
| G07 Infrastructure | Correct one Worker, isolated bindings, domain/TLS, secrets and THB 0 resource headroom, actual monitoring. | Pending | One existing Worker and isolated resources are preserved. Production domain, actual monitoring and full production configuration are not qualified. No additional expenditure is authorized. |
| G08 Providers | Authorized actual test evidence for Resend/LINE and scheduled processors; correct group and minimal recipient data. | Pending | Adapters remain disabled for live delivery. No real email or LINE message has been sent. |
| G09 Devices | Physical iPad/mobile, staff workflows, QR scanning, receipt printer and manual fallback. | Pending | No physical iPad, QR print/scan or receipt-printer acceptance was performed. |
| G10 Recovery | Encrypted backup evidence, provider-native isolated restore, measured RPO/RTO, rollback and privacy reconciliation. | Pending | Run `46929285113` passed synthetic recovery through 78 migrations, 8 R2 objects and 13 hashed files in 30.182 seconds. Production/provider-native encrypted recovery and RPO/RTO were not measured. |
| G11 Rehearsal | Complete end-to-end service day and exception recovery; financial totals reconcile. | Pending | Integrated scenario qualification currently has one failing browser check; an exact correction is pending. No actual restaurant rehearsal occurred. |
| G12 Release plan | Exact deployable artifact, reviewed migrations, approved feature flags, rollback criteria, post-deploy smoke and monitoring plan. | Pending | No release artifact or production run is prepared. Migration `0078` is integrated in GitHub but staging is confirmed only through `0077`; staging deployment was skipped. |
| G13 Owner decision | Explicit approval of the exact release package after G01–G12 pass. | Pending — stop here | No production approval exists. Stop at this gate after G01–G12 are evidenced; require explicit owner approval for the exact release package. |

## Release restrictions

- Do not call v0.19.0 qualified while integrated qualification fails or exact PR #50 checks are absent.
- Do not expose the complete application through the health-only Preview, apply migrations to production, send unauthorized live provider messages, or deploy production.
- Preserve the owner decisions: no Cloudflare Access, Zero Trust or Turnstile; email verification is not MFA; actual restaurant, employee, bank and tax values remain unset; production requires exact-candidate owner approval.
- Update a gate only with candidate-bound evidence, source SHA, environment and approving authority. A synthetic result cannot satisfy physical-device, actual-provider, legal, independent-review or production-approval evidence.
