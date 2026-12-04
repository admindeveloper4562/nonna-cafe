# Project status

Document version: 0.2.85 candidate
Updated: 2026-12-04

Application version: 0.1.0 (unreleased)
Frozen specifications: 0.1.0 and 0.2.0 (unchanged)
Engineering milestone 0.19.0: **not qualified**. Production Foundation work is a separate incomplete candidate.

## Repository and candidate

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Live canonical `develop`: `999a04306de499eb0dcaf0dc3bf80854baae5440`, tree `f382c5b643153fcc35f19f8a643d65a5cb4cdbe6`.
- The preserved checkpoint branch `handover/production-foundation-checkpoint-2026-12-04` is at `68675c2257f92c35ea9c9da490a1416fca5ad41a`, directly based on current develop; it remains unchanged.
- Dedicated candidate `codex/production-foundation-20261204`; latest implementation commit `1b5e870f5b0d2c3ab8e07d8717f89db5417d2141`, tree `708f4b1b17f6665c5ad0c31dde91aa8f0a53210e`; first recoverable implementation commit `b663e3a8f539bd807d22cdda4b086fc80b6b10c8`. PR #83 remains open and is not integrated into develop.
- Current live PRs are #79–#82. Preserve those branches; see [the current checkpoint](docs/handover/CURRENT_CHECKPOINT.md) for overlap and integration order.
- Candidate implementation fixes the `Env`/`never` test typing issue; extends module readiness for PF-16/17/18/24/25; verifies empty schema replay for PF-08/09; enforces production maintenance and public-content boundaries for PF-07/20/21; scopes synthetic emergency suspensions and scheduled notification dispatch; and fixes the preflight secret scan so it excludes its own generated manifest and Worker output. The registry tracks PF-01–PF-30 as open tasks.

## Exact local evidence

- Frozen specification (12 v0.1.0 and 14 v0.2.0 docs), release-manifest, media-manifest, full repository lint and typecheck passed.
- Full unit suite: 442 passed across 89 files. The empty-schema test replayed all 91 numbered migrations with empty business tables, zero FK violations and `integrity_check=ok`.
- Production build passed; Vite reports existing client chunks over 500 kB after minification.
- Local synthetic recovery passed for 91 migrations, one R2 object and five hashed backup files in 16.511 seconds. Provider recovery and production RPO/RTO are unmeasured.
- Hosted exact-head engineering run [47368075573](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075573) and frozen-spec run [47368075652](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075652) passed on predecessor `0e871d2`, including all hosted E2E groups. The current PR head's exact checks and review summary are linked from PR #83. Local Playwright startup is blocked by the Cloud/Miniflare `Request.cf` proxy reset.
- Code review on `0e871d2` found the synthetic manager-resume issue fixed by `1b5e870`; use the PR #83 review summary for the current-head result. CodeRabbit skips non-default target branches. G01–G12 remain open and G13 remains pending.

## Staging and production

The candidate was not deployed to staging; no application migration was applied. The staging workflow remains constrained to its existing health-only Preview boundary. The non-mutating production preflight remains blocked because production D1 `DB` and R2 `MEDIA`, `PRIVATE_MEDIA`, and `BACKUPS` bindings are absent; a fresh manifest is generated after publishing the final candidate head. No production resources were accessed or changed.

## Release gates and next step

Task registry 0.2.85 tracks 131 tasks: 92 complete and 39 in progress, including PF-01–PF-30. This count is engineering bookkeeping; it does not close the 251-entry NONNA-DELTA-001 audit or establish readiness.

Actual restaurant facts, owner identity/activation, physical iPad and printer workflows, live Resend/LINE delivery, legal/privacy activation, independent security review, provider-native recovery, production bindings/monitoring, and exact G01–G12 evidence remain open. G13 remains pending explicit owner approval of an exact package after G01–G12 pass. Email verification is not MFA; authenticator-app MFA remains owner-deferred.

Keep all protected and live-provider flags false. Preserve THB 0 additional expenditure, the health-only staging boundary and no production deployment.

See [CURRENT_CHECKPOINT.md](docs/handover/CURRENT_CHECKPOINT.md), [the Production Foundation handoff](docs/handover/PRODUCTION_FOUNDATION_HANDOFF_2026-12-04.md), and [RELEASE_QUALIFICATION.md](docs/handover/RELEASE_QUALIFICATION.md) for current evidence and blockers. The previous status snapshot is preserved in [STATUS_2026-12-03.md](STATUS_2026-12-03.md).
