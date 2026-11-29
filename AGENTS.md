# Repository agent contract

Document version: 0.1.5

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

## Local workflow

- Use the [Codex Cloud handover](docs/handover/CODEX_CLOUD.md) for portable setup and acceptance.
- Use [LOCAL_CLOUD_SYNC.md](docs/handover/LOCAL_CLOUD_SYNC.md) for branch synchronization, active-task ownership and handoff rules; fetch `develop` and inspect open PRs before claiming work.
- Use Node 24 and npm 11.19.1 as pinned in **.nvmrc** and **package.json**.
- **npm ci** performs the reproducible install. **npm run dev** starts the local Vite and Worker environment.
- **npm run lint**, **npm run typecheck**, **npm test**, **npm run test:e2e**, **npm run build**, and **npm run verify:baseline** are the supported qualification checks.
- **npm run verify:specifications** verifies the immutable v0.1.0 baseline using the original verifier and the v0.2.0 sanitized baseline using its manifest.
- Use available RTK command wrappers when present; repository records, not machine-specific caches or context tooling, are the persistent project memory.
- Do not treat a successful local build as owner acceptance, a production release, or proof that external facts and rights are approved.

## Current task handoff — 2026-11-29

The current cloud task starts from `develop` SHA `daa16f8f99abd68d42791b0ea27f4adb8ad97d82`. PR #2/#3 are integrated; PR #5 introduced RMS migrations 0024–0034. CLOUD-001 remains open pending publisher-side confirmation of owner-private visibility and published setup/start values, although this task observed restricted egress and verified the documented allowed/unlisted destination behavior. For Debian 13 x86_64 images without system package installation, use `scripts/cloud-webkit-bundle-deps.sh` and the focused WebKit smoke instructions in `docs/handover/CODEX_CLOUD.md`. Staging workflow credentials were unavailable at the secret guard, so no migration or deployment occurred; do not create duplicate resources. Current RMS work is partial EMP-002 session boundaries and revocation. Continue PIN enrollment/rate limits/three-session cap, then CFG-001/CFG-002. See `docs/handover/CURRENT_CHECKPOINT.md` for exact status and next step.
