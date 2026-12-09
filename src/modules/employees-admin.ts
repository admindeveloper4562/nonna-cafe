import { Hono } from "hono";
import {
  AdminEmployeeHistorySchema,
  AdminEmployeeMutationSchema,
  AdminEmployeesSchema,
  EmployeeProfilePhotoMutationSchema,
  EmployeeIdReleaseInputSchema,
  EmployeeIdReleaseMutationSchema,
  EmployeePinResetInputSchema,
  EmployeePinSetupMutationSchema,
  ProtectedEmployeePinSetupIssueSchema,
  EmployeeCreateInputSchema,
  EmployeeEditInputSchema,
  type EmployeeClassification,
} from "../../packages/contracts/src";
import { apiFailure, digest, getActor, getProtectedActor, hasCapability, isLocalDevelopment, randomToken, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { formatEmployeeId } from "./employee-id";
import { inspectImage } from "../media/inspect-image";
import { readBoundedBytes, readBoundedJsonBody } from "./request-body";
import { protectedEmployeePhotoWriteAuthorized, protectedEmployeePinSetupAuthorized } from "../runtime/environment-policy";

const maxEmployeePhotoBytes = 5 * 1024 * 1024;

export const employeesAdminApi = new Hono<RequestEnvironment>();

employeesAdminApi.get("/admin/employees", async (context) => {
  const access = await authorizeRoster(context, "employees:read");
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const now = new Date().toISOString();
  const rows = await context.env.DB!.prepare(`SELECT e.id,
      ${synthetic ? "e.user_id" : "NULL"} AS userId, ${synthetic ? "e.supervisor_user_id" : "NULL"} AS supervisorUserId,
      e.employee_id AS employeeId, e.classification, e.full_name AS fullName, e.nickname, e.email, e.phone,
      e.position, e.employment_started_on AS employmentStartedOn, e.internal_notes AS internalNotes,
      e.employment_status AS employmentStatus,
      ${synthetic ? "CASE WHEN e.user_id IS NULL THEN 'not_provisioned' ELSE COALESCE(u.status, 'disabled') END"
        : `CASE WHEN e.user_id IS NULL THEN 'not_provisioned' WHEN u.status <> 'active' THEN 'disabled'
          WHEN EXISTS (SELECT 1 FROM protected_auth_identities identity WHERE identity.user_id = e.user_id
            AND identity.auth_method = 'employee_pin' AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL)
          THEN 'active' ELSE 'invited' END`} AS accessStatus,
      CASE WHEN credential.employee_record_id IS NULL THEN 'not_started'
        WHEN credential.activated_at IS NOT NULL THEN 'active'
        WHEN credential.setup_expires_at <= ? THEN 'expired' ELSE 'pending' END AS pinSetupStatus,
      credential.setup_expires_at AS pinSetupExpiresAt,
      (SELECT photo.uploaded_at FROM employee_profile_photos photo
        WHERE photo.employee_record_id = e.id AND photo.replaced_at IS NULL
          AND photo.is_synthetic = e.is_synthetic
          AND NOT EXISTS (SELECT 1 FROM employee_retention_dispositions disposition
            WHERE disposition.photo_id = photo.id AND disposition.status = 'disposed')
        LIMIT 1) AS profilePhotoUploadedAt,
      e.revision
    FROM employee_records e
    LEFT JOIN users u ON u.id = e.user_id
    LEFT JOIN employee_auth_credentials credential ON credential.employee_record_id = e.id
    WHERE e.is_synthetic = ? AND (? = 'owner' OR e.supervisor_user_id = ?)
    ORDER BY e.classification, e.employee_id`)
    .bind(now, Number(synthetic), actor.user.role, actor.user.id).all<Record<string, unknown>>();
  const photoWriteEnabled = synthetic || protectedEmployeePhotoWriteAuthorized(context.env);
  context.header("Cache-Control", "no-store");
  return context.json(AdminEmployeesSchema.parse({ employees: rows.results, synthetic, photoWriteEnabled }));
});

employeesAdminApi.post("/admin/employees", async (context) => {
  const access = await authorizeRoster(context, "employees:write", true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the employee details.", body.kind === "too-large" ? 413 : 400);
  const parsed = EmployeeCreateInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the employee details and start date.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "employee", [issue.message]])));
  if (!mayManageClassification(actor.user.role, parsed.data.classification)) return apiFailure(context, "FORBIDDEN", "Only an owner can create a manager or owner record.", 403);

  const reusable = synthetic ? await context.env.DB!.prepare(`SELECT employee_id AS employeeId, released_at AS releasedAt,
      released_by AS releasedBy FROM employee_id_reuse_pool WHERE classification = ?
    ORDER BY released_at, employee_id LIMIT 1`).bind(parsed.data.classification)
    .first<{ employeeId: string; releasedAt: string; releasedBy: string }>() : null;
  const sequence = reusable ? null : await context.env.DB!.prepare("SELECT next_number AS nextNumber FROM employee_id_sequences WHERE prefix = ?")
    .bind(parsed.data.classification).first<{ nextNumber: number }>();
  if (!reusable && (!sequence || !Number.isSafeInteger(sequence.nextNumber))) return apiFailure(context, "SERVICE_UNAVAILABLE", "Employee numbering is unavailable.", 503);
  const employeeId = reusable?.employeeId ?? formatEmployeeId(parsed.data.classification, sequence!.nextNumber);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const setupExpiresAt = synthetic && !["O"].includes(parsed.data.classification)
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
     employment_started_on, internal_notes, employment_status, created_at, updated_at, is_synthetic)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE ${reusable ? "NOT EXISTS (SELECT 1 FROM employee_id_reuse_pool WHERE employee_id = ?)" : "EXISTS (SELECT 1 FROM employee_id_sequences WHERE prefix = ? AND next_number = ?)"}`)
    .bind(id, actor.user.role === "manager" ? actor.user.id : null, employeeId, parsed.data.classification,
      parsed.data.fullName, parsed.data.nickname, parsed.data.email, parsed.data.phone, parsed.data.position,
      parsed.data.employmentStartedOn, parsed.data.internalNotes, parsed.data.employmentStatus, now, now, Number(synthetic),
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
  const roster = await authorizeRoster(context, "employees:read");
  if (roster instanceof Response) return roster;
  const { actor, synthetic } = roster;
  if (actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "Only an owner or manager can view employee history.", 403);
  }
  const employeeId = context.req.param("id");
  const access = await context.env.DB!.prepare(`SELECT employee.employee_id AS employeeId FROM employee_records employee
    WHERE employee.id = ? AND employee.is_synthetic = ? AND (? = 'owner' OR employee.supervisor_user_id = ?)
      AND (? = 'owner' OR employee.classification IN ('S', 'R', 'C'))`)
    .bind(employeeId, Number(synthetic), actor.user.role, actor.user.id, actor.user.role).first<{ employeeId: string }>();
  if (!access) return apiFailure(context, "NOT_FOUND", "The employee record was not found.", 404);
  const [result, profilePhotos] = await Promise.all([
    context.env.DB!.prepare(`SELECT history.display_id AS displayId, history.classification, history.assigned_at AS assignedAt,
        history.retired_at AS retiredAt, history.retired_reason AS retiredReason
      FROM employee_id_history history JOIN employee_records employee ON employee.id = history.employee_record_id
      WHERE history.employee_record_id = ? AND employee.is_synthetic = ? AND (? = 'owner' OR employee.supervisor_user_id = ?)
        AND (? = 'owner' OR employee.classification IN ('S', 'R', 'C')) ORDER BY history.assigned_at DESC`)
      .bind(employeeId, Number(synthetic), actor.user.role, actor.user.id, actor.user.role).all(),
    context.env.DB!.prepare(`SELECT photo.id AS photoId, photo.content_type AS contentType, photo.byte_size AS byteSize,
      uploaded_at AS uploadedAt, replaced_at AS replacedAt,
      CASE WHEN employee.employment_status = 'resigned' THEN COALESCE((SELECT event.occurred_at FROM audit_events event
        WHERE event.entity_type = 'employee_record' AND event.entity_id = employee.id
          AND event.action = 'employee.employment.status.changed'
          AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
        ORDER BY event.occurred_at DESC LIMIT 1), employee.updated_at) ELSE NULL END AS terminatedAt,
      COALESCE(disposition.status, 'retained') AS dispositionStatus,
      EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
        AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1
        AND hold.is_synthetic = employee.is_synthetic) AS activeLegalHold,
      EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
        AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1
        AND exception.is_synthetic = employee.is_synthetic
        AND (exception.expires_at IS NULL OR exception.expires_at > ?)) AS activeException
    FROM employee_profile_photos photo JOIN employee_records employee ON employee.id = photo.employee_record_id
    LEFT JOIN employee_retention_dispositions disposition
      ON disposition.photo_id = photo.id AND disposition.is_synthetic = photo.is_synthetic
    WHERE photo.employee_record_id = ? AND photo.is_synthetic = ? AND employee.is_synthetic = ?
      AND (? = 'owner' OR employee.supervisor_user_id = ?)
      AND (? = 'owner' OR employee.classification IN ('S', 'R', 'C'))
    ORDER BY photo.uploaded_at DESC LIMIT 100`)
      .bind(new Date().toISOString(), employeeId, Number(synthetic), Number(synthetic), actor.user.role, actor.user.id, actor.user.role)
      .all<{
        photoId: string; contentType: "image/jpeg" | "image/png" | "image/webp"; byteSize: number; uploadedAt: string; replacedAt: string | null;
        terminatedAt: string | null; dispositionStatus: "retained" | "disposing" | "disposed";
        activeLegalHold: number | boolean; activeException: number | boolean;
      }>(),
  ]);
  const now = Date.now();
  const photos = profilePhotos.results.map((photo) => {
    const candidates = [
      { reasonCode: "photo_replaced_30_days" as const, from: photo.replacedAt, days: 30 },
      { reasonCode: "former_employee_photo_90_days" as const, from: photo.terminatedAt, days: 90 },
    ].flatMap(({ reasonCode, from, days }) => {
      const time = from ? Date.parse(from) : Number.NaN;
      return Number.isFinite(time) ? [{ reasonCode, eligibilityAt: new Date(time + days * 86_400_000).toISOString() }] : [];
    }).sort((left, right) => Date.parse(left.eligibilityAt) - Date.parse(right.eligibilityAt));
    const eligibility = candidates[0] ?? { reasonCode: null, eligibilityAt: null };
    const activeLegalHold = Boolean(photo.activeLegalHold);
    const activeException = Boolean(photo.activeException);
    return {
      photoId: photo.photoId, contentType: photo.contentType, byteSize: photo.byteSize, uploadedAt: photo.uploadedAt, replacedAt: photo.replacedAt,
      dispositionStatus: photo.dispositionStatus, ...eligibility,
      activeLegalHold, activeException,
      eligible: photo.dispositionStatus !== "disposed" && !activeLegalHold && !activeException
        && Boolean(eligibility.eligibilityAt && Date.parse(eligibility.eligibilityAt) <= now),
    };
  });
  const photoDispositionEnabled = actor.user.role === "owner" && (synthetic
    ? context.env.APP_ENV === "development"
    : String(context.env.PROTECTED_PRIVACY_ENABLED) === "true"
      && (context.env.APP_ENV === "staging" || context.env.APP_ENV === "production" && String(context.env.PRIVACY_POLICY_APPROVED) === "true"));
  context.header("Cache-Control", "no-store");
  return context.json(AdminEmployeeHistorySchema.parse({ employeeId: access.employeeId, history: result.results,
    profilePhotos: photos, photoDispositionEnabled }));
});

employeesAdminApi.put("/admin/employees/:id/photo", async (context) => {
  const access = await authorizeRoster(context, "employees:write", true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  if (actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "Only an owner or manager can update employee photos.", 403);
  }
  const photoWriteEnabled = synthetic || protectedEmployeePhotoWriteAuthorized(context.env);
  if (!photoWriteEnabled) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  if (context.req.header("x-employee-photo-consent") !== "confirmed") {
    return apiFailure(context, "INVALID_REQUEST", "Confirm the employee's permission before uploading a profile photo.", 422);
  }
  const contentType = context.req.header("content-type")?.split(";")[0]?.trim() ?? "";
  if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Use a JPEG, PNG, or WebP profile photo.", 415);
  }
  const body = await readBoundedBytes(context.req.raw, maxEmployeePhotoBytes);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The profile photo exceeds the 5 MB limit.", 413);
  if (body.kind !== "valid" || !body.bytes.length) return apiFailure(context, "INVALID_REQUEST", "Attach one profile photo.", 400);
  const image = await inspectImage(body.bytes, contentType);
  if (!image) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Use a valid JPEG, PNG, or WebP image.", 415);
  const bucket = context.env.PRIVATE_MEDIA;
  if (!bucket) return apiFailure(context, "SERVICE_UNAVAILABLE", "Private employee photo storage is unavailable.", 503);
  const id = context.req.param("id");
  const employee = await context.env.DB!.prepare(`SELECT 1 AS allowed FROM employee_records employee
    WHERE employee.id = ? AND (? = 'owner' OR employee.supervisor_user_id = ?)
      AND (? = 'owner' OR employee.classification IN ('S', 'R', 'C'))
      AND employee.employment_status NOT IN ('resigned', 'suspended') AND employee.is_synthetic = ?`)
    .bind(id, actor.user.role, actor.user.id, actor.user.role, Number(synthetic)).first<{ allowed: number }>();
  if (!employee) return apiFailure(context, "NOT_FOUND", "The employee record was not found or is not in your scope.", 404);

  const now = new Date().toISOString();
  const photoId = crypto.randomUUID();
  const extension = image.mime === "image/jpeg" ? "jpg" : image.mime.slice("image/".length);
  const objectKey = `private/employee-media/v1/${photoId}/${crypto.randomUUID()}.${extension}`;
  const sha256 = await hashPhoto(body.bytes);
  try {
    await bucket.put(objectKey, body.bytes, { httpMetadata: {
      contentType: image.mime, contentDisposition: `inline; filename="employee-photo-${photoId}.${extension}"`, cacheControl: "private, no-store",
    }, customMetadata: { photoId, sha256 } });
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Private employee photo storage could not save the image.", 503);
  }
  try {
    const result = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE employee_profile_photos SET replaced_by = ?, replaced_at = ?
        WHERE employee_record_id = ? AND is_synthetic = ? AND replaced_at IS NULL AND EXISTS (
          SELECT 1 FROM employee_records employee WHERE employee.id = ?
            AND (? = 'owner' OR employee.supervisor_user_id = ?)
            AND (? = 'owner' OR employee.classification IN ('S', 'R', 'C'))
            AND employee.employment_status NOT IN ('resigned', 'suspended') AND employee.is_synthetic = ?)`)
        .bind(actor.user.id, now, id, Number(synthetic), id, actor.user.role, actor.user.id, actor.user.role, Number(synthetic)),
      context.env.DB!.prepare(`INSERT INTO employee_profile_photos
        (id, employee_record_id, object_key, content_type, byte_size, sha256, uploaded_by, uploaded_at, is_synthetic)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (
          SELECT 1 FROM employee_records employee WHERE employee.id = ?
            AND (? = 'owner' OR employee.supervisor_user_id = ?)
            AND (? = 'owner' OR employee.classification IN ('S', 'R', 'C'))
            AND employee.employment_status NOT IN ('resigned', 'suspended') AND employee.is_synthetic = ?)`)
        .bind(photoId, id, objectKey, image.mime, body.bytes.byteLength, sha256, actor.user.id, now, Number(synthetic),
          id, actor.user.role, actor.user.id, actor.user.role, Number(synthetic)),
      context.env.DB!.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'employee.profile-photo.uploaded', 'employee_record', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM employee_profile_photos WHERE id = ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ contentType: image.mime, byteSize: body.bytes.byteLength, consentConfirmed: true }), photoId),
    ]);
    if (result[1]?.meta.changes !== 1 || result[2]?.meta.changes !== 1) {
      await bucket.delete(objectKey).catch(() => undefined);
      return apiFailure(context, "CONFLICT", "The employee or profile photo changed. Reload and try again.", 409);
    }
  } catch {
    await bucket.delete(objectKey).catch(() => undefined);
    return apiFailure(context, "CONFLICT", "The profile photo could not be recorded. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(EmployeeProfilePhotoMutationSchema.parse({ contentType: image.mime, byteSize: body.bytes.byteLength, uploadedAt: now }), 201);
});

employeesAdminApi.get("/admin/employees/:id/photo", async (context) => {
  const access = await authorizeRoster(context, "employees:read");
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  if (actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "Only an owner or manager can view employee photos.", 403);
  }
  const photo = await context.env.DB!.prepare(`SELECT photo.object_key AS objectKey, photo.content_type AS contentType,
      photo.byte_size AS byteSize FROM employee_profile_photos photo
    JOIN employee_records employee ON employee.id = photo.employee_record_id
    WHERE employee.id = ? AND photo.is_synthetic = ? AND photo.replaced_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM employee_retention_dispositions disposition
        WHERE disposition.photo_id = photo.id AND disposition.status = 'disposed')
      AND (? = 'owner' OR employee.supervisor_user_id = ?)
      AND (? = 'owner' OR employee.classification IN ('S', 'R', 'C')) AND employee.is_synthetic = ? LIMIT 1`)
    .bind(context.req.param("id"), Number(synthetic), actor.user.role, actor.user.id, actor.user.role, Number(synthetic))
    .first<{ objectKey: string; contentType: string; byteSize: number }>();
  if (!photo) return apiFailure(context, "NOT_FOUND", "The employee photo was not found or is not in your scope.", 404);
  const object = await context.env.PRIVATE_MEDIA?.get(photo.objectKey);
  if (!object) return apiFailure(context, "SERVICE_UNAVAILABLE", "Private employee photo storage is unavailable.", 503);
  return context.body(object.body, 200, {
    "Cache-Control": "private, no-store", "Content-Disposition": "inline", "Content-Length": String(photo.byteSize),
    "Content-Type": photo.contentType, "X-Content-Type-Options": "nosniff",
  });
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
    WHERE employee.id = ? AND employee.is_synthetic = 1 AND (? = 'owner' OR employee.supervisor_user_id = ?) LIMIT 1`)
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

employeesAdminApi.post("/admin/employees/:id/protected-pin-setup", async (context) => {
  const flags = context.env as Env & { PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED?: string };
  const actor = await getProtectedActor(context, protectedEmployeePinSetupAuthorized(context.env)
    && String(flags.PROTECTED_EMPLOYEE_PIN_SETUP_ENABLED) === "true", "employees:write", true, "configuration");
  if (actor instanceof Response) return actor;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "Employee access revision is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
    "Check the employee access request.", body.kind === "too-large" ? 413 : 400);
  const parsed = EmployeePinResetInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Reload the employee record before opening PIN setup.", 422);

  const id = context.req.param("id");
  const employee = await context.env.DB!.prepare(`SELECT employee.id, employee.employee_id AS employeeId,
      employee.classification, employee.user_id AS userId, employee.employment_status AS employmentStatus,
      employee.revision, employee.email, user.status AS userStatus, user.auth_provider AS authProvider,
      user.is_synthetic AS userIsSynthetic, user.role AS userRole,
      credential.credential_revision AS credentialRevision, credential.setup_requested_at AS setupRequestedAt,
      credential.activated_at AS activatedAt
    FROM employee_records employee
    LEFT JOIN users user ON user.id = employee.user_id
    LEFT JOIN employee_auth_credentials credential ON credential.employee_record_id = employee.id
    WHERE employee.id = ? AND employee.is_synthetic = 0
      AND (? = 'owner' OR (employee.supervisor_user_id = ? AND employee.classification IN ('S', 'R', 'C')))
    LIMIT 1`).bind(id, actor.user.role, actor.user.id).first<{
      id: string; employeeId: string; classification: EmployeeClassification; userId: string | null;
      employmentStatus: string; revision: number; email: string; userStatus: string | null;
      authProvider: string | null; userIsSynthetic: number | null; userRole: string | null;
      credentialRevision: number | null; setupRequestedAt: string | null; activatedAt: string | null;
    }>();
  if (!employee) return apiFailure(context, "NOT_FOUND", "The employee record was not found or is not in your scope.", 404);
  if (employee.classification === "O" || !mayManageClassification(actor.user.role, employee.classification)) {
    return apiFailure(context, "FORBIDDEN", "Only an owner can open manager PIN setup; owner identities do not use employee PINs.", 403);
  }
  if (employee.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The employee record changed. Reload before opening PIN setup.", 409);
  if (["resigned", "suspended"].includes(employee.employmentStatus)) {
    return apiFailure(context, "CONFLICT", "Reinstate the employee before opening PIN setup.", 409);
  }
  if (employee.userId && (employee.userIsSynthetic !== 0 || employee.authProvider !== "development"
    || employee.userRole !== (employee.classification === "M" ? "manager" : "staff") || employee.userStatus !== "active")) {
    return apiFailure(context, "CONFLICT", "The employee account is not in an active protected state.", 409);
  }

  const now = new Date().toISOString();
  if (employee.setupRequestedAt && Date.parse(employee.setupRequestedAt) > Date.now() - 60_000) return apiFailure(context, "RATE_LIMITED", "Too many PIN setup requests. Try again later.", 429);
  const requestId = crypto.randomUUID();
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const minuteAgo = new Date(Date.now() - 60_000).toISOString();
  const rateLimit = await context.env.DB!.prepare(`INSERT INTO auth_email_rate_limits
      (user_id, window_started_at, request_count, last_requested_at, last_request_id)
    VALUES (?, ?, 1, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      window_started_at = CASE WHEN auth_email_rate_limits.window_started_at <= ? THEN excluded.window_started_at ELSE auth_email_rate_limits.window_started_at END,
      request_count = CASE WHEN auth_email_rate_limits.window_started_at <= ? THEN 1 ELSE auth_email_rate_limits.request_count + 1 END,
      last_requested_at = excluded.last_requested_at, last_request_id = excluded.last_request_id
    WHERE auth_email_rate_limits.window_started_at <= ? OR (auth_email_rate_limits.request_count < 5
      AND auth_email_rate_limits.last_requested_at <= ?)`)
    .bind(actor.user.id, now, now, requestId, hourAgo, hourAgo, hourAgo, minuteAgo).run();
  if (rateLimit.meta.changes !== 1) return apiFailure(context, "RATE_LIMITED", "Too many PIN setup requests. Try again later.", 429);

  const setupCode = randomToken();
  const setupTokenHash = await digest(setupCode);
  const setupExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const revision = employee.revision + 1;
  const operationId = crypto.randomUUID();
  const db = context.env.DB!;
  const credentialMutation = employee.credentialRevision === null
    ? db.prepare(`INSERT INTO employee_auth_credentials
        (employee_record_id, setup_expires_at, setup_token_hash, setup_requested_at, setup_employee_revision,
         reset_by, created_at, updated_at, last_operation_id)
      SELECT id, ?, ?, ?, ?, ?, ?, ?, ? FROM employee_records WHERE id = ? AND is_synthetic = 0 AND revision = ?
        AND employment_status NOT IN ('resigned', 'suspended')`)
      .bind(setupExpiresAt, setupTokenHash, now, revision, actor.user.id, now, now, operationId, id, employee.revision)
    : db.prepare(`UPDATE employee_auth_credentials SET setup_expires_at = ?, setup_token_hash = ?,
        setup_requested_at = ?, setup_employee_revision = ?, activated_at = NULL, pin_salt = NULL, pin_hash = NULL,
        pin_iterations = NULL, failed_attempts = 0, locked_until = NULL, reset_by = ?, updated_at = ?,
        credential_revision = credential_revision + 1, last_operation_id = ?
      WHERE employee_record_id = ? AND credential_revision = ? AND EXISTS (SELECT 1 FROM employee_records
        WHERE id = ? AND is_synthetic = 0 AND revision = ? AND employment_status NOT IN ('resigned', 'suspended'))`)
      .bind(setupExpiresAt, setupTokenHash, now, revision, actor.user.id, now, operationId,
        id, employee.credentialRevision, id, employee.revision);
  const statements = [credentialMutation,
    db.prepare(`UPDATE employee_records SET revision = ?, updated_at = ?
      WHERE id = ? AND is_synthetic = 0 AND revision = ? AND EXISTS (SELECT 1 FROM employee_auth_credentials
        WHERE employee_record_id = ? AND last_operation_id = ? AND setup_token_hash = ?)`)
      .bind(revision, now, id, employee.revision, id, operationId, setupTokenHash),
    db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id IS NOT NULL AND user_id IS ? AND revoked_at IS NULL
      AND EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
      .bind(now, employee.userId, id, revision),
    db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'employee.auth.pin.setup.opened', 'employee_record', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND is_synthetic = 0 AND revision = ?)
        AND EXISTS (SELECT 1 FROM employee_auth_credentials WHERE employee_record_id = ? AND last_operation_id = ? AND setup_token_hash = ?)`)
      .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
        JSON.stringify({ employeeId: employee.employeeId, setupExpiresAt, previousPinActive: Boolean(employee.activatedAt) }),
        id, revision, id, operationId, setupTokenHash)];
  let result;
  try { result = await db.batch(statements); }
  catch { return apiFailure(context, "CONFLICT", "The employee access state changed. Reload and try again.", 409); }
  if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
    return apiFailure(context, "CONFLICT", "The employee access state changed. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(ProtectedEmployeePinSetupIssueSchema.parse({ employeeId: employee.employeeId,
    setupExpiresAt, pinSetupStatus: "pending", revision, setupCode }));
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
    WHERE employee.id = ? AND employee.is_synthetic = 1 AND (? = 'owner' OR employee.supervisor_user_id = ?) LIMIT 1`)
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
  const access = await authorizeRoster(context, "employees:write", true);
  if (access instanceof Response) return access;
  const { actor, synthetic } = access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the employee change.", body.kind === "too-large" ? 413 : 400);
  const parsed = EmployeeEditInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the employee change and revision.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "employee", [issue.message]])));
  if (!mayManageClassification(actor.user.role, parsed.data.classification)) return apiFailure(context, "FORBIDDEN", "Only an owner can assign a manager or owner classification.", 403);

  const id = context.req.param("id");
  const current = await context.env.DB!.prepare(`SELECT employee_id AS employeeId, classification, revision,
      user_id AS userId, email, employment_status AS employmentStatus
    FROM employee_records WHERE id = ? AND (? = 'owner' OR supervisor_user_id = ?)
      AND (? = 'owner' OR classification IN ('S', 'R', 'C')) AND is_synthetic = ?`)
    .bind(id, actor.user.role, actor.user.id, actor.user.role, Number(synthetic)).first<{
      employeeId: string; classification: EmployeeClassification; revision: number; userId: string | null; email: string; employmentStatus: string;
    }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The employee record was not found or is not in your scope.", 404);
  if (current.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The employee record changed. Reload before saving.", 409);

  const classificationChanged = current.classification !== parsed.data.classification;
  if (!synthetic && current.userId && classificationChanged) {
    return apiFailure(context, "CONFLICT", "An enrolled employee's classification cannot change through roster editing.", 409);
  }
  if (!synthetic && current.userId && parsed.data.email !== current.email) {
    return apiFailure(context, "CONFLICT", "Verify the replacement employee email before changing this account.", 409);
  }
  const employmentStatusChanged = current.employmentStatus !== parsed.data.employmentStatus;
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
      AND (? = 0 OR EXISTS (SELECT 1 FROM employee_id_sequences WHERE prefix = ? AND next_number = ?))
      AND (user_id IS NULL OR EXISTS (SELECT 1 FROM users existing_user WHERE existing_user.id = employee_records.user_id
        AND existing_user.auth_provider = 'development' AND existing_user.is_synthetic = ?))
      AND is_synthetic = ?`)
    .bind(nextEmployeeId, parsed.data.classification, parsed.data.fullName, parsed.data.nickname, parsed.data.email,
      parsed.data.phone, parsed.data.position, parsed.data.employmentStartedOn, parsed.data.internalNotes,
      parsed.data.employmentStatus, now, id, parsed.data.expectedRevision, actor.user.role, actor.user.id,
      actor.user.role, parsed.data.classification, Number(classificationChanged), parsed.data.classification,
      sequence ? sequence.nextNumber + 1 : 0, Number(synthetic), Number(synthetic)));
  statements.push(context.env.DB!.prepare(`UPDATE users SET email = ?, display_name = ?,
      role = CASE WHEN ? = 'M' THEN 'manager' WHEN ? IN ('S', 'R', 'C') THEN 'staff' ELSE role END,
      revision = revision + 1, updated_at = ?
    WHERE id = ? AND auth_provider = 'development' AND is_synthetic = ? AND EXISTS
      (SELECT 1 FROM employee_records WHERE id = ? AND revision = ? AND employee_id = ? AND user_id = users.id)`)
    .bind(parsed.data.email, parsed.data.fullName, parsed.data.classification, parsed.data.classification, now,
      current.userId, Number(synthetic), id, parsed.data.expectedRevision + 1, nextEmployeeId));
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
    .bind(crypto.randomUUID(), actor.user.id, classificationChanged ? "employee.classification.changed"
      : employmentStatusChanged ? "employee.employment.status.changed" : "employee.updated",
      id, context.get("requestId"), now, JSON.stringify({
        revision: parsed.data.expectedRevision + 1, classification: parsed.data.classification,
        employmentStatus: parsed.data.employmentStatus,
        ...(employmentStatusChanged ? { previousEmploymentStatus: current.employmentStatus } : {}),
      }),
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

async function authorizeRoster(context: RequestContext, capability: string, mutation = false) {
  const synthetic = isLocalDevelopment(context);
  const rosterEnabled = String((context.env as Env & { PROTECTED_EMPLOYEE_ROSTER_ENABLED?: string }).PROTECTED_EMPLOYEE_ROSTER_ENABLED) === "true";
  if (!context.env.DB) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  if (!synthetic) {
    const actor = await getProtectedActor(context, rosterEnabled, capability, mutation, "configuration");
    return actor instanceof Response ? actor : { actor, synthetic: false };
  }
  const actor = await getActor(context, { allowProtected: true });
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage employee records.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "You cannot access employee records.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return { actor, synthetic };
}

async function hashPhoto(bytes: Uint8Array) {
  const input = new Uint8Array(bytes.byteLength);
  input.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", input.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
