# Current checkpoint

Updated: 2026-12-05. Historical 2026-12-03 status is preserved in [CURRENT_CHECKPOINT_2026-12-03.md](CURRENT_CHECKPOINT_2026-12-03.md). Do not treat its PR #57 draft status, 73b828c develop SHA, or migration inventory as current.

## Integrated base and candidate

- Repository: `admindeveloper4562/nonna-cafe`; canonical branch: `develop`.
- Refreshed live develop: `999a04306de499eb0dcaf0dc3bf80854baae5440`, tree `f382c5b643153fcc35f19f8a643d65a5cb4cdbe6`.
- Preserved checkpoint: `handover/production-foundation-checkpoint-2026-12-04` at `68675c2257f92c35ea9c9da490a1416fca5ad41a`, directly based on current develop. The checkpoint branch is unchanged.
- Dedicated candidate: `codex/production-foundation-20261204`, current PR head `149d2b3ddc8ff86d684bc73fbc2e7f5900675a34`, tree `4c8857148f920da7cef98c34abe033dbc9d14d27`; first recoverable implementation commit `b663e3a8f539bd807d22cdda4b086fc80b6b10c8`. PR #83 is open to `develop`; it is not integrated.
- Joined owner setup/resume implementation: source commit `5656af32749321fb0cb82b95ff239ca6559d2f7c`; built-asset harness commit `2eca3282a66368c377b415459673404088677931`; selector correction `69a980ba17a8ef6ccd59e5f54f0d00b8f5f2a394`. Exact engineering run [47462246639](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47462246639) passed all hosted groups, including the joined owner browser scenario; frozen-spec [47462246689](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47462246689) passed. Current head `149d2b3ddc8ff86d684bc73fbc2e7f5900675a34` adds readiness-contract corrections; frozen-spec [47463697017](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47463697017) passed and engineering [47463696948](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47463696948) is running. The known local browser startup failure was not retried.
- Current migrations: 0001–0091; this candidate adds none. Application version remains 0.1.0. Frozen specs 0.1.0 and 0.2.0 are unchanged.

See [Production Foundation handoff](PRODUCTION_FOUNDATION_HANDOFF_2026-12-04.md) for source mapping, exact test evidence, artifact/preflight, blockers and parallel-PR sequencing.

## Current qualification and release gates

- Local checks on `149d2b3`: 447/447 unit tests across 91 files, lint, typecheck, production build and `git diff --check` passed. The known Miniflare `Request.cf` local browser startup failure was not retried. Specification, release-manifest, media-manifest and isolated-recovery checks for this new head are delegated to exact hosted CI or the final clean-tree qualification.
- Hosted engineering run [47368075573](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075573) and frozen-spec run [47368075652](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075652) passed all jobs on predecessor `0e871d2`. Current PR-head checks and review are linked from PR #83.
- Hosted run [47462246639](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47462246639) passed the joined owner setup/resume UI scenario on exact head `69a980b`; full engineering/frozen-spec runs passed. The current `149d2b3` readiness-contract changes have new exact CI running in [47463696948](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47463696948). Local Playwright startup remains blocked by the Cloud/Miniflare `Request.cf` proxy reset and was not retried.
- Non-mutating release preflight is blocked by missing production D1 `DB` and R2 `MEDIA`, `PRIVATE_MEDIA`, `BACKUPS` bindings. It reports `releaseQualified=false`, `productionDeploymentAuthorized=false`, and `deploymentPerformed=false`.
- Code review on `0e871d2` found the local synthetic manager-resume bug fixed in `1b5e870`; use PR #83 for the current code/security review results. G01–G12 are not complete; G13 is pending explicit owner approval of an exact package after those gates.
- Current target: a verified `v1.0.0-rc`; no RC or production release has been declared. Current status: **incomplete (BLUE candidate work exists; required qualification/review and external acceptance remain open)**. Do not call the foundation GREEN.

## Open candidate branches

The live open PRs were refreshed on 2026-12-04 and remain separate: #79 protected fulfillment; #80 actual service-day reports; #81 BI calendar periods; #82 private-event coordinator. The candidate does not cherry-pick them. PR #79 overlaps `wrangler.jsonc`, `packages/contracts/src/index.ts`, and `src/modules/zone-layout.ts`; #80 should precede divergent #81, which shares report files; #82 proposes migration 0092 after the current 0091 inventory. See the handoff for the exact heads and integration order.

## Safety boundary and next action

Production was not accessed or changed. No production/staging deployment, production migration, customer action, live provider message, publication, DNS/configuration write, or additional spend occurred. Keep production lifecycle unconfigured and protected/provider flags false; retain the existing health-only staging boundary.

Next: inspect PR #83's hosted exact-head engineering/frozen-spec and joined owner E2E results, fix any findings on the same branch, then continue dependency-ready software-only v1.0.0-rc acceptance. Independent security review, real owner configuration, physical iPad acceptance, production bindings and G13 remain external gates. Never deploy or activate production under this checkpoint.
