import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const config = JSON.parse(await readFile("wrangler.staging-preview.json", "utf8"));
assert.deepEqual(Object.keys(config).sort(), [
  "compatibility_date", "main", "name", "preview_urls", "previews", "workers_dev",
]);
assert.equal(config.name, "nonna");
assert.equal(config.main, "./src/staging-smoke-worker.ts");
assert.equal(config.workers_dev, false);
assert.equal(config.preview_urls, true);
const preview = config.previews;
assert.deepEqual(Object.keys(preview).sort(), ["d1_databases", "r2_buckets"]);
assert.deepEqual(preview.d1_databases, [{
  binding: "DB",
  database_name: "nonna-db-staging",
  database_id: "12ef234d-3e41-456b-985a-3ca1be002817",
  migrations_dir: "migrations",
}]);
assert.deepEqual(preview.r2_buckets, [
  { binding: "MEDIA", bucket_name: "nonna-media-staging" },
  { binding: "PRIVATE_MEDIA", bucket_name: "nonna-private-staging" },
  { binding: "BACKUPS", bucket_name: "nonna-backup-staging" },
]);

const migrationConfig = process.argv[2];
if (migrationConfig) {
  await writeFile(migrationConfig, JSON.stringify({
    compatibility_date: config.compatibility_date,
    d1_databases: preview.d1_databases,
  }), { flag: "wx", mode: 0o600 });
}
console.log("Verified staging-only Preview and migration bindings.");
