import { Hono, type Context } from "hono";
import { z } from "zod";
import {
  AdminSessionSchema,
  ApiErrorSchema,
  DevelopmentAccountSchema,
} from "../../packages/contracts/src";
import { readBoundedJsonBody } from "./request-body";
import { stagingOwnerEmailSessionValid } from "../runtime/staging-owner-email-scope";
import { stagingOwnerSessionValid } from "../runtime/staging-owner-mfa";
import { isolatedTestOperationAuthorized, productionOperationAuthorized, productionOwnerAccessAuthorized, protectedAuthRuntimeEnabled } from "../runtime/environment-policy";
import { moduleActivationRequestedWithDependencies, type ModuleId } from "../runtime/module-registry";

export type RequestEnvironment = { Bindings: Env; Variables: { requestId: string } };
export type RequestContext = Context<RequestEnvironment>;
export type ApiStatus = 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 422 | 429 | 503;

export type Actor = {
  sessionId: string;
  csrfToken: string;
  user: { id: string; email: string; displayName: string; role: "owner" | "manager" | "marketing" | "staff" };
  capabilities: string[];
};

export const authApi = new Hono<RequestEnvironment>();
const employeeCapabilities = {
  C: ["kitchen:read", "kitchen:write"],
  R: ["menu:read", "reservations:read", "reservations:write", "tables:read", "tables:clean", "dining:read", "dining:write",
    "beverage:read", "beverage:write", "billing:read", "billing:request", "billing:reopen",
    "payments:submit", "payments:evidence:upload", "service-requests:read", "service-requests:write", "vouchers:redeem"],
  S: ["tables:read", "tables:clean", "fulfillment:read", "fulfillment:write"],
} as const;
const accountInput = z.object({ userId: z.string().min(1).max(80) });
const cookieName = "nonna_session";
const sessionSeconds = 12 * 60 * 60;
const sessionIdleSeconds = 30 * 60;

authApi.get("/dev/accounts", async (context) => {
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  if (!context.env.DB) return serviceUnavailable(context);
  const result = await context.env.DB.prepare(`
    SELECT id, display_name AS displayName, role
    FROM users
    WHERE status = 'active' AND auth_provider = 'development'
      AND NOT EXISTS (SELECT 1 FROM employee_records employee
        JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
        WHERE employee.user_id = users.id)
    ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 WHEN 'marketing' THEN 2 ELSE 3 END
  `).all();
  const accounts = z.array(DevelopmentAccountSchema).safeParse(result.results);
  if (!accounts.success) return serviceUnavailable(context);
  context.header("Cache-Control", "no-store");
  return context.json({ accounts: accounts.data });
});

authApi.post("/dev/session", async (context) => {
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  if (!sameOrigin(context)) return apiFailure(context, "CSRF_REJECTED", "The request origin could not be verified.", 403);
  if (!context.env.DB) return serviceUnavailable(context);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "A JSON account selection is required.", 400);
  }

  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The account selection is too large.", 413);
  const input = accountInput.safeParse(body.kind === "valid" ? body.value : null);
  if (!input.success) return apiFailure(context, "INVALID_REQUEST", "The account selection is invalid.", 400, { userId: ["Choose a local synthetic account."] });
  const account = await context.env.DB.prepare(`
    SELECT id, email, display_name AS displayName, role
    FROM users
    WHERE id = ? AND status = 'active' AND auth_provider = 'development'
      AND NOT EXISTS (SELECT 1 FROM employee_records employee
        JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
        WHERE employee.user_id = users.id)
  `).bind(input.data.userId).first<Actor["user"]>();
  if (!account) return apiFailure(context, "UNAUTHORIZED", "The development account is unavailable.", 401);

  const now = new Date();
  const issuedAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + sessionSeconds * 1000).toISOString();
  const sessionId = crypto.randomUUID();
  const token = randomToken();
  const csrfToken = randomToken();
  const tokenHash = await digest(token);
  await context.env.DB.batch([
    context.env.DB.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind(issuedAt, account.id),
    context.env.DB.prepare("INSERT INTO sessions (id, user_id, token_hash, csrf_token, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(sessionId, account.id, tokenHash, csrfToken, issuedAt, expiresAt),
    context.env.DB.prepare("INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json) VALUES (?, ?, 'auth.dev.session.created', 'user', ?, ?, ?, '{}')").bind(crypto.randomUUID(), account.id, account.id, context.get("requestId"), issuedAt),
  ]);

  const profile = await sessionProfile(context.env.DB, account, csrfToken);
  context.header("Set-Cookie", sessionCookie(token, context.req.url, sessionSeconds));
  context.header("Cache-Control", "no-store");
  return context.json(profile, 201);
});

authApi.get("/session", async (context) => {
  const actor = await getActor(context, { allowProtected: true });
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to access this workspace.", 401);
  context.header("Cache-Control", "no-store");
  return context.json(AdminSessionSchema.parse(actor));
});

authApi.post("/logout", async (context) => {
  const actor = await getActor(context, { allowProtected: true });
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to access this workspace.", 401);
  if (!validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  const now = new Date().toISOString();
  await context.env.DB!.batch([
    context.env.DB!.prepare("UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, actor.sessionId),
    context.env.DB!.prepare("INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json) VALUES (?, ?, 'auth.session.revoked', 'user', ?, ?, ?, '{}')").bind(crypto.randomUUID(), actor.user.id, actor.user.id, context.get("requestId"), now),
  ]);
  context.header("Set-Cookie", sessionCookie("", context.req.url, 0));
  context.header("Cache-Control", "no-store");
  return context.body(null, 204);
});

export async function getActor(context: RequestContext, options: { allowProtected?: boolean } = {}): Promise<Actor | null> {
  const localDevelopment = isLocalDevelopment(context);
  const protectedSessionAllowed = options.allowProtected === true && protectedAuthRuntimeEnabled(context.env);
  if ((!localDevelopment && !protectedSessionAllowed) || !context.env.DB) return null;
  const token = readCookie(context.req.header("cookie"), cookieName);
  if (!token) return null;
  const tokenHash = await digest(token);
  const identityScope = localDevelopment
    ? "u.auth_provider = 'development'"
    : `u.is_synthetic = 0 AND EXISTS (SELECT 1 FROM protected_auth_identities identity
        WHERE identity.user_id = u.id AND identity.auth_method = s.auth_method
          AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL)`;
  const methodScope = localDevelopment
    ? `AND (s.auth_method = 'employee_pin' OR NOT EXISTS (SELECT 1 FROM employee_records employee
        JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
        WHERE employee.user_id = u.id))
      AND (s.auth_method <> 'employee_pin' OR EXISTS (SELECT 1 FROM employee_records employee
        JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
        WHERE employee.user_id = u.id AND credential.activated_at IS NOT NULL AND credential.pin_hash IS NOT NULL))`
    : `AND s.auth_method IN ('email_password', 'employee_pin')
      AND ((s.auth_method = 'email_password' AND u.role IN ('owner', 'marketing') AND EXISTS (
        SELECT 1 FROM account_auth_credentials credential WHERE credential.user_id = u.id
          AND credential.password_hash IS NOT NULL AND credential.email_verified_at IS NOT NULL
          AND credential.verified_email_hash IS NOT NULL))
        OR (s.auth_method = 'employee_pin' AND (
          (u.role = 'manager' AND EXISTS (SELECT 1 FROM employee_records employee
            JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
            WHERE employee.user_id = u.id AND employee.classification = 'M'
              AND employee.employment_status NOT IN ('resigned', 'suspended')
              AND credential.activated_at IS NOT NULL AND credential.pin_hash IS NOT NULL)
            AND EXISTS (SELECT 1 FROM account_auth_credentials recovery WHERE recovery.user_id = u.id
              AND recovery.email_verified_at IS NOT NULL AND recovery.verified_email_hash IS NOT NULL))
          OR (u.role = 'staff' AND EXISTS (SELECT 1 FROM employee_records employee
            JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
            WHERE employee.user_id = u.id AND employee.classification IN ('R', 'C', 'S')
              AND employee.employment_status NOT IN ('resigned', 'suspended')
              AND credential.activated_at IS NOT NULL AND credential.pin_hash IS NOT NULL)))))`;
  const verifiedEmailSelect = localDevelopment
    ? "NULL AS verifiedEmailHash"
    : `(SELECT credential.verified_email_hash FROM account_auth_credentials credential
        WHERE credential.user_id = u.id) AS verifiedEmailHash`;
  const row = await context.env.DB.prepare(`
    SELECT s.id AS sessionId, s.csrf_token AS csrfToken, s.auth_method AS authMethod,
           ${verifiedEmailSelect},
           u.id, u.email, u.display_name AS displayName, u.role
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?
      AND s.issued_at > ?
      AND COALESCE(s.last_seen_at, s.issued_at) > ?
      AND u.status = 'active' AND ${identityScope}
      AND NOT EXISTS (SELECT 1 FROM employee_records employee
        WHERE employee.user_id = u.id AND employee.employment_status IN ('resigned', 'suspended'))
      ${methodScope}
    LIMIT 1
  `).bind(tokenHash, new Date().toISOString(), new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
    new Date(Date.now() - sessionIdleSeconds * 1000).toISOString())
    .first<Actor & { id: string; email: string; displayName: string; role: Actor["user"]["role"];
      authMethod: string; verifiedEmailHash: string | null }>();
  if (!row) return null;
  if (!localDevelopment && String(context.env.APP_ENV) === "staging" && row.role === "owner"
    && !await stagingOwnerSessionValid(context.env, row.id, row.email, row.sessionId)
    && !await stagingOwnerEmailSessionValid(context.env, row.id, row.email, row.sessionId)) return null;
  if (!localDevelopment && (row.authMethod === "email_password" || (row.authMethod === "employee_pin" && row.role === "manager"))) {
    const currentEmailHash = await digest(row.email.trim().toLowerCase());
    if (row.verifiedEmailHash !== currentEmailHash) return null;
  }
  await context.env.DB.prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ? AND revoked_at IS NULL")
    .bind(new Date().toISOString(), row.sessionId).run();
  const capabilities = await sessionCapabilities(context.env.DB, row);
  const { id, email, displayName, role, sessionId, csrfToken } = row;
  return { sessionId, csrfToken, user: { id, email, displayName, role }, capabilities };
}

export async function getProtectedActor(
  context: RequestContext,
  featureEnabled: boolean,
  capability: string,
  mutation = false,
  scope: "configuration" | "operation" = "operation",
): Promise<(Actor & { executionScope: "protected_actual" }) | Response> {
  const env = context.env;
  if (!protectedAuthRuntimeEnabled(env) || featureEnabled !== true || !env.DB) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  if (env.APP_ENV === "production"
    && !(scope === "configuration" ? productionOwnerAccessAuthorized(env) : productionOperationAuthorized(env))) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  if (String(env.APP_ENV) === "test" && scope === "operation" && !isolatedTestOperationAuthorized(env)) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }

  const actor = await getActor(context, { allowProtected: true });
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to access this workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot perform that action.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return { ...actor, executionScope: "protected_actual" };
}

/** Resolve protected operational access through the registry's complete dependency chain. */
export async function getProtectedModuleActor(
  context: RequestContext,
  moduleId: ModuleId,
  capability: string,
  mutation = false,
  scope: "configuration" | "operation" = "operation",
  additionalActivationEnabled = true,
): Promise<(Actor & { executionScope: "protected_actual" }) | Response> {
  const enabled = additionalActivationEnabled
    && moduleActivationRequestedWithDependencies(context.env, moduleId);
  return getProtectedActor(context, enabled, capability, mutation, scope);
}

export function protectedExecutionEnabled(context: RequestContext) {
  return protectedAuthRuntimeEnabled(context.env);
}

export function hasCapability(actor: Actor, capability: string) {
  if (actor.capabilities.includes("*")) return true;
  return actor.capabilities.includes(capability);
}

export function validCsrf(context: RequestContext, actor: Actor) {
  return sameOrigin(context) && context.req.header("x-csrf-token") === actor.csrfToken;
}

export function apiFailure(
  context: RequestContext,
  code: string,
  message: string,
  status: ApiStatus,
  fieldErrors?: Record<string, string[]>,
) {
  const payload = ApiErrorSchema.parse({ code, message, requestId: context.get("requestId"), fieldErrors });
  return context.json(payload, status, { "Cache-Control": "no-store" });
}

export function isLocalDevelopment(context: RequestContext) {
  if (context.env.APP_ENV !== "development" || context.env.DEV_AUTH_ENABLED !== "true") return false;
  const hostname = new URL(context.req.url).hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

export function sameOrigin(context: RequestContext) {
  return context.req.header("origin") === new URL(context.req.url).origin;
}

function serviceUnavailable(context: RequestContext) {
  return apiFailure(context, "SERVICE_UNAVAILABLE", "The local development identity store is unavailable.", 503);
}

export async function sessionProfile(db: D1Database, account: Actor["user"], csrfToken: string) {
  const capabilities = await sessionCapabilities(db, account);
  return AdminSessionSchema.parse({ user: account, csrfToken, capabilities });
}

async function sessionCapabilities(db: D1Database, account: Actor["user"]) {
  if (account.role !== "staff") {
    const result = await db.prepare("SELECT capability FROM role_permissions WHERE role = ? ORDER BY capability").bind(account.role).all<{ capability: string }>();
    return result.results.map(({ capability }) => capability);
  }
  const employee = await db.prepare(`SELECT classification FROM employee_records
    WHERE user_id = ? AND employment_status NOT IN ('resigned', 'suspended') LIMIT 1`)
    .bind(account.id).first<{ classification: "S" | "R" | "C" }>();
  if (employee) return [...employeeCapabilities[employee.classification]];
  const result = await db.prepare("SELECT capability FROM role_permissions WHERE role = ? ORDER BY capability").bind(account.role).all<{ capability: string }>();
  return result.results.map(({ capability }) => capability);
}

export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function sessionCookie(value: string, requestUrl: string, maxAge: number) {
  const url = new URL(requestUrl);
  return `${cookieName}=${value}; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${url.protocol === "https:" ? "; Secure" : ""}`;
}

function readCookie(cookie: string | undefined, name: string) {
  const prefix = `${name}=`;
  return cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix))?.slice(prefix.length) || null;
}
