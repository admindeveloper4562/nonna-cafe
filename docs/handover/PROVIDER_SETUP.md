# Provider setup and isolation

Cloudflare documents isolated branch Previews on a single Worker and supports creating the parent with its first Preview. The pinned Wrangler 4.168.0 supports the required command, with production workers.dev disabled and Preview URLs enabled in the dedicated staging config. The default Wrangler file is the existing local development configuration. Never use its default deployment path for staging.

The staging workflow runs only after the exact `develop` push passes engineering checks, including frozen-baseline verification, and has an associated merged pull request. The deployment job gets only the GitHub `staging` Environment credentials. It validates staging bindings before using a generated D1-only migration config and runs the pinned Wrangler Preview command for worker `nonna`, Preview `staging`, ignoring dashboard base bindings. It checks the immutable deployment URL and records the SHA, Preview URL and deployment ID in Actions.

The first Preview exposes only `GET /healthz`, which checks the D1 migration table and read connectivity to the three staging buckets. It includes no application routes, static assets, runtime secrets or messaging code. The staging database receives schema migrations only. Full application staging requires app-side protection and independent security qualification. Production D1 and R2 exist independently and require a separate owner-approved production workflow before binding them to the application.

| Stage | D1 | R2 roles |
| --- | --- | --- |
| Staging | `nonna-db-staging` | `nonna-media-staging`, `nonna-private-staging`, `nonna-backup-staging` |
| Production | `nonna-db-production` | `nonna-media-production`, `nonna-private-production`, `nonna-backup-production` |

In GitHub **Settings → Environments → staging**, verify **Deployment branches** allows `develop` and **Environment secrets** contains both entries in the [registry](CREDENTIAL_REGISTRY.md). Consider requiring owner approval for staging and enforcing PR reviews on `develop`; the observed `develop` ref is unprotected and a future direct push can change repository workflow definitions. The production Environment allows `main` and has one required reviewer. Preserve those settings. After reviewing and merging the staging PR, check **Actions → NONNA engineering checks → staging-preview**. If Cloudflare returns no Preview URL, check **Workers & Pages → nonna → Domains → Worker URL → Preview**, with production URL disabled. Provider token permissions may apply account-wide and should be limited to the NONNA account and essential services.

For private media migration, inventory the authorized archive against its original SHA-256 manifest before uploading. Use the corresponding private R2 storage for originals and restricted material, preserving hashes and provenance. Verify downloaded bytes against the same manifest. Publish only individually approved derivatives via the authorized media workflow. Keep the original archive and backups outside Git.

Sources: [Preview bootstrap](https://developers.cloudflare.com/workers/previews/get-started/), [Binding isolation](https://developers.cloudflare.com/workers/previews/resources/), [Preview hostnames](https://developers.cloudflare.com/workers/previews/custom-domains/).
