import { Hono } from "hono";
import { AdminReportQuerySchema, AdminReportSchema, PreparedWeeklySettlementReportSchema,
  type AdminReport, type AdminReportQuery } from "../../packages/contracts/src";
import { analyticsPeriod } from "../marketing/analytics-period";
import { apiFailure, getActor, getProtectedActor, hasCapability, type RequestEnvironment } from "./auth";

type Basis = "actual" | "synthetic";
type EventRow = { day: string; synthetic: number; eventRecords: number; pageViews: number; menuViews: number };
type ReservationRow = { day: string; synthetic: number; reservationRequests: number; confirmedRequests: number; arrivedReservations: number; requestedPartySize: number; arrivedPartySizeBooked: number };
type RedemptionRow = { day: string; synthetic: number; redemptions: number };
type FeedbackRow = { day: string; synthetic: number; reviewedFeedback: number; ratingTotal: number };
type FinancialRow = { day: string; valueBasis: Basis; revenueSatang: number | null; transactions: number | null; guests: number | null;
  marketingCostSatang: number | null; sourceType: "pos" | "accounting" | "bank" | "manual" | "other";
  verificationState: "verified" | "estimated" | "unverified"; revision: number };
type CampaignRow = { campaignSlug: string; synthetic: number; linkOpens: number; qrOpens: number;
  reservationRequests: number; confirmedRequests: number; arrivedReservations: number; redemptions: number };
type SettlementTotals = {
  serviceDays: number; settledRevenueSatang: number; cashReceivedSatang: number; cashChangeSatang: number;
  cashSettledSatang: number; bankTransferSettledSatang: number; tipSatang: number; refundSatang: number;
  refundedTipSatang: number; discountSatang: number; depositSettledSatang: number; depositHeldSatang: number;
  verifiedPayments: number; cancelledOrders: number;
  replacedOrders: number; recoveredPayments: number;
};
type ReportRow = AdminReport["rows"][number];
type MutableDaily = Omit<ReportRow, "averageFeedbackRating"> & { averageFeedbackRating: number | null; ratingTotal: number };

export const adminReportsApi = new Hono<RequestEnvironment>();

adminReportsApi.get("/admin/reports", async (context) => {
  context.header("Cache-Control", "no-store");
  const actualSettlement = context.req.query("type") === "settlement" && context.req.query("basis") === "actual";
  const protectedActual = actualSettlement && context.env.APP_ENV !== "development";
  const actualServiceDaysEnabled = String((context.env as Env & { PROTECTED_SERVICE_DAYS_ENABLED?: string }).PROTECTED_SERVICE_DAYS_ENABLED) === "true";
  const actorResult = protectedActual
    ? await getProtectedActor(context,
      String((context.env as Env & { PROTECTED_ACTUAL_REPORTING_ENABLED?: string }).PROTECTED_ACTUAL_REPORTING_ENABLED) === "true"
        && actualServiceDaysEnabled,
      "analytics:read")
    : await getActor(context);
  if (actorResult instanceof Response) return actorResult;
  const actor = actorResult;
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to generate reports.", 401);
  if (!hasCapability(actor, "analytics:read")) return apiFailure(context, "FORBIDDEN", "This account cannot generate aggregate reports.", 403);
  const parsed = AdminReportQuerySchema.safeParse({
    from: context.req.query("from"), to: context.req.query("to"), type: context.req.query("type"),
    basis: context.req.query("basis"), comparison: context.req.query("comparison"), format: context.req.query("format"),
  });
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid report period (daily and detailed reports up to 93 days, weekly/monthly/settlement up to 366 days, or quarterly/yearly up to 10 years).", 400);
  const query = parsed.data;
  const canReadFinancials = hasCapability(actor, "metrics:read");
  if ((query.type === "financial" || query.type === "settlement") && !canReadFinancials) return apiFailure(context, "FORBIDDEN", "This account cannot export financial records.", 403);
  if (query.type === "feedback" && !hasCapability(actor, "feedback:aggregate")) return apiFailure(context, "FORBIDDEN", "This account cannot view feedback aggregates.", 403);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Reports are temporarily unavailable.", 503);

  try {
    const window = analyticsPeriod(query.from, query.to);
    const result = query.type === "campaign"
      ? await campaignReport(context.env.DB, query, window.endUtc)
      : query.type === "settlement"
        ? query.basis === "actual"
          ? await actualServiceDaySettlementReport(context.env.DB, query)
          : await settlementReport(context.env.DB, query, window.startUtc, window.endUtc, "synthetic")
        : await dailyReport(context.env.DB, query, window.startUtc, window.endUtc, canReadFinancials);
    const comparisonRange = query.comparison === "previous_period" ? previousCalendarRange(query.from, query.to) : null;
    const comparisonResult = comparisonRange
      ? await dailyReport(context.env.DB, { ...query, ...comparisonRange, comparison: "none" },
        analyticsPeriod(comparisonRange.from, comparisonRange.to).startUtc,
        analyticsPeriod(comparisonRange.from, comparisonRange.to).endUtc, canReadFinancials)
      : null;
    const response = AdminReportSchema.parse({
      reportVersion: "0.1.0", type: query.type,
      period: { from: query.from, to: query.to, timeZone: "Asia/Bangkok", granularity: reportGranularity(query.type) },
      basis: query.type === "settlement" && query.basis === "both" ? "synthetic" : query.basis,
      generatedAt: new Date().toISOString(), definitions: [
        ...reportDefinitions(query.type, query.type === "settlement" ? query.basis === "actual" ? "actual" : "synthetic" : undefined),
        ...(isCalendarGranularity(query.type) || query.type === "financial" ? ["Financial totals include only recorded values; partial coverage is not a full-period total. Actual values require approved verified revisions; estimates are excluded from actual totals. No causal effect can be inferred from the comparison."] : []),
        ...(comparisonRange ? ["Previous period has the same inclusive number of Bangkok calendar days and ends the day before this period. Missing values remain unknown (null), not zero."] : []),
      ],
      rows: result.rows, ...(comparisonRange && comparisonResult ? { comparison: { ...comparisonRange, rows: comparisonResult.rows } } : {}),
      truncated: result.truncated,
    });
    if (query.format === "csv") {
      const filename = `nonna-${query.type}-${query.from}-${query.to}.csv`;
      return context.body(toCsv(response), 200, {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      });
    }
    return context.json(response);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Reports are temporarily unavailable.", 503);
  }
});

adminReportsApi.get("/admin/reports/prepared-weekly", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to view prepared reports.", 401);
  if (!hasCapability(actor, "analytics:read") || !hasCapability(actor, "metrics:read")) {
    return apiFailure(context, "FORBIDDEN", "This account cannot view prepared settlement reports.", 403);
  }
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Reports are temporarily unavailable.", 503);

  try {
    const row = await context.env.DB.prepare(`SELECT week_start_date AS weekStartDate, week_end_date AS weekEndDate,
      prepared_at AS preparedAt, scheduled_time AS scheduledTime, cron_expression AS cronExpression, report_json AS reportJson
      FROM weekly_settlement_report_snapshots ORDER BY week_start_date DESC LIMIT 1`).first<{
        weekStartDate: string; weekEndDate: string; preparedAt: string; scheduledTime: string;
        cronExpression: string; reportJson: string;
      }>();
    if (!row) return apiFailure(context, "NOT_FOUND", "No weekly settlement report has been prepared.", 404);
    const snapshot = PreparedWeeklySettlementReportSchema.parse({
      weekStartDate: row.weekStartDate,
      weekEndDate: row.weekEndDate,
      preparedAt: row.preparedAt,
      scheduledTime: row.scheduledTime,
      cronExpression: row.cronExpression,
      report: JSON.parse(row.reportJson) as unknown,
    });
    return context.json(snapshot);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Reports are temporarily unavailable.", 503);
  }
});

export async function buildWeeklySettlementReport(
  db: D1Database,
  weekStartDate: string,
  weekEndDate: string,
  generatedAt = new Date().toISOString(),
): Promise<AdminReport> {
  const query = AdminReportQuerySchema.parse({
    from: weekStartDate, to: weekEndDate, type: "settlement", basis: "synthetic", format: "json",
  });
  const window = analyticsPeriod(weekStartDate, weekEndDate);
  const result = await settlementReport(db, query, window.startUtc, window.endUtc);
  return AdminReportSchema.parse({
    reportVersion: "0.1.0", type: "settlement",
    period: { from: weekStartDate, to: weekEndDate, timeZone: "Asia/Bangkok", granularity: "weekly" },
    basis: "synthetic", generatedAt, definitions: reportDefinitions("settlement"),
    rows: result.rows, truncated: result.truncated,
  });
}

async function dailyReport(db: D1Database, query: AdminReportQuery, startUtc: string, endUtc: string, canReadFinancials: boolean) {
  const financialQuery = canReadFinancials ? db.prepare(`SELECT metric.business_date AS day, revision.value_basis AS valueBasis,
    revision.revenue_satang AS revenueSatang, revision.transactions, revision.guests,
    revision.ad_cost_satang AS marketingCostSatang, revision.source_type AS sourceType,
    revision.verification_state AS verificationState, revision.revision
    FROM daily_metrics metric JOIN daily_metric_revisions revision
      ON revision.daily_metric_id = metric.id AND revision.revision = metric.approved_revision
    WHERE metric.business_date >= ? AND metric.business_date <= ? AND revision.approval_state = 'approved'
      AND (revision.value_basis = 'synthetic' OR (revision.value_basis = 'actual' AND revision.verification_state = 'verified'))`)
    .bind(query.from, query.to).all<FinancialRow>() : Promise.resolve({ results: [] as FinancialRow[] });

  const [events, reservations, redemptions, feedback, financials] = await Promise.all([
    db.prepare(`SELECT date(received_at, '+7 hours') AS day, is_synthetic AS synthetic, COUNT(*) AS eventRecords,
      SUM(CASE WHEN event_name = 'page_view' THEN 1 ELSE 0 END) AS pageViews,
      SUM(CASE WHEN event_name = 'menu_view' THEN 1 ELSE 0 END) AS menuViews
      FROM analytics_events WHERE received_at >= ? AND received_at < ? GROUP BY day, is_synthetic`)
      .bind(startUtc, endUtc).all<EventRow>(),
    db.prepare(`SELECT date(request.created_at, '+7 hours') AS day, request.is_synthetic AS synthetic,
      COUNT(*) AS reservationRequests, SUM(request.party_size) AS requestedPartySize,
      SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events event WHERE event.reservation_id = request.id
        AND event.next_state = 'confirmed' AND event.occurred_at < ?) THEN 1 ELSE 0 END) AS confirmedRequests,
      SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events event WHERE event.reservation_id = request.id
        AND event.next_state = 'arrived' AND event.occurred_at < ?) THEN 1 ELSE 0 END) AS arrivedReservations,
      SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events event WHERE event.reservation_id = request.id
        AND event.next_state = 'arrived' AND event.occurred_at < ?) THEN request.party_size ELSE 0 END) AS arrivedPartySizeBooked
      FROM reservation_requests request WHERE request.created_at >= ? AND request.created_at < ? GROUP BY day, request.is_synthetic`)
      .bind(endUtc, endUtc, endUtc, startUtc, endUtc).all<ReservationRow>(),
    db.prepare(`SELECT date(redemption.redeemed_at, '+7 hours') AS day, campaign.is_synthetic AS synthetic, COUNT(*) AS redemptions
      FROM redemptions redemption JOIN vouchers voucher ON voucher.id = redemption.voucher_id
      JOIN campaigns campaign ON campaign.id = voucher.campaign_id
      WHERE redemption.redeemed_at >= ? AND redemption.redeemed_at < ? GROUP BY day, campaign.is_synthetic`)
      .bind(startUtc, endUtc).all<RedemptionRow>(),
    db.prepare(`SELECT date(created_at, '+7 hours') AS day, is_synthetic AS synthetic, COUNT(*) AS reviewedFeedback,
      SUM(overall_rating) AS ratingTotal FROM customer_feedback
      WHERE moderation_state = 'reviewed' AND created_at >= ? AND created_at < ? GROUP BY day, is_synthetic`)
      .bind(startUtc, endUtc).all<FeedbackRow>(),
    financialQuery,
  ]);

  const dates = businessDates(query.from, query.to);
  const daily = new Map<string, MutableDaily>();
  for (const date of dates) for (const basis of ["actual", "synthetic"] as const) daily.set(key(date, basis), emptyDaily(date, basis));
  for (const row of events.results) {
    const target = daily.get(key(row.day, row.synthetic ? "synthetic" : "actual"));
    if (!target) continue;
    target.eventRecords = number(row.eventRecords);
    target.pageViews = number(row.pageViews);
    target.menuViews = number(row.menuViews);
  }
  for (const row of reservations.results) {
    const target = daily.get(key(row.day, row.synthetic ? "synthetic" : "actual"));
    if (!target) continue;
    target.reservationRequests = number(row.reservationRequests);
    target.requestedPartySize = number(row.requestedPartySize);
    target.confirmedRequests = number(row.confirmedRequests);
    target.arrivedReservations = number(row.arrivedReservations);
    target.arrivedPartySizeBooked = number(row.arrivedPartySizeBooked);
  }
  for (const row of redemptions.results) {
    const target = daily.get(key(row.day, row.synthetic ? "synthetic" : "actual"));
    if (target) target.redemptions = number(row.redemptions);
  }
  for (const row of feedback.results) {
    const target = daily.get(key(row.day, row.synthetic ? "synthetic" : "actual"));
    if (!target) continue;
    target.reviewedFeedback = number(row.reviewedFeedback);
    target.ratingTotal = number(row.ratingTotal);
    target.averageFeedbackRating = target.reviewedFeedback ? target.ratingTotal / target.reviewedFeedback : null;
  }
  for (const row of financials.results) {
    const target = daily.get(key(row.day, row.valueBasis));
    if (!target) continue;
    target.recordDays = 1; target.revisionCount = 1;
    setFinancialValue(target, "revenueSatang", row.revenueSatang, "revenueDays");
    setFinancialValue(target, "transactions", row.transactions, "transactionDays");
    setFinancialValue(target, "guests", row.guests, "guestDays");
    setFinancialValue(target, "marketingCostSatang", row.marketingCostSatang, "marketingCostDays");
    target.sourceTypes = [row.sourceType];
    target.verificationStates = [row.verificationState];
  }

  const filtered = [...daily.values()].filter((row) => query.basis === "both" || row.basis === query.basis);
  const grouped = aggregate(filtered, isCalendarGranularity(query.type) ? query.type : "daily", query.from, query.to);
  return { rows: grouped.map((row) => projectRow(row, query.type, canReadFinancials)), truncated: false };
}

async function settlementReport(db: D1Database, query: AdminReportQuery, startUtc: string, endUtc: string,
  basis: "actual" | "synthetic" = query.basis === "actual" ? "actual" : "synthetic") {
  const synthetic = basis === "synthetic" ? 1 : 0;
  const [days, payments, deposits, refunds, discounts, orderChanges, recoveries] = await Promise.all([
    db.prepare("SELECT business_date AS day FROM service_days WHERE is_synthetic = ? AND business_date >= ? AND business_date <= ? ORDER BY business_date")
      .bind(synthetic, query.from, query.to).all<{ day: string }>(),
    db.prepare(`SELECT day.business_date AS day, COUNT(DISTINCT payment.id) AS verifiedPayments,
      SUM(CASE WHEN payment.method = 'cash' AND payment.private_event_deposit_id IS NULL THEN payment.received_amount_satang ELSE 0 END) AS cashReceivedSatang,
      SUM(CASE WHEN payment.method = 'cash' AND payment.private_event_deposit_id IS NULL THEN payment.change_satang ELSE 0 END) AS cashChangeSatang,
      SUM(allocation.settledSatang) AS settledRevenueSatang,
      SUM(CASE WHEN payment.private_event_deposit_id IS NOT NULL THEN allocation.settledSatang ELSE 0 END) AS depositSettledSatang,
      SUM(CASE WHEN payment.method = 'cash' THEN allocation.settledSatang ELSE 0 END) AS cashSettledSatang,
      SUM(CASE WHEN payment.method = 'bank_transfer' THEN allocation.settledSatang ELSE 0 END) AS bankTransferSettledSatang,
      SUM(allocation.tipSatang) AS tipSatang
      FROM service_day_attributions attribution
      JOIN service_days day ON day.id = attribution.service_day_id AND day.is_synthetic = ?
      JOIN bill_payments payment ON payment.id = attribution.entity_id AND payment.status = 'verified'
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = ?
      JOIN (SELECT payment_id, SUM(amount_satang) AS settledSatang, SUM(tip_satang) AS tipSatang
        FROM bill_payment_allocations GROUP BY payment_id) allocation ON allocation.payment_id = payment.id
      WHERE attribution.is_synthetic = ? AND attribution.event_type = 'payment.verified'
        AND NOT EXISTS (SELECT 1 FROM bill_payment_reversals reversal WHERE reversal.payment_id = payment.id)
        AND day.business_date >= ? AND day.business_date <= ?
      GROUP BY day.business_date ORDER BY day.business_date`)
      .bind(synthetic, synthetic, synthetic, query.from, query.to).all<Record<string, string | number | null>>(),
    db.prepare(`SELECT day.business_date AS day,
      SUM(CASE WHEN deposit.method = 'cash' THEN deposit.received_amount_satang ELSE 0 END) AS cashReceivedSatang,
      SUM(CASE WHEN deposit.method = 'cash' THEN deposit.change_satang ELSE 0 END) AS cashChangeSatang,
      SUM(CASE WHEN deposit.status IN ('verified_held', 'owner_review') THEN deposit.amount_satang ELSE 0 END) AS depositHeldSatang
      FROM private_event_deposits deposit JOIN service_days day
        ON day.id = deposit.received_service_day_id AND day.is_synthetic = ?
      WHERE deposit.is_synthetic = ? AND day.business_date >= ? AND day.business_date <= ?
        AND deposit.status IN ('verified_held', 'owner_review', 'applied')
      GROUP BY day.business_date ORDER BY day.business_date`)
      .bind(synthetic, synthetic, query.from, query.to).all<Record<string, string | number | null>>(),
    db.prepare(`SELECT day.business_date AS day, SUM(refund.amount_satang) AS refundSatang,
        SUM(refund.tip_satang) AS refundedTipSatang
      FROM service_day_refund_attributions attribution
      JOIN service_days day ON day.id = attribution.service_day_id AND day.is_synthetic = ?
      JOIN bill_refunds refund ON refund.id = attribution.refund_id
      JOIN bills bill ON bill.id = refund.bill_id AND bill.is_synthetic = ?
      WHERE day.business_date >= ? AND day.business_date <= ? GROUP BY day.business_date`)
      .bind(synthetic, synthetic, query.from, query.to).all<Record<string, string | number | null>>(),
    db.prepare(`SELECT date(adjustment.created_at, '+7 hours') AS day, SUM(adjustment.amount_satang) AS discountSatang
      FROM bill_adjustments adjustment JOIN bills bill ON bill.id = adjustment.bill_id AND bill.is_synthetic = ?
      WHERE adjustment.created_at >= ? AND adjustment.created_at < ? GROUP BY day`)
      .bind(synthetic, startUtc, endUtc).all<Record<string, string | number | null>>(),
    db.prepare(`SELECT date(change.created_at, '+7 hours') AS day,
        COUNT(DISTINCT CASE WHEN change.action = 'customer_cancel' THEN change.source_order_id END) AS cancelledOrders,
        COUNT(DISTINCT CASE WHEN change.action = 'customer_edit' THEN change.source_order_id END) AS replacedOrders
      FROM order_change_history change JOIN orders source ON source.id = change.source_order_id AND source.is_synthetic = ?
      WHERE change.created_at >= ? AND change.created_at < ? GROUP BY day`)
      .bind(synthetic, startUtc, endUtc).all<Record<string, string | number | null>>(),
    db.prepare(`SELECT day.business_date AS day, COUNT(DISTINCT recovery.payment_id) AS recoveredPayments
      FROM service_day_recoveries recovery JOIN service_days day ON day.id = recovery.service_day_id AND day.is_synthetic = ?
      JOIN bill_payments payment ON payment.id = recovery.payment_id
      JOIN bills bill ON bill.id = payment.bill_id AND bill.is_synthetic = ?
      WHERE day.business_date >= ? AND day.business_date <= ? GROUP BY day.business_date`)
      .bind(synthetic, synthetic, query.from, query.to).all<Record<string, string | number | null>>(),
  ]);

  const daily = new Map<string, SettlementTotals>();
  for (const row of days.results) daily.set(row.day, emptySettlementTotals(1));
  for (const row of payments.results) {
    const target = settlementDay(daily, String(row.day));
    target.verifiedPayments = safeInteger(row.verifiedPayments);
    target.cashReceivedSatang = safeInteger(row.cashReceivedSatang);
    target.cashChangeSatang = safeInteger(row.cashChangeSatang);
    target.settledRevenueSatang = safeInteger(row.settledRevenueSatang);
    target.depositSettledSatang = safeInteger(row.depositSettledSatang);
    target.cashSettledSatang = safeInteger(row.cashSettledSatang);
    target.bankTransferSettledSatang = safeInteger(row.bankTransferSettledSatang);
    target.tipSatang = safeInteger(row.tipSatang);
  }
  for (const row of deposits.results) {
    const target = settlementDay(daily, String(row.day));
    target.cashReceivedSatang = addSafe(target.cashReceivedSatang, safeInteger(row.cashReceivedSatang));
    target.cashChangeSatang = addSafe(target.cashChangeSatang, safeInteger(row.cashChangeSatang));
    target.depositHeldSatang = safeInteger(row.depositHeldSatang);
  }
  for (const row of refunds.results) {
    const target = settlementDay(daily, String(row.day));
    target.refundSatang = safeInteger(row.refundSatang);
    target.refundedTipSatang = safeInteger(row.refundedTipSatang);
  }
  for (const row of discounts.results) settlementDay(daily, String(row.day)).discountSatang = safeInteger(row.discountSatang);
  for (const row of orderChanges.results) {
    const target = settlementDay(daily, String(row.day));
    target.cancelledOrders = safeInteger(row.cancelledOrders);
    target.replacedOrders = safeInteger(row.replacedOrders);
  }
  for (const row of recoveries.results) settlementDay(daily, String(row.day)).recoveredPayments = safeInteger(row.recoveredPayments);

  const expectedDays = new Map<string, number>();
  for (const day of businessDates(query.from, query.to)) {
    const period = bucket(day, "weekly", query.from, query.to).label;
    expectedDays.set(period, (expectedDays.get(period) ?? 0) + 1);
  }
  const weekly = new Map<string, SettlementTotals>();
  for (const [day, row] of daily) {
    const period = bucket(day, "weekly", query.from, query.to).label;
    const target = weekly.get(period) ?? emptySettlementTotals(0);
    target.serviceDays += row.serviceDays;
    for (const field of settlementMoneyFields) target[field] = addSafe(target[field], row[field]);
    for (const field of settlementCountFields) target[field] = addSafe(target[field], row[field]);
    weekly.set(period, target);
  }
  return {
    rows: [...weekly].map(([period, values]) => ({
      ...projectRow(emptyDaily(period, basis), "settlement", true),
      expectedDays: expectedDays.get(period) ?? 0,
      recordDays: values.serviceDays,
      settledRevenueSatang: values.settledRevenueSatang,
      cashReceivedSatang: values.cashReceivedSatang,
      cashChangeSatang: values.cashChangeSatang,
      cashSettledSatang: values.cashSettledSatang,
      bankTransferSettledSatang: values.bankTransferSettledSatang,
      tipSatang: values.tipSatang,
      refundSatang: values.refundSatang,
      refundedTipSatang: values.refundedTipSatang,
      discountSatang: values.discountSatang,
      depositSettledSatang: values.depositSettledSatang,
      depositHeldSatang: values.depositHeldSatang,
      verifiedPayments: values.verifiedPayments,
      cancelledOrders: values.cancelledOrders,
      replacedOrders: values.replacedOrders,
      recoveredPayments: values.recoveredPayments,
    })),
    truncated: false,
  };
}

const settlementMoneyFields = ["settledRevenueSatang", "cashReceivedSatang", "cashChangeSatang", "cashSettledSatang",
  "bankTransferSettledSatang", "tipSatang", "refundSatang", "refundedTipSatang", "discountSatang",
  "depositSettledSatang", "depositHeldSatang"] as const;
const settlementCountFields = ["verifiedPayments", "cancelledOrders", "replacedOrders", "recoveredPayments"] as const;

function emptySettlementTotals(serviceDays: number): SettlementTotals {
  return { serviceDays, settledRevenueSatang: 0, cashReceivedSatang: 0, cashChangeSatang: 0, cashSettledSatang: 0,
    bankTransferSettledSatang: 0, tipSatang: 0, refundSatang: 0, refundedTipSatang: 0, discountSatang: 0,
    depositSettledSatang: 0, depositHeldSatang: 0,
    verifiedPayments: 0, cancelledOrders: 0, replacedOrders: 0, recoveredPayments: 0 };
}

async function actualServiceDaySettlementReport(db: D1Database, query: AdminReportQuery) {
  const days = await db.prepare(`SELECT business_date AS day FROM actual_service_days
    WHERE business_date >= ? AND business_date <= ? ORDER BY business_date`)
    .bind(query.from, query.to).all<{ day: string }>();
  const expectedDays = new Map<string, number>();
  for (const day of businessDates(query.from, query.to)) {
    const period = bucket(day, "weekly", query.from, query.to).label;
    expectedDays.set(period, (expectedDays.get(period) ?? 0) + 1);
  }
  const serviceDays = new Map<string, number>();
  for (const row of days.results) {
    const period = bucket(row.day, "weekly", query.from, query.to).label;
    serviceDays.set(period, (serviceDays.get(period) ?? 0) + 1);
  }
  return {
    rows: [...serviceDays].map(([period, recordDays]) => ({
      ...projectRow(emptyDaily(period, "actual"), "settlement", true),
      expectedDays: expectedDays.get(period) ?? 0,
      recordDays,
      financialStatus: "unavailable" as const,
      settledRevenueSatang: null,
      cashReceivedSatang: null,
      cashChangeSatang: null,
      cashSettledSatang: null,
      bankTransferSettledSatang: null,
      tipSatang: null,
      refundSatang: null,
      refundedTipSatang: null,
      discountSatang: null,
      depositSettledSatang: null,
      depositHeldSatang: null,
      verifiedPayments: null,
      cancelledOrders: null,
      replacedOrders: null,
      recoveredPayments: null,
    })),
    truncated: false,
  };
}

function settlementDay(days: Map<string, SettlementTotals>, day: string) {
  let row = days.get(day);
  if (!row) { row = emptySettlementTotals(0); days.set(day, row); }
  return row;
}

function safeInteger(value: number | string | null | undefined) {
  const parsed = value == null ? 0 : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error("Settlement total exceeds a safe integer.");
  return parsed;
}

function addSafe(left: number, right: number) {
  const result = left + right;
  if (!Number.isSafeInteger(result)) throw new Error("Settlement total exceeds a safe integer.");
  return result;
}

async function campaignReport(db: D1Database, query: AdminReportQuery, endUtc: string) {
  const startUtc = analyticsPeriod(query.from, query.to).startUtc;
  const result = await db.prepare(`WITH evidence AS (
    SELECT event.campaign_id AS campaignId, event.is_synthetic AS synthetic,
      SUM(CASE WHEN event.event_name = 'campaign_link_visit' THEN 1 ELSE 0 END) AS linkOpens,
      SUM(CASE WHEN event.event_name = 'qr_code_visit' THEN 1 ELSE 0 END) AS qrOpens,
      0 AS reservationRequests, 0 AS confirmedRequests, 0 AS arrivedReservations, 0 AS redemptions
    FROM analytics_events event WHERE event.provenance = 'server_redirect' AND event.campaign_id IS NOT NULL
      AND event.received_at >= ? AND event.received_at < ? GROUP BY event.campaign_id, event.is_synthetic
    UNION ALL
    SELECT link.campaign_id, request.is_synthetic, 0, 0, COUNT(*),
      SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events item WHERE item.reservation_id = request.id
        AND item.next_state = 'confirmed' AND item.occurred_at < ?) THEN 1 ELSE 0 END),
      SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events item WHERE item.reservation_id = request.id
        AND item.next_state = 'arrived' AND item.occurred_at < ?) THEN 1 ELSE 0 END), 0
    FROM reservation_requests request JOIN campaign_links link ON link.id = request.campaign_link_id
    WHERE request.created_at >= ? AND request.created_at < ? GROUP BY link.campaign_id, request.is_synthetic
    UNION ALL
    SELECT voucher.campaign_id, campaign.is_synthetic, 0, 0, 0, 0, 0, COUNT(*)
    FROM redemptions redemption JOIN vouchers voucher ON voucher.id = redemption.voucher_id
    JOIN campaigns campaign ON campaign.id = voucher.campaign_id
    WHERE redemption.redeemed_at >= ? AND redemption.redeemed_at < ? GROUP BY voucher.campaign_id, campaign.is_synthetic
  )
  SELECT campaign.slug AS campaignSlug, evidence.synthetic,
    SUM(evidence.linkOpens) AS linkOpens, SUM(evidence.qrOpens) AS qrOpens,
    SUM(evidence.reservationRequests) AS reservationRequests, SUM(evidence.confirmedRequests) AS confirmedRequests,
    SUM(evidence.arrivedReservations) AS arrivedReservations, SUM(evidence.redemptions) AS redemptions
  FROM evidence JOIN campaigns campaign ON campaign.id = evidence.campaignId
  WHERE (? = 'both' OR evidence.synthetic = ?)
  GROUP BY campaign.id, evidence.synthetic ORDER BY campaign.slug, evidence.synthetic LIMIT 201`)
    .bind(startUtc, endUtc, endUtc, endUtc, startUtc, endUtc, startUtc, endUtc,
      query.basis, query.basis === "synthetic" ? 1 : 0).all<CampaignRow>();
  return { rows: result.results.slice(0, 200).map((row) => campaignReportRow(row, query.from, query.to)), truncated: result.results.length > 200 };
}

function emptyDaily(period: string, basis: Basis): MutableDaily {
  return {
    period, basis, campaignSlug: null, eventRecords: 0, pageViews: null, menuViews: null,
    reservationRequests: 0, confirmedRequests: 0, arrivedReservations: 0, requestedPartySize: 0,
    arrivedPartySizeBooked: 0, redemptions: 0, reviewedFeedback: 0, averageFeedbackRating: null,
    expectedDays: 1, recordDays: 0, revenueDays: 0, transactionDays: 0, guestDays: 0,
    marketingCostDays: 0, revenueSatang: null, transactions: null, guests: null, marketingCostSatang: null,
    financialStatus: "unavailable", sourceTypes: [], verificationStates: [], revisionCount: 0,
    linkOpens: 0, qrOpens: 0, attributedRevenueSatang: null, ratingTotal: 0,
  };
}

function aggregate(rows: MutableDaily[], granularity: "daily" | "weekly" | "monthly" | "quarterly" | "yearly", from: string, to: string) {
  if (granularity === "daily") return rows;
  const buckets = new Map<string, MutableDaily>();
  for (const row of rows) {
    const span = bucket(row.period, granularity, from, to);
    const id = key(span.label, row.basis);
    let target = buckets.get(id);
    if (!target) {
      target = { ...emptyDaily(span.label, row.basis), expectedDays: 0, sourceTypes: [], verificationStates: [] };
      buckets.set(id, target);
    }
    merge(target, row);
  }
  return [...buckets.values()];
}

function merge(target: MutableDaily, source: MutableDaily) {
  target.expectedDays += source.expectedDays;
  for (const field of ["eventRecords", "reservationRequests", "confirmedRequests", "arrivedReservations", "requestedPartySize", "arrivedPartySizeBooked", "redemptions", "reviewedFeedback", "recordDays", "revenueDays", "transactionDays", "guestDays", "marketingCostDays", "revisionCount", "linkOpens", "qrOpens"] as const) {
    target[field] = (target[field] ?? 0) + (source[field] ?? 0);
  }
  for (const field of ["pageViews", "menuViews", "revenueSatang", "transactions", "guests", "marketingCostSatang"] as const) {
    target[field] = addNullable(target[field], source[field]);
  }
  target.ratingTotal += source.ratingTotal;
  target.averageFeedbackRating = target.reviewedFeedback ? target.ratingTotal / target.reviewedFeedback : null;
  target.sourceTypes = [...new Set([...target.sourceTypes, ...source.sourceTypes])];
  target.verificationStates = [...new Set([...target.verificationStates, ...source.verificationStates])];
}

function projectRow(row: MutableDaily, type: AdminReportQuery["type"], canReadFinancials: boolean): ReportRow {
  const financialStatus = !canReadFinancials ? "restricted" : row.recordDays === 0 ? "unavailable"
    : row.recordDays === row.expectedDays && row.revenueDays === row.expectedDays && row.transactionDays === row.expectedDays
      && row.guestDays === row.expectedDays && row.marketingCostDays === row.expectedDays ? "complete" : "partial";
  const base: ReportRow = { ...row, averageFeedbackRating: row.averageFeedbackRating, financialStatus: type === "campaign" ? "not_applicable" : financialStatus };
  const blankActivity = { eventRecords: null, pageViews: null, menuViews: null, reservationRequests: null, confirmedRequests: null,
    arrivedReservations: null, requestedPartySize: null, arrivedPartySizeBooked: null, redemptions: null, reviewedFeedback: null,
    averageFeedbackRating: null, linkOpens: null, qrOpens: null };
  const blankFinance = { recordDays: null, revenueDays: null, transactionDays: null, guestDays: null, marketingCostDays: null,
    revenueSatang: null, transactions: null, guests: null, marketingCostSatang: null, sourceTypes: [], verificationStates: [], revisionCount: null };
  if (type === "financial") return { ...base, ...blankActivity };
  if (type === "settlement") return { ...base, ...blankActivity, ...blankFinance, financialStatus: "not_applicable" };
  if (type === "reservation") return { ...base, eventRecords: null, pageViews: null, menuViews: null, redemptions: null, reviewedFeedback: null, averageFeedbackRating: null,
    ...blankFinance, financialStatus: "not_applicable" };
  if (type === "feedback") return { ...base, ...blankActivity, reviewedFeedback: row.reviewedFeedback, averageFeedbackRating: row.averageFeedbackRating,
    ...blankFinance, financialStatus: "not_applicable" };
  if (type === "completeness") return { ...base, reservationRequests: null, confirmedRequests: null, arrivedReservations: null, requestedPartySize: null,
    arrivedPartySizeBooked: null, redemptions: null, reviewedFeedback: null, averageFeedbackRating: null,
    ...(!canReadFinancials ? blankFinance : {}), financialStatus: canReadFinancials ? base.financialStatus : "restricted" };
  if (type === "campaign") return base;
  if (!canReadFinancials) return { ...base, ...blankFinance, financialStatus: "restricted" };
  return base;
}

function campaignReportRow(row: CampaignRow, from: string, to: string): ReportRow {
  return {
    ...emptyDaily(`${from}..${to}`, row.synthetic ? "synthetic" : "actual"), campaignSlug: row.campaignSlug,
    expectedDays: 0, eventRecords: null, pageViews: null, menuViews: null,
    reservationRequests: number(row.reservationRequests), confirmedRequests: number(row.confirmedRequests),
    arrivedReservations: number(row.arrivedReservations), requestedPartySize: null, arrivedPartySizeBooked: null,
    redemptions: number(row.redemptions), reviewedFeedback: null, averageFeedbackRating: null,
    recordDays: null, revenueDays: null, transactionDays: null, guestDays: null, marketingCostDays: null,
    revenueSatang: null, transactions: null, guests: null, marketingCostSatang: null, financialStatus: "not_applicable",
    sourceTypes: [], verificationStates: [], revisionCount: null,
    linkOpens: number(row.linkOpens), qrOpens: number(row.qrOpens), attributedRevenueSatang: null,
  };
}

function bucket(date: string, granularity: "weekly" | "monthly" | "quarterly" | "yearly", from: string, to: string) {
  if (granularity === "monthly") return { label: date.slice(0, 7) };
  if (granularity === "quarterly") return { label: `${date.slice(0, 4)}-Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}` };
  if (granularity === "yearly") return { label: date.slice(0, 4) };
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  const weekday = new Date(timestamp).getUTCDay();
  const monday = new Date(timestamp - ((weekday + 6) % 7) * 86400000).toISOString().slice(0, 10);
  const sunday = new Date(Date.parse(`${monday}T00:00:00.000Z`) + 6 * 86400000).toISOString().slice(0, 10);
  return { label: `${monday < from ? from : monday}..${sunday > to ? to : sunday}` };
}

function reportDefinitions(type: AdminReportQuery["type"], settlementBasis: Basis = "synthetic"): string[] {
  const common = "ช่วงวันที่เป็น Asia/Bangkok; แถวที่ไม่มีเหตุการณ์ telemetry ใช้ null แทนจำนวนผู้เข้าชม เพราะไม่มี log ไม่ได้พิสูจน์ว่าไม่มีคน.";
  const definitions: Record<AdminReportQuery["type"], string[]> = {
    daily: [common, "Page views และ menu views เป็น client-unverified event counts ไม่ใช่ reach หรือ sessions."],
    weekly: [common, "สัปดาห์เริ่มวันจันทร์ ICT และถูกตัดตามช่วงที่เลือก."],
    monthly: [common, "ยอดรายสัปดาห์และรายเดือนรวมเฉพาะวันในช่วงที่เลือก."],
    quarterly: [common, "ไตรมาสยึดปีปฏิทินและรวมเฉพาะวันที่อยู่ในช่วงที่เลือก."],
    yearly: [common, "ปีรายงานยึดปีปฏิทินและรวมเฉพาะวันที่อยู่ในช่วงที่เลือก."],
    campaign: ["Link/QR opens เป็น server redirects ไม่ใช่คนหรือการมาเยือน; reservations ใช้ direct link ที่ตรงกันในคำขอเดียว." , "Voucher redemption เป็นจำนวน ไม่ใช่ยอดขาย; attributed revenue, incrementality และ causal contribution ยังไม่วัด."],
    reservation: ["คำขอจัดตามวันสร้าง; ยืนยัน/มาถึงนับสถานะของคำขอเดียวกันถึง exclusive end ของช่วง." , "party size เป็นขนาดกลุ่มที่ขอ/จองไว้ ไม่ใช่จำนวนแขกจริง; ไม่รวมข้อมูลติดต่อ."],
    feedback: ["เฉพาะ feedback ที่ผ่าน moderation เป็น reviewed; export นี้มีแต่จำนวนและคะแนนเฉลี่ย ไม่รวมข้อความ."],
    financial: ["เฉพาะ daily-metric revision ที่อนุมัติ; actual ต้อง verified และ synthetic แยกจาก actual." , "ยอดเป็น satang; null คือไม่ทราบ/ไม่มี revision. รายได้ไม่ถูกจัดสรรให้ campaign และไม่ใช่กำไร."],
    settlement: settlementBasis === "actual" ? [
      "Actual service-day counts come only from actual_service_days. No actual bill/payment ledger is available, so revenue, tenders, refunds, tips, deposits and payment counts are unavailable.",
      "No synthetic ledger or daily estimate is used to fill actual settlement values. A service day is not evidence of payment or revenue.",
      "สัปดาห์เริ่มวันจันทร์ตาม Asia/Bangkok; วันที่ไม่มี actual service day จะไม่มีแถว.",
    ] : [
      "ยอดมาจาก allocation ของ bill payment ที่ verified และมี service-day attribution; แสดงข้อมูลสังเคราะห์เท่านั้น. Cash tender/change แสดงแยกจากยอดที่จัดสรรเข้าบิล; ไม่รวม payment ที่ pending/rejected.",
      "Tips, refunds, discounts, cancelled/replaced orders และ paper-recovery references แสดงแยก. Recovery เป็นจำนวนอ้างอิง ไม่ถูกนับเป็นรายได้ซ้ำ.",
      "Applied event deposits are included in settled revenue and shown as a subset. Held or owner-review deposits are not revenue until applied and are grouped by receipt service day.",
      "Held amounts reflect status when generated; immutable weekly snapshots preserve their as-of value. สัปดาห์เริ่มวันจันทร์ตาม Asia/Bangkok และตัดตามช่วงที่เลือก. วันที่ไม่มี service-day/record จะไม่มีแถว; ค่า 0 ในวันที่มี service-day หมายถึงไม่พบระเบียนชนิดนั้น."],
    completeness: ["Coverage คือจำนวนวันที่มี approved revision/value; missing means not recorded, not zero." , "Event logs may be incomplete and do not represent unique visitors."],
  };
  return definitions[type];
}

function reportGranularity(type: AdminReportQuery["type"]): AdminReport["period"]["granularity"] {
  return type === "campaign" ? "campaign" : type === "weekly" || type === "settlement" ? "weekly"
    : type === "monthly" || type === "quarterly" || type === "yearly" ? type : "daily";
}

function isCalendarGranularity(type: AdminReportQuery["type"]): type is "daily" | "weekly" | "monthly" | "quarterly" | "yearly" {
  return type === "daily" || type === "weekly" || type === "monthly" || type === "quarterly" || type === "yearly";
}

function toCsv(report: AdminReport) {
  const columns: Array<[keyof ReportRow, string]> = [
    ["period", "period_ict"], ["basis", "basis"], ["campaignSlug", "campaign_slug"], ["eventRecords", "event_records"],
    ["pageViews", "page_views_client_unverified"], ["menuViews", "menu_views_client_unverified"],
    ["reservationRequests", "reservation_requests"], ["confirmedRequests", "confirmed_requests_same_request"],
    ["arrivedReservations", "arrived_reservations_same_request"], ["requestedPartySize", "requested_party_size"],
    ["arrivedPartySizeBooked", "arrived_party_size_booked"], ["redemptions", "voucher_redemptions"],
    ["reviewedFeedback", "reviewed_feedback_count"], ["averageFeedbackRating", "reviewed_feedback_average_rating"],
    ["expectedDays", "expected_days"], ["recordDays", report.type === "settlement" ? "service_days_with_records" : "approved_metric_days"], ["revenueDays", "revenue_days"],
    ["transactionDays", "transaction_days"], ["guestDays", "guest_days"], ["marketingCostDays", "marketing_cost_days"],
    ["revenueSatang", "revenue_satang"], ["transactions", "transactions"], ["guests", "guests"],
    ["marketingCostSatang", "marketing_cost_satang"], ["financialStatus", "financial_status"],
    ["sourceTypes", "metric_source_types"], ["verificationStates", "verification_states"], ["revisionCount", "revision_count"],
    ["linkOpens", "server_redirect_link_opens"], ["qrOpens", "server_redirect_qr_opens"], ["attributedRevenueSatang", "campaign_attributed_revenue_satang"],
    ["settledRevenueSatang", "verified_settled_revenue_satang"], ["cashReceivedSatang", "cash_tendered_satang"],
    ["cashChangeSatang", "cash_change_satang"], ["cashSettledSatang", "verified_cash_allocated_satang"],
    ["bankTransferSettledSatang", "verified_bank_transfer_allocated_satang"], ["tipSatang", "verified_tips_satang"],
    ["refundSatang", "refund_satang"], ["refundedTipSatang", "refunded_tip_satang"], ["discountSatang", "discount_satang"],
    ["depositSettledSatang", "event_deposit_credit_applied_subset_of_settled_revenue_satang"],
    ["depositHeldSatang", "verified_event_deposit_held_unapplied_at_receipt_service_day_satang"], ["verifiedPayments", "verified_payment_count"],
    ["cancelledOrders", "customer_cancelled_orders"], ["replacedOrders", "customer_order_replacements"], ["recoveredPayments", "paper_recovery_reference_count_not_revenue"],
  ];
  const comparisonMetadata = report.comparison ? [["Previous period ICT", `${report.comparison.from}..${report.comparison.to}`]] : [];
  const metadata = [
    ["Report", report.type], ["Range ICT", `${report.period.from}..${report.period.to}`],
    ["Source basis", report.basis], ["Report version", report.reportVersion], ["Definitions", report.definitions.join(" | ")],
    ...comparisonMetadata,
  ].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const header = [csvCell("period_set"), ...columns.map(([, title]) => csvCell(title))].join(",");
  const rows = [
    ...report.rows.map((row) => [csvCell("current"), ...columns.map(([field]) => csvCell(row[field]))].join(",")),
    ...(report.comparison?.rows.map((row) => [csvCell("previous_period"), ...columns.map(([field]) => csvCell(row[field]))].join(",")) ?? []),
  ].join("\r\n");
  return `\uFEFF${metadata}\r\n${header}\r\n${rows}\r\n`;
}

function previousCalendarRange(from: string, to: string) {
  const dayMs = 86_400_000;
  const first = Date.parse(`${from}T00:00:00.000Z`);
  const last = Date.parse(`${to}T00:00:00.000Z`);
  const days = Math.floor((last - first) / dayMs) + 1;
  const previousEnd = new Date(first - dayMs).toISOString().slice(0, 10);
  const previousStart = new Date(first - days * dayMs).toISOString().slice(0, 10);
  return { from: previousStart, to: previousEnd };
}

function csvCell(value: unknown) {
  const text = value == null ? "" : Array.isArray(value) ? value.join("; ") : String(value);
  const safe = typeof value === "string" && ["=", "+", "@", "-"].includes(text.trimStart().charAt(0)) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function setFinancialValue(target: MutableDaily, keyName: "revenueSatang" | "transactions" | "guests" | "marketingCostSatang",
  value: number | null, daysName: "revenueDays" | "transactionDays" | "guestDays" | "marketingCostDays") {
  if (value === null) return;
  target[keyName] = value;
  target[daysName] = 1;
}

function addNullable(left: number | null, right: number | null) { return right === null ? left : (left ?? 0) + right; }
function number(value: number | null | undefined) { return value == null ? 0 : Number(value); }
function key(day: string, basis: Basis) { return `${day}\0${basis}`; }
function businessDates(from: string, to: string) {
  const dates: string[] = [];
  for (let day = Date.parse(`${from}T00:00:00.000Z`), last = Date.parse(`${to}T00:00:00.000Z`); day <= last; day += 86400000) dates.push(new Date(day).toISOString().slice(0, 10));
  return dates;
}
