import { Hono } from "hono";
import { AdminUserEditInputSchema, AdminUserMutationSchema, AdminUsersSchema } from "../../packages/contracts/src";
import { apiFailure, getActor, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";

export const usersAdminApi = new Hono<RequestEnvironment>();

usersAdminApi.get("/admin/users", async (context) => {
  const actor = await owner(context);
  if (actor instanceof Response) return actor;
  const result = await context.env.DB!.prepare(`SELECT user.id, user.email, user.display_name AS displayName,
      user.role, user.status, user.revision, COUNT(session.id) AS activeSessions
    FROM users user LEFT JOIN sessions session ON session.user_id = user.id
      AND session.revoked_at IS NULL AND session.expires_at > ?
    WHERE user.auth_provider = 'development' GROUP BY user.id
    ORDER BY CASE user.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 WHEN 'marketing' THEN 2 ELSE 3 END, user.display_name`)
    .bind(new Date().toISOString()).all<Record<string, unknown>>();
  context.header("Cache-Control", "no-store");
  return context.json(AdminUsersSchema.parse({ users: result.results.map((row) => ({ ...row, activeSessions: Number(row.activeSessions) })), synthetic: true }));
});

usersAdminApi.patch("/admin/users/:id", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const body = await readLimitedJson(context.req.raw);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the account change.", body.kind === "large" ? 413 : 400);
  const parsed = AdminUserEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a supported role and account state.", 422);
  const id = context.req.param("id");
  const { expectedRevision, role, status } = parsed.data;
  const current = await context.env.DB!.prepare(`SELECT user.role, user.status, employee.classification
    FROM users user LEFT JOIN employee_records employee ON employee.user_id = user.id
    WHERE user.id = ? AND user.auth_provider = 'development' LIMIT 1`)
    .bind(id).first<{ role: string; status: string; classification: string | null }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The development account was not found.", 404);
  const employeeIdentity = current.classification ? { classification: current.classification } : null;
  if (employeeIdentity) {
    const expectedRole = employeeIdentity.classification === "M" ? "manager"
      : employeeIdentity.classification === "O" ? "owner" : "staff";
    if (role !== expectedRole) return apiFailure(context, "FORBIDDEN", "Change an employee role through the employee record.", 403);
  }
  const now = new Date().toISOString();
  let results;
  try {
    results = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE users SET role = ?, status = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND auth_provider = 'development' AND revision = ?
          AND (role <> 'owner' OR status <> 'active' OR (? = 'owner' AND ? = 'active')
            OR EXISTS (SELECT 1 FROM users other WHERE other.id <> users.id AND other.auth_provider = 'development'
              AND other.role = 'owner' AND other.status = 'active'))`)
        .bind(role, status, now, id, expectedRevision, role, status),
      context.env.DB!.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM users WHERE id = ? AND revision = ? AND (status <> 'active' OR role <> ?))`)
        .bind(now, id, id, expectedRevision + 1, current.role),
      context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'user.development-account.updated', 'user', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM users WHERE id = ? AND revision = ? AND role = ? AND status = ? AND auth_provider = 'development')`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ previousRole: current.role, role, previousStatus: current.status, status, revision: expectedRevision + 1 }),
          id, expectedRevision + 1, role, status),
    ]);
  } catch { return apiFailure(context, "CONFLICT", "The account changed or the last active owner must remain enabled.", 409); }
  if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The account changed or the last active owner must remain enabled.", 409);
  const row = await context.env.DB!.prepare("SELECT id, role, status, revision FROM users WHERE id = ? AND auth_provider = 'development'").bind(id).first<Record<string, unknown>>();
  if (!row) return apiFailure(context, "NOT_FOUND", "The development account was not found.", 404);
  context.header("Cache-Control", "no-store");
  return context.json(AdminUserMutationSchema.parse(row));
});

usersAdminApi.post("/admin/users/:id/revoke-sessions", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const id = context.req.param("id");
  const user = await context.env.DB!.prepare("SELECT id FROM users WHERE id = ? AND auth_provider = 'development'").bind(id).first<{ id: string }>();
  if (!user) return apiFailure(context, "NOT_FOUND", "The development account was not found.", 404);
  const now = new Date().toISOString();
  const result = await context.env.DB!.batch([
    context.env.DB!.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind(now, id),
    context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      VALUES (?, ?, 'user.development-sessions.revoked', 'user', ?, ?, ?, '{}')`)
      .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now),
  ]);
  context.header("Cache-Control", "no-store");
  return context.json({ id, revokedSessions: result[0]?.meta.changes ?? 0 });
});

async function owner(context: RequestContext, mutation = false) {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage local development accounts.", 401);
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only an owner can manage development accounts.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

async function readLimitedJson(request: Request): Promise<{ kind: "valid"; value: unknown } | { kind: "invalid" } | { kind: "large" }> {
  const reader = request.body?.getReader();
  if (!reader) return { kind: "invalid" };
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 2048) { await reader.cancel(); return { kind: "large" }; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return { kind: "valid", value: JSON.parse(new TextDecoder().decode(bytes)) as unknown }; }
  catch { return { kind: "invalid" }; }
}
