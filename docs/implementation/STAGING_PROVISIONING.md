# Isolated Cloudflare staging provisioning

Document version: 0.1.1
Updated: 2026-11-29
State: prepared only; no Cloudflare resource has been created or deployed

## Separation and safety

The staging Worker name is `nonna-cafe-staging`. It requires its own D1 database (`nonna-cafe-staging`) and R2 bucket (`nonna-cafe-staging-media`). Staging must not bind to production resources. Wrangler environment variables and bindings are not inherited: the staging bindings must be added explicitly to `wrangler.jsonc` after an authorized operator creates the isolated resources. The checked-in staging flags currently keep analytics, reservations, media publication and development login off.

Access must be configured before deployment. Use a Cloudflare Access application protecting the entire `nonna-cafe-staging` Worker, including its `workers.dev` address, with an allow-list for named reviewers. Noindex headers are not an access control. Cloudflare Access would restrict network entry but does not provide application roles; the existing application identity provider is not staging-ready. Keep admin mutations unavailable until an approved identity provider and role mapping have passed review. If Access or application authentication is incomplete, do not deploy.

No real customer data, production credentials, live booking, discounts, external notifications, marketing publication or private originals belong in staging. Do not add a custom domain or change DNS for this plan.

## Authorized operator sequence

These commands create remote resources and must be run only after a separate staging-resource approval and cost check. Use an account-scoped Cloudflare API token with only Worker, D1, R2 and Access permissions needed for this staging environment; keep it in the operator's secret manager, never in Git or a remote URL.

```sh
wrangler whoami
wrangler d1 create nonna-cafe-staging --location=apac
wrangler r2 bucket create nonna-cafe-staging-media
```

When Wrangler offers to update the root configuration after D1 creation, decline; record the D1 ID in the approved infrastructure record and add the bindings only inside `env.staging` in `wrangler.jsonc`:

```jsonc
"d1_databases": [
  { "binding": "DB", "database_name": "nonna-cafe-staging", "database_id": "<approved-staging-database-id>", "migrations_dir": "migrations" }
],
"r2_buckets": [
  { "binding": "MEDIA", "bucket_name": "nonna-cafe-staging-media" }
]
```

Select the staging environment during the Cloudflare Vite build. Environment bindings are selected at build time and are not switched by adding `--env staging` to a later Vite-plugin deployment. After resources and `env.staging` bindings have been reviewed, build and inspect the generated Worker configuration before deployment:

```sh
npm ci
CLOUDFLARE_ENV=staging npm run build
node -e "const c=require('./dist/worker/wrangler.json'); console.log(JSON.stringify({name:c.name,vars:c.vars,d1:c.d1_databases?.map(x=>({binding:x.binding,database_name:x.database_name,database_id:x.database_id})),r2:c.r2_buckets?.map(x=>({binding:x.binding,bucket_name:x.bucket_name}))},null,2))"
npx wrangler d1 migrations list nonna-cafe-staging --remote --env staging
```

Confirm the generated Worker name, staging D1 ID and R2 bucket, and verify that real bookings, discounts, notifications, external publication, production analytics and development login are disabled. The Cloudflare Vite plugin documents selecting the Worker environment with `CLOUDFLARE_ENV` during build; see [Cloudflare Environments](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/). The generated Worker configuration for this repository is `dist/worker/wrangler.json`.

After explicit approval of the staging database mutation, apply migrations and synthetic-only fixtures. Do not execute the production fixture set or import the private media archive:

```sh
npx wrangler d1 migrations apply nonna-cafe-staging --remote --env staging
npx wrangler d1 execute nonna-cafe-staging --remote --env staging --file=migrations/fixtures/0001-synthetic.sql
npx wrangler d1 execute nonna-cafe-staging --remote --env staging --file=migrations/fixtures/0002-synthetic-menu.sql
npx wrangler d1 execute nonna-cafe-staging --remote --env staging --file=migrations/fixtures/0003-selected-media.sql
npx wrangler d1 execute nonna-cafe-staging --remote --env staging --file=migrations/fixtures/0004-synthetic-reservations.sql
npx wrangler d1 execute nonna-cafe-staging --remote --env staging --file=migrations/fixtures/0005-synthetic-analytics-funnel.sql
npx wrangler d1 execute nonna-cafe-staging --remote --env staging --file=migrations/fixtures/0006-synthetic-privacy.sql
npx wrangler d1 execute nonna-cafe-staging --remote --env staging --file=migrations/fixtures/0007-synthetic-expired-privacy.sql
```

Use a separate staging-only identity configuration and secrets after the provider/MFA decision is approved. Never copy local development secrets or production secrets. The current application cannot issue a deploy-ready staging identity; the deployment step stays withheld until authentication and bindings are complete. After an approved staging build and review of `dist/worker/wrangler.json`, deploy that generated configuration with `npx wrangler deploy` (without `--env`, which would select a different Wrangler environment rather than change the Vite build). Then verify the Worker name, attached D1/R2 IDs, Access denial from an unauthenticated browser, noindex headers, synthetic data, disabled feature flags and health endpoint.

Before staging receives operational content, record a staging-only recovery plan: export D1 schema and synthetic data with `wrangler d1 export ... --remote`, store the export in an approved encrypted private destination, inventory R2 keys and SHA-256 values, and rehearse restoration into a separately named isolated D1/R2 target. Check that the selected Workers plan's D1 Time Travel window supports the intended rollback process; it is not a replacement for a tested export. No scheduled backup job or remote restore has been configured or tested.

## Account limits and possible cost

As of 2026-11-29, Cloudflare documents D1 Free limits of 5 million rows read/day, 100,000 rows written/day and 5 GB total account storage; the Free per-database size cap is 500 MB. R2 Standard includes 10 GB-month storage, 1 million Class A and 10 million Class B operations per month, with egress free. The Workers Paid plan has a $5/month account minimum; additional usage and account plan choices can change the total. Workers Logs pricing is changing on 2026-12-01, so recheck its current price and retention before enabling log ingestion. A low-traffic staging setup may fit included quotas, but this is not a guaranteed $0 estimate: confirm the account's existing plan and aggregate usage before creating resources. Access plan entitlements should also be checked in the account before use.

Sources: [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Wrangler environments](https://developers.cloudflare.com/workers/wrangler/environments/), [Cloudflare Vite plugin environments](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/), [Worker Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).
