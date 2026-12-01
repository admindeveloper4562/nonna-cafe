# Repository agent contract

Document version: 0.1.15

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

## AI development toolkit

- Use the repository skills under `.agents/skills/` when available. Check the active tool inventory before claiming a native MCP integration is available; a package install or `.codex/config.toml` entry alone is not proof.
- The Ponytail repository skill is pinned to the reviewed official snapshot recorded in `docs/development/AI_TOOLKIT.md`; no Ponytail lifecycle hooks are installed.
- For the reusable Cloud setup, run `bash scripts/codex-cloud-setup.sh`; use `bash scripts/setup-ai-tools.sh` for toolkit-only installation and `bash scripts/verify-ai-tools.sh` for MCP and hook checks.
- Keep toolkit packages, Serena data, language servers and caches in ignored `.local/cloud/ai-tools/`. Do not add local runtime data, credentials, or generated Serena state to commits; `.serena/project.yml` is the tracked project configuration.
- The owner approved the reviewed context-mode 2.2.4 Codex hooks in `.codex/hooks.json`; they run through `scripts/run-ai-hook.sh`, which strips inherited environment variables. Do not enable other third-party lifecycle hooks without reviewing them. Keep npm package lifecycle scripts disabled during toolkit installation.
- Do not index `.env*`, `.dev.vars*`, `.local/`, private media, customer records or credentials. Context-mode command execution runs with the task user's access and is not an OS security boundary.
- Preserve the active application implementation authority recorded below. AI-tool configuration does not change application release, staging or production gates.

## Current implementation authority — LOCAL

- By the owner's 2026-11-30 direction, LOCAL is the active implementation environment and local Codex is the sole active implementation authority. Codex Cloud is paused as a standby environment; do not assign or begin new Cloud implementation tasks. Preserve NONNA-Development for later use.
- GitHub `develop` remains the canonical integrated source. Preserve commit history; never force-push. Continue work on focused branches and reviewed pull requests.
- Keep the current business-profile readiness task bounded to its existing acceptance criteria and hand it off after integration. Do not start a follow-on implementation task as part of this cloud handover.
- Read [the current handover](docs/handover/CLOUD_TO_LOCAL.md), current checkpoint, task registry and blockers before continuing locally. The historically named [sync protocol](docs/handover/LOCAL_CLOUD_SYNC.md) records the current local authority and prior Cloud provenance.
## Current implementation handoff — 2026-11-30

PR #10 completed the current CFG-001/CFG-002 profile-readiness slice and merged into develop at b73d00ec57f0a33c9c26968ea0fc15df4d765f89. Its final feature head was 625ceb19bc87d7194e3b4cc428cb7c38ea4a111d; source commits 02a12330b979f6f53469abed7ef8ba9bdb4282c2 and 45219835d19a4894460910ac16707d8f1d614641 add opening-hours completeness and owner-only revision-scoped verification using existing settings/audit storage. PR-head and post-merge engineering/specification checks passed. No migration or actual restaurant fact was added. CFG-001/CFG-002 remain partial; no follow-on application task was started in this handover.

The existing staging Preview remains health-only at https://staging-nonna.admin-developer4562.workers.dev; production was untouched. Read docs/handover/CLOUD_TO_LOCAL.md for the exact next local task, source and test evidence, external blockers, and resume commands. Fetch the latest origin/develop before beginning local implementation.
