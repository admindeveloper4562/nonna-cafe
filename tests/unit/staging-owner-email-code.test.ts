import { randomBytes, createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import app from "../../src/worker";
import { createStagingPreviewWorker } from "../../src/staging-preview-worker";
import { stagingOwnerOrigin } from "../../src/runtime/staging-owner-enrollment";

const databases: DatabaseSync[] = [];
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const path = "/protected/owner/email-code/";
class Statement {
  constructor(private readonly db: DatabaseSync, private readonly sql: string, private readonly values: SQLInputValue[] = []) {}
  bind(...values: SQLInputValue[]) { return new Statement(this.db, this.sql, values); }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.values) as T | undefined) ?? null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.values) as T[], success: true }; }
  execute() { const result = this.db.prepare(this.sql).run(...this.values); return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } }; }
  async run() { return this.execute(); }
}
function fixture() {
  vi.useFakeTimers({ toFake: ["Date"] });
  const sqlite = new DatabaseSync(":memory:"); databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON");
  const migrations = resolve(process.cwd(), "migrations");
  for (const file of readdirSync(migrations).filter(name => /^\d{4}_.+\.sql$/.test(name)).sort()) sqlite.exec(readFileSync(resolve(migrations, file), "utf8"));
  for (const file of ["staging-owner-mfa-schema.sql", "staging-owner-email-code-schema.sql"]) sqlite.exec(readFileSync(resolve(process.cwd(), "scripts", file), "utf8"));
  const db = { prepare: (sql: string) => new Statement(sqlite, sql), async batch(statements: Statement[]) {
    // Execute the transaction synchronously so concurrent request promises do not
    // interleave SQLite transactions. D1 batches are atomic and serialized.
    sqlite.exec("BEGIN IMMEDIATE");
    try { const results = statements.map(statement => statement.execute()); sqlite.exec("COMMIT"); return results; }
    catch (error) { sqlite.exec("ROLLBACK"); throw error; }
  } };
  const email = "owner@example.test", password = randomBytes(24).toString("hex");
  const wall = randomBytes(32).toString("hex"), totpKey = randomBytes(32).toString("hex"), codeKey = randomBytes(32).toString("hex");
  const oldProof = randomBytes(32).toString("hex");
  const now = Date.now();
  const oldApproval = { email, origin: stagingOwnerOrigin, issuedAt: new Date(now).toISOString(), expiresAt: new Date(now+15*60_000).toISOString(), tokenHash: hash(oldProof), deliveryApproved: true, deliveryConfirmed: true };
  const bucket = { list: async () => ({ objects: [] }) };
  const env = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", PROTECTED_CMS_ENABLED: "true", PROTECTED_OWNER_EMAIL: email,
    STAGING_PREVIEW_ACCESS_SECRET: wall, STAGING_OWNER_MFA_KEY: totpKey, STAGING_OWNER_ENROLLMENT_APPROVAL: JSON.stringify(oldApproval),
    STAGING_OWNER_EMAIL_ENABLED: "false", STAGING_OWNER_EMAIL_DELIVERY_APPROVED: "false", STAGING_OWNER_EMAIL_CODE_KEY: codeKey,
    STAGING_OWNER_EMAIL_RESEND_API_KEY: "fictional-test-only-key", STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL: undefined as string | undefined,
    DB: db, MEDIA: bucket, PRIVATE_MEDIA: bucket, BACKUPS: bucket, ASSETS: { fetch: async () => new Response("fixture client") },
  } as unknown as Parameters<ReturnType<typeof createStagingPreviewWorker>["fetch"]>[1];
  const messages: string[] = [];
  let failDelivery = false, submissions = 0;
  const fake: typeof fetch = async (input, init) => {
    submissions++;
    const body = JSON.parse(String(init?.body)) as { to: string[]; text: string; reply_to: string };
    // Assert booleans only: no raw code, provider artifact or credential in failure output.
    expect(String(input) === "https://api.resend.com/emails" && body.to.length === 1 && body.to[0] === email && body.reply_to === email).toBe(true);
    const code = /code is (\d{6})\./.exec(body.text)?.[1];
    if (!code) throw new Error("Invalid isolated test delivery");
    if (failDelivery) return new Response(null, { status: 503 });
    messages.push(code);
    return Response.json({ id: "fictional-test-provider-id" });
  };
  const wrapper = createStagingPreviewWorker(undefined, undefined, fake);
  const auth = `Basic ${btoa(`preview:${wall}`)}`;
  const request = (route: string, body?: unknown, extra: Record<string,string> = {}, origin = stagingOwnerOrigin) => new Request(`${origin}/api/v1/auth${route}`, {
    method: body === undefined ? "GET" : "POST", headers: { Authorization: auth, ...(body === undefined ? {} : { Origin: origin, "Content-Type": "application/json" }), ...extra },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const call = (route: string, body?: unknown, extra?: Record<string,string>) => wrapper.fetch(request(route,body,extra),env);
  const advance = (ms: number) => vi.setSystemTime(Date.now()+ms);
  async function pending() {
    expect((await call("/protected/owner/bootstrap/request", {})).status).toBe(202);
    expect((await call("/protected/owner/bootstrap/prepare", { token: oldProof })).status).toBe(200);
  }
  function enable() {
    env.STAGING_OWNER_EMAIL_ENABLED = "true"; env.STAGING_OWNER_EMAIL_DELIVERY_APPROVED = "true";
    env.STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL = JSON.stringify({ approvalId: randomBytes(16).toString("hex"), approved: true, email, origin: stagingOwnerOrigin,
      issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now()+15*60_000).toISOString() });
  }
  const count = (table: "sessions" | "protected_auth_identities" | "staging_owner_email_factors" | "staging_owner_email_sessions") => Number(sqlite.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n);
  function latestCode() { const code = messages.at(-1); if (!code) throw new Error("No isolated code was delivered"); return code; }
  return { sqlite, env, request, wrapper, call, email, password, pending, enable, advance, count, latestCode, submissions: () => submissions,
    setFail: (value: boolean) => { failDelivery = value; } };
}
afterEach(() => { vi.useRealTimers(); for (const db of databases.splice(0)) db.close(); });
const wrong = (code: string) => `${(Number(code[0])+1)%10}${code.slice(1)}`;
async function challenge(response: Response) {
  expect(response.status).toBe(202);
  expect(response.headers.get("cache-control")).toContain("no-store");
  return await response.json() as { challengeId: string; requestId: string };
}

it("uses only origin-level referrals on the authenticated named owner email admin document", async () => {
  const f = fixture();
  const wrapper = createStagingPreviewWorker(async () => new Response("<!doctype html><title>Owner</title>", {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  }));
  const headers = f.request("/session").headers;
  const get = (route: string) => wrapper.fetch(new Request(stagingOwnerOrigin + route, { headers }), f.env);
  expect((await get("/admin/")).headers.get("Referrer-Policy")).toBe("no-referrer");
  f.enable();
  const admin = await get("/admin/");
  expect(admin.status).toBe(200);
  expect(admin.headers.get("Referrer-Policy")).toBe("strict-origin");
  expect(admin.headers.get("Cache-Control")).toContain("no-store");
  expect((await get("/staff/")).headers.get("Referrer-Policy")).toBe("no-referrer");
  const anonymous = await wrapper.fetch(new Request(stagingOwnerOrigin + "/admin/"), f.env);
  expect(anonymous.status).toBe(401);
  expect(anonymous.headers.get("Referrer-Policy")).toBe("no-referrer");
});

it("requires isolated wrapper authorization and explicit delivery/renewed enrollment approval", async () => {
  const f = fixture(); await f.pending();
  const route = path+"enrollment/request";
  expect((await f.call(route, {})).status).toBe(404);
  f.enable();
  // The earlier authenticator invite is still valid; no concurrent conversion.
  expect((await f.call(route, {})).status).toBe(401);
  f.advance(16*60_000); f.enable();
  expect((await f.wrapper.fetch(new Request(stagingOwnerOrigin+"/api/v1/auth"+route,{method:"POST"}),f.env)).status).toBe(401);
  expect((await f.wrapper.fetch(f.request(route,{}, {}, "https://abcd1234-nonna.admin-developer4562.workers.dev"),f.env)).status).toBe(404);
  expect((await f.call(route,{}, {Origin:"https://other.example.test"})).status).toBe(404);
  expect((await app.fetch(f.request(route,{}),f.env)).status).toBe(404);
  expect((await f.wrapper.fetch(f.request(route,{}),{...f.env,APP_ENV:"production"} as unknown as typeof f.env)).status).toBe(503);
  expect((await f.wrapper.fetch(f.request(route,{}),{...f.env,STAGING_OWNER_EMAIL_DELIVERY_APPROVED:"false"})).status).toBe(404);
  expect((await f.wrapper.fetch(f.request(route,{}),{...f.env,STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL:undefined})).status).toBe(401);
  expect(f.submissions()).toBe(0);
  expect(f.count("protected_auth_identities")).toBe(0);
});

it("enrolls the unfinished owner, requires password plus single-use email proof and revokes only after fresh CSRF-bound proof", async () => {
  const f = fixture(); await f.pending(); f.advance(16*60_000); f.enable();
  const oldFactor = f.sqlite.prepare("SELECT factor_id FROM staging_owner_mfa").get()?.factor_id;
  const enrollment = await challenge(await f.call(path+"enrollment/request",{}));
  const enrollmentCode = f.latestCode();
  const input = { challengeId: enrollment.challengeId, code: enrollmentCode, password: f.password, passwordConfirmation: f.password };
  expect((await f.call(path+"enrollment/complete", {...input,code:wrong(enrollmentCode)})).status).toBe(401);
  expect(f.count("protected_auth_identities")).toBe(0);
  expect((await f.call(path+"enrollment/complete", input)).status).toBe(200);
  expect((await f.call(path+"enrollment/complete", input)).status).toBe(401);
  expect(f.count("staging_owner_email_factors")).toBe(1);
  const failedOwner = await f.call(path+"login/request", { email: f.email, password: "wrong-password" });
  const failedOther = await f.call(path+"login/request", { email: "other@example.test", password: "wrong-password" });
  expect(failedOwner.status).toBe(401);
  expect(failedOther.status).toBe(401);
  const ownerFailure = await failedOwner.json() as { message: string };
  const otherFailure = await failedOther.json() as { message: string };
  expect(ownerFailure.message).toBe("Email or password could not be verified.");
  expect(otherFailure.message).toBe(ownerFailure.message);

  expect(f.sqlite.prepare("SELECT factor_id FROM staging_owner_mfa").get()?.factor_id === oldFactor).toBe(true);
  expect(f.count("sessions")).toBe(0);
  expect(f.sqlite.prepare("SELECT count(*) AS n FROM users WHERE role='owner'").get()?.n).toBe(1);
  expect(f.sqlite.prepare("SELECT count(*) AS n FROM auth_email_tokens WHERE consumed_at IS NOT NULL").get()?.n).toBe(0);
  expect(f.sqlite.prepare("SELECT code_hash FROM staging_owner_email_challenges WHERE id=?").get(enrollment.challengeId)?.code_hash === enrollmentCode).toBe(false);
  const login = { email: f.email, password: f.password };
  expect((await f.call("/protected/password/session",login)).status).toBe(401);
  f.advance(61_000);
  const issued = await challenge(await f.call(path+"login/request",login));
  const complete = {...login,...issued,code:f.latestCode()};
  expect(f.count("sessions")).toBe(0);
  const results = await Promise.all([f.call(path+"login/complete",complete),f.call(path+"login/complete",complete)]);
  expect(results.map(result=>result.status).sort()).toEqual([201,401]);
  const session = results.find(result=>result.status===201)!;
  const rawCookie = session.headers.get("set-cookie") ?? "";
  expect(rawCookie.includes("HttpOnly") && rawCookie.includes("Secure") && rawCookie.includes("SameSite=Strict")).toBe(true);
  const cookie = rawCookie.split(";")[0];
  const profile = await session.json() as {csrfToken:string;user:{role:string}};
  expect(profile.user.role).toBe("owner");
  expect(f.count("staging_owner_email_sessions")).toBe(1);
  expect((await f.call("/session",undefined,{Cookie:cookie})).status).toBe(200);
  expect((await f.wrapper.fetch(f.request("/session",undefined,{Cookie:cookie}),{...f.env,STAGING_OWNER_EMAIL_CODE_KEY:undefined})).status).toBe(401);
  expect((await app.fetch(f.request("/session",undefined,{Cookie:cookie}),f.env)).status).toBe(401);
  f.advance(61_000);
  expect((await f.call(path+"revoke/request",{}, {Cookie:cookie})).status).toBe(403);
  const headers = { Cookie: cookie, "X-CSRF-Token": profile.csrfToken };
  const revoke = await challenge(await f.call(path+"revoke/request",{},headers));
  const body = {challengeId:revoke.challengeId,code:f.latestCode()};
  expect((await f.call(path+"revoke/complete",{...body,code:wrong(body.code)},headers)).status).toBe(401);
  expect((await f.call(path+"revoke/complete",body,headers)).status).toBe(200);
  expect((await f.call("/session",undefined,{Cookie:cookie})).status).toBe(401);
  expect((await f.call(path+"login/request",login)).status).toBe(401);
});

it("fails closed on delivery failure, exhausted attempts and expired codes", async () => {
  const f=fixture(); await f.pending(); f.advance(16*60_000); f.enable();
  f.setFail(true);
  expect((await f.call(path+"enrollment/request",{})).status).toBe(503);
  expect(f.sqlite.prepare("SELECT delivered FROM staging_owner_email_challenges").get()?.delivered).toBe(0);
  f.setFail(false);
  expect((await f.call(path+"enrollment/request",{})).status).toBe(503);
  f.advance(61_000);
  const issued=await challenge(await f.call(path+"enrollment/request",{})); const code=f.latestCode();
  const input={challengeId:issued.challengeId,code,password:f.password,passwordConfirmation:f.password};
  for (let attempt=0;attempt<5;attempt++) expect((await f.call(path+"enrollment/complete",{...input,code:wrong(code)})).status).toBe(401);
  expect((await f.call(path+"enrollment/complete",input)).status).toBe(401);
  expect(f.sqlite.prepare("SELECT attempts,consumed FROM staging_owner_email_challenges WHERE id=?").get(issued.challengeId)).toEqual({attempts:5,consumed:0});
  f.advance(61_000);
  const expiring=await challenge(await f.call(path+"enrollment/request",{})); const expiringCode=f.latestCode();
  f.advance(5*60_000+1);
  expect((await f.call(path+"enrollment/complete",{...input,challengeId:expiring.challengeId,code:expiringCode})).status).toBe(401);
  expect(f.count("protected_auth_identities")).toBe(0);
  expect(f.count("sessions")).toBe(0);
});
