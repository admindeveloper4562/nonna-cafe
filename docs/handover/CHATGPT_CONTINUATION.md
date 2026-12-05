# NONNA continuation checkpoint

Updated 2026-12-05 UTC. This is an implementation handoff, not qualification or release approval.

## Candidate identity and controls

- Single candidate branch: `codex/production-foundation-20261204`, retaining the PR #83 lineage.
- Integration base: `develop` at `999a04306de499eb0dcaf0dc3bf80854baae5440`.
- Manager email-change implementation commit: `daadd1e03c7e8ed8b3afadf7d3a03af5627cf6c6`, tree `875abc8139847d95e4dee88bbb85bd4d9aa0f78b`.
- Pushed candidate at the time of this update: `89c06b9618929ca0e918aaef8abbdbe8c28dfa88`, tree `7ec301863944599898e44c041804a910eb8d0b5a`; integration base `develop` `999a04306de499eb0dcaf0dc3bf80854baae5440`.
- Candidate branch is published to the existing open PR #83: https://github.com/admindeveloper4562/nonna-cafe/pull/83. The latest source package manifest records the final HEAD/tree and bundle/patch checksums.
- The worktree was clean after publishing `89c06b9`; package artifacts are generated outside the Git worktree.
- No local tests, builds, lint, typecheck, migration checks, preflight, recovery, or automated reviews were executed for the employee identity batches. The owner explicitly authorized pushing despite configured remote pull-request checks. On `89c06b9`, frozen-specification run `47476522603` passed and engineering run `47476522595` was in progress. No workflow was manually dispatched.
- Do not merge, deploy, activate, mutate production, call live providers, change DNS/secrets/resources, or spend money.

## New implementation in this checkpoint

The employee identity vertical now supports protected actual-provenance PIN enrollment and manager recovery through the existing Worker/API entry points:

- Runtime policy adds `PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED`, defaults it to false in Wrangler/Vite/preflight configuration, requires the employee-roster gate, protected identity, and owner-access approval in production, and keeps it separate from operational approval.
- `migrations/0093_protected_employee_pin_setup.sql` adds a unique hash-only one-time setup token, issuance timestamp, and employee-revision binding. Historical migrations were not rewritten; the prior migration head was 0092.
- Protected owner/manager roster authorization issues a random, expiring setup code, stores only its digest, applies rate limits and optimistic revision checks, clears prior credentials on reset, revokes sessions, and audits without logging the code. Owner/manager scope restrictions remain enforced.
- The protected employee setup handler stores actual credentials only on actual employee records, blocks the default PIN, consumes the setup code once, revokes prior sessions, and audits enrollment. Staff identities activate after PIN setup. Manager identities remain blocked until their recorded email is verified.
- Protected manager email verification uses the existing hashed, expiring email-token/outbox provider path. Completion adds the employee-PIN identity only after verification. Provider delivery remains subject to existing explicit approval gates; no provider was called.
- Protected manager PIN recovery issues a verified-email token, replaces the PIN with revision guards, consumes the token, revokes sessions, and records an audit event. The iPad-facing employee sign-in screen exposes setup, email verification, and PIN recovery without presenting email verification as MFA.
- Owners can now request a protected manager email change from the employee roster. A short-lived, one-use token is sent to the replacement address through the existing gated email path; user and employee emails update together only after confirmation, all manager sessions are revoked, and audit details store a hash rather than the address. `migrations/0094_protected_manager_email_change.sql` adds the pending request record and database guards. No provider was called during implementation.
- `tests/unit/protected-employee-pin-setup.test.ts` includes source coverage for one-use setup, actual/synthetic separation, manager verification/recovery, verified email change, replay rejection, throttling, origin/CSRF, and production approvals. `tests/unit/credential-auth.test.ts` fixture setup was extended for the new token lookup join. These cases were authored and not executed.

New integration surfaces are `src/runtime/environment-policy.ts`, `src/runtime/module-registry.ts`, `src/modules/employees-admin.ts`, `src/modules/employee-auth.ts`, `src/modules/credential-auth.ts`, `src/components/EmployeePinSignIn.tsx`, `apps/admin/src/EmployeeManagement.tsx`, and the contracts/configuration files shown by the complete patch. This is production-capable source with qualification pending; do not mark it GREEN.

## Candidate contents and existing integrations

The candidate retains the existing Foundation and earlier integrated work: protected owner setup/CMS and readiness, deployment preflight, emergency controls, public-render policy, actual fulfillment/cleaning, actual service-day reporting, calendar reports, private-event coordinator assignment, transitive activation enforcement, and floor/service-day prerequisites for actual QR requests. PR #79–#82 implementations are preserved in local history; #82 coordinator assignment remains synthetic-only and does not implement actual event settlement.

Complete changed-file inventory and full base-to-candidate binary patch are in the accompanying source package. Candidate migrations relative to develop include `0092_private_event_coordinator.sql`, `0093_protected_employee_pin_setup.sql`, and `0094_protected_manager_email_change.sql`; no historical migration was renumbered. Shared contracts include readiness, reports, fulfillment, events, zone layout, and protected employee PIN setup/result schemas. New routes include protected employee PIN setup, manager email verification and change, and manager PIN recovery. Runtime authorization changes are described above and in `environment-policy.ts`/`module-registry.ts`.

## Current requirement register and remaining implementation

The existing `docs/implementation/tasks.json`, `FULL_GAP_AUDIT.md`, `BLOCKERS.md`, and frozen traceability records remain the broad source registers; they are not complete proof of per-requirement implementation. Current candidate status is **BLUE/incomplete**, with owner qualification pending. Buildable work remains, in dependency order:

1. Actual financial ledger and persistence: actual bills, immutable items, allocations/splits, verified payments, evidence, receipts, refunds/reversals, deposits, settlement and service-day close, paper recovery, and authoritative financial reports.
2. Employee lifecycle remainder: protected user/role administration beyond roster, PIN enrollment/recovery, verified manager email changes, and private photo paths. Actual private-photo read/write/history and manual owner disposition exist but remain unqualified; former-employee metadata minimization remains synthetic-only.
3. Actual operations and events: close remaining protected reservation, arrival, waitlist, floor, service-request, guest/staff order and event dependencies; actual event settlement remains absent.
4. Owner CMS/configuration: complete the settings consumer map, all first-time iPad editors, publication/activation approvals, and readiness evidence from verified actual sources.
5. Public/integrations/privacy/operations: complete actual content, marketing, BI, durable notification/provider workflows, privacy/legal holds, incidents, backup/restore, and rollback architecture.
6. Trace every individual PF-01–PF-30, 19 modules, 15 RMS, 18 QA-RMS, 251 gap entries and applicable forensic finding against code and authored acceptance source. Existing aggregate status documents are not a substitute for individual dispositions.

External blockers remain owner-controlled: actual restaurant/employee/menu/payment/legal values; production D1 and three isolated R2 bindings; canonical domain/DNS/TLS; managed credentials and provider approval; independent exact-candidate security review and G13; physical iPad, QR, printer and network acceptance; measured restore/RPO/RTO; restaurant rehearsal; owner qualification and release authorization.

## Evidence limits, risks, and resumption

- No local tests, build, lint, typecheck, migration validation, preflight, recovery drill, or automated review was started for the implementation commits in this checkpoint. A push to the open PR is owner-authorized to start the repository's existing checks.
- Historical PR #83 CI passed at `149d2b3`, not at this candidate. A pre-reset local unit run reported 448/449 with `tests/unit/protected-business-settings.test.ts` timing out; it was not a passing full run and is not current evidence.
- The new migrations, runtime policy, SQL guards, Worker routes, and iPad UI have not been compiler- or runtime-verified. The authored integration source and broad 18-step acceptance source remain unrun. No independent security or physical-device acceptance exists.
- Resume from the exact packaged branch/ref in `source-review-manifest.txt`, not from the older published PR head. Keep all work on this single candidate. Continue implementation, add regression source with the next coherent batch, commit locally, and refresh the bundle/patch/manifest. The owner alone runs qualification.
- Before qualification, the owner should use the repository-pinned Node/npm versions and review current `package.json` commands. Historical command examples: `npm ci`, specification/release/media checks, lint, typecheck, `npm test`, `npm run test:e2e`, `npm run ops:recovery:verify`, `npm run build`, and `npm run preflight:release`. These are instructions only and must not be run by the implementation agent.

The bundle is the complete committed source; the patch is the full base-to-candidate source diff. Keep both with the package manifest/checksums so another agent can continue without this session. No package, tag, or status here declares a release.
