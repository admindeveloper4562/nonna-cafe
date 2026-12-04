import { Hono } from "hono";
import {
  AdminPrivateEventDepositPolicySchema,
  PrivateEventCreateInputSchema,
  PrivateEventCoordinatorAssignmentInputSchema,
  PrivateEventCoordinatorsSchema,
  PrivateEventDepositCreateInputSchema,
  PrivateEventDepositListSchema,
  PrivateEventDepositRejectInputSchema,
  PrivateEventDepositResultSchema,
  PrivateEventDepositSchema,
  PrivateEventDepositVerifyInputSchema,
  PrivateEventDepositPolicyDraftInputSchema,
  PrivateEventDepositPolicyInputSchema,
  PrivateEventDepositPolicyVerificationResultSchema,
  PrivateEventDepositPolicyWorkflowInputSchema,
  PrivateEventListSchema,
  PrivateEventPreorderApprovalInputSchema,
  PrivateEventPreorderConversionInputSchema,
  PrivateEventPreordersDraftInputSchema,
  PrivateEventPreordersSchema,
  PrivateEventSchema,
  type PrivateEvent,
  type PrivateEventDepositPolicyInput,
} from "../../packages/contracts/src";
import { submitInternalOrder } from "./orders";
import { apiFailure, digest, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const privateEventsApi = new Hono<RequestEnvironment>();

type EventRow = Omit<PrivateEvent, "depositPolicy" | "depositPolicyStatus"> & { depositPolicyJson: string | null };
type PreorderRow = {
  id: string;
  itemId: string;
  menuRevision: number;
  itemName: string;
  locale: "th-TH" | "en";
  quantity: number;
  specialInstructions: string;
  takeaway: number;
};
type PreorderMenuRow = PreorderRow & {
  currentMenuRevision: number | null;
  itemSynthetic: number | null;
  itemArchivedAt: string | null;
  menuState: string | null;
  available: number | null;
  soldOut: number | null;
  preparationStation: string | null;
  categoryActive: number | null;
  categoryState: string | null;
  categoryArchivedAt: string | null;
  translationState: string | null;
  stationPaused: number;
  itemSoldOut: number;
};

type PolicyRow = { id: string; revision: number; state: "draft" | "approved" | "published" | "archived"; valueJson: string; publishedAt: string | null };
type DepositRow = {
  id: string; privateEventId: string; amountSatang: number; method: "cash" | "bank_transfer";
  status: "pending" | "verified_held" | "applied" | "owner_review" | "rejected"; revision: number;
  transactionReference: string | null; receivedAmountSatang: number | null; changeSatang: number;
  serviceDayId: string | null; submittedBy: string; verifiedBy: string | null; appliedPaymentId: string | null;
  rejectionReason: string | null; ownerReviewReason: string | null; createdAt: string; verifiedAt: string | null; appliedAt: string | null;
};
const depositIdempotencyKey = /^[A-Za-z0-9._:-]{16,100}$/;

privateEventsApi.get("/admin/private-event-policy", async (context) => {
  const actor = await authorize(context, "read");
  if (actor instanceof Response) return actor;
  try {
    const current = await context.env.DB!.prepare(`SELECT id, revision, state, value_json AS valueJson, published_at AS publishedAt
      FROM settings_revisions WHERE setting_key = 'private_event_policy' AND state = 'published'
      ORDER BY revision DESC LIMIT 1`).first<PolicyRow>();
    const owner = actor.user.role === "owner";
    const latest = owner ? await context.env.DB!.prepare(`SELECT id, revision, state, value_json AS valueJson, published_at AS publishedAt
      FROM settings_revisions WHERE setting_key = 'private_event_policy' ORDER BY revision DESC LIMIT 1`).first<PolicyRow>() : current;
    const latestRevision = owner
      ? await context.env.DB!.prepare("SELECT COALESCE(MAX(revision), 0) AS revision FROM settings_revisions WHERE setting_key = 'private_event_policy'").first<{ revision: number }>()
      : { revision: current?.revision ?? 0 };
    const [currentRecord, latestRecord] = await Promise.all([
      current ? policyRevision(context, current) : null,
      latest ? policyRevision(context, latest) : null,
    ]);
    context.header("Cache-Control", "no-store, private");
    return context.json(AdminPrivateEventDepositPolicySchema.parse({
      current: currentRecord, latest: latestRecord, latestRevision: latestRevision?.revision ?? 0,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The private event deposit policy is unavailable.", 503);
  }
});

privateEventsApi.post("/admin/private-event-policy/drafts", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the policy as JSON.", 415);
  }
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The policy is too large.", 413);
  const parsed = PrivateEventDepositPolicyDraftInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid deposit policy.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "policy", [issue.message]])));
  const db = context.env.DB!;
  const max = await db.prepare("SELECT COALESCE(MAX(revision), 0) AS revision FROM settings_revisions WHERE setting_key = 'private_event_policy'")
    .first<{ revision: number }>();
  if ((max?.revision ?? 0) !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The deposit policy changed. Reload it before saving.", 409);
  const revision = (max?.revision ?? 0) + 1;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO settings_revisions (id, setting_key, revision, value_json, state, author_id, created_at)
        SELECT ?, 'private_event_policy', ?, ?, 'draft', ?, ?
        WHERE COALESCE((SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'private_event_policy'), 0) = ?`)
        .bind(id, revision, JSON.stringify(parsed.data.policy), actor.user.id, now, parsed.data.expectedRevision),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'settings.private_event_policy.drafted', 'setting', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM settings_revisions WHERE id = ? AND state = 'draft')`)
        .bind(crypto.randomUUID(), actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ revision, mode: parsed.data.policy.mode }), id),
    ]);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The deposit policy changed. Reload it before saving.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "The deposit policy changed. Reload it before saving.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ id, revision, state: "draft" }, 201);
});

privateEventsApi.post("/admin/private-event-policy/:revision/verify", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const revision = Number(context.req.param("revision"));
  if (!Number.isSafeInteger(revision) || revision < 1) return apiFailure(context, "INVALID_REQUEST", "Choose a valid policy revision.", 400);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the verification request as JSON.", 415);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the policy verification request.", body.kind === "too-large" ? 413 : 400);
  const parsed = PrivateEventDepositPolicyWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the policy verification request.", 422);
  if (parsed.data.expectedRevision !== revision) return apiFailure(context, "CONFLICT", "The policy revision changed. Reload it before verifying.", 409);
  const db = context.env.DB!;
  const row = await db.prepare(`SELECT id, value_json AS valueJson FROM settings_revisions
    WHERE setting_key = 'private_event_policy' AND revision = ? AND state = 'draft'
      AND revision = (SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'private_event_policy') LIMIT 1`)
    .bind(revision).first<{ id: string; valueJson: string }>();
  const policy = row && parsePolicy(row.valueJson);
  if (!row || !policy) return apiFailure(context, "CONFLICT", "Only the latest valid draft deposit policy can be verified.", 409);
  const now = new Date().toISOString();
  if (!await verificationTime(db, row.id)) {
    try {
      await db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'settings.private_event_policy.verified', 'setting', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM settings_revisions WHERE id = ? AND state = 'draft' AND revision = ?)
          AND NOT EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'setting' AND entity_id = ?
            AND action = 'settings.private_event_policy.verified')`)
        .bind(crypto.randomUUID(), actor.user.id, row.id, context.get("requestId"), now,
          JSON.stringify({ revision, mode: policy.mode }), row.id, revision, row.id).run();
    } catch {
      return apiFailure(context, "CONFLICT", "The policy changed before verification was recorded.", 409);
    }
  }
  const verifiedAt = await verificationTime(db, row.id);
  if (!verifiedAt) return apiFailure(context, "CONFLICT", "The policy changed before verification was recorded.", 409);
  context.header("Cache-Control", "no-store");
  return context.json(PrivateEventDepositPolicyVerificationResultSchema.parse({ revision, status: "verified", verifiedAt }));
});

privateEventsApi.post("/admin/private-event-policy/:revision/:action", async (context) => {
  const actor = await owner(context, true);
  if (actor instanceof Response) return actor;
  const revision = Number(context.req.param("revision"));
  const action = context.req.param("action");
  if (!Number.isSafeInteger(revision) || revision < 1 || !["approve", "publish"].includes(action)) {
    return apiFailure(context, "INVALID_REQUEST", "The policy action is invalid.", 400);
  }
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the policy action as JSON.", 415);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the policy workflow request.", body.kind === "too-large" ? 413 : 400);
  const parsed = PrivateEventDepositPolicyWorkflowInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the policy workflow request.", 422);
  if (parsed.data.expectedRevision !== revision) return apiFailure(context, "CONFLICT", "The policy revision changed. Reload it before continuing.", 409);
  const db = context.env.DB!;
  const previousState = action === "approve" ? "draft" : "approved";
  const nextState = action === "approve" ? "approved" : "published";
  const row = await db.prepare(`SELECT id FROM settings_revisions WHERE setting_key = 'private_event_policy'
    AND revision = ? AND state = ? AND revision = (SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'private_event_policy')
    AND EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'setting' AND entity_id = settings_revisions.id
      AND action = 'settings.private_event_policy.verified') LIMIT 1`)
    .bind(revision, previousState).first<{ id: string }>();
  if (!row) return apiFailure(context, "CONFLICT", "Only a verified latest policy revision can be approved or published.", 409);
  const now = new Date().toISOString();
  const statements = [db.prepare(`UPDATE settings_revisions SET state = ?, published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END
    WHERE setting_key = 'private_event_policy' AND revision = ? AND state = ? AND revision =
      (SELECT MAX(revision) FROM settings_revisions WHERE setting_key = 'private_event_policy')
      AND EXISTS (SELECT 1 FROM audit_events WHERE entity_type = 'setting' AND entity_id = settings_revisions.id
        AND action = 'settings.private_event_policy.verified')`)
    .bind(nextState, nextState, now, revision, previousState)];
  if (action === "publish") statements.push(db.prepare(`UPDATE settings_revisions SET state = 'archived'
    WHERE setting_key = 'private_event_policy' AND state = 'published' AND revision <> ?
      AND EXISTS (SELECT 1 FROM settings_revisions WHERE setting_key = 'private_event_policy' AND revision = ? AND state = 'published')`)
    .bind(revision, revision));
  statements.push(db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'setting', ?, ?, ?, ? WHERE EXISTS
      (SELECT 1 FROM settings_revisions WHERE setting_key = 'private_event_policy' AND revision = ? AND state = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, `settings.private_event_policy.${nextState}`, row.id, context.get("requestId"), now,
      JSON.stringify({ revision }), revision, nextState));
  try {
    const result = await db.batch(statements);
    if (result[0]?.meta.changes !== 1 || result[statements.length - 1]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The policy changed or cannot make that transition.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "The policy changed or cannot make that transition.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json({ revision, state: nextState });
});

privateEventsApi.get("/admin/private-events", async (context) => {
  const access = await authorize(context, "read");
  if (access instanceof Response) return access;
  try {
    const rows = await context.env.DB!.prepare(`${eventProjection()}
      ORDER BY request.starts_at_utc DESC, event.id DESC LIMIT 100`).all<EventRow>();
    context.header("Cache-Control", "no-store, private");
    return context.json(PrivateEventListSchema.parse({
      events: rows.results.map(toPrivateEvent),
      synthetic: true,
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Private event records are unavailable.", 503);
  }
});

privateEventsApi.get("/admin/private-event-coordinators", async (context) => {
  const access = await authorize(context, "read");
  if (access instanceof Response) return access;
  try {
    const rows = await context.env.DB!.prepare(`SELECT id, display_name AS displayName FROM users
      WHERE role = 'manager' AND status = 'active' AND auth_provider = 'development' AND is_synthetic = 1
      ORDER BY display_name COLLATE NOCASE, id LIMIT 100`).all<{ id: string; displayName: string }>();
    context.header("Cache-Control", "no-store, private");
    return context.json(PrivateEventCoordinatorsSchema.parse({ coordinators: rows.results, synthetic: true }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Event coordinators are unavailable.", 503);
  }
});

privateEventsApi.put("/admin/private-events/:id/coordinator", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the coordinator assignment as JSON.", 415);
  }
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The assignment is too large.", 413);
  const parsed = PrivateEventCoordinatorAssignmentInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose an active manager or clear the assignment.", 422);

  const db = context.env.DB!;
  const previous = await db.prepare(`SELECT revision, coordinator_user_id AS coordinatorUserId FROM private_events
    WHERE id = ? AND is_synthetic = 1`).bind(id).first<{ revision: number; coordinatorUserId: string | null }>();
  if (!previous) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  if (previous.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The event changed. Reload it before assigning a coordinator.", 409);
  if (parsed.data.coordinatorUserId !== null) {
    const eligible = await db.prepare(`SELECT 1 AS found FROM users WHERE id = ? AND role = 'manager'
      AND status = 'active' AND auth_provider = 'development' AND is_synthetic = 1 LIMIT 1`)
      .bind(parsed.data.coordinatorUserId).first<{ found: number }>();
    if (!eligible) return apiFailure(context, "INVALID_REQUEST", "Choose an active synthetic manager.", 422);
  }

  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`UPDATE private_events SET coordinator_user_id = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND is_synthetic = 1 AND status IN ('scheduled', 'arrived') AND revision = ?
          AND (? IS NULL OR EXISTS (SELECT 1 FROM users WHERE id = ? AND role = 'manager' AND status = 'active'
            AND auth_provider = 'development' AND is_synthetic = 1))`)
        .bind(parsed.data.coordinatorUserId, now, id, parsed.data.expectedRevision,
          parsed.data.coordinatorUserId, parsed.data.coordinatorUserId),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'private_event', ?, ?, ?, json_object('fromCoordinatorUserId', ?, 'toCoordinatorUserId', ?, 'revision', ?)
        WHERE changes() = 1 AND EXISTS (SELECT 1 FROM private_events WHERE id = ? AND revision = ? AND coordinator_user_id IS ? AND is_synthetic = 1)`)
        .bind(crypto.randomUUID(), access.user.id,
          parsed.data.coordinatorUserId === null ? "private_event.coordinator.unassigned" : "private_event.coordinator.assigned",
          id, context.get("requestId"), now, previous.coordinatorUserId, parsed.data.coordinatorUserId,
          parsed.data.expectedRevision + 1, id, parsed.data.expectedRevision + 1, parsed.data.coordinatorUserId),
    ]);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) {
      return apiFailure(context, "CONFLICT", "The event or manager changed. Reload before trying again.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "The event or manager changed. Reload before trying again.", 409);
  }
  const event = await findEvent(db, id);
  if (!event) return apiFailure(context, "SERVICE_UNAVAILABLE", "The updated event could not be loaded.", 503);
  context.header("Cache-Control", "no-store, private");
  return context.json(PrivateEventSchema.parse(event));
});

privateEventsApi.post("/admin/private-events", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the event record as JSON.", 415);
  }
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The event record is too large.", 413);
  const parsed = PrivateEventCreateInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the event details.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "event", [issue.message]])));

  const { reservationId, expectedReservationRevision, eventLabel } = parsed.data;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const db = context.env.DB!;
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO private_events
        (id, reservation_id, event_label, status, revision, preorder_revision, preorder_status, deposit_policy_revision,
         is_synthetic, created_by, created_at, updated_at)
        SELECT ?, request.id, ?, 'scheduled', 1, 0, 'none',
          (SELECT revision FROM settings_revisions WHERE setting_key = 'private_event_policy' AND state = 'published'
            ORDER BY revision DESC LIMIT 1), 1, ?, ?, ?
        FROM reservation_requests request
        WHERE request.id = ? AND request.revision = ? AND request.status = 'confirmed' AND request.is_synthetic = 1
          AND EXISTS (SELECT 1 FROM reservation_allocations allocation
            WHERE allocation.reservation_id = request.id AND allocation.released_at IS NULL)`)
        .bind(id, eventLabel, access.user.id, now, now, reservationId, expectedReservationRevision),
      db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'private_event.created', 'private_event', ?, ?, ?,
          json_object('reservationId', event.reservation_id, 'depositPolicyRevision', event.deposit_policy_revision)
        FROM private_events event WHERE event.id = ?`)
        .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now, id),
    ]);
    if (result[0]?.meta.changes !== 1 || result[1]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The reservation changed or is not confirmed with an active allocation.", 409);
    const event = await findEvent(db, id);
    if (!event) return apiFailure(context, "SERVICE_UNAVAILABLE", "The event record could not be loaded.", 503);
    context.header("Cache-Control", "no-store");
    return context.json(PrivateEventSchema.parse(event), 201);
  } catch (error) {
    if (/private_event|unique constraint/i.test(String(error))) {
      return apiFailure(context, "CONFLICT", "This reservation already has an event record or is no longer eligible.", 409);
    }
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The event record could not be saved.", 503);
  }
});

privateEventsApi.get("/admin/private-events/:id/deposits", async (context) => {
  const access = await authorize(context, "read");
  if (access instanceof Response) return access;
  const privateEventId = context.req.param("id");
  if (!isUuid(privateEventId)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const rows = await context.env.DB!.prepare(`${depositProjection()} WHERE private_event_id = ? ORDER BY created_at, id LIMIT 10`)
    .bind(privateEventId).all<DepositRow>();
  context.header("Cache-Control", "no-store, private");
  return context.json(PrivateEventDepositListSchema.parse({ privateEventId,
    deposits: rows.results.map((row) => PrivateEventDepositSchema.parse(row)), synthetic: true }));
});

privateEventsApi.post("/admin/private-events/:id/deposits", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  const privateEventId = context.req.param("id");
  if (!isUuid(privateEventId)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!depositIdempotencyKey.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the deposit method as JSON.", 415);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The deposit request is too large.", 413);
  const parsed = PrivateEventDepositCreateInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid deposit method and reference.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "deposit", [issue.message]])));
  const requestHash = await digest(JSON.stringify({ privateEventId, ...parsed.data }));
  const existingKey = await context.env.DB!.prepare(`SELECT private_event_id AS privateEventId, request_hash AS requestHash
    FROM private_event_deposits WHERE idempotency_key = ? LIMIT 1`).bind(key)
    .first<{ privateEventId: string; requestHash: string }>();
  const existing = existingKey ? await context.env.DB!.prepare(`${depositProjection()} WHERE private_event_id = ? AND idempotency_key = ? LIMIT 1`)
    .bind(privateEventId, key).first<DepositRow>() : null;
  if (existingKey) {
    if (!existing || existingKey.privateEventId !== privateEventId || existingKey.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key belongs to another deposit request.", 409);
    return context.json(PrivateEventDepositResultSchema.parse({ deposit: existing, created: false }));
  }
  const policy = await context.env.DB!.prepare(`SELECT event.deposit_policy_revision AS policyRevision, policy.value_json AS valueJson
    FROM private_events event JOIN settings_revisions policy ON policy.setting_key = event.deposit_policy_key
      AND policy.revision = event.deposit_policy_revision
    WHERE event.id = ? AND event.is_synthetic = 1 AND event.status IN ('scheduled', 'arrived')
      AND policy.state IN ('published', 'archived') AND policy.published_at IS NOT NULL LIMIT 1`)
    .bind(privateEventId).first<{ policyRevision: number | null; valueJson: string }>();
  const fixedPolicy = policy?.valueJson ? parsePolicy(policy.valueJson) : null;
  if (!policy || policy.policyRevision === null || fixedPolicy?.mode !== "fixed") {
    return apiFailure(context, "CONFLICT", "This event has no owner-published fixed deposit policy.", 409);
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.prepare(`INSERT INTO private_event_deposits
      (id, private_event_id, policy_revision, amount_satang, method, idempotency_key, request_hash,
       transaction_reference, submitted_by, created_at, updated_at, is_synthetic)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`)
      .bind(id, privateEventId, policy.policyRevision, fixedPolicy.amountSatang, parsed.data.method,
        key, requestHash, parsed.data.transactionReference, access.user.id, now, now).run();
    if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The event deposit changed. Reload before trying again.", 409);
  } catch {
    const racedKey = await context.env.DB!.prepare(`SELECT private_event_id AS privateEventId, request_hash AS requestHash
      FROM private_event_deposits WHERE idempotency_key = ? LIMIT 1`).bind(key)
      .first<{ privateEventId: string; requestHash: string }>();
    const raced = racedKey?.privateEventId === privateEventId && racedKey.requestHash === requestHash
      ? await context.env.DB!.prepare(`${depositProjection()} WHERE idempotency_key = ? LIMIT 1`).bind(key).first<DepositRow>() : null;
    if (raced) {
      return context.json(PrivateEventDepositResultSchema.parse({ deposit: raced, created: false }));
    }
    return apiFailure(context, "CONFLICT", "A deposit already exists or its published policy changed.", 409);
  }
  const deposit = await context.env.DB!.prepare(`${depositProjection()} WHERE id = ? LIMIT 1`).bind(id).first<DepositRow>();
  if (!deposit) return apiFailure(context, "SERVICE_UNAVAILABLE", "The event deposit could not be loaded.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(PrivateEventDepositResultSchema.parse({ deposit, created: true }), 201);
});

privateEventsApi.post("/admin/private-events/:id/deposits/:depositId/verify", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (access.user.role !== "manager" || !hasCapability(access, "payments:verify")) {
    return apiFailure(context, "FORBIDDEN", "Only a payment-verification manager can verify an event deposit.", 403);
  }
  const privateEventId = context.req.param("id");
  const depositId = context.req.param("depositId");
  if (!isUuid(privateEventId) || !isUuid(depositId)) return apiFailure(context, "NOT_FOUND", "The event deposit was not found.", 404);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the verification as JSON.", 415);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The verification request is too large.", 413);
  const parsed = PrivateEventDepositVerifyInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the current revision and amount received.", 422);
  const current = await context.env.DB!.prepare(`${depositProjection()} WHERE id = ? AND private_event_id = ? LIMIT 1`)
    .bind(depositId, privateEventId).first<DepositRow>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The event deposit was not found.", 404);
  if (current.status !== "pending" || current.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The event deposit changed or is no longer pending.", 409);
  if (current.method === "bank_transfer" && parsed.data.receivedAmountSatang !== current.amountSatang) {
    return apiFailure(context, "INVALID_REQUEST", "A bank transfer must match the configured deposit exactly.", 422);
  }
  if (current.method === "cash" && parsed.data.receivedAmountSatang < current.amountSatang) {
    return apiFailure(context, "INVALID_REQUEST", "Cash received cannot be less than the configured deposit.", 422);
  }
  const now = new Date().toISOString();
  const change = parsed.data.receivedAmountSatang - current.amountSatang;
  try {
    const result = await context.env.DB!.prepare(`UPDATE private_event_deposits
      SET status = 'verified_held', revision = revision + 1, received_amount_satang = ?, change_satang = ?,
        received_service_day_id = (SELECT id FROM service_days WHERE is_synthetic = 1 AND status = 'open' ORDER BY business_date DESC LIMIT 1),
        verified_by = ?, verified_at = ?, updated_at = ?
      WHERE id = ? AND private_event_id = ? AND status = 'pending' AND revision = ?
        AND EXISTS (SELECT 1 FROM service_days WHERE is_synthetic = 1 AND status = 'open')`)
      .bind(parsed.data.receivedAmountSatang, change, access.user.id, now, now, depositId, privateEventId, parsed.data.expectedRevision).run();
    if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "An open service day is required and the deposit must still be pending.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The event deposit could not be verified against the current service day.", 409);
  }
  const deposit = await context.env.DB!.prepare(`${depositProjection()} WHERE id = ? LIMIT 1`).bind(depositId).first<DepositRow>();
  if (!deposit) return apiFailure(context, "SERVICE_UNAVAILABLE", "The verified deposit could not be loaded.", 503);
  return context.json(PrivateEventDepositResultSchema.parse({ deposit, created: true }));
});

privateEventsApi.post("/admin/private-events/:id/deposits/:depositId/reject", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (access.user.role !== "manager" || !hasCapability(access, "payments:verify")) return apiFailure(context, "FORBIDDEN", "Only a payment-verification manager can reject an event deposit.", 403);
  const privateEventId = context.req.param("id");
  const depositId = context.req.param("depositId");
  if (!isUuid(privateEventId) || !isUuid(depositId)) return apiFailure(context, "NOT_FOUND", "The event deposit was not found.", 404);
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the rejection as JSON.", 415);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The rejection request is too large.", 413);
  const parsed = PrivateEventDepositRejectInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the current revision and a reason.", 422);
  const now = new Date().toISOString();
  try {
    const result = await context.env.DB!.prepare(`UPDATE private_event_deposits
      SET status = 'rejected', revision = revision + 1, verified_by = ?, verified_at = ?, rejection_reason = ?, updated_at = ?
      WHERE id = ? AND private_event_id = ? AND status = 'pending' AND revision = ?`)
      .bind(access.user.id, now, parsed.data.reason, now, depositId, privateEventId, parsed.data.expectedRevision).run();
    if (result.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The event deposit changed or is no longer pending.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The event deposit could not be rejected.", 409);
  }
  const deposit = await context.env.DB!.prepare(`${depositProjection()} WHERE id = ? LIMIT 1`).bind(depositId).first<DepositRow>();
  if (!deposit) return apiFailure(context, "SERVICE_UNAVAILABLE", "The rejected deposit could not be loaded.", 503);
  return context.json(PrivateEventDepositResultSchema.parse({ deposit, created: true }));
});

privateEventsApi.get("/admin/private-events/:id/preorders", async (context) => {
  const access = await authorize(context, "read");
  if (access instanceof Response) return access;
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const db = context.env.DB!;
  const event = await findEvent(db, id);
  if (!event) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const rows = event.preorderRevision
    ? await db.prepare(`SELECT id, menu_item_id AS itemId, menu_revision AS menuRevision,
        item_name_snapshot AS itemName, locale, quantity, special_instructions AS specialInstructions, takeaway
      FROM private_event_preorders WHERE private_event_id = ? AND revision = ? ORDER BY created_at, id LIMIT 20`)
      .bind(id, event.preorderRevision).all<PreorderRow>()
    : { results: [] as PreorderRow[] };
  context.header("Cache-Control", "no-store, private");
  return context.json(PrivateEventPreordersSchema.parse({
    event,
    items: rows.results.map((row) => ({ ...row, takeaway: Boolean(row.takeaway), synthetic: true })),
    conversionStatus: event.preorderStatus === "pending_conversion" ? "pending_conversion"
      : event.preorderStatus === "requires_review" ? "manual_review_required" : "not_ready",
    synthetic: true,
  }));
});

privateEventsApi.post("/admin/private-events/:id/preorders/convert", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the conversion request as JSON.", 415);
  }
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The conversion request is too large.", 413);
  const parsed = PrivateEventPreorderConversionInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the preorder conversion request.", 422);

  const db = context.env.DB!;
  const event = await db.prepare(`SELECT revision, status, dining_session_id AS sessionId,
      preorder_revision AS preorderRevision, preorder_status AS preorderStatus,
      preorder_order_id AS orderId
    FROM private_events WHERE id = ? AND is_synthetic = 1`).bind(id)
    .first<{ revision: number; status: string; sessionId: string | null; preorderRevision: number;
      preorderStatus: string; orderId: string | null }>();
  if (!event) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  if (event.preorderStatus === "converted") return loadPreorders(context, id);
  if (event.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The event changed. Reload it before conversion.", 409);
  if (event.status !== "arrived" || !event.sessionId || !["pending_conversion", "requires_review"].includes(event.preorderStatus)) {
    return apiFailure(context, "CONFLICT", "Only an arrived event with approved preorders can be converted.", 409);
  }
  if (parsed.data.acceptCurrentMenu && event.preorderStatus !== "requires_review") {
    return apiFailure(context, "CONFLICT", "Review is required before accepting a changed menu.", 409);
  }
  const preorders = await inspectPreorderMenu(db, id, event.preorderRevision);
  if (!preorders.length) return apiFailure(context, "CONFLICT", "The approved preorder lines are unavailable.", 409);
  const reason = preorderMenuIssue(preorders, event.preorderStatus === "pending_conversion");
  if (reason) {
    if (event.preorderStatus === "pending_conversion") {
      await markPreorderForReview(context, id, event.revision, reason, access.user.id);
    }
    return loadPreorders(context, id);
  }
  if (event.preorderStatus === "requires_review" && !parsed.data.acceptCurrentMenu) return loadPreorders(context, id);

  const response = await submitInternalOrder(context, event.sessionId, {
    locale: preorders[0]!.locale,
    items: preorders.map((line) => ({
      itemId: line.itemId, locale: line.locale, quantity: line.quantity,
      specialInstructions: line.specialInstructions, takeaway: Boolean(line.takeaway), optionChoiceIds: [],
    })),
  }, `private-event-preorder:${id}:${event.preorderRevision}`, {
    entrySource: "event_preorder", enteredBy: access.user.id, privateEventId: id,
    expectedEventRevision: event.revision, expectedPreorderRevision: event.preorderRevision,
    expectedPreorderStatus: event.preorderStatus as "pending_conversion" | "requires_review",
    expectedMenuRevisions: preorders.map(({ itemId, currentMenuRevision }) => ({ itemId, revision: currentMenuRevision! })),
    acceptCurrentMenu: parsed.data.acceptCurrentMenu,
  });
  if (!response.ok) {
    const fresh = await db.prepare(`SELECT revision, preorder_status AS preorderStatus, status
      FROM private_events WHERE id = ?`).bind(id).first<{ revision: number; preorderStatus: string; status: string }>();
    if (fresh?.status === "arrived" && fresh.preorderStatus === "pending_conversion") {
      const refreshedLines = await inspectPreorderMenu(db, id, event.preorderRevision);
      const refreshedReason = preorderMenuIssue(refreshedLines, true);
      if (refreshedReason) {
        await markPreorderForReview(context, id, fresh.revision, refreshedReason, access.user.id);
        return loadPreorders(context, id);
      }
    }
    return response;
  }
  return loadPreorders(context, id);
});

privateEventsApi.put("/admin/private-events/:id/preorders", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the preorder as JSON.", 415);
  }
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const body = await readBoundedJsonBody(context.req.raw, 12_288);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The preorder is too large.", 413);
  const parsed = PrivateEventPreordersDraftInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the preorder items.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "preorders", [issue.message]])));

  const db = context.env.DB!;
  const current = await db.prepare(`SELECT revision, preorder_revision AS preorderRevision, preorder_status AS preorderStatus
    FROM private_events WHERE id = ? AND is_synthetic = 1`).bind(id)
    .first<{ revision: number; preorderRevision: number; preorderStatus: string }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  if (current.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The event changed. Reload it before editing.", 409);
  if (!(["none", "draft"].includes(current.preorderStatus))) {
    return apiFailure(context, "CONFLICT", "Approved or arrived event preorders are immutable; review them through the service workflow.", 409);
  }

  const itemIds = parsed.data.items.map((item) => item.itemId);
  const placeholders = itemIds.map(() => "?").join(",");
  const menuRows = await db.prepare(`SELECT item.id, item.published_revision AS menuRevision,
      translation.locale, translation.name AS itemName
    FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id
      AND revision.revision = item.published_revision AND revision.state = 'published'
      AND revision.available = 1 AND revision.sold_out = 0
    JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = 1
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
    JOIN menu_translations translation ON translation.item_id = item.id AND translation.revision = revision.revision
      AND translation.state = 'published' AND translation.locale IN ('th-TH', 'en')
    WHERE item.id IN (${placeholders}) AND item.is_synthetic = 1 AND item.archived_at IS NULL`)
    .bind(...itemIds).all<{ id: string; menuRevision: number; locale: "th-TH" | "en"; itemName: string }>();
  const menu = new Map(menuRows.results.map((row) => [`${row.id}:${row.locale}`, row]));
  const resolved = parsed.data.items.map((line) => ({ line, menu: menu.get(`${line.itemId}:${line.locale}`) }));
  if (resolved.some((item) => !item.menu)) return apiFailure(context, "INVALID_REQUEST", "One or more requested menu items are no longer published and available.", 422);

  const now = new Date().toISOString();
  const nextRevision = current.preorderRevision + 1;
  const dbStatements = [
    db.prepare(`UPDATE private_events SET revision = revision + 1, preorder_revision = ?, preorder_status = 'draft',
        preorder_approved_by = NULL, preorder_approved_at = NULL, updated_at = ?
      WHERE id = ? AND revision = ? AND status = 'scheduled' AND preorder_status IN ('none', 'draft')
        AND EXISTS (SELECT 1 FROM reservation_requests request WHERE request.id = private_events.reservation_id AND request.status = 'confirmed')`)
      .bind(nextRevision, now, id, parsed.data.expectedRevision),
    ...resolved.map(({ line, menu: item }) => db.prepare(`INSERT INTO private_event_preorders
      (id, private_event_id, revision, menu_item_id, menu_revision, item_name_snapshot, locale, quantity,
       special_instructions, takeaway, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), id, nextRevision, line.itemId, item!.menuRevision, item!.itemName,
        line.locale, line.quantity, line.specialInstructions, Number(line.takeaway), now)),
    db.prepare(`INSERT INTO audit_events
      (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, 'private_event.preorders.drafted', 'private_event', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM private_events WHERE id = ? AND preorder_revision = ? AND preorder_status = 'draft')`)
      .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now,
        JSON.stringify({ preorderRevision: nextRevision, lineCount: resolved.length }), id, nextRevision),
  ];
  try {
    const result = await db.batch(dbStatements);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The event changed or is no longer accepting preorder edits.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The event or menu changed while saving the preorder. Reload and try again.", 409);
  }
  return loadPreorders(context, id);
});

privateEventsApi.post("/admin/private-events/:id/preorders/approve", async (context) => {
  const access = await authorize(context, "write");
  if (access instanceof Response) return access;
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Send the approval as JSON.", 415);
  }
  const id = context.req.param("id");
  if (!isUuid(id)) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The approval request is too large.", 413);
  const parsed = PrivateEventPreorderApprovalInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the preorder approval.", 422);
  const db = context.env.DB!;
  const now = new Date().toISOString();
  const revision = parsed.data.expectedRevision + 1;
  try {
    const result = await db.batch([
      db.prepare(`UPDATE private_events SET preorder_status = 'approved', preorder_approved_by = ?,
          preorder_approved_at = ?, revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND status = 'scheduled' AND preorder_status = 'draft'
          AND EXISTS (SELECT 1 FROM reservation_requests request WHERE request.id = private_events.reservation_id AND request.status = 'confirmed')
          AND EXISTS (SELECT 1 FROM private_event_preorders preorder WHERE preorder.private_event_id = private_events.id
            AND preorder.revision = private_events.preorder_revision)`)
        .bind(access.user.id, now, now, id, parsed.data.expectedRevision),
      db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'private_event.preorders.approved', 'private_event', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM private_events WHERE id = ? AND revision = ? AND preorder_status = 'approved')`)
        .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now,
          JSON.stringify({ preorderRevision: parsed.data.expectedRevision }), id, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The event changed or the preorder is not ready for approval.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The preorder could not be approved. Reload it and try again.", 409);
  }
  return loadPreorders(context, id);
});

async function loadPreorders(context: RequestContext, id: string) {
  const event = await findEvent(context.env.DB!, id);
  if (!event) return apiFailure(context, "NOT_FOUND", "The event was not found.", 404);
  const rows = event.preorderRevision
    ? await context.env.DB!.prepare(`SELECT id, menu_item_id AS itemId, menu_revision AS menuRevision,
        item_name_snapshot AS itemName, locale, quantity, special_instructions AS specialInstructions, takeaway
      FROM private_event_preorders WHERE private_event_id = ? AND revision = ? ORDER BY created_at, id LIMIT 20`)
      .bind(id, event.preorderRevision).all<PreorderRow>()
    : { results: [] as PreorderRow[] };
  context.header("Cache-Control", "no-store, private");
  return context.json(PrivateEventPreordersSchema.parse({
    event,
    items: rows.results.map((row) => ({ ...row, takeaway: Boolean(row.takeaway), synthetic: true })),
    conversionStatus: event.preorderStatus === "converted" ? "converted"
      : event.preorderStatus === "pending_conversion" ? "pending_conversion"
      : event.preorderStatus === "requires_review" ? "manual_review_required" : "not_ready",
    synthetic: true,
  }));
}

async function inspectPreorderMenu(db: D1Database, eventId: string, revision: number) {
  const result = await db.prepare(`SELECT preorder.id, preorder.menu_item_id AS itemId,
      preorder.menu_revision AS menuRevision, preorder.item_name_snapshot AS itemName, preorder.locale,
      preorder.quantity, preorder.special_instructions AS specialInstructions, preorder.takeaway,
      item.published_revision AS currentMenuRevision, item.is_synthetic AS itemSynthetic, item.archived_at AS itemArchivedAt,
      menu.state AS menuState, menu.available, menu.sold_out AS soldOut, menu.preparation_station AS preparationStation,
      category.active AS categoryActive, category.state AS categoryState, category.archived_at AS categoryArchivedAt,
      translation.state AS translationState,
      EXISTS (SELECT 1 FROM preparation_station_controls control WHERE control.station = menu.preparation_station
        AND control.is_synthetic = 1 AND control.is_paused = 1) AS stationPaused,
      EXISTS (SELECT 1 FROM preparation_item_availability availability WHERE availability.menu_item_id = item.id
        AND availability.station = menu.preparation_station AND availability.is_synthetic = 1
        AND availability.is_sold_out = 1) AS itemSoldOut
    FROM private_event_preorders preorder
    LEFT JOIN menu_items item ON item.id = preorder.menu_item_id
    LEFT JOIN menu_item_revisions menu ON menu.item_id = item.id AND menu.revision = item.published_revision
    LEFT JOIN menu_categories category ON category.id = menu.category_id
    LEFT JOIN menu_translations translation ON translation.item_id = item.id
      AND translation.revision = menu.revision AND translation.locale = preorder.locale
    WHERE preorder.private_event_id = ? AND preorder.revision = ? ORDER BY preorder.created_at, preorder.id LIMIT 20`)
    .bind(eventId, revision).all<PreorderMenuRow>();
  return result.results;
}

function preorderMenuIssue(lines: PreorderMenuRow[], requireApprovedRevision: boolean) {
  if (lines.some((line) => line.currentMenuRevision === null || line.itemSynthetic !== 1 || line.itemArchivedAt !== null
    || line.menuState !== "published" || line.available !== 1 || line.soldOut !== 0
    || line.preparationStation !== "food" && line.preparationStation !== "beverage"
    || line.categoryActive !== 1 || line.categoryState !== "published" || line.categoryArchivedAt !== null
    || line.stationPaused !== 0 || line.itemSoldOut !== 0)) return "menu_unavailable" as const;
  if (lines.some((line) => line.translationState !== "published")) return "locale_mismatch" as const;
  if (requireApprovedRevision && lines.some((line) => line.currentMenuRevision !== line.menuRevision)) return "menu_changed" as const;
  return null;
}

async function markPreorderForReview(context: RequestContext, id: string, expectedRevision: number,
  reason: "menu_changed" | "menu_unavailable" | "locale_mismatch", actorId: string) {
  const db = context.env.DB!;
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`UPDATE private_events SET preorder_status = 'requires_review', preorder_review_reason = ?,
          revision = revision + 1, updated_at = ?
        WHERE id = ? AND revision = ? AND status = 'arrived' AND preorder_status = 'pending_conversion'
          AND preorder_order_id IS NULL`)
        .bind(reason, now, id, expectedRevision),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'private_event.preorders.review_required', 'private_event', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM private_events WHERE id = ? AND revision = ? + 1
          AND preorder_status = 'requires_review' AND preorder_review_reason = ?)`)
        .bind(crypto.randomUUID(), actorId, id, context.get("requestId"), now,
          JSON.stringify({ reason }), id, expectedRevision, reason),
    ]);
    return result[0]?.meta.changes === 1;
  } catch {
    return false;
  }
}

async function findEvent(db: D1Database, id: string) {
  const row = await db.prepare(eventProjection() + " AND event.id = ? LIMIT 1").bind(id).first<EventRow>();
  if (!row) return null;
  return toPrivateEvent(row);
}

function depositProjection() {
  return `SELECT id, private_event_id AS privateEventId, amount_satang AS amountSatang, method, status, revision,
      transaction_reference AS transactionReference, received_amount_satang AS receivedAmountSatang,
      change_satang AS changeSatang, received_service_day_id AS serviceDayId, submitted_by AS submittedBy,
      verified_by AS verifiedBy, applied_payment_id AS appliedPaymentId, rejection_reason AS rejectionReason,
      owner_review_reason AS ownerReviewReason, created_at AS createdAt, verified_at AS verifiedAt,
      applied_at AS appliedAt FROM private_event_deposits`;
}

function eventProjection() {
  return `SELECT event.id, event.reservation_id AS reservationId, event.event_label AS eventLabel,
      event.status, event.revision, request.business_date AS businessDate,
      request.requested_time_local AS requestedTimeLocal, request.party_size AS partySize,
      (SELECT allocation.zone_id FROM reservation_allocations allocation
        WHERE allocation.reservation_id = request.id
          AND (allocation.released_at IS NULL OR allocation.release_reason = 'guest_arrived')
        ORDER BY CASE WHEN allocation.released_at IS NULL THEN 0 ELSE 1 END,
          allocation.allocated_at DESC, allocation.id DESC LIMIT 1) AS zoneId,
      event.dining_session_id AS diningSessionId,
      event.coordinator_user_id AS coordinatorUserId, coordinator.display_name AS coordinatorDisplayName,
      event.preorder_status AS preorderStatus, event.preorder_revision AS preorderRevision,
      event.preorder_order_id AS preorderOrderId, order_row.total_satang AS preorderOrderTotalSatang,
      event.preorder_review_reason AS preorderReviewReason,
      event.deposit_policy_revision AS depositPolicyRevision, policy.value_json AS depositPolicyJson,
      event.created_at AS createdAt, event.updated_at AS updatedAt
    FROM private_events event
    JOIN reservation_requests request ON request.id = event.reservation_id
    LEFT JOIN settings_revisions policy ON policy.setting_key = event.deposit_policy_key AND policy.revision = event.deposit_policy_revision
    LEFT JOIN orders order_row ON order_row.id = event.preorder_order_id
    LEFT JOIN users coordinator ON coordinator.id = event.coordinator_user_id
    WHERE event.is_synthetic = 1`;
}

function toPrivateEvent(row: EventRow): PrivateEvent {
  const policy = row.depositPolicyRevision === null
    ? { mode: "unconfigured" as const }
    : parsePolicy(row.depositPolicyJson ?? "");
  if (!policy) throw new Error("Invalid private event deposit policy snapshot.");
  return PrivateEventSchema.parse({
    ...row,
    depositPolicy: policy,
    depositPolicyStatus: policy.mode === "unconfigured" ? "unconfigured" : policy.mode === "no_deposit" ? "no_deposit" : "fixed_amount",
    synthetic: true,
  });
}

function parsePolicy(valueJson: string): PrivateEventDepositPolicyInput | null {
  try {
    const parsed = PrivateEventDepositPolicyInputSchema.safeParse(JSON.parse(valueJson));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function policyRevision(context: RequestContext, row: PolicyRow) {
  const policy = parsePolicy(row.valueJson);
  if (!policy) throw new Error("Invalid private event deposit policy revision.");
  return {
    revision: row.revision,
    state: row.state,
    policy,
    verifiedAt: await verificationTime(context.env.DB!, row.id),
    publishedAt: row.publishedAt,
  };
}

async function verificationTime(db: D1Database, id: string) {
  return (await db.prepare(`SELECT occurred_at AS verifiedAt FROM audit_events
    WHERE entity_type = 'setting' AND entity_id = ? AND action = 'settings.private_event_policy.verified'
    ORDER BY occurred_at LIMIT 1`).bind(id).first<{ verifiedAt: string }>())?.verifiedAt ?? null;
}

async function owner(context: RequestContext, mutation = false) {
  const actor = await authorize(context, mutation ? "write" : "read");
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner can change the private event deposit policy.", 403);
  return actor;
}

async function authorize(context: RequestContext, action: "read" | "write") {
  if (!isLocalDevelopment(context)) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Local private event management is unavailable.", 503);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage private events.", 401);
  const permittedRole = actor.user.role === "owner" || actor.user.role === "manager";
  const capability = action === "read" ? "reservations:read" : "reservations:write";
  if (!permittedRole || !actor.capabilities.includes("*") && !actor.capabilities.includes(capability)) {
    return apiFailure(context, "FORBIDDEN", "This account cannot manage private events.", 403);
  }
  if (action === "write" && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
