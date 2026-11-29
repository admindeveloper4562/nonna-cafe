import { Hono } from "hono";
import {
  AdminEmployeeHistorySchema,
  AdminEmployeeMutationSchema,
  AdminEmployeesSchema,
  EmployeeCreateInputSchema,
  EmployeeEditInputSchema,
  type EmployeeClassification,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { formatEmployeeId } from "./employee-id";
import { readBoundedJsonBody } from "./request-body";

export const employeesAdminApi = new Hono<RequestEnvironment>();

employeesAdminApi.get("/admin/employees", async (context) => {
  const actor = await authorize(context, "employees:read");
  if (actor instanceof Response) return actor;
  const rows = await context.env.DB!.prepare(`SELECT e.id, e.user_id AS userId, e.supervisor_user_id AS supervisorUserId,
      e.employee_id AS employeeId, e.classification, e.full_name AS fullName, e.nickname, e.email, e.phone,
      e.position, e.employment_started_on AS employmentStartedOn, e.internal_notes AS internalNotes,
      e.employment_status AS employmentStatus,
      CASE WHEN e.user_id IS NULL THEN 'not_provisioned' ELSE COALESCE(u.status, 'disabled') END AS accessStatus,
      e.revision
    FROM employee_records e LEFT JOIN users u ON u.id = e.user_id
    WHERE (? = 'owner' OR e.supervisor_user_id = ?)
    ORDER BY e.classification, e.employee_id`)
    .bind(actor.user.role, actor.user.id).all<Record<string, unknown>>();
  context.header("Cache-Control", "no-store");
  return context.json(AdminEmployeesSchema.parse({ employees: rows.results, synthetic: true }));
});

employeesAdminApi.post("/admin/employees", async (context) => {
  const actor = await authorize(context, "employees:write", true);
  if (actor instanceof Response) return actor;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the employee details.", body.kind === "too-large" ? 413 : 400);
  const parsed = EmployeeCreateInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the employee details and start date.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "employee", [issue.message]])));
  if (!mayManageClassification(actor.user.role, parsed.data.classification)) return apiFailure(context, "FORBIDDEN", "Only an owner can create a manager or owner record.", 403);

  const sequence = await context.env.DB!.prepare("SELECT next_number AS nextNumber FROM employee_id_sequences WHERE prefix = ?")
    .bind(parsed.data.classification).first<{ nextNumber: number }>();
  if (!sequence || !Number.isSafeInteger(sequence.nextNumber)) return apiFailure(context, "SERVICE_UNAVAILABLE", "Employee numbering is unavailable.", 503);
  const employeeId = formatEmployeeId(parsed.data.classification, sequence.nextNumber);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const results = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE employee_id_sequences SET next_number = next_number + 1
        WHERE prefix = ? AND next_number = ?`).bind(parsed.data.classification, sequence.nextNumber),
      context.env.DB!.prepare(`INSERT INTO employee_records
        (id, supervisor_user_id, employee_id, classification, full_name, nickname, email, phone, position,
         employment_started_on, internal_notes, employment_status, created_at, updated_at)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM employee_id_sequences WHERE prefix = ? AND next_number = ?)`)
        .bind(id, actor.user.role === "manager" ? actor.user.id : null, employeeId, parsed.data.classification,
          parsed.data.fullName, parsed.data.nickname, parsed.data.email, parsed.data.phone, parsed.data.position,
          parsed.data.employmentStartedOn, parsed.data.internalNotes, parsed.data.employmentStatus, now, now,
          parsed.data.classification, sequence.nextNumber + 1),
      context.env.DB!.prepare(`INSERT INTO employee_id_history (id, employee_record_id, display_id, classification, assigned_at)
        SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND employee_id = ?)`)
        .bind(crypto.randomUUID(), id, employeeId, parsed.data.classification, now, id, employeeId),
      context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'employee.created', 'employee_record', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM employee_records WHERE id = ? AND employee_id = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ classification: parsed.data.classification }), id, employeeId),
    ]);
    if (results[0]?.meta.changes !== 1 || results[1]?.meta.changes !== 1 || results[2]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The employee sequence changed. Reload and try again.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "An employee already uses that email or the employee record changed.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(AdminEmployeeMutationSchema.parse({ id, employeeId, classification: parsed.data.classification, revision: 1 }), 201);
});

employeesAdminApi.get("/admin/employees/:id/history", async (context) => {
  const actor = await authorize(context, "employees:read");
  if (actor instanceof Response) return actor;
  const access = await context.env.DB!.prepare(`SELECT employee_id AS employeeId FROM employee_records
    WHERE id = ? AND (? = 'owner' OR supervisor_user_id = ?)`)
    .bind(context.req.param("id"), actor.user.role, actor.user.id).first<{ employeeId: string }>();
  if (!access) return apiFailure(context, "NOT_FOUND", "The employee record was not found.", 404);
  const result = await context.env.DB!.prepare(`SELECT display_id AS displayId, classification, assigned_at AS assignedAt,
      retired_at AS retiredAt, retired_reason AS retiredReason
    FROM employee_id_history WHERE employee_record_id = ? ORDER BY assigned_at DESC`)
    .bind(context.req.param("id")).all();
  context.header("Cache-Control", "no-store");
  return context.json(AdminEmployeeHistorySchema.parse({ employeeId: access.employeeId, history: result.results }));
});

employeesAdminApi.patch("/admin/employees/:id", async (context) => {
  const actor = await authorize(context, "employees:write", true);
  if (actor instanceof Response) return actor;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the employee change.", body.kind === "too-large" ? 413 : 400);
  const parsed = EmployeeEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the employee change and revision.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "employee", [issue.message]])));
  if (!mayManageClassification(actor.user.role, parsed.data.classification)) return apiFailure(context, "FORBIDDEN", "Only an owner can assign a manager or owner classification.", 403);

  const id = context.req.param("id");
  const current = await context.env.DB!.prepare(`SELECT employee_id AS employeeId, classification, revision
    FROM employee_records WHERE id = ? AND (? = 'owner' OR supervisor_user_id = ?)
      AND (? = 'owner' OR classification IN ('S', 'R', 'C'))`)
    .bind(id, actor.user.role, actor.user.id, actor.user.role).first<{ employeeId: string; classification: EmployeeClassification; revision: number }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The employee record was not found or is not in your scope.", 404);
  if (current.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The employee record changed. Reload before saving.", 409);

  const classificationChanged = current.classification !== parsed.data.classification;
  const sequence = classificationChanged
    ? await context.env.DB!.prepare("SELECT next_number AS nextNumber FROM employee_id_sequences WHERE prefix = ?")
      .bind(parsed.data.classification).first<{ nextNumber: number }>()
    : null;
  if (classificationChanged && (!sequence || !Number.isSafeInteger(sequence.nextNumber))) return apiFailure(context, "SERVICE_UNAVAILABLE", "Employee numbering is unavailable.", 503);
  const nextEmployeeId = sequence ? formatEmployeeId(parsed.data.classification, sequence.nextNumber) : current.employeeId;
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  if (classificationChanged && sequence) {
    statements.push(context.env.DB!.prepare(`UPDATE employee_id_sequences SET next_number = next_number + 1
      WHERE prefix = ? AND next_number = ? AND EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND classification = ?)`)
      .bind(parsed.data.classification, sequence.nextNumber, id, parsed.data.expectedRevision, current.classification));
  }
  statements.push(context.env.DB!.prepare(`UPDATE employee_records SET employee_id = ?, classification = ?, full_name = ?, nickname = ?,
      email = ?, phone = ?, position = ?, employment_started_on = ?, internal_notes = ?, employment_status = ?,
      revision = revision + 1, updated_at = ?
    WHERE id = ? AND revision = ? AND (? = 'owner' OR supervisor_user_id = ?)
      AND (? = 'owner' OR (classification IN ('S', 'R', 'C') AND ? IN ('S', 'R', 'C')))
      AND (? = 0 OR EXISTS (SELECT 1 FROM employee_id_sequences WHERE prefix = ? AND next_number = ?))`)
    .bind(nextEmployeeId, parsed.data.classification, parsed.data.fullName, parsed.data.nickname, parsed.data.email,
      parsed.data.phone, parsed.data.position, parsed.data.employmentStartedOn, parsed.data.internalNotes,
      parsed.data.employmentStatus, now, id, parsed.data.expectedRevision, actor.user.role, actor.user.id,
      actor.user.role, parsed.data.classification, Number(classificationChanged), parsed.data.classification,
      sequence ? sequence.nextNumber + 1 : 0));
  if (classificationChanged && sequence) {
    statements.push(context.env.DB!.prepare(`UPDATE employee_id_history SET retired_at = ?, retired_reason = 'classification_changed'
      WHERE employee_record_id = ? AND display_id = ? AND retired_at IS NULL AND EXISTS
        (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND employee_id = ?)
        AND EXISTS (SELECT 1 FROM employee_id_sequences WHERE prefix = ? AND next_number = ?)`)
      .bind(now, id, current.employeeId, id, parsed.data.expectedRevision + 1, nextEmployeeId,
        parsed.data.classification, sequence.nextNumber + 1));
    statements.push(context.env.DB!.prepare(`INSERT INTO employee_id_history (id, employee_record_id, display_id, classification, assigned_at)
      SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND employee_id = ?)
        AND EXISTS (SELECT 1 FROM employee_id_sequences WHERE prefix = ? AND next_number = ?)`)
      .bind(crypto.randomUUID(), id, nextEmployeeId, parsed.data.classification, now, id, parsed.data.expectedRevision + 1,
        nextEmployeeId, parsed.data.classification, sequence.nextNumber + 1));
  }
  statements.push(context.env.DB!.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'employee_record', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND employee_id = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, classificationChanged ? "employee.classification.changed" : "employee.updated",
      id, context.get("requestId"), now, JSON.stringify({ revision: parsed.data.expectedRevision + 1, classification: parsed.data.classification }),
      id, parsed.data.expectedRevision + 1, nextEmployeeId));
  const employmentAccessRevoked = ["resigned", "suspended"].includes(parsed.data.employmentStatus)
    || parsed.data.classification !== current.classification;
  if (employmentAccessRevoked) {
    statements.push(context.env.DB!.prepare(`UPDATE sessions SET revoked_at = ? WHERE revoked_at IS NULL AND user_id =
      (SELECT user_id FROM employee_records WHERE id = ? AND revision = ? AND employee_id = ?)`)
      .bind(now, id, parsed.data.expectedRevision + 1, nextEmployeeId));
  }
  let result;
  try { result = await context.env.DB!.batch(statements); }
  catch { return apiFailure(context, "CONFLICT", "An employee already uses that email or the employee revision changed.", 409); }
  const updateIndex = classificationChanged ? 1 : 0;
  if ((classificationChanged && result[0]?.meta.changes !== 1) || result[updateIndex]?.meta.changes !== 1) {
    return apiFailure(context, "CONFLICT", "The employee or sequence changed. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(AdminEmployeeMutationSchema.parse({ id, employeeId: nextEmployeeId, classification: parsed.data.classification, revision: parsed.data.expectedRevision + 1 }));
});

function mayManageClassification(role: string, classification: EmployeeClassification) {
  return role === "owner" || (role === "manager" && ["S", "R", "C"].includes(classification));
}

async function authorize(context: RequestContext, capability: string, mutation = false) {
  if (context.env.APP_ENV !== "development" || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage employee records.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "You cannot access employee records.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}
