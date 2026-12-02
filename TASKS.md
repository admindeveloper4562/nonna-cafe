# Project task register

Document version: 0.2.75

Application version: 0.1.0 (unreleased)

Frozen specifications: 0.1.0 and 0.2.0 (immutable)

The machine-readable source is `docs/implementation/tasks.json`; historical qualification evidence is in `docs/implementation/EVIDENCE.md`.

## Current inventory

Registry 0.2.75: 101 tasks — 91 complete, 10 in progress, 0 not started (90.1%). “Complete” means the task's registered engineering criteria are implemented, verified and integrated. It does not close the 251 external audit entries, establish production readiness or authorize release.

In progress: CLOUD-001, QA-005, CFG-001, CFG-002, CFG-003, EMP-003, PRIV-005, RMSQA-001, AUTH-EMAIL-001 and RESEND-001.

`develop` is `ae06a5fb81652dfa2c83514acb1cd782a386b2a1`; PRs #1–#45 are merged, including PR #43. PRs #46–#48 remain open drafts. Their source histories are preserved in ready-for-review PR #49 on `feature/dec02-integrated-qualification`; the source PRs are not represented as merged. Initial exact engineering run `46920080217` identified two failing test fixtures (221/223 passing); fixes are on the latest candidate head and require fresh exact qualification. Frozen-spec run `46920080101` passed.

## Current verification

PR #45 exact source head `8b1f72df5d3de9f40a574aa8792d432b65bad765` and merge `ae06a5fb81652dfa2c83514acb1cd782a386b2a1` share tree `c335d89dd83e7c32a8012f3c70f1ef0ac370def8`. Runs `46889635359` (engineering) and `46889635484` (frozen specifications) passed. PR #45's staging run `46914403652` passed provenance, migration/deploy and health-only smoke steps. No production resource was touched.

The combined candidate adds financial reversal, zone/QR, gap-crosswalk and focused regression work. Current new tests have not run locally because `node_modules` is absent. The full exact-head checks remain pending. Source-derived browser and API route families are recorded in `docs/handover/ROUTES_AND_USER_FLOWS.md`; it identifies that a public private-event request API is not present.

## Open task boundaries

- `CLOUD-001`: runtime acceptance is recorded; publisher-only private visibility and setup/start confirmation remain pending.
- `QA-005` / `RMSQA-001`: current coherent candidate qualification and per-scenario evidence are pending; external and physical-device acceptance remains separate.
- `CFG-001` / `CFG-002` / `CFG-003`: synthetic configuration capability is implemented in integrated sources; actual restaurant/payment/tax values, remote owner activation and iPad acceptance remain pending.
- `EMP-003` / `PRIV-005`: synthetic lifecycle and restore engineering remain distinct from legal activation and any actual deletion.
- `AUTH-EMAIL-001` / `RESEND-001`: email verification is approved; TOTP is owner-deferred; actual email delivery remains disabled pending authorization and provider acceptance.

No task was closed solely to increase the completion percentage. v0.19.0 remains unqualified; application 0.1.0 is unreleased. Production is prohibited without the required gates and explicit owner approval.
