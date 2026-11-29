# Codex Cloud sponsor acceptance

Document version: 0.1.0
Updated: 2026-11-29
State: not run in Codex Cloud

This browser-only check is for the sponsor after PR #1 is accessible and the Codex Cloud project environment is available. A local clone or GitHub Actions run is not Codex Cloud evidence.

## Environment setup

Select the `admindeveloper4562/nonna-cafe` repository and the reviewed feature branch. Configure the environment install script as:

```sh
bash scripts/codex-cloud-setup.sh
npx playwright install --with-deps chromium firefox webkit
```

Configure the start skill as:

```sh
npm run db:migrate:local
npm run db:fixtures:local
npm run check
npm run dev
```

The pinned Node runtime comes from `.nvmrc`; the script checks Node and npm versions and does not use the workstation's NVM installation. The environment needs package-manager network access for npm and the Playwright browser downloads. Do not add Cloudflare credentials, private-media archive access or production secrets. Publish the environment only for the sponsor's use; share it only after reviewing any environment-owned credentials and connections.

## Acceptance steps

- [ ] Create and publish the environment from the browser; record the environment name and date.
- [ ] Start a new task from the feature branch and confirm `git status`, branch and SHA.
- [ ] Confirm runtime versions, `npm ci`, local migration, synthetic fixture setup, `npm run check` and `npm run dev` all complete.
- [ ] Open the local public site, `/admin/`, and `/staff/`; confirm synthetic data is shown and no production secrets are requested.
- [ ] Run the privacy owner workflow with synthetic records, including restore reconciliation; confirm no private archive is needed.
- [ ] Make a small isolated change, inspect the diff, and verify the task can prepare a branch/PR without merging or deployment.
- [ ] Record actual logs/results and the exact commit SHA. Mark individual unsupported browser tests as unverified instead of skipping them silently.

The documented environment setup, local clean-clone result and GitHub-hosted CI do not substitute for this actual Codex Cloud run.
