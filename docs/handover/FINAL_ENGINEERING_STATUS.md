# NONNA final engineering status — current checkpoint

Updated: 2026-12-03 01:04 ICT

## Status

Milestone `0.19.0` — Engineering Completion and Owner Configuration Readiness — is **not qualified**. The merged PR #49 candidate passed its exact PR workflows, but integrated develop failed one browser check. A narrow correction is open as PR #50 and has not received remote qualification. Do not deploy production or expose the full application Preview.

## Repository and versions

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch/SHA: `develop` / `500b69078a55b3a6bd85d29a9b00765c23f06f13`.
- PR #49: merged. Qualified head `de54f3770b01c81c8263bea7e23e95a64151e2c1`; qualified tree `535dff444e2a5c086a3fd6d9804f9114f8940675`.
- PR #50: open, ready for review, base `develop`; service-day source-change commit `e104dd3a4c71c3f42a30aa36108f8b2218f81e96`, source-code tree `a97e36cbcf3ed99ad85b4268f1586f0fdd299007`. The live PR head is authoritative after status-document commits.
- PRs #46–#48 are reported as merged by live GitHub metadata at the same checkpoint as #49. Their functionality is treated as consolidated through PR #49; their original PR heads are not separate qualification evidence.
- Registry `0.2.75`: 101 tasks (91 complete, 10 in progress, 0 not started). The 251-entry, 17-category NONNA-DELTA-001 audit is not fully reconciled or closed.
- Application `0.1.0`, unreleased. Frozen specifications `0.1.0` and `0.2.0` remain unchanged. No application version bump or release is claimed.

## Qualification evidence

PR #49 exact engineering runs `46926788145` and `46928169398` passed; frozen-spec runs `46926788270` and `46928167496` passed. Reported exact-candidate result: 223 unit tests and 88 browser tests (311 total).

Integrated workflow `46929285113` failed aggregate qualification: provenance and candidate validation passed; static/unit `223/223`, core E2E `54/54`, privacy/settings `7/7`, restaurant-day/website `26/27`; total `310/311`. The single failure was `tests/e2e/service-days.spec.ts`, the Bangkok-midnight open-day/payment-attribution scenario. Staging deployment was skipped. The Actions log names `error-context.md` and `trace.zip`, but the run has no uploaded artifacts, so the failed run's API body and trace could not be examined.

Recovery in that run passed synthetically through 78 migrations, restoring 8 R2 objects and verifying 13 hashed files in 30.182 seconds. Production RPO/RTO were not measured. No actual/provider-native recovery is established.

PR #50 verifies the exact service-day API response made by the UI, waits for the loaded service-day card, and retains the visible `เปิดให้บริการ` heading and downstream financial/timezone assertions. Focused local service-day Playwright passed `1/1`; targeted ESLint and `git diff --check` passed. GitHub currently reports no remote workflow runs/checks for PR #50, so exact engineering and frozen-spec qualification are pending. The test correction does not establish a full application pass.

## Tasks and acceptance

The open registered tasks remain `CLOUD-001`, `QA-005`, `CFG-001`, `CFG-002`, `CFG-003`, `PRIV-005`, `RMSQA-001`, `EMP-003`, `AUTH-EMAIL-001`, and `RESEND-001`. Do not close QA-005 or RMSQA-001 until exact candidate and integrated qualification pass. CLOUD-001 still requires publisher-side confirmation of private environment visibility and published setup/start fields.

PR #49 provides integrated source for its included website/CMS, finance, QR, and correction packages, but the 251 audit entries still need evidence-based row-level reconciliation. See [the gap crosswalk](../implementation/FULL_GAP_AUDIT.md), [configuration consumer matrix](../implementation/CONFIGURATION_CONSUMERS.md), [routes and user flows](ROUTES_AND_USER_FLOWS.md), [task register](../implementation/tasks.json), and [checkpoint](CURRENT_CHECKPOINT.md). Those documents remain working evidence records; their presence does not qualify every mapped requirement.

## Architecture and data state

- Existing architecture and the single Worker `nonna` are preserved; staging and production D1/R2 remain separate. No new resources or charges were requested or created.
- Repository migration inventory: `0001–0078`. Staging is last confirmed through `0077`; the guarded deployment after PR #49 was skipped, so migration `0078` is not confirmed on staging.
- Existing Preview: https://staging-nonna.admin-developer4562.workers.dev. Last successful guarded deployment evidence is run `46914403652`, which checked `/healthz` HTTP 200 and application routes HTTP 404. No new health or route request is claimed for this checkpoint. Keep the Preview health-only.
- Production resources were not modified. No live Resend or LINE messages were sent. Actual restaurant, employee, bank, tax and private media data remain unset.
- Authenticator-app MFA is owner-deferred. Email verification is not MFA. Actual provider, physical-device, legal/privacy and independent security acceptance remain pending.

## Current owner and external gates

Still pending: actual restaurant and employee configuration, bank and tax verification, physical iPad and printer acceptance, monitored reply-to and authorized Resend/LINE delivery, privacy/legal activation, independent technical security review, provider-native encrypted recovery with measured RPO/RTO, final brand/media approval, protected staging application activation, production-domain activation, and explicit exact-candidate production approval. These gates do not become complete from synthetic tests.

## Exact next task

Diagnose why no GitHub PR workflow run has appeared for PR #50 and obtain exact engineering plus frozen-spec results. If they pass, merge through repository rules, verify integrated-tree provenance, then run the guarded staging workflow and verify migration `0078`, the named health-only Preview URL, `/healthz` HTTP 200, application routes HTTP 404, and production untouched. Record run IDs and observed outputs before changing task status. If Actions still produce no run, preserve the PR and report the unresolved remote trigger blocker; do not bypass qualification.

## Codex Cloud continuation

Fetch `origin` in a fresh task and compare live `develop` and PR #50 heads before editing. Continue from the canonical branch or the preserved PR branch; do not reset historical state or force-push. Use `docs/handover/CURRENT_CHECKPOINT.md` and the live PR/workflow metadata as current truth. Keep secrets in managed runtime storage, preserve the health-only staging boundary, and do not deploy production.
