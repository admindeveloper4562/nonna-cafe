# NONNA continuation checkpoint

Updated: 2026-12-05 (UTC)

## Candidate and handoff rules

- Integration base: `999a04306de499eb0dcaf0dc3bf80854baae5440` (`develop`).
- Implementation checkpoint: `663e0e0c3b4a5441a22c4480f002170eb3cf4379`.
- Tree at that checkpoint: `6db9b9874e6620e8824cc370db16b16edc207e88`.
- Branch: `codex/production-foundation-20261204`.
- The continuation-note update commit follows the implementation checkpoint. The accompanying package manifest identifies the exact packaged HEAD and tree.
- Keep the single-candidate/PR #83 lineage. The last observed published PR #83 head is `149d2b3ddc8ff86d684bc73fbc2e7f5900675a34`; this workspace has not pushed its local commits or changed the PR.
- Do not push or dispatch checks, merge, deploy, activate production, change resources/DNS/secrets, call live providers, or spend money.
- The owner is the only person who may run qualification, review, and acceptance. Do not run tests, builds, lint, typecheck, migration checks, preflight, recovery, automated review, or CI.

## Local commit sequence

The candidate retains PR #83 history and adds:

- `a247066` — bind owner settings to the protected actual menu.
- `7a3a486` — merge PR #79 actual fulfillment and cleaning.
- `f39da2a` — merge PR #80 actual service-day reporting.
- `945115f` — merge PR #81 bounded quarterly/yearly reports.
- `cd18cc4` — merge PR #82 private-event coordinator workflow.
- `ebb6b8d` — enforce transitive operational activation in protected handlers.
- `d1c449f` — allow protected owner CMS floor-plan setup while operational floor activation stays off.
- `663e0e0` — require floor and service-day activation before actual QR ordering.

PRs #79–#82 remain historical source branches and were not merged to `develop`. PR #82's coordinator workflow is synthetic-only; it does not complete actual private-event settlement.

## What this checkpoint implements

The Production Foundation work already on the candidate provides typed runtime policy, production fail-closed gates, module/readiness projection, protected owner setup/CMS, emergency controls, safe public rendering, and a non-mutating preflight. The isolated owner-setup browser flow and acceptance source are present, but neither is newly qualified at the current exact head.

The local PR integrations add protected actual-provenance fulfillment/cleaning, actual service-day report views with unavailable financial totals left null, bounded calendar reports, and event coordinator assignment. Commit `ebb6b8d` adds `getProtectedModuleActor`, which applies recursive activation requirements before the existing protected identity, CSRF, capability, and environment checks. It is wired to staff ordering, kitchen, service-day, fulfillment, and actual table-cleaning paths. Staff ordering now declares service day as a prerequisite; staging flags remain off by default, and production preflight rejects enabling the newly added fulfillment/table-operation flags. Commit `d1c449f` separates protected floor-plan configuration from operational floor activation, allowing authorized CMS setup before operation approval. Commit `663e0e0` requires the active floor/service-day prerequisite chain before actual QR endpoints resolve a session. Regression cases were authored but not executed.

Changed migration relative to the integration base: `migrations/0092_private_event_coordinator.sql`. No historic migration was rewritten. Changed shared API contract files are listed in the source diff/package; they cover readiness, settings, reports, fulfillment, events, system health, and zone layout.

## Requirements still incomplete

Treat the candidate as **BLUE/incomplete**, never GREEN. Buildable work remains, especially:

1. Actual financial ledger, bills, payment allocation, evidence, receipts, refunds/reversals, deposits, actual close/reconciliation, and paper recovery.
2. Complete production employee enrollment/PIN lifecycle and protected user administration.
3. Actual private-event lifecycle and accounting; the integrated PR #82 path is synthetic-only.
4. Complete actual guest-ordering and reservation dependency enforcement and owner-controlled activation across all request paths.
5. Finish owner iPad setup/configuration and readiness consumers; verify every setting reaches its runtime consumer.
6. Complete protected marketing, authoritative actual BI, privacy/legal-hold paths, notification/outbox provider adapters, and backup/recovery operations.
7. Complete the remaining 19-module, 15 RMS, 18 QA-RMS, and 251-gap source implementation and row-level traceability. Existing `FULL_GAP_AUDIT.md`, `tasks.json`, and `BLOCKERS.md` are starting registers, not proof that this scope is complete.

Owner/external gates remain separate: exact-head qualification, independent security review/G13, actual business configuration, production D1/R2 IDs, canonical origin/DNS/TLS, managed credentials, provider acceptance, legal/accounting decisions, physical iPad/QR/printer acceptance, isolated restore measurements, rehearsal, and release authorization.

## Qualification evidence and risks

- No tests, builds, lint, typecheck, release checks, preflight, recovery, or CI were run for local commits after the reset.
- Historical PR #83 exact-head engineering and frozen-spec runs passed at `149d2b3`; they do not qualify this candidate.
- The pre-reset local unit run was 448/449; `tests/unit/protected-business-settings.test.ts` timed out. Do not claim that run passed or rerun it without the owner's direction.
- The exact current candidate has no independent security review or physical-device acceptance. New TypeScript and runtime-policy edits are unverified until owner qualification.
- No new migration validation or full acceptance scenario was executed. The source acceptance cases are authoring evidence only.

## Resume instructions

1. Import the accompanying Git bundle and checkout `codex/production-foundation-20261204`; the package manifest provides exact bundle, patch, HEAD, tree, and base hashes.
2. Read `AGENTS.md`, the immutable baseline specs, effective owner decisions, `docs/implementation/FULL_GAP_AUDIT.md`, `tasks.json`, `BLOCKERS.md`, `MIGRATIONS.md`, and `docs/handover/ISOLATED_FOUNDATION_ACCEPTANCE.md` before touching their affected domains. Do not restart the forensic audit or rewrite frozen documents.
3. Continue in the current order: centralized authorization and schema/persistence; actual financial ledger; identity/owner configuration; restaurant operations; public/integrations/privacy/recovery. Stay on the candidate and add no competing PR.
4. Add regression-test source with each finished implementation batch, but do not execute it. Keep all tests and fixtures disposable and never use production resources or live providers.
5. Before returning the next substantial batch, commit it locally and refresh the bundle/diff/manifest. Do not push; even a draft PR update may trigger prohibited checks.

Owner-only qualification commands, after the owner authorizes qualification and refreshes command definitions from `package.json`:

```bash
npm ci
npm run verify:specifications
npm run validate:release-manifest
npm run media:manifest:check
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run ops:recovery:verify
npm run build
npm run preflight:release
```

These commands are instructions only; they were not run by the implementation agent. Keep production access and provider credentials out of the qualification environment.
