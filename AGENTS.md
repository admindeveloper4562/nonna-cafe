# Repository agent contract

Document version: 0.1.26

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

- Use Ponytail Full as the default: inspect the existing implementation and callers, make the smallest complete change, and avoid redundant local full-suite runs. Write focused tests for non-trivial behavior and run remote full qualification on coherent merge candidates.
- Full engineering qualification runs for ready PR candidates; draft and feature-push jobs do not qualify a candidate. Before merge, verify the exact head SHA, base SHA/tree and required checks. After merge, prove the integrated tree matches that candidate or run integrated verification before staging. Keep `quality` and `verify-baseline` check names stable, use concurrency cancellation for superseded runs, and never expose environment secrets to PR code.
- Use context-mode and Serena only when their actual tools are available. Otherwise use the repository fallback skills and bounded shell searches; do not treat package installation or MCP configuration as proof of hosted availability.
- Use the repository skills under `.agents/skills/` when available. Check the active tool inventory before claiming a native MCP integration is available; a package install or `.codex/config.toml` entry alone is not proof.
- The Ponytail repository skill is pinned to the reviewed official snapshot recorded in `docs/development/AI_TOOLKIT.md`; no Ponytail lifecycle hooks are installed.
- For the reusable Cloud setup, run `bash scripts/codex-cloud-setup.sh`; use `bash scripts/setup-ai-tools.sh` for toolkit-only installation and `bash scripts/verify-ai-tools.sh` for MCP and hook checks.
- Keep toolkit packages, Serena data, language servers and caches in ignored `.local/cloud/ai-tools/`. Do not add local runtime data, credentials, or generated Serena state to commits; `.serena/project.yml` is the tracked project configuration.
- For D1 batches that can trigger additional row writes, do not infer the first guarded insert succeeded from aggregate `meta.changes`; use a `RETURNING` row or a narrowly scoped persisted-row query.
- The owner approved the reviewed context-mode 2.2.4 Codex hooks in `.codex/hooks.json`; they run through `scripts/run-ai-hook.sh`, which strips inherited environment variables. Do not enable other third-party lifecycle hooks without reviewing them. Keep npm package lifecycle scripts disabled during toolkit installation.
- Do not index `.env*`, `.dev.vars*`, `.local/`, private media, customer records or credentials. Context-mode command execution runs with the task user's access and is not an OS security boundary.
- Preserve the active application implementation authority recorded below. AI-tool configuration does not change application release, staging or production gates.

### Production Foundation direction (2026-12-04)

- Apply owner decision `docs/implementation/decisions/DEC-010-production-foundation-direction-2026-12-04.md` and track PF-01–PF-30 in `docs/implementation/tasks.json`.
- Work in coherent architecture-informed batches. Inspect the full affected path, contracts, migrations, tests, components and callers before editing. Run focused checks during implementation and full qualification once per coherent candidate; analyze failures together and correct root causes without weakening assertions.
- Keep environment identity, data provenance, technical qualification, feature activation, provider activation, owner approval and release authorization distinct. A runtime flag never proves source implementation or test qualification.
- Use isolated synthetic data for local/CI checks. Keep live providers, production resources, actual owner activation, DNS, publication, production data, and deployment gated by explicit authorization. Preserve THB 0 additional expenditure and all existing staging protections.
- Report exact base/head/tree, candidate checks, known environment gaps, independent review, external acceptance and G01–G13 status separately. Do not mark a feature GREEN from a merged PR or aggregate test count alone; G13 remains explicit owner approval after G01–G12 pass.

## Current implementation authority — CLOUD

- The owner directs this sprint from the owner-managed Codex Cloud environment. Use the selected Cloud workspace and current GitHub integration; do not require a local computer or local credentials.
- GitHub `develop` is canonical. Check live `develop`, open PRs and branch heads before resuming; stored checkpoint SHAs are historical evidence. Use reviewed feature PRs, preserve history, and never force-push.
- Keep production prohibited. Preserve the existing single health-only staging Preview and resource bindings; stage only after exact candidate qualification and the guarded workflow.
- Read `STATUS.md`, `TASKS.md`, `docs/implementation/tasks.json`, `docs/implementation/BLOCKERS.md` and `docs/handover/CODEX_CLOUD.md` before continuing. Update one concise current checkpoint at meaningful integration points.
- Use `docs/handover/CURRENT_CHECKPOINT.md` as the concise source for current commit, PR, migration, staging and next-task state; keep historical qualification evidence in `docs/implementation/EVIDENCE.md`.
- Treat `docs/handover/ENGINEERING_REPORT.md` as a dated inventory snapshot. Keep current commit and open-candidate state in `CURRENT_CHECKPOINT.md`; do not copy transient SHAs into this enduring contract.
- RMS-01's declared synthetic engineering acceptance is complete on develop. Apply the 2026-12-02 owner decisions in DEC-004–DEC-007: email verification is in scope; authenticator-app MFA is deferred and is not an engineering milestone gate. Email verification is not MFA. Keep production identity disabled until applicable security and activation acceptance; retain the deferred MFA residual risk.
- CLOUD-001 remains open for publisher-only confirmation of the published setup/start fields and private visibility; this does not block synthetic implementation.
- Apply the owner amendments in `docs/implementation/decisions/DEC-004-owner-amendments-v0.3.0.md` through `DEC-007-v0.19-owner-confirmation.md` and mutable effective requirements `docs/implementation/effective-requirements-v0.19.0.md`; frozen specifications remain unchanged. The owner deferred authenticator-app MFA and approved email verification for applicable identities, so do not treat MFA as a v0.19.0 implementation task. Production identity remains gated on applicable external/security acceptance.
