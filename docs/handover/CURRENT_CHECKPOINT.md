# Current project checkpoint

Document version: 0.2.71
Updated: 2026-12-02

## Canonical repository state

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: develop
- Integrated commit: 34152edb95838988a45d77daac8d5d8f9160ee48
- Integrated tree: c11d57c182a9ebe80ff105f4872f97baa7e301be
- PRs #1–#40 are merged. Application 0.1.0 remains unreleased; specifications 0.1.0 and 0.2.0 are immutable.
- PR #40 exact head: 5e26ae97105ab140336f2c40271e68c4a0f301fe; base 55b04196a305b7f52831e9cd823eeb9d2bf0247b. Engineering run 46778241920 and frozen-spec run 46778241833 passed. The merge tree equals the candidate tree.
- Staging run 46779508896 passed exact provenance, no-pending-migrations check, health-only Preview deployment and smoke. URL: https://staging-nonna.admin-developer4562.workers.dev. /healthz returned HTTP 200; /, /admin/, /staff/, /api/v1/auth and /api/v1/admin returned HTTP 404. Production was untouched.

## Latest engineering evidence

The PR #40 engineering workflow took 393 seconds wall time and approximately 12.87 summed runner-minutes. It passed 135 unit tests and 75 Playwright cases across Chromium, Firefox and WebKit. One cleaning-carrier test timed out once at its default 5-second expectation and passed on retry. The focused test now uses a 15-second wait; exact hosted verification of this change is pending.

The workflow restored the same npm cache in all four setup jobs. npm ci took 6–9 seconds; browser installation took 13–76 seconds. E2E group durations were 254 seconds for core, 79 seconds for privacy/settings, and 198 seconds for restaurant-day. Synthetic recovery passed with 61 migrations, 8 R2 objects and 13 hashed backup files. This is local synthetic Miniflare D1/R2 evidence; it does not measure provider-native RPO/RTO. See docs/implementation/EVIDENCE.md.

## Task state

Registry 0.2.71 has 98 tasks: 91 complete, 7 in progress and 0 not started. RMS-01 synthetic employee identity and authorization is complete. Synthetic acceptance for tables, kitchen, beverages, fulfillment, billing, payments, evidence, disabled LINE outbox, service day and reconciliation is integrated. RMSQA-001 remains open until the focused wait adjustment is verified on an exact full candidate without a flaky retry.

CLOUD-001 is runtime-verified and remains open only for publisher confirmation of owner-private visibility and exact setup/start editor values. The current environment showed restricted/enforced networking, allowed npm registry HTTP 200, unlisted example.org HTTP 403, GitHub identity and Wrangler authentication. Credential outputs were suppressed.

## Current candidate work

The current workspace branch is chore/nonna-final-checkpoint, based on the integrated develop tree above. It contains a focused test wait adjustment and this task/status reconciliation. Exact candidate checks are pending. No migration was added. The exact test candidate must pass engineering and frozen-spec checks before integration.

## Remaining work and gates

1. Verify the cleaning-carrier test change in a full exact candidate run and remove the observed flaky retry.
2. Continue CFG-001/CFG-002 using the existing revisioned settings model and source-backed readiness; keep unsupplied business information missing.
3. Complete remaining synthetic privacy/photo lifecycle requirements without activating deletion or retention policy before owner/legal approval.
4. Keep the health-only staging boundary. Do not apply unqualified migrations, expose application routes, touch production or change application version.
5. Keep physical iPad, owner publication, actual restaurant settings, legal privacy, privileged MFA, independent security review, provider-native recovery and production approval as separate gates.

## Exact next development task

RMSQA-001: verify the focused cleaning-carrier wait adjustment on a ready full candidate without a flaky retry. Then continue CFG-001/CFG-002.
