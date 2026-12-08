# NONNA continuation checkpoint — 2026-12-08

This is a continuation record for the existing candidate, not a new specification or implementation plan. The active target is a safely protected v0.1.0 Preview. v0.2.0 / v1.0.0-rc financial and actual-operations work stays outside this Preview unless a frozen v0.1.0 dependency is demonstrated.

## Candidate and preservation

- Repository: `admindeveloper4562/nonna-cafe`
- Candidate branch: `codex/production-foundation-20261204`
- Integration base (`develop`): `999a04306de499eb0dcaf0dc3bf80854baae5440`
- Remote PR #83 head at checkpoint: `f74aa257dc3f761d15edff73417b54e3ef49fa73` (open, unmerged)
- Latest implementation commit: `747e17a123066e093f2c785855f9273cfd17bcef`, parent `f74aa257dc3f761d15edff73417b54e3ef49fa73`, tree `86707aef0fd15880a0728677e515e32b09823043`
- The implementation commit is local only. No push, CI dispatch, merge, deployment, activation, provider call, production mutation, or spending occurred. The continuation-record commit may follow it; use `git rev-parse HEAD` for the branch tip after this file is committed.
- PRs #79–#82 are already ancestors of #83 through their recorded merge commits; do not merge those branches again.
- Eight unrelated actual-ledger WIP files remain parked in local stash `park actual-ledger WIP Dec 8 outside v0.1 Preview batch`; the original recovery patch is saved in Library as `nonna-actual-ledger-recovery-2026-12-08.patch` (SHA-256 `e896d0d621aef56b9d4561139e02e4c0de29b7c74067f037588d83709abfd1f0`). The stash includes `migrations/0095_actual_billing_ledger.sql`. This candidate now uses migration prefix 0095 for the v0.1 manager-guard correction. If the ledger WIP is resumed, renumber it to 0096 and update its inventory before applying it; do not drop or silently overwrite the stash.

## Implementation in the latest source commit

| Finding | Source change | Regression source |
|---|---|---|
| PIN sign-in JSX branch was unclosed | `src/components/EmployeePinSignIn.tsx` closes the conditional label expression | Existing employee-auth component/browser coverage; not executed here |
| Manager PIN-recovery helper closed as a call instead of a function | `src/modules/credential-auth.ts` closes `completeManagerPinRecovery` correctly | Existing protected manager PIN-recovery flow in `tests/unit/protected-employee-pin-setup.test.ts`; not executed here |
| Setup remained locked after five failures even after cooldown expiry | `src/modules/employee-auth.ts` allows success only when the expired lock is present, still requires the lock to be expired, and clears counters on success in both local synthetic and protected setup paths | Added expired-cooldown cases in `tests/unit/employee-auth.test.ts` and `tests/unit/protected-employee-pin-setup.test.ts`; not executed here |
| Migration 0094 required a manager-verification token for unrelated user/employee email changes | New forward migration `migrations/0095_scope_manager_email_change_guards.sql` applies the verification guard only to linked, non-synthetic manager identities. Non-manager email changes are unaffected. Anonymization is exempt only for the scoped, approved offboarding tombstone, disabled identity and expected redaction address. Historical 0094 is unchanged. | Added manager, non-manager and approved-offboarding trigger cases in `tests/unit/protected-employee-pin-setup.test.ts`; not executed here |

No shared TypeScript API contract or route shape changed. The route access policy was not broadened; migration 0095 narrows database-level email-change enforcement to the protected identity it was designed for. `docs/implementation/MIGRATIONS.md` records the new migration. The tests also load migration 0095 into their SQLite fixture.

## Frozen v0.1.0 P0 implementation register

The following is a source inventory, not qualification or release acceptance. The repository registry last marked WP-01–WP-05 complete and WP-06 in progress before this checkpoint; current code has not been retested. No row is Green based on source presence.

| Requirement | Existing implementation evidence | Current disposition and remaining gate |
|---|---|---|
| PRD-01 Public site | `apps/web/src/App.tsx`, `PublicEditorialViews.tsx`, `src/modules/public-api.ts`; `tests/e2e/site.spec.ts`, `site-navigation.spec.ts` | Source exists. Actual facts, approved publication, reviewed English and physical Safari/iPad acceptance remain unverified. |
| PRD-02 Menu | `apps/web/src/MenuPage.tsx`, `src/modules/menu-admin.ts`, `src/modules/admin-api.ts`; menu option and admin coverage | Source exists. Actual products, prices, dietary facts and publication approval are owner-supplied; no invented menu is permitted. |
| PRD-03 Editorial pages | `PublicEditorialViews.tsx`, revisioned page routes in `src/modules/admin-api.ts`, admin workspaces | Source exists. Actual copy, venue details, legal text, events and promotions need owner review. |
| PRD-04 Reservations | `apps/web/src/ReservationPage.tsx`, `src/modules/reservations.ts`, `apps/admin/src/ReservationManagement.tsx` | Request/review code exists. Actual service windows, booking policy, notice approval and live intake remain gated; no request may be presented as confirmed. |
| PRD-05 CMS workflow | Revisioned draft/preview/publication/rollback handlers in `src/modules/admin-api.ts`; admin application and auth modules | Source exists. Real identity and role acceptance, owner setup, and publication authorization remain open. |
| PRD-06 Media | Media upload, private preview/review and publication paths in `src/modules/admin-api.ts`; `apps/admin` media editor and `tests/e2e/media-upload.spec.ts` | Source exists. Per-asset publication approval and external R2 readiness remain separate. |
| PRD-07 Campaigns | `src/modules/marketing-campaigns.ts`, `marketing-calendar.ts`, `campaign-links.ts`; `apps/admin/src/ContentCalendar.tsx`, `CampaignLinks.tsx` | Source exists, with QR/link and approval workflows. External social posting remains manual and disabled; actual campaign/content approval is external. |
| PRD-08 Analytics/manual reporting | `src/modules/analytics.ts`, `analytics-reports.ts`, `daily-metrics.ts`; admin reporting surfaces | Source exists. Owner-provided historical sales, customer counts, costs and campaign redemption remain unset; estimates and verified figures must remain distinct. |
| PRD-09 Feedback | `apps/web/src/FeedbackPage.tsx`, `src/modules/feedback-notifications.ts`, admin feedback workspace | Source exists. Preserve neutral prompts and no positivity-conditioned incentives; final privacy notice/retention activation and owner UAT remain open. |
| PRD-10 Operations/handover | `src/modules/auth.ts`, `users-admin.ts`, `system-health.ts`, existing recovery/deployment scripts and `docs/handover/IPAD_OWNER_SETUP.md` | Implementation exists in part. Functional staging Preview is blocked on a verified approved access restriction; physical iPad, browser-only maintenance, restore/rollback measurements and owner acceptance remain unverified. |

QR ordering is conditional P1 under the baseline and must not be made a P0 launch dependency. Payment/POS replacement is outside the initial baseline. German and Chinese remain unpublished. The approved 60-photo commercial-use decision does not itself approve every public placement.

## Preview boundary and blockers

The existing `wrangler.staging-preview.json` names Worker `nonna` and uses `src/staging-smoke-worker.ts`. `.github/workflows/staging-preview.yml` applies migrations to the staging D1 binding, deploys that smoke artifact and asserts `/healthz` succeeds while application routes return 404. Preserve that boundary and workflow.

The owner’s Cloudflare read-only confirmation identifies named Preview `staging` on Worker `nonna`, with D1 `nonna-db-staging`, R2 `nonna-media-staging`, `nonna-private-staging` and `nonna-backup-staging`, and alias `staging-nonna.admin-developer4562.workers.dev`. The parent Worker has no active routes, and workers.dev is Previews Only. No approved functional-Preview access restriction was verified. The owner has separately declined adding Cloudflare Access/Zero Trust/Turnstile. Do not replace the smoke Worker, expose the app, or deploy until an already-approved app-level restriction is demonstrated. The safe status remains health-only.

Other external gates: owner approval of business facts and actual menu/prices; media and legal content approval; an approved real owner identity; staging access-control decision; physical iPad/Safari review; external provider/domain acceptance; recovery/rollback measurement; independent security review; owner qualification; and explicit release authorization. Production bindings/credentials, live providers, DNS, spending, merge and deployment remain unauthorized.

## Owner qualification and risks

- **No tests, builds, lint, typecheck, migration replay, browser checks, preflight, automated review, or qualification were executed in this turn.** New regression tests are source only. The remote PR #83 validation in its description belongs to its older head `f74aa257...`, not implementation commit `747e17a...`.
- Migration 0095 has not been replayed. Owner qualification must cover fresh install and the 0094→0095 upgrade, including normal verified manager email change, non-manager email update, denial of unverified manager update, and approved offboarding scope.
- The migration’s offboarding exemption intentionally requires a persisted non-synthetic staff/offboard tombstone joined to an approved request targeting the identity, a disabled user, and the exact redaction-address form. Verify the application’s transaction order during owner acceptance.
- Preserve the candidate's existing migration history and contiguous-number preflight constraints. The parked actual-ledger WIP uses prefix 0095 and must be renumbered before it returns to the candidate.

## Transfer and next concrete actions

The committed Git bundle and full `develop`-to-candidate patch are distributed alongside this checkpoint in the handover Library package. Import the bundle without rewriting history; the source commit’s parent is the existing #83 remote head. Confirm `git rev-parse HEAD`, `git rev-parse HEAD^{tree}`, `git status --short`, and `git merge-base HEAD origin/develop` after import. Keep work on this same candidate.

Next: preserve the existing smoke-only deployment path; continue only dependency-ready v0.1 P0 source work. Before offering any functional Preview, prove an already-approved access boundary. If the owner later authorizes push/qualification, push a coherent candidate once so configured checks may run; do not merge or deploy without the explicit applicable approvals. The owner is the exclusive test, review and acceptance authority under the current workflow.

## Implementation checkpoint — 2026-12-08

Source commit `7c8a9c5ca0b99fe7f2e50f18dd7dd49fe46cb3a8` (parent `77e9400108a02981ab5c13d664122b844aecd2b8`) closes a v0.1.0 PRD-07 gap: campaign QR codes previously had PNG download but no browser print path. The campaign link workspace now prints only the selected QR and its full URL, hides admin controls and other records in print media, and retains PNG download. The owner E2E source now covers print invocation and print-media visibility; it was not executed. Registry task MKT-008 records this implementation and the pending owner printer/browser acceptance. No API contract, migration, provider, activation, or authorization path changed.

The functional staging Preview remains blocked. Read-only source evidence: `wrangler.staging-preview.json` selects `src/staging-smoke-worker.ts`; that Worker returns only `GET /healthz` and 404 for application routes. `.github/workflows/staging-preview.yml` is merge/qualification-gated and deploys the health-only artifact. The confirmed staging D1/R2 bindings are isolated, but the current configuration does not provide an approved whole-Preview access restriction or a verified owner credential. The app’s protected auth protects authorized admin/API actions, but is not sufficient evidence for exposing the functional Preview. Do not change the smoke Worker, add an unapproved access provider, or deploy.

Current implementation status for the v0.1.0 P0 scope is mixed: the existing public, menu, reservation, CMS/media, campaign, reporting, and feedback source paths remain present as catalogued above; this checkpoint adds the missing printable QR behavior. This turn did not re-audit every path end to end, and no requirement is Green from this source inspection. Actual business facts, prices, approved content/media, privacy/legal policy, owner identity, physical device/printer behavior, and owner qualification remain external gates. Do not resume the parked ledger patch as Preview work.
