import { Hono } from "hono";
import { z } from "zod";
import {
  PrivacyAdminResponseSchema,
  PrivacyExceptionInputSchema,
  PrivacyHoldInputSchema,
  PrivacyPolicyDraftInputSchema,
  FeedbackRetentionDraftSchema, FeedbackRetentionActivateSchema, FeedbackRetentionRetireSchema,
  FeedbackRetentionManagementSchema, FeedbackRetentionResultSchema,
  PrivacyRequestDetailSchema,
  PrivacyRequestInputSchema,
  PrivacyRequestResultSchema,
  PrivacyResolveInputSchema,
  PrivacyVerifyInputSchema,
  EmployeeRetentionDispositionInputSchema,
  EmployeeRetentionDispositionResultSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, getProtectedActor, validCsrf, type Actor, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";
import { protectedFeedbackAuthorized } from "../runtime/environment-policy";

const ledgerPrefix = "private/privacy-tombstones/v1/";
const evidenceDispositionPrefix = "private/privacy-dispositions/v1/payment-evidence/";
const retentionDayMs = 86_400_000;
const recordTypes = ["reservation", "feedback", "staff"] as const;
type RecordType = typeof recordTypes[number];
type RequestRecordType = RecordType | "payment_evidence";
type Operation = "delete" | "anonymize" | "offboard";
const ledgerSchema = z.object({
  version: z.literal(1), recordType: z.enum(recordTypes), targetHash: z.string().regex(/^[a-f0-9]{64}$/),
  operation: z.enum(["delete", "anonymize", "offboard", "revoke_token"]), requestId: z.string().uuid(),
  requestCreatedAt: z.string().datetime(), isSynthetic: z.boolean(),
}).strict();
const evidenceDispositionLedgerSchema = z.object({
  version: z.literal(1), recordType: z.literal("payment_evidence"), targetHash: z.string().regex(/^[a-f0-9]{64}$/),
  authorizedAt: z.string().datetime(), isSynthetic: z.literal(true),
}).strict();

type Target = { id: string; revision: number; isSynthetic: boolean; role?: string; tokenRevoked?: string | null };
type PrivacyPolicyRow = {
  id: string; recordType: RecordType; purpose: string; retentionDays: number | null;
  state: "draft" | "active" | "retired"; revision: number; approvedAt: string | null; isSynthetic: number | boolean;
};
type PrivacyRequestRow = {
  id: string; idempotencyKey: string; requestType: "access" | "correction" | Operation | "revoke_token";
  recordType: RequestRecordType; targetId: string | null; targetHash: string; targetRevision: number;
  correctionJson: string | null; identityStatus: "pending" | "verified" | "rejected";
  status: "open" | "approved" | "completed" | "denied"; decisionCode: string | null;
  isSynthetic: number; createdAt: string; revision: number; approvedBy: string | null;
};

export const privacyApi = new Hono<RequestEnvironment>();

privacyApi.post("/admin/privacy/protected/retention-preview", async (context) => {
  const actor = await getProtectedActor(
    context, String(context.env.PROTECTED_PRIVACY_ENABLED) === "true", "privacy:read", true,
  );
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "This account cannot access protected privacy tools.", 403);
  }
  const input = await readInput(context, z.object({}).strict(), 1024);
  if (input instanceof Response) return input;
  try {
    const now = new Date().toISOString();
    const policies = await context.env.DB!.prepare(`SELECT record_type AS recordType, retention_days AS retentionDays,
        state, revision, approved_by AS approvedBy, approved_at AS approvedAt
      FROM retention_policies WHERE is_synthetic = 0 AND record_type IN ('reservation', 'feedback')
      ORDER BY record_type, CASE WHEN record_type = 'feedback' AND state = 'active' THEN 0 ELSE 1 END, revision DESC`).all<{
        recordType: "reservation" | "feedback"; retentionDays: number | null;
        state: "draft" | "active" | "retired"; revision: number; approvedBy: string | null; approvedAt: string | null;
      }>();
    const latest = new Map<string, (typeof policies.results)[number]>();
    for (const policy of policies.results) if (!latest.has(policy.recordType)) latest.set(policy.recordType, policy);
    const records = await Promise.all((['reservation', 'feedback'] as const).map(async (recordType) => {
      const policy = latest.get(recordType);
      const previewable = typeof policy?.retentionDays === "number"
        && (policy.state === "draft" || (policy.state === "active" && Boolean(policy.approvedBy && policy.approvedAt)));
      return {
        recordType,
        policyStatus: !policy ? "missing" : policy.state,
        policyRevision: policy?.revision ?? null,
        retentionDays: policy?.retentionDays ?? null,
        eligibleCount: previewable ? await countRetentionEligible(context, recordType, policy.retentionDays!, false) : 0,
      };
    }));
    await audit(context, actor, "privacy.retention.previewed", "protected-actual-retention",
      { scope: "actual", previewOnly: true, at: now, records }, now).run();
    context.header("Cache-Control", "no-store");
    return context.json({
      scope: "actual", environment: context.env.APP_ENV, previewOnly: true, deletionPerformed: false, asOf: now, records,
      exclusions: { paymentEvidence: "manual_owner_disposition_360_days", financialRecords: "excluded_pending_legal_retention_policy",
        employeePhotos: "listed_in_employee_history_and_manual_owner_disposition", employeeMetadata: "excluded_pending_actual_employee_metadata_lifecycle" },
    });
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The protected retention preview is temporarily unavailable.", 503);
  }
});

// Only the actual feedback scope authorized by the existing feedback runtime is eligible.
// This must not be used as a general replacement for the development-only owner helper.
async function feedbackPolicyOwner(context: RequestContext, mutation = false) {
  const actor = await getProtectedActor(context, protectedFeedbackAuthorized(context.env),
    mutation ? "privacy:write" : "privacy:read", mutation);
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can manage feedback retention policies.", 403);
  return actor;
}

const feedbackPolicyPath = "/admin/privacy/protected/feedback-policies";
const feedbackPolicyScope = "record_type = 'feedback' AND is_synthetic = 0";

privacyApi.get(feedbackPolicyPath, async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await feedbackPolicyOwner(context);
  if (actor instanceof Response) return actor;
  try {
    const rows = await context.env.DB!.prepare(`SELECT id, purpose, retention_days AS retentionDays, state, revision,
        approved_at AS approvedAt FROM retention_policies WHERE ${feedbackPolicyScope}
        ORDER BY CASE state WHEN 'active' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, created_at DESC, id DESC LIMIT 100`)
      .all<PrivacyPolicyRow>();
    const active = rows.results.find((row) => row.state === "active");
    const eligibleCount = active?.approvedAt && active.retentionDays !== null
      ? await countRetentionEligible(context, "feedback", active.retentionDays, false) : null;
    return context.json(FeedbackRetentionManagementSchema.parse({
      activationAllowed: privacyPolicyApproved(context), policies: rows.results, eligibleCount,
    }));
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Feedback retention policies are temporarily unavailable.", 503); }
});

privacyApi.post(feedbackPolicyPath, async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await feedbackPolicyOwner(context, true);
  if (actor instanceof Response) return actor;
  const input = await readInput(context, FeedbackRetentionDraftSchema, 4096);
  if (input instanceof Response) return input;
  const db = context.env.DB!;
  const id = crypto.randomUUID(), now = new Date().toISOString();
  try {
    await db.batch([
      db.prepare(`INSERT INTO retention_policies (id, record_type, purpose, retention_days, state, is_synthetic, created_at, updated_at)
        VALUES (?, 'feedback', ?, ?, 'draft', 0, ?, ?)`)
        .bind(id, input.purpose, input.retentionDays, now, now),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'privacy.policy.drafted', 'retention_policy', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ recordType: "feedback", isSynthetic: false, revision: 1 })),
    ]);
    return context.json(FeedbackRetentionResultSchema.parse({ id, state: "draft", revision: 1 }), 201);
  } catch { return apiFailure(context, "CONFLICT", "The feedback retention draft could not be saved.", 409); }
});

// The first statement records a uniquely identified authorization event only if the current
// draft AND the current active policy match the owner's reviewed snapshot. All subsequent
// updates are conditioned on that event in the same atomic D1 batch. No event on conflict.
privacyApi.post(`${feedbackPolicyPath}/:id/activate`, async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await feedbackPolicyOwner(context, true);
  if (actor instanceof Response) return actor;
  if (!privacyPolicyApproved(context)) return apiFailure(context, "SERVICE_UNAVAILABLE", "Owner/legal privacy policy approval is required before activation.", 503);
  const input = await readInput(context, FeedbackRetentionActivateSchema, 2048);
  if (input instanceof Response) return input;
  const db = context.env.DB!;
  const id = context.req.param("id"), now = new Date().toISOString(), eventId = crypto.randomUUID();
  const active = input.expectedActive;
  const activeGuard = active
    ? `EXISTS (SELECT 1 FROM retention_policies WHERE ${feedbackPolicyScope} AND state = 'active' AND id = ? AND revision = ?)`
    : `NOT EXISTS (SELECT 1 FROM retention_policies WHERE ${feedbackPolicyScope} AND state = 'active')`;
  const eventGuard = "EXISTS (SELECT 1 FROM audit_events WHERE id = ?)";
  try {
    const results = await db.batch([
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'privacy.policy.activated', 'retention_policy', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM retention_policies WHERE ${feedbackPolicyScope} AND id = ? AND state = 'draft'
          AND revision = ? AND retention_days IS NOT NULL) AND ${activeGuard} RETURNING id`)
        .bind(eventId, actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ recordType: "feedback", isSynthetic: false, revision: input.expectedRevision + 1, replaced: active }),
          id, input.expectedRevision, ...(active ? [active.id, active.revision] : [])),
      db.prepare(`UPDATE retention_policies SET state = 'retired', revision = revision + 1, updated_at = ?
        WHERE ${feedbackPolicyScope} AND state = 'active' AND ${eventGuard} RETURNING id`).bind(now, eventId),
      db.prepare(`UPDATE retention_policies SET state = 'active', approved_by = ?, approved_at = ?, revision = revision + 1, updated_at = ?
        WHERE ${feedbackPolicyScope} AND id = ? AND state = 'draft' AND revision = ? AND retention_days IS NOT NULL
          AND ${eventGuard} RETURNING id`).bind(actor.user.id, now, now, id, input.expectedRevision, eventId),
    ]);
    if (results[0]?.results?.length !== 1 || results[1]?.results?.length !== (active ? 1 : 0) || results[2]?.results?.length !== 1) {
      return apiFailure(context, "CONFLICT", "The reviewed policy changed. Reload before activating.", 409);
    }
    return context.json(FeedbackRetentionResultSchema.parse({ id, state: "active", revision: input.expectedRevision + 1 }));
  } catch { return apiFailure(context, "CONFLICT", "The feedback retention policy could not be activated.", 409); }
});

// Retiring a policy never deletes feedback. With no approved active policy, new actual intake
// is unconfigured through the existing feedback prerequisite query. Holds/exceptions remain intact.
privacyApi.post(`${feedbackPolicyPath}/:id/retire`, async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await feedbackPolicyOwner(context, true);
  if (actor instanceof Response) return actor;
  const input = await readInput(context, FeedbackRetentionRetireSchema, 1024);
  if (input instanceof Response) return input;
  const db = context.env.DB!;
  const id = context.req.param("id"), now = new Date().toISOString(), eventId = crypto.randomUUID();
  try {
    const results = await db.batch([
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'privacy.policy.retired', 'retention_policy', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM retention_policies WHERE ${feedbackPolicyScope} AND id = ?
          AND state IN ('draft', 'active') AND revision = ?) RETURNING id`)
        .bind(eventId, actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ recordType: "feedback", isSynthetic: false, revision: input.expectedRevision + 1 }), id, input.expectedRevision),
      db.prepare(`UPDATE retention_policies SET state = 'retired', revision = revision + 1, updated_at = ?
        WHERE ${feedbackPolicyScope} AND id = ? AND state IN ('draft', 'active') AND revision = ?
          AND EXISTS (SELECT 1 FROM audit_events WHERE id = ?) RETURNING id`).bind(now, id, input.expectedRevision, eventId),
    ]);
    if (results[0]?.results?.length !== 1 || results[1]?.results?.length !== 1) return apiFailure(context, "CONFLICT", "The policy changed. Reload before retiring.", 409);
    return context.json(FeedbackRetentionResultSchema.parse({ id, state: "retired", revision: input.expectedRevision + 1 }));
  } catch { return apiFailure(context, "CONFLICT", "The feedback retention policy could not be retired.", 409); }
});

privacyApi.get("/admin/privacy", async (context) => {
  const actor = await owner(context);
  if (actor instanceof Response) return actor;
  try {
    const db = context.env.DB!;
    const synthetic = Number(context.env.APP_ENV !== "production");
    const [policies, inventory, requests, holds, exceptions] = await Promise.all([
      db.prepare(`SELECT id, record_type AS recordType, purpose, retention_days AS retentionDays, state, revision,
          approved_at AS approvedAt, is_synthetic AS isSynthetic
        FROM retention_policies WHERE is_synthetic = ? ORDER BY record_type, revision DESC`).bind(synthetic).all<PrivacyPolicyRow>(),
      db.prepare(`SELECT id, record_type AS recordType, source_table AS sourceTable, purpose,
          contains_personal_data AS containsPersonalData, access_class AS accessClass, retention_class AS retentionClass
        FROM privacy_data_inventory ORDER BY record_type`).all<Record<string, unknown>>(),
      db.prepare(`SELECT request.id, request.request_type AS requestType, request.record_type AS recordType,
          request.target_id AS targetReference,
          request.identity_status AS identityStatus, request.status, request.decision_code AS decisionCode,
          request.assigned_to AS assignedTo, request.revision, request.created_at AS createdAt,
          request.resolved_at AS resolvedAt,
          CASE WHEN request.record_type = 'payment_evidence' THEN EXISTS (
            SELECT 1 FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = request.target_id
              AND hold.active = 1 AND hold.is_synthetic = request.is_synthetic)
            ELSE EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = request.record_type
              AND hold.record_id = request.target_id AND hold.active = 1 AND hold.is_synthetic = request.is_synthetic)
          END AS legalHold
        FROM privacy_requests request WHERE request.is_synthetic = ?
        ORDER BY CASE request.status WHEN 'open' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, request.created_at DESC LIMIT 200`)
        .bind(synthetic).all<Record<string, unknown>>(),
      db.prepare(`SELECT id, record_type AS recordType, record_id AS recordId, reason_code AS reasonCode, active, revision, created_at AS createdAt
        FROM privacy_legal_holds WHERE is_synthetic = ? ORDER BY active DESC, created_at DESC LIMIT 100`).bind(synthetic).all<Record<string, unknown>>(),
      db.prepare(`SELECT id, record_type AS recordType, reason_code AS reasonCode, expires_at AS expiresAt, active, revision, created_at AS createdAt
        FROM privacy_retention_exceptions WHERE is_synthetic = ? ORDER BY active DESC, created_at DESC LIMIT 100`).bind(synthetic).all<Record<string, unknown>>(),
    ]);
    const policyRows: PrivacyPolicyRow[] = policies.results.map((row) => ({ ...row, isSynthetic: Boolean(row.isSynthetic) }));
    const active = new Map(policyRows.filter((row) => row.state === "active").map((row) => [String(row.recordType), row]));
    const eligibleCounts = Object.fromEntries(await Promise.all(recordTypes.map(async (recordType) => {
      const policy = active.get(recordType);
      if (!policy || typeof policy.retentionDays !== "number") return [recordType, 0] as const;
      return [recordType, await countRetentionEligible(context, recordType, policy.retentionDays, Boolean(policy.isSynthetic))] as const;
    }))) as Record<RecordType, number>;
    const configured = recordTypes.every((type) => active.has(type));
    const externalApproval = context.env.APP_ENV !== "production" || privacyPolicyApproved(context);
    const employeeRetention = await loadEmployeeRetention(context);
    context.header("Cache-Control", "no-store");
    return context.json(PrivacyAdminResponseSchema.parse({
      policyActivationAllowed: externalApproval && configured,
      policies: policyRows,
      inventory: inventory.results.map((row) => ({ ...row, containsPersonalData: Boolean(row.containsPersonalData) })),
      requests: requests.results.map((row) => ({ ...row, legalHold: Boolean(row.legalHold) })),
      holds: holds.results.map((row) => ({ ...row, active: Boolean(row.active) })),
      exceptions: exceptions.results.map((row) => ({ ...row, active: Boolean(row.active) })),
      retention: { configured, eligibleCounts, ...employeeRetention },
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Privacy management is temporarily unavailable.", 503);
  }
});

privacyApi.post("/admin/privacy/employee-photos/:id/dispose", async (context) => {
  const actor = await employeePhotoDispositionOwner(context);
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can authorize employee photo disposition.", 403);
  const synthetic = !("executionScope" in actor);
  if ((synthetic && context.env.APP_ENV !== "development")
    || (!synthetic && context.env.APP_ENV !== "staging" && context.env.APP_ENV !== "production")
    || (!synthetic && context.env.APP_ENV === "production" && !privacyPolicyApproved(context))) {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  const bucket = context.env.PRIVATE_MEDIA;
  if (!bucket) return apiFailure(context, "SERVICE_UNAVAILABLE", "Private employee photo storage is unavailable.", 503);
  const input = await readInput(context, EmployeeRetentionDispositionInputSchema, 1024);
  if (input instanceof Response) return input;
  const db = context.env.DB!;
  const photoId = context.req.param("id");
  const row = await loadPhotoDisposition(db, photoId, synthetic);
  if (!row) return apiFailure(context, "NOT_FOUND", "The employee photo was not found.", 404);
  if (row.dispositionStatus === "disposed") {
    return context.json(EmployeeRetentionDispositionResultSchema.parse({ id: photoId, dispositionType: "employee_photo", status: "disposed" }));
  }
  if (row.activeLegalHold || row.activeException) return apiFailure(context, "CONFLICT", "An active hold or retention exception blocks photo disposition.", 409);
  const eligibility = photoEligibility(row);
  if (!eligibility.eligibleAt || eligibility.eligibleAt !== input.expectedEligibilityAt || Date.parse(eligibility.eligibleAt) > Date.now()) {
    return apiFailure(context, "CONFLICT", "The photo has not reached its current retention eligibility date.", 409);
  }

  if (row.dispositionStatus !== "disposing") {
    const now = new Date().toISOString();
    try {
      const result = await db.batch([
        db.prepare(`INSERT INTO employee_retention_dispositions
          (id, employee_record_id, photo_id, disposition_type, reason_code, eligibility_at, status,
           requested_by, requested_at, is_synthetic)
          VALUES (?, ?, ?, 'employee_photo', ?, ?, 'disposing', ?, ?, ?)`)
          .bind(crypto.randomUUID(), row.employeeRecordId, photoId, eligibility.reasonCode!, eligibility.eligibleAt,
            actor.user.id, now, Number(synthetic)),
        employeeRetentionAudit(context, actor, "employee.profile-photo.disposition-started", row.employeeRecordId,
          { photoId, reasonCode: eligibility.reasonCode }, now,
          "SELECT 1 FROM employee_retention_dispositions WHERE photo_id = ? AND status = 'disposing' AND is_synthetic = ?",
          [photoId, Number(synthetic)]),
      ]);
      if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
        return apiFailure(context, "CONFLICT", "The photo changed or its retention eligibility was blocked.", 409);
      }
    } catch { return apiFailure(context, "CONFLICT", "The photo changed or its retention eligibility was blocked.", 409); }
  }

  try { await bucket.delete(row.objectKey); }
  catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Photo disposition is pending. Retry after private storage recovers.", 503); }
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`UPDATE employee_retention_dispositions SET status = 'disposed', disposed_by = ?, disposed_at = ?
        WHERE photo_id = ? AND status = 'disposing' AND is_synthetic = ?
          AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold JOIN employee_records employee
            ON employee.id = employee_retention_dispositions.employee_record_id
            WHERE hold.record_type = 'staff' AND hold.record_id IN (employee.id, employee.user_id)
              AND hold.active = 1 AND hold.is_synthetic = ?)
          AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception JOIN employee_records employee
            ON employee.id = employee_retention_dispositions.employee_record_id
            WHERE exception.record_type = 'staff' AND exception.record_id IN (employee.id, employee.user_id)
              AND exception.active = 1 AND exception.is_synthetic = ?
              AND (exception.expires_at IS NULL OR exception.expires_at > ?))`)
        .bind(actor.user.id, now, photoId, Number(synthetic), Number(synthetic), Number(synthetic), now),
      employeeRetentionAudit(context, actor, "employee.profile-photo.disposed", row.employeeRecordId,
        { photoId, reasonCode: eligibility.reasonCode }, now,
        "SELECT 1 FROM employee_retention_dispositions WHERE photo_id = ? AND status = 'disposed' AND is_synthetic = ?",
        [photoId, Number(synthetic)]),
    ]);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "A legal hold or retention exception now blocks photo disposition.", 409);
    }
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The photo was removed; retry to finalize its audit record.", 503); }
  return context.json(EmployeeRetentionDispositionResultSchema.parse({ id: photoId, dispositionType: "employee_photo", status: "disposed" }));
});

privacyApi.post("/admin/privacy/employees/:id/minimize", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  if (context.env.APP_ENV !== "development") return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const input = await readInput(context, EmployeeRetentionDispositionInputSchema, 1024);
  if (input instanceof Response) return input;
  const db = context.env.DB!;
  const employeeRecordId = context.req.param("id");
  const existing = await db.prepare(`SELECT id FROM employee_retention_dispositions
    WHERE employee_record_id = ? AND disposition_type = 'staff_metadata' LIMIT 1`)
    .bind(employeeRecordId).first<{ id: string }>();
  if (existing) return context.json(EmployeeRetentionDispositionResultSchema.parse({
    id: existing.id, dispositionType: "staff_metadata", status: "disposed",
  }));
  const employee = await loadStaffMetadataDisposition(db, employeeRecordId);
  if (!employee) return apiFailure(context, "NOT_FOUND", "The synthetic former employee was not found.", 404);
  if (employee.activeLegalHold || employee.activeException) return apiFailure(context, "CONFLICT", "An active hold or retention exception blocks metadata minimization.", 409);
  if (!employee.eligibleAt || employee.eligibleAt !== input.expectedEligibilityAt || Date.parse(employee.eligibleAt) > Date.now()) {
    return apiFailure(context, "CONFLICT", "Staff metadata has not reached its current retention eligibility date.", 409);
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  try {
    const result = await db.batch([
      db.prepare(`UPDATE employee_records SET full_name = 'Former employee', nickname = NULL,
        email = 'former+' || id || '@invalid.nonna.local', phone = NULL, position = 'Former employee',
        supervisor_user_id = NULL, internal_notes = NULL, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND employment_status = 'resigned' AND classification <> 'O'
          AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
            AND hold.record_id IN (employee_records.id, employee_records.user_id) AND hold.active = 1 AND hold.is_synthetic = 1)
          AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
            AND exception.record_id IN (employee_records.id, employee_records.user_id) AND exception.active = 1
            AND exception.is_synthetic = 1 AND (exception.expires_at IS NULL OR exception.expires_at > ?))`)
        .bind(now, employeeRecordId, employee.employeeRevision, now),
      db.prepare(`UPDATE users SET email = 'former+' || id || '@invalid.nonna.local', display_name = 'Former employee',
        status = 'disabled', provider_subject = NULL, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND auth_provider = 'development' AND role <> 'owner'
          AND EXISTS (SELECT 1 FROM employee_records WHERE id = ? AND user_id = users.id
            AND revision = ? AND full_name = 'Former employee')`)
        .bind(now, employee.userId, employee.userRevision, employeeRecordId, employee.employeeRevision + 1),
      db.prepare(`UPDATE account_auth_credentials SET password_salt = NULL, password_hash = NULL, password_iterations = NULL,
        verified_email_hash = NULL, email_verified_at = NULL, failed_attempts = 0, locked_until = NULL,
        revision = revision + 1, updated_at = ? WHERE user_id = ?`)
        .bind(now, employee.userId),
      db.prepare(`UPDATE employee_auth_credentials SET activated_at = NULL, pin_salt = NULL, pin_hash = NULL,
        pin_iterations = NULL, failed_attempts = 0, locked_until = NULL, credential_revision = credential_revision + 1,
        last_operation_id = ?, reset_by = ?, updated_at = ? WHERE employee_record_id = ?`)
        .bind(id, actor.user.id, now, employeeRecordId),
      db.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind(now, employee.userId),
      db.prepare(`UPDATE auth_email_tokens SET token_hash = lower(hex(randomblob(32))), email_hash = lower(hex(randomblob(32))),
        revoked_at = COALESCE(revoked_at, ?),
        delivery_status = CASE WHEN delivery_status = 'pending' THEN 'failed' ELSE delivery_status END
        WHERE user_id = ? OR employee_record_id = ?`)
        .bind(now, employee.userId, employeeRecordId),
      db.prepare(`INSERT INTO employee_retention_dispositions
        (id, employee_record_id, photo_id, disposition_type, reason_code, eligibility_at, status,
         requested_by, requested_at, disposed_by, disposed_at, is_synthetic)
        VALUES (?, ?, NULL, 'staff_metadata', 'staff_metadata_365_days', ?, 'disposed', ?, ?, ?, ?, 1)`)
        .bind(id, employeeRecordId, employee.eligibleAt, actor.user.id, now, actor.user.id, now),
      employeeRetentionAudit(context, actor, "employee.staff-metadata.minimized", employeeRecordId,
        { employeeId: employee.employeeId, reasonCode: "staff_metadata_365_days" }, now,
        "SELECT 1 FROM employee_retention_dispositions WHERE id = ? AND disposition_type = 'staff_metadata' AND status = 'disposed'", [id]),
    ]);
    if (result[0]?.meta.changes !== 1 || (employee.userId && result[1]?.meta.changes !== 1)
      || (employee.hasAccountAuthCredentials && result[2]?.meta.changes !== 1)
      || (employee.hasAuthEmailTokens && (result[5]?.meta.changes ?? 0) < 1)
      || result[6]?.meta.changes !== 1 || result[7]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The employee or retention eligibility changed. Refresh before trying again.", 409);
    }
  } catch { return apiFailure(context, "CONFLICT", "Metadata minimization could not be completed safely.", 409); }
  return context.json(EmployeeRetentionDispositionResultSchema.parse({ id, dispositionType: "staff_metadata", status: "disposed" }));
});

privacyApi.get("/admin/privacy/requests/:id", async (context) => {
  const actor = await owner(context);
  if (actor instanceof Response) return actor;
  try {
    const row = await context.env.DB!.prepare(`SELECT id, request_type AS requestType, record_type AS recordType,
      target_id AS targetReference, correction_json AS correctionJson, identity_status AS identityStatus,
      status, revision, created_at AS createdAt, is_synthetic AS isSynthetic FROM privacy_requests WHERE id = ?`)
      .bind(context.req.param("id")).first<Record<string, unknown>>();
    if (!row || (context.env.APP_ENV !== "production" && !row.isSynthetic)) return apiFailure(context, "NOT_FOUND", "The privacy request was not found.", 404);
    let correction = null;
    if (row.identityStatus === "verified" && typeof row.correctionJson === "string") {
      try { correction = JSON.parse(row.correctionJson) as Record<string, unknown>; }
      catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The correction request could not be read safely.", 503); }
    }
    context.header("Cache-Control", "no-store");
    return context.json(PrivacyRequestDetailSchema.parse({ ...row, correction }));
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The privacy request is temporarily unavailable.", 503); }
});

privacyApi.post("/admin/privacy/policies", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const parsed = await readInput(context, PrivacyPolicyDraftInputSchema, 4096);
  if (parsed instanceof Response) return parsed;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const isSynthetic = Number(context.env.APP_ENV !== "production");
  try {
    await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO retention_policies (id, record_type, purpose, retention_days, state, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'draft', ?, ?, ?)`)
        .bind(id, parsed.recordType, parsed.purpose, parsed.retentionDays, isSynthetic, now, now),
      audit(context, actor, "privacy.policy.drafted", id, { recordType: parsed.recordType, isSynthetic: Boolean(isSynthetic) }, now),
    ]);
  } catch { return apiFailure(context, "CONFLICT", "The retention policy could not be saved.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, state: "draft", revision: 1 }, 201);
});

privacyApi.post("/admin/privacy/policies/:id/activate", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const parsed = await readInput(context, z.object({ expectedRevision: z.number().int().positive() }).strict(), 1024);
  if (parsed instanceof Response) return parsed;
  const db = context.env.DB!;
  const id = context.req.param("id");
  const policy = await db.prepare("SELECT record_type AS recordType, is_synthetic AS isSynthetic, retention_days AS retentionDays FROM retention_policies WHERE id = ? AND state = 'draft'")
    .bind(id).first<{ recordType: RecordType; isSynthetic: number; retentionDays: number | null }>();
  if (!policy) return apiFailure(context, "NOT_FOUND", "The retention policy was not found.", 404);
  if (policy.retentionDays === null || !privacyPolicyGate(context.env.APP_ENV, privacyPolicyApproved(context), Boolean(policy.isSynthetic))) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "An approved retention policy is required before activation.", 503);
  }
  const now = new Date().toISOString();
  try {
    const results = await db.batch([
      db.prepare(`UPDATE retention_policies SET state = 'retired', revision = revision + 1, updated_at = ?
        WHERE record_type = ? AND is_synthetic = ? AND state = 'active'
          AND EXISTS (SELECT 1 FROM retention_policies WHERE id = ? AND state = 'draft' AND revision = ?)`)
        .bind(now, policy.recordType, policy.isSynthetic, id, parsed.expectedRevision),
      db.prepare(`UPDATE retention_policies SET state = 'active', approved_by = ?, approved_at = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND state = 'draft' AND revision = ? AND retention_days IS NOT NULL`)
        .bind(actor.user.id, now, now, id, parsed.expectedRevision),
      audit(context, actor, "privacy.policy.activated", id, { recordType: policy.recordType }, now,
        "SELECT 1 FROM retention_policies WHERE id = ? AND state = 'active' AND revision = ?", [id, parsed.expectedRevision + 1]),
    ]);
    if (results[1]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The policy changed before activation.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The policy could not be activated.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, state: "active", revision: parsed.expectedRevision + 1 });
});

privacyApi.post("/admin/privacy/requests", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const parsed = await readInput(context, PrivacyRequestInputSchema, 8192);
  if (parsed instanceof Response) return parsed;
  const target = await findTarget(context, parsed.recordType, parsed.targetId);
  if (!target || (context.env.APP_ENV === "production" && target.isSynthetic)
    || (context.env.APP_ENV === "development" && !target.isSynthetic)
    || (parsed.recordType === "payment_evidence" && context.env.APP_ENV !== "development")) {
    return apiFailure(context, "NOT_FOUND", "The eligible record was not found.", 404);
  }
  if (parsed.recordType === "staff" && target.role === "owner" && parsed.requestType === "offboard") {
    return apiFailure(context, "CONFLICT", "Transfer ownership before offboarding this account.", 409);
  }
  if (parsed.requestType === "revoke_token" && target.tokenRevoked) {
    return apiFailure(context, "CONFLICT", "The reservation status token is already revoked.", 409);
  }
  if (parsed.recordType !== "payment_evidence" && !await policyAvailable(context, parsed.recordType, target.isSynthetic)) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "An authorized retention policy is required before processing this request.", 503);
  }
  const db = context.env.DB!;
  const targetHash = await hashTarget(parsed.recordType, parsed.targetId);
  const prior = await db.prepare(`SELECT id, request_type AS requestType, record_type AS recordType, target_hash AS targetHash,
      status, identity_status AS identityStatus, revision FROM privacy_requests WHERE idempotency_key = ?`)
    .bind(parsed.idempotencyKey).first<Record<string, unknown>>();
  if (prior) {
    if (prior.requestType !== parsed.requestType || prior.recordType !== parsed.recordType || prior.targetHash !== targetHash) {
      return apiFailure(context, "CONFLICT", "The idempotency key was already used for another request.", 409);
    }
    context.header("Cache-Control", "no-store");
    return context.json(PrivacyRequestResultSchema.parse({ ...prior, id: prior.id }));
  }
  if (parsed.recordType !== "payment_evidence" && await db.prepare("SELECT 1 AS found FROM privacy_tombstones WHERE record_type = ? AND target_hash = ? LIMIT 1")
    .bind(parsed.recordType, targetHash).first()) {
    return apiFailure(context, "CONFLICT", "This record has already been deleted or anonymized.", 409);
  }
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  try {
    await db.batch([
      db.prepare(`INSERT INTO privacy_requests
        (id, idempotency_key, request_type, record_type, target_id, target_hash, target_revision, correction_json,
         identity_status, status, assigned_to, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'open', ?, ?, ?, ?)`)
        .bind(id, parsed.idempotencyKey, parsed.requestType, parsed.recordType, parsed.targetId, targetHash,
          target.revision, parsed.correction ? JSON.stringify(parsed.correction) : null, actor.user.id, Number(target.isSynthetic), now, now),
      audit(context, actor, "privacy.request.created", id, { requestType: parsed.requestType, recordType: parsed.recordType }, now),
    ]);
  } catch { return apiFailure(context, "CONFLICT", "An active request already exists for this record or the request could not be saved.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, status: "open", identityStatus: "pending", revision: 1 }, 201);
});

privacyApi.post("/admin/privacy/requests/:id/verify", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const parsed = await readInput(context, PrivacyVerifyInputSchema, 2048);
  if (parsed instanceof Response) return parsed;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const verified = parsed.result === "verified";
  try {
    const results = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE privacy_requests SET identity_status = ?, verification_method = ?, verified_by = ?, verified_at = ?,
          status = CASE WHEN ? = 0 THEN 'denied' ELSE status END,
          decision_code = CASE WHEN ? = 0 THEN 'declined' ELSE decision_code END,
          target_id = CASE WHEN ? = 0 THEN NULL ELSE target_id END,
          correction_json = CASE WHEN ? = 0 THEN NULL ELSE correction_json END,
          resolved_at = CASE WHEN ? = 0 THEN ? ELSE resolved_at END,
          revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND status = 'open' RETURNING id`)
        .bind(parsed.result, verified ? parsed.method! : null, verified ? actor.user.id : null, verified ? now : null,
          Number(verified), Number(verified), Number(verified), Number(verified), Number(verified), now, now, id, parsed.expectedRevision),
      audit(context, actor, verified ? "privacy.request.identity-verified" : "privacy.request.identity-rejected", id, {}, now,
        "SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'open' AND identity_status = ? AND revision = ?",
        [id, verified ? "verified" : "rejected", parsed.expectedRevision + 1]),
    ]);
    if (results[0]?.results?.length !== 1) return apiFailure(context, "CONFLICT", "The request changed or is no longer open.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The identity result could not be recorded.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, status: verified ? "open" : "denied", identityStatus: parsed.result, revision: parsed.expectedRevision + 1 });
});

privacyApi.post("/admin/privacy/requests/:id/resolve", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const parsed = await readInput(context, PrivacyResolveInputSchema, 2048);
  if (parsed instanceof Response) return parsed;
  const db = context.env.DB!;
  const id = context.req.param("id");
  const request = await db.prepare(`SELECT id, request_type AS requestType, record_type AS recordType, target_id AS targetId,
      target_hash AS targetHash, identity_status AS identityStatus, status, is_synthetic AS isSynthetic, revision
    FROM privacy_requests WHERE id = ?`).bind(id).first<PrivacyRequestRow>();
  if (!request) return apiFailure(context, "NOT_FOUND", "The privacy request was not found.", 404);
  if ((request.status === "approved" && parsed.decision === "approve") || request.status === "completed" || request.status === "denied") {
    context.header("Cache-Control", "no-store");
    return context.json(PrivacyRequestResultSchema.parse({ id, status: request.status, identityStatus: request.identityStatus, revision: request.revision }));
  }
  if (request.revision !== parsed.expectedRevision) return apiFailure(context, "CONFLICT", "The request changed before review.", 409);
  if (parsed.decision === "deny") {
    const held = parsed.reasonCode === "legal_hold" && request.targetId
      && await hasLegalHold(db, request.recordType, request.targetId, Boolean(request.isSynthetic));
    return denyRequest(context, actor, request, parsed.expectedRevision, held ? "legal_hold" : "declined");
  }
  if (request.identityStatus !== "verified") return apiFailure(context, "FORBIDDEN", "Verify the requester before approval.", 403);
  if (!request.targetId || (request.recordType !== "payment_evidence"
      && !await policyAvailable(context, request.recordType, Boolean(request.isSynthetic)))) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "An authorized retention policy is required before approval.", 503);
  }
  if (await hasLegalHold(db, request.recordType, request.targetId, Boolean(request.isSynthetic))) {
    return denyRequest(context, actor, request, parsed.expectedRevision, "legal_hold", 409);
  }
  const now = new Date().toISOString();
  try {
    const results = await db.batch([
      db.prepare(`UPDATE privacy_requests SET status = 'approved', decision_code = 'approved', approved_by = ?, approved_at = ?,
        revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ? AND status = 'open' AND identity_status = 'verified' RETURNING id`)
        .bind(actor.user.id, now, now, id, parsed.expectedRevision),
      audit(context, actor, "privacy.request.approved", id, { requestType: request.requestType, recordType: request.recordType }, now,
        "SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'approved' AND revision = ?", [id, parsed.expectedRevision + 1]),
    ]);
    if (results[0]?.results?.length !== 1) return apiFailure(context, "CONFLICT", "The request changed during approval.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The request could not be approved.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, status: "approved", identityStatus: "verified", revision: parsed.expectedRevision + 1 });
});

privacyApi.post("/admin/privacy/requests/:id/execute", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context, z.object({ expectedRevision: z.number().int().positive() }).strict(), 1024);
  if (body instanceof Response) return body;
  const db = context.env.DB!;
  const id = context.req.param("id");
  const request = await db.prepare(`SELECT id, idempotency_key AS idempotencyKey, request_type AS requestType,
      record_type AS recordType, target_id AS targetId, target_hash AS targetHash, target_revision AS targetRevision,
      correction_json AS correctionJson, identity_status AS identityStatus, status, decision_code AS decisionCode,
      is_synthetic AS isSynthetic, created_at AS createdAt, revision, approved_by AS approvedBy
    FROM privacy_requests WHERE id = ?`).bind(id).first<PrivacyRequestRow>();
  if (!request) return apiFailure(context, "NOT_FOUND", "The privacy request was not found.", 404);
  if (request.status === "completed" || request.status === "denied") {
    context.header("Cache-Control", "no-store");
    return context.json({ id, status: request.status, identityStatus: request.identityStatus, revision: request.revision });
  }
  if (request.status !== "approved" || request.revision !== body.expectedRevision || !request.targetId) {
    return apiFailure(context, "CONFLICT", "Approve the current request before executing it.", 409);
  }
  if (request.recordType !== "payment_evidence"
      && !await policyAvailable(context, request.recordType, Boolean(request.isSynthetic))) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "An authorized retention policy is required before execution.", 503);
  }
  if (await hasLegalHold(db, request.recordType, request.targetId, Boolean(request.isSynthetic))) {
    return denyRequest(context, actor, request, body.expectedRevision, "legal_hold", 409);
  }
  const target = await findTarget(context, request.recordType, request.targetId);
  if (!target || target.revision !== request.targetRevision || target.isSynthetic !== Boolean(request.isSynthetic)) {
    return apiFailure(context, "CONFLICT", "The target record changed; create a new verified request.", 409);
  }
  const now = new Date().toISOString();
  if (request.requestType === "access") {
    const record = await readPrivateRecord(context, request.recordType, request.targetId);
    if (!record) return apiFailure(context, "NOT_FOUND", "The eligible record was not found.", 404);
    const result = await db.batch([
      db.prepare(`UPDATE privacy_requests SET status = 'completed', decision_code = 'approved', target_id = NULL,
        revision = revision + 1, resolved_at = ?, updated_at = ? WHERE id = ? AND status = 'approved' AND revision = ? RETURNING id`)
        .bind(now, now, id, body.expectedRevision),
      audit(context, actor, "privacy.request.access-completed", id, { recordType: request.recordType }, now,
        "SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'completed' AND revision = ?", [id, body.expectedRevision + 1]),
    ]);
    if (result[0]?.results?.length !== 1) return apiFailure(context, "CONFLICT", "The request changed during execution.", 409);
    context.header("Cache-Control", "no-store");
    return context.json(PrivacyRequestResultSchema.parse({ id, status: "completed", identityStatus: request.identityStatus, revision: body.expectedRevision + 1, record }));
  }
  if (request.recordType === "payment_evidence") {
    return apiFailure(context, "CONFLICT", "Payment evidence supports access review only.", 409);
  }
  if (request.requestType === "correction") {
    let correction: Record<string, string | null>;
    try { correction = JSON.parse(request.correctionJson ?? "{}"); }
    catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The saved correction could not be read.", 503); }
    const update = correctionStatement(context, request, correction, now);
    if (!update) return apiFailure(context, "INVALID_REQUEST", "The saved correction is not supported.", 422);
    try {
      const results = await db.batch([
        update,
        db.prepare(`UPDATE privacy_requests SET status = 'completed', decision_code = 'approved', target_id = NULL, correction_json = NULL,
          revision = revision + 1, resolved_at = ?, updated_at = ? WHERE id = ? AND status = 'approved' AND revision = ?
          AND EXISTS (SELECT 1 FROM ${request.recordType === "reservation" ? "reservation_requests" : request.recordType === "feedback" ? "customer_feedback" : "users"}
          WHERE id = ? AND revision = ?) RETURNING id`)
          .bind(now, now, id, body.expectedRevision, request.targetId, request.targetRevision + 1),
        audit(context, actor, "privacy.request.correction-completed", id, { recordType: request.recordType }, now,
          "SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'completed' AND revision = ?", [id, body.expectedRevision + 1]),
      ]);
      if (results[0]?.meta.changes !== 1 || results[1]?.results?.length !== 1) return apiFailure(context, "CONFLICT", "The target or request changed during correction.", 409);
    } catch { return apiFailure(context, "CONFLICT", "The target could not be corrected safely.", 409); }
    context.header("Cache-Control", "no-store");
    return context.json({ id, status: "completed", identityStatus: request.identityStatus, revision: body.expectedRevision + 1 });
  }
  if (!context.env.MEDIA) return apiFailure(context, "SERVICE_UNAVAILABLE", "The private privacy ledger is unavailable.", 503);
  if (request.requestType === "revoke_token") {
    const entry = ledgerSchema.parse({ version: 1, recordType: request.recordType, targetHash: request.targetHash,
      operation: "revoke_token", requestId: request.id, requestCreatedAt: request.createdAt, isSynthetic: Boolean(request.isSynthetic) });
    const key = `${ledgerPrefix}${entry.recordType}/${entry.targetHash}/${entry.requestId}.json`;
    try { await writeLedger(context, key, entry); }
    catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The private privacy ledger could not be updated.", 503); }
    try {
      if (!await executeTokenRevocation(context, actor, request, body.expectedRevision, now)) {
        return apiFailure(context, "CONFLICT", "The request or target changed during token revocation.", 409);
      }
    } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Token revocation could not be completed; run restore reconciliation before reopening access.", 503); }
    context.header("Cache-Control", "no-store");
    return context.json({ id, status: "completed", identityStatus: request.identityStatus, revision: body.expectedRevision + 1 });
  }
  const operation: Operation = request.requestType === "offboard" ? "offboard" : request.requestType;
  const entry = ledgerSchema.parse({ version: 1, recordType: request.recordType, targetHash: request.targetHash,
    operation, requestId: request.id, requestCreatedAt: request.createdAt, isSynthetic: Boolean(request.isSynthetic) });
  const ledgerKey = `${ledgerPrefix}${entry.recordType}/${entry.targetHash}/${entry.requestId}.json`;
  try { await writeLedger(context, ledgerKey, entry); }
  catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The private privacy ledger could not be updated.", 503); }
  try {
    const results = await executeErasure(context, actor, request, operation, body.expectedRevision, now);
    if (!results) return apiFailure(context, "CONFLICT", "The request or target changed during execution.", 409);
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The approved privacy operation could not be completed; retry or run restore reconciliation.", 503); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, status: "completed", identityStatus: request.identityStatus, revision: body.expectedRevision + 1 });
});

privacyApi.post("/admin/privacy/holds", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const parsed = await readInput(context, PrivacyHoldInputSchema, 2048);
  if (parsed instanceof Response) return parsed;
  const target = await findTarget(context, parsed.recordType, parsed.recordId)
    ?? (parsed.recordType === "staff" ? await findEmployeeHoldTarget(context, parsed.recordId) : null);
  if (!target || (context.env.APP_ENV === "development" && !target.isSynthetic)) return apiFailure(context, "NOT_FOUND", "The eligible record was not found.", 404);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  try {
    await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO privacy_legal_holds (id, record_type, record_id, reason_code, created_by, created_at, is_synthetic)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, parsed.recordType, parsed.recordId, parsed.reasonCode, actor.user.id, now, Number(target.isSynthetic)),
      audit(context, actor, "privacy.legal-hold.created", id, { recordType: parsed.recordType, reasonCode: parsed.reasonCode }, now),
    ]);
  } catch { return apiFailure(context, "CONFLICT", "An active hold already exists or could not be saved.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, active: true, revision: 1 }, 201);
});

privacyApi.post("/admin/privacy/holds/:id/lift", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context, z.object({ expectedRevision: z.number().int().positive() }).strict(), 1024);
  if (body instanceof Response) return body;
  const now = new Date().toISOString();
  try {
    const results = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE privacy_legal_holds SET active = 0, lifted_by = ?, lifted_at = ?, revision = revision + 1
        WHERE id = ? AND active = 1 AND revision = ?`).bind(actor.user.id, now, context.req.param("id"), body.expectedRevision),
      audit(context, actor, "privacy.legal-hold.lifted", context.req.param("id"), {}, now,
        "SELECT 1 FROM privacy_legal_holds WHERE id = ? AND active = 0 AND revision = ?", [context.req.param("id"), body.expectedRevision + 1]),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The hold changed or is already lifted.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The hold could not be lifted.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id: context.req.param("id"), active: false, revision: body.expectedRevision + 1 });
});

privacyApi.post("/admin/privacy/exceptions", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const parsed = await readInput(context, PrivacyExceptionInputSchema, 2048);
  if (parsed instanceof Response) return parsed;
  const target = await findTarget(context, parsed.recordType, parsed.recordId)
    ?? (parsed.recordType === "staff" ? await findEmployeeHoldTarget(context, parsed.recordId) : null);
  if (!target || (context.env.APP_ENV === "development" && !target.isSynthetic)) return apiFailure(context, "NOT_FOUND", "The eligible record was not found.", 404);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await context.env.DB!.batch([
      context.env.DB!.prepare(`INSERT INTO privacy_retention_exceptions (id, record_type, record_id, reason_code, expires_at, active, approved_by, created_at, is_synthetic)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`)
        .bind(id, parsed.recordType, parsed.recordId, parsed.reasonCode, parsed.expiresAt, actor.user.id, now, Number(target.isSynthetic)),
      audit(context, actor, "privacy.retention-exception.created", id, { recordType: parsed.recordType, reasonCode: parsed.reasonCode }, now),
    ]);
  } catch { return apiFailure(context, "CONFLICT", "The retention exception could not be saved.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id, active: true, revision: 1 }, 201);
});

privacyApi.post("/admin/privacy/exceptions/:id/revoke", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context, z.object({ expectedRevision: z.number().int().positive() }).strict(), 1024);
  if (body instanceof Response) return body;
  const now = new Date().toISOString();
  try {
    const results = await context.env.DB!.batch([
      context.env.DB!.prepare("UPDATE privacy_retention_exceptions SET active = 0, revision = revision + 1 WHERE id = ? AND active = 1 AND revision = ?")
        .bind(context.req.param("id"), body.expectedRevision),
      audit(context, actor, "privacy.retention-exception.revoked", context.req.param("id"), {}, now,
        "SELECT 1 FROM privacy_retention_exceptions WHERE id = ? AND active = 0 AND revision = ?", [context.req.param("id"), body.expectedRevision + 1]),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The retention exception changed or is already revoked.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The retention exception could not be revoked.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id: context.req.param("id"), active: false, revision: body.expectedRevision + 1 });
});

privacyApi.post("/admin/privacy/reconcile-restored", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const input = await readInput(context, z.object({
    paymentEvidenceCursor: z.string().min(1).max(2048).nullable().optional(),
  }).strict(), 4096);
  if (input instanceof Response) return input;
  if (!context.env.MEDIA) return apiFailure(context, "SERVICE_UNAVAILABLE", "The private privacy ledger is unavailable.", 503);
  if (!privacyPolicyGate(context.env.APP_ENV, privacyPolicyApproved(context), context.env.APP_ENV !== "production")) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "An authorized privacy policy is required before reconciliation.", 503);
  }
  try {
    const privacy = await reconcileRestoredData(context, actor);
    const paymentEvidence = await reconcilePaymentEvidenceDispositions(context, actor, input.paymentEvidenceCursor ?? undefined);
    const result = {
      ...privacy,
      applied: privacy.applied + paymentEvidence.applied,
      remaining: privacy.remaining + paymentEvidence.remaining,
      scannedRecords: privacy.scannedRecords + paymentEvidence.scannedRecords,
      complete: privacy.complete && paymentEvidence.complete,
      paymentEvidence,
    };
    context.header("Cache-Control", "no-store");
    return context.json(result);
  } catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Restore reconciliation could not be completed safely.", 503); }
});

async function owner(context: RequestContext, mutation = false): Promise<Actor | Response> {
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Privacy storage is unavailable.", 503);
  let actor: Actor | null;
  try { actor = await getActor(context); }
  catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "Privacy authorization is temporarily unavailable.", 503); }
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage privacy requests.", 401);
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only an owner can access customer data requests.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

async function employeePhotoDispositionOwner(context: RequestContext) {
  if (context.env.APP_ENV === "staging" || context.env.APP_ENV === "production") {
    return getProtectedActor(context, String(context.env.PROTECTED_PRIVACY_ENABLED) === "true", "privacy:write", true);
  }
  if (context.env.APP_ENV !== "development") {
    return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  }
  return owner(context, true);
}

async function readInput<T>(context: RequestContext, schema: z.ZodType<T>, maxBytes: number): Promise<T | Response> {
  const body = await readBoundedJsonBody(context.req.raw, maxBytes);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
    "Check the request and try again.", body.kind === "too-large" ? 413 : 400);
  const parsed = schema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "The privacy request is invalid.", 422);
  return parsed.data;
}

async function findTarget(context: RequestContext, recordType: RequestRecordType, id: string): Promise<Target | null> {
  const sql = recordType === "reservation"
    ? "SELECT id, privacy_revision AS revision, is_synthetic AS isSynthetic, status_token_revoked_at AS tokenRevoked FROM reservation_requests WHERE id = ?"
    : recordType === "feedback"
      ? "SELECT id, revision, is_synthetic AS isSynthetic FROM customer_feedback WHERE id = ?"
      : recordType === "staff"
        ? "SELECT id, revision, CASE WHEN auth_provider = 'development' THEN 1 ELSE 0 END AS isSynthetic, role FROM users WHERE id = ?"
        : "SELECT id, revision, is_synthetic AS isSynthetic FROM bill_payment_evidence WHERE id = ?";
  const row = await context.env.DB!.prepare(sql).bind(id).first<{ id: string; revision: number; isSynthetic: number; role?: string; tokenRevoked?: string | null }>();
  return row ? { ...row, isSynthetic: Boolean(row.isSynthetic) } : null;
}

async function findEmployeeHoldTarget(context: RequestContext, id: string): Promise<Target | null> {
  const row = await context.env.DB!.prepare(`SELECT employee.id, employee.revision, 1 AS isSynthetic
    FROM employee_records employee LEFT JOIN users user ON user.id = employee.user_id
    WHERE employee.id = ? AND employee.classification <> 'O' AND employee.user_id IS NOT NULL
      AND user.auth_provider = 'development' AND user.role <> 'owner' LIMIT 1`)
    .bind(id).first<{ id: string; revision: number; isSynthetic: number }>();
  return row ? { ...row, isSynthetic: true } : null;
}

type EmployeePhotoRetentionRow = {
  photoId: string; employeeRecordId: string; employeeId: string; userId: string | null; objectKey: string;
  uploadedAt: string; replacedAt: string | null; terminatedAt: string | null;
  dispositionStatus: "retained" | "disposing" | "disposed"; activeLegalHold: number; activeException: number;
};
type EmployeeMetadataRetentionRow = {
  employeeRecordId: string; employeeId: string; userId: string | null; employeeRevision: number; userRevision: number | null;
  terminatedAt: string; eligibleAt?: string | null; activeLegalHold: number; activeException: number;
  dispositionId?: string | null; hasAccountAuthCredentials?: number; hasAuthEmailTokens?: number;
};

async function loadEmployeeRetention(context: RequestContext) {
  if (context.env.APP_ENV !== "development") return { employeePhotos: [], employeeMetadata: [] };
  const db = context.env.DB!;
  const now = new Date().toISOString();
  const terminationAt = `COALESCE((SELECT event.occurred_at FROM audit_events event
      WHERE event.entity_type = 'employee_record' AND event.entity_id = employee.id
        AND event.action = 'employee.employment.status.changed'
        AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
      ORDER BY event.occurred_at DESC LIMIT 1), employee.updated_at)`;
  const [photos, employees] = await Promise.all([
    db.prepare(`SELECT photo.id AS photoId, photo.employee_record_id AS employeeRecordId,
        employee.employee_id AS employeeId, employee.user_id AS userId, photo.object_key AS objectKey,
        photo.uploaded_at AS uploadedAt, photo.replaced_at AS replacedAt,
        CASE WHEN employee.employment_status = 'resigned' THEN ${terminationAt} ELSE NULL END AS terminatedAt,
        COALESCE(disposition.status, 'retained') AS dispositionStatus,
        EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
          AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = 1) AS activeLegalHold,
        EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
          AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1 AND exception.is_synthetic = 1
          AND (exception.expires_at IS NULL OR exception.expires_at > ?)) AS activeException
      FROM employee_profile_photos photo JOIN employee_records employee ON employee.id = photo.employee_record_id
      LEFT JOIN users user ON user.id = employee.user_id
      LEFT JOIN employee_retention_dispositions disposition ON disposition.photo_id = photo.id
      WHERE photo.is_synthetic = 1 AND employee.user_id IS NOT NULL
        AND user.auth_provider = 'development' AND user.role <> 'owner'
      ORDER BY photo.uploaded_at DESC LIMIT 100`).bind(now).all<EmployeePhotoRetentionRow>(),
    db.prepare(`SELECT employee.id AS employeeRecordId, employee.employee_id AS employeeId, employee.user_id AS userId,
        employee.revision AS employeeRevision, user.revision AS userRevision,
        ${terminationAt} AS terminatedAt, disposition.id AS dispositionId,
        EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
          AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = 1) AS activeLegalHold,
        EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
          AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1 AND exception.is_synthetic = 1
          AND (exception.expires_at IS NULL OR exception.expires_at > ?)) AS activeException
      FROM employee_records employee LEFT JOIN users user ON user.id = employee.user_id
      LEFT JOIN employee_retention_dispositions disposition ON disposition.employee_record_id = employee.id
        AND disposition.disposition_type = 'staff_metadata'
      WHERE employee.employment_status = 'resigned' AND employee.classification <> 'O'
        AND employee.user_id IS NOT NULL AND user.auth_provider = 'development' AND user.role <> 'owner'
      ORDER BY employee.updated_at DESC LIMIT 100`).bind(now).all<EmployeeMetadataRetentionRow>(),
  ]);
  const employeePhotos = photos.results.map((row) => {
    const eligibility = photoEligibility(row);
    const held = Boolean(row.activeLegalHold);
    const excepted = Boolean(row.activeException);
    return {
      photoId: row.photoId, employeeRecordId: row.employeeRecordId, employeeId: row.employeeId,
      uploadedAt: row.uploadedAt, replacedAt: row.replacedAt, terminatedAt: row.terminatedAt,
      reasonCode: eligibility.reasonCode, eligibleAt: eligibility.eligibleAt,
      eligible: row.dispositionStatus === "retained" && !held && !excepted && Boolean(eligibility.eligibleAt)
        && Date.parse(eligibility.eligibleAt!) <= Date.now(),
      activeLegalHold: held, activeException: excepted, dispositionStatus: row.dispositionStatus,
    };
  });
  const employeeMetadata = employees.results.map((row) => {
    const eligibleAt = addRetentionDays(row.terminatedAt, 365);
    const held = Boolean(row.activeLegalHold);
    const excepted = Boolean(row.activeException);
    return {
      employeeRecordId: row.employeeRecordId, employeeId: row.employeeId,
      terminatedAt: row.terminatedAt, eligibleAt: eligibleAt ?? row.terminatedAt,
      eligible: !row.dispositionId && !held && !excepted && Boolean(eligibleAt) && Date.parse(eligibleAt!) <= Date.now(),
      activeLegalHold: held, activeException: excepted,
      dispositionStatus: row.dispositionId ? "disposed" as const : "retained" as const,
    };
  });
  return { employeePhotos, employeeMetadata };
}

function addRetentionDays(timestamp: string | null, days: number) {
  const parsed = timestamp ? Date.parse(timestamp) : Number.NaN;
  return Number.isFinite(parsed) ? new Date(parsed + days * retentionDayMs).toISOString() : null;
}

function photoEligibility(row: Pick<EmployeePhotoRetentionRow, "replacedAt" | "terminatedAt">) {
  const candidates = [
    { reasonCode: "photo_replaced_30_days" as const, eligibleAt: addRetentionDays(row.replacedAt, 30) },
    { reasonCode: "former_employee_photo_90_days" as const, eligibleAt: addRetentionDays(row.terminatedAt, 90) },
  ].filter((candidate) => candidate.eligibleAt !== null)
    .sort((left, right) => Date.parse(left.eligibleAt!) - Date.parse(right.eligibleAt!));
  return candidates[0] ?? { reasonCode: null, eligibleAt: null };
}

async function loadPhotoDisposition(db: D1Database, photoId: string, synthetic: boolean) {
  return db.prepare(`SELECT photo.id AS photoId, photo.employee_record_id AS employeeRecordId,
      employee.employee_id AS employeeId, employee.user_id AS userId, photo.object_key AS objectKey,
      photo.uploaded_at AS uploadedAt, photo.replaced_at AS replacedAt,
      CASE WHEN employee.employment_status = 'resigned' THEN COALESCE((SELECT event.occurred_at FROM audit_events event
        WHERE event.entity_type = 'employee_record' AND event.entity_id = employee.id
          AND event.action = 'employee.employment.status.changed'
          AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
        ORDER BY event.occurred_at DESC LIMIT 1), employee.updated_at) ELSE NULL END AS terminatedAt,
      COALESCE(disposition.status, 'retained') AS dispositionStatus,
      EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
        AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = ?) AS activeLegalHold,
      EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
        AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1 AND exception.is_synthetic = ?
        AND (exception.expires_at IS NULL OR exception.expires_at > ?)) AS activeException
    FROM employee_profile_photos photo JOIN employee_records employee ON employee.id = photo.employee_record_id
    LEFT JOIN users user ON user.id = employee.user_id
    LEFT JOIN employee_retention_dispositions disposition ON disposition.photo_id = photo.id
    WHERE photo.id = ? AND photo.is_synthetic = ? AND employee.is_synthetic = ? AND employee.classification <> 'O'
      AND (employee.user_id IS NULL OR (user.is_synthetic = ? AND user.role <> 'owner')) LIMIT 1`)
    .bind(Number(synthetic), Number(synthetic), new Date().toISOString(), photoId, Number(synthetic), Number(synthetic), Number(synthetic))
    .first<EmployeePhotoRetentionRow>();
}

async function loadStaffMetadataDisposition(db: D1Database, employeeRecordId: string) {
  const now = new Date().toISOString();
  const row = await db.prepare(`SELECT employee.id AS employeeRecordId, employee.employee_id AS employeeId,
      employee.user_id AS userId, employee.revision AS employeeRevision, user.revision AS userRevision,
      EXISTS (SELECT 1 FROM account_auth_credentials credential WHERE credential.user_id = employee.user_id) AS hasAccountAuthCredentials,
      EXISTS (SELECT 1 FROM auth_email_tokens token WHERE token.user_id = employee.user_id OR token.employee_record_id = employee.id) AS hasAuthEmailTokens,
      COALESCE((SELECT event.occurred_at FROM audit_events event WHERE event.entity_type = 'employee_record'
        AND event.entity_id = employee.id AND event.action = 'employee.employment.status.changed'
        AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
        ORDER BY event.occurred_at DESC LIMIT 1), employee.updated_at) AS terminatedAt,
      EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = 'staff'
        AND hold.record_id IN (employee.id, employee.user_id) AND hold.active = 1 AND hold.is_synthetic = 1) AS activeLegalHold,
      EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = 'staff'
        AND exception.record_id IN (employee.id, employee.user_id) AND exception.active = 1 AND exception.is_synthetic = 1
        AND (exception.expires_at IS NULL OR exception.expires_at > ?)) AS activeException
    FROM employee_records employee LEFT JOIN users user ON user.id = employee.user_id
    WHERE employee.id = ? AND employee.employment_status = 'resigned' AND employee.classification <> 'O'
      AND employee.user_id IS NOT NULL AND user.auth_provider = 'development' AND user.role <> 'owner' LIMIT 1`)
    .bind(now, employeeRecordId).first<EmployeeMetadataRetentionRow>();
  return row ? { ...row, eligibleAt: addRetentionDays(row.terminatedAt, 365) } : null;
}

function employeeRetentionAudit(context: RequestContext, actor: Actor, action: string, employeeRecordId: string,
  details: object, now: string, guard: string, guardValues: Array<string | number>) {
  return context.env.DB!.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'employee_record', ?, ?, ?, ? WHERE EXISTS (${guard})`)
    .bind(crypto.randomUUID(), actor.user.id, action, employeeRecordId, context.get("requestId"), now, JSON.stringify(details), ...guardValues);
}

async function policyAvailable(context: RequestContext, recordType: RecordType, synthetic: boolean) {
  if (!privacyPolicyGate(context.env.APP_ENV, privacyPolicyApproved(context), synthetic)) return false;
  return Boolean(await context.env.DB!.prepare(`SELECT 1 AS found FROM retention_policies
    WHERE record_type = ? AND state = 'active' AND is_synthetic = ? AND retention_days IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL LIMIT 1`)
    .bind(recordType, Number(synthetic)).first());
}

function privacyPolicyApproved(context: RequestContext) {
  return (context.env as unknown as { PRIVACY_POLICY_APPROVED?: string }).PRIVACY_POLICY_APPROVED === "true";
}

export function privacyPolicyGate(environment: string, approvedSignal: boolean, syntheticPolicy: boolean) {
  return environment === "production" ? approvedSignal && !syntheticPolicy : syntheticPolicy;
}

async function hasLegalHold(db: D1Database, recordType: RequestRecordType, id: string, synthetic: boolean) {
  const query = recordType === "payment_evidence"
    ? "SELECT 1 AS found FROM payment_evidence_legal_holds WHERE evidence_id = ? AND active = 1 AND is_synthetic = ? LIMIT 1"
    : "SELECT 1 AS found FROM privacy_legal_holds WHERE record_type = ? AND record_id = ? AND active = 1 AND is_synthetic = ? LIMIT 1";
  return Boolean(await db.prepare(query)
    .bind(...(recordType === "payment_evidence" ? [id, Number(synthetic)] : [recordType, id, Number(synthetic)])).first());
}

async function hashTarget(recordType: RequestRecordType, id: string) {
  const bytes = new TextEncoder().encode(`${recordType}:${id}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Preserve only a previously authorized evidence-object disposition; bill and payment records remain intact.
export async function recordPaymentEvidenceDisposition(context: RequestContext, evidenceId: string, authorizedAt: string) {
  const bucket = context.env.MEDIA;
  if (!bucket) throw new Error("privacy disposition ledger binding is missing");
  const targetHash = await hashTarget("payment_evidence", evidenceId);
  const entry = evidenceDispositionLedgerSchema.parse({
    version: 1, recordType: "payment_evidence", targetHash, authorizedAt, isSynthetic: true,
  });
  const key = `${evidenceDispositionPrefix}${targetHash}.json`;
  const current = await bucket.get(key);
  if (current) {
    const parsed = evidenceDispositionLedgerSchema.safeParse(JSON.parse(await current.text()));
    if (!parsed.success || parsed.data.targetHash !== targetHash) throw new Error("privacy disposition ledger key collision");
    return;
  }
  await bucket.put(key, JSON.stringify(entry), { httpMetadata: { contentType: "application/json", cacheControl: "private, no-store" } });
}

function audit(context: RequestContext, actor: Actor, action: string, id: string, details: object, now: string, guard?: string, guardValues: Array<string | number> = []) {
  const insert = `INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)`;
  const values = [crypto.randomUUID(), actor.user.id, action, id, context.get("requestId"), now, JSON.stringify(details)];
  return guard
    ? context.env.DB!.prepare(`${insert} SELECT ?, ?, ?, 'privacy_request', ?, ?, ?, ? WHERE EXISTS (${guard})`).bind(...values, ...guardValues)
    : context.env.DB!.prepare(`${insert} VALUES (?, ?, ?, 'privacy_request', ?, ?, ?, ?)`).bind(...values);
}

async function denyRequest(context: RequestContext, actor: Actor, request: PrivacyRequestRow, expectedRevision: number, code: "declined" | "legal_hold", status: 409 | 200 = 200) {
  const now = new Date().toISOString();
  try {
    const results = await context.env.DB!.batch([
      context.env.DB!.prepare(`UPDATE privacy_requests SET status = 'denied', decision_code = ?, target_id = NULL, correction_json = NULL,
        revision = revision + 1, resolved_at = ?, updated_at = ? WHERE id = ? AND status IN ('open', 'approved') AND revision = ? RETURNING id`)
        .bind(code, now, now, request.id, expectedRevision),
      audit(context, actor, `privacy.request.${code === "legal_hold" ? "held" : "denied"}`, request.id,
        { requestType: request.requestType, recordType: request.recordType, reasonCode: code }, now,
        "SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'denied' AND revision = ?", [request.id, expectedRevision + 1]),
    ]);
    if (results[0]?.results?.length !== 1) return apiFailure(context, "CONFLICT", "The request changed during review.", 409);
  } catch { return apiFailure(context, "CONFLICT", "The request could not be denied.", 409); }
  context.header("Cache-Control", "no-store");
  return context.json({ id: request.id, status: "denied", identityStatus: request.identityStatus, revision: expectedRevision + 1 }, status);
}

async function readPrivateRecord(context: RequestContext, type: RequestRecordType, id: string) {
  if (type === "reservation") return context.env.DB!.prepare(`SELECT id, public_reference AS publicReference, locale, business_date AS businessDate,
      requested_time_local AS requestedTime, party_size AS partySize, guest_name AS guestName, contact_type AS contactType,
      contact_value AS contactValue, special_request AS specialRequest, status, created_at AS createdAt, updated_at AS updatedAt
    FROM reservation_requests WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (type === "feedback") return context.env.DB!.prepare(`SELECT id, public_reference AS publicReference, locale, overall_rating AS overallRating,
      food_rating AS foodRating, service_rating AS serviceRating, atmosphere_rating AS atmosphereRating, comment,
      notice_version AS noticeVersion, created_at AS createdAt FROM customer_feedback WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (type === "staff") return context.env.DB!.prepare(`SELECT id, email, display_name AS displayName, role, status, auth_provider AS provider, created_at AS createdAt
    FROM users WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  return context.env.DB!.prepare(`SELECT evidence.id, evidence.bill_id AS billId, evidence.payment_id AS paymentId,
      evidence.status, evidence.content_type AS contentType, evidence.byte_size AS byteSize,
      evidence.uploaded_at AS uploadedAt, evidence.reviewed_at AS reviewedAt,
      payment.status AS paymentStatus, payment.verified_at AS paymentClosedAt,
      evidence.disposition_status AS dispositionStatus
    FROM bill_payment_evidence evidence JOIN bill_payments payment ON payment.id = evidence.payment_id
    WHERE evidence.id = ? AND evidence.is_synthetic = 1 LIMIT 1`).bind(id).first<Record<string, unknown>>();
}

function correctionStatement(context: RequestContext, request: PrivacyRequestRow, values: Record<string, string | null>, now: string) {
  const type = request.recordType;
  if (type === "payment_evidence") return null;
  const fields = type === "reservation"
    ? { guestName: "guest_name", contactType: "contact_type", contactValue: "contact_value", specialRequest: "special_request" }
    : type === "feedback" ? { comment: "comment" } : { displayName: "display_name", email: "email" };
  const entries = Object.entries(values).filter(([key]) => key in fields) as [keyof typeof fields, string | null][];
  if (!entries.length) return null;
  const table = type === "reservation" ? "reservation_requests" : type === "feedback" ? "customer_feedback" : "users";
  const revisionColumn = type === "reservation" ? "privacy_revision" : "revision";
  const sets = entries.map(([key]) => `${fields[key]} = ?`);
  sets.push(`${revisionColumn} = ${revisionColumn} + 1`, "updated_at = ?");
  return context.env.DB!.prepare(`UPDATE ${table} SET ${sets.join(", ")} WHERE id = ? AND ${revisionColumn} = ?
    AND EXISTS (SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'approved' AND revision = ?)`)
    .bind(...entries.map(([, value]) => value), now, request.targetId, request.targetRevision, request.id, request.revision);
}

async function writeLedger(context: RequestContext, key: string, entry: z.infer<typeof ledgerSchema>) {
  const bucket = context.env.MEDIA;
  if (!bucket) throw new Error("privacy ledger binding is missing");
  const current = await bucket.head(key);
  if (current) {
    const object = await bucket.get(key);
    if (!object) throw new Error("privacy ledger object disappeared");
    const parsed = ledgerSchema.safeParse(JSON.parse(await object.text()));
    if (!parsed.success || parsed.data.requestId !== entry.requestId || parsed.data.targetHash !== entry.targetHash || parsed.data.operation !== entry.operation) {
      throw new Error("privacy ledger key collision");
    }
    return;
  }
  await bucket.put(key, JSON.stringify(entry), { httpMetadata: { contentType: "application/json", cacheControl: "private, no-store" } });
}

async function executeErasure(context: RequestContext, actor: Actor, request: PrivacyRequestRow, operation: Operation, expectedRevision: number, now: string) {
  const db = context.env.DB!;
  const id = request.targetId!;
  const revisionColumn = request.recordType === "reservation" ? "privacy_revision" : "revision";
  const guard = `EXISTS (SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'approved' AND revision = ?)
      AND EXISTS (SELECT 1 FROM ${request.recordType === "reservation" ? "reservation_requests" : request.recordType === "feedback" ? "customer_feedback" : "users"}
        WHERE id = ? AND ${revisionColumn} = ?)
      AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds WHERE record_type = ? AND record_id = ? AND active = 1 AND is_synthetic = ?)`;
  const guardValues = [request.id, expectedRevision, id, request.targetRevision, request.recordType, id, request.isSynthetic];
  const statements = [db.prepare(`INSERT INTO privacy_tombstones (id, record_type, target_hash, operation, request_id, completed_at, is_synthetic)
    SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${guard}`)
    .bind(crypto.randomUUID(), request.recordType, request.targetHash, operation, request.id, now, request.isSynthetic, ...guardValues)];
  if (operation === "delete" && request.recordType === "reservation") {
    statements.push(db.prepare(`DELETE FROM notification_attempts WHERE outbox_id IN (SELECT id FROM notification_outbox WHERE reservation_id = ?)
      AND EXISTS (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'delete')`).bind(id, request.id, request.targetHash));
    statements.push(db.prepare(`DELETE FROM notification_provider_events WHERE outbox_id IN (SELECT id FROM notification_outbox WHERE reservation_id = ?)
      AND EXISTS (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'delete')`).bind(id, request.id, request.targetHash));
    for (const table of ["reservation_allocations", "reservation_events", "reservation_idempotency", "notification_outbox"]) {
      statements.push(db.prepare(`DELETE FROM ${table} WHERE reservation_id = ? AND EXISTS
        (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'delete')`).bind(id, request.id, request.targetHash));
    }
    statements.push(db.prepare(`DELETE FROM reservation_requests WHERE id = ? AND privacy_revision = ? AND EXISTS
      (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'delete')`).bind(id, request.targetRevision, request.id, request.targetHash));
    statements.push(db.prepare("UPDATE audit_events SET entity_id = 'redacted' WHERE entity_type = 'reservation' AND entity_id = ?").bind(id));
  } else if (operation === "delete" && request.recordType === "feedback") {
    statements.push(db.prepare(`DELETE FROM feedback_idempotency WHERE feedback_id = ? AND EXISTS
      (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'delete')`).bind(id, request.id, request.targetHash));
    statements.push(db.prepare(`DELETE FROM customer_feedback WHERE id = ? AND revision = ? AND EXISTS
      (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'delete')`).bind(id, request.targetRevision, request.id, request.targetHash));
    statements.push(db.prepare("UPDATE audit_events SET entity_id = 'redacted' WHERE entity_type = 'feedback' AND entity_id = ?").bind(id));
  } else if (request.recordType === "reservation") {
    statements.push(db.prepare(`UPDATE reservation_requests SET guest_name = 'Redacted', contact_type = 'email', contact_value = 'redacted@invalid.nonna.local',
      special_request = NULL, status_token_hash = ?, status_token_revoked_at = ?, privacy_revision = privacy_revision + 1, updated_at = ?
      WHERE id = ? AND privacy_revision = ? AND EXISTS (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation IN ('anonymize','offboard'))`)
      .bind(request.targetHash, now, now, id, request.targetRevision, request.id, request.targetHash));
  } else if (request.recordType === "feedback") {
    statements.push(db.prepare(`UPDATE customer_feedback SET comment = NULL, revision = revision + 1, updated_at = ?
      WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'anonymize')`)
      .bind(now, id, request.targetRevision, request.id, request.targetHash));
  } else {
    statements.push(db.prepare(`UPDATE users SET email = 'former+' || id || '@invalid.nonna.local', display_name = 'Former staff', status = 'disabled',
      provider_subject = NULL, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ? AND role <> 'owner'
      AND EXISTS (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'offboard')`)
      .bind(now, id, request.targetRevision, request.id, request.targetHash));
    statements.push(db.prepare(`UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL
      AND EXISTS (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ? AND operation = 'offboard')`)
      .bind(now, id, request.id, request.targetHash));
  }
  statements.push(db.prepare(`UPDATE privacy_requests SET status = 'completed', decision_code = 'approved', target_id = NULL, correction_json = NULL,
    revision = revision + 1, resolved_at = ?, updated_at = ? WHERE id = ? AND status = 'approved' AND revision = ?
      AND EXISTS (SELECT 1 FROM privacy_tombstones WHERE request_id = ? AND target_hash = ?) RETURNING id`)
    .bind(now, now, request.id, expectedRevision, request.id, request.targetHash));
  statements.push(audit(context, actor, "privacy.request.erasure-completed", request.id,
    { recordType: request.recordType, operation }, now,
    "SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'completed' AND revision = ?", [request.id, expectedRevision + 1]));
  const results = await db.batch(statements);
  return results[0]?.meta.changes === 1 && results.at(-2)?.results?.length === 1;
}

async function executeTokenRevocation(context: RequestContext, actor: Actor, request: PrivacyRequestRow, expectedRevision: number, now: string) {
  const db = context.env.DB!;
  const targetId = request.targetId!;
  const results = await db.batch([
    db.prepare(`INSERT INTO privacy_token_revocations (id, record_type, target_hash, request_id, revoked_at, is_synthetic)
      SELECT ?, 'reservation', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'approved' AND revision = ?)
        AND EXISTS (SELECT 1 FROM reservation_requests WHERE id = ? AND privacy_revision = ? AND status_token_revoked_at IS NULL)
        AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds WHERE record_type = 'reservation' AND record_id = ? AND active = 1 AND is_synthetic = ?)`)
      .bind(crypto.randomUUID(), request.targetHash, request.id, now, request.isSynthetic, request.id, expectedRevision,
        targetId, request.targetRevision, targetId, request.isSynthetic),
    db.prepare(`UPDATE reservation_requests SET status_token_hash = ?, status_token_revoked_at = ?, privacy_revision = privacy_revision + 1, updated_at = ?
      WHERE id = ? AND privacy_revision = ? AND status_token_revoked_at IS NULL AND EXISTS
        (SELECT 1 FROM privacy_token_revocations WHERE request_id = ? AND target_hash = ?)`)
      .bind(request.targetHash, now, now, targetId, request.targetRevision, request.id, request.targetHash),
    db.prepare(`UPDATE privacy_requests SET status = 'completed', decision_code = 'approved', target_id = NULL, correction_json = NULL,
      revision = revision + 1, resolved_at = ?, updated_at = ? WHERE id = ? AND status = 'approved' AND revision = ?
      AND EXISTS (SELECT 1 FROM reservation_requests WHERE id = ? AND privacy_revision = ? AND status_token_revoked_at = ?) RETURNING id`)
      .bind(now, now, request.id, expectedRevision, targetId, request.targetRevision + 1, now),
    audit(context, actor, "privacy.request.status-token-revoked", request.id, { recordType: "reservation" }, now,
      "SELECT 1 FROM privacy_requests WHERE id = ? AND status = 'completed' AND revision = ?", [request.id, expectedRevision + 1]),
  ]);
  return results[0]?.meta.changes === 1 && results[1]?.meta.changes === 1 && results[2]?.results?.length === 1;
}

async function listLedger(context: RequestContext) {
  const bucket = context.env.MEDIA;
  if (!bucket) throw new Error("privacy ledger binding is missing");
  const entries: z.infer<typeof ledgerSchema>[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const page = await bucket.list({ prefix: ledgerPrefix, cursor, limit: 1000 });
    for (const object of page.objects) {
      if (entries.length >= 10_000) throw new Error("privacy ledger exceeds reconciliation bound");
      const body = await bucket.get(object.key);
      if (!body) throw new Error("privacy ledger object is missing");
      const parsed = ledgerSchema.safeParse(JSON.parse(await body.text()));
      if (!parsed.success || object.key !== `${ledgerPrefix}${parsed.data.recordType}/${parsed.data.targetHash}/${parsed.data.requestId}.json`) {
        throw new Error("privacy ledger integrity check failed");
      }
      entries.push(parsed.data);
    }
    cursor = page.truncated ? page.cursor : undefined;
    pages += 1;
    if (pages > 10) throw new Error("privacy ledger page limit exceeded");
  } while (cursor);
  return entries;
}

async function listEvidenceDispositionLedger(context: RequestContext, cursor?: string) {
  const bucket = context.env.MEDIA;
  if (!bucket) throw new Error("privacy disposition ledger binding is missing");
  const entries: z.infer<typeof evidenceDispositionLedgerSchema>[] = [];
  const page = await bucket.list({ prefix: evidenceDispositionPrefix, cursor, limit: 100 });
  for (const object of page.objects) {
    const body = await bucket.get(object.key);
    if (!body) throw new Error("payment evidence disposition marker is missing");
    const parsed = evidenceDispositionLedgerSchema.safeParse(JSON.parse(await body.text()));
    if (!parsed.success || object.key !== `${evidenceDispositionPrefix}${parsed.data.targetHash}.json`) {
      throw new Error("payment evidence disposition ledger integrity check failed");
    }
    entries.push(parsed.data);
  }
  if (page.truncated && (!page.cursor || page.cursor.length > 2048)) throw new Error("payment evidence disposition page cursor is invalid");
  return { entries, nextCursor: page.truncated ? page.cursor! : null };
}

async function reconcilePaymentEvidenceDispositions(context: RequestContext, actor: Actor, cursor?: string) {
  const { entries, nextCursor: pageCursor } = await listEvidenceDispositionLedger(context, cursor);
  if (!entries.length) return { applied: 0, remaining: 0, complete: pageCursor === null, scannedRecords: 0, nextCursor: pageCursor };
  const db = context.env.DB!;
  const privateMedia = context.env.PRIVATE_MEDIA;
  if (!privateMedia) throw new Error("private payment evidence storage is unavailable");
  const byHash = new Map(entries.map((entry) => [entry.targetHash, entry]));
  const matched = new Map<string, {
    id: string; objectKey: string; revision: number; dispositionStatus: "retained" | "disposing" | "disposed"; activeHold: number;
  }>();
  let offset = 0;
  while (true) {
    const page = await db.prepare(`SELECT evidence.id, evidence.object_key AS objectKey, evidence.revision,
        evidence.disposition_status AS dispositionStatus,
        EXISTS (SELECT 1 FROM payment_evidence_legal_holds hold
          WHERE hold.evidence_id = evidence.id AND hold.active = 1) AS activeHold
      FROM bill_payment_evidence evidence WHERE evidence.is_synthetic = 1 ORDER BY evidence.id LIMIT 500 OFFSET ?`)
      .bind(offset).all<{ id: string; objectKey: string; revision: number; dispositionStatus: "retained" | "disposing" | "disposed"; activeHold: number }>();
    for (const row of page.results) {
      if (++offset > 50_000) throw new Error("payment evidence restore reconciliation record bound exceeded");
      const hash = await hashTarget("payment_evidence", row.id);
      if (byHash.has(hash)) matched.set(hash, row);
    }
    if (page.results.length < 500) break;
  }

  let applied = 0;
  let blocked = entries.length - matched.size > 0;
  for (const entry of entries) {
    const row = matched.get(entry.targetHash);
    if (!row || row.activeHold) { blocked = true; break; }
    if (row.dispositionStatus !== "disposed") {
      let expectedRevision = row.revision;
      if (row.dispositionStatus === "retained") {
        const started = await db.prepare(`UPDATE bill_payment_evidence SET disposition_status = 'disposing',
            disposition_requested_by = ?, disposition_requested_at = ?, revision = revision + 1
          WHERE id = ? AND revision = ? AND disposition_status = 'retained' AND is_synthetic = 1
            AND NOT EXISTS (SELECT 1 FROM payment_evidence_legal_holds WHERE evidence_id = ? AND active = 1)`)
          .bind(actor.user.id, entry.authorizedAt, row.id, row.revision, row.id).run();
        if (started.meta.changes !== 1) { blocked = true; break; }
        expectedRevision += 1;
      }
      if (row.dispositionStatus !== "disposing" && row.dispositionStatus !== "retained") { blocked = true; break; }
      try { await privateMedia.delete(row.objectKey); }
      catch { blocked = true; break; }
      const now = new Date().toISOString();
      const result = await db.batch([
        db.prepare(`UPDATE bill_payment_evidence SET disposition_status = 'disposed', disposed_by = ?, disposed_at = ?, revision = revision + 1
          WHERE id = ? AND revision = ? AND disposition_status = 'disposing' AND is_synthetic = 1`)
          .bind(actor.user.id, now, row.id, expectedRevision),
        db.prepare(`INSERT INTO audit_events
          (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
          SELECT ?, ?, 'privacy.payment_evidence.disposition-reconciled', 'payment_evidence', ?, ?, ?, json_object('authorizedAt', ?)
          WHERE EXISTS (SELECT 1 FROM bill_payment_evidence WHERE id = ? AND disposition_status = 'disposed')`)
          .bind(crypto.randomUUID(), actor.user.id, row.id, context.get("requestId"), now, entry.authorizedAt, row.id),
      ]);
      if (result[0]?.meta.changes !== 1) { blocked = true; break; }
    } else {
      try {
        const restoredObject = await privateMedia.head(row.objectKey);
        if (restoredObject) await privateMedia.delete(row.objectKey);
        const auditId = `privacy-payment-evidence-reconciled-${await hashTarget("payment_evidence", `${entry.targetHash}:${entry.authorizedAt}`)}`;
        await db.prepare(`INSERT OR IGNORE INTO audit_events
          (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
          SELECT ?, ?, 'privacy.payment_evidence.restore-reconciled', 'payment_evidence', ?, ?, ?, json_object('authorizedAt', ?, 'restoredObjectPresent', ?)
          WHERE EXISTS (SELECT 1 FROM bill_payment_evidence WHERE id = ? AND disposition_status = 'disposed' AND is_synthetic = 1)`)
          .bind(auditId, actor.user.id, entry.targetHash, context.get("requestId"), new Date().toISOString(),
            entry.authorizedAt, Number(Boolean(restoredObject)), row.id).run();
      }
      catch { blocked = true; break; }
    }
    applied += 1;
  }
  const remaining = entries.length - applied;
  const nextCursor = blocked ? cursor ?? null : pageCursor;
  return { applied, remaining, complete: remaining === 0 && nextCursor === null, scannedRecords: offset, nextCursor };
}

async function reconcileRestoredData(context: RequestContext, actor: Actor) {
  const db = context.env.DB!;
  const entries = await listLedger(context);
  const maps = new Map<RecordType, Map<string, z.infer<typeof ledgerSchema>[]>>();
  for (const entry of entries) {
    if (!maps.has(entry.recordType)) maps.set(entry.recordType, new Map());
    const targetEntries = maps.get(entry.recordType)!.get(entry.targetHash) ?? [];
    targetEntries.push(entry);
    maps.get(entry.recordType)!.set(entry.targetHash, targetEntries);
  }
  const matched: { entry: z.infer<typeof ledgerSchema>; id: string }[] = [];
  for (const recordType of recordTypes) {
    const ledger = maps.get(recordType);
    if (!ledger?.size) continue;
    const table = recordType === "reservation" ? "reservation_requests" : recordType === "feedback" ? "customer_feedback" : "users";
    const synthExpr = recordType === "staff" ? "CASE WHEN auth_provider = 'development' THEN 1 ELSE 0 END" : "is_synthetic";
    let offset = 0;
    while (true) {
      const page = await db.prepare(`SELECT id, ${synthExpr} AS isSynthetic FROM ${table} ORDER BY id LIMIT 500 OFFSET ?`).bind(offset).all<{ id: string; isSynthetic: number }>();
      for (const row of page.results) {
        if (++offset > 50_000) throw new Error("privacy reconciliation record bound exceeded");
        const hash = await hashTarget(recordType, row.id);
        for (const entry of ledger.get(hash) ?? []) {
          if (entry.isSynthetic === Boolean(row.isSynthetic)) matched.push({ entry, id: row.id });
        }
      }
      if (page.results.length < 500) break;
    }
  }
  const [known, revoked] = await Promise.all([
    db.prepare("SELECT record_type AS recordType, target_hash AS targetHash FROM privacy_tombstones LIMIT 10000").all<{ recordType: RecordType; targetHash: string }>(),
    db.prepare("SELECT record_type AS recordType, target_hash AS targetHash FROM privacy_token_revocations LIMIT 10000").all<{ recordType: RecordType; targetHash: string }>(),
  ]);
  const knownKeys = new Set([
    ...known.results.map((row) => `${row.recordType}:${row.targetHash}:erase`),
    ...revoked.results.map((row) => `${row.recordType}:${row.targetHash}:revoke_token`),
  ]);
  const missing = entries.filter((entry) => !knownKeys.has(`${entry.recordType}:${entry.targetHash}:${entry.operation === "revoke_token" ? "revoke_token" : "erase"}`));
  let applied = 0;
  for (const entry of missing.slice(0, 100)) {
    const match = matched.find((row) => row.entry.requestId === entry.requestId);
    const now = new Date().toISOString();
    const requestType = entry.operation === "revoke_token" ? "revoke_token" : entry.operation === "offboard" ? "offboard" : entry.operation;
    const recordStatement = entry.operation === "revoke_token"
      ? db.prepare(`INSERT OR IGNORE INTO privacy_token_revocations (id, record_type, target_hash, request_id, revoked_at, is_synthetic)
          VALUES (?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), entry.recordType, entry.targetHash, entry.requestId, now, Number(entry.isSynthetic))
      : db.prepare(`INSERT OR IGNORE INTO privacy_tombstones (id, record_type, target_hash, operation, request_id, completed_at, is_synthetic)
          VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), entry.recordType, entry.targetHash, entry.operation, entry.requestId, now, Number(entry.isSynthetic));
    await db.batch([
      db.prepare(`INSERT OR IGNORE INTO privacy_requests
        (id, idempotency_key, request_type, record_type, target_id, target_hash, target_revision, identity_status, status,
         decision_code, is_synthetic, created_at, updated_at, resolved_at)
        VALUES (?, ?, ?, ?, NULL, ?, 1, 'verified', 'completed', 'approved', ?, ?, ?, ?)`)
        .bind(entry.requestId, `restore:${entry.requestId}`, requestType, entry.recordType, entry.targetHash, Number(entry.isSynthetic), entry.requestCreatedAt, now, now),
      recordStatement,
    ]);
    if (match) await reconcileOne(context, actor, entry, match.id, now);
    await db.prepare(`UPDATE privacy_requests SET status = 'completed', target_id = NULL, correction_json = NULL,
      resolved_at = COALESCE(resolved_at, ?), updated_at = ? WHERE id = ?`).bind(now, now, entry.requestId).run();
    applied += 1;
  }
  const remaining = Math.max(0, missing.length - applied);
  return { applied, remaining, complete: remaining === 0, scannedRecords: matched.length };
}

async function reconcileOne(context: RequestContext, actor: Actor, entry: z.infer<typeof ledgerSchema>, id: string, now: string) {
  const db = context.env.DB!;
  if (entry.recordType === "reservation") {
    if (entry.operation === "revoke_token") {
      await db.prepare(`UPDATE reservation_requests SET status_token_hash = ?, status_token_revoked_at = ?, privacy_revision = privacy_revision + 1, updated_at = ? WHERE id = ?`)
        .bind(entry.targetHash, now, now, id).run();
    } else if (entry.operation === "delete") {
      await db.batch([
        db.prepare("DELETE FROM notification_attempts WHERE outbox_id IN (SELECT id FROM notification_outbox WHERE reservation_id = ?)").bind(id),
        db.prepare("DELETE FROM notification_provider_events WHERE outbox_id IN (SELECT id FROM notification_outbox WHERE reservation_id = ?)").bind(id),
        ...["reservation_allocations", "reservation_events", "reservation_idempotency", "notification_outbox"].map((table) =>
          db.prepare(`DELETE FROM ${table} WHERE reservation_id = ?`).bind(id)),
        db.prepare("DELETE FROM reservation_requests WHERE id = ?").bind(id),
        db.prepare("UPDATE audit_events SET entity_id = 'redacted' WHERE entity_type = 'reservation' AND entity_id = ?").bind(id),
      ]);
    } else {
      await db.prepare(`UPDATE reservation_requests SET guest_name = 'Redacted', contact_type = 'email', contact_value = 'redacted@invalid.nonna.local',
      special_request = NULL, status_token_hash = ?, status_token_revoked_at = ?, privacy_revision = privacy_revision + 1, updated_at = ? WHERE id = ?`)
        .bind(entry.targetHash, now, now, id).run();
    }
  } else if (entry.recordType === "feedback") {
    if (entry.operation === "delete") {
      await db.batch([
        db.prepare("DELETE FROM feedback_idempotency WHERE feedback_id = ?").bind(id),
        db.prepare("DELETE FROM customer_feedback WHERE id = ?").bind(id),
        db.prepare("UPDATE audit_events SET entity_id = 'redacted' WHERE entity_type = 'feedback' AND entity_id = ?").bind(id),
      ]);
    } else await db.prepare("UPDATE customer_feedback SET comment = NULL, revision = revision + 1, updated_at = ? WHERE id = ?").bind(now, id).run();
  } else {
    await db.batch([
      db.prepare(`UPDATE users SET email = 'former+' || id || '@invalid.nonna.local', display_name = 'Former staff', status = 'disabled',
        provider_subject = NULL, revision = revision + 1, updated_at = ? WHERE id = ? AND role <> 'owner'`).bind(now, id),
      db.prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind(now, id),
    ]);
  }
  await audit(context, actor, "privacy.restore-reconciled", entry.requestId, { recordType: entry.recordType, operation: entry.operation }, now).run();
}

async function countRetentionEligible(context: RequestContext, type: RecordType, days: number, synthetic: boolean) {
  const table = type === "reservation" ? "reservation_requests" : type === "feedback" ? "customer_feedback" : "users";
  const syntheticPredicate = "record.is_synthetic = ?";
  const terminal = type === "reservation" ? " AND record.status NOT IN ('pending', 'confirmed')" : type === "staff"
    ? ` AND (record.status = 'disabled' OR EXISTS (SELECT 1 FROM employee_records employee
        WHERE employee.user_id = record.id AND employee.employment_status = 'resigned'))` : "";
  // Reservation history records when the current state began. Legacy rows
  // without a transition use their last update as a conservative fallback.
  const retentionStart = type === "reservation" ? `COALESCE((
      SELECT event.occurred_at FROM reservation_events event
      WHERE event.reservation_id = record.id AND event.next_state = record.status
        AND (event.prior_state IS NULL OR event.prior_state <> event.next_state)
      ORDER BY event.revision DESC LIMIT 1
    ), record.updated_at)` : type === "staff" ? `CASE WHEN EXISTS (
      SELECT 1 FROM employee_records employee WHERE employee.user_id = record.id AND employee.employment_status = 'resigned'
    ) THEN COALESCE((
      SELECT event.occurred_at FROM employee_records employee
      JOIN audit_events event ON event.entity_type = 'employee_record' AND event.entity_id = employee.id
      WHERE employee.user_id = record.id AND employee.employment_status = 'resigned'
        AND event.action = 'employee.employment.status.changed'
        AND json_extract(event.details_json, '$.employmentStatus') = 'resigned'
      ORDER BY event.occurred_at DESC LIMIT 1
    ), (
      SELECT employee.updated_at FROM employee_records employee
      WHERE employee.user_id = record.id AND employee.employment_status = 'resigned' LIMIT 1
    ), record.updated_at) ELSE record.updated_at END` : "record.created_at";
  const cutoff = new Date(Date.now() - days * 86_400_000).toISOString();
  const rows = await context.env.DB!.prepare(`SELECT COUNT(*) AS count FROM ${table} record
    WHERE ${retentionStart} <= ?${terminal} AND ${syntheticPredicate}
      AND NOT EXISTS (SELECT 1 FROM privacy_legal_holds hold WHERE hold.record_type = ? AND hold.record_id = record.id
        AND hold.active = 1 AND hold.is_synthetic = ?)
      AND NOT EXISTS (SELECT 1 FROM privacy_retention_exceptions exception WHERE exception.record_type = ?
        AND exception.record_id = record.id AND exception.active = 1 AND exception.is_synthetic = ?
        AND (exception.expires_at IS NULL OR exception.expires_at > ?))`)
    .bind(cutoff, Number(synthetic), type, Number(synthetic), type, Number(synthetic), new Date().toISOString())
    .first<{ count: number }>();
  return Number(rows?.count ?? 0);
}
