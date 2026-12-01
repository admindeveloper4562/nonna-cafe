# PROJECT NONNA — cloud-to-local handover

Updated: 2026-12-01

> Historical handover file. The previous local-authority instructions below were superseded by the owner’s current Cloud-only development directive. The active checkpoint is [CURRENT_CHECKPOINT.md](CURRENT_CHECKPOINT.md); this document is retained for its earlier test and transfer evidence.

## Previous task handover — persistent AI toolkit, before CI integration

- Dedicated configuration branch: `chore/ai-development-toolkit`, based on `develop` `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d` and published at `c216c8a4a765259bb22077682d9e5eba1bad7ed8`. The toolkit files are present; CI changes and task reconciliation are now being added. AI-001 remains in progress until hosted checks pass and the PR integrates.
- The pinned context-mode/Serena packages, local MCP checks, Ponytail source pin, reviewed context-mode hooks and reusable setup are documented in `docs/development/AI_TOOLKIT.md`. The current hosted Codex tool inventory exposes neither context-mode nor Serena and does not expose hook event traces; use the repository skills and report those runtime limits accurately.
- The earlier WebKit workaround and toolkit verification passed without system package installation: 116 unit tests, 67 grouped Playwright tests across Chromium/Firefox/WebKit, lint, TypeScript and build. This sprint has not repeated the full suite. No remote D1, R2, Worker, staging or production resource was changed.
- Exact next task: publish and integrate the CI/toolkit PR, verify its required checks and actual timing evidence, then update the existing RMS acceptance candidate against the latest `develop` and continue RMS-01 employee lifecycle and authorization gaps. Preserve production identity/MFA gates.

## Previous local operating authority — superseded

Local Codex is the sole active implementation authority by the owner's direction. Codex Cloud is paused as a preserved standby. Keep NONNA-Development, its network policy, configured credentials, setup/start scripts, GitHub workflows and existing Cloudflare resources available for later owner-directed use. Do not assign or start another Cloud implementation task.

GitHub develop is the canonical integrated source. Preserve history, use reviewed PRs and never force-push. Production remains prohibited without explicit candidate-specific owner approval.

## Integrated repository state

- Repository: https://github.com/admindeveloper4562/nonna-cafe
- Latest integrated application-source develop at handover: b73d00ec57f0a33c9c26968ea0fc15df4d765f89, PR #10 merge.
- PRs #1–#10 are merged, including PR #2 and PR #3. At the latest GitHub check before this documentation-only closeout was created, there were no open PRs.
- PR #10 title: CFG-001/002 verify business profile readiness. Feature branch: feature/CFG-001-opening-hours-readiness. Final feature head: 625ceb19bc87d7194e3b4cc428cb7c38ea4a111d. Source commits: 02a12330b979f6f53469abed7ef8ba9bdb4282c2 and 45219835d19a4894460910ac16707d8f1d614641. Merge commit: b73d00ec57f0a33c9c26968ea0fc15df4d765f89.
- A documentation-only closeout branch is based on that merge. After its reviewed integration, fetch origin/develop before beginning the next task; the integrated documentation commit will advance develop without changing application source.
- Application version 0.1.0 remains unreleased. Effective specification is 0.2.0. Target milestone is 0.10.0, not qualified.

## Task registry and module status

Registry version 0.2.38: 97 unique tasks, 71 complete, 14 in progress and 12 not started. No counts were changed to make the handover look complete.

- EMP-002 is complete and integrated, including stable role-prefixed identifiers, atomic allocation/history, owner/manager scope, synthetic employee PIN lifecycle, lockout, session cap, expiry and revocation.
- RMS-01 remains partial/in progress. The employee identity foundation is present, but wider role-capability/lifecycle acceptance, full 0.10.0 qualification and independent production security/MFA gates remain.
- RMS-02 remains partial/in progress. The central revisioned settings and iPad CMS foundation exists, including the 15-category readiness overview and integrated profile, preparation-station and reservation-policy sources. Remaining configuration categories, workflows and complete iPad acceptance are open.
- CFG-001 and CFG-002 remain partial/in progress. PR #10 adds opening-hours completeness and owner-only revision-scoped verification to profile readiness. Unknown weekdays and unsupplied business facts remain unset. Existing settings revisions, contracts and audit_events are reused; no migration or real restaurant facts were added.
- CLOUD-001 runtime network, authentication and guarded health-only staging evidence is present. It remains open only for exact publisher confirmation of the published setup/start editor values; owner-private visibility is owner-reported and cannot be independently inspected by the runtime tool.

## PR #10 CI and focused tests

PR #10 exact-head engineering run 46341290727 passed the quality job, including npm install, high-severity audit, Chromium/Firefox/WebKit browser installation, npm run check and npm run ops:recovery:verify. Exact-head frozen specification run 46341290775 passed. Post-merge engineering run 46341851030 and frozen-spec run 46341850938 passed on develop b73d00ec57f0a33c9c26968ea0fc15df4d765f89. The post-merge workflow passed quality, synthetic recovery, staging qualification, binding/migration deployment and immutable URL smoke.

Focused source-branch commands passed:
- npm run typecheck
- targeted ESLint on changed source/test files
- npx vitest run tests/unit/configuration-readiness.test.ts (1 passed)
- env -u CI npx playwright test --project=chromium tests/e2e/settings.spec.ts (1 passed)
- npm run verify:specifications (12 frozen v0.1.0 and 14 sanitized v0.2.0 documents)
- npm run build

The full historical qualification suite was not repeated locally for this profile slice. Preserve the prior clean-checkout evidence: 56 unit tests, 35 Playwright tests across Chromium, Firefox and WebKit, 23 migrations, four byte-for-byte R2 restores, lint, TypeScript and build. PR #9 separately passed hosted qualification with 65 unit tests, 46 Playwright tests and synthetic recovery for 35 migrations, eight hashed backups and four restored R2 objects.

## Cloud egress, authentication and setup evidence

The newly launched Cloud task reported outbound policy restricted and enforced. Without sending credentials, the allowed registry.npmjs.org request returned HTTP 200 and harmless unlisted example.org was denied at proxy CONNECT with HTTP 403. GitHub identity was verified using gh api user --jq .login and Wrangler 4.168.0 whoami authenticated Cloudflare; no credential values were printed. Environment status showed configured credential bindings ready.

Reusable setup and start steps are documented in docs/handover/CODEX_CLOUD.md. The WebKit library workaround is reproducible with scripts/cloud-webkit-bundle-deps.sh; its focused WebKit smoke passed. The setup was exercised without installing system packages. CLOUD-001 stays open until the owner/publisher confirms the exact published setup and start editor values. This gate does not block local development.

## Staging and migration status

- One Worker: nonna. Isolated staging Preview: staging. Actual URL: https://staging-nonna.admin-developer4562.workers.dev.
- Reused bindings/resources: nonna-db-staging, nonna-media-staging, nonna-private-staging and nonna-backup-staging. Existing GitHub staging and production environments remain.
- PR #10 post-merge run 46341851030 passed staging qualification, existing-binding validation, migration/deploy and immutable URL smoke.
- GET /healthz returned HTTP 200. Application routes /, /admin/, /staff/, /api/v1/auth and /api/v1/admin returned HTTP 404. Do not expose the full restaurant application until application-side staging security is qualified.
- Migrations 0001–0035 remain the inventory and applied staging set. PR #10 added no migration. No production database, bucket, Worker or other production resource was modified. No duplicate infrastructure or paid service was created.

## Exact next local task — identified, not started

Task: CFG-001 with CFG-002 readiness coverage. Connect zones-tables-dining readiness to the existing synthetic zone and table sources.

Dependencies: effective specification 0.2.0; the existing revisioned business-settings foundation; existing zone-layout/table persistence, APIs, contracts and authorization.

Inspect these affected areas on latest develop before editing:
- src/modules/business-settings.ts and src/modules/zone-layout.ts
- packages/contracts/src/settings.ts and packages/contracts/src/zone-layout.ts
- src/client/business-settings-api.ts and src/client/zone-layout-api.ts
- apps/admin/src/ConfigurationManagement.tsx
- tests/unit/configuration-readiness.test.ts, tests/e2e/zones.spec.ts and tests/e2e/settings.spec.ts

Acceptance: derive readiness from existing persisted synthetic zone/table records; reuse revision and authorization rules; keep unknown business facts unset; expose no provider secrets; add focused API/UI checks; preserve the health-only staging boundary. Do not add a competing persistence schema.

## Local resume commands

Use Node v24.22.3 and npm 11.19.1, matching .nvmrc and package.json. From the repository checkout:
1. git fetch origin --prune
2. git switch develop
3. git pull --ff-only
4. nvm use
5. npm ci
6. npm run verify:specifications
7. Run focused checks for the next slice, including npm run typecheck, npx vitest run tests/unit/configuration-readiness.test.ts, and the relevant Chromium Playwright tests in tests/e2e/zones.spec.ts and tests/e2e/settings.spec.ts. Inspect package scripts and current develop before relying on these exact commands.

## Outstanding owner actions and safety gates

- Confirm exact published NONNA-Development setup and start editor values if CLOUD-001 must be closed. The owner-reported private setting remains unverified by runtime tooling.
- Keep production deployment prohibited until explicit candidate-specific owner approval and all production qualification gates are complete.
- Owner/legal privacy policy, approved restaurant facts and publication, independent staging security, production MFA/security risk review, provider backup/restore and physical iPad acceptance remain separate gates.
