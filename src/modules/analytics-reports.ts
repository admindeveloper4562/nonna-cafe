import { Hono } from "hono";
import { AnalyticsFunnelQuerySchema, AnalyticsFunnelReportSchema, AnalyticsTrendReportSchema, CampaignAttributionReportSchema } from "../../packages/contracts/src";
import { analyticsPeriod } from "../marketing/analytics-period";
import { apiFailure, getActor, hasCapability, type RequestEnvironment } from "./auth";

type Group = { synthetic: number; sourceRecords?: number; pageViews?: number; menuViews?: number; menuItemInteractions?: number;
  galleryInteractions?: number; reservationStarts?: number; campaignLinkOpens?: number; qrCodeOpens?: number;
  requests?: number; requestedGuests?: number; confirmedRequests?: number; arrivedParties?: number; arrivedPartySize?: number; redemptions?: number };
type FinancialGroup = { valueBasis: "actual" | "synthetic"; recordDays: number; revenueDays: number; revenueSatang: number | null;
  transactionDays: number; transactionCount: number | null; guestDays: number; guestCount: number | null;
  marketingCostDays: number; adCostSatang: number | null };
type AttributionRow = { campaignId: string; slug: string; titleThai: string | null; titleEnglish: string | null; syntheticCampaign: number;
  actualLinkOpens: number; actualQrOpens: number; actualReservationRequests: number; actualConfirmedReservations: number;
  actualArrivedReservations: number; actualVoucherRedemptions: number; syntheticLinkOpens: number; syntheticQrOpens: number;
  syntheticReservationRequests: number; syntheticConfirmedReservations: number; syntheticArrivedReservations: number; syntheticVoucherRedemptions: number };
type ReservationSourceGroup = { synthetic: number; trackedLinkRequests: number; selfReportedOnlyRequests: number;
  unattributedRequests: number; sourceConflicts: number };
type TrendEventRow = { day: string; synthetic: number; eventRecords: number; pageViews: number; menuViews: number };
type TrendReservationRow = { day: string; synthetic: number; reservationRequests: number };
type TrendStateRow = { day: string; synthetic: number; confirmations: number; arrivals: number };
type TrendFeedbackRow = { day: string; synthetic: number; reviewedFeedback: number; averageFeedbackRating: number | null };
type TrendFinancialRow = { day: string; valueBasis: "actual" | "synthetic"; revenueSatang: number | null; transactions: number | null;
  guests: number | null; marketingCostSatang: number | null };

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

analyticsReportsApi.get("/admin/analytics/trends", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to view analytics.", 401);
  if (!hasCapability(actor, "analytics:read")) return apiFailure(context, "FORBIDDEN", "This account cannot view analytics.", 403);
  const parsed = AnalyticsFunnelQuerySchema.safeParse({ from: context.req.query("from"), to: context.req.query("to") });
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid range of up to 93 Bangkok calendar days.", 400);
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Analytics trends are temporarily unavailable.", 503);

  const { from, to } = parsed.data;
  const window = analyticsPeriod(from, to);
  try {
    const [events, requests, states, feedback, financials] = await Promise.all([
      db.prepare(`SELECT date(received_at, '+7 hours') AS day, is_synthetic AS synthetic, COUNT(*) AS eventRecords,
        SUM(CASE WHEN event_name = 'page_view' THEN 1 ELSE 0 END) AS pageViews,
        SUM(CASE WHEN event_name = 'menu_view' THEN 1 ELSE 0 END) AS menuViews
        FROM analytics_events WHERE received_at >= ? AND received_at < ? GROUP BY day, is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<TrendEventRow>(),
      db.prepare(`SELECT date(created_at, '+7 hours') AS day, is_synthetic AS synthetic, COUNT(*) AS reservationRequests
        FROM reservation_requests WHERE created_at >= ? AND created_at < ? GROUP BY day, is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<TrendReservationRow>(),
      db.prepare(`SELECT date(event.occurred_at, '+7 hours') AS day, request.is_synthetic AS synthetic,
        COUNT(DISTINCT CASE WHEN event.next_state = 'confirmed' THEN event.reservation_id END) AS confirmations,
        COUNT(DISTINCT CASE WHEN event.next_state = 'arrived' THEN event.reservation_id END) AS arrivals
        FROM reservation_events event JOIN reservation_requests request ON request.id = event.reservation_id
        WHERE event.occurred_at >= ? AND event.occurred_at < ?
          AND event.next_state IN ('confirmed', 'arrived') GROUP BY day, request.is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<TrendStateRow>(),
      db.prepare(`SELECT date(created_at, '+7 hours') AS day, is_synthetic AS synthetic, COUNT(*) AS reviewedFeedback,
        AVG(overall_rating) AS averageFeedbackRating FROM customer_feedback
        WHERE moderation_state = 'reviewed' AND created_at >= ? AND created_at < ? GROUP BY day, is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<TrendFeedbackRow>(),
      hasCapability(actor, "metrics:read") ? db.prepare(`SELECT metric.business_date AS day, revision.value_basis AS valueBasis,
        revision.revenue_satang AS revenueSatang, revision.transactions, revision.guests,
        revision.ad_cost_satang AS marketingCostSatang
        FROM daily_metrics metric JOIN daily_metric_revisions revision
          ON revision.daily_metric_id = metric.id AND revision.revision = metric.approved_revision
        WHERE metric.business_date >= ? AND metric.business_date <= ? AND revision.approval_state = 'approved'
          AND (revision.value_basis = 'synthetic' OR (revision.value_basis = 'actual' AND revision.verification_state = 'verified'))`)
        .bind(from, to).all<TrendFinancialRow>() : Promise.resolve({ results: [] as TrendFinancialRow[] }),
    ]);
    const dates = businessDates(from, to);
    const point = (synthetic: number) => dates.map((date) => {
      const event = events.results.find((row) => row.day === date && row.synthetic === synthetic);
      const request = requests.results.find((row) => row.day === date && row.synthetic === synthetic);
      const state = states.results.find((row) => row.day === date && row.synthetic === synthetic);
      const review = feedback.results.find((row) => row.day === date && row.synthetic === synthetic);
      return {
        date, eventRecords: numeric(event?.eventRecords),
        pageViews: event ? numeric(event.pageViews) : null, menuViews: event ? numeric(event.menuViews) : null,
        reservationRequests: numeric(request?.reservationRequests), confirmations: numeric(state?.confirmations),
        arrivals: numeric(state?.arrivals), reviewedFeedback: numeric(review?.reviewedFeedback),
        averageFeedbackRating: review?.averageFeedbackRating == null ? null : Number(review.averageFeedbackRating),
      };
    });
    const financialPoints = (valueBasis: TrendFinancialRow["valueBasis"]) => dates.map((date) => {
      const row = financials.results.find((item) => item.day === date && item.valueBasis === valueBasis);
      return {
        date, recordPresent: Boolean(row), revenueSatang: row?.revenueSatang ?? null,
        transactions: row?.transactions ?? null, guests: row?.guests ?? null, marketingCostSatang: row?.marketingCostSatang ?? null,
      };
    });
    return context.json(AnalyticsTrendReportSchema.parse({
      period: { from, to, timeZone: "Asia/Bangkok" },
      actual: point(0), synthetic: point(1),
      financials: hasCapability(actor, "metrics:read")
        ? { status: "available", actual: financialPoints("actual"), synthetic: financialPoints("synthetic") }
        : { status: "restricted", actual: null, synthetic: null },
    }));
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Analytics trends are temporarily unavailable.", 503);
  }
});

analyticsReportsApi.get("/admin/analytics/attribution", async (context) => {
  context.header("Cache-Control", "no-store");
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to view campaign attribution.", 401);
  if (!hasCapability(actor, "analytics:read")) return apiFailure(context, "FORBIDDEN", "This account cannot view campaign attribution.", 403);
  const parsed = AnalyticsFunnelQuerySchema.safeParse({ from: context.req.query("from"), to: context.req.query("to") });
  if (!parsed.success) return apiFailure(context, "INVALID_REQUEST", "Choose a valid range of up to 93 Bangkok calendar days.", 400);
  const db = context.env.DB;
  if (!db) return apiFailure(context, "SERVICE_UNAVAILABLE", "Campaign attribution is temporarily unavailable.", 503);

  const { from, to } = parsed.data;
  const window = analyticsPeriod(from, to);
  try {
    const [campaignRows, sourceRows] = await Promise.all([
      db.prepare(`WITH evidence AS (
        SELECT event.campaign_id AS campaignId, event.is_synthetic AS synthetic,
          SUM(CASE WHEN event.event_name = 'campaign_link_visit' THEN 1 ELSE 0 END) AS linkOpens,
          SUM(CASE WHEN event.event_name = 'qr_code_visit' THEN 1 ELSE 0 END) AS qrOpens,
          0 AS reservationRequests, 0 AS confirmedReservations, 0 AS arrivedReservations, 0 AS voucherRedemptions
        FROM analytics_events event
        WHERE event.provenance = 'server_redirect' AND event.campaign_id IS NOT NULL
          AND event.received_at >= ? AND event.received_at < ?
        GROUP BY event.campaign_id, event.is_synthetic
        UNION ALL
        SELECT link.campaign_id, request.is_synthetic, 0, 0, COUNT(*),
          SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events item WHERE item.reservation_id = request.id
            AND item.next_state = 'confirmed' AND item.occurred_at < ?) THEN 1 ELSE 0 END),
          SUM(CASE WHEN EXISTS (SELECT 1 FROM reservation_events item WHERE item.reservation_id = request.id
            AND item.next_state = 'arrived' AND item.occurred_at < ?) THEN 1 ELSE 0 END), 0
        FROM reservation_requests request JOIN campaign_links link ON link.id = request.campaign_link_id
        WHERE request.created_at >= ? AND request.created_at < ?
        GROUP BY link.campaign_id, request.is_synthetic
        UNION ALL
        SELECT voucher.campaign_id, campaign.is_synthetic, 0, 0, 0, 0, 0, COUNT(*)
        FROM redemptions redemption JOIN vouchers voucher ON voucher.id = redemption.voucher_id
        JOIN campaigns campaign ON campaign.id = voucher.campaign_id
        WHERE redemption.redeemed_at >= ? AND redemption.redeemed_at < ?
        GROUP BY voucher.campaign_id, campaign.is_synthetic
      ), aggregated AS (
        SELECT campaignId,
          SUM(CASE WHEN synthetic = 0 THEN linkOpens ELSE 0 END) AS actualLinkOpens,
          SUM(CASE WHEN synthetic = 0 THEN qrOpens ELSE 0 END) AS actualQrOpens,
          SUM(CASE WHEN synthetic = 0 THEN reservationRequests ELSE 0 END) AS actualReservationRequests,
          SUM(CASE WHEN synthetic = 0 THEN confirmedReservations ELSE 0 END) AS actualConfirmedReservations,
          SUM(CASE WHEN synthetic = 0 THEN arrivedReservations ELSE 0 END) AS actualArrivedReservations,
          SUM(CASE WHEN synthetic = 0 THEN voucherRedemptions ELSE 0 END) AS actualVoucherRedemptions,
          SUM(CASE WHEN synthetic = 1 THEN linkOpens ELSE 0 END) AS syntheticLinkOpens,
          SUM(CASE WHEN synthetic = 1 THEN qrOpens ELSE 0 END) AS syntheticQrOpens,
          SUM(CASE WHEN synthetic = 1 THEN reservationRequests ELSE 0 END) AS syntheticReservationRequests,
          SUM(CASE WHEN synthetic = 1 THEN confirmedReservations ELSE 0 END) AS syntheticConfirmedReservations,
          SUM(CASE WHEN synthetic = 1 THEN arrivedReservations ELSE 0 END) AS syntheticArrivedReservations,
          SUM(CASE WHEN synthetic = 1 THEN voucherRedemptions ELSE 0 END) AS syntheticVoucherRedemptions
        FROM evidence GROUP BY campaignId
      )
      SELECT campaign.id AS campaignId, campaign.slug, campaign.is_synthetic AS syntheticCampaign,
        (SELECT title FROM campaign_translations WHERE campaign_id = campaign.id AND locale = 'th-TH' LIMIT 1) AS titleThai,
        (SELECT title FROM campaign_translations WHERE campaign_id = campaign.id AND locale = 'en' LIMIT 1) AS titleEnglish,
        aggregated.* FROM aggregated JOIN campaigns campaign ON campaign.id = aggregated.campaignId
      ORDER BY campaign.slug LIMIT 201`)
        .bind(window.startUtc, window.endUtc, window.endUtc, window.endUtc, window.startUtc, window.endUtc,
          window.startUtc, window.endUtc).all<AttributionRow>(),
      db.prepare(`SELECT request.is_synthetic AS synthetic,
        SUM(CASE WHEN request.campaign_link_id IS NOT NULL THEN 1 ELSE 0 END) AS trackedLinkRequests,
        SUM(CASE WHEN request.campaign_link_id IS NULL AND request.self_reported_source IS NOT NULL THEN 1 ELSE 0 END) AS selfReportedOnlyRequests,
        SUM(CASE WHEN request.campaign_link_id IS NULL AND request.self_reported_source IS NULL THEN 1 ELSE 0 END) AS unattributedRequests,
        SUM(CASE WHEN request.campaign_link_id IS NOT NULL AND request.self_reported_source IS NOT NULL
          AND link.source != request.self_reported_source THEN 1 ELSE 0 END) AS sourceConflicts
        FROM reservation_requests request LEFT JOIN campaign_links link ON link.id = request.campaign_link_id
        WHERE request.created_at >= ? AND request.created_at < ? GROUP BY request.is_synthetic`)
        .bind(window.startUtc, window.endUtc).all<ReservationSourceGroup>(),
    ]);
    const campaigns = campaignRows.results.slice(0, 200).map((row) => ({
      campaignId: row.campaignId, slug: row.slug, titleThai: row.titleThai, titleEnglish: row.titleEnglish,
      syntheticCampaign: row.syntheticCampaign === 1,
      actual: { linkOpens: numeric(row.actualLinkOpens), qrOpens: numeric(row.actualQrOpens),
        reservationRequests: numeric(row.actualReservationRequests), confirmedReservations: numeric(row.actualConfirmedReservations),
        arrivedReservations: numeric(row.actualArrivedReservations), voucherRedemptions: numeric(row.actualVoucherRedemptions) },
      synthetic: { linkOpens: numeric(row.syntheticLinkOpens), qrOpens: numeric(row.syntheticQrOpens),
        reservationRequests: numeric(row.syntheticReservationRequests), confirmedReservations: numeric(row.syntheticConfirmedReservations),
        arrivedReservations: numeric(row.syntheticArrivedReservations), voucherRedemptions: numeric(row.syntheticVoucherRedemptions) },
      attributedRevenueSatang: null,
    }));
    const response = CampaignAttributionReportSchema.parse({
      period: { from, to, timeZone: "Asia/Bangkok", untilExclusiveUtc: window.untilExclusiveUtc },
      methodology: {
        linkRule: "server_redirect_open; not a person or visit",
        reservationRule: "matching active link parameter on this request only; not proof of a click or visit",
        voucherRule: "staff-recorded redemption count; no transaction amount inferred",
        sourcePrecedence: "matching active link parameter receives campaign association; self-reported source remains separate",
        conflictRule: "different direct-link and self-reported channels are counted as conflicts, not silently merged",
        attributedRevenueStatus: "unavailable without verified transaction-level campaign evidence",
        incrementalRevenueStatus: "not measured",
        causalContributionStatus: "not established",
      },
      actualReservationSources: reservationSourceTotals(sourceRows.results, 0),
      syntheticReservationSources: reservationSourceTotals(sourceRows.results, 1),
      campaigns,
      campaignsTruncated: campaignRows.results.length > 200,
    });
    context.header("Cache-Control", "no-store");
    return context.json(response);
  } catch {
    return apiFailure(context, "SERVICE_UNAVAILABLE", "Campaign attribution is temporarily unavailable.", 503);
  }
});

function reservationSourceTotals(rows: ReservationSourceGroup[], synthetic: number) {
  const row = rows.find((item) => item.synthetic === synthetic);
  return {
    trackedLinkRequests: numeric(row?.trackedLinkRequests),
    selfReportedOnlyRequests: numeric(row?.selfReportedOnlyRequests),
    unattributedRequests: numeric(row?.unattributedRequests),
    sourceConflicts: numeric(row?.sourceConflicts),
  };
}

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

function businessDates(from: string, to: string) {
  const days: string[] = [];
  for (let day = Date.parse(`${from}T00:00:00.000Z`), last = Date.parse(`${to}T00:00:00.000Z`); day <= last; day += 86400000) {
    days.push(new Date(day).toISOString().slice(0, 10));
  }
  return days;
}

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
