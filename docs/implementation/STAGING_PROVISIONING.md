# Cloudflare staging provisioning

Document version: 0.1.8
Updated: 2026-12-01

The current [provider setup guide](../handover/PROVIDER_SETUP.md) specifies the single Worker `nonna` and the native Worker Preview. It reuses the verified staging D1 and R2 resources. Follow that procedure for the health-only Preview and its reviewed deployment workflow.

## Latest verified staging result — 2026-12-01

PR #22 merge `5dd1ab185e5dd547ae3f9c824d47b41adb927116` passed staging workflow run `46690945219`. The workflow verified exact PR qualification provenance, reused Worker `nonna` and existing staging bindings, found no migrations to apply through 0058, and passed the health-only Preview smoke: `/healthz` returned HTTP 200 and application routes returned HTTP 404. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`. Draft PR #23 migration 0059 is not applied. Production was untouched. Direct task-side requests are blocked by restricted egress; this hosted workflow is the remote endpoint evidence.

The earlier separate Worker and Cloudflare Access proposal is superseded. Application staging still requires independent security and app-side access protection before exposing employee, administrative or financial workflows.

## Historical staging verification — 2026-11-30

PR #6's develop deployment job `46321830821` reused the existing `nonna` Worker and staging bindings. It applied migrations 0001–0035 and passed the immutable Preview smoke: `/healthz` returned HTTP 200 and application routes returned HTTP 404. A fresh read-only Wrangler 4.168.0 migration listing reports no migrations to apply. Stable Preview: `https://staging-nonna.admin-developer4562.workers.dev`. Direct requests to `workers.dev` from the current NONNA-Development task are blocked by its restricted egress policy, so the successful GitHub workflow smoke is the remote endpoint evidence.

The existing staging D1 `nonna-db-staging` and R2 buckets `nonna-media-staging`, `nonna-private-staging` and `nonna-backup-staging` are reused. No duplicate Worker/database/bucket or additional paid service was created. No production resource was modified. Do not apply migrations or deploy manually outside the reviewed staging workflow.


## Reusable workflow credential handoff

GitHub’s reusable-workflow contract requires the caller to pass secrets explicitly (or use `secrets: inherit`) and the reusable workflow to declare them under `on.workflow_call.secrets`. The staging caller now forwards only `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; the called deployment job retains `environment: staging`. A presence-only credential check runs before Wrangler writes and emits only `present`/`missing`, never values, lengths, hashes or encodings. See the [official GitHub reusable workflow documentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows#using-inputs-and-secrets-in-a-reusable-workflow).

The historical failure was run 46276632626. Its logs show both values empty and no migration/deploy command executed. PR #4 corrected the workflow and PR #6's post-merge run `46321830821` verified the named secret handoff, staging migration/deploy and health/404 smoke. Keep the production environment and resources unchanged.
