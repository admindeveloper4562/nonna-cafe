import { describe, expect, it } from "vitest";
import { AdminReportSchema } from "../../packages/contracts/src";
import worker from "../../src/worker";

type Rows = {
  events?: Record<string, string | number | null>[];
  reservations?: Record<string, string | number | null>[];
  feedback?: Record<string, string | number | null>[];
  financials?: Record<string, string | number | null>[];
  campaigns?: Record<string, string | number | null>[];
};

function setup(role: string, rows: Rows = {}) {
  const queries: string[] = [];
  const DB = {
    prepare(sql: string) {
      return { bind() {
        return {
          first: async () => sql.includes("FROM sessions") ? {
            sessionId: "report-session", csrfToken: "report-csrf", id: "report-user", email: "report@example.test", displayName: "Report", role,
          } : null,
          all: async () => {
            if (sql.includes("FROM role_permissions")) return { results: role === "staff" ? [{ capability: "reservations:read" }]
              : [{ capability: "analytics:read" }, ...(role === "owner" || role === "manager" ? [{ capability: "metrics:read" }] : []),
                ...(role === "owner" || role === "manager" || role === "marketing" ? [{ capability: "feedback:aggregate" }] : [])] };
            queries.push(sql);
            if (sql.includes("WITH evidence AS")) return { results: rows.campaigns ?? [] };
            if (sql.includes("FROM analytics_events")) return { results: rows.events ?? [] };
            if (sql.includes("FROM reservation_requests")) return { results: rows.reservations ?? [] };
            if (sql.includes("FROM redemptions")) return { results: [] };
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

async function request(role: string, params: string, rows: Rows = {}) {
  const test = setup(role, rows);
  const response = await worker.request(`http://localhost/api/v1/admin/reports?${params}`, {
    headers: role ? { cookie: "nonna_session=synthetic-session" } : {},
  }, test.environment);
  return { response, ...test };
}

describe("bounded administration reports", () => {
  it("aggregates daily records with completeness and approved financial provenance", async () => {
    const { response } = await request("manager", "from=2026-11-26&to=2026-11-27&type=daily&basis=synthetic", {
      events: [{ day: "2026-11-26", synthetic: 1, eventRecords: 3, pageViews: 2, menuViews: 1 }],
      reservations: [{ day: "2026-11-26", synthetic: 1, reservationRequests: 2, confirmedRequests: 1, arrivedReservations: 0, requestedPartySize: 5, arrivedPartySizeBooked: 0 }],
      feedback: [{ day: "2026-11-26", synthetic: 1, reviewedFeedback: 2, ratingTotal: 9 }],
      financials: [{ day: "2026-11-26", valueBasis: "synthetic", revenueSatang: 25000, transactions: 2, guests: null, marketingCostSatang: 1000, sourceType: "manual", verificationState: "unverified", revision: 2 }],
    });
    expect(response.status).toBe(200);
    const report = AdminReportSchema.parse(await response.json());
    expect(report.period.granularity).toBe("daily");
    expect(report.rows).toHaveLength(2);
    expect(report.rows[0]).toMatchObject({ period: "2026-11-26", basis: "synthetic", pageViews: 2,
      reservationRequests: 2, confirmedRequests: 1, reviewedFeedback: 2, averageFeedbackRating: 4.5,
      financialStatus: "partial", recordDays: 1, revenueSatang: 25000, guests: null, sourceTypes: ["manual"], revisionCount: 1 });
    expect(report.rows[1]).toMatchObject({ period: "2026-11-27", pageViews: null, financialStatus: "unavailable", revenueSatang: null });
  });

  it("returns actual comparison data without financial columns to marketing, and restricts detailed finance reports", async () => {
    const { response, queries } = await request("marketing", "from=2026-11-26&to=2026-11-26&type=daily&basis=actual", {
      events: [{ day: "2026-11-26", synthetic: 0, eventRecords: 1, pageViews: 1, menuViews: 0 }],
    });
    const report = AdminReportSchema.parse(await response.json());
    expect(report.rows[0]).toMatchObject({ basis: "actual", pageViews: 1, financialStatus: "restricted", revenueSatang: null, recordDays: null });
    expect(queries.some((sql) => sql.includes("FROM daily_metrics"))).toBe(false);
    const denied = await request("marketing", "from=2026-11-26&to=2026-11-26&type=financial");
    expect(denied.response.status).toBe(403);
    expect(denied.queries).toHaveLength(0);
  });

  it("aggregates weekly and monthly buckets over the selected Bangkok dates", async () => {
    const rows = { events: [
      { day: "2026-11-26", synthetic: 1, eventRecords: 2, pageViews: 2, menuViews: 1 },
      { day: "2026-11-27", synthetic: 1, eventRecords: 3, pageViews: 1, menuViews: 0 },
    ] };
    const weekly = await request("manager", "from=2026-11-26&to=2026-11-27&type=weekly&basis=synthetic", rows);
    const week = AdminReportSchema.parse(await weekly.response.json());
    expect(week.rows).toHaveLength(1);
    expect(week.rows[0]).toMatchObject({ period: "2026-11-26..2026-11-27", expectedDays: 2, eventRecords: 5, pageViews: 3 });

    const monthly = await request("manager", "from=2026-11-26&to=2026-11-27&type=monthly&basis=synthetic", rows);
    const month = AdminReportSchema.parse(await monthly.response.json());
    expect(month.rows).toHaveLength(1);
    expect(month.rows[0]).toMatchObject({ period: "2026-11", expectedDays: 2, eventRecords: 5, pageViews: 3 });
  });

  it("supports CSV only after authorization and escapes formula-leading campaign names", async () => {
    const { response } = await request("marketing", "from=2026-11-26&to=2026-11-27&type=campaign&format=csv&basis=synthetic", {
      campaigns: [{ campaignId: "campaign-1", campaignSlug: "=HYPERLINK(\"https://bad.example\")", synthetic: 1,
        linkOpens: 2, qrOpens: 1, reservationRequests: 1, confirmedRequests: 1, arrivedReservations: 0, redemptions: 1 }],
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(await response.text()).toContain("'=HYPERLINK(" );
    expect((await request("", "from=2026-11-26&to=2026-11-27&type=daily")).response.status).toBe(401);
    expect((await request("marketing", "from=2026-01-01&to=2026-05-01&type=daily")).response.status).toBe(400);
  });
});
