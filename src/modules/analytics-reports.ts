import { Hono } from "hono";
import { AnalyticsFunnelQuerySchema, AnalyticsFunnelReportSchema } from "../../packages/contracts/src";
import { analyticsPeriod } from "../marketing/analytics-period";
import { apiFailure, getActor, hasCapability, type RequestEnvironment } from "./auth";

type Group = { synthetic: number; sourceRecords?: number; pageViews?: number; menuViews?: number; menuItemInteractions?: number;
  galleryInteractions?: number; reservationStarts?: number; campaignLinkOpens?: number; qrCodeOpens?: number;
  requests?: number; requestedGuests?: number; confirmedRequests?: number; arrivedParties?: number; arrivedPartySize?: number; redemptions?: number };
type FinancialGroup = { valueBasis: "actual" | "synthetic"; recordDays: number; revenueDays: number; revenueSatang: number | null;
  transactionDays: number; transactionCount: number | null; guestDays: number; guestCount: number | null;
  marketingCostDays: number; adCostSatang: number | null };

export const analyticsReportsApi = new Hono<RequestEnvironment>();

analyticsReportsApi.get("/admin/analytics/funnel", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to view analytics.", 401);
  if (!hasCapability(actor, "analytics:read")) return apiFailure(context, "FORBIDDEN", "This account cannot view analytics.", 403);
  const parsed = AnalyticsFunnelQuerySchema.safeParse({ from: context.req.query("from"), to: context.req.query("to") });
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid range of up to 93 Bangkok calendar days.", 400);
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Analytics is temporarily unavailable.", 503);

  const { from, to } = parsed.data;
  const window = analyticsPeriod(from, to);
  try {
    const [eventRows, reservationRows, redemptionRows, financialRows] = await Promise.all([
      db.prepare(`SELECT is_synthetic AS synthetic, COUNT(*) AS sourceRecords,
        SUM(CASE WHEN event_name = 'page_view' THEN 1 ELSE 0 END) AS pageViews,
        SUM(CASE WHEN event_name = 'menu_view' THEN 1 ELSE 0 END) AS menuViews,
        SUM(CASE WHEN event_name = 'menu_item_interaction' THEN 1 ELSE 0 END) AS menuItemInteractions,
        SUM(CASE WHEN event_name = 'gallery_interaction' THEN 1 ELSE 0 END) AS galleryInteractions,
        SUM(CASE WHEN event_name = 'reservation_start' THEN 1 ELSE 0 END) AS reservationStarts,
        SUM(CASE WHEN event_name = 'campaign_link_visit' THEN 1 ELSE 0 END) AS campaignLinkOpens,
        SUM(CASE WHEN event_name = 'qr_code_visit' THEN 1 ELSE 0 END) AS qrCodeOpens
        FROM analytics_events WHERE received_at >= ? AND received_at < ? GROUP BY is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<Group>(),
      db.prepare(`SELECT request.is_synthetic AS synthetic, COUNT(*) AS requests,
        SUM(request.party_size) AS requestedGuests,
        SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events event WHERE event.reservation_id = request.id
          AND event.next_state = 'confirmed' AND event.occurred_at < ?) THEN 1 ELSE 0 END) AS confirmedRequests,
        SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events event WHERE event.reservation_id = request.id
          AND event.next_state = 'arrived' AND event.occurred_at < ?) THEN 1 ELSE 0 END) AS arrivedParties,
        SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events event WHERE event.reservation_id = request.id
          AND event.next_state = 'arrived' AND event.occurred_at < ?) THEN request.party_size ELSE 0 END) AS arrivedPartySize
        FROM reservation_requests request WHERE request.created_at >= ? AND request.created_at < ?
        GROUP BY request.is_synthetic`)
        .bind(window.endUtc, window.endUtc, window.endUtc, window.startUtc, window.endUtc).all<Group>(),
      db.prepare(`SELECT campaign.is_synthetic AS synthetic, COUNT(*) AS redemptions
        FROM redemptions redemption JOIN vouchers voucher ON voucher.id = redemption.voucher_id
        JOIN campaigns campaign ON campaign.id = voucher.campaign_id
        WHERE redemption.redeemed_at >= ? AND redemption.redeemed_at < ? GROUP BY campaign.is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<Group>(),
      hasCapability(actor, "metrics:read") ? db.prepare(`SELECT revision.value_basis AS valueBasis, COUNT(*) AS recordDays,
        COUNT(revision.revenue_satang) AS revenueDays, SUM(revision.revenue_satang) AS revenueSatang,
        COUNT(revision.transactions) AS transactionDays, SUM(revision.transactions) AS transactionCount,
        COUNT(revision.guests) AS guestDays, SUM(revision.guests) AS guestCount,
        COUNT(revision.ad_cost_satang) AS marketingCostDays, SUM(revision.ad_cost_satang) AS adCostSatang
        FROM daily_metrics metric JOIN daily_metric_revisions revision
          ON revision.daily_metric_id = metric.id AND revision.revision = metric.approved_revision
        WHERE metric.business_date >= ? AND metric.business_date <= ? AND revision.approval_state = 'approved'
          AND (revision.value_basis = 'synthetic' OR (revision.value_basis = 'actual' AND revision.verification_state = 'verified'))
        GROUP BY revision.value_basis`)
        .bind(from, to).all<FinancialGroup>() : Promise.resolve({ results: [] as FinancialGroup[] }),
    ]);
    const periodDays = Math.floor((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86400000) + 1;
    const response = AnalyticsFunnelReportSchema.parse({
      period: { from, to, timeZone: "Asia/Bangkok", untilExclusiveUtc: window.untilExclusiveUtc },
      actual: dataset(0, eventRows.results, reservationRows.results, redemptionRows.results),
      synthetic: dataset(1, eventRows.results, reservationRows.results, redemptionRows.results),
      financials: {
        actual: hasCapability(actor, "metrics:read") ? financialDataset("actual", financialRows.results, periodDays) : restrictedFinancialDataset(periodDays),
        synthetic: hasCapability(actor, "metrics:read") ? financialDataset("synthetic", financialRows.results, periodDays) : restrictedFinancialDataset(periodDays),
      },
    });
    return context.json(response);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Analytics is temporarily unavailable.", 503);
  }
});

function dataset(synthetic: number, events: Group[], reservations: Group[], redemptions: Group[]) {
  const event = events.find((row) => row.synthetic === synthetic);
  const cohort = reservations.find((row) => row.synthetic === synthetic);
  const redemption = redemptions.find((row) => row.synthetic === synthetic);
  const requests = numeric(cohort?.requests);
  const confirmed = numeric(cohort?.confirmedRequests);
  const arrived = numeric(cohort?.arrivedParties);
  return {
    hasRecords: numeric(event?.sourceRecords) + requests + numeric(redemption?.redemptions) > 0,
    engagement: {
      pageViews: numeric(event?.pageViews), menuViews: numeric(event?.menuViews),
      menuItemInteractions: numeric(event?.menuItemInteractions), galleryInteractions: numeric(event?.galleryInteractions),
      reservationStarts: numeric(event?.reservationStarts), campaignLinkOpens: numeric(event?.campaignLinkOpens),
      qrCodeOpens: numeric(event?.qrCodeOpens),
    },
    reservationCohort: {
      requests, requestedGuests: numeric(cohort?.requestedGuests), confirmedRequests: confirmed,
      confirmationRate: ratio(confirmed, requests), arrivedParties: arrived, arrivedPartySize: numeric(cohort?.arrivedPartySize),
      arrivalRate: ratio(arrived, confirmed),
    },
    redemptions: numeric(redemption?.redemptions),
  };
}

function numeric(value: number | null | undefined) { return value == null ? 0 : Number(value); }
function ratio(numerator: number, denominator: number) { return denominator === 0 ? null : numerator / denominator; }

function restrictedFinancialDataset(periodDays: number) {
  return { status: "restricted" as const, periodDays, recordDays: 0, revenueDays: 0, transactionDays: 0, guestDays: 0,
    marketingCostDays: 0, revenueSatang: null, transactionCount: null, guestCount: null, adCostSatang: null };
}

function financialDataset(valueBasis: FinancialGroup["valueBasis"], rows: FinancialGroup[], periodDays: number) {
  const row = rows.find((item) => item.valueBasis === valueBasis);
  const recordDays = numeric(row?.recordDays);
  const revenueDays = numeric(row?.revenueDays);
  const transactionDays = numeric(row?.transactionDays);
  const guestDays = numeric(row?.guestDays);
  const marketingCostDays = numeric(row?.marketingCostDays);
  const complete = recordDays === periodDays && revenueDays === periodDays && transactionDays === periodDays
    && guestDays === periodDays && marketingCostDays === periodDays;
  return {
    status: recordDays === 0 ? "unavailable" as const : complete ? "complete" as const : "partial" as const,
    periodDays, recordDays, revenueDays, transactionDays, guestDays, marketingCostDays,
    revenueSatang: revenueDays ? numeric(row?.revenueSatang) : null,
    transactionCount: transactionDays ? numeric(row?.transactionCount) : null,
    guestCount: guestDays ? numeric(row?.guestCount) : null,
    adCostSatang: marketingCostDays ? numeric(row?.adCostSatang) : null,
  };
}
