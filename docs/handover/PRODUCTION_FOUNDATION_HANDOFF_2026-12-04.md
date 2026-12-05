# Production Foundation handoff — 2026-12-04

This is the current candidate record. It supersedes the 2026-12-03 repository/task snapshots where they disagree; those records remain historical evidence. Production stays untouched.

## Source and branch

- Repository: `admindeveloper4562/nonna-cafe`.
- Live canonical `develop`: `999a04306de499eb0dcaf0dc3bf80854baae5440`, tree `f382c5b643153fcc35f19f8a643d65a5cb4cdbe6`.
- Preserved handoff checkpoint: `handover/production-foundation-checkpoint-2026-12-04` at `68675c2257f92c35ea9c9da490a1416fca5ad41a`; its parent and merge-base with current `develop` are `999a04306de499eb0dcaf0dc3bf80854baae5440`. The checkpoint remains unchanged.
- Dedicated candidate branch: `codex/production-foundation-20261204`, first implementation commit `b663e3a8f539bd807d22cdda4b086fc80b6b10c8`. Latest implementation commit `1b5e870f5b0d2c3ab8e07d8717f89db5417d2141`, tree `708f4b1b17f6665c5ad0c31dde91aa8f0a53210e`, is on the dedicated candidate branch. PR #83 remains open to `develop` and unmerged; see the PR for the current head after this handover update.
- No migration was added by this batch. The repository migration inventory is 0001–0091.
- Application/package version remains 0.1.0. Frozen specifications remain unchanged.

## Batch delivered

The candidate fixes the inherited `TS2698` error at `tests/unit/protected-pages-api.test.ts` by giving the isolated actual-provenance test helper the real `Env` type instead of `never`.

The module runtime and owner System Health surface now report implementation assessment, exact-candidate technical qualification, activation request, authorization, effective state, dependencies, and blockers as separate facts. The runtime does not claim feature implementation or exact-candidate qualification without evidence; modules without a configured activation control are shown as unauthorized and not configurable. No CMS or module activation toggle was added.

This batch maps to PF-16 (typed registry), PF-17 (dependency validation), PF-18 (activation state and policy gates), PF-24 (readiness projection), and PF-25 (owner readiness interface). The production environment boundary and release preflight preserved from the checkpoint support PF-01, PF-02, PF-06, PF-12, and PF-28. This mapping is not a claim that the full PF acceptance scenario has passed.

Subsequent coherent fixes in the same candidate correct release-manifest self-inventory (PF-06), add a fresh empty-schema replay test for all numbered migrations (PF-08/PF-09), and enforce the lifecycle boundary in production (PF-07/PF-20). Production operation authorization now requires `APP_LIFECYCLE=operational`; maintenance retains approved owner authentication and the admin app shell while returning a no-store Thai/English maintenance response and blocking public settings, contact, campaign redirects, and media. These changes do not activate any operation.

The later review correction batch preserves all public HTML behind the fail-closed publication gate while allowing required static owner-shell assets in maintenance; ties actual staff-ordering readiness to activated PIN credentials; scopes emergency suspension checks to local synthetic records while preserving the guest-ordering handler response; filters scheduled notification provenance before the queue limit; keeps synthetic weekly snapshots in the isolated runtime; and lets local synthetic managers resume suspended work when they have `settings:write`. The deployment preflight now excludes its own generated manifest from client-secret scanning while still detecting a secret identifier inside a client asset. These checks do not authorize production operation or live delivery.

## Exact candidate verification

| Check | Result | Scope |
| --- | --- | --- |
| `npm run verify:specifications` | Passed | 12 frozen v0.1.0 documents and 14 v0.2.0 documents. |
| `npm run validate:release-manifest` | Passed | Manifest 0.2.32; application remains 0.1.0 unreleased-candidate. |
| `npm run media:manifest:check` | Passed | 60 assets. |
| `npm run lint` | Passed | Full repository. |
| `npm run typecheck` | Passed | Wrangler generated Worker types; sandbox log-path warning was avoided with a temporary log directory. |
| `npm test` | Passed | 442 tests across 89 files on implementation commit `1b5e870`. |
| Empty database migration replay | Passed | New test replays all 91 numbered schema migrations in in-memory SQLite; restaurant/user/content/menu/employee/order/billing/reservation/service tables are empty, foreign-key check returns zero rows and integrity check is `ok`. |
| Focused correction tests | Passed | 5/5 across preflight-manifest scanning and local synthetic manager resumption. |
| Hosted Playwright groups | Passed on predecessor | Exact PR head `0e871d2`: core, privacy/settings and restaurant-day groups all passed. Current PR-head checks are linked from PR #83. |
| Local Playwright attempt | Blocked | Cloud/Miniflare Worker startup reset while handling `Request.cf`; no local browser pass is claimed for `1b5e870`. |
| `npm run build` | Passed | Exact source tree built Worker and client. Vite reported client chunks over 500 kB. |
| `npm run ops:recovery:verify` | Passed | Local synthetic Miniflare D1/R2 only: 91 migrations, one R2 object, five hashed backup files, 16.511 seconds. Provider recovery and production RPO/RTO were not measured. |
| Frozen specs / release manifest / media manifest | Passed | 12 frozen v0.1.0 documents, 14 v0.2.0 documents, release manifest 0.2.32, 60 public media assets. |
| `git diff --check` | Passed | Candidate patch and handover changes. |

The first full local Playwright run found horizontal overflow in the new System Health module list; the list and health panels were corrected and the focused viewport/browser checks passed afterward. The same full run could not launch Firefox or WebKit because browser executables were initially absent. The pinned browser binaries were downloaded into `/tmp`, but Playwright then reported missing host libraries (`libgtk-4.so.1`, `libgraphene-1.0.so.0`, `libharfbuzz-icu.so.0`, `libmanette-0.2.so.0`, `libhyphen.so.0`, `libGLESv2.so.2`). The package helper and sudo are unavailable in this Cloud environment; an apt attempt was denied by system directory permissions. Full multi-browser E2E is therefore not locally qualified. No test assertion was weakened.

## Exact remote qualification

At predecessor code head `0e871d2a02cabe78d2fb858eaeab7d3222a1e4fe`, frozen-spec run [47368075652](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075652) and engineering run [47368075573](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/47368075573) passed, including all hosted E2E groups and aggregate quality. Code review on that head found a local synthetic manager-resumption defect, corrected in `1b5e870`; current-head exact checks and fresh code/security review are linked from PR #83. CodeRabbit skips this non-default base. Do not merge until required independent review, exact qualification, and G13 approval are recorded.

## Candidate artifact and deployment preflight

The build output is in ignored `dist/`; a machine-readable candidate manifest and checksummed portable package will be regenerated for the final pushed PR head after the build and clean-tree preflight. They identify a candidate artifact only, not a release.

Non-mutating `npm run preflight:release` is expected to remain `blocked`, with `releaseQualified: false`, `productionDeploymentAuthorized: false`, and `deploymentPerformed: false`, because production D1 `DB` and R2 `MEDIA`, `PRIVATE_MEDIA`, and `BACKUPS` are not supplied. The scanner's prior false positive from reading secret names in its own generated manifest is fixed and is being rechecked against the final clean candidate. No external binding or credential was invented or provisioned. The production lifecycle remains `unconfigured`; all approval and operation flags remain false.

## Parallel work and integration order

The refreshed open PRs remain separate and were not modified:

- PR #79 (`feature/protected-actual-fulfillment-dec04`) is clean but overlaps the checkpoint/candidate in `wrangler.jsonc`, `packages/contracts/src/index.ts`, and `src/modules/zone-layout.ts`. Review/integrate it through protections, then reconcile and requalify this candidate against the resulting `develop` tree.
- PR #80 (actual service-day report separation) and PR #81 (BI calendar periods) both change `ReportsAndExports.tsx`, `src/modules/admin-reports.ts`, and `tests/unit/admin-reports.test.ts`. PR #81 is divergent from #80; qualify/integrate #80 first, then rebase/reconcile and qualify #81 separately.
- PR #82 (private-event coordinator) proposes migration 0092. Keep migration allocation centralized; validate it after the currently integrated 0091 and sequence it through existing protections.

No PR branch, staging resource, or `develop` commit was changed by this worktree. Staging remains health-only.

## Status, blockers, and next work

Overall Production Foundation status: **incomplete (BLUE candidate work exists; full foundation acceptance and independent review remain open)**. Exact PR CI passed, but the complete 18-step isolated acceptance scenario, physical-device acceptance, independent security review, external production configuration, and all 30 PF acceptances have not been demonstrated. The candidate must not be called GREEN.

Open blockers:

- Review the current exact-head checks and independent code/security findings on PR #83; address any new findings before considering integration.
- Production D1/R2 bindings and external secret/provider readiness. Missing configuration remains an explicit preflight blocker.
- Owner-supplied restaurant facts, owner identity and bootstrap verification, device/provider/legal acceptance, provider-native restore evidence, and production monitoring.
- G01–G12 release evidence; G13 remains pending explicit owner approval of an exact release package after G01–G12 pass.

Next: submit the dedicated candidate for exact remote checks and independent review, then reconcile open-PR overlaps only through existing protections. Continue PF acceptance from the current candidate without enabling protected flags, deploying, applying production migrations, sending live messages, publishing business content, or incurring costs.
