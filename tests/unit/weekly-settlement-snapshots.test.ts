import { describe, expect, it } from "vitest";
import worker from "../../src/worker";
import { previousBangkokWeek, weeklySettlementCron } from "../../src/modules/weekly-settlement-snapshots";

type SnapshotRow = {
  weekStartDate: string;
  weekEndDate: string;
  preparedAt: string;
  scheduledTime: string;
  cronExpression: string;
  reportJson: string;
};

function environment(capabilities = ["analytics:read", "metrics:read"]) {
  let snapshot: SnapshotRow | null = null;
  let inserts = 0;
  const DB = {
    prepare(sql: string) {
      const makeStatement = (values: unknown[] = []) => ({
        bind: (...boundValues: unknown[]) => makeStatement(boundValues),
        first: async () => {
          if (sql.includes("FROM sessions")) return {
            sessionId: "report-session", csrfToken: "report-csrf", id: "report-user",
            email: "report@example.test", displayName: "Report", role: "owner",
          };
          if (sql.includes("FROM weekly_settlement_report_snapshots")) return snapshot;
          return null;
        },
        all: async () => {
          if (sql.includes("FROM role_permissions")) return { results: [
            ...capabilities.map((capability) => ({ capability })),
          ] };
          if (sql.includes("FROM service_days WHERE") && sql.includes("business_date")) return { results: [{ day: "2026-12-01" }] };
          return { results: [] };
        },
        run: async () => {
          if (sql.includes("INSERT INTO weekly_settlement_report_snapshots")) {
            inserts += 1;
            snapshot ??= {
              weekStartDate: String(values[0]), weekEndDate: String(values[1]), preparedAt: String(values[2]),
              scheduledTime: String(values[3]), cronExpression: String(values[4]), reportJson: String(values[5]),
            };
          }
          return { meta: { changes: 1 } };
        },
      });
      return makeStatement();
    },
  } as unknown as D1Database;
  return {
    DB,
    counters: () => ({ inserts }),
    requestEnvironment: { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB } as unknown as Env,
  };
}

describe("weekly settlement report preparation", () => {
  it("derives the prior Monday–Sunday window in Bangkok from the scheduled UTC instant", () => {
    expect(previousBangkokWeek(Date.parse("2026-12-06T17:15:00.000Z"))).toEqual({
      weekStartDate: "2026-11-30", weekEndDate: "2026-12-06",
    });
    expect(previousBangkokWeek(Date.parse("2027-01-03T17:15:00.000Z"))).toEqual({
      weekStartDate: "2026-12-28", weekEndDate: "2027-01-03",
    });
  });

  it("persists one immutable-provenance aggregate and returns it on duplicate schedules", async () => {
    const test = environment();
    const scheduledTime = Date.parse("2026-12-06T17:15:00.000Z");
    const event = { scheduledTime, cron: weeklySettlementCron };

    await worker.scheduled(event, test.requestEnvironment);
    await worker.scheduled(event, test.requestEnvironment);

    expect(test.counters().inserts).toBe(1);
    const response = await worker.request("http://localhost/api/v1/admin/reports/prepared-weekly", {
      headers: { cookie: "nonna_session=synthetic-session" },
    }, test.requestEnvironment);
    expect(response.status).toBe(200);
    const body = await response.json() as {
      weekStartDate: string; weekEndDate: string; preparedAt: string; scheduledTime: string;
      cronExpression: string; report: { basis: string; type: string; period: { from: string; to: string; granularity: string };
        rows: Array<{ depositSettledSatang: number | null }> };
    };
    expect(body).toMatchObject({
      weekStartDate: "2026-11-30", weekEndDate: "2026-12-06",
      scheduledTime: "2026-12-06T17:15:00.000Z", cronExpression: weeklySettlementCron,
      report: { type: "settlement", basis: "synthetic", period: {
        from: "2026-11-30", to: "2026-12-06", granularity: "weekly",
      } },
    });
    expect(body.preparedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    expect(body.report.rows[0]?.depositSettledSatang).toBe(0);
    expect(JSON.stringify(body)).not.toContain("report@example.test");
  });

  it("does not persist an unrelated cron and restricts retrieval to finance-capable roles", async () => {
    const test = environment();
    await worker.scheduled({ scheduledTime: Date.parse("2026-12-06T17:15:00.000Z"), cron: "0 0 * * *" }, test.requestEnvironment);
    expect(test.counters().inserts).toBe(0);
    const marketing = environment(["analytics:read"]);
    const response = await worker.request("http://localhost/api/v1/admin/reports/prepared-weekly", {
      headers: { cookie: "nonna_session=synthetic-session" },
    }, marketing.requestEnvironment);
    expect(response.status).toBe(403);
  });
});
