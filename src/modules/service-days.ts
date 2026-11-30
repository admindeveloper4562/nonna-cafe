import { Hono } from "hono";
import {
  ServiceDayCloseInputSchema,
  ServiceDayCurrentSchema,
  ServiceDayMutationSchema,
  ServiceDayOpenInputSchema,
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
    context.header("Cache-Control", "no-store");
    return context.json(ServiceDayCurrentSchema.parse({ serviceDay: day ?? null, blockers }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The synthetic service-day status is unavailable.", 503);
  }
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

export async function getCloseBlockers(db: D1Database) {
  const [sessions, bills, payments, paymentAllocationIssues, settledBillIssues] = await Promise.all([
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
  ]);
  return {
    activeSessions: Number(sessions?.count ?? 0),
    unsettledBills: Number(bills?.count ?? 0),
    pendingPaymentVerifications: Number(payments?.count ?? 0),
    financialReconciliationIssues: Number(paymentAllocationIssues?.count ?? 0) + Number(settledBillIssues?.count ?? 0),
  };
}

function hasBlockers(blockers: { activeSessions: number; unsettledBills: number; pendingPaymentVerifications: number; financialReconciliationIssues: number }) {
  return blockers.activeSessions > 0 || blockers.unsettledBills > 0 || blockers.pendingPaymentVerifications > 0 || blockers.financialReconciliationIssues > 0;
}

function closeBlocked(context: RequestContext, blockers: { activeSessions: number; unsettledBills: number; pendingPaymentVerifications: number; financialReconciliationIssues: number }) {
  const details: Record<string, string[]> = {};
  if (blockers.activeSessions) details.activeSessions = [`${blockers.activeSessions} dining session(s) remain open.`];
  if (blockers.unsettledBills) details.unsettledBills = [`${blockers.unsettledBills} bill(s) remain unsettled.`];
  if (blockers.pendingPaymentVerifications) details.pendingPaymentVerifications = [`${blockers.pendingPaymentVerifications} payment(s) await verification.`];
  if (blockers.financialReconciliationIssues) details.financialReconciliationIssues = [`${blockers.financialReconciliationIssues} verified payment or settled bill record(s) do not reconcile to their allocations.`];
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
