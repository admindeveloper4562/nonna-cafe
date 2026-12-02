import { Hono } from "hono";
import {
  PaymentEvidenceDispositionInputSchema,
  PaymentEvidenceDispositionResultSchema,
  PaymentEvidenceHoldInputSchema,
  PaymentEvidenceHoldReleaseInputSchema,
  PaymentEvidenceHoldResultSchema,
  PaymentEvidenceListSchema,
  PaymentEvidenceReviewInputSchema,
  PaymentEvidenceSchema,
  PaymentEvidenceUploadResultSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { recordPaymentEvidenceDisposition } from "./privacy";
import { readBoundedJsonBody } from "./request-body";

const maxFileBytes = 5 * 1024 * 1024;
const maxMultipartBytes = maxFileBytes + 64 * 1024;
const idempotencyKeyPattern = /^[A-Za-z0-9_-]{16,100}$/;
const retentionMilliseconds = 360 * 24 * 60 * 60 * 1000;

export const paymentEvidenceApi = new Hono<RequestEnvironment>();

paymentEvidenceApi.post("/staff/payments/:paymentId/evidence", async (context) => {
  const access = await authorize(context, "payments:evidence:upload", true);
  if (access instanceof Response) return access;
  if (access.actor.user.role !== "staff") return apiFailure(context, "FORBIDDEN", "Only the assigned receptionist may upload synthetic transfer evidence.", 403);
  const bucket = context.env.PRIVATE_MEDIA;
  if (!bucket) return apiFailure(context, "SERVICE_UNAVAILABLE", "Private local evidence storage is unavailable.", 503);
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);

  const paymentId = context.req.param("paymentId");
  const payment = await access.db.prepare(`SELECT payment.id, payment.bill_id AS billId
    FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
    WHERE payment.id = ? AND payment.method = 'bank_transfer' AND payment.status = 'pending' AND bill.is_synthetic = 1`)
    .bind(paymentId).first<{ id: string; billId: string }>();
  if (!payment) return apiFailure(context, "NOT_FOUND", "The pending synthetic transfer was not found.", 404);

  const contentType = context.req.header("content-type") ?? "";
  const bounded = await readBoundedMultipart(context.req.raw, contentType);
  if (bounded.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The transfer image exceeds the 5 MB limit.", 413);
  if (bounded.kind !== "valid") return apiFailure(context, "INVALID_REQUEST", "Attach one supported transfer image.", 400);
  let file: File;
  try {
    const form = await new Response(bounded.bytes, { headers: { "Content-Type": contentType } }).formData();
    const entries = [...form.entries()];
    if (entries.length !== 1 || entries[0]?.[0] !== "evidence" || typeof entries[0][1] === "string") {
      return apiFailure(context, "INVALID_REQUEST", "Attach exactly one transfer image.", 400);
    }
    file = entries[0][1];
  } catch {
    return apiFailure(context, "INVALID_REQUEST", "The transfer image could not be read.", 400);
  }
  if (!file.size || file.size > maxFileBytes) return apiFailure(context, "PAYLOAD_TOO_LARGE", "The transfer image must be between 1 byte and 5 MB.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = inspectPaymentEvidenceImage(bytes, file.type);
  if (!image) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Use a valid JPEG, PNG, or WebP image.", 415);
  const sha256 = await hashBytes(bytes);
  const requestHash = await hashText(`${payment.id}:${key}:${sha256}`);
  const existing = await access.db.prepare(`SELECT evidence.id, evidence.bill_id AS billId, evidence.payment_id AS paymentId, evidence.object_key AS objectKey,
      evidence.content_type AS contentType, evidence.byte_size AS byteSize, evidence.sha256, evidence.status, evidence.revision,
      evidence.idempotency_key AS idempotencyKey, evidence.request_hash AS requestHash,
      evidence.uploaded_by AS uploadedBy, evidence.uploaded_at AS uploadedAt,
      evidence.reviewed_at AS reviewedAt, evidence.review_reason AS reviewReason,
      evidence.disposition_status AS dispositionStatus, evidence.disposed_by AS disposedBy,
      evidence.disposed_at AS disposedAt, evidence.disposition_requested_at AS dispositionRequestedAt,
      payment.status AS paymentStatus, payment.verified_at AS paymentClosedAt,
      (SELECT hold.id FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldId,
      (SELECT hold.revision FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldRevision
    FROM bill_payment_evidence evidence JOIN bill_payments payment ON payment.id = evidence.payment_id
    WHERE evidence.payment_id = ? LIMIT 1`).bind(payment.id).first<EvidenceRow>();

  let evidence: EvidenceRow;
  let created = false;
  if (existing) {
    if (existing.idempotencyKey !== key || existing.requestHash !== requestHash || existing.sha256 !== sha256) {
      return apiFailure(context, "CONFLICT", "A different evidence upload is already recorded for this payment.", 409);
    }
    evidence = existing;
    if (existing.status !== "uploading") {
      return context.json(PaymentEvidenceUploadResultSchema.parse({ evidence: projectEvidence(existing), created: false }));
    }
  } else {
    const id = crypto.randomUUID();
    const uploadedAt = new Date().toISOString();
    const objectKey = `private/payment-evidence/v1/${id}/${crypto.randomUUID()}.${image.extension}`;
    try {
      await access.db.prepare(`INSERT INTO bill_payment_evidence
        (id, bill_id, payment_id, object_key, content_type, byte_size, sha256, status, revision,
         idempotency_key, request_hash, uploaded_by, uploaded_at, is_synthetic)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'uploading', 1, ?, ?, ?, ?, 1)`)
        .bind(id, payment.billId, payment.id, objectKey, image.contentType, bytes.byteLength, sha256, key, requestHash, access.actor.user.id, uploadedAt).run();
      evidence = { id, billId: payment.billId, paymentId: payment.id, objectKey, contentType: image.contentType,
        byteSize: bytes.byteLength, sha256, status: "uploading", revision: 1, idempotencyKey: key, requestHash,
        uploadedBy: access.actor.user.id, uploadedAt, reviewedAt: null, reviewReason: null,
        dispositionStatus: "retained", disposedBy: null, disposedAt: null, dispositionRequestedAt: null,
        paymentStatus: "pending", paymentClosedAt: null, activeLegalHoldId: null, activeLegalHoldRevision: null };
      created = true;
    } catch {
      const raced = await access.db.prepare(`SELECT evidence.id, evidence.bill_id AS billId, evidence.payment_id AS paymentId,
          evidence.object_key AS objectKey, evidence.content_type AS contentType, evidence.byte_size AS byteSize,
          evidence.sha256, evidence.status, evidence.revision, evidence.idempotency_key AS idempotencyKey,
          evidence.request_hash AS requestHash, evidence.uploaded_by AS uploadedBy, evidence.uploaded_at AS uploadedAt,
          evidence.reviewed_at AS reviewedAt, evidence.review_reason AS reviewReason,
          evidence.disposition_status AS dispositionStatus, evidence.disposed_by AS disposedBy,
          evidence.disposed_at AS disposedAt, evidence.disposition_requested_at AS dispositionRequestedAt,
          payment.status AS paymentStatus, payment.verified_at AS paymentClosedAt,
          (SELECT hold.id FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldId,
          (SELECT hold.revision FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldRevision
        FROM bill_payment_evidence evidence JOIN bill_payments payment ON payment.id = evidence.payment_id
        WHERE evidence.payment_id = ? LIMIT 1`).bind(payment.id).first<EvidenceRow>();
      if (!raced || raced.idempotencyKey !== key || raced.requestHash !== requestHash) {
        return apiFailure(context, "CONFLICT", "The payment changed or already has different evidence. Reload before retrying.", 409);
      }
      if (raced.status !== "uploading") return context.json(PaymentEvidenceUploadResultSchema.parse({ evidence: projectEvidence(raced), created: false }));
      evidence = raced;
    }
  }

  try {
    await bucket.put(evidence.objectKey, bytes, { httpMetadata: {
      contentType: image.contentType,
      contentDisposition: `inline; filename="payment-evidence-${evidence.id}.${image.extension}"`,
      cacheControl: "private, no-store",
    }, customMetadata: { evidenceId: evidence.id, sha256 } });
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Private evidence storage could not save the image. Retry with the same key.", 503);
  }

  const now = new Date().toISOString();
  try {
    await access.db.batch([
      access.db.prepare(`UPDATE bill_payment_evidence SET status = 'pending', revision = revision + 1
        WHERE id = ? AND status = 'uploading' AND revision = 1
          AND EXISTS (SELECT 1 FROM bill_payments WHERE id = ? AND status = 'pending')`).bind(evidence.id, payment.id),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'billing.payment_evidence.uploaded', 'payment_evidence', ?, ?, ?, json_object('contentType', ?, 'byteSize', ?)
        WHERE EXISTS (SELECT 1 FROM bill_payment_evidence WHERE id = ? AND status = 'pending')`)
        .bind(`payment-evidence-upload-${evidence.id}`, access.actor.user.id, evidence.id, context.get("requestId"), now, image.contentType, bytes.byteLength, evidence.id),
    ]);
  } catch {
    const concurrent = await loadEvidence(access.db, evidence.id);
    if (concurrent?.status === "pending") return context.json(PaymentEvidenceUploadResultSchema.parse({ evidence: projectEvidence(concurrent), created: false }));
    await bucket.delete(evidence.objectKey).catch(() => undefined);
    return apiFailure(context, "CONFLICT", "The payment changed during upload. No evidence was published for review.", 409);
  }

  const committed = await loadEvidence(access.db, evidence.id);
  if (!committed || committed.status !== "pending") {
    await bucket.delete(evidence.objectKey).catch(() => undefined);
    await access.db.prepare("DELETE FROM bill_payment_evidence WHERE id = ? AND status = 'uploading'").bind(evidence.id).run().catch(() => undefined);
    return apiFailure(context, "CONFLICT", "The payment changed during upload. No evidence was published for review.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(PaymentEvidenceUploadResultSchema.parse({ evidence: projectEvidence(committed), created }), created ? 201 : 200);
});

paymentEvidenceApi.get("/staff/billing/:billId/evidence", async (context) => {
  const access = await authorizeAny(context, ["billing:evidence:read", "payments:evidence:upload"]);
  if (access instanceof Response) return access;
  try {
    const rows = await access.db.prepare(`SELECT evidence.id, evidence.bill_id AS billId,
        evidence.payment_id AS paymentId, evidence.object_key AS objectKey,
        evidence.content_type AS contentType, evidence.byte_size AS byteSize, evidence.sha256,
        evidence.status, evidence.revision, evidence.idempotency_key AS idempotencyKey,
        evidence.request_hash AS requestHash, evidence.uploaded_by AS uploadedBy, evidence.uploaded_at AS uploadedAt,
        evidence.reviewed_at AS reviewedAt, evidence.review_reason AS reviewReason,
        evidence.disposition_status AS dispositionStatus, evidence.disposed_by AS disposedBy,
        evidence.disposed_at AS disposedAt, evidence.disposition_requested_at AS dispositionRequestedAt,
        payment.status AS paymentStatus, payment.verified_at AS paymentClosedAt,
        (SELECT hold.id FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldId,
        (SELECT hold.revision FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldRevision
      FROM bill_payment_evidence evidence JOIN bill_payments payment ON payment.id = evidence.payment_id
      WHERE evidence.bill_id = ? AND evidence.is_synthetic = 1 AND evidence.status <> 'uploading'
        AND (? <> 'staff' OR evidence.uploaded_by = ?)
      ORDER BY evidence.uploaded_at DESC LIMIT 100`).bind(context.req.param("billId"), access.actor.user.role, access.actor.user.id).all<EvidenceRow>();
    return context.json(PaymentEvidenceListSchema.parse({ evidence: rows.results.map(projectEvidence) }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Payment evidence metadata is unavailable.", 503);
  }
});

paymentEvidenceApi.get("/staff/payment-evidence/:id/file", async (context) => {
  const access = await authorize(context, "billing:evidence:read");
  if (access instanceof Response) return access;
  if (!context.env.PRIVATE_MEDIA) return apiFailure(context, "SERVICE_UNAVAILABLE", "Private local evidence storage is unavailable.", 503);
  const evidence = await loadEvidence(access.db, context.req.param("id"));
  if (!evidence || evidence.status === "uploading" || evidence.dispositionStatus !== "retained") {
    return apiFailure(context, "NOT_FOUND", "The payment evidence was not found.", 404);
  }
  try {
    const object = await context.env.PRIVATE_MEDIA.get(evidence.objectKey);
    if (!object) return apiFailure(context, "SERVICE_UNAVAILABLE", "The private evidence object is unavailable.", 503);
    return new Response(object.body, { headers: {
      "Cache-Control": "no-store, private",
      "Content-Disposition": `inline; filename="payment-evidence-${evidence.id}.${extensionFor(evidence.contentType)}"`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Content-Type": evidence.contentType,
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The private evidence object is unavailable.", 503);
  }
});

paymentEvidenceApi.post("/staff/payment-evidence/:id/review", async (context) => {
  const access = await authorize(context, "billing:evidence:review", true);
  if (access instanceof Response) return access;
  if (access.actor.user.role !== "manager" && access.actor.user.role !== "owner") {
    return apiFailure(context, "FORBIDDEN", "A manager or owner must review transfer evidence.", 403);
  }
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The review request is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "Provide a review decision.", 400);
  const parsed = PaymentEvidenceReviewInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid evidence review decision.", 422);
  const id = context.req.param("id");
  const now = new Date().toISOString();
  try {
    await access.db.batch([
      access.db.prepare(`UPDATE bill_payment_evidence SET status = ?, revision = revision + 1,
          reviewed_by = ?, reviewed_at = ?, review_reason = ?
        WHERE id = ? AND status = 'pending' AND disposition_status = 'retained' AND revision = ? AND is_synthetic = 1`)
        .bind(parsed.data.decision, access.actor.user.id, now, parsed.data.reason ?? null, id, parsed.data.expectedRevision),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'billing.payment_evidence.reviewed', 'payment_evidence', ?, ?, ?, json_object('decision', ?, 'reasonCode', ?)
        WHERE EXISTS (SELECT 1 FROM bill_payment_evidence WHERE id = ? AND status = ? AND reviewed_by = ?)`)
        .bind(`payment-evidence-review-${id}`, access.actor.user.id, id, context.get("requestId"), now, parsed.data.decision, parsed.data.reason ?? null, id, parsed.data.decision, access.actor.user.id),
    ]);
  } catch {
    return apiFailure(context, "CONFLICT", "The evidence changed. Reload before reviewing it.", 409);
  }
  const updated = await loadEvidence(access.db, id);
  if (!updated || updated.status !== parsed.data.decision || updated.reviewedAt !== now) {
    return apiFailure(context, "CONFLICT", "The evidence changed. Reload before reviewing it.", 409);
  }
  return context.json(PaymentEvidenceSchema.parse(projectEvidence(updated)));
});

paymentEvidenceApi.post("/staff/payment-evidence/:id/holds", async (context) => {
  const access = await authorize(context, "billing:evidence:dispose", true);
  if (access instanceof Response) return access;
  if (access.actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner may place a payment evidence hold.", 403);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The hold request is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "Choose a hold reason.", 400);
  const parsed = PaymentEvidenceHoldInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid hold reason.", 422);
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const id = context.req.param("id");
  const evidence = await loadEvidence(access.db, id);
  if (!evidence) return apiFailure(context, "NOT_FOUND", "The payment evidence was not found.", 404);
  const requestHash = await hashText(`${id}:${parsed.data.reasonCode}`);
  const previous = await access.db.prepare(`SELECT id, evidence_id AS evidenceId, reason_code AS reasonCode,
      active, revision, request_hash AS requestHash FROM payment_evidence_legal_holds
    WHERE evidence_id = ? AND idempotency_key = ? LIMIT 1`).bind(id, key).first<EvidenceHoldRow>();
  if (previous) {
    if (previous.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "The retry key was used for a different hold.", 409);
    return context.json(PaymentEvidenceHoldResultSchema.parse({ ...projectEvidenceHold(previous), created: false }));
  }
  if (evidence.dispositionStatus !== "retained" || evidence.activeLegalHoldId) {
    return apiFailure(context, "CONFLICT", "Evidence is already under hold or disposition.", 409);
  }
  const holdId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`INSERT INTO payment_evidence_legal_holds
        (id, evidence_id, reason_code, idempotency_key, request_hash, created_by, created_at, is_synthetic)
        SELECT ?, ?, ?, ?, ?, ?, ?, 1 WHERE EXISTS (
          SELECT 1 FROM bill_payment_evidence WHERE id = ? AND is_synthetic = 1 AND disposition_status = 'retained')`)
        .bind(holdId, id, parsed.data.reasonCode, key, requestHash, access.actor.user.id, now, id),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'billing.payment_evidence.hold_created', 'payment_evidence', ?, ?, ?, json_object('reasonCode', ?)
        WHERE EXISTS (SELECT 1 FROM payment_evidence_legal_holds WHERE id = ? AND active = 1 AND created_by = ?)`)
        .bind(`payment-evidence-hold-${holdId}`, access.actor.user.id, id, context.get("requestId"), now, parsed.data.reasonCode, holdId, access.actor.user.id),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "Evidence changed before the hold was saved.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "Evidence is already under hold or disposition.", 409);
  }
  const hold = await loadEvidenceHold(access.db, holdId);
  if (!hold) return apiFailure(context, "SERVICE_UNAVAILABLE", "The evidence hold could not be confirmed.", 503);
  return context.json(PaymentEvidenceHoldResultSchema.parse({ ...projectEvidenceHold(hold), created: true }), 201);
});

paymentEvidenceApi.post("/staff/payment-evidence/:id/holds/:holdId/release", async (context) => {
  const access = await authorize(context, "billing:evidence:dispose", true);
  if (access instanceof Response) return access;
  if (access.actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner may release a payment evidence hold.", 403);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The release request is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "Confirm the hold revision.", 400);
  const parsed = PaymentEvidenceHoldReleaseInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Confirm the hold revision.", 422);
  const id = context.req.param("id");
  const holdId = context.req.param("holdId");
  const current = await loadEvidenceHold(access.db, holdId, id);
  if (!current) return apiFailure(context, "NOT_FOUND", "The payment evidence hold was not found.", 404);
  if (!current.active) return context.json(PaymentEvidenceHoldResultSchema.parse({ ...projectEvidenceHold(current), created: false }));
  if (current.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The hold changed. Reload before releasing it.", 409);
  const now = new Date().toISOString();
  try {
    const results = await access.db.batch([
      access.db.prepare(`UPDATE payment_evidence_legal_holds SET active = 0, released_by = ?, released_at = ?, revision = revision + 1
        WHERE id = ? AND evidence_id = ? AND active = 1 AND revision = ? AND is_synthetic = 1`)
        .bind(access.actor.user.id, now, holdId, id, parsed.data.expectedRevision),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'billing.payment_evidence.hold_released', 'payment_evidence', ?, ?, ?, '{}'
        WHERE EXISTS (SELECT 1 FROM payment_evidence_legal_holds WHERE id = ? AND active = 0 AND revision = ? AND released_by = ?)`)
        .bind(`payment-evidence-hold-release-${holdId}`, access.actor.user.id, id, context.get("requestId"), now, holdId, parsed.data.expectedRevision + 1, access.actor.user.id),
    ]);
    if (results[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The hold changed. Reload before releasing it.", 409);
  } catch {
    return apiFailure(context, "CONFLICT", "The hold changed. Reload before releasing it.", 409);
  }
  const released = await loadEvidenceHold(access.db, holdId, id);
  if (!released) return apiFailure(context, "SERVICE_UNAVAILABLE", "The hold release could not be confirmed.", 503);
  return context.json(PaymentEvidenceHoldResultSchema.parse({ ...projectEvidenceHold(released), created: false }));
});

paymentEvidenceApi.post("/staff/payment-evidence/:id/dispose", async (context) => {
  const access = await authorize(context, "billing:evidence:dispose", true);
  if (access instanceof Response) return access;
  if (access.actor.user.role !== "owner") return apiFailure(context, "FORBIDDEN", "Only the owner may dispose of payment evidence.", 403);
  if (!context.env.PRIVATE_MEDIA) return apiFailure(context, "SERVICE_UNAVAILABLE", "Private local evidence storage is unavailable.", 503);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The disposition request is too large.", 413);
  if (body.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "Confirm an eligible retention disposition.", 400);
  const parsed = PaymentEvidenceDispositionInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Confirm the eligible retention disposition.", 422);
  const id = context.req.param("id");
  let evidence = await loadEvidence(access.db, id);
  if (!evidence) return apiFailure(context, "NOT_FOUND", "The payment evidence was not found.", 404);
  if (evidence.dispositionStatus === "disposed") {
    return context.json(PaymentEvidenceDispositionResultSchema.parse({ evidenceId: id, dispositionStatus: "disposed", revision: evidence.revision }));
  }
  if (evidence.activeLegalHoldId) return apiFailure(context, "CONFLICT", "Evidence is under an active legal hold.", 409);
  if (evidence.revision !== parsed.data.expectedRevision) return apiFailure(context, "CONFLICT", "The evidence changed. Reload before disposition.", 409);
  if (evidence.dispositionStatus === "retained") {
    const eligibleAt = retentionEligibleAt(evidence.paymentStatus, evidence.paymentClosedAt);
    if (evidence.status === "uploading" || evidence.status === "pending" || !eligibleAt || Date.parse(eligibleAt) > Date.now()) {
      return apiFailure(context, "CONFLICT", "Evidence remains retained until 360 days after the payment decision.", 409);
    }
    const now = new Date().toISOString();
    try {
      await access.db.batch([
        access.db.prepare(`UPDATE bill_payment_evidence SET disposition_status = 'disposing',
            disposition_requested_by = ?, disposition_requested_at = ?, revision = revision + 1
          WHERE id = ? AND revision = ? AND disposition_status = 'retained' AND status IN ('accepted', 'rejected')
            AND NOT EXISTS (SELECT 1 FROM payment_evidence_legal_holds WHERE evidence_id = ? AND active = 1)`)
          .bind(access.actor.user.id, now, id, parsed.data.expectedRevision, id),
        access.db.prepare(`INSERT INTO audit_events
          (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
          SELECT ?, ?, 'billing.payment_evidence.disposition_started', 'payment_evidence', ?, ?, ?, json_object('reasonCode', ?)
          WHERE EXISTS (SELECT 1 FROM bill_payment_evidence WHERE id = ? AND disposition_status = 'disposing' AND disposition_requested_by = ?)`)
          .bind(`payment-evidence-disposition-${id}`, access.actor.user.id, id, context.get("requestId"), now, parsed.data.reason, id, access.actor.user.id),
      ]);
    } catch {
      return apiFailure(context, "CONFLICT", "The evidence changed. Reload before disposition.", 409);
    }
    evidence = await loadEvidence(access.db, id);
    if (!evidence || evidence.dispositionStatus !== "disposing") return apiFailure(context, "CONFLICT", "The evidence changed. Reload before disposition.", 409);
  }

  try {
    if (!evidence.dispositionRequestedAt) throw new Error("approved disposition timestamp is missing");
    await recordPaymentEvidenceDisposition(context, id, evidence.dispositionRequestedAt);
    await context.env.PRIVATE_MEDIA.delete(evidence.objectKey);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Disposition is pending. Retry after private storage and its audit ledger recover.", 503);
  }
  const now = new Date().toISOString();
  try {
    await access.db.batch([
      access.db.prepare(`UPDATE bill_payment_evidence SET disposition_status = 'disposed', disposed_by = ?, disposed_at = ?, revision = revision + 1
        WHERE id = ? AND disposition_status = 'disposing' AND revision = ?`).bind(access.actor.user.id, now, id, evidence.revision),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'billing.payment_evidence.disposed', 'payment_evidence', ?, ?, ?, '{}'
        WHERE EXISTS (SELECT 1 FROM bill_payment_evidence WHERE id = ? AND disposition_status = 'disposed')`)
        .bind(`payment-evidence-disposed-${id}`, access.actor.user.id, id, context.get("requestId"), now, id),
    ]);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Evidence is removed from storage; retry to finalize the local disposition record.", 503);
  }
  const disposed = await loadEvidence(access.db, id);
  if (!disposed || disposed.dispositionStatus !== "disposed") return apiFailure(context, "SERVICE_UNAVAILABLE", "Evidence disposition could not be finalized.", 503);
  return context.json(PaymentEvidenceDispositionResultSchema.parse({ evidenceId: id, dispositionStatus: "disposed", revision: disposed.revision }));
});

export function inspectPaymentEvidenceImage(bytes: Uint8Array, declaredType: string): { contentType: "image/jpeg" | "image/png" | "image/webp"; extension: "jpg" | "png" | "webp" } | null {
  if (bytes.byteLength < 12 || bytes.byteLength > maxFileBytes) return null;
  if (declaredType === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }
  if (declaredType === "image/png" && bytes.length >= 45
    && bytes.slice(0, 8).every((value, index) => value === [137, 80, 78, 71, 13, 10, 26, 10][index])
    && readAscii(bytes, 12, 16) === "IHDR" && readAscii(bytes, bytes.length - 8, bytes.length - 4) === "IEND") {
    const width = readUint32(bytes, 16);
    const height = readUint32(bytes, 20);
    if (width > 0 && height > 0 && width <= 20_000 && height <= 20_000) return { contentType: "image/png", extension: "png" };
  }
  if (declaredType === "image/webp" && bytes.length >= 20 && readAscii(bytes, 0, 4) === "RIFF"
    && readUint32LittleEndian(bytes, 4) + 8 === bytes.length && readAscii(bytes, 8, 12) === "WEBP"
    && ["VP8 ", "VP8L", "VP8X"].includes(readAscii(bytes, 12, 16))) {
    return { contentType: "image/webp", extension: "webp" };
  }
  return null;
}

async function authorize(context: RequestContext, capability: string, write = false) {
  context.header("Cache-Control", "no-store");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local payment evidence workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot access payment evidence.", 403);
  if (write && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return { db: context.env.DB, actor };
}

async function authorizeAny(context: RequestContext, capabilities: string[]) {
  context.header("Cache-Control", "no-store");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local payment evidence workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!capabilities.some((capability) => hasCapability(actor, capability))) return apiFailure(context, "FORBIDDEN", "This account cannot access payment evidence.", 403);
  return { db: context.env.DB, actor };
}

async function readBoundedMultipart(request: Request, contentType: string): Promise<{ kind: "valid"; bytes: ArrayBuffer } | { kind: "invalid" | "too-large" }> {
  if (!/^multipart\/form-data;\s*boundary=/i.test(contentType)) return { kind: "invalid" };
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxMultipartBytes) return { kind: "too-large" };
  const reader = request.body?.getReader();
  if (!reader) return { kind: "invalid" };
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxMultipartBytes) {
        await reader.cancel().catch(() => undefined);
        return { kind: "too-large" };
      }
      chunks.push(value);
    }
  } catch {
    return { kind: "invalid" };
  }
  const buffer = new ArrayBuffer(size);
  const bytes = new Uint8Array(buffer);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return { kind: "valid", bytes: buffer };
}

async function loadEvidence(db: D1Database, id: string) {
  return db.prepare(`SELECT evidence.id, evidence.bill_id AS billId, evidence.payment_id AS paymentId,
      evidence.object_key AS objectKey, evidence.content_type AS contentType, evidence.byte_size AS byteSize,
      evidence.sha256, evidence.status, evidence.revision, evidence.idempotency_key AS idempotencyKey,
      evidence.request_hash AS requestHash, evidence.uploaded_by AS uploadedBy, evidence.uploaded_at AS uploadedAt,
      evidence.reviewed_at AS reviewedAt, evidence.review_reason AS reviewReason,
      evidence.disposition_status AS dispositionStatus, evidence.disposed_by AS disposedBy,
      evidence.disposed_at AS disposedAt, evidence.disposition_requested_at AS dispositionRequestedAt,
      payment.status AS paymentStatus, payment.verified_at AS paymentClosedAt,
      (SELECT hold.id FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldId,
      (SELECT hold.revision FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = evidence.id AND hold.active = 1 LIMIT 1) AS activeLegalHoldRevision
    FROM bill_payment_evidence evidence JOIN bill_payments payment ON payment.id = evidence.payment_id
    WHERE evidence.id = ? AND evidence.is_synthetic = 1 LIMIT 1`).bind(id).first<EvidenceRow>();
}

async function loadEvidenceHold(db: D1Database, id: string, evidenceId?: string) {
  const evidenceFilter = evidenceId ? "AND hold.evidence_id = ?" : "";
  return db.prepare(`SELECT hold.id, hold.evidence_id AS evidenceId, hold.reason_code AS reasonCode,
      hold.active, hold.revision, hold.request_hash AS requestHash
    FROM payment_evidence_legal_holds hold JOIN bill_payment_evidence evidence ON evidence.id = hold.evidence_id
    WHERE hold.id = ? AND evidence.is_synthetic = 1 ${evidenceFilter} LIMIT 1`)
    .bind(id, ...(evidenceId ? [evidenceId] : [])).first<EvidenceHoldRow>();
}

function projectEvidenceHold(row: EvidenceHoldRow) {
  return { id: row.id, evidenceId: row.evidenceId, reasonCode: row.reasonCode, active: Boolean(row.active), revision: row.revision };
}

function projectEvidence(row: EvidenceRow) {
  return PaymentEvidenceSchema.parse({
    id: row.id, paymentId: row.paymentId, billId: row.billId, contentType: row.contentType,
    byteSize: row.byteSize, sha256: row.sha256, status: row.status, revision: row.revision,
    uploadedAt: row.uploadedAt, uploadedBy: row.uploadedBy, reviewedAt: row.reviewedAt,
    reviewReason: row.reviewReason,
    retentionEligibleAt: retentionEligibleAt(row.paymentStatus, row.paymentClosedAt),
    retentionEligible: row.status !== "uploading" && row.status !== "pending" && row.dispositionStatus === "retained"
      && !row.activeLegalHoldId
      && Boolean(retentionEligibleAt(row.paymentStatus, row.paymentClosedAt))
      && Date.parse(retentionEligibleAt(row.paymentStatus, row.paymentClosedAt) ?? "") <= Date.now(),
    activeLegalHold: row.activeLegalHoldId && row.activeLegalHoldRevision
      ? { id: row.activeLegalHoldId, revision: row.activeLegalHoldRevision } : null,
    dispositionStatus: row.dispositionStatus, synthetic: true,
  });
}

function retentionEligibleAt(status: EvidenceRow["paymentStatus"], closedAt: string | null) {
  if ((status !== "verified" && status !== "rejected") || !closedAt) return null;
  const parsed = Date.parse(closedAt);
  return Number.isFinite(parsed) ? new Date(parsed + retentionMilliseconds).toISOString() : null;
}

async function hashBytes(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, "0")).join("");
}

async function hashText(value: string) {
  return hashBytes(new TextEncoder().encode(value));
}

function readAscii(bytes: Uint8Array, start: number, end: number) {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function readUint32(bytes: Uint8Array, offset: number) {
  return ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
}

function readUint32LittleEndian(bytes: Uint8Array, offset: number) {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0;
}

function extensionFor(contentType: string) {
  return contentType === "image/jpeg" ? "jpg" : contentType === "image/png" ? "png" : "webp";
}

type EvidenceRow = {
  id: string; billId: string; paymentId: string; objectKey: string;
  contentType: "image/jpeg" | "image/png" | "image/webp"; byteSize: number; sha256: string;
  status: "uploading" | "pending" | "accepted" | "rejected"; revision: number;
  idempotencyKey: string; requestHash: string; uploadedBy: string; uploadedAt: string;
  reviewedAt: string | null; reviewReason: "image_unreadable" | "evidence_mismatch" | "not_transfer_slip" | "duplicate" | "other" | null;
  dispositionStatus: "retained" | "disposing" | "disposed"; disposedBy: string | null; disposedAt: string | null;
  dispositionRequestedAt: string | null; paymentStatus: "pending" | "verified" | "rejected"; paymentClosedAt: string | null;
  activeLegalHoldId: string | null; activeLegalHoldRevision: number | null;
};
type EvidenceHoldRow = {
  id: string; evidenceId: string; reasonCode: "legal_review" | "dispute" | "regulatory_request" | "other";
  active: number | boolean; revision: number; requestHash: string;
};
