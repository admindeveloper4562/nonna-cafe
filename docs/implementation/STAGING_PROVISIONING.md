# Cloudflare staging provisioning

The current [provider setup guide](../handover/PROVIDER_SETUP.md) specifies the single Worker `nonna` and the native Worker Preview. It reuses the verified staging D1 and R2 resources. Follow that procedure for the health-only Preview and its reviewed deployment workflow.

The earlier separate Worker and Cloudflare Access proposal is superseded. Application staging still requires independent security and app-side access protection before exposing employee, administrative or financial workflows.


## Reusable workflow credential handoff

GitHub’s reusable-workflow contract requires the caller to pass secrets explicitly (or use `secrets: inherit`) and the reusable workflow to declare them under `on.workflow_call.secrets`. The staging caller now forwards only `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; the called deployment job retains `environment: staging`. A presence-only credential check runs before Wrangler writes and emits only `present`/`missing`, never values, lengths, hashes or encodings. See the [official GitHub reusable workflow documentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows#using-inputs-and-secrets-in-a-reusable-workflow).

The historical failure was run 46276632626. Its logs show both values empty and no migration/deploy command executed. The workflow correction is not considered verified until a reviewed develop merge produces a successful staging deploy and health/404 smoke.
