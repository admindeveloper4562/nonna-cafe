# Repository agent contract

Document version: 0.1.11

## Authority and scope

- Treat **docs/baseline/0.1.0/** and **docs/baseline/0.2.0/** as immutable. Verify both with **npm run verify:specifications**; preserve **npm run verify:baseline** as the original v0.1.0 integrity mechanism.
- Resolve requirements by the precedence in **docs/baseline/0.2.0/01-GOVERNANCE.md**. The private consolidated business configuration is the source of record; only its sanitized schema and synthetic examples may enter this public repository.
- Read the relevant frozen specifications, **TASKS.md**, and `docs/implementation/tasks.json` before implementation. Record work under a task ID and keep the registry current.
- Thai is the source locale. Keep other locales unpublished until reviewed.
- Restaurant identity, official logo, menu, prices, opening hours, address, contact channels, booking policy, venue accuracy, and operational claims require owner-supplied evidence and approval. The sponsor confirmed commercial use of the selected 60 photographs; see versioned decision `docs/implementation/decisions/DEC-001-commercial-media-authorization-v0.1.0.md`. Retain provenance and image-level restrictions, and do not infer owner publication acceptance.
- Clearly label concept copy and artwork. Never represent generated or synthetic material as a photograph of the current venue.
- Do not deploy, publish, access production data, change DNS or secrets, incur charges, or make business commitments without explicit authorization.

## Implementation

- Follow **docs/baseline/0.2.0/04-TECHNICAL.md** and **05-API_DATA.md** for Worker, persistence and application boundaries; **06-DESIGN_MOTION_LOCALIZATION.md** covers Thai-first visual, accessibility and motion requirements. Preserve any non-conflicting v0.1.0 requirements.
- Keep changes focused, dependencies pinned, and public assets self-hosted. Prefer typed contracts and accessible platform controls. Use the existing npm allowlist; do not install dependencies without a concrete need.
- Keep essential public content available without JavaScript. Add focused tests for changed behavior. Never weaken security or quality gates to make a check pass.
- Preserve the exact branch and existing worktree changes. Do not rewrite history.
- Keep application release status, local milestone qualification, owner publication approval, staging qualification and production authorization distinct in `VERSION`, `STATUS.md`, `CHANGELOG.md` and `release-manifest.json`.
- Application versions and specification versions are independent. The package remains at 0.1.0 until the application release process authorizes a version change; specification 0.2.0 does not itself bump the application.
- Keep local D1 and R2 changes local. Additive migrations and deterministic synthetic fixtures must work without private media or Cloudflare credentials.

## Cloud-only engineering authority

- Codex Cloud is the sole active development environment for PROJECT NONNA. Do not require a local Codex CLI agent or access to the owner's computer.
- GitHub `develop` is canonical; persist completed Cloud work as focused commits on a feature branch and reviewed PR. Never force-push.
- The local Codex CLI is retired as an active implementation agent. Keep old local test/recovery evidence as historical provenance and label it accurately.
- Read [the cloud-only engineering protocol](docs/handover/LOCAL_CLOUD_SYNC.md), current checkpoint and task registry at each task start.

## Cloud workflow

- Use the [Codex Cloud handover](docs/handover/CODEX_CLOUD.md) for portable setup and acceptance.
- Use [the cloud-only engineering protocol](docs/handover/LOCAL_CLOUD_SYNC.md) for task ownership and handoff; fetch `develop` and inspect open PRs before claiming work.
- Use Node 24 and npm 11.19.1 as pinned in **.nvmrc** and **package.json**.
- **npm ci** performs the reproducible install. **npm run dev** starts the local Vite and Worker environment.
- **npm run lint**, **npm run typecheck**, **npm test**, **npm run test:e2e**, **npm run build**, and **npm run verify:baseline** are the supported qualification checks.
- **npm run verify:specifications** verifies the immutable v0.1.0 baseline using the original verifier and the v0.2.0 sanitized baseline using its manifest.
- Use available RTK command wrappers when present; repository records, not machine-specific caches or context tooling, are the persistent project memory.
- Do not treat a successful local build as owner acceptance, a production release, or proof that external facts and rights are approved.

## Current cloud task handoff — 2026-11-30

Latest integrated `develop` is `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`; PRs #1–#8 are merged. PR #6 integrated the protected synthetic employee PIN lifecycle and migration 0035. PR #8's exact-head engineering/frozen-spec runs `46331756043` and `46331756050`, post-merge engineering/staging run `46332270295`, and frozen-spec run `46332270185` passed. The post-merge staging job reused the single health-only `nonna` Preview, validated existing bindings, applied no new migration, and passed the immutable health/404 smoke. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`; production was untouched.

The active branch `feature/CFG-002-verification-evidence` is based on develop `c13d6c02c8b049dc46f5387efaaf332f7a39a23e`. PR #9 is open. At published snapshot `4e20b57dbb821c1f08811ebd3120d8cbffe46670`, the frozen-spec check passed and engineering checks were in progress; documentation changes in this PR trigger a new exact-head run. Source commit `7eb58edbdda6ebf6fb321e17f2a5913d44aabf1c` adds owner-only, revision-scoped verification evidence for configured preparation stations using existing audit storage. The latest draft must be complete; stale revisions are rejected, and repeated verification is idempotent. No migration was added. Focused local checks pass. Continue CFG-001/CFG-002 without waiting for publisher-side CLOUD-001 confirmation.

CLOUD-001 remains in progress only for owner-private visibility and the exact published setup/start editor values that runtime status cannot expose. The current task verified restricted/enforced egress, allowlisted registry HTTP 200, unlisted-host proxy HTTP 403, GitHub identity and scoped Cloudflare authentication without printing credentials. Direct requests to `workers.dev` are blocked by this task's restricted egress; the successful staging workflow smoke is the remote health/404 evidence. If Vite reports a project lock, verify the named process is no longer live before using `npm run dev -- --bypass-lock`. See `docs/handover/CURRENT_CHECKPOINT.md` and `docs/implementation/CODEX_CLOUD_ACCEPTANCE.md`.
