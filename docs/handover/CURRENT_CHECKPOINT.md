# Current checkpoint

Updated: 2026-11-30

## Repository and integration

- Repository: `admindeveloper4562/nonna-cafe`; active cloud integration branch: `feature/CLOUD-001-postmerge-followup` (PR #4 update).
- Latest develop: `daa16f8f99abd68d42791b0ea27f4adb8ad97d82` (merged PR #5). Published PR #4 head: `e8bf91126e96e72fd4521ff8eac3362ac23df08a`, following focused auth test commit `393a7f1f45d2f3608760c74e9621e5b0d8a6470d` and integration merge commit `75b7d28e4666a2351360127f49b69de07571a0a8`; the current evidence updates are published; exact-head CI remains pending.
- PR #2 and PR #3 are merged. PR #5 integrates the sanitized v0.2.0 specification and local RMS slices, including migrations 0024–0034.
- PR #4 is open, draft and mergeable; its previous head passed quality run 46278903436 and baseline run 46278903466. The published head awaits exact-head CI.
- The exact employee-session commits `52e97496367bc24e3669a057c79ec5c14db5d758` and `45086d6e656d1cf2f12c74c6036bcd3a5feb9f20` are exact ancestors of local merge commit `75b7d28e4666a2351360127f49b69de07571a0a8`; test commit `393a7f1f45d2f3608760c74e9621e5b0d8a6470d` adds boundary coverage, and `51c15984410c7b419085a7a7c84503600a2f1cda` makes the WebKit apt helper's host cleanup hooks reproducibly inert. These commits are published through existing PR #4 at head `e8bf91126e96e72fd4521ff8eac3362ac23df08a`. The local Codex CLI is retired; Codex Cloud is the active development environment. No force-push or history rewrite has been used.

## Cloud acceptance and staging

- This task observed restricted outbound policy enforced: allowed `registry.npmjs.org` returned HTTP 200; the proxy denied an unlisted `example.org` CONNECT with HTTP 403. No credentials were sent. GitHub API identity and Cloudflare account-scoped D1/Worker inventory reads, Wrangler D1 migration listing and R2 inventory succeeded without printing credentials. `/user/tokens/verify` separately returned 401.
- CLOUD-001 remains open pending publisher/editor confirmation of owner-private visibility and published setup/start values. Setup commands are documented in `docs/handover/CODEX_CLOUD.md`.
- The staging GitHub job 46276632626 stopped at its credential guard with both values empty. Logs confirm the CI caller omitted named forwarding and the reusable workflow lacked required secret declarations. The published PR #4 head declares and forwards only the two Cloudflare values and emits presence-only status; exact-head hosted verification has not run. Fresh read-only checks confirm the staging D1 exists with the configured ID and 34 migrations pending, all three staging R2 buckets exist, no `nonna` Worker script exists, and no Preview URL exists. No remote writes or production changes occurred.
- The reproducible WebKit dependency workaround is `scripts/cloud-webkit-bundle-deps.sh`. It downloads and extracts Debian packages to ignored task-local cache without system installation. Re-run in this task passed one WebKit cross-browser test.

## Preserved qualification evidence

The prior clean-checkout evidence remains: 56 unit tests, 35 Playwright tests (Chromium, Firefox and WebKit), 23 migrations, four R2 objects restored byte-for-byte, lint, TypeScript and application build. This full suite was not repeated in this task. Current task checks: four auth unit tests passed; targeted ESLint and TypeScript passed; both specification verifiers and release-manifest validation passed; `bash scripts/cloud-preflight.sh` passed; `npm run dev -- --host 127.0.0.1 --port 5179 --strictPort` returned HTTP 200; replayed WebKit smoke passed (1 test, 33.2 seconds). The focused auth tests are in commit `393a7f1f45d2f3608760c74e9621e5b0d8a6470d`; apt-hook fix is in `51c15984410c7b419085a7a7c84503600a2f1cda`. This is separate from the latest integrated hosted checkpoint, which previously passed 60 unit and 43 Playwright tests with a 34-migration synthetic recovery drill and eight hashed backup files; see the exact source IDs in the Phase 8 evidence section.

## RMS implementation

- Existing develop implementation includes employee roster/classification, S/R/C/M/O identifiers and retained history, revisioned settings, and RMS modules through fulfillment. Migrations 0024–0034 are the current source checkpoint.
- This task adds a 12-hour absolute session age, 30-minute idle expiry, and revocation of linked sessions on employee classification change or suspension/resignation.
- No migration was added. RMS-01/EMP-002 remains partial: protected PIN enrollment, failed-attempt lockout, three-session cap, access recovery and complete lifecycle acceptance remain.
- RMS-02 reuses `settings_revisions`; full operational categories and persisted readiness/masked provider status remain incomplete.

## Next task

Complete and verify PR #4 exact-head checks, mark it ready and merge under existing authorization. Verify the post-merge staging job receives credentials and deploys only the isolated health-only Preview. Then implement protected synthetic employee PIN enrollment and recovery with the approved setup window, confirmation, failed-attempt cooldown and three-session limit; add focused tests. Continue CFG-001/CFG-002 after this dependency-ready auth slice. Keep production deployment prohibited absent explicit owner approval.
