# Current checkpoint

Updated: 2026-12-04. Historical 2026-12-03 status is preserved in [CURRENT_CHECKPOINT_2026-12-03.md](CURRENT_CHECKPOINT_2026-12-03.md). Do not treat its PR #57 draft status, 73b828c develop SHA, or migration inventory as current.

## Integrated base and candidate

- Repository: `admindeveloper4562/nonna-cafe`; canonical branch: `develop`.
- Refreshed live develop: `999a04306de499eb0dcaf0dc3bf80854baae5440`, tree `f382c5b643153fcc35f19f8a643d65a5cb4cdbe6`.
- Preserved checkpoint: `handover/production-foundation-checkpoint-2026-12-04` at `68675c2257f92c35ea9c9da490a1416fca5ad41a`, directly based on current develop. The checkpoint branch is unchanged.
- Dedicated candidate: `codex/production-foundation-20261204`, latest implementation commit `1b5e870f5b0d2c3ab8e07d8717f89db5417d2141`, tree `708f4b1b17f6665c5ad0c31dde91aa8f0a53210e`; first recoverable implementation commit `b663e3a8f539bd807d22cdda4b086fc80b6b10c8`. PR #83 is open to `develop`; it is not integrated.
- Current migrations: 0001–0091; this candidate adds none. Application version remains 0.1.0. Frozen specs 0.1.0 and 0.2.0 are unchanged.

See [Production Foundation handoff](PRODUCTION_FOUNDATION_HANDOFF_2026-12-04.md) for source mapping, exact test evidence, artifact/preflight, blockers and parallel-PR sequencing.

## Current qualification and release gates

- Local checks on the implementation batch passed: frozen specifications, release manifest, media manifest, lint, typecheck, 442/442 unit tests across 89 files, build, empty-schema replay (91 migrations, empty restaurant tables, zero FK violations), and synthetic recovery.
- Hosted engineering run [47368075573](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075573) and frozen-spec run [47368075652](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075652) passed all jobs on predecessor `0e871d2`. Current PR-head checks and review are linked from PR #83.
- Local Playwright startup is blocked by a Cloud/Miniflare `Request.cf` proxy reset; the predecessor's hosted E2E groups passed. No local E2E pass is claimed for the new head.
- Non-mutating release preflight is blocked by missing production D1 `DB` and R2 `MEDIA`, `PRIVATE_MEDIA`, `BACKUPS` bindings. It reports `releaseQualified=false`, `productionDeploymentAuthorized=false`, and `deploymentPerformed=false`.
- Code review on `0e871d2` found the local synthetic manager-resume bug fixed in `1b5e870`; use PR #83 for the current code/security review results. G01–G12 are not complete; G13 is pending explicit owner approval of an exact package after those gates.
- Current status: **incomplete (BLUE candidate work exists; required qualification/review and external acceptance remain open)**. Do not call the foundation GREEN.

## Open candidate branches

The live open PRs were refreshed on 2026-12-04 and remain separate: #79 protected fulfillment; #80 actual service-day reports; #81 BI calendar periods; #82 private-event coordinator. The candidate does not cherry-pick them. PR #79 overlaps `wrangler.jsonc`, `packages/contracts/src/index.ts`, and `src/modules/zone-layout.ts`; #80 should precede divergent #81, which shares report files; #82 proposes migration 0092 after the current 0091 inventory. See the handoff for the exact heads and integration order.

## Safety boundary and next action

Production was not accessed or changed. No production/staging deployment, production migration, customer action, live provider message, publication, DNS/configuration write, or additional spend occurred. Keep production lifecycle unconfigured and protected/provider flags false; retain the existing health-only staging boundary.

Next: obtain independent review of PR #83 and address any findings on a new exact candidate head. Reconcile open-PR overlaps only through existing protections, continue feature-specific PF evidence, and preserve G13. Never deploy or activate production under this checkpoint.
