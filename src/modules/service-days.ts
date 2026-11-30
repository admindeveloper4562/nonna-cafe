import { Hono } from "hono";
import {
  ServiceDayCloseInputSchema,
  ServiceDayCurrentSchema,
  ServiceDayMutationSchema,
  ServiceDayOpenInputSchema,
  ServiceDayReconciliationInputSchema,
  ServiceDayReconciliationResultSchema,
} from "../../packages/contracts/src";
import { apiFailure, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const serviceDaysApi = new Hono<RequestEnvironment>();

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
    context.header("Cache-Control", "no-store");
    return context.json(ServiceDayCurrentSchema.parse({ serviceDay: day ?? null, blockers, reconciliations }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The synthetic service-day status is unavailable.", 503);
  }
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
  const snapshot = await db.prepare(`SELECT COUNT(*) AS paymentCount,
      COALESCE(SUM(payment.received_amount_satang - payment.change_satang), 0) AS expectedSatang
    FROM service_day_attributions attribution
    JOIN bill_payments payment ON payment.id = attribution.entity_id
    JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
    WHERE attribution.service_day_id = ? AND attribution.event_type = 'payment.verified'
      AND payment.status = 'verified' AND payment.method = ?`)
    .bind(serviceDayId, method).first<PaymentSnapshotRow>();
  return {
    paymentCount: Number(snapshot?.paymentCount ?? 0),
    expectedSatang: Number(snapshot?.expectedSatang ?? 0),
  };
}

function emptyReconciliationStatuses() {
  return (["cash", "bank_transfer"] as const).map((method) => ({
    method, expectedPaymentCount: 0, expectedSatang: 0, status: "not_required" as const, record: null,
  }));
}

export async function getCloseBlockers(db: D1Database) {
  const [sessions, bills, payments, paymentAllocationIssues, settledBillIssues, unreconciled] = await Promise.all([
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
        ), 0)
        OR COALESCE((SELECT tip.amount_satang FROM bill_tips tip WHERE tip.bill_id = bill.id), -1) <> COALESCE((
          SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id
          WHERE payment.bill_id = bill.id AND payment.status = 'verified'
        ), 0)
      )`).first<CountRow>(),
    db.prepare(`SELECT COUNT(*) AS count FROM (
      SELECT payment.method, COUNT(*) AS paymentCount,
        SUM(payment.received_amount_satang - payment.change_satang) AS expectedSatang
      FROM service_day_attributions attribution
      JOIN service_days day ON day.id = attribution.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
      JOIN bill_payments payment ON payment.id = attribution.entity_id
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = 1
      WHERE attribution.event_type = 'payment.verified' AND payment.status = 'verified'
      GROUP BY day.id, payment.method
    ) expected
    WHERE NOT EXISTS (
      SELECT 1 FROM service_day_attributions attribution
      JOIN service_days day ON day.id = attribution.service_day_id AND day.is_synthetic = 1 AND day.status = 'open'
      JOIN service_day_reconciliations reconciliation ON reconciliation.service_day_id = day.id
        AND reconciliation.method = expected.method
        AND reconciliation.expected_payment_count = expected.paymentCount
        AND reconciliation.expected_satang = expected.expectedSatang
        AND reconciliation.revision = (SELECT MAX(latest.revision) FROM service_day_reconciliations latest
          WHERE latest.service_day_id = day.id AND latest.method = expected.method)
      WHERE attribution.event_type = 'payment.verified'
      LIMIT 1
    )`).first<CountRow>(),
  ]);
  return {
    activeSessions: Number(sessions?.count ?? 0),
    unsettledBills: Number(bills?.count ?? 0),
    pendingPaymentVerifications: Number(payments?.count ?? 0),
    financialReconciliationIssues: Number(paymentAllocationIssues?.count ?? 0) + Number(settledBillIssues?.count ?? 0),
    unreconciledPaymentMethods: Number(unreconciled?.count ?? 0),
  };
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

type ServiceDayRow = {
  id: string; businessDate: string; status: "open" | "closing" | "closed"; revision: number;
  openedBy: string; openedAt: string; closingStartedBy: string | null; closingStartedAt: string | null;
  closedBy: string | null; closedAt: string | null;
};
type CountRow = { count: number };
type RevisionRow = { revision: number };
type PaymentSnapshotRow = { paymentCount: number; expectedSatang: number };
type ReconciliationRow = {
  id: string; serviceDayId: string; method: "cash" | "bank_transfer"; revision: number;
  expectedPaymentCount: number; expectedSatang: number; countedSatang: number;
  varianceReason: string | null; actorId: string; createdAt: string;
};

async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
