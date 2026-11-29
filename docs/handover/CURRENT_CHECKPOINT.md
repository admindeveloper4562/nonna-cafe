# Current checkpoint

Updated: 2026-11-29

## Repository and integration

- Repository: `admindeveloper4562/nonna-cafe`; active cloud integration branch: `feature/CLOUD-001-postmerge-followup` (existing PR #4 head).
- Latest develop base: `daa16f8f99abd68d42791b0ea27f4adb8ad97d82` (merged PR #5).
- PR #2 and PR #3 are merged. PR #5 integrates the sanitized v0.2.0 specification and local RMS slices, including migrations 0024–0034.
- The exact employee-session commits `52e97496367bc24e3669a057c79ec5c14db5d758` and `45086d6e656d1cf2f12c74c6036bcd3a5feb9f20` are preserved locally and are being integrated into PR #4 as ancestors. The local Codex CLI is retired; Codex Cloud is the active development environment. No force-push or history rewrite has been used.

## Cloud acceptance and staging

- A fresh task observed restricted outbound policy enforced: allowed `registry.npmjs.org` returned HTTP 200; harmless unlisted `example.org` was denied HTTP 403. No credentials were sent. GitHub identity and scoped Cloudflare account reads succeeded without printing credentials.
- CLOUD-001 remains open pending publisher/editor confirmation of owner-private visibility and published setup/start values. Setup commands are documented in `docs/handover/CODEX_CLOUD.md`.
- The staging GitHub job 46276632626 stopped at its credential guard with both values empty. Logs confirm the CI caller omitted named forwarding and the reusable workflow lacked required secret declarations. This candidate now declares and explicitly forwards only the two Cloudflare values and emits presence-only status; post-merge verification has not run, so no migration/deployment writes have occurred. The staging D1 reports 34 migrations pending; no `nonna` Worker or Preview URL exists. These facts will be refreshed only after the corrected post-merge workflow runs. No production resource was modified.
- The reproducible WebKit dependency workaround is `scripts/cloud-webkit-bundle-deps.sh`. It downloads and extracts Debian packages to ignored task-local cache without system installation. Re-run in this task passed one WebKit cross-browser test.

## Preserved qualification evidence

The prior clean-checkout evidence remains: 56 unit tests, 35 Playwright tests (Chromium, Firefox and WebKit), 23 migrations, four R2 objects restored byte-for-byte, lint, TypeScript and application build. This full suite was not repeated in this task. Current focused verification: auth unit test (1 passed), TypeScript, lint, WebKit cross-browser test (1 passed).

## RMS implementation

- Existing develop implementation includes employee roster/classification, S/R/C/M/O identifiers and retained history, revisioned settings, and RMS modules through fulfillment. Migrations 0024–0034 are the current source checkpoint.
- This task adds a 12-hour absolute session age, 30-minute idle expiry, and revocation of linked sessions on employee classification change or suspension/resignation.
- No migration was added. RMS-01/EMP-002 remains partial: protected PIN enrollment, failed-attempt lockout, three-session cap, access recovery and complete lifecycle acceptance remain.
- RMS-02 reuses `settings_revisions`; full operational categories and persisted readiness/masked provider status remain incomplete.

## Next task

Complete and verify PR #4 exact-head checks, mark it ready and merge under existing authorization. Verify the post-merge staging job receives credentials and deploys only the isolated health-only Preview. Then implement protected synthetic employee PIN enrollment and recovery with the approved setup window, confirmation, failed-attempt cooldown and three-session limit; add focused tests. Continue CFG-001/CFG-002 after this dependency-ready auth slice. Keep production deployment prohibited absent explicit owner approval.
