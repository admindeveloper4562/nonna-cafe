# Project status

Document version: 0.2.88 candidate
Updated: 2026-12-05

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (unchanged)
Engineering milestone 0.19.0: **not qualified**. The current owner target is a verified `v1.0.0-rc`; no release candidate is qualified or declared. Production Foundation remains a separate incomplete candidate.

## Repository and candidate

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Live canonical `develop`: `999a04306de499eb0dcaf0dc3bf80854baae5440`, tree `f382c5b643153fcc35f19f8a643d65a5cb4cdbe6`.
- The preserved checkpoint branch `handover/production-foundation-checkpoint-2026-12-04` is at `68675c2257f92c35ea9c9da490a1416fca5ad41a`, directly based on current develop; it remains unchanged.
- Dedicated candidate `codex/production-foundation-20261204`; current PR head `149d2b3ddc8ff86d684bc73fbc2e7f5900675a34`, tree `4c8857148f920da7cef98c34abe033dbc9d14d27`; first recoverable implementation commit `b663e3a8f539bd807d22cdda4b086fc80b6b10c8`. PR #83 remains open and is not integrated into develop.
- Current live PRs are #79–#82. Preserve those branches; see [the current checkpoint](docs/handover/CURRENT_CHECKPOINT.md) for overlap and integration order.
- Candidate implementation fixes the `Env`/`never` test typing issue; extends module readiness for PF-16/17/18/24/25; verifies empty schema replay for PF-08/09; enforces production maintenance and public-content boundaries for PF-07/20/21; scopes synthetic emergency suspensions and scheduled notification dispatch; and fixes the preflight secret scan so it excludes its own generated manifest and Worker output. The registry tracks PF-01–PF-30 as open tasks.
- The new joined owner-setup batch adds a fresh-D1 application browser journey from the public surface through owner verification, protected sign-in, revisioned settings, readiness and reload/resume. The one-time verification message is available only through an isolated non-network sink; its flag is false in Wrangler defaults and rejected by production preflight.

## Exact local evidence

- Frozen specification (12 v0.1.0 and 14 v0.2.0 docs), release-manifest, media-manifest, full repository lint and typecheck passed.
- Current source checks on `149d2b3`: lint, typecheck, `git diff --check`, `447/447` unit tests across 91 files, and `npm run build` passed. The batch also fixes shared test-environment readiness projections: system-health and effective-readiness contracts accept `test`, configuration readiness identifies `test` accurately, and module readiness evaluates actual configuration dependencies in disposable test mode. The application build completed despite the sandbox's Wrangler log-path warning; existing >500 kB client chunk warnings remain.
- The predecessor candidate replayed all 91 numbered migrations with empty business tables, zero FK violations and `integrity_check=ok`; its isolated recovery passed. Vite reports existing client chunks over 500 kB after minification.
- Local synthetic recovery passed for 91 migrations, one R2 object and five hashed backup files in 16.511 seconds. Provider recovery and production RPO/RTO are unmeasured.
- Exact-head engineering run [47462246639](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47462246639) and frozen-spec run [47462246689](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47462246689) passed on `69a980ba17a8ef6ccd59e5f54f0d00b8f5f2a394`, including all hosted E2E groups; the joined owner setup/resume test passed in the privacy/settings job. On current head `149d2b3ddc8ff86d684bc73fbc2e7f5900675a34`, frozen-spec run [47463697017](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47463697017) passed and exact engineering run [47463696948](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47463696948) is running. The new readiness-contract changes still require exact-head hosted qualification. Earlier failed attempts `47460479609` (asset MIME routing) and `47461701765` (non-unique sign-in locator) are superseded by the passing 69a run; neither was silently relabeled as passing.
- Code review on `0e871d2` found the synthetic manager-resume issue fixed by `1b5e870`; use the PR #83 review summary for the current-head result. CodeRabbit skips non-default target branches. G01–G12 remain open and G13 remains pending.

## Staging and production

The candidate was not deployed to staging; no application migration was applied. The staging workflow remains constrained to its existing health-only Preview boundary. The non-mutating production preflight remains blocked because production D1 `DB` and R2 `MEDIA`, `PRIVATE_MEDIA`, and `BACKUPS` bindings are absent; a fresh manifest is generated after publishing the final candidate head. No production resources were accessed or changed.

## Release gates and next step

Task registry 0.2.88 tracks 131 tasks: 92 complete and 39 in progress, including PF-01–PF-30. This count is engineering bookkeeping; it does not close the 251-entry NONNA-DELTA-001 audit or establish readiness.

Actual restaurant facts, owner identity/activation, physical iPad and printer workflows, live Resend/LINE delivery, legal/privacy activation, independent security review, provider-native recovery, production bindings/monitoring, and exact G01–G12 evidence remain open. G13 remains pending explicit owner approval of an exact package after G01–G12 pass. Email verification is not MFA; authenticator-app MFA remains owner-deferred.

Keep all protected and live-provider flags false. Preserve THB 0 additional expenditure, the health-only staging boundary and no production deployment.

See [CURRENT_CHECKPOINT.md](docs/handover/CURRENT_CHECKPOINT.md), [the Production Foundation handoff](docs/handover/PRODUCTION_FOUNDATION_HANDOFF_2026-12-04.md), and [RELEASE_QUALIFICATION.md](docs/handover/RELEASE_QUALIFICATION.md) for current evidence and blockers. The previous status snapshot is preserved in [STATUS_2026-12-03.md](STATUS_2026-12-03.md).
