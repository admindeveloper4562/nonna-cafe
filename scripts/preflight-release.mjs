import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const flagNames = [
  "DEV_AUTH_ENABLED", "PROTECTED_AUTH_ENABLED", "PROTECTED_CMS_ENABLED", "PROTECTED_PRIVACY_ENABLED",
  "PROTECTED_EMPLOYEE_ROSTER_ENABLED", "PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED", "PROTECTED_EMPLOYEE_PHOTO_WRITE_ENABLED", "PROTECTED_STAFF_ORDERING_ENABLED",
  "PROTECTED_SERVICE_DAYS_ENABLED", "PROTECTED_ACTUAL_GUEST_ORDERING_ENABLED", "PROTECTED_ACTUAL_KITCHEN_ENABLED",
  "PROTECTED_ACTUAL_FULFILLMENT_ENABLED", "PROTECTED_ACTUAL_TABLE_OPERATIONS_ENABLED",
  "PROTECTED_ACTUAL_RESERVATIONS_ENABLED", "PROTECTED_ACTUAL_ARRIVALS_ENABLED", "PROTECTED_ZONE_LAYOUT_ENABLED",
  "PROTECTED_ACTUAL_REPORTING_ENABLED",
  "PROTECTED_SYSTEM_NOTIFICATIONS_ENABLED",
  "PRODUCTION_AUTH_ENABLED", "PRODUCTION_OWNER_ACCESS_APPROVED",
  "PRODUCTION_OPERATION_ENABLED", "PRODUCTION_PUBLIC_CONTENT_ENABLED", "PRODUCTION_PUBLIC_CONTENT_APPROVED",
  "PRODUCTION_SECURITY_REVIEW_APPROVED",
  "PRODUCTION_RELEASE_APPROVED", "TEST_OPERATION_ENABLED", "TEST_PUBLIC_CONTENT_ENABLED", "TEST_AUTH_EMAIL_SINK_ENABLED",
  "PUBLIC_CONTENT_ENABLED", "MEDIA_PUBLISHING_ENABLED", "RESERVATIONS_ENABLED",
  "RESEND_DELIVERY_ENABLED", "RESEND_LIVE_DELIVERY_APPROVED", "AUTH_EMAIL_LIVE_ENABLED",
  "RESERVATION_EMAIL_DELIVERY_ENABLED", "SYSTEM_NOTIFICATION_DELIVERY_ENABLED", "LINE_DELIVERY_ENABLED", "LINE_LIVE_DELIVERY_APPROVED",
  "PRIVACY_POLICY_APPROVED",
];
const managedSecretNames = ["PROTECTED_OWNER_EMAIL", "RESERVATION_TOKEN_SECRET", "RESEND_API_KEY", "RESEND_REPLY_TO", "LINE_CHANNEL_ACCESS_TOKEN", "LINE_RECIPIENT_ID", "SYSTEM_NOTIFICATION_RECIPIENT"];
const managedSettingNames = ["NONNA_APPLICATION_BASE_URL"];

export function parseJsonc(source) {
  let output = "";
  let quote = false;
  let escaped = false;
  for (let index = 0; index < source.length; index++) {
    const current = source[index];
    const next = source[index + 1];
    if (quote) {
      output += current;
      if (escaped) escaped = false;
      else if (current === "\\") escaped = true;
      else if (current === '"') quote = false;
    } else if (current === '"') {
      quote = true;
      output += current;
    } else if (current === "/" && next === "/") {
      while (index < source.length && source[index] !== "\n") index++;
      output += "\n";
    } else if (current === "/" && next === "*") {
      index += 2;
      while (index < source.length && !(source[index] === "*" && source[index + 1] === "/")) {
        if (source[index] === "\n") output += "\n";
        index++;
      }
      index++;
    } else output += current;
  }
  return JSON.parse(output.replace(/,\s*([}\]])/g, "$1"));
}

export function evaluateReleasePreflight({ config, localConfig = config, stagingConfig, migrationNames, migrationFiles, artifactFiles, clientSecretBindingNames = [], applicationVersion = "0.1.0", configSha256 = null, configSource = "repository", dependencyLockSha256 = null, dependencyLockVersion = null, dependencyRootVersion = null, sourceSha = "unknown", sourceTree = "unknown", workingTreeClean = false }) {
  const issues = [];
  const production = config.env?.production;
  const vars = production?.vars ?? {};

  if (!production) issues.push("production.environment_missing");
  if (production?.name !== "nonna") issues.push("production.worker_name_mismatch");
  if (vars.APP_ENV !== "production" || vars.RESOURCE_SCOPE !== "production" || vars.DATA_PROVENANCE !== "actual") {
    issues.push("production.environment_scope_invalid");
  }
  if (vars.APP_LIFECYCLE !== "unconfigured") issues.push("production.must_start_unconfigured");
  for (const flag of flagNames) {
    if (vars[flag] !== "false") issues.push(`production.activation_default_unsafe:${flag}`);
  }
  if (!workingTreeClean) issues.push("source.working_tree_dirty");
  if (!/^[0-9a-f]{40}$/.test(sourceSha)) issues.push("source.commit_unknown");
  if (!isSha256(dependencyLockSha256)) issues.push("dependencies.lock_missing_or_unhashed");
  if (!Number.isSafeInteger(dependencyLockVersion) || dependencyLockVersion < 1) issues.push("dependencies.lock_version_invalid");
  if (dependencyRootVersion !== applicationVersion) issues.push("dependencies.root_version_mismatch");

  const productionDatabases = production?.d1_databases ?? [];
  const localDatabases = [...(localConfig.d1_databases ?? []), ...(localConfig.env?.staging?.d1_databases ?? []), ...(stagingConfig?.previews?.d1_databases ?? [])];
  const db = productionDatabases.find((binding) => binding.binding === "DB");
  if (!db?.database_name || !isCloudflareId(db.database_id)) issues.push("production.binding_database_missing_or_invalid");
  else if (localDatabases.some((binding) => binding.database_name === db.database_name || binding.database_id === db.database_id)) {
    issues.push("production.binding_database_not_isolated");
  }

  const productionBuckets = production?.r2_buckets ?? [];
  const localBuckets = [...(localConfig.r2_buckets ?? []), ...(localConfig.env?.staging?.r2_buckets ?? []), ...(stagingConfig?.previews?.r2_buckets ?? [])];
  for (const bindingName of ["MEDIA", "PRIVATE_MEDIA", "BACKUPS"]) {
    const bucket = productionBuckets.find((binding) => binding.binding === bindingName);
    if (!bucket?.bucket_name) issues.push(`production.binding_missing:${bindingName}`);
    else if (localBuckets.some((binding) => binding.bucket_name === bucket.bucket_name)) issues.push(`production.binding_not_isolated:${bindingName}`);
  }
  if (new Set(productionBuckets.map(({ binding }) => binding)).size !== productionBuckets.length) issues.push("production.binding_duplicate");
  const requiredProductionBuckets = ["MEDIA", "PRIVATE_MEDIA", "BACKUPS"]
    .map((bindingName) => productionBuckets.find((binding) => binding.binding === bindingName)?.bucket_name)
    .filter((name) => typeof name === "string" && name.length > 0);
  if (new Set(requiredProductionBuckets).size !== requiredProductionBuckets.length) {
    issues.push("production.storage_buckets_not_separate");
  }

  const orderedMigrations = [...migrationNames].sort();
  const unique = new Set(orderedMigrations);
  if (unique.size !== orderedMigrations.length) issues.push("migrations.duplicate_number");
  for (let index = 0; index < orderedMigrations.length; index++) {
    const expected = String(index + 1).padStart(4, "0");
    if (!orderedMigrations[index]?.startsWith(`${expected}_`)) {
      issues.push("migrations.sequence_not_contiguous");
      break;
    }
  }
  if (orderedMigrations.length === 0) issues.push("migrations.inventory_missing");
  const migrationInventory = [...(migrationFiles ?? [])]
    .map((file) => ({ ...file, path: file.path.replaceAll("\\", "/") }))
    .sort((left, right) => left.path.localeCompare(right.path));
  const migrationFileNames = migrationInventory.map((file) => file.path.split("/").at(-1));
  if (migrationFileNames.length !== orderedMigrations.length
    || migrationFileNames.some((name, index) => name !== orderedMigrations[index])) issues.push("migrations.inventory_mismatch");
  if (migrationInventory.some((file) => !isSha256(file.sha256) || !Number.isSafeInteger(file.bytes) || file.bytes <= 0)) {
    issues.push("migrations.file_unhashed_or_empty");
  }

  const files = [...artifactFiles].map((artifact) => typeof artifact === "string"
    ? { path: artifact, sha256: null, bytes: null }
    : artifact)
    // The manifest is generated from this inventory and cannot attest itself.
    .filter((artifact) => artifact.path !== "candidate-manifest.json")
    .sort((left, right) => left.path.localeCompare(right.path));
  if (!files.some((file) => ["client/index.html", "index.html"].includes(file.path) && isSha256(file.sha256))) issues.push("artifact.frontend_missing_or_unhashed");
  if (!files.some((file) => /(?:^|\/)(?:_worker\.js\/index|worker\/index|_worker|worker)\.(?:js|mjs)$/.test(file.path) && isSha256(file.sha256))) {
    issues.push("artifact.worker_missing_or_unhashed");
  }
  if (clientSecretBindingNames.length) issues.push("artifact.client_secret_binding_exposed");

  const manifest = {
    schemaVersion: 1,
    candidate: { sourceSha, sourceTree, applicationVersion, configSource, configSha256 },
    target: { worker: production?.name ?? null, lifecycle: vars.APP_LIFECYCLE ?? null, dataProvenance: vars.DATA_PROVENANCE ?? null },
    migrations: { count: orderedMigrations.length, files: migrationInventory,
      sha256: sha256(JSON.stringify(migrationInventory)) },
    artifacts: files,
    clientCredentialExposure: { checked: true, detectedBindings: [...new Set(clientSecretBindingNames)].sort() },
    managedRuntimeConfiguration: { secretNames: managedSecretNames, settingNames: managedSettingNames, valuesIncluded: false, externalVerification: "required" },
    dependencies: { lockfile: "package-lock.json", lockfileVersion: dependencyLockVersion, rootVersion: dependencyRootVersion, lockfileSha256: dependencyLockSha256 },
    status: issues.length === 0 ? "ready_for_owner_review" : "blocked",
    releaseQualified: false,
    productionDeploymentAuthorized: false,
    deploymentPerformed: false,
    issues: [...new Set(issues)],
  };
  return { ...manifest, candidateManifestSha256: sha256(JSON.stringify(manifest)) };
}

function isCloudflareId(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function isSha256(value) { return typeof value === "string" && /^[0-9a-f]{64}$/.test(value); }
function sha256(value) { return createHash("sha256").update(value).digest("hex"); }

function listFiles(directory, distRoot = directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return listFiles(path, distRoot);
    const bytes = readFileSync(path);
    return [{ path: relative(distRoot, path).replaceAll("\\", "/"), bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }];
  });
}

export function findClientSecretBindings(directory) {
  if (!existsSync(directory)) return [];
  const names = ["PROTECTED_OWNER_EMAIL", "RESERVATION_TOKEN_SECRET", "RESEND_API_KEY", "RESEND_REPLY_TO",
    "LINE_CHANNEL_ACCESS_TOKEN", "SYSTEM_NOTIFICATION_RECIPIENT"];
  const exposed = new Set();
  const visit = (path) => {
    for (const name of readdirSync(path)) {
      const child = join(path, name);
      if (statSync(child).isDirectory()) { visit(child); continue; }
      const relativePath = relative(directory, child).replaceAll("\\", "/");
      if (relativePath === "candidate-manifest.json"
        || !/\.(?:html|js|mjs|json|css|map)$/i.test(relativePath)
        || /(?:^|\/)(?:_worker|worker)(?:\/|\.)/.test(relativePath)) continue;
      const source = readFileSync(child, "utf8");
      for (const binding of names) if (source.includes(binding)) exposed.add(binding);
    }
  };
  visit(directory);
  return [...exposed];
}

function run() {
  const projectConfigText = readFileSync(join(root, "wrangler.jsonc"), "utf8");
  const localConfig = parseJsonc(projectConfigText);
  const externalConfigPath = process.env.NONNA_PRODUCTION_CONFIG_PATH;
  const configText = externalConfigPath ? readFileSync(resolve(root, externalConfigPath), "utf8") : projectConfigText;
  const config = externalConfigPath ? parseJsonc(configText) : localConfig;
  const stagingConfig = JSON.parse(readFileSync(join(root, "wrangler.staging-preview.json"), "utf8"));
  const migrationNames = readdirSync(join(root, "migrations")).filter((name) => /^\d{4}_.+\.sql$/.test(name));
  const migrationFiles = migrationNames.map((name) => {
    const bytes = readFileSync(join(root, "migrations", name));
    return { path: `migrations/${name}`, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
  });
  const artifactFiles = listFiles(join(root, "dist"));
  const clientSecretBindingNames = findClientSecretBindings(join(root, "dist"));
  const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const sourceSha = git(["rev-parse", "HEAD"]);
  const sourceTree = git(["rev-parse", "HEAD^{tree}"]);
  const workingTreeClean = git(["status", "--porcelain"]) === "";
  const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const packageLock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  const result = evaluateReleasePreflight({
    config, stagingConfig, migrationNames, migrationFiles, artifactFiles, clientSecretBindingNames,
    localConfig,
    applicationVersion: packageJson.version,
    configSha256: sha256(JSON.stringify({ production: sha256(configText), staging: sha256(JSON.stringify(stagingConfig)), local: sha256(projectConfigText) })),
    configSource: externalConfigPath ? "external" : "repository",
    dependencyLockSha256: sha256(readFileSync(join(root, "package-lock.json"))),
    dependencyLockVersion: packageLock.lockfileVersion,
    dependencyRootVersion: packageLock.packages?.[""]?.version ?? null,
    sourceSha,
    sourceTree,
    workingTreeClean,
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  const manifestPath = process.env.NONNA_CANDIDATE_MANIFEST_PATH;
  if (manifestPath) writeFileSync(resolve(manifestPath), `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 });
  if (result.status !== "ready_for_owner_review") process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run();
