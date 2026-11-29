# Codex Cloud handover

For current setup, credential and acceptance procedures, use the [Codex Cloud handover](../handover/CODEX_CLOUD.md). The following notes record the earlier engineering checkpoint.


Document version: 0.2.7
Updated: 2026-11-29

## Repository checkpoint

- Public repository: `admindeveloper4562/nonna-cafe`.
- `main` and `develop` both point at frozen baseline commit `a51150f149b158ae857364906bae95f30040082e`.
- `feature/INIT-001-engineering-foundation` is synchronized at remote head `2a53625a1fbdfca7f7521bc5b0e07b46addddb6f`; GitHub-created commit snapshots `59610b45299cfc3aefebfd79e554a9d465f5f5df` and `2a53625a1fbdfca7f7521bc5b0e07b46addddb6f` match local trees `451b801451600a45a5da4337a0f7ed7703ae17ae` and `22164048dc1868a73a89736faabee25de9fa6f2a`. Native Git push could not resolve `github.com`; no force update or history rewrite was used.
- Draft PR #1 targets `develop`: <https://github.com/admindeveloper4562/nonna-cafe/pull/1>. It remains open and unmerged.
- The guarded GitHub connector update advanced the feature ref from expected SHA `bbb3355cf965259dc6bd845e57f9f5736aeab645`; the existing open draft PR #1 targets `develop`. The verified Phase 7 bundle is retained with restrictive local permissions. The remote mirrors source trees rather than the local commit object IDs.
- Historical commits retain workstation/cache path-only references. The source/history scan did not find credentials, customer records, local databases or private media bytes. These strings remain a potential personal/workstation identifier disclosure; no history rewrite is authorized.

## Codex Cloud environment

Codex Cloud runs in an isolated OpenAI-managed workspace and can be started from web/mobile after the environment is prepared. It does not reuse this workstation's caches, local database, NVM, credentials or private media. The repository provides `.nvmrc`, npm 11.19.1 pin, strict install-script allowlist, deterministic synthetic D1 fixtures, metadata-only media fallback and local R2 test adapters.

In the browser environment setup, select the reviewed feature branch and use the install script:

```sh
bash scripts/codex-cloud-setup.sh
npx playwright install --with-deps chromium firefox webkit
```

Use this start skill:

```sh
npm run db:migrate:local
npm run db:fixtures:local
npm run check
npm run dev
```

The install script validates Node.js `24.22.3` and npm `11.19.1`, then runs `npm ci`. It reads `.nvmrc` but does not call or require NVM. In Codex Cloud's setup conversation, request the exact pinned Node runtime if it is not available. Playwright downloads are needed for the repository's browser tests; the command installs Chromium, Firefox and WebKit plus platform packages. Browser/system dependency setup is not yet verified in the target Codex Cloud environment.

The environment needs npm registry and browser-download network access. Do not configure Cloudflare credentials, private archive access, production secrets or customer data. A local cloud-style clone is not evidence of Codex Cloud execution. The actual browser sponsor checklist is [CODEX_CLOUD_ACCEPTANCE.md](CODEX_CLOUD_ACCEPTANCE.md).

## Clean checkout procedure

Run this in a clean disposable checkout or new Codex Cloud task to verify the synchronized candidate:

```sh
git clone --branch feature/INIT-001-engineering-foundation --single-branch https://github.com/admindeveloper4562/nonna-cafe.git nonna-cafe-check
cd nonna-cafe-check
bash scripts/codex-cloud-setup.sh
npx playwright install --with-deps chromium firefox webkit
npm run db:migrate:local
npm run db:fixtures:local
npm run check
npm run dev
```

Record the exact branch SHA, runtime versions, setup logs, browser availability, check totals, migration status and dev-server readiness. The setup uses only local D1/R2 emulation and synthetic fixtures. It does not import the private photograph archive or deploy remotely.

## Hosted CI

The synchronized remote head `c5e206be1f0146ff7c1b2237baf425c9c6483338` has the same Git tree as local documentation commit `a356263eac6c771e898c3b5a8377d8b52d392f70`. Push and pull-request CI passed on that exact SHA: engineering runs [46226487287](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/46226487287) and [46226492065](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/46226492065) completed `npm ci`, audit, browser install, `npm run check` and synthetic recovery; baseline runs [46226487307](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/46226487307) and [46226492107](https://github.com/admindeveloper4562/nonna-cafe/actions/runs/46226492107) passed checksum verification. This verifies hosted repository workflows only; an actual Codex Cloud environment run remains pending sponsor browser acceptance.

CI has read-only repository permissions, runs source checks and the synthetic local recovery drill, and has no deploy step or production secrets. No remote Cloudflare resource or production system was used.

## Branch and review workflow

Use `feature/*` or `fix/*` branches, reviewed pull requests into `develop`, and reserve `main` for explicitly approved releases. PR #1 remains a draft while owner/legal policy, independent staging security and Codex Cloud acceptance remain open. Do not merge it as part of this handover. Never force-push or rewrite branch history.

## Recovery and memory

Start from a new Codex Cloud task with the repository task/state records. Read `AGENTS.md`, `TASKS.md`, `STATUS.md`, `VERSION`, `release-manifest.json` and `docs/implementation/tasks.json`. Keep the baseline at the canonical commit; run `npm run verify:baseline`. Commit any important task result before ending the cloud task because a later task starts from its selected branch state, not another task's uncommitted files.
