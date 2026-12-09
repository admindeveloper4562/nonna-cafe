import { randomBytes, createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import preview from "../../src/staging-preview-worker";
import app from "../../src/worker";
import { stagingOwnerOrigin } from "../../src/runtime/staging-owner-enrollment";
import { totpAt } from "../../src/runtime/staging-owner-mfa";

const databases: DatabaseSync[] = [];
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
class Statement {
  constructor(private readonly database: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new Statement(this.database, this.sql, values); }
  async first<T>() { return (this.database.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.database.prepare(this.sql).all(...this.values) as T[], success: true }; }
  async run() {
    const result = this.database.prepare(this.sql).run(...this.values);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
  }
}

function fixture() {
  // No remote resources, mailboxes or real credentials are involved.
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON");
  const directory = resolve(process.cwd(), "migrations");
  for (const name of readdirSync(directory).filter((name) => /^\d{4}_.+\.sql$/.test(name)).sort()) {
    sqlite.exec(readFileSync(resolve(directory, name), "utf8"));
  }
  const db = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    async batch(statements: Statement[]) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) { sqlite.exec("ROLLBACK"); throw error; }
    },
  };
  sqlite.exec(readFileSync(resolve(process.cwd(), "scripts/staging-owner-mfa-schema.sql"), "utf8"));
  const mfaKey = randomBytes(32).toString("hex");
  const wallSecret = randomBytes(32).toString("hex");
  const code = randomBytes(32).toString("hex");
  const password = randomBytes(24).toString("hex");
  const now = Date.now();
  const stagingOwnerEmail = "owner@example.test";
  const approval = { email: stagingOwnerEmail, origin: stagingOwnerOrigin,
    issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + 15 * 60_000).toISOString(),
    tokenHash: hash(code), deliveryApproved: true, deliveryConfirmed: true };
  const bucket = { list: async () => ({ objects: [] }) };
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_CMS_ENABLED: "true",
    PROTECTED_OWNER_EMAIL: stagingOwnerEmail, STAGING_PREVIEW_ACCESS_SECRET: wallSecret, STAGING_OWNER_ENROLLMENT_APPROVAL: JSON.stringify(approval), STAGING_OWNER_MFA_KEY: mfaKey,
    DB: db, MEDIA: bucket, PRIVATE_MEDIA: bucket, BACKUPS: bucket,
    ASSETS: { fetch: async () => new Response("fixture client") },
  } as unknown as Parameters<typeof preview.fetch>[1] & { STAGING_OWNER_ENROLLMENT_APPROVAL?: string; STAGING_OWNER_MFA_KEY?: string };
  const auth = `Basic ${btoa(`preview:${wallSecret}`)}`;
  function request(path: string, body?: unknown, extraHeaders: Record<string, string> = {}, origin = stagingOwnerOrigin) {
    return new Request(`${origin}/api/v1/auth${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: auth, ...(body === undefined ? {} : { Origin: origin, "Content-Type": "application/json" }), ...extraHeaders },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  const call = (path: string, body?: unknown, extraHeaders?: Record<string, string>) => preview.fetch(request(path, body, extraHeaders), env);
  const countOwners = () => sqlite.prepare("SELECT count(*) AS count FROM users WHERE role = 'owner'").get();
  return { sqlite, env, approval, stagingOwnerEmail, code, wallSecret, mfaKey, password, request, call, countOwners };
}

afterEach(() => { vi.useRealTimers(); for (const db of databases.splice(0)) db.close(); });

function decodeBase32(value: string): Uint8Array<ArrayBuffer> {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const result: number[] = [];
  let buffer = 0, bits = 0;
  for (const char of value) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error("Invalid test seed");
    buffer = (buffer << 5) | index; bits += 5;
    if (bits >= 8) { bits -= 8; result.push((buffer >>> bits) & 255); }
  }
  return Uint8Array.from(result);
}

it("matches the RFC 6238 SHA-1 reference vector truncated to six digits", async () => {
  const secret = new TextEncoder().encode("12345678901234567890");
  expect(await totpAt(secret, 1)).toBe("287082");
});

it("requires outer authentication and independent, current approval on the stable staging origin", async () => {
  const { env, approval, request, countOwners } = fixture();
  const path = "/protected/owner/bootstrap/request";
  expect((await preview.fetch(new Request(stagingOwnerOrigin + "/api/v1/auth" + path, { method: "POST" }), env)).status).toBe(401);
  for (const invalid of [undefined, JSON.stringify({ ...approval, deliveryApproved: false }),
    JSON.stringify({ ...approval, deliveryConfirmed: false }), JSON.stringify({ ...approval, email: "unapproved@example.test" }),
    JSON.stringify({ ...approval, expiresAt: approval.issuedAt })]) {
    expect((await preview.fetch(request(path, {}), { ...env, STAGING_OWNER_ENROLLMENT_APPROVAL: invalid })).status).toBe(404);
  }
  expect((await preview.fetch(request(path, {}, {}, "https://abcd1234-nonna.admin-developer4562.workers.dev"), env)).status).toBe(404);
  expect((await preview.fetch(request(path, {}, { Origin: "https://other.example.test" }), env)).status).toBe(404);
  expect((await preview.fetch(request(path, {}), { ...env, STAGING_OWNER_MFA_KEY: undefined })).status).toBe(404);
  expect((await preview.fetch(request(path, {}), { ...env, STAGING_OWNER_MFA_KEY: env.STAGING_PREVIEW_ACCESS_SECRET })).status).toBe(404);
  expect(countOwners()).toEqual({ count: 0 });
});

it("enrolls the single approved owner with a verified factor and requires ongoing MFA for every owner session", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const { stagingOwnerEmail, sqlite, env, code, wallSecret, password, request, call, countOwners } = fixture();
  const complete = "/protected/owner/bootstrap/complete";
  const prepare = "/protected/owner/bootstrap/prepare";
  expect((await call("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect((await call("/protected/owner/bootstrap/request", {})).status).toBe(202);
  expect(countOwners()).toEqual({ count: 1 });
  expect(sqlite.prepare("SELECT count(*) AS count FROM protected_auth_identities").get()).toEqual({ count: 0 });
  expect(sqlite.prepare("SELECT count(*) AS count FROM auth_email_tokens").get()).toEqual({ count: 1 });
  const stored = sqlite.prepare("SELECT token_hash AS tokenHash, delivery_status AS status, delivery_attempt_count AS attempts, provider_request_id AS provider FROM auth_email_tokens").get();
  expect(stored?.tokenHash === hash(code)).toBe(true);
  expect(stored).toMatchObject({ status: "delivered", attempts: 0, provider: null });
  expect((await call("/session")).status).toBe(401);
  const body = { token: code, password, passwordConfirmation: password };
  expect((await call(complete, body)).status).toBe(410);
  expect((await app.fetch(request(complete, { ...body, totp: "000000" }), env)).status).toBe(410);
  const pending = await call(prepare, { token: code });
  expect(pending.status).toBe(200);
  expect(pending.headers.get("cache-control")).toContain("no-store");
  const seed = await pending.json() as { secret: string; algorithm: string; digits: number; period: number };
  expect({ algorithm: seed.algorithm, digits: seed.digits, period: seed.period }).toEqual({ algorithm: "SHA1", digits: 6, period: 30 });
  const secret = decodeBase32(seed.secret);
  expect(secret.length).toBe(20);
  const factor = sqlite.prepare("SELECT ciphertext_hex AS ciphertext, nonce_hex AS nonce, verified_at AS verified FROM staging_owner_mfa").get();
  expect(typeof factor?.ciphertext === "string" && factor.ciphertext.length === 72 && factor.ciphertext !== Buffer.from(secret).toString("hex")).toBe(true);
  expect(factor?.verified).toBeNull();
  let step = Math.floor(Date.now() / 30_000);
  const totp = await totpAt(secret, step);
  expect((await call(complete, { token: code, password: wallSecret, passwordConfirmation: wallSecret, totp })).status).toBe(410);
  const completed = await call(complete, { ...body, totp });
  expect(completed.status).toBe(200);
  const recovery = (await completed.json() as { recoveryCodes: string[] }).recoveryCodes;
  expect(recovery.length).toBe(8);
  expect(sqlite.prepare("SELECT count(*) AS count FROM staging_owner_mfa_recovery WHERE length(code_hash) = 64 AND used_at IS NULL").get()).toEqual({ count: 8 });
  expect((await call(complete, { ...body, totp })).status).toBe(410);
  expect(countOwners()).toEqual({ count: 1 });
  expect(sqlite.prepare("SELECT email, role, is_synthetic AS synthetic FROM users WHERE role = 'owner'").get()).toEqual({ email: stagingOwnerEmail, role: "owner", synthetic: 0 });
  expect(sqlite.prepare("SELECT count(*) AS count FROM auth_email_tokens WHERE consumed_at IS NOT NULL").get()).toEqual({ count: 1 });
  expect(sqlite.prepare("SELECT last_used_step AS step FROM staging_owner_mfa WHERE verified_at IS NOT NULL").get()).toEqual({ step });
  const loginBody = { email: stagingOwnerEmail, password };
  expect((await call("/protected/password/session", loginBody)).status).toBe(401);
  expect((await call("/protected/password/session", { ...loginBody, mfaCode: totp })).status).toBe(401);
  vi.setSystemTime(++step * 30_000);
  const nextCode = await totpAt(secret, step);
  const login = await call("/protected/password/session", { ...loginBody, mfaCode: nextCode });
  expect(login.status).toBe(201);
  const cookie = login.headers.get("set-cookie") ?? "";
  expect(cookie.includes("Secure") && cookie.includes("HttpOnly")).toBe(true);
  expect(login.headers.get("cache-control")).toContain("no-store");
  const sessionCookie = cookie.split(";")[0];
  const profile = await login.json() as { csrfToken: string; user: { role: string } };
  expect(profile.user.role).toBe("owner");
  expect((await call("/session", undefined, { Cookie: sessionCookie })).status).toBe(200);

  // Exercise real owner CMS authorization and a CSRF-protected DB write through
  // the exact private staging wrapper, not the product-unit fixture seam.
  const pagesUrl = `${stagingOwnerOrigin}/api/v1/admin/protected/pages`;
  const outer = request("/session").headers;
  expect((await preview.fetch(new Request(pagesUrl), env)).status).toBe(401);
  expect((await preview.fetch(new Request(pagesUrl, { headers: outer }), env)).status).toBe(401);
  outer.set("Cookie", sessionCookie);
  expect((await preview.fetch(new Request(pagesUrl, { headers: outer }), env)).status).toBe(200);
  const draft = { slug: "about-us", kind: "page", locale: "en", title: "Isolated draft", description: null, blocks: [] };
  outer.set("Origin", stagingOwnerOrigin);
  outer.set("Content-Type", "application/json");
  expect((await preview.fetch(new Request(pagesUrl, { method: "POST", body: JSON.stringify(draft), headers: outer }), env)).status).toBe(403);
  outer.set("X-CSRF-Token", profile.csrfToken);
  const written = await preview.fetch(new Request(pagesUrl, { method: "POST", body: JSON.stringify(draft), headers: outer }), env);
  expect(written.status, await written.clone().text()).toBe(201);
  const listed = await preview.fetch(new Request(pagesUrl, { headers: outer }), env);
  expect(listed.status).toBe(200);
  expect(await listed.json()).toMatchObject({ pages: expect.arrayContaining([expect.objectContaining({
    slug: "about-us", locale: "en", title: "Isolated draft", synthetic: false,
  })]) });

  expect((await preview.fetch(request("/session", undefined, { Cookie: sessionCookie }), { ...env, STAGING_OWNER_MFA_KEY: undefined })).status).toBe(401);
  expect((await app.fetch(request("/session", undefined, { Cookie: sessionCookie }), env)).status).toBe(401);
  expect((await call("/protected/password/session", { ...loginBody, mfaCode: nextCode })).status).toBe(401);
  expect((await call("/logout", {}, { Cookie: sessionCookie })).status).toBe(403);
  expect((await call("/logout", {}, { Cookie: sessionCookie, "X-CSRF-Token": profile.csrfToken })).status).toBe(204);
  expect((await call("/session", undefined, { Cookie: sessionCookie })).status).toBe(401);
  // Recovery is still two-factor sign-in, never a password-only path.
  const recovered = await call("/protected/password/session", { ...loginBody, mfaCode: recovery[0] });
  expect(recovered.status).toBe(201);
  expect((await call("/protected/password/session", { ...loginBody, mfaCode: recovery[0] })).status).toBe(401);
  expect(sqlite.prepare("SELECT count(*) AS count FROM staging_owner_mfa_recovery WHERE used_at IS NOT NULL").get()).toEqual({ count: 1 });
  const recoveredCookie = (recovered.headers.get("set-cookie") ?? "").split(";")[0];
  const recoveredProfile = await recovered.json() as { csrfToken: string };
  vi.setSystemTime(++step * 30_000);
  const revokeBody = { totp: await totpAt(secret, step) };
  expect((await call("/protected/owner/mfa/revoke", revokeBody, { Cookie: recoveredCookie })).status).toBe(403);
  expect((await call("/protected/owner/mfa/revoke", revokeBody, { Cookie: recoveredCookie, "X-CSRF-Token": recoveredProfile.csrfToken })).status).toBe(200);
  expect((await call("/session", undefined, { Cookie: recoveredCookie })).status).toBe(401);
  expect((await call("/protected/password/session", { ...loginBody, mfaCode: recovery[1] })).status).toBe(401);
});

it("retains the redemption cooldown across ordinary failed submissions without verifying an account", async () => {
  const { sqlite, code, password, call } = fixture();
  expect((await call("/protected/owner/bootstrap/request", {})).status).toBe(202);
  const wrong = randomBytes(32).toString("hex");
  for (let attempt = 0; attempt < 5; attempt++) {
    expect((await call("/protected/owner/bootstrap/complete", { token: wrong, password, passwordConfirmation: password, totp: "000000" })).status).toBe(410);
  }
  expect((await call("/protected/owner/bootstrap/complete", { token: code, password, passwordConfirmation: password, totp: "000000" })).status).toBe(429);
  expect(sqlite.prepare("SELECT failed_attempts AS failures, email_verified_at AS verified FROM account_auth_credentials").get()).toEqual({ failures: 5, verified: null });
  expect(sqlite.prepare("SELECT count(*) AS count FROM protected_auth_identities").get()).toEqual({ count: 0 });
});
