import { describe, expect, it } from "vitest";
import { AnalyticsFunnelReportSchema } from "../../packages/contracts/src";
import worker from "../../src/worker";

type Sources = { events?: Record<string, number>[]; reservations?: Record<string, number>[]; redemptions?: Record<string, number>[]; metrics?: Record<string, number | string | null>[] };

function environment(role: string, sources: Sources = {}) {
  const aggregates: Array<{ sql: string; values: unknown[] }> = [];
  const DB = {
    prepare(sql: string) {
      return { bind(...values: unknown[]) {
        return {
          first: async () => sql.includes("FROM sessions") ? {
            sessionId: "session", csrfToken: "csrf", id: "user", email: "synthetic@example.test", displayName: "Synthetic", role,
          } : null,
          all: async () => {
            if (sql.includes("FROM role_permissions")) return { results: role === "staff" ? [{ capability: "reservations:read" }] : role === "owner" || role === "manager" ? [{ capability: "analytics:read" }, { capability: "metrics:read" }] : [{ capability: "analytics:read" }] };
            aggregates.push({ sql, values });
            return { results: sql.includes("FROM analytics_events") ? sources.events ?? []
              : sql.includes("FROM reservation_requests") ? sources.reservations ?? []
                : sql.includes("FROM daily_metrics") ? sources.metrics ?? [] : sources.redemptions ?? [] };
          },
          run: async () => ({ meta: { changes: 1 } }),
        };
      } };
    },
  } as unknown as D1Database;
  return { environment: { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB } as unknown as Env, aggregates };
}

async function report(role: string, query = "from=2026-11-26&to=2026-11-27", sources: Sources = {}) {
  const setup = environment(role, sources);
  const response = await worker.request(`http://localhost/api/v1/admin/analytics/funnel?${query}`, {
    headers: role ? { cookie: "nonna_session=synthetic-session" } : {},
  }, setup.environment);
  return { response, ...setup };
}

describe("admin conversion funnel", () => {
  it("reports date-bounded synthetic totals and same-request confirmation and arrival rates", async () => {
    const { response, aggregates } = await report("marketing", undefined, {
      events: [{ synthetic: 1, sourceRecords: 12, pageViews: 5, menuViews: 2, menuItemInteractions: 4, galleryInteractions: 1, reservationStarts: 3, campaignLinkOpens: 0, qrCodeOpens: 0 }],
      reservations: [{ synthetic: 1, requests: 3, requestedGuests: 9, confirmedRequests: 2, arrivedParties: 1, arrivedPartySize: 3 }],
      redemptions: [{ synthetic: 1, redemptions: 1 }],
    });
    expect(response.status).toBe(200);
    const body = AnalyticsFunnelReportSchema.parse(await response.json());
    expect(body.period).toMatchObject({ from: "2026-11-26", to: "2026-11-27", timeZone: "Asia/Bangkok", untilExclusiveUtc: "2026-11-27T17:00:00.000Z" });
    expect(body.synthetic).toMatchObject({
      hasRecords: true,
      engagement: { pageViews: 5, menuViews: 2, menuItemInteractions: 4, reservationStarts: 3 },
      reservationCohort: { requests: 3, requestedGuests: 9, confirmedRequests: 2, confirmationRate: 2 / 3, arrivedParties: 1, arrivedPartySize: 3, arrivalRate: 0.5 },
      redemptions: 1,
    });
    expect(body.actual).toMatchObject({ hasRecords: false, reservationCohort: { requests: 0, confirmationRate: null, arrivalRate: null } });
    expect(body.financials.actual.status).toBe("restricted");
    expect(body.financials.synthetic.status).toBe("restricted");
    expect(aggregates[0]?.values).toEqual(["2026-11-25T17:00:00.000Z", "2026-11-27T17:00:00.000Z"]);
    expect(aggregates[1]?.values).toEqual(["2026-11-27T17:00:00.000Z", "2026-11-27T17:00:00.000Z", "2026-11-27T17:00:00.000Z", "2026-11-25T17:00:00.000Z", "2026-11-27T17:00:00.000Z"]);
  });

  it("requires analytics capability and rejects invalid or oversized date windows before querying aggregates", async () => {
    const anonymous = await worker.request("http://localhost/api/v1/admin/analytics/funnel?from=2026-11-26&to=2026-11-27", {}, environment("marketing").environment);
    expect(anonymous.status).toBe(401);
    const staff = await report("staff");
    expect(staff.response.status).toBe(403);
    expect(staff.aggregates).toHaveLength(0);
    const invalid = await report("marketing", "from=2026-02-30&to=2026-03-01");
    expect(invalid.response.status).toBe(400);
    expect(invalid.aggregates).toHaveLength(0);
    const oversized = await report("marketing", "from=2026-01-01&to=2026-04-05");
    expect(oversized.response.status).toBe(400);
    expect(oversized.aggregates).toHaveLength(0);
  });

  it("keeps zero-denominator rates unavailable", async () => {
    const { response } = await report("marketing", undefined, {
      reservations: [{ synthetic: 1, requests: 0, requestedGuests: 0, confirmedRequests: 0, arrivedParties: 0, arrivedPartySize: 0 }],
    });
    const body = AnalyticsFunnelReportSchema.parse(await response.json());
    expect(body.synthetic.reservationCohort).toMatchObject({ confirmationRate: null, arrivalRate: null });
  });

  it("reports only owner-approved verified actuals and keeps nulls distinct from zero", async () => {
    const { response, aggregates } = await report("manager", "from=2026-11-26&to=2026-11-26", {
      metrics: [{ valueBasis: "actual", recordDays: 1, revenueDays: 1, revenueSatang: 0, transactionDays: 1, transactionCount: 0, guestDays: 0, guestCount: null, marketingCostDays: 1, adCostSatang: 1200 }],
    });
    const body = AnalyticsFunnelReportSchema.parse(await response.json());
    expect(body.financials.actual).toMatchObject({ status: "partial", periodDays: 1, revenueSatang: 0, transactionCount: 0, guestCount: null, adCostSatang: 1200, guestDays: 0 });
    const query = aggregates.find((item) => item.sql.includes("FROM daily_metrics"))?.sql;
    expect(query).toContain("revision.revision = metric.approved_revision");
    expect(query).toContain("revision.verification_state = 'verified'");
  });
});
