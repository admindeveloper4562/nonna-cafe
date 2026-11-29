import { Hono } from "hono";
import {
  AdminEmployeeHistorySchema,
  AdminEmployeeMutationSchema,
  AdminEmployeesSchema,
  EmployeeIdReleaseInputSchema,
  EmployeeIdReleaseMutationSchema,
  EmployeePinResetInputSchema,
  EmployeePinSetupMutationSchema,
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
  const now = new Date().toISOString();
  const rows = await context.env.DB!.prepare(`SELECT e.id, e.user_id AS userId, e.supervisor_user_id AS supervisorUserId,
      e.employee_id AS employeeId, e.classification, e.full_name AS fullName, e.nickname, e.email, e.phone,
      e.position, e.employment_started_on AS employmentStartedOn, e.internal_notes AS internalNotes,
      e.employment_status AS employmentStatus,
      CASE WHEN e.user_id IS NULL THEN 'not_provisioned' ELSE COALESCE(u.status, 'disabled') END AS accessStatus,
      CASE WHEN credential.employee_record_id IS NULL THEN 'not_started'
        WHEN credential.activated_at IS NOT NULL THEN 'active'
        WHEN credential.setup_expires_at <= ? THEN 'expired' ELSE 'pending' END AS pinSetupStatus,
      credential.setup_expires_at AS pinSetupExpiresAt,
      e.revision
    FROM employee_records e LEFT JOIN users u ON u.id = e.user_id
    LEFT JOIN employee_auth_credentials credential ON credential.employee_record_id = e.id
    WHERE (? = 'owner' OR e.supervisor_user_id = ?)
    ORDER BY e.classification, e.employee_id`)
    .bind(now, actor.user.role, actor.user.id).all<Record<string, unknown>>();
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

  const reusable = await context.env.DB!.prepare(`SELECT employee_id AS employeeId, released_at AS releasedAt,
      released_by AS releasedBy FROM employee_id_reuse_pool WHERE classification = ?
    ORDER BY released_at, employee_id LIMIT 1`).bind(parsed.data.classification)
    .first<{ employeeId: string; releasedAt: string; releasedBy: string }>();
  const sequence = reusable ? null : await context.env.DB!.prepare("SELECT next_number AS nextNumber FROM employee_id_sequences WHERE prefix = ?")
    .bind(parsed.data.classification).first<{ nextNumber: number }>();
  if (!reusable && (!sequence || !Number.isSafeInteger(sequence.nextNumber))) return apiFailure(context, "SERVICE_UNAVAILABLE", "Employee numbering is unavailable.", 503);
  const employeeId = reusable?.employeeId ?? formatEmployeeId(parsed.data.classification, sequence!.nextNumber);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const setupExpiresAt = !["O"].includes(parsed.data.classification)
    && !["resigned", "suspended"].includes(parsed.data.employmentStatus)
    ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    : null;
  const db = context.env.DB!;
  const statements: D1PreparedStatement[] = [];
  if (reusable) {
    statements.push(db.prepare(`DELETE FROM employee_id_reuse_pool WHERE employee_id = ? AND classification = ?
      AND released_at = ? AND released_by = ?`).bind(employeeId, parsed.data.classification, reusable.releasedAt, reusable.releasedBy));
  } else if (sequence) {
    statements.push(db.prepare(`UPDATE employee_id_sequences SET next_number = next_number + 1
      WHERE prefix = ? AND next_number = ?`).bind(parsed.data.classification, sequence.nextNumber));
  }
  const allocationIndex = 0;
  statements.push(db.prepare(`INSERT INTO employee_records
    (id, supervisor_user_id, employee_id, classification, full_name, nickname, email, phone, position,
     employment_started_on, internal_notes, employment_status, created_at, updated_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE ${reusable ? "NOT EXISTS (SELECT 1 FROM employee_id_reuse_pool WHERE employee_id = ?)" : "EXISTS (SELECT 1 FROM employee_id_sequences WHERE prefix = ? AND next_number = ?)"}`)
    .bind(id, actor.user.role === "manager" ? actor.user.id : null, employeeId, parsed.data.classification,
      parsed.data.fullName, parsed.data.nickname, parsed.data.email, parsed.data.phone, parsed.data.position,
      parsed.data.employmentStartedOn, parsed.data.internalNotes, parsed.data.employmentStatus, now, now,
      ...(reusable ? [employeeId] : [parsed.data.classification, sequence!.nextNumber + 1])));
  const employeeIndex = statements.length - 1;
  if (setupExpiresAt) {
    statements.push(db.prepare(`INSERT INTO employee_auth_credentials (employee_record_id, setup_expires_at, created_at, updated_at)
      SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND employee_id = ?)`)
      .bind(id, setupExpiresAt, now, now, id, employeeId));
  }
  statements.push(db.prepare(`INSERT INTO employee_id_history (id, employee_record_id, display_id, classification, assigned_at)
    SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND employee_id = ?)`)
    .bind(crypto.randomUUID(), id, employeeId, parsed.data.classification, now, id, employeeId));
  statements.push(db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, 'employee.created', 'employee_record', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM employee_records WHERE id = ? AND employee_id = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
      JSON.stringify({ classification: parsed.data.classification, pinSetupExpiresAt: setupExpiresAt }), id, employeeId));
  if (reusable) {
    statements.push(db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'employee.id.reused', 'employee_record', ?, ?, ?, ? WHERE EXISTS
        (SELECT 1 FROM employee_records WHERE id = ? AND employee_id = ?)`)
      .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
        JSON.stringify({ employeeId, classification: parsed.data.classification, releasedAt: reusable.releasedAt }), id, employeeId));
  }
  try {
    const results = await db.batch(statements);
    if (results[allocationIndex]?.meta.changes !== 1 || results[employeeIndex]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The employee sequence changed. Reload and try again.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "An employee already uses that email or the ID allocation changed.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(AdminEmployeeMutationSchema.parse({ id, employeeId, classification: parsed.data.classification, revision: 1, setupExpiresAt }), 201);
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

employeesAdminApi.post("/admin/employees/:id/pin-reset", async (context) => {
  const actor = await authorize(context, "employees:write", true);
  if (actor instanceof Response) return actor;
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the employee account request.", body.kind === "too-large" ? 413 : 400);
  const parsed = EmployeePinResetInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Reload the employee record before changing PIN access.", 422);

  const id = context.req.param("id");
  const employee = await context.env.DB!.prepare(`SELECT employee.id, employee.employee_id AS employeeId,
      employee.classification, employee.user_id AS userId, employee.employment_status AS employmentStatus,
      employee.revision, user.status AS userStatus, user.auth_provider AS authProvider
    FROM employee_records employee LEFT JOIN users user ON user.id = employee.user_id
    WHERE employee.id = ? AND (? = 'owner' OR employee.supervisor_user_id = ?) LIMIT 1`)
    .bind(id, actor.user.role, actor.user.id).first<{
      id: string; employeeId: string; classification: EmployeeClassification; userId: string | null;
      employmentStatus: string; revision: number; userStatus: string | null; authProvider: string | null;
    }>();
  if (!employee) return apiFailure(context, "NOT_FOUND", "The employee record was not found or is not in your scope.", 404);
  if (!mayManageClassification(actor.user.role, employee.classification) || employee.classification === "O") {
    return apiFailure(context, "FORBIDDEN", "Only an owner can reset manager access, and owner identities use their existing account.", 403);
  }
  if (employee.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The employee record changed. Reload before resetting PIN access.", 409);
  if (["resigned", "suspended"].includes(employee.employmentStatus)) {
    return apiFailure(context, "CONFLICT", "Reinstate the employee record before opening PIN setup.", 409);
  }
  if (employee.userId && (employee.userStatus !== "active" || employee.authProvider !== "development")) {
    return apiFailure(context, "CONFLICT", "The disabled employee account must be re-enabled by an owner before resetting its PIN.", 409);
  }

  const existing = await context.env.DB!.prepare(`SELECT credential_revision AS credentialRevision
    FROM employee_auth_credentials WHERE employee_record_id = ?`)
    .bind(id).first<{ credentialRevision: number }>();
  const now = new Date().toISOString();
  const setupExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const operationId = crypto.randomUUID();
  const db = context.env.DB!;
  const credentialMutation = existing
    ? db.prepare(`UPDATE employee_auth_credentials SET setup_expires_at = ?, activated_at = NULL, pin_salt = NULL,
        pin_hash = NULL, pin_iterations = NULL, failed_attempts = 0, locked_until = NULL, reset_by = ?, updated_at = ?,
        credential_revision = credential_revision + 1, last_operation_id = ?
      WHERE employee_record_id = ? AND credential_revision = ? AND EXISTS
        (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND classification = ?
          AND employment_status NOT IN ('resigned', 'suspended'))`)
      .bind(setupExpiresAt, actor.user.id, now, operationId, id, existing.credentialRevision, id,
        employee.revision, employee.classification)
    : db.prepare(`INSERT INTO employee_auth_credentials
        (employee_record_id, setup_expires_at, reset_by, created_at, updated_at, last_operation_id)
      SELECT id, ?, ?, ?, ?, ? FROM employee_records WHERE id = ? AND revision = ? AND classification = ?
        AND employment_status NOT IN ('resigned', 'suspended')`)
      .bind(setupExpiresAt, actor.user.id, now, now, operationId, id, employee.revision, employee.classification);
  const statements = [
    credentialMutation,
    db.prepare(`UPDATE employee_records SET revision = revision + 1, updated_at = ?
      WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM employee_auth_credentials
        WHERE employee_record_id = ? AND last_operation_id = ?)`)
      .bind(now, id, employee.revision, id, operationId),
    db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = (SELECT user_id FROM employee_records
      WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM employee_auth_credentials
        WHERE employee_record_id = ? AND last_operation_id = ?)) AND revoked_at IS NULL`)
      .bind(now, id, employee.revision + 1, id, operationId),
    db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'employee.auth.pin.reset', 'employee_record', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND revision = ?)
        AND EXISTS (SELECT 1 FROM employee_auth_credentials WHERE employee_record_id = ? AND last_operation_id = ?)`)
      .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
        JSON.stringify({ employeeId: employee.employeeId, setupExpiresAt }), id, employee.revision + 1, id, operationId),
  ];
  let result;
  try { result = await db.batch(statements); }
  catch { return apiFailure(context, "CONFLICT", "The employee access state changed. Reload and try again.", 409); }
  if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
    return apiFailure(context, "CONFLICT", "The employee access state changed. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(EmployeePinSetupMutationSchema.parse({ employeeId: employee.employeeId,
    setupExpiresAt, pinSetupStatus: "pending", revision: employee.revision + 1 }));
});

employeesAdminApi.post("/admin/employees/:id/release-expired-id", async (context) => {
  const actor = await authorize(context, "employees:write", true);
  if (actor instanceof Response) return actor;
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the employee ID release request.", body.kind === "too-large" ? 413 : 400);
  const parsed = EmployeeIdReleaseInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Reload the employee record before releasing its unused ID.", 422);

  const id = context.req.param("id");
  const employee = await context.env.DB!.prepare(`SELECT employee.id, employee.employee_id AS employeeId,
      employee.classification, employee.user_id AS userId, employee.employment_status AS employmentStatus,
      employee.revision, credential.setup_expires_at AS setupExpiresAt, credential.activated_at AS activatedAt,
      credential.credential_revision AS credentialRevision
    FROM employee_records employee JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE employee.id = ? AND (? = 'owner' OR employee.supervisor_user_id = ?) LIMIT 1`)
    .bind(id, actor.user.role, actor.user.id).first<{
      id: string; employeeId: string; classification: EmployeeClassification; userId: string | null;
      employmentStatus: string; revision: number; setupExpiresAt: string; activatedAt: string | null; credentialRevision: number;
    }>();
  if (!employee) return apiFailure(context, "NOT_FOUND", "The employee record was not found or is not in your scope.", 404);
  if (!mayManageClassification(actor.user.role, employee.classification) || employee.classification === "O") {
    return apiFailure(context, "FORBIDDEN", "Only an owner can release manager IDs; owner identities cannot use employee PIN setup.", 403);
  }
  if (employee.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The employee record changed. Reload before releasing its ID.", 409);
  const now = new Date().toISOString();
  if (employee.userId || employee.activatedAt || employee.setupExpiresAt > now) {
    return apiFailure(context, "CONFLICT", "Only an expired, never-activated employee setup can release its ID.", 409);
  }

  const db = context.env.DB!;
  const releasedBy = actor.user.id;
  const poolInsert = db.prepare(`INSERT INTO employee_id_reuse_pool (employee_id, classification, released_at, released_by)
    SELECT employee.employee_id, employee.classification, ?, ? FROM employee_records employee
    JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE employee.id = ? AND employee.revision = ? AND employee.user_id IS NULL
      AND credential.activated_at IS NULL AND credential.credential_revision = ? AND credential.setup_expires_at <= ?`)
    .bind(now, releasedBy, id, employee.revision, employee.credentialRevision, now);
  const statements = [
    poolInsert,
    db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'employee.setup.id.released', 'employee_record', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM employee_id_reuse_pool WHERE employee_id = ? AND released_by = ? AND released_at = ?)`)
      .bind(crypto.randomUUID(), releasedBy, id, context.get("requestId"), now,
        JSON.stringify({ employeeId: employee.employeeId, classification: employee.classification, reason: "expired_never_activated" }),
        employee.employeeId, releasedBy, now),
    db.prepare(`DELETE FROM employee_id_history WHERE employee_record_id = ? AND EXISTS
      (SELECT 1 FROM employee_id_reuse_pool WHERE employee_id = ? AND released_by = ? AND released_at = ?)`)
      .bind(id, employee.employeeId, releasedBy, now),
    db.prepare(`DELETE FROM employee_records WHERE id = ? AND revision = ? AND user_id IS NULL AND EXISTS
      (SELECT 1 FROM employee_id_reuse_pool WHERE employee_id = employee_records.employee_id
        AND released_by = ? AND released_at = ?)`)
      .bind(id, employee.revision, releasedBy, now),
  ];
  try { await db.batch(statements); }
  catch { return apiFailure(context, "CONFLICT", "The employee ID could not be released safely.", 409); }
  const [remaining, pooled] = await Promise.all([
    db.prepare("SELECT 1 AS present FROM employee_records WHERE id = ?").bind(id).first<{ present: number }>(),
    db.prepare(`SELECT 1 AS present FROM employee_id_reuse_pool
      WHERE employee_id = ? AND classification = ? AND released_by = ? AND released_at = ?`)
      .bind(employee.employeeId, employee.classification, releasedBy, now).first<{ present: number }>(),
  ]);
  if (remaining || !pooled) {
    return apiFailure(context, "CONFLICT", "The employee setup changed. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(EmployeeIdReleaseMutationSchema.parse({ employeeId: employee.employeeId, released: true }));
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
  const current = await context.env.DB!.prepare(`SELECT employee_id AS employeeId, classification, revision, user_id AS userId
    FROM employee_records WHERE id = ? AND (? = 'owner' OR supervisor_user_id = ?)
      AND (? = 'owner' OR classification IN ('S', 'R', 'C'))`)
    .bind(id, actor.user.role, actor.user.id, actor.user.role).first<{ employeeId: string; classification: EmployeeClassification; revision: number; userId: string | null }>();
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
  statements.push(context.env.DB!.prepare(`UPDATE users SET email = ?, display_name = ?,
      role = CASE WHEN ? = 'M' THEN 'manager' WHEN ? IN ('S', 'R', 'C') THEN 'staff' ELSE role END,
      revision = revision + 1, updated_at = ?
    WHERE id = ? AND auth_provider = 'development' AND EXISTS
      (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND employee_id = ? AND user_id = users.id)`)
    .bind(parsed.data.email, parsed.data.fullName, parsed.data.classification, parsed.data.classification, now,
      current.userId, id, parsed.data.expectedRevision + 1, nextEmployeeId));
  const userUpdateIndex = statements.length - 1;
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
  if (current.userId && result[userUpdateIndex]?.meta.changes !== 1) {
    return apiFailure(context, "CONFLICT", "The employee account changed. Reload and try again.", 409);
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
