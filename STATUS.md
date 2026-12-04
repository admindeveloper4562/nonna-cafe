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
- Dedicated candidate `codex/production-foundation-20261204`; first recoverable implementation commit `b663e3a8f539bd807d22cdda4b086fc80b6b10c8`. It is not integrated into develop.
- Current live PRs are #79–#82. Preserve those branches; see [the current checkpoint](docs/handover/CURRENT_CHECKPOINT.md) for overlap and integration order.
- Candidate implementation fixes the `Env`/`never` test typing issue and delivers the first module-readiness batch for PF-16, PF-17, PF-18, PF-24 and PF-25. The registry tracks PF-01–PF-30 as open tasks.

## Exact local evidence

- Frozen-specification verification, release-manifest validation, media-manifest check, full repository lint and typecheck passed.
- Full unit suite: 420 passed across 87 files.
- Production build passed. The build warns that some client chunks exceed 500 kB after minification.
- Local synthetic recovery verification passed for 91 migrations, one R2 object and five hashed backup files in 6.753 seconds. Provider recovery and production RPO/RTO are unmeasured.
- Four focused Chromium browser cases passed, including the iPad/desktop viewport overflow checks and owner module-readiness assertions.
- Full local multi-browser E2E remains unqualified because the Cloud host lacks WebKit system libraries. Exact remote PR engineering/frozen-spec checks and independent review remain pending.

## Staging and production

The candidate was not deployed to staging; no application migration was applied. The staging workflow remains constrained to its existing health-only Preview boundary. The candidate's non-mutating release preflight is blocked because production D1 `DB` and R2 `MEDIA`, `PRIVATE_MEDIA`, and `BACKUPS` bindings are absent. It reports `releaseQualified=false`, `productionDeploymentAuthorized=false`, and `deploymentPerformed=false`. No production resources were accessed or changed.

## Release gates and next step

Task registry 0.2.85 tracks 131 tasks: 92 complete and 39 in progress, including PF-01–PF-30. This count is engineering bookkeeping; it does not close the 251-entry NONNA-DELTA-001 audit or establish readiness.

Actual restaurant facts, owner identity/activation, physical iPad and printer workflows, live Resend/LINE delivery, legal/privacy activation, independent security review, provider-native recovery, production bindings/monitoring, and exact G01–G12 evidence remain open. G13 remains pending explicit owner approval of an exact package after G01–G12 pass. Email verification is not MFA; authenticator-app MFA remains owner-deferred.

Keep all protected and live-provider flags false. Preserve THB 0 additional expenditure, the health-only staging boundary and no production deployment.

See [CURRENT_CHECKPOINT.md](docs/handover/CURRENT_CHECKPOINT.md), [the Production Foundation handoff](docs/handover/PRODUCTION_FOUNDATION_HANDOFF_2026-12-04.md), and [RELEASE_QUALIFICATION.md](docs/handover/RELEASE_QUALIFICATION.md) for current evidence and blockers. The previous status snapshot is preserved in [STATUS_2026-12-03.md](STATUS_2026-12-03.md).
