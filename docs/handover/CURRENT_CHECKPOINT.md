# Current project checkpoint

Updated: 2026-12-03 01:04 ICT

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical branch: `develop` at `500b69078a55b3a6bd85d29a9b00765c23f06f13`.
- PR #49 is merged. Its exact qualified head is `de54f3770b01c81c8263bea7e23e95a64151e2c1`, qualified tree `535dff444e2a5c086a3fd6d9804f9114f8940675`. Engineering runs `46926788145` and `46928169398`, and frozen-spec runs `46926788270` and `46928167496`, passed. This is candidate evidence, not integrated qualification.
- PRs #46–#48 are shown as merged in live GitHub metadata at the same integration checkpoint; their implementation was consolidated through PR #49. Do not present them as separate qualification boundaries or claim their original heads independently qualified the integrated tree.

## Integrated failure and correction

- Integrated workflow `46929285113` passed provenance, candidate validation, static/unit `223/223`, core browser `54/54`, privacy/settings `7/7`, and synthetic recovery. Restaurant-day/website was `26/27`; aggregate was `310/311`, so qualification failed and staging deployment was skipped.
- The failing scenario is `tests/e2e/service-days.spec.ts`: `an open service day spans Bangkok midnight and attributes late payments with their UTC time`. The Actions log references an error-context file and `trace.zip`, but the run has no uploaded artifacts; those files could not be retrieved. The failing run's service-day API body is therefore unknown.
- Locally, the endpoint returned the inserted synthetic open day and the unchanged full scenario passed. PR #50 adds an assertion against the exact API response issued on workspace load, waits for the loaded service-day card, and retains the `เปิดให้บริการ` and late-payment attribution assertions. Focused Playwright: `1 passed`; targeted ESLint and `git diff --check`: passed.
- PR #50: https://github.com/admindeveloper4562/nonna-cafe/pull/50. Service-day source-change commit `e104dd3a4c71c3f42a30aa36108f8b2218f81e96`, source-code tree `a97e36cbcf3ed99ad85b4268f1586f0fdd299007`; later status-document commits may advance the PR head without changing that source diff. GitHub currently reports no workflow runs/checks for this PR. It is unqualified and must not merge until the exact engineering and frozen-spec checks pass.

## Registry, migrations, and staging

- Registry `0.2.75`: 101 registered tasks; 91 complete, 10 in progress, none not started. Counts are not release readiness or closure of the 251 NONNA-DELTA-001 entries.
- Application `0.1.0`, unreleased. Frozen specifications `0.1.0` and `0.2.0` remain unchanged. Engineering milestone `0.19.0` is not qualified.
- Integrated repository migrations: `0001–0078`. Staging is confirmed only through `0077`; migration `0078` has not been confirmed on staging.
- Existing health-only Preview: https://staging-nonna.admin-developer4562.workers.dev. The post-merge staging deployment was skipped in run `46929285113`. No current deployment, health probe, route probe, or remote migration read-back is claimed. Production was not touched.
- Recovery in run `46929285113`: synthetic 78-migration recovery, 8 R2 objects, 13 hashed files; 30.182 seconds. Production RPO/RTO were not measured.

## Remaining gates and next action

Keep actual restaurant/employee/bank/tax values unset; physical iPad, live Resend/LINE, independent security/privacy review, provider-native recovery, publisher confirmation for CLOUD-001, and explicit production approval remain external gates. Authenticator-app MFA remains deferred; email verification is not MFA. Keep the application Preview health-only.

**Next task:** diagnose why no PR workflow run has appeared for PR #50 and obtain exact remote qualification. If engineering and frozen-spec checks pass, merge under repository rules, verify integrated-tree provenance, then run the guarded staging workflow and confirm migration `0078`, the named Preview URL, `/healthz` HTTP 200, application-route HTTP 404, and untouched production. Update this checkpoint with the exact run IDs and observed results before closing QA-005 or RMSQA-001.
