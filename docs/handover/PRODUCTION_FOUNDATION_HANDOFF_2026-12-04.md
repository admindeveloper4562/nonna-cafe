# Production Foundation handoff — 2026-12-04

This is the current candidate record. It supersedes the 2026-12-03 repository/task snapshots where they disagree; those records remain historical evidence. Production stays untouched.

## Source and branch

- Repository: `admindeveloper4562/nonna-cafe`.
- Live canonical `develop`: `999a04306de499eb0dcaf0dc3bf80854baae5440`, tree `f382c5b643153fcc35f19f8a643d65a5cb4cdbe6`.
- Preserved handoff checkpoint: `handover/production-foundation-checkpoint-2026-12-04` at `68675c2257f92c35ea9c9da490a1416fca5ad41a`; its parent and merge-base with current `develop` are `999a04306de499eb0dcaf0dc3bf80854baae5440`. The checkpoint remains unchanged.
- Dedicated candidate: `codex/production-foundation-20261204`, initially based on the checkpoint. First implementation commit: `b663e3a8f539bd807d22cdda4b086fc80b6b10c8`, tree `2566ef6a220f4f15a7bb296e2045a7de3770a553`. It is local to this Cloud workspace pending exact remote qualification and review.
- No migration was added by this batch. The repository migration inventory is 0001–0091.
- Application/package version remains 0.1.0. Frozen specifications remain unchanged.

## Batch delivered

The candidate fixes the inherited `TS2698` error at `tests/unit/protected-pages-api.test.ts` by giving the isolated actual-provenance test helper the real `Env` type instead of `never`.

The module runtime and owner System Health surface now report implementation assessment, exact-candidate technical qualification, activation request, authorization, effective state, dependencies, and blockers as separate facts. The runtime does not claim feature implementation or exact-candidate qualification without evidence; modules without a configured activation control are shown as unauthorized and not configurable. No CMS or module activation toggle was added.

This batch maps to PF-16 (typed registry), PF-17 (dependency validation), PF-18 (activation state and policy gates), PF-24 (readiness projection), and PF-25 (owner readiness interface). The production environment boundary and release preflight preserved from the checkpoint support PF-01, PF-02, PF-06, PF-12, and PF-28. This mapping is not a claim that the full PF acceptance scenario has passed.

## Exact candidate verification

| Check | Result | Scope |
| --- | --- | --- |
| `npm run verify:specifications` | Passed | 12 frozen v0.1.0 documents and 14 v0.2.0 documents. |
| `npm run validate:release-manifest` | Passed | Manifest 0.2.32; application remains 0.1.0 unreleased-candidate. |
| `npm run media:manifest:check` | Passed | 60 assets. |
| `npm run lint` | Passed | Full repository. |
| `npm run typecheck` | Passed | Wrangler generated Worker types; sandbox Wrangler log-path warning did not fail the command. |
| `npm test` | Passed | 420 tests across 87 files. |
| Targeted Chromium browser checks | Passed | Configuration/readiness acceptance plus two System Health tests and one Chromium cross-browser route test (4 tests total). This includes the 820×1180 and 1366×1024 no-horizontal-overflow checks. |
| `npm run build` | Passed | Vite Worker/client artifacts built. Vite reported existing client chunks over 500 kB. |
| `npm run ops:recovery:verify` | Passed | Local synthetic Miniflare D1/R2 only: 91 migrations, one R2 object, five backup files hashed, 6.753 seconds. Provider recovery and production RPO/RTO were not measured. |
| `git diff --check` | Passed | Candidate patch. |

The first full local Playwright run found horizontal overflow in the new System Health module list; the list and health panels were corrected and the focused viewport/browser checks passed afterward. The same full run could not launch Firefox or WebKit because browser executables were initially absent. The pinned browser binaries were downloaded into `/tmp`, but Playwright then reported missing host libraries (`libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libharfbuzz-icu.so.0`, `libmanette-0.2.so.0`, `libhyphen.so.0`, `libGLESv2.so.2`). The package helper and sudo are unavailable in this Cloud environment; an apt attempt was denied by system directory permissions. Full multi-browser E2E is therefore not locally qualified. No test assertion was weakened.

## Candidate artifact and deployment preflight

The build output is in ignored `dist/`; the machine-readable manifest is [dist/candidate-manifest.json](../../dist/candidate-manifest.json). Regenerate it after the final handover commit so it records the exact branch head and current source tree. It includes application version, artifact sizes and checksums, a migration inventory digest, and managed secret names without values.

Non-mutating `npm run preflight:release` returned `blocked`, `releaseQualified: false`, `productionDeploymentAuthorized: false`, and `deploymentPerformed: false`. Explicit blockers are missing/invalid production D1 `DB` and missing production R2 `MEDIA`, `PRIVATE_MEDIA`, and `BACKUPS`. These externally supplied bindings were not invented or provisioned. The production lifecycle remains `unconfigured`; all approvals and operation flags remain false.

## Parallel work and integration order

The refreshed open PRs remain separate and were not modified:

- PR #79 (`feature/protected-actual-fulfillment-dec04`) is clean but overlaps the checkpoint/candidate in `wrangler.jsonc`, `packages/contracts/src/index.ts`, and `src/modules/zone-layout.ts`. Review/integrate it through protections, then reconcile and requalify this candidate against the resulting `develop` tree.
- PR #80 (actual service-day report separation) and PR #81 (BI calendar periods) both change `ReportsAndExports.tsx`, `src/modules/admin-reports.ts`, and `tests/unit/admin-reports.test.ts`. PR #81 is divergent from #80; qualify/integrate #80 first, then rebase/reconcile and qualify #81 separately.
- PR #82 (private-event coordinator) proposes migration 0092. Keep migration allocation centralized; validate it after the currently integrated 0091 and sequence it through existing protections.

No PR branch, staging resource, or `develop` commit was changed by this worktree. Staging remains health-only.

## Status, blockers, and next work

Overall Production Foundation status: **incomplete (BLUE candidate work exists; mandatory qualification and review remain open)**. The module-readiness slice has focused local evidence, but the complete 18-step isolated acceptance scenario, full multi-browser suite, exact remote CI, independent security review, and all 30 PF acceptances have not been demonstrated. The candidate must not be called GREEN.

Open blockers:

- Exact pull-request engineering and frozen-spec checks on the final candidate head, plus independent review.
- Full E2E in CI or an environment with pinned Chromium, Firefox, and WebKit host dependencies.
- Production D1/R2 bindings and external secret/provider readiness. Missing configuration remains an explicit preflight blocker.
- Owner-supplied restaurant facts, owner identity and bootstrap verification, device/provider/legal acceptance, provider-native restore evidence, and production monitoring.
- G01–G12 release evidence; G13 remains pending explicit owner approval of an exact release package after G01–G12 pass.

Next: submit the dedicated candidate for exact remote checks and independent review, then reconcile open-PR overlaps only through existing protections. Continue PF acceptance from the current candidate without enabling protected flags, deploying, applying production migrations, sending live messages, publishing business content, or incurring costs.
