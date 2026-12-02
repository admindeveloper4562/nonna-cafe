# Project task register

Document version: 0.2.76
Updated: 2026-12-03

Application version: 0.1.0 (unreleased)

Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable source is `docs/implementation/tasks.json`; historical qualification evidence is in `docs/implementation/EVIDENCE.md`.

## Current inventory

Registry 0.2.76: 101 tasks — 91 complete, 10 in progress, 0 not started (90.1%). “Complete” means the task's registered engineering criteria are implemented, verified and integrated. It does not close the 251 external audit entries, establish production readiness or authorize release.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, PRIV-005, RMSQA-001, AUTH-EMAIL-001 and RESEND-001.

`develop` is `500b69078a55b3a6bd85d29a9b00765c23f06f13`; PR #49 is merged. Changes from PRs #46–#48 were consolidated through PR #49; their original heads are not separate qualification boundaries. PR #49 exact engineering and frozen-spec runs `46926788145`, `46928169398`, `46926788270`, and `46928167496` passed on head `de54f3770b01c81c8263bea7e23e95a64151e2c1` / tree `535dff444e2a5c086a3fd6d9804f9114f8940675`.

## Current verification

PR #45 exact source head `8b1f72df5d3de9f40a574aa8792d432b65bad765` and merge `ae06a5fb81652dfa2c83514acb1cd782a386b2a1` share tree `c335d89dd83e7c32a8012f3c70f1ef0ac370def8`. Runs `46889635359` (engineering) and `46889635484` (frozen specifications) passed. PR #45's staging run `46914403652` passed provenance, migration/deploy and health-only smoke steps. No production resource was touched.

Integrated workflow `46929285113` failed one restaurant-day/website browser case (`26/27`; total `310/311`); staging was skipped. PR #50 prior head `3be61e7dc8287bc6327def7b393a6cd59f41c3df` passed exact engineering `46940898697` and frozen-spec `46940898553` (311/311); its last observed pre-refresh head `394b2107f53856ed0731849c41d63c4a1b07c4b1` had no workflows/checks; this report refresh advances the branch, so read the new exact SHA live. PR #51 current head `b150b4e6afde6b1fc1b6ee0df574aa5615903052` adds a local-only auth regression, focused unit 5/5, but remote checks are absent. Neither is merged. Source-derived route families are in `docs/handover/ROUTES_AND_USER_FLOWS.md`.

## Open task boundaries

- `CLOUD-001`: runtime acceptance is recorded; publisher-only private visibility and setup/start confirmation remain pending.
- `QA-005` / `RMSQA-001`: integrated qualification failed `310/311`; PR #50 prior head passed exact remote engineering and frozen-spec checks (311/311), but its current head has no checks. The original run's trace was referenced in logs but not uploaded as a run artifact. External and physical-device acceptance remains separate.
- `CFG-001` / `CFG-002` / `CFG-003`: synthetic configuration capability is implemented in integrated sources; actual restaurant/payment/tax values, remote owner activation and iPad acceptance remain pending.
- `EMP-003` / `PRIV-005`: synthetic lifecycle and restore engineering remain distinct from legal activation and any actual deletion.
- `AUTH-EMAIL-001` / `RESEND-001`: email verification is approved; TOTP is owner-deferred; actual email delivery remains disabled pending authorization and provider acceptance.

No task was closed solely to increase the completion percentage. v0.19.0 remains unqualified; application 0.1.0 is unreleased. Production is prohibited without the required gates and explicit owner approval.
