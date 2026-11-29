import { describe, expect, it } from "vitest";
import { AnalyticsTrendReportSchema } from "../../packages/contracts/src";
import worker from "../../src/worker";

type QueryRows = {
  events?: Record<string, string | number | null>[];
  requests?: Record<string, string | number | null>[];
  states?: Record<string, string | number | null>[];
  feedback?: Record<string, string | number | null>[];
  financials?: Record<string, string | number | null>[];
};

function setup(role: string, rows: QueryRows = {}) {
  const queries: string[] = [];
  const DB = {
    prepare(sql: string) {
      return { bind() {
        return {
          first: async () => sql.includes("FROM sessions") ? {
            sessionId: "test-session", csrfToken: "test-csrf", id: "test-user", email: "test@example.test", displayName: "Test", role,
          } : null,
          all: async () => {
            if (sql.includes("FROM role_permissions")) return { results: role === "staff" ? [{ capability: "reservations:read" }]
              : [{ capability: "analytics:read" }, ...(role === "owner" || role === "manager" ? [{ capability: "metrics:read" }] : [])] };
            queries.push(sql);
            if (sql.includes("FROM analytics_events")) return { results: rows.events ?? [] };
            if (sql.includes("FROM reservation_requests")) return { results: rows.requests ?? [] };
            if (sql.includes("FROM reservation_events")) return { results: rows.states ?? [] };
            if (sql.includes("FROM customer_feedback")) return { results: rows.feedback ?? [] };
            if (sql.includes("FROM daily_metrics")) return { results: rows.financials ?? [] };
            return { results: [] };
          },
          run: async () => ({ meta: { changes: 1 } }),
        };
      } };
    },
  } as unknown as D1Database;
  return { environment: { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB } as unknown as Env, queries };
}

async function request(role: string, range = "from=2026-11-26&to=2026-11-27", rows: QueryRows = {}) {
  const test = setup(role, rows);
  const response = await worker.request(`http://localhost/api/v1/admin/analytics/trends?${range}`, {
    headers: role ? { cookie: "nonna_session=synthetic-session" } : {},
  }, test.environment);
  return { response, ...test };
}

describe("bounded analytics trends", () => {
  it("returns Bangkok daily points with unknown telemetry separated from zero and finance role-gated", async () => {
    const { response, queries } = await request("owner", undefined, {
      events: [{ day: "2026-11-26", synthetic: 1, eventRecords: 3, pageViews: 2, menuViews: 1 }],
      requests: [{ day: "2026-11-27", synthetic: 1, reservationRequests: 2 }],
      states: [{ day: "2026-11-27", synthetic: 1, confirmations: 1, arrivals: 0 }],
      feedback: [{ day: "2026-11-27", synthetic: 1, reviewedFeedback: 2, averageFeedbackRating: 4.5 }],
      financials: [{ day: "2026-11-26", valueBasis: "synthetic", revenueSatang: 25000, transactions: 2, guests: null, marketingCostSatang: 1000 }],
    });
    expect(response.status).toBe(200);
    const report = AnalyticsTrendReportSchema.parse(await response.json());
    expect(report.period).toEqual({ from: "2026-11-26", to: "2026-11-27", timeZone: "Asia/Bangkok" });
    expect(report.synthetic).toMatchObject([
      { date: "2026-11-26", eventRecords: 3, pageViews: 2, menuViews: 1, reservationRequests: 0 },
      { date: "2026-11-27", eventRecords: 0, pageViews: null, menuViews: null, reservationRequests: 2, confirmations: 1, reviewedFeedback: 2, averageFeedbackRating: 4.5 },
    ]);
    expect(report.financials).toMatchObject({ status: "available", synthetic: [
      { date: "2026-11-26", recordPresent: true, revenueSatang: 25000, guests: null },
      { date: "2026-11-27", recordPresent: false, revenueSatang: null },
    ] });
    expect(queries.every((sql) => sql.includes("GROUP BY") || sql.includes("FROM daily_metrics"))).toBe(true);
  });

  it("hides financial trend rows from marketing and rejects invalid ranges before querying", async () => {
    const marketing = await request("marketing");
    expect(marketing.response.status).toBe(200);
    expect((await marketing.response.json() as { financials: unknown }).financials).toEqual({ status: "restricted", actual: null, synthetic: null });
    expect(marketing.queries.some((sql) => sql.includes("daily_metrics"))).toBe(false);

    const invalid = await request("marketing", "from=2026-01-01&to=2026-05-01");
    expect(invalid.response.status).toBe(400);
    expect(invalid.queries).toHaveLength(0);
    expect((await request("")).response.status).toBe(401);
    expect((await request("staff")).response.status).toBe(403);
  });
});
