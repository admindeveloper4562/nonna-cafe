# Backup and recovery runbook

Document version: 0.1.0  
Updated: 2026-11-28  
Application: 0.1.0, unreleased  
Specification baseline: 0.1.0 (immutable)

## Scope and current evidence

This runbook separates local engineering evidence from staging and production recovery. The verified drill covers the disposable synthetic Miniflare D1/R2 state created by `npm run test:e2e`. It snapshots the D1 and R2 emulator databases, copies only the emulator's synthetic R2 blobs, records SHA-256 inventory, restores into a separate temporary persistence directory, checks SQLite integrity and foreign keys, compares critical table counts, queries restored D1 through Wrangler, and downloads each restored R2 object to compare bytes.

The drill does not access `.wrangler/state`, the private media directory, a Cloudflare account, production data, or remote buckets. Local snapshots are not encrypted because they are ephemeral synthetic test data. Do not use this script as a production backup procedure. Production provider backups, encryption, retention, restore duration, RPO and RTO remain unverified. The frozen proposed RPO ≤24 hours and RTO ≤4 hours are targets, not an SLA or evidence.

## Inventory and checksums

The D1 manifest records the environment binding, application version, migration count and counts for users, pages, menu items, reservations, campaigns, media metadata, analytics events, daily metrics, feedback and redemptions. The R2 inventory records each synthetic object key, byte size and content SHA-256. The evidence JSON and its own SHA-256 are written under the ignored local path `.local/evidence/phase5/local-recovery-drill.json`; no database or media bytes are committed.

Run the drill after the serial E2E harness has recreated its synthetic state:

```sh
npm run test:e2e
npm run ops:recovery:verify
```

The script uses a unique temporary directory under `.local`, removes it after verification, and refuses to use any source other than `.local/e2e-state`. A failed checksum, SQLite check, row-count comparison, Wrangler D1 query or R2 byte comparison fails the command.

## Staging and production backup procedure

Before an authorized release or migration, the recovery operator must:

1. Confirm account, environment, D1 database, R2 bucket, application SHA and schema version with a second authorized reviewer.
2. Use the provider-supported encrypted D1 backup/export and take a pre-migration backup. Store it in a restricted, separately managed destination with retention and key access controlled outside the application.
3. Inventory R2 object keys, sizes, metadata and checksums without making private originals public. Preserve object metadata, rights state, version/SHA, migration state and the release manifest.
4. Verify the manifest checksums, then restore the copy into a separate isolated environment with public reservations, media publishing, analytics delivery and notification providers disabled.
5. Verify row counts, foreign-key relationships, required object bytes, public projections, authorization boundaries and critical workflows. Record actual elapsed time, data point and evidence SHA before considering any RPO/RTO claim.
6. Obtain explicit owner and infrastructure authorization before any live restore, migration, credential access or release action. Never restore over production by default.

Do not store production exports in Git, the web root, ordinary CI artifacts or this repository's local emulator state. No scheduled backup service or production key-management integration is configured by this candidate.

## Migration recovery

- Keep migrations additive and review the exact pending migration set and target binding before execution.
- Take and verify the provider-supported pre-migration backup first. Keep the prior application artifact available.
- If a migration fails or leaves uncertain state, stop writes to the affected feature, preserve sanitized logs and migration metadata, and restore only into an isolated environment for diagnosis.
- Do not delete migration history or run destructive down-migrations. Prefer a reviewed additive corrective migration after the data impact is understood.
- Resume the affected feature only after integrity, critical relationships and the relevant workflow pass. A local drill does not authorize a remote database operation.

## Feature disable and candidate rollback

For an affected capability, first pause its entry point and stop new side effects. Use the existing environment feature flags where applicable: `RESERVATIONS_ENABLED`, `MEDIA_PUBLISHING_ENABLED` and `ANALYTICS_ENABLED`; keep outbound notification and social publishing adapters disabled unless separately approved. Verify the public or staff route shows a safe unavailable state and that unrelated pages continue to work.

For a code regression, identify the last accepted application artifact by exact version and SHA, review the impact and use the platform's authorized previous-version procedure. For local source changes, create a focused revert commit; do not reset or rewrite shared branch history. Database restoration is a separate decision because it can discard valid subsequent writes. Reconcile valid bookings and other business records before any approved data restore.

## Incident response

1. Record incident time, environment, release SHA, affected capability and request/correlation IDs. Keep customer details and secrets out of general logs.
2. Disable only the affected feature when possible; preserve service for unrelated workflows.
3. Stop risky writes, exports, media publication or external side effects. Do not send customer notifications from this runbook.
4. Preserve sanitized evidence and inventory the last known-good D1 backup, R2 object manifest and application artifact.
5. Ask the authorized owner and infrastructure operator to approve an isolated restore and impact review. Verify data and critical workflows before proposing any live recovery.
6. Record the decision, exact SHAs, recovery evidence, unresolved records and follow-up actions. Owner communication remains a human action through an approved channel.

## Remaining gates

Provider-native encrypted backups, scheduled retention, separate backup credentials, hosted restore tests, alerting, production RPO/RTO, physical iPad recovery acceptance, owner approval and production deployment remain open. Local restore evidence must not be used to claim those gates are complete.


## Cloud migration inventory

The local candidate applies the checked-in migration sequence and seven synthetic fixture files. The develop branch contains migrations 0001–0034, including RMS additions 0024–0034. Read-only staging inventory reports all 34 pending; no remote staging migration has been applied by the failed deployment jobs. The staging Preview workflow derives a staging-only D1 migration config from the validated Preview binding. It applies the checked-in schema sequence without fixtures. Use the [Cloudflare handover](../handover/PROVIDER_SETUP.md) for staging evidence and keep production migration and recovery authorization separate.
