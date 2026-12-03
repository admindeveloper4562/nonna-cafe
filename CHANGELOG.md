# Changelog

Document version: 0.2.84 candidate

Application releases follow MAJOR.MINOR.PATCH. `VERSION` remains 0.1.0 and unreleased. Milestones 0.2.0–0.8.0 are qualified locally; owner approval, staging, physical-device acceptance and production release remain separate gates.

### PR #56 integrated protected identity foundation — 2026-12-03

- PR #56 exact head `0712cfdba3c8472e8be90a34b617dbca429e8db1`, tree `ead84f433e08112ff9d00906dc8d40e1111a2fa0`, is integrated on `develop` at `73b828c108fc9275fe5fb4972a730f3a8c2bcfcf`. Exact engineering `47015021157` and frozen-spec `47015021148` passed (244 unit + 88 browser tests). Guarded staging run `47016365454` applied 0079–0081 and retained the health-only 200/404 boundary.
- Authenticated session lookup is protected by explicit opt-in; legacy business APIs default to local-only sessions. Owner bootstrap, verified-email sign-in/recovery and protected employee PIN session remain disabled by default. No actual account or live message was created.
- Draft PR #57 publishes the separate employee roster slice on `feature/v022-protected-employee-roster` with candidate migration 0082. Focused local checks pass; engineering run `47020751547` stopped at the draft guard and skipped application jobs. Frozen-spec run `47020751571` passed on the earlier head. Ready-head qualification and staging remain pending.

### PR #56 protected owner bootstrap and recovery update — historical pre-integration evidence — 2026-12-03

- Latest source `1156a4b9f12dd509e67b54deb3b367ede6cbd28e` (tree `3590a71e66fc6a46187b1364e604791a93580de4`) adds the allowlisted owner bootstrap, protected sign-in screens, verified-email password recovery and migration 0081. The bootstrap recipient comes only from managed `PROTECTED_OWNER_EMAIL`; a password is created only after a single-use verification proof. Protected routes remain staging-flag-gated and disabled; local synthetic sign-in remains loopback-only.
- Current exact frozen-spec run `47006964538` passed. Engineering run `47006964560` passed candidate validation then hit the intentional draft guard; static/unit/browser jobs were skipped. Local focused auth tests passed 32/32; typecheck, lint and build passed. This is not full remote qualification. No staging migration, live email, or production action occurred.

### PR #56 protected employee-PIN session slice — 2026-12-03

- Source commit 0dd160da4c3899df269fe6d53147324e8ed5b1ca adds POST /api/v1/auth/protected/employee/session, gated to staging and the protected-auth flag. It requires an active non-synthetic user with an activated employee_pin identity, preserves the local synthetic-only endpoint, PIN lockout, session cap, secure cookie and audit behavior, and requires a matching verified current recovery email for managers.
- SQLite-backed focused unit and existing employee-auth Playwright tests passed 6/6 each. Targeted ESLint, TypeScript and build passed. Frozen-spec run 47002849322 passed. Engineering run 47002849350 validated the draft candidate then stopped at the intentional guard; application jobs were skipped. Owner provisioning, remote sign-in UI, exact qualification and activation remain open. No migration, live email, deployment or production change occurred.


### PR #56 protected owner email verification slice — 2026-12-03

- Source commit `47ce27498d670008cc0cc068260a30a87fb2f3c6` adds a staging-gated verification request/completion path for active, non-synthetic owner/marketing accounts with a password. Tokens are random, hash-only at rest, rate-limited, expiring, single-use, revocable and audited; successful verification creates the protected identity mapping transactionally. Mocked tests prove login is denied until verification and succeeds afterward.
- Candidate migration 0080 preserves token delivery state, synthetic isolation and the privacy retention guard. Focused credential-auth tests passed 11/11; targeted ESLint, typecheck, build and full 0001–0080 in-memory migration replay with zero foreign-key violations passed. No live email was sent. PR #56 remains draft, unqualified and unstaged; owner provisioning, employee PIN access and iPad sign-in UI remain open.

### PR #56 protected password sign-in slice — 2026-12-03

- Application-source commit `0c06d78dccdfd19ad3b0d6408cdf4b4dfd2da43c` adds a staging-flag-gated owner/marketing password endpoint. It requires same-origin JSON, active non-synthetic provenance, an activated protected identity mapping and verified current email; it uses existing account throttling, audited session creation and secure cookie settings. Production remains denied and staging flag remains false.
- Focused auth tests 12/12, targeted ESLint and TypeScript passed. Frozen-spec run `46995119103` passed; engineering run `46995119123` failed at the intentional draft qualification guard; static/unit and browser application jobs were skipped. This is not an application failure or a qualification result. This is not full candidate qualification. Safe owner provisioning, protected email verification, manager/staff PIN access and the iPad sign-in UI remain incomplete.

### PR #56 protected session resolver foundation — 2026-12-03

- Draft PR #56 adds a separate staging-only resolver behind `PROTECTED_AUTH_ENABLED=false` defaults, a synthetic-provenance marker that defaults to synthetic and cannot be changed, and checks for verified current owner/manager email plus role/classification-scoped PINs. Local development authentication routes remain loopback-only.
- Focused auth tests (10), targeted ESLint, typecheck, and a fresh 79-migration SQLite replay passed. Exact remote draft run `46991256883` skipped application checks at the draft guard; frozen-spec run `46991256784` passed. This is partial, unintegrated and unqualified; no sign-in/bootstrap flow or deployment was added.
- PR #55 docs-only integration is at `2129953094ab4bda766ac9e4620ad668e488015e`, with exact checks `46986306967` and `46986307176` passed.

### PR #54 integration and privacy evidence reconciliation — 2026-12-03

- PR #54 merged at `75bdeeecb52c3650a774bf5a107c547401fef5c6`, with the same tree as exact-qualified head `6ee97f0c387e47d1917a051db0034ed1a885e2f2`. Engineering run `46981058019` and frozen-spec run `46981057830` passed; Codex review found no issues. The change adds a regression test for the health-only staging Worker and updates selected authentication gap evidence; it changes no runtime source.
- Registry 0.2.77 closes `PRIV-005` engineering acceptance based on integrated purpose/access/retention classes, access-only synthetic privacy requests, legal-hold checks and owner-controlled manual disposition. Production retention activation and real-data deletion remain owner/legal gates. Counts: 92 complete and 9 in progress of 101.
- PR #53 remains the latest runtime candidate and passed engineering `46971570966`, frozen specs `46971570959`, and guarded staging run `46973219445`. The staging Preview remains health-only. Application 0.1.0 remains unreleased, v0.19.0 is not qualified, and production is untouched.

### PR #45 integrated; candidate consolidation — 2026-12-02

- PR #45 merged to `develop` at `ae06a5fb81652dfa2c83514acb1cd782a386b2a1`; its source tree matches the merge. Engineering/frozen-spec runs `46889635359` / `46889635484` passed (220 unit and 87 browser tests). Guarded staging workflow `46914403652` passed provenance, migration/deploy and health-only smoke.
- PR #43 is merged. PRs #46–#48 remain drafts; their history is preserved on a consolidated candidate branch. The candidate adds a false-verification ledger reversal, zone edit/QR correction, gap crosswalk and focused audit/visit/QR regressions. Exact consolidated checks remain pending; candidate migration 0078 is not applied.
- No new current-candidate tests ran locally because dependencies are absent. Production, live provider delivery, credentials and frozen specifications were not changed.

### Owner-directed v0.19.0 engineering batch — 2026-12-02

- The owner defined v0.19.0 as Engineering Completion and Owner Configuration Readiness; DEC-007 records the approved temporary sender, email verification/MFA deferral and future owner configuration. Frozen specifications remain unchanged.
- PR #44 is merged and migrations 0062–0063 are staging-applied. PR #43 now integrates the candidate through migration 0074: owner CMS readiness/setup, waitlist and staff orders, receipt/settlement/deposit reporting, employee lifecycle, synthetic email/LINE adapters, browser alert affordances and development-only evidence access/restore. Exact ready-head qualification is pending; no real message, production deployment, remote candidate migration or production resource change occurred.
- The 0.2.73 registry records 101 tasks: 91 complete, 10 in progress, 0 not started. RESEND-001 remains partial where no approved privacy-request recipient or critical-incident source exists.

### PR #35 integration and employee/configuration checkpoint — 2026-12-01

- PR #35 merged to `develop` as `fc51098704b6530f34c50389738fc6fe34269b82`. Its exact head `ebd8d6da73e02d9bbbd5e23dca1dffea160e0b82` passed engineering run `46755594197` and frozen-spec run `46755594134`; merge tree `394802abc008631a7d236ea1fd4b911d9c8107f5` matches the candidate.
- Staging run `46757145508` verified provenance, reused Worker `nonna`, deployed the health-only Preview and passed the immutable endpoint smoke. `/healthz` returned HTTP 200 and application routes HTTP 404 at `https://staging-nonna.admin-developer4562.workers.dev`; production was untouched.
- CLEAN-001's 30-second polling regression passed exact hosted qualification. RMS-01 synthetic identity, role-capability, PIN expiry, employment lifecycle and server-side revocation acceptance is complete; production MFA and residual-risk gates remain separate.
- PR #36 is open for the published Thai CMS page readiness projection, with implementation source `af79e6c3c0260c1e11a0cf902f03784275b62025`. Focused Chromium passed 1/1 in 48.3s, typecheck and targeted ESLint passed; exact ready-head remote checks are pending. No migration or production change.

### PR #34 integration and RMS acceptance reconciliation — 2026-12-01

- PR #34 merged as `4fded8847fac04354a46912391f2ee0ef1b6ed69` with the same tested tree as head `014ae14f18e2037116d4f0a17fec6c306f338f77`. Engineering run `46750081567` and frozen-spec run `46750081904` passed. Staging run `46751476082` passed guarded provenance and health-only smoke on the existing Preview; no migration or production change.
- Synthetic engineering acceptance for PRIV-001, DINE-001, QR-001 and SERV-001 is integrated. Registry 0.2.69 now has 79 complete, 18 in progress and 1 not started.
- The follow-up CLEAN-001 E2E advances Playwright time through the existing 30-second poll instead of manually refreshing. Focused Chromium passed 1/1 in 42.1s; exact remote checks are pending. No application source or migration changed.
- PR #34 engineering elapsed 351s wall time and approximately 16.77 runner-minutes. Cache hit/miss and Actions quota accounting were unavailable. The application remains 0.1.0 unreleased and production remains untouched.

### PR #29 integrated; CLEAN-001 continuation — 2026-12-01

- PR #29 exact head `49c8382d12fe5f159ccc016dae45db3ce304d3ea` passed engineering run `46743421089` and frozen-spec run `46743421262`, then merged as `1179251afabb460879ef185198d288d83ede856b` with matching candidate tree `5f70280ba7677a0f00aeaaaf8f746d611288862e`. It integrated KDS partial readiness/delay, RMS-01 approved-leave, DINE active-session merge rejection, FUL carrier privacy and SERV priced-water regressions.
- Staging run `46745373591` verified exact PR provenance and passed deployment and health-only smoke at `https://staging-nonna.admin-developer4562.workers.dev`: `/healthz` HTTP 200; application routes HTTP 404. No migration was added and production was untouched. Direct Preview requests from this task were denied at the restricted-egress proxy; the hosted workflow is the endpoint evidence.
- PR #29's engineering workflow took 423s wall time (7m03s) and approximately 15.08 summed runner-minutes, versus PR #32's 971s/26.18 runner-minutes. Cache hit/miss state and quota accounting were unavailable, so no warm/cold comparison or billing change is claimed.
- CLEAN-001 PR #34 is a draft based on `1179251`, opened from test-source commit `709efc4117cb2c21d4a3179bf703c8e263ead14a`. Frozen-spec run `46748631421` passed; engineering draft run `46748632040` intentionally rejected qualification and skipped full jobs. The focused Chromium test passed 1/1 in 41.5s. Exact ready-head qualification is pending.
- Registry remains 98 tasks: 75 complete, 22 in progress and 1 not started. Migration inventory remains 0001–0060. No full suite was rerun locally; exact remote candidate checks are the qualification boundary.
- PR #32 CI took 971s wall time and approximately 26.18 runner-minutes. Cache state and quota accounting were unavailable; no additional billing was activated.

### PR #28 integration and KDS partial-readiness checkpoint — 2026-12-01

- PR #28 passed exact engineering/frozen-spec runs `46729700712`/`46729700723`, merged with identical candidate tree as `28fdff0718783c308198ad32a0006f5a90d53d1d`, and passed health-only staging run `46731481717`. No migration or production change.
- PR #29 candidate is at `6b18ac8d7e066154f5149e8ca7e9c71b176ec184`; Chromium 1/1, targeted ESLint and diff check passed locally. Exact remote qualification remains pending.
- Registry 0.2.63 remains 98 tasks: 75 complete, 22 in progress and 1 not started. The workflow took 439s wall/approximately 17.27 runner-minutes on PR #28; cache state and quota accounting were unavailable.

### PR #23 integration and ORDER-001 menu-options candidate — 2026-12-01

- PR #23 merged at `038e23d149604e566861947deef8f316b540b259`; exact head `34b28418411d922deed77f3d9e8ef0162d5729d0` passed engineering run `46700235130` and frozen-spec run `46700234870`, and merge tree `ca3cd11e7e673c3c796f8f0d7690a72ee2e6ccb5` matches the qualified candidate tree. Staging run `46705917870` applied migration 0059 and passed the health-only `/healthz` 200/application-route 404 smoke at `https://staging-nonna.admin-developer4562.workers.dev`; production was untouched.
- PR #25 (`feature/ORDER-001-menu-options`) adds owner-configured bilingual choices, server-derived prices and immutable order snapshots through candidate migration 0060. The combined 0059/0060 local migration chain passed the focused Chromium menu-options test (1); the prior focused CMS E2E (1), unit contracts (3), TypeScript and diff check also passed. Exact-head remote checks are pending; migration 0060 is not staged.
- Registry 0.2.56 still has 98 tasks: 72 complete, 25 in progress, 1 not started. The traceability matrix now reflects existing synthetic billing, payment evidence, service-day, reconciliation, kitchen, fulfillment, employee enrollment and integrated restaurant-day work as partially implemented. PR #24's authorization tests remain draft and need exact-head qualification on current develop.
- The previous full qualification duration and runner-minute measurements remain historical evidence; no timing claim is made for PR #23 or PR #25 until their actual workflow evidence is recorded.

### PR #22 integration and RMS privacy/authorization candidates — 2026-12-01

- PR #22 head `ba18ff68843ac651a8eb3c763b9d93197a0dbe23` passed engineering run `46687283132` and frozen-spec run `46687283212`. Merge `5dd1ab185e5dd547ae3f9c824d47b41adb927116` has the same tree (`1aaa8e693f691e83ee3c346a4cf979654df57de4`). Static/unit, all three isolated E2E groups, the required `quality` aggregator and frozen-spec verification passed. Wall time was 17m15s and estimated runner use was 25.2 minutes; the 8–15 minute target was not reached, and cold/warm cache comparison and quota accounting are unavailable.
- Staging run `46690945219` verified exact PR provenance, reused Worker `nonna` and existing bindings, applied no migrations through 0058, and passed `/healthz` 200 plus application-route 404 smoke at `https://staging-nonna.admin-developer4562.workers.dev`. Production was untouched.
- Draft PR #23 (`feature/PRIV-005-rms-data-inventory`) adds migration 0059 and access/retention classes for employee, profile-photo and payment-evidence inventory. Focused privacy and payment-evidence E2E each passed 1/1 locally; typecheck, targeted ESLint and diff check passed. The evidence test preserves the existing 360-day time gate and confirms an active legal hold blocks disposal. The candidate migration has not been applied remotely; no purge or real retention policy is enabled. Exact remote qualification is pending.
- Draft PR #24 (`feature/RMS-role-boundary-regressions`) adds explicit receptionist finance/menu denial and receptionist manager-only kitchen issue denial. Two focused Chromium E2E tests passed locally on the source tree; exact-head qualification is pending.
- Registry remains 98 tasks: 72 complete, 25 in progress, 1 not started. Application 0.1.0 and RMS milestones remain unreleased/unqualified.

### PR #17 integration, optimized CI, and RMS photo slice — 2026-12-01

- PR #17 merged into `develop` at `82823411a76715479585d046798c0939e078be8f`. Exact candidate `8cc3a27ea2dc6c8937937f1dbd6fa2edcff8e981` passed engineering run `46584254396` and frozen-spec run `46584254378`; post-merge health-only staging run `46642355680` passed at the merge commit.
- The optimized full engineering run took 5m51s wall time and 12.25 runner-minutes with an npm cache hit, compared with the measured 10m55s previous full workflow. It passed 116 unit tests, 67 cross-browser tests, lint, typecheck, build, both frozen specifications and 55-migration synthetic recovery. No cost/quota benefit is claimed beyond eliminating the duplicate same-head run.
- RMS branch source commit `be353d19a2dcb811cbf32521a918c6dc5ddc306c` adds migration 0058 and an EMP-003 private employee photo slice. PR #18's first exact engineering run exposed hard-coded generated employee IDs in a core E2E test; focused fix `c327ba2b6a459e266260fe5c2a4cd3b6e70bfd42` passed Chromium E2E (1), targeted ESLint and diff checks. The corrected exact-head remote qualification is pending publication; no remote migration or application deployment occurred.
- Retention deletion remains disabled pending owner/legal policy approval. Application version 0.1.0 and all RMS milestones remain unchanged and unqualified.

### PR #17 first remote qualification — 2026-12-01

- Initial engineering run `46577931113` and frozen-spec run `46577931174` failed at head `278a120453e7ea790b7c30a1748e29d41401011c`. Static/unit/build and 49 browser tests passed; recovery exposed both configured R2 stores, the operations group name was wrong, and baseline diff guard included its own workflow file.
- Focused multi-store recovery, corrected E2E group selection, and baseline self-file handling resolved the failures. A subsequent audit exposed critical `GHSA-ghv9-86vm-4v8m` through transitive `cross-spawn` 7.0.6; lockfile-only update to 7.1.2 cleared it.

### Cloud toolkit integration and qualification strategy — 2026-12-01

- Reconciled the task register against current source: service requests, manager order correction, private events/preorders, the synthetic LINE outbox and other RMS paths already exist and remain partial acceptance work. AI-001 is implementation-complete on its dedicated branch but stays in progress until hosted checks pass and it is integrated.
- Prepared a pull-request-only full engineering workflow with three isolated concurrent E2E groups, a stable `quality` aggregator, exact candidate provenance, and an integrated-commit fallback before staging. The stable `verify-baseline` check remains on PRs; redundant post-merge and ordinary feature-push full checks are removed. Exact head `b7d35137f5e72aead74c55dcdac9f206de0d9075` passed engineering run `46582815413` and frozen-spec run `46582815300`: 116 unit tests, 67 browser tests, both frozen specifications, 55-migration synthetic recovery, lint, TypeScript and build. Wall time was 5m23s with about 12.3 runner-minutes. A final candidate workflow change removes an unused GitHub token and unneeded pull-request permission; its exact requalification is pending.
- A prior old quality job took 10m55s wall time: npm pin 4s, `npm ci` 12s, browser setup 43s, `npm run check` 585s, recovery 4s. On identical PR #16 head `e11f6bf`, push quality run `46455644038` took 16m17s and pull-request quality `46455657196` took 9m41s: approximately 26 runner-minutes for duplicate full qualification, plus short baseline jobs. Per-group old timings and cold/warm comparisons are unavailable; no optimized duration or billing claim is made.
- `develop` remains `6d3377ca8f2ca8f6e676e60cc9a42fc1eb42241d`, with migrations 0001–0055. Published acceptance branch `feature/RMS-acceptance-gap-batch` is not integrated; migrations 0056–0057 have not been applied remotely. No staging or production resources were modified in this sprint.

### Local RMS billing and operations slices — 2026-11-30

- Candidate code SHA `d42d3fc75eccaf56f8978a5d6c96cbae8e02d28a` adds migration 0050 for guarded pre-settlement bill reopen/amend/reclose, a receptionist BillingDesk control, visible cleaning-queue updates, and kitchen-order announcements with opt-in sound.
- `npm run check` passed at that exact code SHA. Focused local evidence: bill reopen 3/3 Chromium tests and 9/9 unit tests across four files; cleaning 2/2 Chromium tests; KDS notification 1/1 Chromium test; targeted ESLint, typecheck, and diff checks passed.
- A local SQLite simulation applied 0001–0049, all ten synthetic fixtures, then 0050; duplicate-allocation preflight, `foreign_key_check`, and `integrity_check` passed. This is not a D1/staging upgrade qualification. No staging or production migration was performed.
- Hosted exact-head quality runs `46419128728` and `46419120621` passed; baseline runs `46419128710` and `46419120585` passed. Each quality run passed 37 Vitest files/102 tests, 64 grouped Playwright tests, build, and synthetic recovery for 50 migrations, one R2 object, and five hashed backup files. Staging-preview jobs were skipped.

### PR #13 integration and QR/order readiness — 2026-11-30

- PR #13 merged at `6e809b6cefc87a686c6a82b3825355e425d37bd6` from head `b63aeca677304f1c50c607c0820158727e4ac234`. Exact-head engineering runs `46353520697`/`46353558048`, frozen-spec runs `46353520710`/`46353558077`, and post-merge engineering/recovery/health-only staging plus frozen-spec runs `46354069746`/`46354069635` passed.
- PR #14 merged at `8c0d21bbe2ddd1291d67b453f8056d71e36d7320` with exact-head and post-merge engineering/frozen checks passing. PR #15 source `17b5b586ee3bcbeba52a5b1d38679abb915f19c1` derives `privacy-lifecycle` readiness from existing synthetic inventory and retention records, with a Thai UI disclaimer; focused local checks pass and hosted PR #15 checks are pending. No migration or application-version change.
- CFG-001/CFG-002 remain partial; 0.10.0 remains unqualified.

### CFG-001/CFG-002 employee-permissions readiness — 2026-11-30

- Code commits `c329e530fde8ff45806137b068b6a21434f0edce` and `3790fb6928ec7bfc54dd520b4fd979be75ca1192` derive the `employees-permissions` category from an active employee record and persisted permission entries for all four application roles. The response exposes category status only, keeps `settings:read` authorization, and adds no migration. Thai admin copy distinguishes source-backed status from revision-backed status. CFG-001/CFG-002 remain partial.
- `npx playwright test tests/e2e/settings.spec.ts --project=chromium` passed 2 tests after the new readiness test was set to the iPad portrait navigation layout; targeted ESLint and TypeScript passed locally. Hosted checks for this feature checkpoint are pending; no milestone or production qualification is claimed.

### PR #12 zone and table readiness integration — 2026-11-30

- PR #12 merged into develop at `30d6908feb50086825a56b167ca7db92132fbd0a` from final feature head `5fe32a8e61f16c658962477413c818044e66a2a6`. Exact-head engineering/frozen-spec runs `46350263169`/`46350263092` and post-merge runs `46350890996`/`46350891008` passed. The staging workflow only exercised the existing health-only Preview; production was untouched.

### CFG-001/CFG-002 zone and table readiness — 2026-11-30

- Readiness now reports `zones-tables-dining` as configured when an active synthetic zone has a synthetic table, and missing otherwise. The endpoint reuses the existing settings-read authorization and persisted zone/table records; it does not invent an aggregate revision or approval state. No migration was added.
- The isolated Chromium zones workflow passed. Hosted run 46349259984 exposed an order-dependent initial-state assertion because an earlier full-suite test had already created a table; the endpoint correctly returned `configured`. Test correction `b72786f5cc5ac8813ac71af64a88afee69059e0e` derives the initial expectation from persisted layout data; focused browser and targeted lint pass locally. Hosted rerun and broader CFG qualification remain pending; milestone 0.10.0 remains unqualified.

### PR #10 integration and local handover — 2026-11-30

- PR #10 merged into develop at b73d00ec57f0a33c9c26968ea0fc15df4d765f89; its final feature head was 625ceb19bc87d7194e3b4cc428cb7c38ea4a111d. Source commits 02a12330b979f6f53469abed7ef8ba9bdb4282c2 and 45219835d19a4894460910ac16707d8f1d614641 add business-profile opening-hours completeness and owner-only revision-scoped verification. Existing settings/audit storage is reused; no migration or actual restaurant facts were added.
- Exact-head engineering run 46341290727 and frozen-spec run 46341290775 passed. The engineering job passed install, audit, browser setup, npm run check and npm run ops:recovery:verify. Post-merge engineering run 46341851030 and frozen-spec run 46341850938 passed; staging qualification, migration/deploy and immutable URL smoke all succeeded.
- The existing nonna health-only Preview remains https://staging-nonna.admin-developer4562.workers.dev; /healthz returned HTTP 200 and application routes HTTP 404. Migrations 0001–0035 remain applied. Production resources were untouched.
- Focused branch checks passed: typecheck, targeted ESLint, one configuration-readiness unit test, one Chromium settings E2E, specification verification and build. Historical full-suite evidence was preserved; the full suite was not repeated locally for this slice.
- Local Codex is the sole active implementation authority; Cloud is paused as standby. The exact next local task is to connect zones-tables-dining readiness to existing synthetic zone/table sources; it was not started during the handover. CLOUD-001 remains open only for publisher confirmation of exact published setup/start values.

### PR #9 integration and pre-PR #10 readiness checkpoint — 2026-11-30

- PR #9 merged into develop at `0519c05ef0c59044954d520c6199b33ac61e0ca2` using a merge commit. Exact-head engineering run `46335882581` passed after retry (65 unit tests, 46 Playwright tests, frozen specs, lint, TypeScript, build and recovery); frozen-spec run `46335882578` passed. The initial engineering attempt hit an unrelated analytics rate-limit boundary flake; the retry passed without changing the test or weakening the gate.
- Develop run `46337179907` passed quality, local synthetic recovery and staging Preview deployment. Staging-only bindings validated, Wrangler reported no migrations to apply, and the immutable smoke passed health HTTP 200 plus application-route HTTP 404. Existing `nonna` Preview URL: `https://staging-nonna.admin-developer4562.workers.dev`. Production was untouched.
- Source commit `02a12330b979f6f53469abed7ef8ba9bdb4282c2` includes opening-hours completeness in the existing revisioned profile readiness. Unknown weekdays remain unknown; no restaurant hours or other facts were invented.
- Source commit `45219835d19a4894460910ac16707d8f1d614641` adds owner-only, revision-scoped profile verification in `audit_events`, with incomplete/stale rejection, idempotent repeats and timestamp retention after publish. No migration was added.
- Focused checks passed on the combined branch: `npm run typecheck`, targeted ESLint, `npx vitest run tests/unit/configuration-readiness.test.ts` (1 test), `env -u CI npx playwright test --project=chromium tests/e2e/settings.spec.ts` (1 test), `npm run verify:specifications` and `npm run build`. Full qualification was not repeated for the feature branch. At this checkpoint, PR #10 was being prepared.
- CLOUD-001 remains open for exact published setup/start editor values. The owner reports private visibility; runtime tooling cannot independently inspect the publisher setting. Next local task after PR #10 integration: connect `zones-tables-dining` readiness to existing synthetic zone/table sources without adding a competing schema; this task is not started in Cloud. Keep staging health-only and production untouched.

### Previous CFG-002 revision-scoped station verification checkpoint — 2026-11-30

- Source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` on `feature/CFG-002-verification-evidence`, based on develop `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`, adds owner-only review evidence for the latest complete preparation-station draft. The persisted audit event is keyed to the exact settings revision; stale revisions are rejected, repeat requests are idempotent, and readiness reads its timestamp. Creating a new draft resets the visible verified state; publishing retains its timestamp. No migration, provider credential, or real business fact was added.
- Focused verification passed: `npm run typecheck`; targeted ESLint across changed files; `npx vitest run tests/unit/configuration-readiness.test.ts` (1 test); `NO_COLOR=1 npx playwright test --config=.local/cache/playwright-settings-system.config.mjs tests/e2e/settings.spec.ts` (1 Chromium test); and `npm run build`. Full qualification was not repeated. PR #9 is open. On published snapshot `4e20b57dbb821c1f08811ebd3120d8cbffe46670`, frozen-spec passed and engineering checks were in progress; the documentation update triggers new exact-head checks.
- PR #8 merged into develop at `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. Exact-head engineering/frozen-spec runs `46331756043`/`46331756050`, post-merge engineering/staging run `46332270295`, and frozen-spec run `46332270185` passed. The existing health-only `nonna` Preview and staging bindings were reused; migrations 0001–0035 remain applied, no new migration was needed, and production was untouched.
- CLOUD-001 remains open only for publisher-side confirmation of owner-private visibility and exact published setup/start editor values. Next: CFG-001 — expose opening-hours completeness from the existing revisioned restaurant profile, retain unknown weekdays, and add focused readiness tests using synthetic data. Production remains untouched.

### Previous CFG-002 reservation-policy readiness checkpoint — 2026-11-30

- Source commit `438fcdacb47cf97236f9d2363479ba48d49ca1d4` on `feature/CFG-001-integration-records` connects the existing synthetic `reservation_policy` revision to the `reservations-events` readiness card. The stored policy is parsed with the shared contract and readiness uses the effective published revision; event configuration remains explicitly unconnected. No migration was added, no restaurant facts were invented, and all new application routes remain development-only.
- Focused verification passed: TypeScript, targeted ESLint, one route-guard unit test, one Chromium settings workflow, and production build. The full qualification suite was not repeated. At this checkpoint PR #8 was open and exact-head hosted checks were pending; they later passed before merge.
- At this checkpoint `develop` was `1af1ca3ab6947b07458f82e2b649011900dc84e9`; PR #7 was merged and its post-merge engineering/staging and frozen-spec checks passed. Staging remained health-only with migrations 0001–0035 applied and no pending migrations.
- CLOUD-001 remains open only for publisher-side confirmation of owner-private visibility and exact published setup/start editor values. Persisted revision-scoped verification evidence is implemented in the newer checkpoint above. Production remains untouched.

### CFG-001/CFG-002 central configuration foundation — 2026-11-30

- Source checkpoint `263abc771d51d6628761741051f7ec649b2c5b80` on `feature/CFG-001-central-settings` reuses `settings_revisions` for revisioned Thai/English food and beverage station labels. Managers can draft; only the owner can approve and publish. Synthetic staff queues read published labels. No migration was added and unsupplied business facts remain unset.
- Added a 15-category readiness contract and Settings overview. It reads effective published revisions for connected categories, keeps newer drafts from replacing current published status, and shows Resend/LINE as not integrated with official setup links. Provider credential values are never returned. Routes remain local synthetic development only.
- Verification passed: TypeScript; targeted ESLint; one readiness unit test; one focused Chromium Playwright settings flow (manager draft, owner approval/publication, staff labels, iPad portrait/landscape viewport simulations and no horizontal overflow); and production build. The full qualification suite was not repeated. At this candidate checkpoint PR #7 was still open; it later merged after exact-head and post-merge checks passed.
- Reproduced Cloud setup recovery: the initial setup exposed missing host `libGLESv2.so.2`; the task-local WebKit bundle helper and one focused WebKit smoke passed, then setup completed with Playwright's host requirements precheck skipped. Chromium, Firefox and WebKit launched; local synthetic fixtures were seeded, and no system packages were installed. The stale Vite lock was confirmed to be a defunct process before using `--bypass-lock` for the local HTTP 200 start check.
- At that candidate checkpoint, latest develop was `7f865982b86cc63889f5dd6fe077c52c1a046776` after PR #6. PR #7 later merged at `1af1ca3ab6947b07458f82e2b649011900dc84e9`; its post-merge engineering/staging and frozen-spec checks passed. Current task egress blocks direct `workers.dev` requests; the hosted smoke and a fresh read-only Wrangler migration listing report health 200/application 404 and no pending migrations.
- CLOUD-001 remains open only for publisher confirmation of owner-private visibility and exact setup/start editor values. At this candidate checkpoint the next task was another dependency-ready CFG-001 category plus persisted CFG-002 verification; the current continuation is recorded at the top of this changelog. Production remains untouched.

### EMP-002 protected synthetic PIN lifecycle — initial candidate checkpoint

- Added additive migration 0035 and local-only employee PIN setup/sign-in, one-day enrollment expiry, confirmation, PBKDF2 PIN storage, five-attempt cooldown, three-session cap, reset/revocation, manager scope, and expired never-activated ID reuse with audit events. Production and staging authentication routes remain unavailable.
- Published source commit `b6e3a6b191f6cdc240c89a80cc2914da8b9d4ae4` on `feature/EMP-002-enrollment-lifecycle`, based on develop `d893aa5841866b1a25a07a0c6c8ee7cfa2690260`; PR #6 later merged this work into develop.
- Focused verification passed: one employee-auth unit test, four Chromium E2E tests (including the existing employee roster regression), targeted ESLint, and TypeScript. The historical full suite was not repeated.
- At that checkpoint PRs #1–#5 were merged. PR #6 later applied migration 0035 through the guarded staging workflow; the current staging inventory is recorded above.
- Current outbound policy is restricted/enforced: registry.npmjs.org returned 200, unlisted example.org was blocked with proxy 403, GitHub identity and scoped Cloudflare access verified without printing credentials. CLOUD-001 remains open only for publisher-side confirmation of owner-private visibility and exact setup/start editor values.

### Prior cloud-only continuation and staging workflow correction (historical)

- Published the exact EMP-002 session-boundary commits `52e97496367bc24e3669a057c79ec5c14db5d758` and `45086d6e656d1cf2f12c74c6036bcd3a5feb9f20` in the existing PR #4 history; no source reimplementation or force-push was used.
- Adopted Codex Cloud as the sole active development environment; the prior local/cloud sync protocol now records cloud-only ownership while retaining historical evidence.
- Corrected the staging reusable-workflow contract to explicitly declare and forward only `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; added presence-only diagnostics. The fix awaits exact-head CI and post-merge deployment verification.
- Previous staging run 46276632626 failed its credential guard with both values empty and made no remote writes. No staging deployment success is claimed.

### Phase 8 post-merge cloud and RMS continuation

- PR #5 merged the RMS source into `develop` at `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`; hosted quality and frozen-specification verification passed on the merge commit.
- The restricted environment status is current and enforced; allowlisted npm access, blocked unlisted egress and scoped GitHub/Cloudflare reads were verified without printing credential values.
- The staging gate passed, but deployment stopped before migrations or Worker creation because GitHub Actions received empty Cloudflare values. Fresh read-only staging inventory confirms all 34 migrations pending, all three staging R2 buckets present, and no `nonna` Worker script or Preview URL. The configured D1 ID matches the existing staging database.
- Reusable Cloud setup was exercised with a passing preflight and a local `npm run dev` HTTP 200. Owner-private publication and exact editor setup/start values remain publisher-side checks.
- Added focused tests for the preserved 12-hour/30-minute employee-session boundaries and activity refresh; 4 auth unit tests passed with targeted lint and TypeScript checks.
- Replayed the WebKit dependency workaround after isolating task-local apt state and disabling host cleanup hooks; one focused WebKit cross-browser test passed.
- CLOUD-001 remains open: exact-head CI, protected staging Preview evidence, and publisher-side confirmation of owner-private visibility and published setup/start values are pending.
- Continued milestone 0.10.0 work from the actual merged source. No production resource or provider service was modified.

### Phase 8 local/cloud RMS synchronization

- Reconciled the local RMS source with fetched `develop`, preserving merged cloud and privacy changes and all migrations through 0034.
- Merged 97 task records by ID and recorded actual RMS implementation slices separately from remaining acceptance criteria.
- Fixed E2E fixture leakage by restoring synthetic user roles after user-management tests. The combined local composite passed at `86ab2943094c3bbc28ef2748836178c4e62b76d8` (60 unit tests, 43 browser tests and build); PR #5 merged after hosted quality/baseline success.

### Cloud acceptance follow-up

- Verified the GitHub merge of PR #1 and exact-SHA hosted checks. Added portable cloud setup, cached maintenance, synthetic seed and verification commands.
- Made the synthetic reservation service window fixture safe to reapply without tripping the overlap guard on its existing IDs.
- Prepared a health-only Worker Preview with staging-only bindings and a post-CI GitHub staging workflow. Recorded managed credential evidence, v0.2.0 RMS scope and iPad handover.

### Specification v0.2.0 synchronization and RMS source checkpoint

- Added the sanitized, checksummed v0.2.0 specification rendition and version-aware verification while preserving the immutable v0.1.0 files and verifier.
- Preserved local RMS implementation across migrations 0024–0034 and employee, settings, layout, dining, QR ordering, kitchen, beverages and food fulfillment modules. These are implementation slices; milestones 0.10.0–0.14.0 remain unqualified.
- PR #3's terminal-status retention correction is inherited from `develop`; its migration, tests and privacy decisions remain in the integrated cloud history.
- The local implementation is checkpointed at `8f544dfd6c4a2e9c98e7a5ebd53e1c7f00325330`; PR #5 later merged it to `develop` with hosted quality/baseline checks passing. Application 0.1.0 remains unreleased.

### Phase 7 — privacy engineering and cloud handover, 0.9.0 still not qualified

- Added additive migration 0023 for privacy policies, data inventory, verified subject requests, legal holds, retention exceptions, hashed deletion/tombstone records and status-token revocations.
- Added owner-only privacy administration and policy-independent request, correction, deletion/anonymization, audit and backup-restore reconciliation paths. Production operations fail closed until owner/legal policy is approved and configured; no automatic purge or real customer-data processing is enabled.
- Added synthetic unit and browser coverage for role denial, access/correction, token revocation, deletion idempotency, legal hold, retention eligibility, iPad viewport layout, restore reconciliation and audit redaction.
- Updated recovery verification to follow the checked-in migration inventory; isolated D1/R2 restore passed with 23 migrations. The complete `npm run check` passed at code checkpoint `22164048dc1868a73a89736faabee25de9fa6f2a`: 12 frozen specifications, manifest checks, lint, Worker types, TypeScript, 56 unit tests and 35 Playwright tests (33 Chromium, one Firefox, one WebKit), and production build. The public entry is 340.27 kB / 97.75 kB gzip; lazy PrivacyManagement is 18.08 / 4.60 kB; Worker is 908.81 / 170.81 kB.
- The public repository is confirmed public; `develop` is based on the frozen baseline, and draft PR #1 remains open. Workstation DNS prevented native Git transport, so the authorized GitHub connector advanced the feature branch with a non-force expected-SHA update. Both remote source trees match the local code checkpoints; GitHub commit IDs differ. Hosted baseline and engineering CI passed on synchronized source head `2a53625a1fbdfca7f7521bc5b0e07b46addddb6f` (runs `46225148276` and `46225148243`); the documentation follow-up will have its own run. No Cloudflare resources or production services were changed.
- Owner/legal privacy approval, independent staging security, actual Codex Cloud execution, owner content approval and physical iPad acceptance remain outstanding. A documentation-only follow-up still needs its hosted CI run. Application 0.1.0 remains unreleased.

### Phase 6 — 0.9.0 local candidate, not qualified

- Added bounded streamed JSON parsing, request security headers, owner-only local System Health diagnostics and cross-browser regression coverage.
- Fixed interior-page navigation contrast on linen backgrounds; verified the mobile toggle and header colors in Playwright.
- Final local `npm run check` passed on code checkpoint `b32e5a02e42e41d7b63da9b0751cdd22f4acbff1`: 54 unit tests and 34 browser tests passed; build public entry 340.27 kB / 97.75 kB gzip.
- The candidate remains unqualified while the P0 reservation retention/data-subject workflow, candidate-bound staging security review and external owner/cloud/device gates remain open. No push or deployment occurred.

## Unreleased development milestones

### Target 0.2.0 — engineering foundation and public site

- Foundation, Worker, CI, responsive public site, Thai/English routes and real selected responsive photography were previously completed and locally qualified.
- Requalified locally: 12 frozen documents, lint, typecheck, 11 unit tests, 13 browser tests and production build passed.
- Reduced the public entry from 501.77 kB / 156.97 kB gzip to 431.14 kB / 129.93 kB gzip by projecting responsive photo fields and loading API validation code on demand.

### Target 0.3.0 — customer digital menu

- Added bilingual API-backed category browsing, search, THB prices, availability and accessible menu item details.
- Added persistent menu administration with guarded local publication and rollback.
- Menu descriptions, ingredients, allergens, prices and availability remain synthetic until restaurant approval.

### Target 0.4.0 — persistent content and public APIs

- Added additive local D1 migrations for content, menu, media derivatives/translations/placements, users, sessions, permissions, audit events and settings revisions.
- Added typed published-page, menu and experiences APIs with locale validation, request IDs, structured errors and draft/media filtering.
- Added synthetic local fixtures and repeatable local migration setup.

### Target 0.5.0 — administration platform

- Added a D1-backed overview, local role-aware admin, structured page CMS and bilingual menu editor with revision checks, review, approval, publication and rollback.
- Added a searchable rights-aware Media Studio with localized alt text, focal points, provenance, restrictions, placement references, optimistic revisions and safe archive/restore.
- Added bilingual category authoring and descriptions with guarded drafts, review, approval, published ordering, history and dependency-safe archival. Focused Playwright coverage verifies draft isolation and published menu projections.
- Stale media edits now leave translations, focal points and audit state unchanged when the revision guard rejects the request.
- Added local-only synthetic sessions, CSRF protection, expiry, revocation and server-side role checks. Production authentication and privileged MFA are not enabled.
- Added authenticated browser media intake with progress, retry, cancellation, MIME/dimension/checksum validation, bilingual alt text and rights metadata. Private originals stay inaccessible; reviewed replacements update published references through a guarded projection.
- Qualified local milestone 0.5.0: baseline, lint, typecheck, 13 unit tests, 14 Playwright tests, desktop/mobile axe, local migration check and production build passed. E2E uses disposable D1/R2 state and does not reuse the personal development database.
- Local build: public entry 431.04 kB / 129.95 kB gzip, admin 222.00 kB / 46.90 kB gzip, public API 102.19 kB / 28.76 kB gzip, Worker 554.96 kB / 109.02 kB gzip.
- The application remains version 0.1.0 and unreleased. Owner publication acceptance, production identity/MFA, GitHub-hosted CI, physical iPad acceptance and deployment remain separate gates.

### Target 0.6.0 — restaurant operations platform

- Implemented and functionally verified locally on 2026-11-28: persistent reservation requests/status, guarded state transitions and capacity allocation, staff and admin operations, synthetic notification outbox/retry, private customer feedback and moderation, revisioned restaurant settings, and local user/session management.
- The integrated synthetic flow covers request → pending → allocation/confirmation → arrival → feedback, plus duplicate, authorization, capacity and failed-notification recovery. Local D1 migrations 0001–0012, 15 unit tests, 20 browser tests and production build passed.
- Closed `PERF-001`: Story, Experiences and Gallery now load on demand; the reduced-motion-aware CSS page entrance replaces the small route-motion wrapper. The final public entry is 426.10 kB / 128.17 kB gzip, within budget. Full local check passed with 15 unit and 20 browser tests; milestone 0.6.0 is qualified locally.
- Real reservation intake, restaurant policies, customer communications and production identity remain disabled pending approved configuration and infrastructure gates. Application version remains 0.1.0 unreleased.

### Target 0.7.0 — marketing studio and campaign operations

- Added additive local campaign schema and bilingual campaign authoring, revision history, capability-protected approval/activation, guarded edits and persisted campaign overview. Focused API/UI browser and contract tests passed locally; external publishing and spending remain disabled.
- Added a persistent content calendar with month/week/list views, Bangkok-local planning, bounded channel/campaign/status filtering, assigned owners, reviewed-media selection, guarded rescheduling, approval and revision history. Focused local browser checks passed at iPad portrait and landscape viewport simulations.
- Added the Content Studio on additive local migration 0015: revisioned bilingual hooks, captions, calls to action, hashtags, series and rights-checked media references; platform previews, copy, package export, approved-media download and approval history. A missing derivative in a private-media-free environment shows a clear fallback instead of a broken image.
- MKT-004 passed 3 focused unit tests, the end-to-end calendar/studio workflow, lint, typecheck, baseline verification and production build. Local R2 routes for FB-000012 and FB-000020 returned image bytes; no private media is required by E2E.
- Promotions and vouchers now use local additive schema, reviewed synthetic promotion state, guarded issuance and touch-first staff redemption. MKT-005 and MKT-007 passed focused contract and browser workflows, including duplicate/replay and campaign-limit rejection.
- Campaign tracking links now generate constrained internal destinations and local downloadable QR codes. Pausing or ending a promotion routes visitors to an expired-status page; link/QR and viewport workflows passed on local D1. No click is presented as a verified visit.
- Added a date-bounded conversion funnel over stored engagement, reservation transitions and voucher redemptions. It reports page-view rows rather than people/sessions, keeps unmatched stages separate, and only exposes financial values from approved daily metric records.
- BI-002 passed 3 focused unit tests and 1 disposable-D1 Playwright workflow, with role denial and iPad portrait viewport coverage. Public entry remains 427.30 kB / 128.50 kB gzip; the admin analytics route is split into a 9.57 kB / 3.12 kB gzip chunk.
- Local milestone 0.7.0 is qualified: 52 unit tests and all 29 serial browser workflows passed with the complete marketing and campaign operations surface. Owner-approved publishing and external platform activation remain disabled.
- External publication, campaign spending and real financial promotions remain disabled pending owner authorization.

### Target 0.8.0 — analytics and business intelligence

- BI-001 now stores bounded first-party engagement events in local D1 with deduplication, configurable 90-day retention, privacy-signal opt-out and global rate limiting. Tracking links distinguish link opens from QR opens; neither is represented as a verified restaurant visit.
- At the BI-001 checkpoint, public event intake rejected extra/PII fields and authoritative business-event names; reservation, arrival, redemption and feedback measures were derived from validated source records. Later analytics and reporting work is recorded below.
- BI-002 defines the conversion report’s date window and same-reservation confirmation/arrival denominators. Link opens remain unverified traffic; reservations remain separate from page events. BI-003 adds revisioned daily business metrics, provenance/completeness states, owner approval, bounded CSV preview/commit and role-restricted aggregates on local D1 migrations 0019–0020. No actual restaurant figures were entered; attribution and financial reporting remain open.
- BI-004 adds local migrations 0021–0022, optional fixed-choice reservation source capture, same-request campaign-link matching, and a bounded role-protected attribution report. Link/QR opens, reservations and voucher redemption remain separate evidence; campaign revenue stays unavailable, incrementality is not measured, and causal contribution is not established.
- BI-005 adds bounded daily analytics trends, equal-period comparisons, chart/table alternatives and role-gated financial trends. Recharts remains in the lazy administration analytics chunk.
- BI-006 adds a Thai-first conservative/base/optimistic scenario planner with integer-satang calculations and explicit projection/unavailable states. Assumptions remain in-session and are not stored as actual metrics.
- BI-007 adds role-scoped daily, weekly, monthly, campaign, reservation, feedback, financial and completeness reports, with safe CSV and print/PDF workflows. Exports contain no unnecessary contact details or feedback comments.
- At the BI-005–007 checkpoint, the 427.31 kB / 128.50 kB gzip public entry exceeded the Phase 5 target. PERF-002 was then completed and milestone 0.8.0 qualified locally as recorded below.
- Synthetic, actual, estimated and projected records must remain distinct.
- MKT-001 adds a Bangkok-date-bounded marketing overview for persisted campaigns, calendar content, tracking/QR redirect opens and redemptions. It separates synthetic flags, labels opens and redemptions without overstating visits or sales, and keeps campaign revenue unavailable pending verified attribution. Local viewport and accessibility checks passed.

## 0.1.0 — 2026-11-27 — local checkpoint

- Added the initial React, Vite, TypeScript, Tailwind, Hono Worker, token, UI and Thai-first homepage scaffold.
- Pinned the runtime and dependency lockfile, with a strict npm install-script allowlist.
- Preserved the immutable 0.1.0 specification set and added baseline integrity verification.
- Recorded initial engineering checkpoint `af6418877e20d7a9313609ba1b05ba094bb02275`.

This is a local engineering checkpoint, not a public or production release.

### Phase 7 hosted CI verification — 2026-11-29

- Synchronized the versioned handover tree to public feature head `c5e206be1f0146ff7c1b2237baf425c9c6483338`; push and PR engineering/baseline workflows passed. The candidate remains unreleased and unqualified pending policy, independent staging security and actual Codex Cloud acceptance.

### Local milestone 0.8.0 qualification — 2026-11-28

- PERF-002 passed at code checkpoint `622b4e8633afd8d9132643445c068365b091863d`: public entry 340.24 kB minified / 97.73 kB gzip, below the 426.10 / 128.17 kB Phase 5 target. The homepage reveal now uses equivalent reduced-motion-aware CSS instead of loading Motion in the public bootstrap.
- Production client analytics defaults off; local development remains enabled and production builds require `VITE_NONNA_ANALYTICS_ENABLED=true`. Staging and production Worker bindings remain disabled.
- Qualification: 52 unit tests, 29 Playwright tests, lint, TypeScript, production build and verification of all 12 frozen baseline documents passed. This does not qualify the unreleased application for staging or production.

### Local recovery preparation — 2026-11-28

- OPS-001 added a repeatable synthetic local D1/R2 backup and isolated restore drill at `97501296bb72abd0e454dbf92c5a4f4b7c904e26`. It verified 22 migrations, critical table counts, two R2 object byte restores and six SHA-256 snapshot file checks; the local evidence manifest SHA-256 is `89579ce9720b5317154df4893050d305073e5b1e730360a86f957e7354124bcc`.
- `docs/operations/RECOVERY.md` records inventory, restore, migration recovery, feature-disable, rollback and incident steps. Provider-native encrypted backup, retention and production RPO/RTO remain unverified.


## 2026-12-02 current checkpoint

- PR #40 is integrated on develop at `34152edb95838988a45d77daac8d5d8f9160ee48`; its exact candidate passed required CI and staging retained the health-only boundary.
- CI completed in 393 seconds wall time with about 12.87 runner-minutes. One Playwright case passed after a retry; a focused wait adjustment and current engineering report are pending exact candidate checks.
- Current task branch `chore/nonna-final-checkpoint` is based on that develop commit. Production is untouched.
