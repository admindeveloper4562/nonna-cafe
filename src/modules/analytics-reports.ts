import { Hono } from "hono";
import { AnalyticsFunnelQuerySchema, AnalyticsFunnelReportSchema } from "../../packages/contracts/src";
import { analyticsPeriod } from "../marketing/analytics-period";
import { apiFailure, getActor, hasCapability, type RequestEnvironment } from "./auth";

type Group = { synthetic: number; sourceRecords?: number; pageViews?: number; menuViews?: number; menuItemInteractions?: number;
  galleryInteractions?: number; reservationStarts?: number; campaignLinkOpens?: number; qrCodeOpens?: number;
  requests?: number; requestedGuests?: number; confirmedRequests?: number; arrivedParties?: number; arrivedPartySize?: number; redemptions?: number };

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
    const [eventRows, reservationRows, redemptionRows] = await Promise.all([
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
    ]);
    const response = AnalyticsFunnelReportSchema.parse({
      period: { from, to, timeZone: "Asia/Bangkok", untilExclusiveUtc: window.untilExclusiveUtc },
      actual: dataset(0, eventRows.results, reservationRows.results, redemptionRows.results),
      synthetic: dataset(1, eventRows.results, reservationRows.results, redemptionRows.results),
      financials: { status: "unavailable", reason: "daily_financial_records_not_available", transactionCount: null, revenueSatang: null },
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

function numeric(value: number | undefined) { return value == null ? 0 : Number(value); }
function ratio(numerator: number, denominator: number) { return denominator === 0 ? null : numerator / denominator; }
