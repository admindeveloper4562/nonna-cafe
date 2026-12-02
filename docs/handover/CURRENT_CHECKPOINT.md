# Current project checkpoint

Updated: 2026-12-03 02:11 ICT

## Canonical repository

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Canonical `develop`: `500b69078a55b3a6bd85d29a9b00765c23f06f13`.
- Registry: `0.2.76`; 101 tasks, 91 complete, 10 in progress, zero not started. The 251-entry, 17-category gap register remains only partially reconciled.
- PR #49 is merged. Its exact head/tree were `de54f3770b01c81c8263bea7e23e95a64151e2c1` / `535dff444e2a5c086a3fd6d9804f9114f8940675`; engineering runs `46926788145`, `46928169398` and frozen-spec runs `46926788270`, `46928167496` passed.
- The changes from PRs #46–#48 were consolidated through PR #49; the original PR heads are not independent qualification evidence.

## Service-day correction and exact candidate evidence

- Integrated develop run `46929285113` passed provenance, static/unit `223/223`, core `54/54`, privacy/settings `7/7`, and synthetic recovery, but restaurant-day/website was `26/27` (aggregate `310/311`). Staging was skipped.
- The failed browser log says the expected heading `เปิดให้บริการ` was not found after the original test conditionally checked and clicked `เปิดวันบริการวันนี้`. The original error-context and trace paths were logged, but the run has no uploaded artifacts; its API response and trace are unavailable.
- PR #50 adds a request-bound check for the exact `GET /api/v1/staff/service-days/current` response, asserts HTTP 200 and the inserted open day, then waits for the loaded status card. It retains the visible `เปิดให้บริการ` assertion and downstream Bangkok-midnight/UTC-payment assertions. The change is in E2E synchronization; it does not change application runtime or financial behavior.
- PR #50 prior exact head `3be61e7dc8287bc6327def7b393a6cd59f41c3df`, tree `731b6a81fcbe91ac24880587ab86bec5f140764a`, passed engineering run `46940898697` and frozen-spec run `46940898553`: 223 unit + 88 browser tests (311 total), including service-days `1/1`. Static, lint, typecheck, build, audit, all browser groups and aggregate qualification passed; the qualification artifact was retained.
- PR #50 last observed head before this checkpoint refresh was `394b2107f53856ed0731849c41d63c4a1b07c4b1`; it had no exact workflows/checks after synchronize and one ready-event re-trigger. This checkpoint commit advances the PR head; read its exact current SHA from live PR metadata and require fresh exact checks. PR #51 head `b150b4e6afde6b1fc1b6ee0df574aa5615903052` has no remote runs/checks; its focused auth unit file passed 5/5 locally.

## Migrations and staging

- Integrated repository migration inventory: `0001–0078`. Staging is last confirmed through `0077`; migration `0078` has not been confirmed remotely.
- Existing health-only Preview: https://staging-nonna.admin-developer4562.workers.dev. The guarded PR #45 staging run `46914403652` previously verified health `200` and application routes `404`. The failed integrated run skipped deployment, so there is no newer staging result.
- This Cloud task's enforced outbound allowlist does not include the Preview host; a direct HTTPS request was rejected by the proxy. Verify the post-merge deployment through the existing guarded GitHub workflow, not by changing the environment policy.
- Production D1/R2 were not modified. No real email or LINE message was sent. No production deployment occurred.

## Remaining gates and next action

Actual restaurant/employee/bank/tax values, physical iPad and printer acceptance, live provider tests, independent security/privacy review, provider-native backup/recovery, publisher confirmation for CLOUD-001, and production approval remain pending. Authenticator-app MFA remains deferred; email verification is not MFA. Keep application routes on the health-only Preview.

**Next task:** resolve why PR `synchronize`/ready events did not create Actions runs. PR #50 `394b2107f53856ed0731849c41d63c4a1b07c4b1` was the last observed pre-refresh head; the exact current head is in live PR metadata. PR #51 remains `b150b4e6afde6b1fc1b6ee0df574aa5615903052`. Qualify exact current heads before merge. Then integrate #50 if eligible and verify staging provenance, migration `0078`, Preview health 200, application routes 404 and untouched production. Keep #51 separate. The GitHub integration cannot read branch-protection details, so do not infer or bypass review requirements. Continue protected remote access work only with local-auth isolation preserved.
