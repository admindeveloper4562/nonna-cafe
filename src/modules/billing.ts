import { Hono } from "hono";
import {
  BillDiscountInputSchema,
  BillDiscountResultSchema,
  BillDetailSchema,
  BillPaymentVerificationReversalInputSchema,
  BillPaymentVerificationReversalResultSchema,
  BillRefundInputSchema,
  BillRefundResultSchema,
  BillPaymentRejectInputSchema,
  BillPaymentResultSchema,
  BillPaymentSubmitInputSchema,
  BillPaymentVerifyInputSchema,
  BillReopenInputSchema,
  BillReopenResultSchema,
  BillRequestResultSchema,
  BillSplitInputSchema,
  BillSplitResultSchema,
  BillTipInputSchema,
  BillTipResultSchema,
  MenuOptionChoicesSchema,
  PaymentReceiptSchema,
  PaymentReceiptSnapshotSchema,
  RestaurantSettingsSchema,
  StaffBillingSessionsSchema,
  type RestaurantSettings,
} from "../../packages/contracts/src";
import { apiFailure, digest, getActor, hasCapability, isLocalDevelopment, validCsrf, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";
import { buildBillPortions, buildPrivateEventBillPortions } from "./bill-split";
import { calculateBillDiscount } from "./bill-adjustment";
import { calculateRefundStatus } from "./bill-refund";
import { effectiveBillingPaymentMethods } from "./business-settings";

export const billingApi = new Hono<RequestEnvironment>();
const idempotencyKeyPattern = /^[A-Za-z0-9_-]{16,100}$/;

billingApi.get("/staff/billing/sessions", async (context) => {
  const access = await authorize(context, "billing:read");
  if (access instanceof Response) return access;
  try {
    const acceptedPaymentMethods = await effectiveBillingPaymentMethods(access.db, context.env.APP_ENV === "development");
    const sessions = await access.db.prepare(`SELECT session.id, session.revision AS sessionRevision, session.party_size AS partySize,
        bill.id AS billId, bill.bill_reference AS reference, bill.status, bill.revision,
        bill.total_satang AS totalSatang,
        (SELECT COALESCE(SUM(allocation.amount_satang), 0) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id
          JOIN bill_portions portion ON portion.id = allocation.portion_id
          JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
          WHERE payment.bill_id = bill.id AND payment.status = 'verified' AND set_row.revision = bill.portion_revision)
          - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
          - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) AS paidSatang
      FROM dining_sessions session LEFT JOIN bills bill ON bill.session_id = session.id
      WHERE session.status = 'active' AND session.is_synthetic = 1
      ORDER BY session.opened_at DESC LIMIT 200`).all<SessionBillingRow>();
    if (!sessions.results.length) return context.json(StaffBillingSessionsSchema.parse({ acceptedPaymentMethods, sessions: [] }));
    const ids = sessions.results.map((session) => session.id);
    const tables = await access.db.prepare(`SELECT allocation.session_id AS sessionId,
        table_row.display_id AS displayId, zone.name_th AS zoneName,
        table_row.operational_status AS status
      FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      JOIN zones zone ON zone.id = table_row.zone_id
      WHERE allocation.session_id IN (${ids.map(() => "?").join(",")}) AND allocation.released_at IS NULL
      ORDER BY zone.prefix, table_row.table_number`).bind(...ids).all<SessionTableRow>();
    const bySession = new Map<string, Array<{ displayId: string; zoneName: string; status: SessionTableRow["status"] }>>();
    for (const table of tables.results) bySession.set(table.sessionId, [...(bySession.get(table.sessionId) ?? []), { displayId: table.displayId, zoneName: table.zoneName, status: table.status }]);
    return context.json(StaffBillingSessionsSchema.parse({ acceptedPaymentMethods, sessions: sessions.results.map((session) => ({
      id: session.id,
      revision: session.sessionRevision,
      partySize: session.partySize,
      tables: bySession.get(session.id) ?? [],
      bill: session.billId ? {
        id: session.billId, reference: session.reference!, status: session.status!, revision: session.revision!,
        totalSatang: session.totalSatang!, paidSatang: Number(session.paidSatang),
      } : null,
    })) }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local bill queue is unavailable.", 503);
  }
});

billingApi.post("/staff/billing/sessions/:sessionId/reopen", async (context) => {
  const access = await authorize(context, "billing:reopen", true);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind !== "valid") return apiFailure(context, body.kind === "too-large" ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST", "Check the bill and session revisions.", body.kind === "too-large" ? 413 : 400);
  const parsed = BillReopenInputSchema.safeParse(body.value);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the bill and session revisions.", 422, fieldErrors(parsed.error));
  const sessionId = context.req.param("sessionId");
  const requestHash = await digest(JSON.stringify(parsed.data));
  const replay = await access.db.prepare(`SELECT id, bill_id AS billId, status, bill_revision AS billRevision,
      session_revision AS sessionRevision, closed_bill_revision AS closedBillRevision, request_hash AS requestHash
    FROM bill_reopen_requests WHERE session_id = ? AND idempotency_key = ? LIMIT 1`)
    .bind(sessionId, key).first<BillReopenRow>();
  if (replay) {
    if (replay.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for another reopen request.", 409);
    return context.json(BillReopenResultSchema.parse({
      billId: replay.billId, sessionId, state: replay.status === "closed" ? "closed" : "open",
      billRevision: replay.closedBillRevision ?? replay.billRevision,
      sessionRevision: replay.sessionRevision + (replay.status === "closed" ? 2 : 1), created: false,
    }));
  }
  const bill = await access.db.prepare(`SELECT bill.id AS billId, bill.revision AS billRevision,
      session.revision AS sessionRevision, bill.status
    FROM bills bill JOIN dining_sessions session ON session.id = bill.session_id
    WHERE session.id = ? AND bill.is_synthetic = 1 AND session.is_synthetic = 1`)
    .bind(sessionId).first<{ billId: string; billRevision: number; sessionRevision: number; status: string }>();
  if (!bill) return apiFailure(context, "NOT_FOUND", "The active local dining bill was not found.", 404);
  if (bill.status !== "outstanding" || bill.billRevision !== parsed.data.expectedBillRevision
    || bill.sessionRevision !== parsed.data.expectedSessionRevision) {
    return apiFailure(context, "CONFLICT", "The bill or dining session changed. Reload before reopening the table.", 409);
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO bill_reopen_requests
        (id, bill_id, session_id, bill_revision, session_revision, status, idempotency_key, request_hash,
         actor_id, request_id, created_at)
        VALUES (?, ?, ?, ?, ?, 'opening', ?, ?, ?, ?, ?)`)
        .bind(id, bill.billId, sessionId, bill.billRevision, bill.sessionRevision, key, requestHash,
          access.actor.user.id, context.get("requestId"), now),
      access.db.prepare(`INSERT INTO bill_reopen_tables (reopen_id, table_id, table_revision_before)
        SELECT ?, table_row.id, table_row.revision
        FROM table_allocations allocation JOIN dining_sessions session ON session.id = allocation.session_id
        JOIN dining_tables table_row ON table_row.id = allocation.table_id
        WHERE allocation.session_id = ? AND allocation.released_at IS NULL
          AND allocation.operation_id = session.last_operation_id AND table_row.operational_status = 'paying'
        ORDER BY table_row.id`)
        .bind(id, sessionId),
      access.db.prepare(`UPDATE dining_tables SET operational_status = 'occupied', revision = revision + 1, updated_at = ?
        WHERE id IN (SELECT table_id FROM bill_reopen_tables WHERE reopen_id = ?)
          AND is_synthetic = 1 AND operational_status = 'paying'
          AND revision = (SELECT table_revision_before FROM bill_reopen_tables mapping
            WHERE mapping.reopen_id = ? AND mapping.table_id = dining_tables.id)`)
        .bind(now, id, id),
      access.db.prepare(`UPDATE dining_sessions SET revision = revision + 1
        WHERE id = ? AND status = 'active' AND is_synthetic = 1 AND revision = ?`)
        .bind(sessionId, bill.sessionRevision),
      access.db.prepare(`UPDATE bill_reopen_requests SET status = 'open', opened_at = ?
        WHERE id = ? AND status = 'opening' AND bill_revision = ? AND session_revision = ?`)
        .bind(now, id, bill.billRevision, bill.sessionRevision),
    ]);
  } catch {
    const raced = await access.db.prepare(`SELECT id, bill_id AS billId, status, bill_revision AS billRevision,
        session_revision AS sessionRevision, closed_bill_revision AS closedBillRevision, request_hash AS requestHash
      FROM bill_reopen_requests WHERE session_id = ? AND idempotency_key = ? LIMIT 1`)
      .bind(sessionId, key).first<BillReopenRow>();
    if (raced && raced.requestHash === requestHash) return context.json(BillReopenResultSchema.parse({
      billId: raced.billId, sessionId, state: raced.status === "closed" ? "closed" : "open",
      billRevision: raced.closedBillRevision ?? raced.billRevision,
      sessionRevision: raced.sessionRevision + (raced.status === "closed" ? 2 : 1), created: false,
    }));
    return apiFailure(context, "CONFLICT", "The bill, session or table group changed. Reload and try again.", 409);
  }
  const opened = await access.db.prepare(`SELECT status, bill_revision AS billRevision, session_revision AS sessionRevision
    FROM bill_reopen_requests WHERE id = ?`).bind(id)
    .first<{ status: string; billRevision: number; sessionRevision: number }>();
  if (opened?.status !== "open") return apiFailure(context, "CONFLICT", "The table group could not be reopened atomically.", 409);
  context.header("Cache-Control", "no-store");
  return context.json(BillReopenResultSchema.parse({
    billId: bill.billId, sessionId, state: "open", billRevision: opened.billRevision,
    sessionRevision: opened.sessionRevision + 1, created: true,
  }));
});

billingApi.post("/staff/billing/sessions/:sessionId/request", async (context) => {
  const access = await authorize(context, "billing:request", true);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const sessionId = context.req.param("sessionId");
  const existing = await access.db.prepare(`SELECT id AS billId, bill_reference AS reference, status, revision,
      portion_revision AS portionRevision, subtotal_satang AS subtotalSatang,
      discount_satang AS discountSatang, total_satang AS totalSatang
    FROM bills WHERE session_id = ? AND is_synthetic = 1 LIMIT 1`)
    .bind(sessionId).first<ExistingBillRequestRow>();
  if (existing) {
    const amendmentHash = await digest(JSON.stringify({ sessionId, operation: "bill-amendment" }));
    const previous = await access.db.prepare(`SELECT request_hash AS requestHash,
        bill_revision_after AS revision, portion_revision_after AS portionRevision,
        total_after_satang AS totalSatang
      FROM bill_amendments WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`)
      .bind(existing.billId, key).first<BillAmendmentResultRow>();
    if (previous) {
      if (previous.requestHash !== amendmentHash) return apiFailure(context, "CONFLICT", "This retry key was already used for another bill request.", 409);
      return context.json(BillRequestResultSchema.parse({ billId: existing.billId, reference: existing.reference,
        created: false, amended: true, revision: previous.revision, portionRevision: previous.portionRevision,
        totalSatang: previous.totalSatang }));
    }
    const reopen = await access.db.prepare(`SELECT id, bill_revision AS billRevision,
        session_revision AS sessionRevision FROM bill_reopen_requests
      WHERE bill_id = ? AND status = 'open' LIMIT 1`).bind(existing.billId)
      .first<{ id: string; billRevision: number; sessionRevision: number }>();
    if (!reopen) return context.json(BillRequestResultSchema.parse({
      billId: existing.billId, reference: existing.reference, created: false, amended: false,
    }));
    if (existing.status !== "outstanding" || existing.discountSatang !== 0
      || existing.revision !== reopen.billRevision || existing.subtotalSatang !== existing.totalSatang) {
      return apiFailure(context, "CONFLICT", "The bill is no longer eligible for a safe amendment.", 409);
    }
    const pending = await access.db.prepare(`SELECT 1 AS present FROM orders order_row
      JOIN order_items item ON item.order_id = order_row.id
      WHERE order_row.session_id = ? AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
        AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
        AND item.status = 'submitted' LIMIT 1`)
      .bind(sessionId).first();
    if (pending) return apiFailure(context, "CONFLICT", "Accept or resolve new order items before requesting the amended bill.", 409);
    const lineTotals = await access.db.prepare(`SELECT COUNT(*) AS lineCount, COALESCE(SUM(total_satang), 0) AS totalSatang
      FROM bill_lines WHERE bill_id = ?`).bind(existing.billId)
      .first<{ lineCount: number; totalSatang: number }>();
    if (!lineTotals || lineTotals.lineCount > 200 || lineTotals.totalSatang !== existing.subtotalSatang) {
      return apiFailure(context, "CONFLICT", "The bill snapshot is inconsistent and cannot be amended.", 409);
    }
    const additions = await access.db.prepare(`SELECT item.id, item.line_total_satang AS totalSatang
      FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
      LEFT JOIN bill_lines line ON line.source_order_item_id = item.id
      WHERE order_row.session_id = ? AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
        AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
        AND item.status IN ('accepted', 'preparing', 'ready', 'delivered')
        AND line.source_order_item_id IS NULL
      ORDER BY order_row.created_at, item.created_at, item.id LIMIT 201`)
      .bind(sessionId).all<{ id: string; totalSatang: number }>();
    if (additions.results.length > 200 || lineTotals.lineCount + additions.results.length > 200) {
      return apiFailure(context, "PAYLOAD_TOO_LARGE", "The amended bill exceeds the supported item limit.", 409);
    }
    const additionTotal = additions.results.reduce((sum, item) => sum + Number(item.totalSatang), 0);
    const subtotalAfter = existing.subtotalSatang + additionTotal;
    if (!Number.isSafeInteger(additionTotal) || !Number.isSafeInteger(subtotalAfter)) {
      return apiFailure(context, "INVALID_REQUEST", "The amended total is outside the supported monetary range.", 422);
    }

    const now = new Date().toISOString();
    const amendmentId = crypto.randomUUID();
    const portionSetId = crypto.randomUUID();
    const portionId = crypto.randomUUID();
    const nextRevision = existing.revision + 1;
    const nextPortionRevision = existing.portionRevision + 1;
    try {
      await access.db.batch([
        access.db.prepare(`INSERT INTO bill_amendments
          (id, bill_id, reopen_id, bill_revision_before, bill_revision_after,
           portion_revision_before, portion_revision_after, subtotal_before_satang, subtotal_after_satang,
           total_before_satang, total_after_satang, line_count_before, item_count,
           idempotency_key, request_hash, actor_id, request_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(amendmentId, existing.billId, reopen.id, existing.revision, nextRevision,
            existing.portionRevision, nextPortionRevision, existing.subtotalSatang, subtotalAfter,
            existing.totalSatang, subtotalAfter, lineTotals.lineCount, additions.results.length,
            key, amendmentHash, access.actor.user.id, context.get("requestId"), now),
        access.db.prepare(`INSERT INTO bill_lines
          (source_order_item_id, bill_id, item_name_snapshot, locale, preparation_station, quantity,
           unit_price_satang, total_satang, special_instructions, takeaway, source_status, created_at)
          SELECT item.id, ?, item.item_name_snapshot, item.locale, item.preparation_station, item.quantity,
            item.unit_price_satang, item.line_total_satang, item.special_instructions, item.takeaway, item.status, ?
          FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
          LEFT JOIN bill_lines existing_line ON existing_line.source_order_item_id = item.id
          WHERE order_row.session_id = ? AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
            AND order_row.status NOT IN ('rejected', 'cancelled', 'corrected')
            AND item.status IN ('accepted', 'preparing', 'ready', 'delivered')
            AND existing_line.source_order_item_id IS NULL`)
          .bind(existing.billId, now, sessionId),
        access.db.prepare(`INSERT INTO bill_portion_sets
          (id, bill_id, revision, mode, base_bill_revision, created_by, created_at)
          VALUES (?, ?, ?, 'custom', ?, ?, ?)`)
          .bind(portionSetId, existing.billId, nextPortionRevision, existing.revision, access.actor.user.id, now),
        access.db.prepare(`INSERT INTO bill_portions (id, portion_set_id, position, amount_satang, label)
          VALUES (?, ?, 1, ?, NULL)`).bind(portionId, portionSetId, subtotalAfter),
        access.db.prepare(`UPDATE bills SET subtotal_satang = ?, total_satang = ?, portion_revision = ?,
            revision = revision + 1, updated_at = ?
          WHERE id = ? AND status = 'outstanding' AND discount_satang = 0
            AND revision = ? AND portion_revision = ?`)
          .bind(subtotalAfter, subtotalAfter, nextPortionRevision, now, existing.billId, existing.revision, existing.portionRevision),
        access.db.prepare(`UPDATE dining_tables SET operational_status = 'paying', revision = revision + 1, updated_at = ?
          WHERE id IN (SELECT table_id FROM bill_reopen_tables WHERE reopen_id = ?)
            AND is_synthetic = 1 AND operational_status = 'occupied'
            AND revision = (SELECT table_revision_before + 1 FROM bill_reopen_tables mapping
              WHERE mapping.reopen_id = ? AND mapping.table_id = dining_tables.id)`)
          .bind(now, reopen.id, reopen.id),
        access.db.prepare(`UPDATE dining_sessions SET revision = revision + 1
          WHERE id = ? AND status = 'active' AND is_synthetic = 1 AND revision = ?`)
          .bind(sessionId, reopen.sessionRevision + 1),
        access.db.prepare(`UPDATE bill_reopen_requests SET status = 'closed', closed_by = ?, closed_at = ?,
            closed_bill_revision = ? WHERE id = ? AND status = 'open' AND bill_revision = ?`)
          .bind(access.actor.user.id, now, nextRevision, reopen.id, existing.revision),
      ]);
    } catch {
      const raced = await access.db.prepare(`SELECT request_hash AS requestHash,
          bill_revision_after AS revision, portion_revision_after AS portionRevision,
          total_after_satang AS totalSatang FROM bill_amendments WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`)
        .bind(existing.billId, key).first<BillAmendmentResultRow>();
      if (raced && raced.requestHash === amendmentHash) return context.json(BillRequestResultSchema.parse({
        billId: existing.billId, reference: existing.reference, created: false, amended: true,
        revision: raced.revision, portionRevision: raced.portionRevision, totalSatang: raced.totalSatang,
      }));
      return apiFailure(context, "CONFLICT", "The bill amendment could not be committed. Reload and try again.", 409);
    }
    const committed = await access.db.prepare(`SELECT revision, portion_revision AS portionRevision,
        subtotal_satang AS totalSatang FROM bills WHERE id = ? AND status = 'outstanding'`)
      .bind(existing.billId).first<{ revision: number; portionRevision: number; totalSatang: number }>();
    if (committed?.revision !== nextRevision || committed.portionRevision !== nextPortionRevision
      || committed.totalSatang !== subtotalAfter) {
      return apiFailure(context, "CONFLICT", "The bill changed while it was being amended.", 409);
    }
    context.header("Cache-Control", "no-store");
    return context.json(BillRequestResultSchema.parse({ billId: existing.billId, reference: existing.reference,
      created: false, amended: true, revision: committed.revision,
      portionRevision: committed.portionRevision, totalSatang: committed.totalSatang }));
  }
  const unaccepted = await access.db.prepare(`SELECT 1 AS present FROM orders order_row
    JOIN order_items item ON item.order_id = order_row.id
    WHERE order_row.session_id = ? AND order_row.is_synthetic = 1 AND item.is_synthetic = 1
      AND item.status = 'submitted' LIMIT 1`).bind(sessionId).first();
  if (unaccepted) return apiFailure(context, "CONFLICT", "Accept or resolve new order items before requesting the bill.", 409);

  const now = new Date().toISOString();
  const businessDate = bangkokDate(now);
  const sequence = await access.db.prepare(`INSERT INTO bill_reference_sequences (business_date, last_number) VALUES (?, 1)
    ON CONFLICT (business_date) DO UPDATE SET last_number = last_number + 1 RETURNING last_number`)
    .bind(businessDate).first<{ last_number: number }>();
  if (!sequence || !Number.isSafeInteger(sequence.last_number)) return apiFailure(context, "SERVICE_UNAVAILABLE", "A bill reference could not be allocated.", 503);
  const id = crypto.randomUUID();
  const reference = `BILL-${businessDate.replaceAll("-", "")}-${String(sequence.last_number).padStart(4, "0")}`;
  const requestHash = await digest(`bill:${sessionId}:${key}`);
  try {
    await access.db.prepare(`INSERT INTO bills
      (id, session_id, bill_reference, status, revision, portion_revision, subtotal_satang, discount_satang,
       total_satang, currency, is_synthetic, idempotency_key, request_hash, requested_by, request_id,
       requested_at, created_at, updated_at)
      SELECT ?, session.id, ?, 'outstanding', 1, 1,
        COALESCE((SELECT SUM(item.line_total_satang) FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
          WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1 AND order_row.status NOT IN ('rejected', 'cancelled')
            AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected')), 0),
        0,
        COALESCE((SELECT SUM(item.line_total_satang) FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
          WHERE order_row.session_id = session.id AND order_row.is_synthetic = 1 AND order_row.status NOT IN ('rejected', 'cancelled')
            AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected')), 0),
        'THB', 1, ?, ?, ?, ?, ?, ?, ?
      FROM dining_sessions session WHERE session.id = ? AND session.status = 'active' AND session.is_synthetic = 1`)
      .bind(id, reference, key, requestHash, access.actor.user.id, context.get("requestId"), now, now, now, sessionId).run();
    const committed = await access.db.prepare("SELECT id AS billId, bill_reference AS reference FROM bills WHERE session_id = ? AND is_synthetic = 1")
      .bind(sessionId).first<{ billId: string; reference: string }>();
    if (!committed) return apiFailure(context, "CONFLICT", "The dining session is not ready for a bill.", 409);
    context.header("Cache-Control", "no-store");
    const created = committed.billId === id;
    return context.json(BillRequestResultSchema.parse({ ...committed, created }), created ? 201 : 200);
  } catch {
    const raced = await access.db.prepare("SELECT id AS billId, bill_reference AS reference FROM bills WHERE session_id = ? AND is_synthetic = 1 LIMIT 1")
      .bind(sessionId).first<{ billId: string; reference: string }>();
    if (raced) return context.json(BillRequestResultSchema.parse({ ...raced, created: false }));
    return apiFailure(context, "CONFLICT", "The session changed or already has a bill. Reload and try again.", 409);
  }
});

billingApi.get("/staff/billing/:billId", async (context) => {
  const access = await authorize(context, "billing:read");
  if (access instanceof Response) return access;
  try {
    const detail = await loadBillDetail(access.db, context.req.param("billId"), hasCapability(access.actor, "payments:verify"), hasCapability(access.actor, "billing:write"), hasCapability(access.actor, "payments:verify"));
    if (!detail) return apiFailure(context, "NOT_FOUND", "The local bill was not found.", 404);
    return context.json(BillDetailSchema.parse(detail));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local bill details are unavailable.", 503);
  }
});

billingApi.get("/staff/payments/:paymentId/receipt", async (context) => {
  const access = await authorize(context, "billing:read");
  if (access instanceof Response) return access;
  try {
    const row = await access.db.prepare(`SELECT receipt.id, receipt.receipt_reference AS receiptReference,
        receipt.issued_at AS issuedAt, receipt.snapshot_json AS snapshotJson,
        receipt.snapshot_sha256 AS snapshotSha256
      FROM bill_payment_receipts receipt JOIN bills bill ON bill.id = receipt.bill_id
      WHERE receipt.payment_id = ? AND bill.is_synthetic = 1`).bind(context.req.param("paymentId"))
      .first<PaymentReceiptRow>();
    if (!row) return apiFailure(context, "NOT_FOUND", "The local payment receipt was not found.", 404);
    if (await digest(row.snapshotJson) !== row.snapshotSha256) {
      return apiFailure(context, "SERVICE_UNAVAILABLE", "The local receipt snapshot failed its integrity check.", 503);
    }
    return context.json(PaymentReceiptSchema.parse({
      id: row.id, receiptReference: row.receiptReference, issuedAt: row.issuedAt,
      snapshot: PaymentReceiptSnapshotSchema.parse(JSON.parse(row.snapshotJson)),
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The local payment receipt is unavailable.", 503);
  }
});

billingApi.post("/staff/billing/:billId/discount", async (context) => {
  const access = await authorize(context, "billing:write", true);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The discount request is too large.", 413);
  const parsed = BillDiscountInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the discount amount, reason and bill revision.", 422, fieldErrors(parsed.error));
  const billId = context.req.param("billId");
  const requestHash = await digest(JSON.stringify(parsed.data));
  const existing = await access.db.prepare(`SELECT id AS adjustmentId, request_hash AS requestHash,
      amount_satang AS amountSatang, bill_revision_after AS revision,
      portion_revision_after AS portionRevision, discount_after_satang AS discountSatang,
      total_after_satang AS totalSatang
    FROM bill_adjustments WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`).bind(billId, key)
    .first<BillDiscountRow>();
  if (existing) {
    if (existing.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for another adjustment.", 409);
    return context.json(BillDiscountResultSchema.parse({ billId, ...existing, created: false }));
  }
  const bill = await access.db.prepare(`SELECT id, status, revision, portion_revision AS portionRevision,
      discount_satang AS discountSatang, total_satang AS totalSatang
    FROM bills WHERE id = ? AND is_synthetic = 1`).bind(billId)
    .first<{ id: string; status: string; revision: number; portionRevision: number; discountSatang: number; totalSatang: number }>();
  if (!bill) return apiFailure(context, "NOT_FOUND", "The local bill was not found.", 404);
  const reopenWindow = await access.db.prepare("SELECT 1 AS present FROM bill_reopen_requests WHERE bill_id = ? AND status = 'open' LIMIT 1")
    .bind(billId).first();
  if (reopenWindow) return apiFailure(context, "CONFLICT", "Complete the open table-ordering window before changing the bill.", 409);
  if (bill.status !== "outstanding" || bill.revision !== parsed.data.expectedRevision) {
    return apiFailure(context, "CONFLICT", "The bill changed or is no longer eligible for a discount.", 409);
  }
  const payment = await access.db.prepare("SELECT 1 AS present FROM bill_payments WHERE bill_id = ? LIMIT 1").bind(billId).first();
  if (payment) return apiFailure(context, "CONFLICT", "A bill with a payment record cannot be discounted.", 409);
  let amounts: ReturnType<typeof calculateBillDiscount>;
  try { amounts = calculateBillDiscount({ discountBeforeSatang: bill.discountSatang, totalBeforeSatang: bill.totalSatang, amountSatang: parsed.data.amountSatang }); }
  catch (error) { return apiFailure(context, "INVALID_REQUEST", error instanceof Error ? error.message : "The discount is invalid.", 422); }

  const now = new Date().toISOString();
  const adjustmentId = crypto.randomUUID();
  const nextRevision = bill.revision + 1;
  const nextPortionRevision = bill.portionRevision + 1;
  const portionSetId = crypto.randomUUID();
  const portionId = crypto.randomUUID();
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO bill_adjustments
        (id, bill_id, adjustment_type, amount_satang, discount_before_satang, discount_after_satang,
          total_before_satang, total_after_satang, bill_revision_before, bill_revision_after,
          portion_revision_before, portion_revision_after, idempotency_key, request_hash, reason,
          actor_id, request_id, created_at)
        VALUES (?, ?, 'discount', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(adjustmentId, billId, parsed.data.amountSatang, bill.discountSatang, amounts.discountAfterSatang,
          bill.totalSatang, amounts.totalAfterSatang, bill.revision, nextRevision, bill.portionRevision,
          nextPortionRevision, key, requestHash, parsed.data.reason, access.actor.user.id, context.get("requestId"), now),
      access.db.prepare(`INSERT INTO bill_portion_sets
        (id, bill_id, revision, mode, base_bill_revision, created_by, created_at)
        VALUES (?, ?, ?, 'single', ?, ?, ?)`)
        .bind(portionSetId, billId, nextPortionRevision, bill.revision, access.actor.user.id, now),
      access.db.prepare(`INSERT INTO bill_portions (id, portion_set_id, position, amount_satang, label)
        VALUES (?, ?, 1, ?, NULL)`).bind(portionId, portionSetId, amounts.totalAfterSatang),
      access.db.prepare(`UPDATE bills SET discount_satang = ?, total_satang = ?, portion_revision = ?,
          revision = revision + 1, updated_at = ?
        WHERE id = ? AND status = 'outstanding' AND revision = ? AND portion_revision = ?`)
        .bind(amounts.discountAfterSatang, amounts.totalAfterSatang, nextPortionRevision, now,
          billId, bill.revision, bill.portionRevision),
    ]);
  } catch {
    return apiFailure(context, "CONFLICT", "The discount could not be committed. Reload the bill and try again.", 409);
  }
  const updated = await access.db.prepare(`SELECT revision, portion_revision AS portionRevision,
      discount_satang AS discountSatang, total_satang AS totalSatang FROM bills WHERE id = ?`)
    .bind(billId).first<BillDiscountStateRow>();
  if (updated?.revision !== nextRevision || updated.portionRevision !== nextPortionRevision
    || updated.discountSatang !== amounts.discountAfterSatang || updated.totalSatang !== amounts.totalAfterSatang) {
    return apiFailure(context, "CONFLICT", "The bill changed while the discount was being applied.", 409);
  }
  return context.json(BillDiscountResultSchema.parse({
    billId, adjustmentId, amountSatang: parsed.data.amountSatang, ...updated, created: true,
  }), 201);
});

billingApi.post("/staff/billing/:billId/refunds", async (context) => {
  const access = await authorize(context, "payments:verify", true);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The refund request is too large.", 413);
  const parsed = BillRefundInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Confirm the completed refund and check its amount, reference and reason.", 422, fieldErrors(parsed.error));

  const billId = context.req.param("billId");
  const requestHash = await digest(JSON.stringify(parsed.data));
  const existing = await access.db.prepare(`SELECT id AS refundId, request_hash AS requestHash,
      status_after AS status, bill_revision_after AS revision
    FROM bill_refunds WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`).bind(billId, key)
    .first<BillRefundResultRow>();
  if (existing) {
    if (existing.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for another refund.", 409);
    return context.json(BillRefundResultSchema.parse({ billId, ...existing, created: false }));
  }

  const before = await access.db.prepare(`SELECT bill.status, bill.revision, bill.portion_revision AS portionRevision,
      bill.total_satang AS totalSatang, tip.amount_satang AS tipTotalSatang,
      session.status AS sessionStatus, payment.status AS paymentStatus,
      allocation.id AS allocationId, allocation.portion_id AS portionId,
      allocation.amount_satang AS allocationAmountSatang, allocation.tip_satang AS allocationTipSatang,
      COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.allocation_id = allocation.id), 0) AS allocationRefundedSatang,
      COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.allocation_id = allocation.id), 0) AS allocationTipRefundedSatang,
      COALESCE((SELECT SUM(current_allocation.amount_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) AS paidSatang,
      COALESCE((SELECT SUM(current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) AS tipPaidSatang,
      EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id) AS paymentVerificationReversed
    FROM bills bill JOIN bill_tips tip ON tip.bill_id = bill.id
    JOIN dining_sessions session ON session.id = bill.session_id
    JOIN bill_payments payment ON payment.id = ? AND payment.bill_id = bill.id
    JOIN bill_payment_allocations allocation ON allocation.payment_id = payment.id
    JOIN bill_portions portion ON portion.id = allocation.portion_id
    JOIN bill_portion_sets portion_set ON portion_set.id = portion.portion_set_id
      AND portion_set.bill_id = bill.id AND portion_set.revision = bill.portion_revision
    WHERE bill.id = ? AND bill.is_synthetic = 1`).bind(parsed.data.paymentId, billId)
    .first<BillRefundSourceRow>();
  if (!before) return apiFailure(context, "NOT_FOUND", "The verified local bill payment was not found.", 404);
  if (before.revision !== parsed.data.expectedRevision || !["partially_paid", "settled"].includes(before.status)
    || before.sessionStatus !== "active" || before.paymentStatus !== "verified" || before.paymentVerificationReversed) {
    return apiFailure(context, "CONFLICT", "The bill, payment or dining session changed. Reload before recording a refund.", 409);
  }
  const pending = await access.db.prepare("SELECT 1 AS present FROM bill_payments WHERE bill_id = ? AND status = 'pending' LIMIT 1")
    .bind(billId).first();
  if (pending) return apiFailure(context, "CONFLICT", "Resolve pending payment verification before recording a refund.", 409);
  if (parsed.data.amountSatang > before.allocationAmountSatang - before.allocationRefundedSatang
    || parsed.data.tipSatang > before.allocationTipSatang - before.allocationTipRefundedSatang) {
    return apiFailure(context, "CONFLICT", "The refund exceeds the remaining amount of the verified payment.", 409);
  }
  let statusAfter: "outstanding" | "partially_paid" | "settled";
  try {
    statusAfter = calculateRefundStatus({
      totalSatang: before.totalSatang, tipTotalSatang: before.tipTotalSatang,
      paidSatang: before.paidSatang, tipPaidSatang: before.tipPaidSatang,
      amountSatang: parsed.data.amountSatang, tipSatang: parsed.data.tipSatang,
    });
  } catch {
    return apiFailure(context, "CONFLICT", "The bill payment balance is inconsistent. Reload and review the financial history.", 409);
  }

  const refundId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await access.db.prepare(`INSERT INTO bill_refunds
      (id,bill_id,payment_id,allocation_id,portion_id,amount_satang,tip_satang,method,transaction_reference,
       bill_revision_before,bill_revision_after,portion_revision,status_before,status_after,idempotency_key,
       request_hash,reason,actor_id,request_id,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(refundId, billId, parsed.data.paymentId, before.allocationId, before.portionId,
        parsed.data.amountSatang, parsed.data.tipSatang, parsed.data.method, parsed.data.transactionReference,
        before.revision, before.revision + 1, before.portionRevision, before.status, statusAfter,
        key, requestHash, parsed.data.reason, access.actor.user.id, context.get("requestId"), now).run();
  } catch {
    const raced = await access.db.prepare(`SELECT id AS refundId, request_hash AS requestHash,
        status_after AS status, bill_revision_after AS revision
      FROM bill_refunds WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`).bind(billId, key)
      .first<BillRefundResultRow>();
    if (raced && raced.requestHash === requestHash) return context.json(BillRefundResultSchema.parse({ billId, ...raced, created: false }));
    return apiFailure(context, "CONFLICT", "The refund conflicts with a newer bill revision or existing transaction reference.", 409);
  }

  const committed = await access.db.prepare("SELECT status, revision FROM bills WHERE id = ? AND is_synthetic = 1")
    .bind(billId).first<{ status: "outstanding" | "partially_paid" | "settled"; revision: number }>();
  if (!committed || committed.revision !== before.revision + 1 || committed.status !== statusAfter) {
    return apiFailure(context, "CONFLICT", "The refund history was not applied to the expected bill revision.", 409);
  }
  return context.json(BillRefundResultSchema.parse({ billId, refundId, ...committed, created: true }), 201);
});

billingApi.post("/staff/billing/:billId/payment-verification-reversals", async (context) => {
  const access = await authorize(context, "payments:verify", true);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The payment correction request is too large.", 413);
  const parsed = BillPaymentVerificationReversalInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Confirm the incorrect verification and provide a reason.", 422, fieldErrors(parsed.error));

  const billId = context.req.param("billId");
  const requestHash = await digest(JSON.stringify(parsed.data));
  const existing = await access.db.prepare(`SELECT id AS reversalId, request_hash AS requestHash,
      status_after AS status, bill_revision_after AS revision
    FROM bill_payment_reversals WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`).bind(billId, key)
    .first<BillPaymentVerificationReversalResultRow>();
  if (existing) {
    if (existing.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for another correction.", 409);
    return context.json(BillPaymentVerificationReversalResultSchema.parse({ billId, ...existing, created: false }));
  }

  const before = await access.db.prepare(`SELECT bill.status, bill.revision, bill.portion_revision AS portionRevision,
      bill.total_satang AS totalSatang, tip.amount_satang AS tipTotalSatang,
      session.status AS sessionStatus, payment.status AS paymentStatus,
      payment.private_event_deposit_id AS privateEventDepositId,
      allocation.id AS allocationId, allocation.portion_id AS portionId,
      allocation.amount_satang AS allocationAmountSatang, allocation.tip_satang AS allocationTipSatang,
      COALESCE((SELECT SUM(current_allocation.amount_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) AS paidSatang,
      COALESCE((SELECT SUM(current_allocation.tip_satang) FROM bill_payment_allocations current_allocation
        JOIN bill_payments current_payment ON current_payment.id = current_allocation.payment_id AND current_payment.status = 'verified'
        WHERE current_payment.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = bill.id), 0)
        - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = bill.id), 0) AS tipPaidSatang,
      EXISTS (SELECT 1 FROM service_day_attributions attribution JOIN service_days day ON day.id = attribution.service_day_id
        WHERE attribution.entity_id = payment.id AND attribution.event_type = 'payment.verified'
          AND day.is_synthetic = 1 AND day.status = 'open') AS hasOpenServiceDay,
      EXISTS (SELECT 1 FROM service_day_recoveries recovery WHERE recovery.payment_id = payment.id) AS recovered,
      EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id) AS alreadyReversed,
      EXISTS (SELECT 1 FROM bill_refunds refund WHERE refund.payment_id = payment.id) AS hasRefund
    FROM bills bill JOIN bill_tips tip ON tip.bill_id = bill.id
    JOIN dining_sessions session ON session.id = bill.session_id
    JOIN bill_payments payment ON payment.id = ? AND payment.bill_id = bill.id
    JOIN bill_payment_allocations allocation ON allocation.payment_id = payment.id
    JOIN bill_portions portion ON portion.id = allocation.portion_id
    JOIN bill_portion_sets portion_set ON portion_set.id = portion.portion_set_id
      AND portion_set.bill_id = bill.id AND portion_set.revision = bill.portion_revision
    WHERE bill.id = ? AND bill.is_synthetic = 1 AND session.is_synthetic = 1`)
    .bind(parsed.data.paymentId, billId).first<BillPaymentVerificationReversalSourceRow>();
  if (!before) return apiFailure(context, "NOT_FOUND", "The verified local bill payment was not found.", 404);
  if (before.revision !== parsed.data.expectedRevision || !["partially_paid", "settled"].includes(before.status)
    || before.sessionStatus !== "active" || before.paymentStatus !== "verified"
    || before.privateEventDepositId !== null || !before.hasOpenServiceDay || before.recovered
    || before.alreadyReversed || before.hasRefund
    || before.allocationAmountSatang + before.allocationTipSatang <= 0) {
    return apiFailure(context, "CONFLICT", "Only an unrecovered, non-deposit verified payment on an open service day can be corrected. Reload and review its history.", 409);
  }
  const pending = await access.db.prepare("SELECT 1 AS present FROM bill_payments WHERE bill_id = ? AND status = 'pending' LIMIT 1")
    .bind(billId).first();
  if (pending) return apiFailure(context, "CONFLICT", "Resolve pending payment verification before correcting this payment.", 409);
  const allocationCount = await access.db.prepare("SELECT COUNT(*) AS count FROM bill_payment_allocations WHERE payment_id = ?")
    .bind(parsed.data.paymentId).first<{ count: number }>();
  const received = await access.db.prepare("SELECT received_amount_satang - change_satang AS amountSatang FROM bill_payments WHERE id = ?")
    .bind(parsed.data.paymentId).first<{ amountSatang: number }>();
  if (allocationCount?.count !== 1 || received?.amountSatang !== before.allocationAmountSatang + before.allocationTipSatang) {
    return apiFailure(context, "CONFLICT", "The verified allocation does not match its original received amount; no correction was recorded.", 409);
  }
  let statusAfter: "outstanding" | "partially_paid" | "settled";
  try {
    statusAfter = calculateRefundStatus({
      totalSatang: before.totalSatang, tipTotalSatang: before.tipTotalSatang,
      paidSatang: before.paidSatang, tipPaidSatang: before.tipPaidSatang,
      amountSatang: before.allocationAmountSatang, tipSatang: before.allocationTipSatang,
    });
  } catch {
    return apiFailure(context, "CONFLICT", "The bill payment balance is inconsistent. Review the financial history before correcting it.", 409);
  }

  const reversalId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await access.db.prepare(`INSERT INTO bill_payment_reversals
      (id,bill_id,payment_id,allocation_id,portion_id,amount_satang,tip_satang,bill_revision_before,
       bill_revision_after,portion_revision,status_before,status_after,idempotency_key,request_hash,
       reason,actor_id,request_id,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(reversalId, billId, parsed.data.paymentId, before.allocationId, before.portionId,
        before.allocationAmountSatang, before.allocationTipSatang, before.revision, before.revision + 1,
        before.portionRevision, before.status, statusAfter, key, requestHash, parsed.data.reason,
        access.actor.user.id, context.get("requestId"), now).run();
  } catch {
    const raced = await access.db.prepare(`SELECT id AS reversalId, request_hash AS requestHash,
        status_after AS status, bill_revision_after AS revision
      FROM bill_payment_reversals WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`).bind(billId, key)
      .first<BillPaymentVerificationReversalResultRow>();
    if (raced && raced.requestHash === requestHash) return context.json(BillPaymentVerificationReversalResultSchema.parse({ billId, ...raced, created: false }));
    return apiFailure(context, "CONFLICT", "The payment correction conflicts with a newer bill revision or existing financial history.", 409);
  }

  const committed = await access.db.prepare("SELECT status, revision FROM bills WHERE id = ? AND is_synthetic = 1")
    .bind(billId).first<{ status: "outstanding" | "partially_paid" | "settled"; revision: number }>();
  if (!committed || committed.revision !== before.revision + 1 || committed.status !== statusAfter) {
    return apiFailure(context, "CONFLICT", "The payment correction was not applied to the expected bill revision.", 409);
  }
  return context.json(BillPaymentVerificationReversalResultSchema.parse({ billId, reversalId, ...committed, created: true }), 201);
});

billingApi.post("/staff/billing/:billId/split", async (context) => {
  const access = await authorize(context, "billing:write", true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 16_384);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The split request is too large.", 413);
  const parsed = BillSplitInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the bill split details.", 422, fieldErrors(parsed.error));
  const billId = context.req.param("billId");
  const bill = await access.db.prepare(`SELECT id, revision, portion_revision AS portionRevision,
      discount_satang AS discountSatang, total_satang AS totalSatang, status FROM bills WHERE id = ? AND is_synthetic = 1`)
    .bind(billId).first<BillSplitRow>();
  if (!bill) return apiFailure(context, "NOT_FOUND", "The local bill was not found.", 404);
  if (bill.revision !== parsed.data.expectedRevision || bill.status !== "outstanding") return apiFailure(context, "CONFLICT", "The bill changed or has payments. Reload it before splitting.", 409);
  const reopenWindow = await access.db.prepare("SELECT 1 AS present FROM bill_reopen_requests WHERE bill_id = ? AND status = 'open' LIMIT 1")
    .bind(billId).first();
  if (reopenWindow) return apiFailure(context, "CONFLICT", "Complete the open table-ordering window before splitting the bill.", 409);
  const hasPayment = await access.db.prepare("SELECT 1 AS present FROM bill_payments WHERE bill_id = ? LIMIT 1").bind(billId).first();
  if (hasPayment) return apiFailure(context, "CONFLICT", "A bill with a payment record cannot be split.", 409);
  const lineRows = await access.db.prepare(`SELECT line.source_order_item_id AS id, line.quantity,
      line.unit_price_satang AS unitPriceSatang, line.total_satang AS totalSatang,
      order_row.private_event_id AS privateEventId
    FROM bill_lines line JOIN order_items item ON item.id = line.source_order_item_id
    JOIN orders order_row ON order_row.id = item.order_id
    WHERE line.bill_id = ? ORDER BY line.source_order_item_id`)
    .bind(billId).all<BillLineForSplit>();
  let portions: ReturnType<typeof buildBillPortions>;
  try {
    if (parsed.data.mode === "event") {
      if (bill.discountSatang !== 0) return apiFailure(context, "CONFLICT", "Apply event-item billing before a bill discount, or use the existing whole-bill split.", 409);
      const event = await access.db.prepare(`SELECT id FROM private_events
        WHERE id = ? AND dining_session_id = (SELECT session_id FROM bills WHERE id = ?)
          AND status = 'arrived' AND preorder_status = 'converted'`).bind(parsed.data.privateEventId, billId).first();
      if (!event) return apiFailure(context, "CONFLICT", "The event preorder is not converted into this dining bill.", 409);
      portions = buildPrivateEventBillPortions(parsed.data.privateEventId, lineRows.results, bill.totalSatang);
    } else {
      portions = buildBillPortions(parsed.data, lineRows.results, bill.totalSatang);
    }
  }
  catch (error) { return apiFailure(context, "INVALID_REQUEST", error instanceof Error ? error.message : "The split does not conserve the bill.", 422); }

  const now = new Date().toISOString();
  const nextPortionRevision = bill.portionRevision + 1;
  const setId = crypto.randomUUID();
  const statements = [access.db.prepare(`INSERT INTO bill_portion_sets
    (id, bill_id, revision, mode, base_bill_revision, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .bind(setId, billId, nextPortionRevision, parsed.data.mode === "event" ? "items" : parsed.data.mode, bill.revision, access.actor.user.id, now)];
  const portionIds = portions.map(() => crypto.randomUUID());
  portions.forEach((portion, index) => {
    const portionId = portionIds[index]!;
    const privateEventId = parsed.data.mode === "event" && index === 0 ? parsed.data.privateEventId : null;
    statements.push(access.db.prepare(`INSERT INTO bill_portions (id, portion_set_id, position, amount_satang, label, private_event_id)
      VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(portionId, setId, index + 1, portion.amountSatang, portion.label || null, privateEventId));
    for (const line of portion.lines) statements.push(access.db.prepare(`INSERT INTO bill_portion_lines (id, portion_id, source_order_item_id, quantity, amount_satang)
      VALUES (?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), portionId, line.lineId, line.quantity, line.amountSatang));
  });
  statements.push(access.db.prepare(`UPDATE bills SET portion_revision = ?, revision = revision + 1, updated_at = ?
    WHERE id = ? AND status = 'outstanding' AND revision = ?`)
    .bind(nextPortionRevision, now, billId, bill.revision));
  statements.push(access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES (?, ?, 'billing.bill.split', 'bill', ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), access.actor.user.id, billId, context.get("requestId"), now,
      JSON.stringify({ mode: parsed.data.mode, ...(parsed.data.mode === "event" ? { privateEventId: parsed.data.privateEventId } : {}),
        portions: portions.map(({ amountSatang }) => amountSatang), revision: nextPortionRevision })));
  try {
    await access.db.batch(statements);
  } catch {
    return apiFailure(context, "CONFLICT", "The bill split could not be committed. Reload and try again.", 409);
  }
  const updated = await access.db.prepare("SELECT revision, portion_revision AS portionRevision FROM bills WHERE id = ?")
    .bind(billId).first<{ revision: number; portionRevision: number }>();
  if (updated?.revision !== bill.revision + 1 || updated.portionRevision !== nextPortionRevision) {
    return apiFailure(context, "CONFLICT", "The bill changed while it was being split.", 409);
  }
  return context.json(BillSplitResultSchema.parse({
    billId, revision: updated.revision,
    portions: portions.map((portion, index) => ({ id: portionIds[index]!, position: index + 1,
      amountSatang: portion.amountSatang, paidSatang: 0, outstandingSatang: portion.amountSatang,
      privateEventId: parsed.data.mode === "event" && index === 0 ? parsed.data.privateEventId : null })),
  }));
});

billingApi.put("/staff/billing/:billId/tip", async (context) => {
  const access = await authorize(context, "billing:write", true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The tip update is too large.", 413);
  const parsed = BillTipInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the tip amount and revision.", 422, fieldErrors(parsed.error));
  const billId = context.req.param("billId");
  const current = await access.db.prepare(`SELECT tip.amount_satang AS amountSatang, tip.revision AS tipRevision,
      bill.revision AS billRevision FROM bill_tips tip JOIN bills bill ON bill.id = tip.bill_id
      WHERE tip.bill_id = ? AND bill.is_synthetic = 1`).bind(billId).first<{ amountSatang: number; tipRevision: number; billRevision: number }>();
  if (!current) return apiFailure(context, "NOT_FOUND", "The local bill was not found.", 404);
  const reopenWindow = await access.db.prepare("SELECT 1 AS present FROM bill_reopen_requests WHERE bill_id = ? AND status = 'open' LIMIT 1")
    .bind(billId).first();
  if (reopenWindow) return apiFailure(context, "CONFLICT", "Complete the open table-ordering window before changing the tip.", 409);
  if (current.billRevision !== parsed.data.expectedBillRevision || current.tipRevision !== parsed.data.expectedTipRevision) {
    return apiFailure(context, "CONFLICT", "The bill changed. Reload it before updating the tip.", 409);
  }
  if (current.amountSatang === parsed.data.amountSatang) return context.json(BillTipResultSchema.parse({
    billId, billRevision: current.billRevision, tipRevision: current.tipRevision, tipSatang: current.amountSatang,
  }));
  const now = new Date().toISOString();
  await access.db.prepare(`UPDATE bill_tips SET amount_satang = ?, revision = revision + 1,
      bill_revision = bill_revision + 1, updated_by = ?, updated_at = ?
    WHERE bill_id = ? AND revision = ? AND bill_revision = ? AND EXISTS (
      SELECT 1 FROM bills bill WHERE bill.id = bill_tips.bill_id AND bill.revision = ? AND bill.status = 'outstanding')`)
    .bind(parsed.data.amountSatang, access.actor.user.id, now, billId, current.tipRevision, current.billRevision, current.billRevision).run();
  const updated = await access.db.prepare(`SELECT bill.revision AS billRevision, tip.revision AS tipRevision,
      tip.amount_satang AS tipSatang FROM bills bill JOIN bill_tips tip ON tip.bill_id = bill.id
    WHERE bill.id = ?`).bind(billId).first<{ billRevision: number; tipRevision: number; tipSatang: number }>();
  if (updated?.billRevision !== current.billRevision + 1 || updated.tipRevision !== current.tipRevision + 1
    || updated.tipSatang !== parsed.data.amountSatang) return apiFailure(context, "CONFLICT", "The bill changed. Reload it before updating the tip.", 409);
  return context.json(BillTipResultSchema.parse({ billId, ...updated }));
});

billingApi.post("/staff/billing/:billId/payments", async (context) => {
  const access = await authorize(context, "payments:submit", true);
  if (access instanceof Response) return access;
  const key = context.req.header("idempotency-key")?.trim() ?? "";
  if (!idempotencyKeyPattern.test(key)) return apiFailure(context, "INVALID_REQUEST", "A valid retry key is required.", 400);
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The payment request is too large.", 413);
  const parsed = BillPaymentSubmitInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the payment method and amount.", 422, fieldErrors(parsed.error));
  const billId = context.req.param("billId");
  const requestHash = await digest(JSON.stringify(parsed.data));
  const existing = await access.db.prepare(`SELECT id AS paymentId, status, revision, request_hash AS requestHash
    FROM bill_payments WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`).bind(billId, key)
    .first<PaymentResultRow>();
  if (existing) {
    if (existing.requestHash !== requestHash) return apiFailure(context, "CONFLICT", "This retry key was already used for another payment.", 409);
    return context.json(BillPaymentResultSchema.parse({ paymentId: existing.paymentId, status: existing.status, revision: existing.revision, created: false }));
  }
  let acceptedPaymentMethods: Array<"cash" | "bank_transfer">;
  try { acceptedPaymentMethods = await effectiveBillingPaymentMethods(access.db, context.env.APP_ENV === "development"); }
  catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The published payment policy is unavailable.", 503); }
  if (!acceptedPaymentMethods.includes(parsed.data.method)) {
    return apiFailure(context, "INVALID_REQUEST", "This payment method is not enabled by the published restaurant policy.", 422);
  }
  const reopenWindow = await access.db.prepare("SELECT 1 AS present FROM bill_reopen_requests WHERE bill_id = ? AND status = 'open' LIMIT 1")
    .bind(billId).first();
  if (reopenWindow) return apiFailure(context, "CONFLICT", "Complete the open table-ordering window before submitting a payment.", 409);
  const billExists = await access.db.prepare("SELECT 1 AS present FROM bills WHERE id = ? AND status IN ('outstanding','partially_paid')")
    .bind(billId).first();
  if (!billExists) return apiFailure(context, "NOT_FOUND", "The outstanding local bill was not found.", 404);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO bill_payments (id, bill_id, method, status, revision, idempotency_key, request_hash,
        transaction_reference, claimed_amount_satang, submitted_by, created_at)
        VALUES (?, ?, ?, 'pending', 1, ?, ?, ?, ?, ?, ?)`)
        .bind(id, billId, parsed.data.method, key, requestHash, parsed.data.transactionReference,
          parsed.data.claimedAmountSatang, access.actor.user.id, now),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'billing.payment.submitted', 'payment', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, id, context.get("requestId"), now,
          JSON.stringify({ method: parsed.data.method, claimedAmountSatang: parsed.data.claimedAmountSatang })),
    ]);
  } catch {
    const raced = await access.db.prepare(`SELECT id AS paymentId, status, revision, request_hash AS requestHash
      FROM bill_payments WHERE bill_id = ? AND idempotency_key = ? LIMIT 1`).bind(billId, key)
      .first<PaymentResultRow>();
    if (raced && raced.requestHash === requestHash) return context.json(BillPaymentResultSchema.parse({
      paymentId: raced.paymentId, status: raced.status, revision: raced.revision, created: false,
    }));
    return apiFailure(context, "CONFLICT", "The payment reference or bill state conflicts with another operation.", 409);
  }
  return context.json(BillPaymentResultSchema.parse({ paymentId: id, status: "pending", revision: 1, created: true }), 201);
});

billingApi.post("/staff/private-events/:eventId/deposits/:depositId/apply", async (context) => {
  const access = await authorize(context, "payments:verify", true);
  if (access instanceof Response) return access;
  if (access.actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only a manager can apply an event deposit to its final bill.", 403);
  const eventId = context.req.param("eventId");
  const depositId = context.req.param("depositId");
  const deposit = await access.db.prepare(`SELECT deposit.amount_satang AS amountSatang, deposit.method,
      deposit.transaction_reference AS transactionReference, deposit.status AS depositStatus,
      event.status AS eventStatus, event.preorder_status AS preorderStatus, event.dining_session_id AS sessionId
    FROM private_event_deposits deposit JOIN private_events event ON event.id = deposit.private_event_id
    WHERE deposit.id = ? AND deposit.private_event_id = ? AND event.is_synthetic = 1 LIMIT 1`)
    .bind(depositId, eventId).first<{ amountSatang: number; method: "cash" | "bank_transfer"; transactionReference: string | null;
      depositStatus: string; eventStatus: string; preorderStatus: string; sessionId: string | null }>();
  if (!deposit) return apiFailure(context, "NOT_FOUND", "The event deposit was not found.", 404);
  const requestHash = await digest(`event-deposit:${eventId}:${depositId}:${deposit.amountSatang}`);
  const existing = await access.db.prepare(`SELECT id AS paymentId, status, revision FROM bill_payments
    WHERE private_event_deposit_id = ? LIMIT 1`).bind(depositId)
    .first<{ paymentId: string; status: "pending" | "verified" | "rejected"; revision: number }>();
  if (existing) {
    if (existing.status === "rejected") return apiFailure(context, "CONFLICT", "The deposit application was rejected and needs owner review.", 409);
    const receipt = existing.status === "verified"
      ? await access.db.prepare("SELECT receipt_reference AS receiptReference FROM bill_payment_receipts WHERE payment_id = ?").bind(existing.paymentId).first<{ receiptReference: string }>()
      : null;
    return context.json(BillPaymentResultSchema.parse({ ...existing, created: false, receiptReference: receipt?.receiptReference ?? null }));
  }
  if (deposit.depositStatus !== "verified_held" || deposit.eventStatus !== "arrived" || deposit.preorderStatus !== "converted" || !deposit.sessionId) {
    return apiFailure(context, "CONFLICT", "Only a verified hold for an arrived event with a converted preorder can be applied.", 409);
  }
  const bill = await access.db.prepare(`SELECT id AS billId, status FROM bills WHERE session_id = ? AND is_synthetic = 1 LIMIT 1`)
    .bind(deposit.sessionId).first<{ billId: string; status: string }>();
  if (!bill || !["outstanding", "partially_paid"].includes(bill.status)) return apiFailure(context, "CONFLICT", "The event's final shared bill is not payable yet.", 409);
  const portion = await access.db.prepare(`SELECT portion.id, portion.amount_satang AS amountSatang,
      portion.amount_satang - COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
        JOIN bill_payments payment ON payment.id = allocation.payment_id AND payment.status = 'verified'
        WHERE allocation.portion_id = portion.id), 0) + COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.portion_id = portion.id), 0)
        + COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.portion_id = portion.id), 0) AS outstandingSatang
    FROM bill_portion_sets set_row JOIN bill_portions portion ON portion.portion_set_id = set_row.id
    WHERE set_row.bill_id = ? AND set_row.revision = (SELECT portion_revision FROM bills WHERE id = ?)
      AND portion.private_event_id = ? LIMIT 1`).bind(bill.billId, bill.billId, eventId)
    .first<{ id: string; amountSatang: number; outstandingSatang: number }>();
  if (!portion || deposit.amountSatang > portion.outstandingSatang) return apiFailure(context, "CONFLICT", "Split the final bill's event items and ensure the event portion covers the held deposit.", 409);
  const pending = await access.db.prepare("SELECT 1 AS present FROM bill_payments WHERE bill_id = ? AND status = 'pending' LIMIT 1")
    .bind(bill.billId).first();
  if (pending) return apiFailure(context, "CONFLICT", "Resolve the pending payment before applying the event deposit.", 409);
  const paymentId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await access.db.batch([
      access.db.prepare(`INSERT INTO bill_payments
        (id, bill_id, method, status, revision, idempotency_key, request_hash, transaction_reference,
         claimed_amount_satang, submitted_by, created_at, private_event_deposit_id)
        VALUES (?, ?, ?, 'pending', 1, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(paymentId, bill.billId, deposit.method, `event-deposit-${depositId}`, requestHash,
          deposit.transactionReference, deposit.amountSatang, access.actor.user.id, now, depositId),
      access.db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'billing.event_deposit.application_submitted', 'payment', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), access.actor.user.id, paymentId, context.get("requestId"), now,
          JSON.stringify({ privateEventId: eventId, amountSatang: deposit.amountSatang })),
    ]);
  } catch {
    const raced = await access.db.prepare(`SELECT id AS paymentId, status, revision FROM bill_payments
      WHERE private_event_deposit_id = ? LIMIT 1`).bind(depositId)
      .first<{ paymentId: string; status: "pending" | "verified" | "rejected"; revision: number }>();
    if (raced && raced.status !== "rejected") return context.json(BillPaymentResultSchema.parse({ ...raced, created: false }));
    return apiFailure(context, "CONFLICT", "The event deposit could not be allocated to the final bill.", 409);
  }
  return context.json(BillPaymentResultSchema.parse({ paymentId, status: "pending", revision: 1, created: true }), 201);
});

billingApi.post("/staff/payments/:paymentId/verify", async (context) => {
  const access = await authorize(context, "payments:verify", true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The verification request is too large.", 413);
  const parsed = BillPaymentVerifyInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Check the verified amount and allocation.", 422, fieldErrors(parsed.error));
  const paymentId = context.req.param("paymentId");
  const payment = await access.db.prepare(`SELECT payment.id, payment.bill_id AS billId, payment.method,
      payment.status, payment.revision, bill.status AS billStatus,
      payment.private_event_deposit_id AS privateEventDepositId
    FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
    WHERE payment.id = ? AND bill.is_synthetic = 1`).bind(paymentId)
    .first<PaymentForVerification>();
  if (!payment) return apiFailure(context, "NOT_FOUND", "The local payment was not found.", 404);
  if (payment.privateEventDepositId && access.actor.user.role !== "manager") return apiFailure(context, "FORBIDDEN", "Only a manager can verify an event deposit allocation.", 403);
  if (payment.status === "verified") {
    const reversed = await access.db.prepare("SELECT 1 AS present FROM bill_payment_reversals WHERE payment_id = ? LIMIT 1")
      .bind(paymentId).first();
    if (reversed) return apiFailure(context, "CONFLICT", "This payment verification was later reversed. Review its correction history.", 409);
    const previous = await access.db.prepare(`SELECT portion_id AS portionId, amount_satang AS amountSatang,
        tip_satang AS tipSatang FROM bill_payment_allocations WHERE payment_id = ?`).bind(paymentId)
      .first<{ portionId: string; amountSatang: number; tipSatang: number }>();
    const recorded = await access.db.prepare(`SELECT received_amount_satang AS receivedAmountSatang FROM bill_payments WHERE id = ?`)
      .bind(paymentId).first<{ receivedAmountSatang: number }>();
    const receipt = await access.db.prepare(`SELECT receipt_reference AS receiptReference FROM bill_payment_receipts WHERE payment_id = ?`)
      .bind(paymentId).first<{ receiptReference: string }>();
    if (payment.revision === parsed.data.expectedRevision + 1 && previous?.portionId === parsed.data.portionId
      && previous.amountSatang === parsed.data.amountSatang && previous.tipSatang === parsed.data.tipSatang
      && recorded?.receivedAmountSatang === parsed.data.receivedAmountSatang) {
      return context.json(BillPaymentResultSchema.parse({ paymentId, status: "verified", revision: payment.revision,
        created: false, receiptReference: receipt?.receiptReference ?? null }));
    }
    return apiFailure(context, "CONFLICT", "The payment was already verified differently.", 409);
  }
  if (payment.status !== "pending" || payment.revision !== parsed.data.expectedRevision || !["outstanding", "partially_paid"].includes(payment.billStatus)) {
    return apiFailure(context, "CONFLICT", "The payment or bill changed. Reload before verification.", 409);
  }
  if (!payment.privateEventDepositId) {
    let acceptedPaymentMethods: Array<"cash" | "bank_transfer">;
    try { acceptedPaymentMethods = await effectiveBillingPaymentMethods(access.db, context.env.APP_ENV === "development"); }
    catch { return apiFailure(context, "SERVICE_UNAVAILABLE", "The published payment policy is unavailable.", 503); }
    if (!acceptedPaymentMethods.includes(payment.method)) {
      return apiFailure(context, "CONFLICT", "This payment method is no longer enabled by the published restaurant policy.", 409);
    }
  }
  const portion = await access.db.prepare(`SELECT portion.amount_satang AS amountSatang, portion.position,
      portion.private_event_id AS privateEventId,
      COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
        JOIN bill_payments prior ON prior.id = allocation.payment_id AND prior.status = 'verified'
        WHERE allocation.portion_id = portion.id), 0)
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.portion_id = portion.id), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.portion_id = portion.id), 0) AS paidSatang
    FROM bill_portions portion JOIN bill_portion_sets set_row ON set_row.id = portion.portion_set_id
    JOIN bills bill ON bill.id = set_row.bill_id AND bill.portion_revision = set_row.revision
    WHERE portion.id = ? AND bill.id = ? AND bill.status IN ('outstanding','partially_paid')`)
    .bind(parsed.data.portionId, payment.billId).first<{ amountSatang: number; position: number; paidSatang: number; privateEventId: string | null }>();
  if (!portion) return apiFailure(context, "CONFLICT", "The split changed. Reload the current bill portions.", 409);
  if (payment.privateEventDepositId) {
    const deposit = await access.db.prepare(`SELECT deposit.private_event_id AS privateEventId, deposit.amount_satang AS amountSatang,
        deposit.status, deposit.received_amount_satang AS receivedAmountSatang, deposit.change_satang AS changeSatang
      FROM private_event_deposits deposit WHERE deposit.id = ? LIMIT 1`).bind(payment.privateEventDepositId)
      .first<{ privateEventId: string; amountSatang: number; status: string; receivedAmountSatang: number; changeSatang: number }>();
    if (!deposit || deposit.status !== "verified_held" || portion.privateEventId !== deposit.privateEventId
      || parsed.data.amountSatang !== deposit.amountSatang || parsed.data.tipSatang !== 0
      || parsed.data.receivedAmountSatang !== deposit.receivedAmountSatang) {
      return apiFailure(context, "CONFLICT", "The held deposit must be allocated once, in full, to its event portion with no tip.", 409);
    }
  }
  const tip = await access.db.prepare(`SELECT tip.amount_satang AS amountSatang,
      COALESCE((SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
        JOIN bill_payments prior ON prior.id = allocation.payment_id AND prior.status = 'verified'
        WHERE prior.bill_id = tip.bill_id), 0)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = tip.bill_id), 0)
        - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = tip.bill_id), 0) AS paidSatang
    FROM bill_tips tip WHERE tip.bill_id = ?`).bind(payment.billId).first<{ amountSatang: number; paidSatang: number }>();
  if (!tip) return apiFailure(context, "SERVICE_UNAVAILABLE", "The bill tip record is unavailable.", 503);
  const billAmount = parsed.data.amountSatang;
  const tipAmount = parsed.data.tipSatang;
  if (billAmount > portion.amountSatang - portion.paidSatang || tipAmount > tip.amountSatang - tip.paidSatang) {
    return apiFailure(context, "CONFLICT", "The payment exceeds the remaining bill or tip balance.", 409);
  }
  const applied = billAmount + tipAmount;
  if (payment.method === "bank_transfer" && parsed.data.receivedAmountSatang !== applied) {
    return apiFailure(context, "INVALID_REQUEST", "A transfer must match the amount allocated to the bill and tip.", 422);
  }
  if (payment.method === "cash" && parsed.data.receivedAmountSatang < applied) {
    return apiFailure(context, "INVALID_REQUEST", "Cash received cannot be less than the amount allocated.", 422);
  }
  const changeSatang = payment.method === "cash" ? parsed.data.receivedAmountSatang - applied : 0;
  const now = new Date().toISOString();
  const receiptDate = bangkokDate(now).replaceAll("-", "");
  const [billSnapshot, receiptLines, settingsRow] = await Promise.all([
    access.db.prepare(`SELECT bill_reference AS reference, currency, subtotal_satang AS subtotalSatang,
        discount_satang AS discountSatang, total_satang AS totalSatang
      FROM bills WHERE id = ? AND is_synthetic = 1`).bind(payment.billId)
      .first<{ reference: string; currency: "THB"; subtotalSatang: number; discountSatang: number; totalSatang: number }>(),
    access.db.prepare(`SELECT line.item_name_snapshot AS name, line.locale, line.quantity,
        line.unit_price_satang AS unitPriceSatang, line.total_satang AS totalSatang,
        item.option_snapshot_json AS optionSnapshotJson
      FROM bill_lines line JOIN order_items item ON item.id = line.source_order_item_id
      WHERE line.bill_id = ? ORDER BY line.created_at, line.source_order_item_id LIMIT 201`)
      .bind(payment.billId).all<{ name: string; locale: "th-TH" | "en"; quantity: number; unitPriceSatang: number; totalSatang: number; optionSnapshotJson: string }>(),
    access.db.prepare(`SELECT value_json AS valueJson FROM settings_revisions
      WHERE setting_key = 'restaurant_profile' AND state = 'published' ORDER BY revision DESC LIMIT 1`)
      .first<{ valueJson: string }>(),
  ]);
  if (!billSnapshot || !receiptLines.results.length) {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "The bill snapshot is unavailable for a receipt.", 503);
  }
  if (receiptLines.results.length > 200) {
    return apiFailure(context, "PAYLOAD_TOO_LARGE", "This bill exceeds the supported complete receipt size; payment remains pending.", 413);
  }
  let publishedSettings: RestaurantSettings | null = null;
  if (settingsRow) {
    try {
      const parsed = RestaurantSettingsSchema.safeParse(JSON.parse(settingsRow.valueJson) as unknown);
      if (!parsed.success) return apiFailure(context, "SERVICE_UNAVAILABLE", "Published receipt settings are unavailable.", 503);
      publishedSettings = parsed.data;
    } catch {
      return apiFailure(context, "SERVICE_UNAVAILABLE", "Published receipt settings are unavailable.", 503);
    }
  }
  const snapshot = PaymentReceiptSnapshotSchema.parse({
    schemaVersion: 1,
    documentType: "ordinary_receipt",
    isTaxDocument: false,
    timezone: "Asia/Bangkok",
    issuer: receiptIssuerSnapshot(publishedSettings),
    bill: billSnapshot,
    lines: receiptLines.results.map(({ optionSnapshotJson, ...line }) => ({
      ...line,
      optionChoices: MenuOptionChoicesSchema.parse(JSON.parse(optionSnapshotJson)).map(({ id, nameTh, nameEn, addPriceSatang }) => ({
        id, name: line.locale === "th-TH" ? nameTh : nameEn, addPriceSatang,
      })),
    })),
    payment: {
      method: payment.method,
      billAmountSatang: billAmount,
      tipSatang: tipAmount,
      receivedAmountSatang: parsed.data.receivedAmountSatang,
      changeSatang,
      portionPosition: portion.position,
    },
  });
  const snapshotJson = JSON.stringify(snapshot);
  const snapshotSha256 = await digest(snapshotJson);
  const receiptId = crypto.randomUUID();
  try {
    const result = await access.db.batch([
      access.db.prepare(`UPDATE bill_payments SET status = 'verified', revision = revision + 1,
        received_amount_satang = ?, change_satang = ?, verified_by = ?, verified_at = ?
        WHERE id = ? AND status = 'pending' AND revision = ?`)
        .bind(parsed.data.receivedAmountSatang, changeSatang, access.actor.user.id, now, paymentId, parsed.data.expectedRevision),
      access.db.prepare(`INSERT INTO bill_payment_allocations (id, payment_id, portion_id, amount_satang, tip_satang, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), paymentId, parsed.data.portionId, billAmount, tipAmount, now),
      access.db.prepare(`INSERT INTO bill_receipt_reference_sequences (receipt_date, last_number) VALUES (?, 1)
        ON CONFLICT(receipt_date) DO UPDATE SET last_number = last_number + 1`).bind(receiptDate),
      access.db.prepare(`INSERT INTO bill_payment_receipts
        (id, payment_id, bill_id, receipt_date, receipt_reference, issued_at, snapshot_json,
         snapshot_sha256, issued_by, request_id, created_at)
        VALUES (?, ?, ?, ?, 'REC-' || ? || '-' || printf('%04d',
          (SELECT last_number FROM bill_receipt_reference_sequences WHERE receipt_date = ?)), ?, ?, ?, ?, ?, ?)`)
        .bind(receiptId, paymentId, payment.billId, receiptDate, receiptDate, receiptDate, now, snapshotJson,
          snapshotSha256, access.actor.user.id, context.get("requestId"), now),
    ]);
    if (result[0]?.meta.changes === 0) {
      return apiFailure(context, "CONFLICT", "The payment changed during verification. Reload the bill and try again.", 409);
    }
  } catch {
    return apiFailure(context, "CONFLICT", "The payment could not be allocated; reload the bill and verify the current balance.", 409);
  }
  const receipt = await access.db.prepare("SELECT receipt_reference AS receiptReference FROM bill_payment_receipts WHERE id = ?")
    .bind(receiptId).first<{ receiptReference: string }>();
  return context.json(BillPaymentResultSchema.parse({ paymentId, status: "verified", revision: payment.revision + 1,
    created: true, receiptReference: receipt?.receiptReference ?? null }));
});

function receiptIssuerSnapshot(settings: RestaurantSettings | null) {
  const receipt = settings?.paymentPolicy.receipt;
  return {
    displayNameTh: receipt?.displayNameTh ?? settings?.displayNameTh ?? null,
    displayNameEn: receipt?.displayNameEn ?? settings?.displayNameEn ?? null,
    addressTh: receipt?.addressTh ?? settings?.addressTh ?? null,
    addressEn: receipt?.addressEn ?? settings?.addressEn ?? null,
    paperWidthMm: receipt?.paperWidthMm ?? null,
  };
}

billingApi.post("/staff/payments/:paymentId/reject", async (context) => {
  const access = await authorize(context, "payments:verify", true);
  if (access instanceof Response) return access;
  const body = await readBoundedJsonBody(context.req.raw, 4096);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The rejection request is too large.", 413);
  const parsed = BillPaymentRejectInputSchema.safeParse(body.kind === "valid" ? body.value : null);
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Provide the current revision and a reason.", 422, fieldErrors(parsed.error));
  const paymentId = context.req.param("paymentId");
  const before = await access.db.prepare(`SELECT status, revision, rejection_reason AS reason, verified_by AS actorId
    FROM bill_payments WHERE id = ? AND bill_id IN (SELECT id FROM bills WHERE is_synthetic = 1)`)
    .bind(paymentId).first<{ status: string; revision: number; reason: string | null; actorId: string | null }>();
  if (!before) return apiFailure(context, "NOT_FOUND", "The local payment was not found.", 404);
  if (before.status === "rejected" && before.revision === parsed.data.expectedRevision + 1
    && before.reason === parsed.data.reason && before.actorId === access.actor.user.id) {
    return context.json(BillPaymentResultSchema.parse({ paymentId, status: "rejected", revision: before.revision, created: false }));
  }
  if (before.status !== "pending" || before.revision !== parsed.data.expectedRevision) {
    return apiFailure(context, "CONFLICT", "The payment changed. Reload before rejecting it.", 409);
  }
  const transitionedAt = new Date().toISOString();
  await access.db.prepare(`UPDATE bill_payments SET status = 'rejected', revision = revision + 1,
      verified_by = ?, verified_at = ?, rejection_reason = ?
    WHERE id = ? AND status = 'pending' AND revision = ? AND bill_id IN (SELECT id FROM bills WHERE is_synthetic = 1)
    `).bind(access.actor.user.id, transitionedAt, parsed.data.reason, paymentId, parsed.data.expectedRevision).run();
  const transitioned = await access.db.prepare(`SELECT status, revision, rejection_reason AS reason, verified_by AS actorId,
      verified_at AS verifiedAt FROM bill_payments WHERE id = ? AND bill_id IN (SELECT id FROM bills WHERE is_synthetic = 1)`)
    .bind(paymentId).first<{ status: string; revision: number; reason: string | null; actorId: string | null; verifiedAt: string | null }>();
  if (transitioned?.status !== "rejected" || transitioned.revision !== parsed.data.expectedRevision + 1
    || transitioned.reason !== parsed.data.reason || transitioned.actorId !== access.actor.user.id
    || transitioned.verifiedAt !== transitionedAt) {
    if (transitioned?.status === "rejected" && transitioned.revision === parsed.data.expectedRevision + 1
      && transitioned.reason === parsed.data.reason && transitioned.actorId === access.actor.user.id) {
      return context.json(BillPaymentResultSchema.parse({ paymentId, status: "rejected", revision: transitioned.revision, created: false }));
    }
    return apiFailure(context, "CONFLICT", "The payment changed. Reload before rejecting it.", 409);
  }
  return context.json(BillPaymentResultSchema.parse({ paymentId, status: "rejected", revision: transitioned.revision, created: true }));
});

async function authorize(context: RequestContext, capability: string, write = false) {
  context.header("Cache-Control", "no-store");
  if (!isLocalDevelopment(context) || !context.env.DB) return apiFailure(context, "NOT_FOUND", "The local billing workspace is unavailable.", 404);
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local staff workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot perform that billing operation.", 403);
  if (write && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return { db: context.env.DB, actor };
}

async function loadBillDetail(db: D1Database, billId: string, exposePaymentReference: boolean, exposeAdjustmentHistory: boolean, exposeRefundHistory: boolean) {
  const bill = await db.prepare(`SELECT bill.id, bill.session_id AS sessionId, bill.bill_reference AS reference, bill.status, bill.revision,
      bill.portion_revision AS portionRevision, bill.subtotal_satang AS subtotalSatang, bill.discount_satang AS discountSatang,
      bill.total_satang AS totalSatang, bill.currency, bill.is_synthetic AS synthetic, tip.revision AS tipRevision
    FROM bills bill JOIN bill_tips tip ON tip.bill_id = bill.id WHERE bill.id = ? AND bill.is_synthetic = 1`).bind(billId).first<BillRow>();
  if (!bill) return null;
  const [lines, portions, payments, totals] = await Promise.all([
    db.prepare(`SELECT line.source_order_item_id AS id, line.item_name_snapshot AS name, line.locale,
        line.preparation_station AS station, line.quantity, line.unit_price_satang AS unitPriceSatang,
        line.total_satang AS totalSatang, line.special_instructions AS specialInstructions, line.takeaway,
        line.source_status AS sourceStatus, item.option_snapshot_json AS optionSnapshotJson,
        order_row.private_event_id AS privateEventId
      FROM bill_lines line JOIN order_items item ON item.id = line.source_order_item_id
      JOIN orders order_row ON order_row.id = item.order_id
      WHERE line.bill_id = ? ORDER BY line.created_at, line.source_order_item_id LIMIT 200`).bind(billId).all<BillLineRow>(),
    db.prepare(`SELECT portion.id, portion.position, portion.amount_satang AS amountSatang,
        portion.private_event_id AS privateEventId,
        COALESCE(SUM(CASE WHEN payment.status = 'verified' THEN allocation.amount_satang ELSE 0 END), 0)
          - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.portion_id = portion.id), 0)
          - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.portion_id = portion.id), 0) AS paidSatang
      FROM bills bill JOIN bill_portion_sets set_row ON set_row.bill_id = bill.id AND set_row.revision = bill.portion_revision
      JOIN bill_portions portion ON portion.portion_set_id = set_row.id
      LEFT JOIN bill_payment_allocations allocation ON allocation.portion_id = portion.id
      LEFT JOIN bill_payments payment ON payment.id = allocation.payment_id
      WHERE bill.id = ? GROUP BY portion.id ORDER BY portion.position`).bind(billId).all<BillPortionRow>(),
    db.prepare(`SELECT payment.id, payment.method, payment.status, payment.revision,
        payment.claimed_amount_satang AS claimedAmountSatang,
        payment.transaction_reference AS transactionReference,
        payment.received_amount_satang AS receivedAmountSatang, payment.change_satang AS changeSatang,
        payment.private_event_deposit_id AS privateEventDepositId,
        deposit.private_event_id AS privateEventId,
        deposit.received_amount_satang AS depositReceivedAmountSatang, deposit.change_satang AS depositChangeSatang,
        payment.created_at AS createdAt, payment.rejection_reason AS rejectionReason,
        receipt.receipt_reference AS receiptReference,
        EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id) AS verificationReversed
      FROM bill_payments payment LEFT JOIN bill_payment_receipts receipt ON receipt.payment_id = payment.id
      LEFT JOIN private_event_deposits deposit ON deposit.id = payment.private_event_deposit_id
      WHERE payment.bill_id = ? ORDER BY payment.created_at DESC LIMIT 100`).bind(billId).all<BillPaymentRow>(),
    db.prepare(`SELECT
        COALESCE((SELECT SUM(allocation.amount_satang) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id
          WHERE payment.bill_id = ? AND payment.status = 'verified'), 0)
        - COALESCE((SELECT SUM(refund.amount_satang) FROM bill_refunds refund WHERE refund.bill_id = ?), 0)
        - COALESCE((SELECT SUM(reversal.amount_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = ?), 0) AS paidSatang,
        COALESCE((SELECT SUM(allocation.tip_satang) FROM bill_payment_allocations allocation
          JOIN bill_payments payment ON payment.id = allocation.payment_id
          WHERE payment.bill_id = ? AND payment.status = 'verified'), 0)
        - COALESCE((SELECT SUM(refund.tip_satang) FROM bill_refunds refund WHERE refund.bill_id = ?), 0)
        - COALESCE((SELECT SUM(reversal.tip_satang) FROM bill_payment_reversals reversal WHERE reversal.bill_id = ?), 0) AS tipPaidSatang`)
      .bind(billId, billId, billId, billId, billId, billId).first<BillTotalsRow>(),
  ]);
  const paidSatang = Number(totals?.paidSatang ?? 0);
  const tipPaidSatang = Number(totals?.tipPaidSatang ?? 0);
  const tip = await db.prepare("SELECT amount_satang AS amountSatang FROM bill_tips WHERE bill_id = ?").bind(billId).first<{ amountSatang: number }>();
  const adjustments = exposeAdjustmentHistory
    ? await db.prepare(`SELECT id, adjustment_type AS type, amount_satang AS amountSatang, reason,
        actor_id AS actorId, created_at AS createdAt, bill_revision_before AS billRevisionBefore,
        bill_revision_after AS billRevisionAfter, total_before_satang AS totalBeforeSatang,
        total_after_satang AS totalAfterSatang
      FROM bill_adjustments WHERE bill_id = ? ORDER BY created_at, id LIMIT 50`).bind(billId).all<BillAdjustmentRow>()
    : { results: [] as BillAdjustmentRow[] };
  const refunds = exposeRefundHistory
    ? await db.prepare(`SELECT id, payment_id AS paymentId, amount_satang AS amountSatang, tip_satang AS tipSatang,
        method, transaction_reference AS transactionReference, reason, actor_id AS actorId, created_at AS createdAt,
        bill_revision_before AS billRevisionBefore, bill_revision_after AS billRevisionAfter,
        status_before AS statusBefore, status_after AS statusAfter
      FROM bill_refunds WHERE bill_id = ? ORDER BY created_at, id LIMIT 100`).bind(billId).all<BillRefundDetailRow>()
    : { results: [] as BillRefundDetailRow[] };
  const paymentVerificationReversals = exposeRefundHistory
    ? await db.prepare(`SELECT id, payment_id AS paymentId, amount_satang AS amountSatang, tip_satang AS tipSatang,
        reason, actor_id AS actorId, created_at AS createdAt,
        bill_revision_before AS billRevisionBefore, bill_revision_after AS billRevisionAfter,
        status_before AS statusBefore, status_after AS statusAfter
      FROM bill_payment_reversals WHERE bill_id = ? ORDER BY created_at, id LIMIT 100`).bind(billId).all<BillPaymentVerificationReversalRow>()
    : { results: [] as BillPaymentVerificationReversalRow[] };
  return {
    bill: { ...bill, synthetic: Boolean(bill.synthetic), tipRevision: Number(bill.tipRevision), paidSatang,
      outstandingSatang: Math.max(0, bill.totalSatang - paidSatang), tipSatang: Number(tip?.amountSatang ?? 0), tipPaidSatang },
    lines: lines.results.map(({ optionSnapshotJson, ...line }) => ({ ...line, takeaway: Boolean(line.takeaway),
      optionChoices: MenuOptionChoicesSchema.parse(JSON.parse(optionSnapshotJson)).map(({ id, nameTh, nameEn, addPriceSatang }) => ({
        id, name: line.locale === "th-TH" ? nameTh : nameEn, addPriceSatang,
      })) })),
    portions: portions.results.map((portion) => ({ ...portion, paidSatang: Number(portion.paidSatang),
      outstandingSatang: Math.max(0, portion.amountSatang - Number(portion.paidSatang)) })),
    payments: payments.results.map((payment) => ({ ...payment, verificationReversed: Boolean(payment.verificationReversed),
      transactionReference: exposePaymentReference ? payment.transactionReference : null })),
    adjustments: adjustments.results,
    refunds: refunds.results.map((refund) => ({ ...refund,
      transactionReference: exposeRefundHistory ? refund.transactionReference : null })),
    paymentVerificationReversals: paymentVerificationReversals.results,
  };
}

function bangkokDate(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function fieldErrors(error: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  return Object.fromEntries(error.issues.map((issue) => [issue.path.join(".") || "body", [issue.message]]));
}

type SessionBillingRow = { id: string; sessionRevision: number; partySize: number; billId: string | null; reference: string | null; status: "outstanding" | "partially_paid" | "settled" | null; revision: number | null; totalSatang: number | null; paidSatang: number };
type ExistingBillRequestRow = {
  billId: string; reference: string; status: string; revision: number; portionRevision: number;
  subtotalSatang: number; discountSatang: number; totalSatang: number;
};
type BillReopenRow = {
  id: string; billId: string; status: "opening" | "open" | "closed"; billRevision: number;
  sessionRevision: number; closedBillRevision: number | null; requestHash: string;
};
type BillAmendmentResultRow = { requestHash: string; revision: number; portionRevision: number; totalSatang: number };
type SessionTableRow = { sessionId: string; displayId: string; zoneName: string; status: "available" | "reserved" | "occupied" | "paying" | "paid" | "needs_cleaning" | "cleaning" | "unavailable" };
type BillSplitRow = { id: string; revision: number; portionRevision: number; discountSatang: number; totalSatang: number; status: string };
type BillLineForSplit = { id: string; quantity: number; unitPriceSatang: number; totalSatang: number; privateEventId: string | null };
type BillRow = { id: string; sessionId: string; reference: string; status: "outstanding" | "partially_paid" | "settled"; revision: number; portionRevision: number; subtotalSatang: number; discountSatang: number; totalSatang: number; currency: "THB"; synthetic: number; tipRevision: number };
type BillLineRow = { id: string; name: string; locale: "th-TH" | "en"; station: "food" | "beverage"; quantity: number; unitPriceSatang: number; totalSatang: number; specialInstructions: string; takeaway: number; sourceStatus: string; optionSnapshotJson: string; privateEventId: string | null };
type BillPortionRow = { id: string; position: number; amountSatang: number; paidSatang: number; privateEventId: string | null };
type BillPaymentRow = { id: string; method: "cash" | "bank_transfer"; status: "pending" | "verified" | "rejected"; revision: number; claimedAmountSatang: number; transactionReference: string | null; receivedAmountSatang: number | null; changeSatang: number; privateEventDepositId: string | null; privateEventId: string | null; depositReceivedAmountSatang: number | null; depositChangeSatang: number | null; createdAt: string; rejectionReason: string | null; receiptReference: string | null; verificationReversed: number | boolean };
type BillTotalsRow = { paidSatang: number; tipPaidSatang: number };
type PaymentResultRow = { paymentId: string; status: "pending" | "verified" | "rejected"; revision: number; requestHash: string };
type PaymentForVerification = { id: string; billId: string; method: "cash" | "bank_transfer"; status: "pending" | "verified" | "rejected"; revision: number; billStatus: string; privateEventDepositId: string | null };
type PaymentReceiptRow = { id: string; receiptReference: string; issuedAt: string; snapshotJson: string; snapshotSha256: string };
type BillDiscountRow = { adjustmentId: string; requestHash: string; amountSatang: number; revision: number; portionRevision: number; discountSatang: number; totalSatang: number };
type BillDiscountStateRow = { revision: number; portionRevision: number; discountSatang: number; totalSatang: number };
type BillAdjustmentRow = { id: string; type: "discount"; amountSatang: number; reason: string; actorId: string; createdAt: string; billRevisionBefore: number; billRevisionAfter: number; totalBeforeSatang: number; totalAfterSatang: number };
type BillRefundDetailRow = { id: string; paymentId: string; amountSatang: number; tipSatang: number; method: "cash" | "bank_transfer"; transactionReference: string | null; reason: string; actorId: string; createdAt: string; billRevisionBefore: number; billRevisionAfter: number; statusBefore: "partially_paid" | "settled"; statusAfter: "outstanding" | "partially_paid" | "settled" };
type BillRefundResultRow = { refundId: string; requestHash: string; status: "outstanding" | "partially_paid" | "settled"; revision: number };
type BillPaymentVerificationReversalResultRow = { reversalId: string; requestHash: string; status: "outstanding" | "partially_paid" | "settled"; revision: number };
type BillPaymentVerificationReversalSourceRow = {
  status: "outstanding" | "partially_paid" | "settled"; revision: number; portionRevision: number; totalSatang: number; tipTotalSatang: number;
  sessionStatus: string; paymentStatus: string; privateEventDepositId: string | null; allocationId: string; portionId: string;
  allocationAmountSatang: number; allocationTipSatang: number; paidSatang: number; tipPaidSatang: number;
  hasOpenServiceDay: number | boolean; recovered: number | boolean; alreadyReversed: number | boolean; hasRefund: number | boolean;
};
type BillRefundSourceRow = {
  status: "outstanding" | "partially_paid" | "settled"; revision: number; portionRevision: number; totalSatang: number; tipTotalSatang: number;
  sessionStatus: string; paymentStatus: string; allocationId: string; portionId: string; allocationAmountSatang: number; allocationTipSatang: number;
  allocationRefundedSatang: number; allocationTipRefundedSatang: number; paidSatang: number; tipPaidSatang: number;
  paymentVerificationReversed: number | boolean;
};
type BillPaymentVerificationReversalRow = {
  id: string; paymentId: string; amountSatang: number; tipSatang: number; reason: string; actorId: string; createdAt: string;
  billRevisionBefore: number; billRevisionAfter: number; statusBefore: "outstanding" | "partially_paid" | "settled";
  statusAfter: "outstanding" | "partially_paid" | "settled";
};
