// Invoked only after the existing staging merge/provenance qualification.
// Keep credentials out of subprocess arguments, output, build inputs and summaries.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { ownerEmailRolloutBindings, ownerEmailRolloutKeys, ownerEmailTables } from "./staging-owner-email-rollout.mjs";

const secret = process.env.STAGING_PREVIEW_ACCESS_SECRET;
delete process.env.STAGING_PREVIEW_ACCESS_SECRET;
const ownerMfaRollout = process.env.OWNER_MFA_ROLLOUT || "false";
const ownerKey = process.env.STAGING_OWNER_MFA_KEY;
const ownerAddress = process.env.STAGING_OWNER_EMAIL;
const ownerApproval = process.env.STAGING_OWNER_ENROLLMENT_APPROVAL;
const emailInputs = Object.fromEntries(ownerEmailRolloutKeys.map((key) => [key, process.env[key]]));
for (const name of ["OWNER_MFA_ROLLOUT", "STAGING_OWNER_MFA_KEY", "STAGING_OWNER_EMAIL",
  "STAGING_OWNER_ENROLLMENT_APPROVAL", ...ownerEmailRolloutKeys]) delete process.env[name];

const aliasHost = "staging-nonna.admin-developer4562.workers.dev";
const appConfig = ".local/staging-preview-app.generated.json";
const smokeConfig = "wrangler.staging-preview.json";
const migrationConfig = ".nonna-staging-d1.generated.json";
const wrangler = "./node_modules/.bin/wrangler";
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const gitSha = /^[a-f0-9]{40}$/;
let temporary;
let phase = "local preflight";
let previewAttempted = false;
let childEnv;
let verificationProbe = "not-started";

function requireCondition(condition) {
  // Do not include potentially secret-bearing configuration or response values.
  if (!condition) throw new Error("Preview verification failed");
}

function command(executable, args, env = childEnv) {
  const result = spawnSync(executable, args, {
    env, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8",
    timeout: 600_000, maxBuffer: 8 * 1024 * 1024,
  });
  requireCondition(result.status === 0 && !result.error);
  return result.stdout;
}

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

async function deployPreview(config, options, purpose) {
  const output = join(temporary, `wrangler-${purpose}.jsonl`);
  command(wrangler, ["preview", "--name", "staging", "--worker-name", "nonna",
    "--ignore-base-config", "--config", config, ...options, "--json"],
    { ...childEnv, WRANGLER_OUTPUT_FILE_PATH: output });
  const records = (await readFile(output, "utf8")).trim().split("\n").map((line) => JSON.parse(line));
  const previews = records.filter((record) => record?.type === "preview" && record.version === 1);
  requireCondition(previews.length === 1);
  return previewUrls(previews[0]);
}

function previewUrls(result) {
  const id = result.deployment_id;
  requireCondition(result.worker_name === "nonna" && result.preview_name === "staging"
    && typeof id === "string"
    && /^[a-f0-9]{8}(?:-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})?$/.test(id));
  const alias = new URL(result.preview_urls[0]);
  const immutable = new URL(result.deployment_urls[0]);
  for (const url of [alias, immutable]) {
    requireCondition(url.protocol === "https:" && !url.username && !url.password && !url.port
      && url.pathname === "/" && !url.search && !url.hash);
  }
  requireCondition(alias.hostname === aliasHost);
  // Cloudflare addresses immutable Preview deployments by the first eight ID digits.
  requireCondition(immutable.hostname === `${id.slice(0, 8)}-nonna.admin-developer4562.workers.dev`);
  return { id, alias: alias.origin, immutable: immutable.origin };
}

function checkPrivate(response) {
  const cache = (response.headers.get("cache-control") ?? "").toLowerCase().split(",").map((value) => value.trim());
  requireCondition(cache.includes("private") && cache.includes("no-store"));
  requireCondition(!["HIT", "STALE", "UPDATING", "REVALIDATED"].includes((response.headers.get("cf-cache-status") ?? "").toUpperCase()));
}

async function request(origin, path, authorization) {
  // Never follow a redirect with credentials, never print responses or headers.
  return fetch(`${origin}${path}`, {
    method: "GET", redirect: "error", signal: AbortSignal.timeout(20_000),
    headers: authorization ? { Authorization: authorization } : {},
  });
}

async function checkHealth(origin, privateMode) {
  const response = await request(origin, "/healthz");
  requireCondition(response.status === 200 && isDeepStrictEqual(await response.json(), { status: "ok" }));
  if (privateMode) checkPrivate(response);
}

async function checkAnonymous(origin, paths) {
  for (const path of paths) {
    const response = await request(origin, path);
    requireCondition(response.status === 401 && /^Basic\s+realm="NONNA staging Preview"/i.test(response.headers.get("www-authenticate") ?? ""));
    checkPrivate(response);
    await response.body?.cancel();
  }
}

async function checkPrivatePreview(urls, indexHash, assetPath, assetHash, markerPath, markerHash) {
  const authorization = `Basic ${Buffer.from(`preview:${secret}`, "utf8").toString("base64")}`;
  const website = process.env.PREVIEW_WEBSITE_ENABLED === "true";
  const paths = ["/", "/admin/", "/staff/", assetPath, markerPath, "/api/v1/auth/session", "/api/v1/public/menu?locale=th-TH"];
  for (const [hostKind, origin] of [["immutable", urls.immutable], ["alias", urls.alias]]) {
    verificationProbe = `${hostKind}:health`;
    await checkHealth(origin, true);
    verificationProbe = `${hostKind}:anonymous`;
    await checkAnonymous(origin, paths);
    verificationProbe = `${hostKind}:website`;
    const root = await request(origin, "/", authorization);
    const rootHtml = await root.text();
    requireCondition(root.status === 200 && (website
      ? rootHtml.includes('<meta name="nonna-staging-website" content="read-only">') && rootHtml.includes(assetPath)
      : rootHtml.includes("The website is being prepared.")));
    checkPrivate(root);
    if (website) {
      verificationProbe = `${hostKind}:menu-projection`;
      const menu = await request(origin, "/api/v1/public/menu?locale=th-TH", authorization);
      requireCondition(menu.status === 200);
      checkPrivate(menu);
      const projection = await menu.json();
      requireCondition(projection.locale === "th-TH" && projection.syntheticContent === false
        && Array.isArray(projection.items) && projection.items.every((item) => item.synthetic === false && item.orderable === false));
    }
    for (const [kind, path, expected] of [["admin-shell", "/admin/", indexHash], ["client-asset", assetPath, assetHash], ["candidate-marker", markerPath, markerHash]]) {
      verificationProbe = `${hostKind}:${kind}`;
      const response = await request(origin, path, authorization);
      requireCondition(response.status === 200);
      checkPrivate(response);
      requireCondition(sha256(Buffer.from(await response.arrayBuffer())) === expected);
    }
    // Passing the outer wall does not sign the visitor into the application.
    verificationProbe = `${hostKind}:anonymous-app-session`;
    const session = await request(origin, "/api/v1/auth/session", authorization);
    requireCondition(session.status === 401 && !session.headers.has("www-authenticate"));
    checkPrivate(session);
    await session.body?.cancel();
    // Repeat ordinary anonymous requests after authenticated responses to detect
    // accidental caching of a protected document, asset or API response.
    verificationProbe = `${hostKind}:anonymous-after-auth`;
    await checkAnonymous(origin, paths);
  }
}

async function retryVerification(operation) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try { await operation(); return; }
    catch {
      if (attempt === 4) throw new Error("Preview verification failed");
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

async function restoreSmoke() {
  const urls = await deployPreview(smokeConfig, [], "smoke");
  await retryVerification(async () => {
    for (const origin of [urls.immutable, urls.alias]) {
      await checkHealth(origin, false);
      for (const path of ["/", "/admin/", "/staff/", "/api/v1/auth", "/api/v1/admin"]) {
        const response = await request(origin, path);
        requireCondition(response.status === 404);
        await response.body?.cancel();
      }
    }
  });
  console.log("Health-only staging alias restored and verified; prior immutable deployments require separate review.");
}

try {
  requireCondition(process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_REF === "refs/heads/develop"
    && process.env.PRIVATE_PREVIEW_ENABLED === "true"
    && typeof secret === "string" && secret.length === 64 && /^[a-f0-9]{64}$/.test(secret)
    && Boolean(process.env.CLOUDFLARE_API_TOKEN?.trim()) && Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim())
    && Boolean(process.env.RUNNER_TEMP) && Boolean(process.env.GITHUB_STEP_SUMMARY));
  const profile = process.env.PREVIEW_PROFILE;
  requireCondition(profile === "gate-only" || profile === "owner-workspace");
  requireCondition(ownerMfaRollout === "false" || ownerMfaRollout === "true");
  const ownerBindings = {};
  if (ownerMfaRollout === "true") {
    requireCondition(profile === "owner-workspace" && process.env.PREVIEW_WEBSITE_ENABLED === "true");
    requireCondition(typeof ownerAddress === "string" && ownerAddress === ownerAddress.trim().toLowerCase()
      && ownerAddress.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(ownerAddress));
    requireCondition(typeof ownerKey === "string" && /^[a-f0-9]{64}$/.test(ownerKey) && ownerKey !== secret);
    ownerBindings.PROTECTED_OWNER_EMAIL = ownerAddress;
    ownerBindings.STAGING_OWNER_MFA_KEY = ownerKey;
    if (ownerApproval) {
      requireCondition(ownerApproval.length <= 2048);
      const proof = JSON.parse(ownerApproval);
      requireCondition(proof && Object.keys(proof).sort().join(",") ===
        "deliveryApproved,deliveryConfirmed,email,expiresAt,issuedAt,origin,tokenHash"
        && proof.deliveryApproved === true && proof.deliveryConfirmed === true
        && proof.email === ownerAddress && proof.origin === `https://${aliasHost}`
        && typeof proof.tokenHash === "string" && /^[a-f0-9]{64}$/.test(proof.tokenHash)
        && proof.tokenHash !== sha256(secret) && proof.tokenHash !== sha256(ownerKey));
      const issued = Date.parse(proof.issuedAt);
      const expires = Date.parse(proof.expiresAt);
      requireCondition(Number.isFinite(issued) && Number.isFinite(expires)
        && new Date(issued).toISOString() === proof.issuedAt && new Date(expires).toISOString() === proof.expiresAt
        && issued <= Date.now() && expires > Date.now() && expires - issued <= 900_000 && expires > issued);
      ownerBindings.STAGING_OWNER_ENROLLMENT_APPROVAL = ownerApproval;
    }
  }

  const emailBindings = ownerEmailRolloutBindings(emailInputs, {
    profile, ownerMfaRollout, website: process.env.PREVIEW_WEBSITE_ENABLED, ownerAddress,
    wallKey: secret, ownerKey, origin: `https://${aliasHost}`, legacyApproval: ownerApproval,
  });
  Object.assign(ownerBindings, emailBindings);

  temporary = await mkdtemp(join(process.env.RUNNER_TEMP, "nonna-private-preview-"));
  // Wrangler diagnostics are private scratch data, never copied to Actions logs.
  childEnv = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false",
    XDG_CONFIG_HOME: temporary, WRANGLER_LOG_PATH: join(temporary, "wrangler.log") };
  for (const key of ["NODE_DEBUG", "DEBUG", "WRANGLER_LOG", "WRANGLER_OUTPUT_FILE_PATH", "WRANGLER_OUTPUT_FILE_DIRECTORY", "CLOUDFLARE_ENV"]) delete childEnv[key];
  const localEnv = { ...childEnv };
  delete localEnv.CLOUDFLARE_API_TOKEN;
  delete localEnv.CLOUDFLARE_ACCOUNT_ID;
  const commit = command("git", ["rev-parse", "HEAD"], localEnv).trim();
  const tree = command("git", ["rev-parse", "HEAD^{tree}"], localEnv).trim();
  requireCondition(gitSha.test(commit) && gitSha.test(tree) && commit === process.env.GITHUB_SHA);
  command("git", ["diff", "--quiet", "HEAD", "--"], localEnv);
  requireCondition((await readJson("node_modules/wrangler/package.json")).version === "4.168.0");
  const help = command(wrangler, ["preview", "--help"], localEnv);
  for (const flag of ["--secrets-file", "--ignore-base-config", "--name", "--worker-name", "--message", "--json"]) requireCondition(help.includes(flag));
  command(process.execPath, ["scripts/staging-preview-config.mjs"], localEnv);
  command(process.execPath, ["scripts/staging-preview-app-config.mjs", "--check",
    ...(profile === "owner-workspace" ? ["--owner-workspace"] : []),
    ...(process.env.PREVIEW_WEBSITE_ENABLED === "true" ? ["--website"] : [])], localEnv);
  const smoke = await readJson(smokeConfig);
  requireCondition(isDeepStrictEqual(await readJson(migrationConfig), {
    compatibility_date: smoke.compatibility_date, d1_databases: smoke.previews.d1_databases,
  }));
  const index = await readFile("dist/client/index.html");
  const assetPath = index.toString("utf8").match(/<script\b[^>]*\bsrc="(\/assets\/[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8,}\.js)"/i)?.[1];
  requireCondition(Boolean(assetPath));
  const indexHash = sha256(index);
  const assetHash = sha256(await readFile(`dist/client${assetPath}`));
  // Candidate-specific evidence is a gated static artifact, not application data.
  const markerPath = `/assets/nonna-preview-candidate-${commit}.json`;
  const marker = JSON.stringify({ commit, tree, indexHash, assetPath, assetHash });
  await writeFile(`dist/client${markerPath}`, marker, { flag: "wx", mode: 0o644 });
  const secretsPath = join(temporary, "secrets.json");
  await writeFile(secretsPath, JSON.stringify({ STAGING_PREVIEW_ACCESS_SECRET: secret, ...ownerBindings }), { flag: "wx", mode: 0o600 });
  console.log("Private staging preflight passed; exact source and isolated configuration verified.");

  phase = "staging migrations";
  command(wrangler, ["d1", "migrations", "apply", "nonna-db-staging", "--remote", "--force", "--config", migrationConfig]);
  if (ownerMfaRollout === "true") {
    phase = "staging owner schema preflight";
    // No DDL is applied here. Check only the pinned isolated binding, after
    // normal staging migrations and before changing the named deployment.
    const schema = JSON.parse(command(wrangler, ["d1", "execute", "nonna-db-staging", "--remote",
      "--config", migrationConfig, "--json", "--command",
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('staging_owner_mfa','staging_owner_mfa_recovery','staging_owner_mfa_sessions') ORDER BY name"]));
    requireCondition(Array.isArray(schema) && schema.length === 1 && schema[0]?.success === true
      && isDeepStrictEqual(schema[0].results?.map((row) => row.name),
        ["staging_owner_mfa", "staging_owner_mfa_recovery", "staging_owner_mfa_sessions"]));
  }
  if (emailBindings.STAGING_OWNER_EMAIL_ENABLED === "true") {
    phase = "staging owner email schema preflight";
    const names = ownerEmailTables.map((name) => `'${name}'`).join(",");
    const schema = JSON.parse(command(wrangler, ["d1", "execute", "nonna-db-staging", "--remote",
      "--config", migrationConfig, "--json", "--command",
      `SELECT name FROM sqlite_master WHERE type='table' AND name IN (${names}) ORDER BY name`]));
    requireCondition(Array.isArray(schema) && schema.length === 1 && schema[0]?.success === true
      && isDeepStrictEqual(schema[0].results?.map((row) => row.name), ownerEmailTables));
  }
  phase = "private Preview deployment";
  previewAttempted = true;
  const urls = await deployPreview(appConfig, ["--secrets-file", secretsPath,
    "--message", `NONNA private staging ${commit} tree ${tree}`], "private");
  await rm(secretsPath, { force: true });
  phase = "private Preview verification";
  await retryVerification(() => checkPrivatePreview(urls, indexHash, assetPath, assetHash, markerPath, sha256(marker)));
  if (emailBindings.STAGING_OWNER_EMAIL_ENABLED === "true") {
    // The strict empty-object parser rejects this sentinel before enrollment
    // runs. Check the real named host without sending a code or using a password.
    phase = "staging owner email route verification";
    await retryVerification(async () => {
      const response = await fetch(`${urls.alias}/api/v1/auth/protected/owner/email-code/enrollment/request`, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
        headers: { Authorization: `Basic ${Buffer.from(`preview:${secret}`, "utf8").toString("base64")}`,
          Origin: urls.alias, "Content-Type": "application/json", "Cache-Control": "no-store" },
        body: JSON.stringify({ validationProbe: true }),
      });
      try { requireCondition(response.status === 422); checkPrivate(response); }
      finally { await response.body?.cancel(); }
    });
    console.log("Staging owner email route reached validation without sending a code.");
    verificationProbe = "webkit:launch";
    const { webkit } = await import("playwright");
    const browser = await webkit.launch();
    try {
      // Hosted WebKit did not negotiate the Basic challenge on navigation.
      // Attach the same approved wall credential preemptively to just the two
      // exact browser probe requests; never forward it across a redirect.
      const page = await browser.newPage({ serviceWorkers: "block" });
      const enrollmentPath = "/api/v1/auth/protected/owner/email-code/enrollment/request";
      const wallAuthorization = `Basic ${Buffer.from(`preview:${secret}`, "utf8").toString("base64")}`;
      await page.route("**/*", async (route) => {
        const request = route.request();
        const target = new URL(request.url());
        const admin = request.method() === "GET" && target.pathname === "/admin/";
        const validation = request.method() === "POST" && target.pathname === enrollmentPath
          && request.postData() === JSON.stringify({ validationProbe: true });
        if (target.origin !== urls.alias || target.search || !(admin || validation)) return route.abort();
        const headers = await request.allHeaders();
        // Observe the browser's Origin, never synthesize it for this check.
        if (validation && headers.origin !== urls.alias) {
          return route.fulfill({ status: 428, body: "Browser origin missing or different" });
        }
        try {
          const response = await route.fetch({ headers: { ...headers, authorization: wallAuthorization }, maxRedirects: 0, timeout: 10_000 });
          try {
            if (response.status() >= 300 && response.status() < 400) return route.abort();
            await route.fulfill({ response });
          } finally { await response.dispose(); }
        } catch { await route.abort().catch(() => {}); }
      });
      verificationProbe = "webkit:protected-admin-navigation";
      const shell = await page.goto(`${urls.alias}/admin/`, { waitUntil: "domcontentloaded", timeout: 15_000 });
      verificationProbe = `webkit:protected-admin-status-${shell?.status() ?? 0}`;
      requireCondition(shell?.status() === 200 && new URL(page.url()).origin === urls.alias
        && (await shell.headerValue("Referrer-Policy")) === "strict-origin");
      verificationProbe = "webkit:email-validation-request";
      const status = await page.evaluate(async () => (await fetch("/api/v1/auth/protected/owner/email-code/enrollment/request", {
        method: "POST", mode: "same-origin", redirect: "error", credentials: "same-origin", cache: "no-store",
        referrerPolicy: "origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ validationProbe: true }), signal: AbortSignal.timeout(10_000),
      })).status);
      verificationProbe = `webkit:email-validation-status-${status}`;
      requireCondition(status === 422);
    } finally { await browser.close(); }
    console.log("WebKit verified the real private staging email-code route without sending a code.");
  }
  phase = "private Preview evidence";
  await appendFile(process.env.GITHUB_STEP_SUMMARY, [
    "### NONNA private staging Preview verified", `Commit: \`${commit}\``, `Tree: \`${tree}\``,
    `Profile: ${profile}`, `Read-only website: ${process.env.PREVIEW_WEBSITE_ENABLED === "true"}`, `Preview: ${urls.alias}`, `Immutable: ${urls.immutable}`, `Deployment: \`${urls.id}\``,
    `Client index SHA-256: \`${indexHash}\``, `Built asset: \`${assetPath}\` (SHA-256 \`${assetHash}\`)`,
    "Both hosts passed anonymous and authorized read-only probes. Owner identity and business activation are not established by this check.", "",
  ].join("\n\n"));
  console.log("Private staging Preview verified on immutable and named hosts.");
} catch {
  console.error(`Private staging failed during ${phase}; no private rollout success is asserted.`);
  if (phase === "private Preview verification" || phase === "staging owner email route verification") {
    console.error(`Staging verification checkpoint: ${verificationProbe}`);
  }
  if (previewAttempted && phase !== "staging owner email route verification") {
    try { await restoreSmoke(); }
    catch { console.error("Smoke restoration could not be verified. Operator containment is required."); }
  }
  process.exitCode = 1;
} finally {
  if (temporary) {
    try { await rm(temporary, { recursive: true, force: true }); }
    catch { console.error("Private runner scratch cleanup failed."); process.exitCode = 1; }
  }
}
