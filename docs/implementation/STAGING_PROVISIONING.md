# Cloudflare staging provisioning

Document version: 0.1.1
Updated: 2026-11-30

The current [provider setup guide](../handover/PROVIDER_SETUP.md) specifies the single Worker `nonna` and the native Worker Preview. It reuses the verified staging D1 and R2 resources. Follow that procedure for the health-only Preview and its reviewed deployment workflow.

The earlier separate Worker and Cloudflare Access proposal is superseded. Application staging still requires independent security and app-side access protection before exposing employee, administrative or financial workflows.

## Current read-only inventory — 2026-11-30

In the current NONNA-Development task, the staging D1 `nonna-db-staging` exists and its ID matches `wrangler.staging-preview.json`. Wrangler 4.168.0 reports all 34 migrations pending. The configured staging R2 buckets `nonna-media-staging`, `nonna-private-staging` and `nonna-backup-staging` all exist. No `nonna` Worker script or Preview URL exists. `wrangler preview --help` confirms the pinned command and `--name`, `--worker-name`, `--json` and `--ignore-base-config` options used by the workflow. These were read-only checks; do not apply migrations or deploy manually outside the reviewed staging workflow. Production resources were not modified.


## Reusable workflow credential handoff

GitHub’s reusable-workflow contract requires the caller to pass secrets explicitly (or use `secrets: inherit`) and the reusable workflow to declare them under `on.workflow_call.secrets`. The staging caller now forwards only `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; the called deployment job retains `environment: staging`. A presence-only credential check runs before Wrangler writes and emits only `present`/`missing`, never values, lengths, hashes or encodings. See the [official GitHub reusable workflow documentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows#using-inputs-and-secrets-in-a-reusable-workflow).

The historical failure was run 46276632626. Its logs show both values empty and no migration/deploy command executed. The workflow correction is not considered verified until a reviewed develop merge produces a successful staging deploy and health/404 smoke.
