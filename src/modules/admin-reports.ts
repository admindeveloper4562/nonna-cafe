import { Hono } from "hono";
import { AdminReportQuerySchema, AdminReportSchema, type AdminReport, type AdminReportQuery } from "../../packages/contracts/src";
import { analyticsPeriod } from "../marketing/analytics-period";
import { apiFailure, getActor, hasCapability, type RequestEnvironment } from "./auth";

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
type ReportRow = AdminReport["rows"][number];
type MutableDaily = Omit<ReportRow, "averageFeedbackRating"> & { averageFeedbackRating: number | null; ratingTotal: number };

export const adminReportsApi = new Hono<RequestEnvironment>();

adminReportsApi.get("/admin/reports", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to generate reports.", 401);
  if (!hasCapability(actor, "analytics:read")) return apiFailure(context, "FORBIDDEN", "This account cannot generate aggregate reports.", 403);
  const parsed = AdminReportQuerySchema.safeParse({
    from: context.req.query("from"), to: context.req.query("to"), type: context.req.query("type"),
    basis: context.req.query("basis"), format: context.req.query("format"),
  });
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a report and a valid range of up to 93 Bangkok calendar days.", 400);
  const query = parsed.data;
  const canReadFinancials = hasCapability(actor, "metrics:read");
  if (query.type === "financial" && !canReadFinancials) return apiFailure(context, "FORBIDDEN", "This account cannot export financial records.", 403);
  if (query.type === "feedback" && !hasCapability(actor, "feedback:aggregate")) return apiFailure(context, "FORBIDDEN", "This account cannot view feedback aggregates.", 403);
  if (!context.env.DB) return apiFailure(context, "SERVICE_UNAVAILABLE", "Reports are temporarily unavailable.", 503);

  try {
    const window = analyticsPeriod(query.from, query.to);
    const result = query.type === "campaign"
      ? await campaignReport(context.env.DB, query, window.endUtc)
      : await dailyReport(context.env.DB, query, window.startUtc, window.endUtc, canReadFinancials);
    const response = AdminReportSchema.parse({
      reportVersion: "0.1.0", type: query.type,
      period: { from: query.from, to: query.to, timeZone: "Asia/Bangkok", granularity: reportGranularity(query.type) },
      basis: query.basis, generatedAt: new Date().toISOString(), definitions: reportDefinitions(query.type),
      rows: result.rows, truncated: result.truncated,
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
  const grouped = aggregate(filtered, query.type === "weekly" || query.type === "monthly" ? query.type : "daily", query.from, query.to);
  return { rows: grouped.map((row) => projectRow(row, query.type, canReadFinancials)), truncated: false };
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

function aggregate(rows: MutableDaily[], granularity: "daily" | "weekly" | "monthly", from: string, to: string) {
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

function bucket(date: string, granularity: "weekly" | "monthly", from: string, to: string) {
  if (granularity === "monthly") return { label: date.slice(0, 7) };
  const timestamp = Date.parse(`${date}T00:00:00.000Z`);
  const weekday = new Date(timestamp).getUTCDay();
  const monday = new Date(timestamp - ((weekday + 6) % 7) * 86400000).toISOString().slice(0, 10);
  const sunday = new Date(Date.parse(`${monday}T00:00:00.000Z`) + 6 * 86400000).toISOString().slice(0, 10);
  return { label: `${monday < from ? from : monday}..${sunday > to ? to : sunday}` };
}

function reportDefinitions(type: AdminReportQuery["type"]): string[] {
  const common = "ช่วงวันที่เป็น Asia/Bangkok; แถวที่ไม่มีเหตุการณ์ telemetry ใช้ null แทนจำนวนผู้เข้าชม เพราะไม่มี log ไม่ได้พิสูจน์ว่าไม่มีคน.";
  const definitions: Record<AdminReportQuery["type"], string[]> = {
    daily: [common, "Page views และ menu views เป็น client-unverified event counts ไม่ใช่ reach หรือ sessions."],
    weekly: [common, "สัปดาห์เริ่มวันจันทร์ ICT และถูกตัดตามช่วงที่เลือก."],
    monthly: [common, "ยอดรายสัปดาห์และรายเดือนรวมเฉพาะวันในช่วงที่เลือก."],
    campaign: ["Link/QR opens เป็น server redirects ไม่ใช่คนหรือการมาเยือน; reservations ใช้ direct link ที่ตรงกันในคำขอเดียว." , "Voucher redemption เป็นจำนวน ไม่ใช่ยอดขาย; attributed revenue, incrementality และ causal contribution ยังไม่วัด."],
    reservation: ["คำขอจัดตามวันสร้าง; ยืนยัน/มาถึงนับสถานะของคำขอเดียวกันถึง exclusive end ของช่วง." , "party size เป็นขนาดกลุ่มที่ขอ/จองไว้ ไม่ใช่จำนวนแขกจริง; ไม่รวมข้อมูลติดต่อ."],
    feedback: ["เฉพาะ feedback ที่ผ่าน moderation เป็น reviewed; export นี้มีแต่จำนวนและคะแนนเฉลี่ย ไม่รวมข้อความ."],
    financial: ["เฉพาะ daily-metric revision ที่อนุมัติ; actual ต้อง verified และ synthetic แยกจาก actual." , "ยอดเป็น satang; null คือไม่ทราบ/ไม่มี revision. รายได้ไม่ถูกจัดสรรให้ campaign และไม่ใช่กำไร."],
    completeness: ["Coverage คือจำนวนวันที่มี approved revision/value; missing means not recorded, not zero." , "Event logs may be incomplete and do not represent unique visitors."],
  };
  return definitions[type];
}

function reportGranularity(type: AdminReportQuery["type"]): AdminReport["period"]["granularity"] {
  return type === "campaign" ? "campaign" : type === "weekly" ? "weekly" : type === "monthly" ? "monthly" : "daily";
}

function toCsv(report: AdminReport) {
  const columns: Array<[keyof ReportRow, string]> = [
    ["period", "period_ict"], ["basis", "basis"], ["campaignSlug", "campaign_slug"], ["eventRecords", "event_records"],
    ["pageViews", "page_views_client_unverified"], ["menuViews", "menu_views_client_unverified"],
    ["reservationRequests", "reservation_requests"], ["confirmedRequests", "confirmed_requests_same_request"],
    ["arrivedReservations", "arrived_reservations_same_request"], ["requestedPartySize", "requested_party_size"],
    ["arrivedPartySizeBooked", "arrived_party_size_booked"], ["redemptions", "voucher_redemptions"],
    ["reviewedFeedback", "reviewed_feedback_count"], ["averageFeedbackRating", "reviewed_feedback_average_rating"],
    ["expectedDays", "expected_days"], ["recordDays", "approved_metric_days"], ["revenueDays", "revenue_days"],
    ["transactionDays", "transaction_days"], ["guestDays", "guest_days"], ["marketingCostDays", "marketing_cost_days"],
    ["revenueSatang", "revenue_satang"], ["transactions", "transactions"], ["guests", "guests"],
    ["marketingCostSatang", "marketing_cost_satang"], ["financialStatus", "financial_status"],
    ["sourceTypes", "metric_source_types"], ["verificationStates", "verification_states"], ["revisionCount", "revision_count"],
    ["linkOpens", "server_redirect_link_opens"], ["qrOpens", "server_redirect_qr_opens"], ["attributedRevenueSatang", "campaign_attributed_revenue_satang"],
  ];
  const metadata = [
    ["Report", report.type], ["Range ICT", `${report.period.from}..${report.period.to}`],
    ["Source basis", report.basis], ["Report version", report.reportVersion], ["Definitions", report.definitions.join(" | ")],
  ].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const header = columns.map(([, title]) => csvCell(title)).join(",");
  const rows = report.rows.map((row) => columns.map(([field]) => csvCell(row[field])).join(",")).join("\r\n");
  return `\uFEFF${metadata}\r\n${header}\r\n${rows}\r\n`;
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
