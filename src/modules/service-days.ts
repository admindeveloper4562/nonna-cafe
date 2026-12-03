import { Hono } from "hono";
import {
  ServiceDayCloseInputSchema,
  ServiceDayCurrentSchema,
  ServiceDayMutationSchema,
  ServiceDayOpenInputSchema,
  ProtectedActualServiceDayCurrentSchema,
  ProtectedActualServiceDayMutationSchema,
  ServiceDayPaperPaymentInputSchema,
  ServiceDayPaperPaymentResultSchema,
  ServiceDayRecoveryInputSchema,
  ServiceDayRecoveryResultSchema,
  ServiceDayReconciliationInputSchema,
  ServiceDayReconciliationResultSchema,
  RmsNotificationServiceDaySummaryPayloadSchema,
  RmsNotificationServiceDaySummaryResultSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, getProtectedActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const serviceDaysApi = new Hono<RequestEnvironment>();

serviceDaysApi.get("/protected/actual/service-days/current", async (context) => {
  const access = await authorizeActualServiceDays(context);
  if (access instanceof Response) return access;
  try {
    const [day, blockers] = await Promise.all([
      access.db.prepare(`SELECT id, business_date AS businessDate, status, revision,
          opened_by AS openedBy, opened_at AS openedAt, closing_started_by AS closingStartedBy,
          closing_started_at AS closingStartedAt, closed_by AS closedBy, closed_at AS closedAt
        FROM actual_service_days
        ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'closing' THEN 1 ELSE 2 END, business_date DESC LIMIT 1`)
        .first<ServiceDayRow>(),
      getActualServiceDayBlockers(access.db),
    ]);
    context.header("Cache-Control", "no-store");
    return context.json(ProtectedActualServiceDayCurrentSchema.parse({ synthetic: false, serviceDay: day ?? null, blockers }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The protected actual service-day status is unavailable.", 503);
  }
});

serviceDaysApi.post("/protected/actual/service-days/open", async (context) => {
  const access = await authorizeActualServiceDays(context, true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service-day request is too large.", 413);
  const parsed = ServiceDayOpenInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Open a service day without client-supplied business dates.", 422);
  const blockers = await getActualServiceDayBlockers(access.db);
  if (hasActualServiceDayBlockers(blockers)) return actualServiceDayCloseBlocked(context, blockers);

  const now = new Date().toISOString();
  const businessDate = bangkokServiceDate(now);
  const id = crypto.randomUUID();
  const operationId = crypto.randomUUID();
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO actual_service_days
        (id, business_date, status, revision, opened_by, opened_at, last_operation_id, created_at, updated_at)
        VALUES (?, ?, 'open', 1, ?, ?, ?, ?, ?)`)
        .bind(id, businessDate, access.actor.user.id, now, operationId, now, now),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'service_day.opened', 'service_day', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ businessDate, revision: 1, synthetic: false })),
    ]);
  } catch {
    return apiFailure(context, "CONFLICT", "An actual service day already exists for this business date or another actual operation remains open.", 409);
  }
  const created = await access.db.prepare(`SELECT id, business_date AS businessDate, status, revision,
      opened_by AS openedBy, opened_at AS openedAt, closing_started_by AS closingStartedBy,
      closing_started_at AS closingStartedAt, closed_by AS closedBy, closed_at AS closedAt
    FROM actual_service_days WHERE id = ? AND last_operation_id = ?`).bind(id, operationId).first<ServiceDayRow>();
  if (!created) return apiFailure(context, "SERVICE_UNAVAILABLE", "The actual service day was not persisted.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(ProtectedActualServiceDayMutationSchema.parse({
    synthetic: false, serviceDay: created, blockers: await getActualServiceDayBlockers(access.db),
  }), 201);
});

serviceDaysApi.post("/protected/actual/service-days/:id/close", async (context) => {
  const access = await authorizeActualServiceDays(context, true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The close request is too large.", 413);
  const parsed = ServiceDayCloseInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the current service-day revision.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));
  const id = context.req.param("id");
  const current = await access.db.prepare("SELECT id, status, revision FROM actual_service_days WHERE id = ?")
    .bind(id).first<{ id: string; status: string; revision: number }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The actual service day was not found.", 404);
  if (current.status !== "open" || current.revision !== parsed.data.expectedRevision) {
    return apiFailure(context, "CONFLICT", "The actual service day changed. Reload before closing it.", 409);
  }
  const blockers = await getActualServiceDayBlockers(access.db);
  if (hasActualServiceDayBlockers(blockers)) return actualServiceDayCloseBlocked(context, blockers);

  const now = new Date().toISOString();
  const closingOperationId = crypto.randomUUID();
  const closedOperationId = crypto.randomUUID();
  try {
    await access.db.batch([
      access.db.prepare(`UPDATE actual_service_days SET status = 'closing', revision = revision + 1,
          closing_started_by = ?, closing_started_at = ?, last_operation_id = ?, updated_at = ?
        WHERE id = ? AND status = 'open' AND revision = ?`)
        .bind(access.actor.user.id, now, closingOperationId, now, id, parsed.data.expectedRevision),
      access.db.prepare(`UPDATE actual_service_days SET status = 'closed', revision = revision + 1,
          closed_by = ?, closed_at = ?, last_operation_id = ?, updated_at = ?
        WHERE id = ? AND status = 'closing' AND revision = ? AND last_operation_id = ?`)
        .bind(access.actor.user.id, now, closedOperationId, now, id, parsed.data.expectedRevision + 1, closingOperationId),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'service_day.closing', 'service_day', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM actual_service_days WHERE id = ? AND status = 'closed' AND last_operation_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ revision: parsed.data.expectedRevision + 1, synthetic: false }), id, closedOperationId),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'service_day.closed', 'service_day', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM actual_service_days WHERE id = ? AND status = 'closed' AND last_operation_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ revision: parsed.data.expectedRevision + 2, synthetic: false }), id, closedOperationId),
    ]);
  } catch {
    const latestBlockers = await getActualServiceDayBlockers(access.db);
    if (hasActualServiceDayBlockers(latestBlockers)) return actualServiceDayCloseBlocked(context, latestBlockers);
    return apiFailure(context, "CONFLICT", "The actual service day changed while it was closing. Reload and try again.", 409);
  }
  const closed = await access.db.prepare(`SELECT id, business_date AS businessDate, status, revision,
      opened_by AS openedBy, opened_at AS openedAt, closing_started_by AS closingStartedBy,
      closing_started_at AS closingStartedAt, closed_by AS closedBy, closed_at AS closedAt
    FROM actual_service_days WHERE id = ? AND status = 'closed' AND last_operation_id = ?`)
    .bind(id, closedOperationId).first<ServiceDayRow>();
  if (!closed || closed.revision !== parsed.data.expectedRevision + 2) {
    return apiFailure(context, "CONFLICT", "The actual service day changed while it was closing. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(ProtectedActualServiceDayMutationSchema.parse({
    synthetic: false, serviceDay: closed, blockers: await getActualServiceDayBlockers(access.db),
  }));
});

serviceDaysApi.get("/staff/service-days/current", async (context) => {
  const access = await authorize(context);
  if (access instanceof Response) return access;
  try {
    const [day, blockers] = await Promise.all([
      access.db.prepare(`SELECT id, business_date AS businessDate, status, revision,
          opened_by AS openedBy, opened_at AS openedAt, closing_started_by AS closingStartedBy,
          closing_started_at AS closingStartedAt, closed_by AS closedBy, closed_at AS closedAt
        FROM service_days WHERE is_synthetic = 1
        ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'closing' THEN 1 ELSE 2 END, business_date DESC LIMIT 1`)
        .first<ServiceDayRow>(),
      getCloseBlockers(access.db),
    ]);
    const reconciliations = day ? await getReconciliationStatuses(access.db, day.id) : emptyReconciliationStatuses();
    const recoveryPayments = day ? (await access.db.prepare(`SELECT payment.id AS paymentId,
        bill.bill_reference AS billReference, payment.method, payment.received_amount_satang AS receivedSatang,
        payment.change_satang AS changeSatang, payment.verified_at AS verifiedAt,
        recovery.id AS recoveryId, recovery.paper_reference AS paperReference,
        recovery.original_occurred_at AS originalOccurredAt, recovery.actor_id AS actorId,
        recovery.created_at AS recoveryCreatedAt
      FROM service_day_attributions attribution
      JOIN bill_payments payment ON payment.id = attribution.entity_id AND payment.status = 'verified'
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
      LEFT JOIN service_day_recoveries recovery ON recovery.payment_id = payment.id
      WHERE attribution.service_day_id = ? AND attribution.event_type = 'payment.verified'
        AND payment.private_event_deposit_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)
      ORDER BY payment.verified_at DESC, payment.id LIMIT 100`)
      .bind(day.id).all<RecoveryPaymentRow>()).results.map((row) => ({
        paymentId: row.paymentId, billReference: row.billReference, method: row.method,
        receivedSatang: Number(row.receivedSatang), changeSatang: Number(row.changeSatang), verifiedAt: row.verifiedAt,
        recovery: row.recoveryId ? {
          id: row.recoveryId, serviceDayId: day.id, paymentId: row.paymentId,
          paperReference: row.paperReference!, originalOccurredAt: row.originalOccurredAt!,
          actorId: row.actorId!, createdAt: row.recoveryCreatedAt!,
        } : null,
      })) : [];
    context.header("Cache-Control", "no-store");
    return context.json(ServiceDayCurrentSchema.parse({ serviceDay: day ?? null, blockers, reconciliations, recoveryPayments }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The synthetic service-day status is unavailable.", 503);
  }
});

serviceDaysApi.post("/staff/service-days/:id/recoveries", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{16,100}$/.test(idempotencyKey)) {
    return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 2048);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The paper-recovery record is too large.", 413);
  const parsed = ServiceDayRecoveryInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide a verified payment, paper reference, and original transaction time.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));

  const serviceDayId = context.req.param("id");
  const originalOccurredAt = new Date(parsed.data.originalOccurredAt).toISOString();
  const requestHash = await digest(JSON.stringify({ ...parsed.data, originalOccurredAt, serviceDayId, actorId: access.actor.user.id }));
  const byKey = await access.db.prepare(`SELECT id, service_day_id AS serviceDayId, payment_id AS paymentId,
      paper_reference AS paperReference, original_occurred_at AS originalOccurredAt,
      actor_id AS actorId, created_at AS createdAt, request_hash AS requestHash
    FROM service_day_recoveries WHERE idempotency_key = ?`).bind(idempotencyKey)
    .first<RecoveryRow & { requestHash: string }>();
  if (byKey) {
    if (!sameRecoveryRequest(byKey, serviceDayId, parsed.data.paymentId, parsed.data.paperReference, originalOccurredAt, requestHash)) {
      return apiFailure(context, "CONFLICT", "This retry key was already used for another recovery record.", 409);
    }
    return context.json(ServiceDayRecoveryResultSchema.parse({ record: byKey, created: false }));
  }

  const payment = await access.db.prepare(`SELECT day.opened_at AS openedAt, payment.verified_at AS verifiedAt
    FROM service_days day
    JOIN service_day_attributions attribution ON attribution.service_day_id = day.id
      AND attribution.event_type = 'payment.verified'
    JOIN bill_payments payment ON payment.id = attribution.entity_id AND payment.id = ? AND payment.status = 'verified'
    JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
    WHERE day.id = ? AND day.is_synthetic = 1 AND day.status = 'open'
      AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)`)
    .bind(parsed.data.paymentId, serviceDayId).first<{ openedAt: string; verifiedAt: string }>();
  if (!payment) return apiFailure(context, "CONFLICT", "Only a verified synthetic payment attributed to the open service day can be recovered.", 409);
  if (originalOccurredAt < payment.openedAt || originalOccurredAt > payment.verifiedAt || originalOccurredAt > new Date().toISOString()) {
    return apiFailure(context, "INVALID_REQUEST", "The original transaction time must fall after the service opened and no later than payment verification.", 422);
  }
  const duplicate = await access.db.prepare(`SELECT payment_id AS paymentId FROM service_day_recoveries
    WHERE service_day_id = ? AND (payment_id = ? OR paper_reference = ? COLLATE NOCASE) LIMIT 1`)
    .bind(serviceDayId, parsed.data.paymentId, parsed.data.paperReference).first<{ paymentId: string }>();
  if (duplicate) return apiFailure(context, "CONFLICT", "This verified payment or paper reference already has a recovery record.", 409);

  const now = new Date().toISOString();
  const recoveryId = crypto.randomUUID();
  const requestId = context.get("requestId");
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO service_day_recoveries
        (id, service_day_id, payment_id, paper_reference, original_occurred_at,
         actor_id, request_id, idempotency_key, request_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(recoveryId, serviceDayId, parsed.data.paymentId, parsed.data.paperReference,
          originalOccurredAt, access.actor.user.id, requestId, idempotencyKey, requestHash, now),
      access.db.prepare(`INSERT INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'service_day.paper_recovery_recorded', 'service_day_recovery', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM service_day_recoveries WHERE id = ? AND idempotency_key = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, recoveryId, requestId, now,
          JSON.stringify({ serviceDayId, paymentId: parsed.data.paymentId, originalOccurredAt }), recoveryId, idempotencyKey),
    ]);
  } catch {
    const raced = await access.db.prepare(`SELECT id, service_day_id AS serviceDayId, payment_id AS paymentId,
        paper_reference AS paperReference, original_occurred_at AS originalOccurredAt,
        actor_id AS actorId, created_at AS createdAt, request_hash AS requestHash
      FROM service_day_recoveries WHERE idempotency_key = ?`).bind(idempotencyKey)
      .first<RecoveryRow & { requestHash: string }>();
    if (raced && sameRecoveryRequest(raced, serviceDayId, parsed.data.paymentId, parsed.data.paperReference, originalOccurredAt, requestHash)) {
      return context.json(ServiceDayRecoveryResultSchema.parse({ record: raced, created: false }));
    }
    return apiFailure(context, "CONFLICT", "This payment or paper reference already has a recovery record, or the service day changed.", 409);
  }

  const record = await access.db.prepare(`SELECT id, service_day_id AS serviceDayId, payment_id AS paymentId,
      paper_reference AS paperReference, original_occurred_at AS originalOccurredAt,
      actor_id AS actorId, created_at AS createdAt
    FROM service_day_recoveries WHERE id = ?`).bind(recoveryId).first<RecoveryRow>();
  if (!record) return apiFailure(context, "SERVICE_UNAVAILABLE", "The recovery record was not persisted.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(ServiceDayRecoveryResultSchema.parse({ record, created: true }), 201);
});

serviceDaysApi.post("/staff/service-days/:id/paper-payments", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{16,100}$/.test(idempotencyKey)) {
    return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 3072);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The paper-payment record is too large.", 413);
  const parsed = ServiceDayPaperPaymentInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the paper reference, exact bill amount, verified payment details and confirmation.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));

  const serviceDayId = context.req.param("id");
  const originalOccurredAt = new Date(parsed.data.originalOccurredAt).toISOString();
  const normalized = { ...parsed.data, originalOccurredAt, transactionReference: parsed.data.transactionReference ?? null,
    existingBillReference: parsed.data.existingBillReference ?? null };
  const requestHash = await digest(JSON.stringify({ ...normalized, serviceDayId, actorId: access.actor.user.id }));
  const byKey = await loadPaperRecovery(access.db, idempotencyKey);
  if (byKey) {
    if (!samePaperRecoveryRequest(byKey, serviceDayId, normalized.paperReference, originalOccurredAt, requestHash)) {
      return apiFailure(context, "CONFLICT", "This retry key was already used for another paper record.", 409);
    }
    context.header("Cache-Control", "no-store");
    return context.json(paperRecoveryResponse(byKey, false, byKey.sessionSource !== "paper_recovery"));
  }

  const now = new Date().toISOString();
  const day = await access.db.prepare(`SELECT status, opened_at AS openedAt FROM service_days
    WHERE id = ? AND is_synthetic = 1`).bind(serviceDayId).first<{ status: string; openedAt: string }>();
  if (!day) return apiFailure(context, "NOT_FOUND", "The local service day was not found.", 404);
  if (day.status !== "open") return apiFailure(context, "CONFLICT", "Paper records can only be recovered before the service day is closed.", 409);
  if (originalOccurredAt < day.openedAt || originalOccurredAt > now) {
    return apiFailure(context, "INVALID_REQUEST", "The original transaction time must fall during the open service day and cannot be in the future.", 422);
  }
  const duplicateReference = await access.db.prepare(`SELECT 1 AS present FROM service_day_recoveries
    WHERE service_day_id = ? AND paper_reference = ? COLLATE NOCASE`).bind(serviceDayId, normalized.paperReference).first();
  if (duplicateReference) return apiFailure(context, "CONFLICT", "This paper reference is already recorded for the service day.", 409);

  const requestedBillReference = normalized.existingBillReference ?? normalized.paperReference;
  const candidateBill = await access.db.prepare(`SELECT bill.id AS billId, bill.bill_reference AS billReference,
      bill.session_id AS sessionId, bill.status, bill.revision, bill.portion_revision AS portionRevision,
      bill.total_satang AS totalSatang, session.source AS sessionSource,
      tip.amount_satang AS tipSatang
    FROM bills bill JOIN dining_sessions session ON session.id = bill.session_id
    JOIN bill_tips tip ON tip.bill_id = bill.id
    WHERE bill.bill_reference = ? AND bill.is_synthetic = 1`).bind(requestedBillReference).first<PaperRecoveryBillRow>();
  if (normalized.existingBillReference && !candidateBill) {
    return apiFailure(context, "NOT_FOUND", "The referenced local bill was not found.", 404);
  }
  if (candidateBill && candidateBill.totalSatang !== normalized.totalSatang) {
    return apiFailure(context, "CONFLICT", "The paper amount does not match the canonical bill.", 409);
  }

  const referencePayment = normalized.transactionReference
    ? await loadPaymentByReference(access.db, normalized.transactionReference) : null;
  if (referencePayment) {
    if (referencePayment.method !== normalized.method || referencePayment.status !== "verified"
      || referencePayment.billStatus !== "settled" || referencePayment.totalSatang !== normalized.totalSatang
      || referencePayment.receivedSatang !== normalized.receivedSatang || referencePayment.changeSatang !== normalized.receivedSatang - normalized.totalSatang
      || referencePayment.allocatedSatang !== normalized.totalSatang || referencePayment.tipSatang !== 0
      || !referencePayment.verifiedAt || referencePayment.verifiedAt < originalOccurredAt
      || referencePayment.attributedServiceDayId !== serviceDayId
      || (candidateBill && candidateBill.billId !== referencePayment.billId)) {
      return apiFailure(context, "CONFLICT", "The payment reference already belongs to a different or unreconciled transaction.", 409);
    }
    return recordPaperRecoveryLink(context, access.db, {
      serviceDayId, paymentId: referencePayment.paymentId, paperReference: normalized.paperReference,
      originalOccurredAt, method: normalized.method, totalSatang: normalized.totalSatang,
      receivedSatang: normalized.receivedSatang, transactionReference: normalized.transactionReference,
      actorId: access.actor.user.id, requestId: context.get("requestId"),
      idempotencyKey, requestHash, recordedAt: now,
    });
  }

  if (candidateBill) {
    const priorPayments = await access.db.prepare(`SELECT payment.id AS paymentId, payment.method, payment.status,
        payment.transaction_reference AS transactionReference,
        payment.received_amount_satang AS receivedSatang, payment.change_satang AS changeSatang,
        payment.verified_at AS verifiedAt,
        COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
          WHERE allocation.payment_id = payment.id), 0) AS allocatedSatang,
        EXISTS (SELECT 1 FROM service_day_attributions attribution
          WHERE attribution.entity_id = payment.id AND attribution.event_type = 'payment.verified'
            AND attribution.service_day_id = ?) AS attributedToDay,
        EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id) AS verificationReversed
      FROM bill_payments payment WHERE payment.bill_id = ? ORDER BY payment.created_at, payment.id`)
      .bind(serviceDayId, candidateBill.billId).all<ExistingPaperPaymentRow>();
    const matched = priorPayments.results.find((payment) => payment.status === "verified" && !payment.verificationReversed
      && payment.method === normalized.method && payment.receivedSatang === normalized.receivedSatang
      && payment.changeSatang === normalized.receivedSatang - normalized.totalSatang
      && (normalized.method !== "bank_transfer" || payment.transactionReference === normalized.transactionReference)
      && payment.allocatedSatang === normalized.totalSatang && Boolean(payment.attributedToDay)
      && payment.verifiedAt !== null && payment.verifiedAt >= originalOccurredAt);
    if (matched && candidateBill.status === "settled" && candidateBill.tipSatang === 0) {
      return recordPaperRecoveryLink(context, access.db, {
        serviceDayId, paymentId: matched.paymentId, paperReference: normalized.paperReference,
        originalOccurredAt, method: normalized.method, totalSatang: normalized.totalSatang,
        receivedSatang: normalized.receivedSatang, transactionReference: normalized.transactionReference,
        actorId: access.actor.user.id, requestId: context.get("requestId"),
        idempotencyKey, requestHash, recordedAt: now,
      });
    }
    if (priorPayments.results.length) {
      return apiFailure(context, "CONFLICT", "The referenced bill already has a different payment history; no new payment was recorded.", 409);
    }
    if (candidateBill.status !== "outstanding" || candidateBill.tipSatang !== 0) {
      return apiFailure(context, "CONFLICT", "Only an outstanding bill with a recorded zero tip can receive this paper payment.", 409);
    }
    const portion = await access.db.prepare(`SELECT portion.id AS portionId, portion.amount_satang AS amountSatang
      FROM bill_portion_sets set_row JOIN bill_portions portion ON portion.portion_set_id = set_row.id
      WHERE set_row.bill_id = ? AND set_row.revision = ? ORDER BY portion.position`)
      .bind(candidateBill.billId, candidateBill.portionRevision).all<{ portionId: string; amountSatang: number }>();
    if (portion.results.length !== 1 || portion.results[0]!.amountSatang !== normalized.totalSatang) {
      return apiFailure(context, "CONFLICT", "Only an unsplit outstanding bill can be matched by this recovery entry.", 409);
    }
    return createPaperPaymentOnExistingBill(context, access.db, {
      bill: candidateBill, portionId: portion.results[0]!.portionId, serviceDayId,
      paperReference: normalized.paperReference, originalOccurredAt, method: normalized.method,
      totalSatang: normalized.totalSatang, receivedSatang: normalized.receivedSatang,
      transactionReference: normalized.transactionReference, actorId: access.actor.user.id,
      requestId: context.get("requestId"), idempotencyKey, requestHash, recordedAt: now,
    });
  }

  return createPaperBillAndPayment(context, access.db, {
    serviceDayId, paperReference: normalized.paperReference, originalOccurredAt,
    method: normalized.method, totalSatang: normalized.totalSatang, receivedSatang: normalized.receivedSatang,
    transactionReference: normalized.transactionReference, actorId: access.actor.user.id,
    requestId: context.get("requestId"), idempotencyKey, requestHash, recordedAt: now,
  });
});

serviceDaysApi.post("/staff/service-days/:id/reconcile", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  const idempotencyKey = context.req.header("idempotency-key")?.trim() ?? "";
  if (!/^[A-Za-z0-9._:-]{16,100}$/.test(idempotencyKey)) {
    return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The reconciliation request is too large.", 413);
  const parsed = ServiceDayReconciliationInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the current verified-payment totals and counted amount.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));

  const serviceDayId = context.req.param("id");
  const day = await access.db.prepare(`SELECT status FROM service_days WHERE id = ? AND is_synthetic = 1`)
    .bind(serviceDayId).first<{ status: string }>();
  if (!day) return apiFailure(context, "NOT_FOUND", "The local service day was not found.", 404);
  if (day.status !== "open") return apiFailure(context, "CONFLICT", "Only an open service day can be reconciled.", 409);

  const requestHash = await digest(JSON.stringify(parsed.data));
  const byKey = await access.db.prepare(`SELECT id, service_day_id AS serviceDayId, method, revision,
      expected_payment_count AS expectedPaymentCount, expected_satang AS expectedSatang,
      counted_satang AS countedSatang, variance_reason AS varianceReason, actor_id AS actorId, created_at AS createdAt,
      request_hash AS requestHash
    FROM service_day_reconciliations WHERE idempotency_key = ?`).bind(idempotencyKey)
    .first<ReconciliationRow & { requestHash: string }>();
  if (byKey) {
    if (byKey.requestHash !== requestHash || byKey.serviceDayId !== serviceDayId || byKey.method !== parsed.data.method) {
      return apiFailure(context, "CONFLICT", "This retry key was already used for another reconciliation.", 409);
    }
    return context.json(ServiceDayReconciliationResultSchema.parse({ record: {
      id: byKey.id, serviceDayId: byKey.serviceDayId, method: byKey.method, revision: byKey.revision,
      expectedPaymentCount: byKey.expectedPaymentCount, expectedSatang: byKey.expectedSatang,
      countedSatang: byKey.countedSatang, varianceReason: byKey.varianceReason,
      actorId: byKey.actorId, createdAt: byKey.createdAt,
    }, created: false }));
  }

  const snapshot = await getPaymentSnapshot(access.db, serviceDayId, parsed.data.method);
  if (snapshot.paymentCount === 0) return apiFailure(context, "CONFLICT", "There are no verified payments for this method on the service day.", 409);
  if (snapshot.paymentCount !== parsed.data.expectedPaymentCount || snapshot.expectedSatang !== parsed.data.expectedSatang) {
    return apiFailure(context, "CONFLICT", "Verified payments changed. Refresh the service-day totals before reconciling.", 409);
  }
  const latest = await access.db.prepare(`SELECT COALESCE(MAX(revision), 0) AS revision FROM service_day_reconciliations
    WHERE service_day_id = ? AND method = ?`).bind(serviceDayId, parsed.data.method).first<RevisionRow>();
  if (Number(latest?.revision ?? 0) !== parsed.data.expectedRevision) {
    return apiFailure(context, "CONFLICT", "This reconciliation changed. Refresh before recording another count.", 409);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const revision = parsed.data.expectedRevision + 1;
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO service_day_reconciliations
        (id, service_day_id, method, revision, expected_payment_count, expected_satang, counted_satang,
         variance_reason, actor_id, request_id, idempotency_key, request_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(id, serviceDayId, parsed.data.method, revision, snapshot.paymentCount, snapshot.expectedSatang,
          parsed.data.countedSatang, parsed.data.varianceReason || null, access.actor.user.id,
          context.get("requestId"), idempotencyKey, requestHash, now),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'service_day.reconciled', 'service_day_reconciliation', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM service_day_reconciliations WHERE id = ? AND revision = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ method: parsed.data.method, expectedPaymentCount: snapshot.paymentCount,
            expectedSatang: snapshot.expectedSatang, countedSatang: parsed.data.countedSatang,
            varianceReason: parsed.data.varianceReason || null }), id, revision),
    ]);
  } catch {
    const raced = await access.db.prepare(`SELECT id, service_day_id AS serviceDayId, method, revision,
        expected_payment_count AS expectedPaymentCount, expected_satang AS expectedSatang,
        counted_satang AS countedSatang, variance_reason AS varianceReason, actor_id AS actorId,
        created_at AS createdAt, request_hash AS requestHash
      FROM service_day_reconciliations WHERE idempotency_key = ?`).bind(idempotencyKey)
      .first<ReconciliationRow & { requestHash: string }>();
    if (raced) {
      if (raced.requestHash !== requestHash || raced.serviceDayId !== serviceDayId || raced.method !== parsed.data.method) {
        return apiFailure(context, "CONFLICT", "This retry key was already used for another reconciliation.", 409);
      }
      return context.json(ServiceDayReconciliationResultSchema.parse({ record: {
        id: raced.id, serviceDayId: raced.serviceDayId, method: raced.method, revision: raced.revision,
        expectedPaymentCount: raced.expectedPaymentCount, expectedSatang: raced.expectedSatang,
        countedSatang: raced.countedSatang, varianceReason: raced.varianceReason,
        actorId: raced.actorId, createdAt: raced.createdAt,
      }, created: false }));
    }
    const latestSnapshot = await getPaymentSnapshot(access.db, serviceDayId, parsed.data.method);
    if (latestSnapshot.paymentCount !== parsed.data.expectedPaymentCount || latestSnapshot.expectedSatang !== parsed.data.expectedSatang) {
      return apiFailure(context, "CONFLICT", "Verified payments changed. Refresh the service-day totals before reconciling.", 409);
    }
    return apiFailure(context, "CONFLICT", "The reconciliation changed concurrently. Refresh before retrying.", 409);
  }
  const created = await access.db.prepare(`SELECT id, service_day_id AS serviceDayId, method, revision,
      expected_payment_count AS expectedPaymentCount, expected_satang AS expectedSatang,
      counted_satang AS countedSatang, variance_reason AS varianceReason, actor_id AS actorId, created_at AS createdAt
    FROM service_day_reconciliations WHERE id = ? AND idempotency_key = ?`)
    .bind(id, idempotencyKey).first<ReconciliationRow>();
  if (!created) return apiFailure(context, "SERVICE_UNAVAILABLE", "The reconciliation was not persisted.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(ServiceDayReconciliationResultSchema.parse({ record: created, created: true }), 201);
});

serviceDaysApi.post("/staff/service-days/:id/notification-summary", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  if ((access.actor.user.role !== "owner" && access.actor.user.role !== "manager")
    || !hasCapability(access.actor, "rms:notifications:manage")) {
    return apiFailure(context, "FORBIDDEN", "Only an authorized owner or manager can queue a settlement summary.", 403);
  }

  const serviceDayId = context.req.param("id");
  const eventKey = `service-day-summary:${serviceDayId}`;
  const existing = await loadServiceDayNotificationSummary(access.db, eventKey);
  if (existing) {
    context.header("Cache-Control", "no-store");
    return context.json(RmsNotificationServiceDaySummaryResultSchema.parse({ ...existing, created: false }));
  }
  const day = await access.db.prepare(`SELECT id, business_date AS businessDate, status FROM service_days
    WHERE id = ? AND is_synthetic = 1 LIMIT 1`).bind(serviceDayId).first<{ id: string; businessDate: string; status: string }>();
  if (!day) return apiFailure(context, "NOT_FOUND", "The synthetic service day was not found.", 404);
  if (day.status !== "closed") return apiFailure(context, "CONFLICT", "Close the service day before queuing its summary.", 409);
  const reconciliations = await getReconciliationStatuses(access.db, serviceDayId);
  if (reconciliations.some((item) => item.status === "required" || item.status === "stale")) {
    return apiFailure(context, "CONFLICT", "Refresh reconciliation for the closed service day before queuing its summary.", 409);
  }

  const id = crypto.randomUUID().replaceAll("-", "");
  const now = new Date().toISOString();
  try {
    const summary = await getServiceDayNotificationSummary(access.db, serviceDayId, day.businessDate);
    await access.db.batch([
      access.db.prepare(`INSERT OR IGNORE INTO rms_notification_outbox
        (id, event_key, event_type, channel, payment_id, evidence_id, bill_id, bill_reference_snapshot,
         service_day_id, service_day_date_snapshot, payload_json, state, attempt_count, max_attempts,
         next_attempt_at, last_error_code, created_at, updated_at, revision, is_synthetic)
        VALUES (?, ?, 'service_day_summary', 'line', NULL, NULL, NULL, NULL, ?, ?, ?, 'pending', 0, 4,
          NULL, NULL, ?, ?, 1, 1)`)
        .bind(id, eventKey, serviceDayId, day.businessDate, JSON.stringify(summary), now, now),
      access.db.prepare(`INSERT OR IGNORE INTO audit_events
        (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'rms.notification.service_day_summary_created', 'service_day_notification', outbox.id, ?, ?,
          json_object('businessDate', outbox.service_day_date_snapshot,
            'verifiedPayments', json_extract(outbox.payload_json, '$.verifiedPayments'),
            'settledRevenueSatang', json_extract(outbox.payload_json, '$.settledRevenueSatang'))
        FROM rms_notification_outbox outbox WHERE outbox.event_key = ?`)
        .bind(`service-day-summary-${serviceDayId}`, access.actor.user.id, context.get("requestId"), now, eventKey),
    ]);
  } catch {
    const raced = await loadServiceDayNotificationSummary(access.db, eventKey);
    if (raced) return context.json(RmsNotificationServiceDaySummaryResultSchema.parse({ ...raced, created: false }));
    return apiFailure(context, "CONFLICT", "The service-day summary could not be queued; verify that the closed day remains reconciled.", 409);
  }

  const created = await loadServiceDayNotificationSummary(access.db, eventKey, id);
  if (created) {
    context.header("Cache-Control", "no-store");
    return context.json(RmsNotificationServiceDaySummaryResultSchema.parse({ ...created, created: true }), 201);
  }
  const persisted = await loadServiceDayNotificationSummary(access.db, eventKey);
  if (!persisted) return apiFailure(context, "CONFLICT", "The service day changed before its summary could be persisted.", 409);
  context.header("Cache-Control", "no-store");
  return context.json(RmsNotificationServiceDaySummaryResultSchema.parse({ ...persisted, created: false }));
});

serviceDaysApi.post("/staff/service-days/open", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 1024);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The service-day request is too large.", 413);
  const parsed = ServiceDayOpenInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Open a service day without client-supplied business dates.", 422);

  const now = new Date().toISOString();
  const businessDate = bangkokServiceDate(now);
  const id = crypto.randomUUID();
  const operationId = crypto.randomUUID();
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO service_days
        (id, business_date, status, revision, is_synthetic, opened_by, opened_at,
         last_operation_id, created_at, updated_at)
        VALUES (?, ?, 'open', 1, 1, ?, ?, ?, ?, ?)`)
        .bind(id, businessDate, access.actor.user.id, now, operationId, now, now),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'service_day.opened', 'service_day', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ businessDate, revision: 1 })),
    ]);
  } catch {
    return apiFailure(context, "CONFLICT", "A service day already exists for this business date or another day is still open.", 409);
  }
  const created = await access.db.prepare(`SELECT id, business_date AS businessDate, status, revision,
      opened_by AS openedBy, opened_at AS openedAt, closing_started_by AS closingStartedBy,
      closing_started_at AS closingStartedAt, closed_by AS closedBy, closed_at AS closedAt
    FROM service_days WHERE id = ? AND last_operation_id = ?`).bind(id, operationId).first<ServiceDayRow>();
  if (!created) return apiFailure(context, "SERVICE_UNAVAILABLE", "The service day was not persisted.", 503);
  const blockers = await getCloseBlockers(access.db);
  context.header("Cache-Control", "no-store");
  return context.json(ServiceDayMutationSchema.parse({ serviceDay: created, blockers }), 201);
});

serviceDaysApi.post("/staff/service-days/:id/close", async (context) => {
  const access = await authorize(context, true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The close request is too large.", 413);
  const parsed = ServiceDayCloseInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the current service-day revision.", 422,
    Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]])));
  const id = context.req.param("id");
  const current = await access.db.prepare(`SELECT id, status, revision FROM service_days WHERE id = ? AND is_synthetic = 1`)
    .bind(id).first<{ id: string; status: string; revision: number }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The synthetic service day was not found.", 404);
  if (current.status !== "open" || current.revision !== parsed.data.expectedRevision) {
    return apiFailure(context, "CONFLICT", "The service day changed. Reload before closing it.", 409);
  }
  const blockers = await getCloseBlockers(access.db);
  if (hasBlockers(blockers)) return closeBlocked(context, blockers);

  const now = new Date().toISOString();
  const closingOperationId = crypto.randomUUID();
  const closedOperationId = crypto.randomUUID();
  try {
    await access.db.batch([
      access.db.prepare(`UPDATE service_days SET status = 'closing', revision = revision + 1,
          closing_started_by = ?, closing_started_at = ?, last_operation_id = ?, updated_at = ?
        WHERE id = ? AND status = 'open' AND revision = ? AND is_synthetic = 1`)
        .bind(access.actor.user.id, now, closingOperationId, now, id, parsed.data.expectedRevision),
      access.db.prepare(`UPDATE service_days SET status = 'closed', revision = revision + 1,
          closed_by = ?, closed_at = ?, last_operation_id = ?, updated_at = ?
        WHERE id = ? AND status = 'closing' AND revision = ? AND last_operation_id = ? AND is_synthetic = 1`)
        .bind(access.actor.user.id, now, closedOperationId, now, id, parsed.data.expectedRevision + 1, closingOperationId),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'service_day.closing', 'service_day', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM service_days WHERE id = ? AND status = 'closed' AND last_operation_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ revision: parsed.data.expectedRevision + 1 }), id, closedOperationId),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'service_day.closed', 'service_day', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM service_days WHERE id = ? AND status = 'closed' AND last_operation_id = ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ revision: parsed.data.expectedRevision + 2 }), id, closedOperationId),
    ]);
  } catch {
    const latestBlockers = await getCloseBlockers(access.db);
    if (hasBlockers(latestBlockers)) return closeBlocked(context, latestBlockers);
    return apiFailure(context, "CONFLICT", "The service day changed while it was closing. Reload and try again.", 409);
  }
  const closed = await access.db.prepare(`SELECT id, business_date AS businessDate, status, revision,
      opened_by AS openedBy, opened_at AS openedAt, closing_started_by AS closingStartedBy,
      closing_started_at AS closingStartedAt, closed_by AS closedBy, closed_at AS closedAt
    FROM service_days WHERE id = ? AND status = 'closed' AND last_operation_id = ?`)
    .bind(id, closedOperationId).first<ServiceDayRow>();
  if (!closed || closed.revision !== parsed.data.expectedRevision + 2) {
    return apiFailure(context, "CONFLICT", "The service day changed while it was closing. Reload and try again.", 409);
  }
  context.header("Cache-Control", "no-store");
  return context.json(ServiceDayMutationSchema.parse({ serviceDay: closed, blockers: await getCloseBlockers(access.db) }));
});

export function bangkokServiceDate(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(value));
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

export async function getReconciliationStatuses(db: D1Database, serviceDayId: string) {
  const methods = ["cash", "bank_transfer"] as const;
  return Promise.all(methods.map(async (method) => {
    const [snapshot, record] = await Promise.all([
      getPaymentSnapshot(db, serviceDayId, method),
      db.prepare(`SELECT id, service_day_id AS serviceDayId, method, revision,
          expected_payment_count AS expectedPaymentCount, expected_satang AS expectedSatang,
          counted_satang AS countedSatang, variance_reason AS varianceReason, actor_id AS actorId, created_at AS createdAt
        FROM service_day_reconciliations WHERE service_day_id = ? AND method = ? ORDER BY revision DESC LIMIT 1`)
        .bind(serviceDayId, method).first<ReconciliationRow>(),
    ]);
    const status = snapshot.paymentCount === 0 ? "not_required"
      : !record ? "required"
        : record.expectedPaymentCount === snapshot.paymentCount && record.expectedSatang === snapshot.expectedSatang
          ? "reconciled" : "stale";
    return { method, expectedPaymentCount: snapshot.paymentCount, expectedSatang: snapshot.expectedSatang, status, record };
  }));
}

async function getPaymentSnapshot(db: D1Database, serviceDayId: string, method: "cash" | "bank_transfer") {
  const snapshot = await db.prepare(`SELECT
      (SELECT COUNT(*) FROM service_day_attributions attribution
        JOIN bill_payments payment ON payment.id = attribution.entity_id
        JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
        WHERE attribution.service_day_id = ? AND attribution.event_type = 'payment.verified'
          AND payment.status = 'verified' AND payment.method = ? AND payment.private_event_deposit_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id))
      + (SELECT COUNT(*) FROM private_event_deposits deposit
        WHERE deposit.received_service_day_id = ? AND deposit.method = ?
          AND deposit.status IN ('verified_held', 'owner_review', 'applied'))
      + (SELECT COUNT(*) FROM service_day_refund_attributions refund
        WHERE refund.service_day_id = ? AND refund.method = ?) AS paymentCount,
      COALESCE((SELECT SUM(payment.received_amount_satang - payment.change_satang)
        FROM service_day_attributions attribution
        JOIN bill_payments payment ON payment.id = attribution.entity_id
        JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
        WHERE attribution.service_day_id = ? AND attribution.event_type = 'payment.verified'
          AND payment.status = 'verified' AND payment.method = ? AND payment.private_event_deposit_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)), 0)
      + COALESCE((SELECT SUM(deposit.received_amount_satang - deposit.change_satang)
        FROM private_event_deposits deposit WHERE deposit.received_service_day_id = ? AND deposit.method = ?
          AND deposit.status IN ('verified_held', 'owner_review', 'applied')), 0)
      - COALESCE((SELECT SUM(refund.amount_satang) FROM service_day_refund_attributions refund
        WHERE refund.service_day_id = ? AND refund.method = ?), 0) AS expectedSatang`)
    .bind(serviceDayId, method, serviceDayId, method, serviceDayId, method,
      serviceDayId, method, serviceDayId, method, serviceDayId, method).first<PaymentSnapshotRow>();
  return {
    paymentCount: Number(snapshot?.paymentCount ?? 0),
    expectedSatang: Number(snapshot?.expectedSatang ?? 0),
  };
}

async function getServiceDayNotificationSummary(db: D1Database, serviceDayId: string, businessDate: string) {
  const [payments, refunds, recoveries] = await Promise.all([
    db.prepare(`SELECT COUNT(DISTINCT payment.id) AS verifiedPayments,
        COALESCE(SUM(allocation.amount_satang), 0) AS settledRevenueSatang,
        COALESCE(SUM(CASE WHEN payment.method = 'cash' THEN payment.received_amount_satang ELSE 0 END), 0) AS cashReceivedSatang,
        COALESCE(SUM(CASE WHEN payment.method = 'cash' THEN payment.change_satang ELSE 0 END), 0) AS cashChangeSatang,
        COALESCE(SUM(CASE WHEN payment.method = 'cash' THEN allocation.amount_satang ELSE 0 END), 0) AS cashSettledSatang,
        COALESCE(SUM(CASE WHEN payment.method = 'bank_transfer' THEN allocation.amount_satang ELSE 0 END), 0) AS bankTransferSettledSatang,
        COALESCE(SUM(allocation.tip_satang), 0) AS tipSatang
      FROM service_day_attributions attribution
      JOIN bill_payments payment ON payment.id = attribution.entity_id AND payment.status = 'verified'
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
      JOIN (SELECT payment_id, SUM(amount_satang) AS amount_satang, SUM(tip_satang) AS tip_satang
        FROM bill_payment_allocations GROUP BY payment_id) allocation ON allocation.payment_id = payment.id
      WHERE attribution.service_day_id = ? AND attribution.event_type = 'payment.verified'
        AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)`)
      .bind(serviceDayId).first<SettlementSummaryPaymentRow>(),
    db.prepare(`SELECT COALESCE(SUM(refund.amount_satang), 0) AS refundSatang,
        COALESCE(SUM(refund.tip_satang), 0) AS refundedTipSatang
      FROM service_day_refund_attributions attribution
      JOIN bill_refunds refund ON refund.id = attribution.refund_id
      JOIN bills bill ON bill.id = refund.bill_id AND bill.is_synthetic = 1
      WHERE attribution.service_day_id = ?`).bind(serviceDayId).first<SettlementSummaryRefundRow>(),
    db.prepare(`SELECT COUNT(DISTINCT payment_id) AS recoveredPayments FROM service_day_recoveries WHERE service_day_id = ?`)
      .bind(serviceDayId).first<CountRow>(),
  ]);
  return RmsNotificationServiceDaySummaryPayloadSchema.parse({
    businessDate,
    verifiedPayments: summaryInteger(payments?.verifiedPayments),
    settledRevenueSatang: summaryInteger(payments?.settledRevenueSatang),
    cashReceivedSatang: summaryInteger(payments?.cashReceivedSatang),
    cashChangeSatang: summaryInteger(payments?.cashChangeSatang),
    cashSettledSatang: summaryInteger(payments?.cashSettledSatang),
    bankTransferSettledSatang: summaryInteger(payments?.bankTransferSettledSatang),
    tipSatang: summaryInteger(payments?.tipSatang),
    refundSatang: summaryInteger(refunds?.refundSatang),
    refundedTipSatang: summaryInteger(refunds?.refundedTipSatang),
    recoveredPayments: summaryInteger(recoveries?.count),
  });
}

async function loadServiceDayNotificationSummary(db: D1Database, eventKey: string, id?: string) {
  const row = id
    ? await db.prepare(`SELECT id, service_day_id AS serviceDayId, service_day_date_snapshot AS businessDate,
        state, revision, payload_json AS payloadJson FROM rms_notification_outbox WHERE id = ? AND event_key = ? LIMIT 1`)
      .bind(id, eventKey).first<ServiceDayNotificationRow>()
    : await db.prepare(`SELECT id, service_day_id AS serviceDayId, service_day_date_snapshot AS businessDate,
        state, revision, payload_json AS payloadJson FROM rms_notification_outbox WHERE event_key = ? LIMIT 1`)
      .bind(eventKey).first<ServiceDayNotificationRow>();
  if (!row) return null;
  let payload: unknown;
  try { payload = JSON.parse(row.payloadJson); }
  catch { return null; }
  const summary = RmsNotificationServiceDaySummaryPayloadSchema.safeParse(payload);
  if (!summary.success) return null;
  return { id: row.id, serviceDayId: row.serviceDayId, businessDate: row.businessDate,
    state: row.state, revision: row.revision, summary: summary.data };
}

function summaryInteger(value: number | string | null | undefined) {
  const result = value == null ? 0 : Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error("Service-day summary total exceeds the safe integer range.");
  return result;
}

function emptyReconciliationStatuses() {
  return (["cash", "bank_transfer"] as const).map((method) => ({
    method, expectedPaymentCount: 0, expectedSatang: 0, status: "not_required" as const, record: null,
  }));
}

export async function getCloseBlockers(db: D1Database) {
  const [sessions, bills, payments, paymentAllocationIssues, settledBillIssues, openDay] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS count FROM dining_sessions WHERE is_synthetic = 1 AND status = 'active'").first<CountRow>(),
    db.prepare("SELECT COUNT(*) AS count FROM bills WHERE is_synthetic = 1 AND status <> 'settled'").first<CountRow>(),
    db.prepare(`SELECT COUNT(*) AS count FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
      WHERE bill.is_synthetic = 1 AND payment.status = 'pending'`).first<CountRow>(),
    db.prepare(`SELECT COUNT(*) AS count FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
      WHERE bill.is_synthetic = 1 AND payment.status = 'verified'
        AND payment.received_amount_satang - payment.change_satang <> COALESCE((
          SELECT SUM(allocation.amount_satang + allocation.tip_satang)
          FROM bill_payment_allocations allocation WHERE allocation.payment_id = payment.id
        ), 0)`).first<CountRow>(),
    db.prepare(`SELECT COUNT(*) AS count FROM bills bill
      WHERE bill.is_synthetic = 1 AND bill.status = 'settled' AND (
        bill.total_satang <> COALESCE((
          SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id
          WHERE payment.bill_id = bill.id AND payment.status = 'verified'
        ), 0) - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
        OR COALESCE((SELECT tip.amount_satang FROM bill_tips tip WHERE tip.bill_id = bill.id), -1) <> COALESCE((
          SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id
          WHERE payment.bill_id = bill.id AND payment.status = 'verified'
        ), 0) - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0)
      )`).first<CountRow>(),
    db.prepare(`SELECT id FROM service_days WHERE is_synthetic = 1 AND status = 'open' LIMIT 1`).first<{ id: string }>(),
  ]);
  const reconciliationStatuses = openDay ? await getReconciliationStatuses(db, openDay.id) : [];
  return {
    activeSessions: Number(sessions?.count ?? 0),
    unsettledBills: Number(bills?.count ?? 0),
    pendingPaymentVerifications: Number(payments?.count ?? 0),
    financialReconciliationIssues: Number(paymentAllocationIssues?.count ?? 0) + Number(settledBillIssues?.count ?? 0),
    unreconciledPaymentMethods: reconciliationStatuses.filter((item) => item.status === "required" || item.status === "stale").length,
  };
}

export async function getActualServiceDayBlockers(db: D1Database) {
  const [sessions, orders] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS count FROM dining_sessions WHERE is_synthetic = 0 AND status = 'active'")
      .first<CountRow>(),
    db.prepare(`SELECT COUNT(*) AS count FROM orders WHERE is_synthetic = 0
      AND status NOT IN ('delivered', 'rejected', 'cancelled', 'corrected')`).first<CountRow>(),
  ]);
  return {
    activeSessions: Number(sessions?.count ?? 0),
    unresolvedOrders: Number(orders?.count ?? 0),
  };
}

function hasActualServiceDayBlockers(blockers: Awaited<ReturnType<typeof getActualServiceDayBlockers>>) {
  return blockers.activeSessions > 0 || blockers.unresolvedOrders > 0;
}

function actualServiceDayCloseBlocked(context: RequestContext, blockers: Awaited<ReturnType<typeof getActualServiceDayBlockers>>) {
  const details: Record<string, string[]> = {};
  if (blockers.activeSessions) details.activeSessions = [`${blockers.activeSessions} actual dining session(s) remain open.`];
  if (blockers.unresolvedOrders) details.unresolvedOrders = [`${blockers.unresolvedOrders} actual order(s) remain unresolved.`];
  return apiFailure(context, "CONFLICT", "Resolve actual restaurant operations before opening or closing the service day.", 409, details);
}

function hasBlockers(blockers: { activeSessions: number; unsettledBills: number; pendingPaymentVerifications: number; financialReconciliationIssues: number; unreconciledPaymentMethods: number }) {
  return blockers.activeSessions > 0 || blockers.unsettledBills > 0 || blockers.pendingPaymentVerifications > 0 || blockers.financialReconciliationIssues > 0 || blockers.unreconciledPaymentMethods > 0;
}

function closeBlocked(context: RequestContext, blockers: { activeSessions: number; unsettledBills: number; pendingPaymentVerifications: number; financialReconciliationIssues: number; unreconciledPaymentMethods: number }) {
  const details: Record<string, string[]> = {};
  if (blockers.activeSessions) details.activeSessions = [`${blockers.activeSessions} dining session(s) remain open.`];
  if (blockers.unsettledBills) details.unsettledBills = [`${blockers.unsettledBills} bill(s) remain unsettled.`];
  if (blockers.pendingPaymentVerifications) details.pendingPaymentVerifications = [`${blockers.pendingPaymentVerifications} payment(s) await verification.`];
  if (blockers.financialReconciliationIssues) details.financialReconciliationIssues = [`${blockers.financialReconciliationIssues} verified payment or settled bill record(s) do not reconcile to their allocations.`];
  if (blockers.unreconciledPaymentMethods) details.unreconciledPaymentMethods = [`${blockers.unreconciledPaymentMethods} payment method(s) need a current manager reconciliation.`];
  return apiFailure(context, "CONFLICT", "Resolve the listed service and settlement checks before closing.", 409, details);
}

async function authorize(context: RequestContext, mutation = false) {
  context.header("Cache-Control", "no-store");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local service-day workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to manage local service days.", 401);
  if (!hasCapability(actor, "service-days:manage")) return apiFailure(context, "FORBIDDEN", "Only authorized managers can manage service days.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return { db: context.env.DB, actor };
}

async function authorizeActualServiceDays(context: RequestContext, mutation = false) {
  context.header("Cache-Control", "no-store");
  const featureEnabled = String((context.env as Env & { PROTECTED_SERVICE_DAYS_ENABLED?: string }).PROTECTED_SERVICE_DAYS_ENABLED) === "true";
  const actor = await getProtectedActor(context, featureEnabled, "service-days:manage", mutation);
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "Only an authorized owner or manager can manage actual service days.", 403);
  }
  return { db: context.env.DB!, actor };
}

async function createPaperBillAndPayment(
  context: RequestContext,
  db: D1Database,
  input: PaperRecoveryCreateInput,
) {
  const businessDate = bangkokServiceDate(input.originalOccurredAt);
  const sequence = await db.prepare(`INSERT INTO bill_reference_sequences (business_date, last_number) VALUES (?, 1)
    ON CONFLICT (business_date) DO UPDATE SET last_number = last_number + 1 RETURNING last_number`)
    .bind(businessDate).first<{ last_number: number }>();
  if (!sequence || !Number.isSafeInteger(sequence.last_number)) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "A bill reference could not be allocated.", 503);
  }
  const billId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const recoveryId = crypto.randomUUID();
  const intentId = crypto.randomUUID();
  const billReference = `BILL-${businessDate.replaceAll("-", "")}-${String(sequence.last_number).padStart(4, "0")}`;
  const changeSatang = input.receivedSatang - input.totalSatang;
  try {
    await db.batch([
      db.prepare(`INSERT INTO dining_sessions
        (id,status,party_size,revision,is_synthetic,opened_by,opened_at,closed_by,closed_at,last_operation_id,source)
        VALUES (?, 'closed', 1, 1, 1, ?, ?, ?, ?, ?, 'paper_recovery')`)
        .bind(sessionId, input.actorId, input.originalOccurredAt, input.actorId, input.recordedAt, crypto.randomUUID()),
      db.prepare(`INSERT INTO service_day_paper_recovery_intents
        (id,service_day_id,session_id,paper_reference,total_satang,original_occurred_at,actor_id,
         request_id,idempotency_key,request_hash,recorded_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(intentId, input.serviceDayId, sessionId, input.paperReference, input.totalSatang,
          input.originalOccurredAt, input.actorId, input.requestId, input.idempotencyKey,
          input.requestHash, input.recordedAt),
      db.prepare(`INSERT INTO bills
        (id,session_id,bill_reference,status,revision,portion_revision,subtotal_satang,discount_satang,
         total_satang,currency,is_synthetic,idempotency_key,request_hash,requested_by,request_id,
         requested_at,created_at,updated_at)
        VALUES (?,?,?,'outstanding',1,1,?,0,?,'THB',1,?,?,?,?,?,?,?)`)
        .bind(billId, sessionId, billReference, input.totalSatang, input.totalSatang,
          input.idempotencyKey, input.requestHash, input.actorId, input.requestId,
          input.originalOccurredAt, input.recordedAt, input.recordedAt),
      ...paperPaymentStatements(db, {
        billId, portionId: `portion-${billId}`, paymentId, method: input.method,
        totalSatang: input.totalSatang, receivedSatang: input.receivedSatang,
        changeSatang, transactionReference: input.transactionReference,
        actorId: input.actorId, idempotencyKey: input.idempotencyKey,
        requestHash: input.requestHash, occurredAt: input.originalOccurredAt,
        recordedAt: input.recordedAt,
      }, { revision: 1, portionRevision: 1 }),
      db.prepare(`INSERT INTO service_day_recoveries
        (id,service_day_id,payment_id,paper_reference,original_occurred_at,actor_id,request_id,
         idempotency_key,request_hash,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .bind(recoveryId, input.serviceDayId, paymentId, input.paperReference, input.originalOccurredAt,
          input.actorId, input.requestId, input.idempotencyKey, input.requestHash, input.recordedAt),
      paperRecoveryAudit(db, recoveryId, input, billId, paymentId),
      db.prepare("DELETE FROM service_day_paper_recovery_intents WHERE id = ?").bind(intentId),
    ]);
  } catch {
    const raced = await loadPaperRecovery(db, input.idempotencyKey);
    if (raced && samePaperRecoveryRequest(raced, input.serviceDayId, input.paperReference,
      input.originalOccurredAt, input.requestHash)) {
      context.header("Cache-Control", "no-store");
      return context.json(paperRecoveryResponse(raced, false, false));
    }
    return apiFailure(context, "CONFLICT", "The paper bill could not be committed. Refresh the service day and check for an existing paper reference before retrying.", 409);
  }
  const committed = await loadPaperRecovery(db, input.idempotencyKey);
  if (!committed) return apiFailure(context, "SERVICE_UNAVAILABLE", "The recovered bill and payment were not persisted.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(paperRecoveryResponse(committed, true, false), 201);
}

async function createPaperPaymentOnExistingBill(
  context: RequestContext,
  db: D1Database,
  input: PaperRecoveryCreateInput & { bill: PaperRecoveryBillRow; portionId: string },
) {
  const paymentId = crypto.randomUUID();
  const recoveryId = crypto.randomUUID();
  try {
    await db.batch([
      ...paperPaymentStatements(db, {
        billId: input.bill.billId, portionId: input.portionId, paymentId, method: input.method,
        totalSatang: input.totalSatang, receivedSatang: input.receivedSatang,
        changeSatang: input.receivedSatang - input.totalSatang, transactionReference: input.transactionReference,
        actorId: input.actorId, idempotencyKey: input.idempotencyKey, requestHash: input.requestHash,
        occurredAt: input.originalOccurredAt, recordedAt: input.recordedAt,
      }, input.bill),
      db.prepare(`INSERT INTO service_day_recoveries
        (id,service_day_id,payment_id,paper_reference,original_occurred_at,actor_id,request_id,
         idempotency_key,request_hash,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .bind(recoveryId, input.serviceDayId, paymentId, input.paperReference, input.originalOccurredAt,
          input.actorId, input.requestId, input.idempotencyKey, input.requestHash, input.recordedAt),
      paperRecoveryAudit(db, recoveryId, input, input.bill.billId, paymentId),
    ]);
  } catch {
    const raced = await loadPaperRecovery(db, input.idempotencyKey);
    if (raced && samePaperRecoveryRequest(raced, input.serviceDayId, input.paperReference,
      input.originalOccurredAt, input.requestHash)) {
      context.header("Cache-Control", "no-store");
      return context.json(paperRecoveryResponse(raced, false, true));
    }
    return apiFailure(context, "CONFLICT", "The referenced bill changed or the payment could not be committed. Reload and inspect its balance before retrying.", 409);
  }
  const committed = await loadPaperRecovery(db, input.idempotencyKey);
  if (!committed) return apiFailure(context, "SERVICE_UNAVAILABLE", "The recovered payment was not persisted.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(paperRecoveryResponse(committed, true, true), 201);
}

async function recordPaperRecoveryLink(
  context: RequestContext,
  db: D1Database,
  input: PaperRecoveryCreateInput & { paymentId: string },
) {
  const recoveryId = crypto.randomUUID();
  try {
    await db.batch([
      db.prepare(`INSERT INTO service_day_recoveries
        (id,service_day_id,payment_id,paper_reference,original_occurred_at,actor_id,request_id,
         idempotency_key,request_hash,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)`)
        .bind(recoveryId, input.serviceDayId, input.paymentId, input.paperReference, input.originalOccurredAt,
          input.actorId, input.requestId, input.idempotencyKey, input.requestHash, input.recordedAt),
      paperRecoveryAudit(db, recoveryId, input, null, input.paymentId),
    ]);
  } catch {
    const raced = await loadPaperRecovery(db, input.idempotencyKey);
    if (raced && samePaperRecoveryRequest(raced, input.serviceDayId, input.paperReference,
      input.originalOccurredAt, input.requestHash)) {
      context.header("Cache-Control", "no-store");
      return context.json(paperRecoveryResponse(raced, false, true));
    }
    return apiFailure(context, "CONFLICT", "The payment or paper reference already has a recovery record.", 409);
  }
  const committed = await loadPaperRecovery(db, input.idempotencyKey);
  if (!committed) return apiFailure(context, "SERVICE_UNAVAILABLE", "The recovery link was not persisted.", 503);
  context.header("Cache-Control", "no-store");
  return context.json(paperRecoveryResponse(committed, true, true), 201);
}

function paperPaymentStatements(db: D1Database, input: {
  billId: string; portionId: string; paymentId: string; method: "cash" | "bank_transfer";
  totalSatang: number; receivedSatang: number; changeSatang: number; transactionReference: string | null;
  actorId: string; idempotencyKey: string; requestHash: string; occurredAt: string; recordedAt: string;
}, expectedBill: Pick<PaperRecoveryBillRow, "revision" | "portionRevision">) {
  return [
    db.prepare(`INSERT INTO bill_payments
      (id,bill_id,method,status,revision,idempotency_key,request_hash,transaction_reference,
       claimed_amount_satang,received_amount_satang,change_satang,submitted_by,verified_by,
       rejection_reason,created_at,verified_at)
      SELECT ?,?,?, 'pending',1,?,?,?,?,NULL,0,?,NULL,NULL,?,NULL
      FROM bills bill WHERE bill.id = ? AND bill.is_synthetic = 1 AND bill.status = 'outstanding'
        AND bill.revision = ? AND bill.portion_revision = ? AND bill.total_satang = ?
        AND EXISTS (SELECT 1 FROM bill_tips tip WHERE tip.bill_id = bill.id AND tip.amount_satang = 0)
        AND NOT EXISTS (SELECT 1 FROM bill_payments prior WHERE prior.bill_id = bill.id)`)
      .bind(input.paymentId, input.billId, input.method, input.idempotencyKey, input.requestHash,
        input.transactionReference, input.totalSatang, input.actorId, input.occurredAt,
        input.billId, expectedBill.revision, expectedBill.portionRevision, input.totalSatang),
    db.prepare(`UPDATE bill_payments SET status='verified',revision=revision+1,
        received_amount_satang=?,change_satang=?,verified_by=?,verified_at=?
      WHERE id=? AND status='pending' AND revision=1`)
      .bind(input.receivedSatang, input.changeSatang, input.actorId, input.recordedAt, input.paymentId),
    db.prepare(`INSERT INTO bill_payment_allocations
      (id,payment_id,portion_id,amount_satang,tip_satang,created_at)
      VALUES (?,?,?,?,0,?)`)
      .bind(crypto.randomUUID(), input.paymentId, input.portionId, input.totalSatang, input.recordedAt),
  ];
}

function paperRecoveryAudit(
  db: D1Database,
  recoveryId: string,
  input: PaperRecoveryCreateInput,
  billId: string | null,
  paymentId: string,
) {
  return db.prepare(`INSERT INTO audit_events
    (id,actor_id,action,entity_type,entity_id,request_id,occurred_at,details_json)
    VALUES (?,?, 'service_day.paper_recovery_recorded','service_day_recovery',?,?,?,?)`)
    .bind(crypto.randomUUID(), input.actorId, recoveryId, input.requestId, input.recordedAt,
      JSON.stringify({ serviceDayId: input.serviceDayId, paperReference: input.paperReference,
        billId, paymentId, originalOccurredAt: input.originalOccurredAt, totalSatang: input.totalSatang,
        method: input.method }));
}

async function loadPaperRecovery(db: D1Database, idempotencyKey: string) {
  return db.prepare(`SELECT recovery.service_day_id AS serviceDayId, recovery.paper_reference AS paperReference,
      recovery.payment_id AS paymentId, recovery.original_occurred_at AS originalOccurredAt,
      recovery.actor_id AS actorId, recovery.created_at AS recordedAt,
      recovery.request_hash AS requestHash, bill.id AS billId, bill.bill_reference AS billReference,
      bill.total_satang AS totalSatang, bill.session_id AS sessionId, session.source AS sessionSource,
      payment.method, payment.received_amount_satang AS receivedSatang, payment.change_satang AS changeSatang
    FROM service_day_recoveries recovery JOIN bill_payments payment ON payment.id = recovery.payment_id
    JOIN bills bill ON bill.id = payment.bill_id JOIN dining_sessions session ON session.id = bill.session_id
    WHERE recovery.idempotency_key = ?`).bind(idempotencyKey).first<PaperRecoveryResultRow>();
}

async function loadPaymentByReference(db: D1Database, reference: string) {
  return db.prepare(`SELECT payment.id AS paymentId, payment.bill_id AS billId, bill.bill_reference AS billReference,
      payment.method, payment.status, payment.received_amount_satang AS receivedSatang,
      payment.change_satang AS changeSatang, payment.verified_at AS verifiedAt,
      bill.status AS billStatus, bill.total_satang AS totalSatang,
      COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
        WHERE allocation.payment_id = payment.id), 0) AS allocatedSatang,
      COALESCE((SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
        WHERE allocation.payment_id = payment.id), 0) AS tipSatang,
      (SELECT service_day_id FROM service_day_attributions attribution
        WHERE attribution.entity_id = payment.id AND attribution.event_type = 'payment.verified' LIMIT 1) AS attributedServiceDayId
    FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
      WHERE payment.transaction_reference = ? AND bill.is_synthetic = 1
        AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)`)
    .bind(reference).first<PaperReferencePaymentRow>();
}

function samePaperRecoveryRequest(
  row: PaperRecoveryResultRow,
  serviceDayId: string,
  paperReference: string,
  originalOccurredAt: string,
  requestHash: string,
) {
  return row.serviceDayId === serviceDayId && row.paperReference === paperReference
    && row.originalOccurredAt === originalOccurredAt && row.requestHash === requestHash;
}

function paperRecoveryResponse(row: PaperRecoveryResultRow, created: boolean, linkedExisting: boolean) {
  return ServiceDayPaperPaymentResultSchema.parse({
    serviceDayId: row.serviceDayId, paperReference: row.paperReference, billId: row.billId,
    billReference: row.billReference, paymentId: row.paymentId, method: row.method,
    totalSatang: Number(row.totalSatang), receivedSatang: Number(row.receivedSatang),
    changeSatang: Number(row.changeSatang), originalOccurredAt: row.originalOccurredAt,
    recordedAt: row.recordedAt, actorId: row.actorId, created, linkedExisting,
  });
}

type ServiceDayRow = {
  id: string; businessDate: string; status: "open" | "closing" | "closed"; revision: number;
  openedBy: string; openedAt: string; closingStartedBy: string | null; closingStartedAt: string | null;
  closedBy: string | null; closedAt: string | null;
};
type CountRow = { count: number };
type RevisionRow = { revision: number };
type PaymentSnapshotRow = { paymentCount: number; expectedSatang: number };
type SettlementSummaryPaymentRow = {
  verifiedPayments: number | string; settledRevenueSatang: number | string; cashReceivedSatang: number | string;
  cashChangeSatang: number | string; cashSettledSatang: number | string;
  bankTransferSettledSatang: number | string; tipSatang: number | string;
};
type SettlementSummaryRefundRow = { refundSatang: number | string; refundedTipSatang: number | string };
type ServiceDayNotificationRow = {
  id: string; serviceDayId: string; businessDate: string; state: string; revision: number; payloadJson: string;
};
type ReconciliationRow = {
  id: string; serviceDayId: string; method: "cash" | "bank_transfer"; revision: number;
  expectedPaymentCount: number; expectedSatang: number; countedSatang: number;
  varianceReason: string | null; actorId: string; createdAt: string;
};
type RecoveryRow = {
  id: string; serviceDayId: string; paymentId: string; paperReference: string;
  originalOccurredAt: string; actorId: string; createdAt: string;
};
type RecoveryPaymentRow = {
  paymentId: string; billReference: string; method: "cash" | "bank_transfer";
  receivedSatang: number; changeSatang: number; verifiedAt: string;
  recoveryId: string | null; paperReference: string | null; originalOccurredAt: string | null;
  actorId: string | null; recoveryCreatedAt: string | null;
};
type PaperRecoveryCreateInput = {
  serviceDayId: string; paperReference: string; originalOccurredAt: string;
  method: "cash" | "bank_transfer"; totalSatang: number; receivedSatang: number;
  transactionReference: string | null; actorId: string; requestId: string;
  idempotencyKey: string; requestHash: string; recordedAt: string;
};
type PaperRecoveryBillRow = {
  billId: string; billReference: string; sessionId: string; status: "outstanding" | "partially_paid" | "settled";
  revision: number; portionRevision: number; totalSatang: number; sessionSource: string; tipSatang: number;
};
type PaperRecoveryResultRow = {
  serviceDayId: string; paperReference: string; paymentId: string; originalOccurredAt: string;
  actorId: string; recordedAt: string; requestHash: string; billId: string; billReference: string;
  totalSatang: number; sessionId: string; sessionSource: string; method: "cash" | "bank_transfer";
  receivedSatang: number; changeSatang: number;
};
type PaperReferencePaymentRow = {
  paymentId: string; billId: string; billReference: string; method: "cash" | "bank_transfer";
  status: "pending" | "verified" | "rejected"; receivedSatang: number | null; changeSatang: number;
  verifiedAt: string | null; billStatus: "outstanding" | "partially_paid" | "settled"; totalSatang: number;
  allocatedSatang: number; tipSatang: number; attributedServiceDayId: string | null;
};
type ExistingPaperPaymentRow = {
  paymentId: string; method: "cash" | "bank_transfer"; status: "pending" | "verified" | "rejected";
  transactionReference: string | null; receivedSatang: number | null; changeSatang: number;
  verifiedAt: string | null; allocatedSatang: number;
  attributedToDay: number; verificationReversed: number;
};

function sameRecoveryRequest(
  row: RecoveryRow & { requestHash: string }, serviceDayId: string, paymentId: string,
  paperReference: string, originalOccurredAt: string, requestHash: string,
) {
  return row.serviceDayId === serviceDayId && row.paymentId === paymentId
    && row.paperReference === paperReference && row.originalOccurredAt === originalOccurredAt
    && row.requestHash === requestHash;
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
