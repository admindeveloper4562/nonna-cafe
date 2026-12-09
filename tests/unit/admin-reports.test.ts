import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { AdminReportQuerySchema, AdminReportSchema } from "../../packages/contracts/src";
import { digest } from "../../src/modules/auth";
import { prepareWeeklySettlementSnapshot, weeklySettlementCron } from "../../src/modules/weekly-settlement-snapshots";
import worker from "../../src/worker";

type Rows = {
  events?: Record<string, string | number | null>[];
  reservations?: Record<string, string | number | null>[];
  feedback?: Record<string, string | number | null>[];
  financials?: Record<string, string | number | null>[];
  campaigns?: Record<string, string | number | null>[];
  serviceDays?: Record<string, string | number | null>[];
  settlements?: Record<string, string | number | null>[];
  deposits?: Record<string, string | number | null>[];
  refunds?: Record<string, string | number | null>[];
  discounts?: Record<string, string | number | null>[];
  orderChanges?: Record<string, string | number | null>[];
  recoveries?: Record<string, string | number | null>[];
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
            if (sql.includes("FROM service_days WHERE business_date")) return { results: rows.serviceDays ?? [] };
            if (sql.includes("FROM service_day_attributions attribution")) return { results: rows.settlements ?? [] };
            if (sql.includes("FROM private_event_deposits deposit")) return { results: rows.deposits ?? [] };
            if (sql.includes("bill_refunds refund")) return { results: rows.refunds ?? [] };
            if (sql.includes("FROM bill_adjustments adjustment")) return { results: rows.discounts ?? [] };
            if (sql.includes("FROM order_change_history change")) return { results: rows.orderChanges ?? [] };
            if (sql.includes("FROM service_day_recoveries recovery")) return { results: rows.recoveries ?? [] };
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
  it("allows a bounded year for aggregate reports while retaining the daily range limit", () => {
    const year = { from: "2024-01-01", to: "2024-12-31" };
    expect(AdminReportQuerySchema.safeParse({ ...year, type: "monthly" }).success).toBe(true);
    expect(AdminReportQuerySchema.safeParse({ ...year, type: "weekly" }).success).toBe(true);
    expect(AdminReportQuerySchema.safeParse({ ...year, type: "settlement" }).success).toBe(true);
    expect(AdminReportQuerySchema.safeParse({ ...year, type: "daily" }).success).toBe(false);
    expect(AdminReportQuerySchema.safeParse({ from: "2020-01-01", to: "2029-12-31", type: "yearly" }).success).toBe(true);
    expect(AdminReportQuerySchema.safeParse({ from: "2020-01-01", to: "2029-12-31", type: "quarterly" }).success).toBe(true);
    expect(AdminReportQuerySchema.safeParse({ from: "2010-01-01", to: "2021-01-01", type: "yearly" }).success).toBe(false);
    expect(AdminReportQuerySchema.safeParse({ from: "2024-01-01", to: "2025-01-01", type: "monthly" }).success).toBe(false);
    expect(AdminReportQuerySchema.safeParse({ ...year, type: "quarterly", comparison: "previous_period" }).success).toBe(true);
    expect(AdminReportQuerySchema.safeParse({ from: "2024-01-01", to: "2024-01-02", type: "daily", comparison: "previous_period" }).success).toBe(false);
  });

  it("builds month buckets for a leap-year report from the existing daily sources", async () => {
    const { response } = await request("manager", "from=2024-01-01&to=2024-12-31&type=monthly&basis=synthetic");
    expect(response.status).toBe(200);
    const report = AdminReportSchema.parse(await response.json());
    expect(report.rows).toHaveLength(12);
    expect(report.rows[0]).toMatchObject({ period: "2024-01", expectedDays: 31, basis: "synthetic" });
    expect(report.rows[1]).toMatchObject({ period: "2024-02", expectedDays: 29, basis: "synthetic" });
    expect(report.rows.at(-1)).toMatchObject({ period: "2024-12", expectedDays: 31, basis: "synthetic" });
  });

  it("groups quarter and year reports by calendar boundaries while counting only selected days", async () => {
    const quarter = await request("manager", "from=2024-03-31&to=2024-04-01&type=quarterly&basis=synthetic", {
      events: [
        { day: "2024-03-31", synthetic: 1, eventRecords: 1, pageViews: 1, menuViews: 0 },
        { day: "2024-04-01", synthetic: 1, eventRecords: 2, pageViews: 2, menuViews: 0 },
      ],
    });
    expect(quarter.response.status).toBe(200);
    const quarterReport = AdminReportSchema.parse(await quarter.response.json());
    expect(quarterReport.period.granularity).toBe("quarterly");
    expect(quarterReport.rows).toHaveLength(2);
    expect(quarterReport.rows.map(({ period, expectedDays, eventRecords }) => ({ period, expectedDays, eventRecords }))).toEqual([
      { period: "2024-Q1", expectedDays: 1, eventRecords: 1 },
      { period: "2024-Q2", expectedDays: 1, eventRecords: 2 },
    ]);

    const year = await request("manager", "from=2024-12-31&to=2025-01-01&type=yearly&basis=synthetic");
    expect(year.response.status).toBe(200);
    const yearReport = AdminReportSchema.parse(await year.response.json());
    expect(yearReport.period.granularity).toBe("yearly");
    expect(yearReport.rows.map(({ period, expectedDays }) => ({ period, expectedDays }))).toEqual([
      { period: "2024", expectedDays: 1 }, { period: "2025", expectedDays: 1 },
    ]);
  });

  it("compares a quarterly period with the immediately preceding equal-length period and preserves unknown values", async () => {
    const rows = {
      events: [
        { day: "2023-12-31", synthetic: 1, eventRecords: 1, pageViews: 1, menuViews: 0 },
        { day: "2024-01-01", synthetic: 1, eventRecords: 2, pageViews: 2, menuViews: 0 },
      ],
      financials: [{ day: "2024-01-01", valueBasis: "synthetic", revenueSatang: 0, transactions: 0, guests: 0,
        marketingCostSatang: 0, sourceType: "manual", verificationState: "verified", revision: 1 }],
    };
    const result = await request("manager", "from=2024-01-01&to=2024-03-31&type=quarterly&basis=synthetic&comparison=previous_period", rows);
    expect(result.response.status).toBe(200);
    const report = AdminReportSchema.parse(await result.response.json());
    expect(report.rows[0]).toMatchObject({ period: "2024-Q1", expectedDays: 91, eventRecords: 2, revenueSatang: 0 });
    expect(report.comparison).toMatchObject({ from: "2023-10-02", to: "2023-12-31" });
    expect(report.comparison?.rows[0]).toMatchObject({ period: "2023-Q4", expectedDays: 91, eventRecords: 1,
      revenueSatang: null, financialStatus: "unavailable" });

    const csvResult = await request("manager", "from=2024-01-01&to=2024-03-31&type=quarterly&basis=synthetic&comparison=previous_period&format=csv", rows);
    const csv = await csvResult.response.text();
    expect(csv).toContain('"Previous period ICT","2023-10-02..2023-12-31"');
    expect(csv).toContain('"period_set","period_ict"');
    expect(csv).toContain('"current","2024-Q1","synthetic"');
    expect(csv).toContain('"previous_period","2023-Q4","synthetic"');
  });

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

  it("reports weekly settlement from verified allocations without counting recovery twice", async () => {
    const { response, queries } = await request("manager", "from=2026-11-26&to=2026-11-27&type=settlement&basis=synthetic", {
      serviceDays: [{ day: "2026-11-26" }, { day: "2026-11-27" }],
      settlements: [{ day: "2026-11-26", verifiedPayments: 2, cashReceivedSatang: 50000, cashChangeSatang: 10000,
        settledRevenueSatang: 40000, depositSettledSatang: 10000, cashSettledSatang: 30000,
        bankTransferSettledSatang: 10000, tipSatang: 2000 }],
      deposits: [{ day: "2026-11-26", cashReceivedSatang: 5000, cashChangeSatang: 500, depositHeldSatang: 8000 }],
      refunds: [{ day: "2026-11-27", refundSatang: 1000, refundedTipSatang: 100 }],
      discounts: [{ day: "2026-11-26", discountSatang: 500 }],
      orderChanges: [{ day: "2026-11-27", cancelledOrders: 1, replacedOrders: 1 }],
      recoveries: [{ day: "2026-11-26", recoveredPayments: 1 }],
    });
    expect(response.status).toBe(200);
    const report = AdminReportSchema.parse(await response.json());
    expect(report.period.granularity).toBe("weekly");
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0]).toMatchObject({ basis: "synthetic", period: "2026-11-26..2026-11-27",
      settledRevenueSatang: 40000, cashReceivedSatang: 55000, cashChangeSatang: 10500, cashSettledSatang: 30000,
      bankTransferSettledSatang: 10000, tipSatang: 2000, refundSatang: 1000, refundedTipSatang: 100,
      discountSatang: 500, depositSettledSatang: 10000, depositHeldSatang: 8000, verifiedPayments: 2, cancelledOrders: 1,
      replacedOrders: 1, recoveredPayments: 1 });
    expect(report.definitions.join(" ")).toContain("Recovery เป็นจำนวนอ้างอิง ไม่ถูกนับเป็นรายได้ซ้ำ");
    expect(queries.some((sql) => sql.includes("payment.status = 'verified'") && sql.includes("bill_payment_allocations"))).toBe(true);
    expect(queries.some((sql) => sql.includes("service_day_refund_attributions")
      && sql.includes("day.business_date >= ?") && sql.includes("day.business_date <= ?"))).toBe(true);
    expect(queries.some((sql) => sql.includes("private_event_deposit_id IS NULL"))).toBe(true);
  });

  it("labels synthetic-only settlement and describes applied versus held deposits in CSV", async () => {
    const rows = {
      serviceDays: [{ day: "2026-11-26" }],
      settlements: [{ day: "2026-11-26", verifiedPayments: 1, cashReceivedSatang: 0, cashChangeSatang: 0,
        settledRevenueSatang: 40000, depositSettledSatang: 10000, cashSettledSatang: 30000,
        bankTransferSettledSatang: 10000, tipSatang: 0 }],
      deposits: [{ day: "2026-11-26", cashReceivedSatang: 5000, cashChangeSatang: 0, depositHeldSatang: 8000 }],
    };
    const { response } = await request("manager", "from=2026-11-26&to=2026-11-26&type=settlement&basis=both", rows);
    expect(response.status).toBe(200);
    const report = AdminReportSchema.parse(await response.json());
    expect(report.basis).toBe("synthetic");
    expect(report.rows[0]).toMatchObject({ basis: "synthetic", depositSettledSatang: 10000, depositHeldSatang: 8000 });
    expect(report.definitions.join(" ")).toContain("Applied event deposits are included in settled revenue and shown as a subset");
    expect(report.definitions.join(" ")).toContain("Held or owner-review deposits are not revenue until applied");

    const { response: csvResponse } = await request("manager",
      "from=2026-11-26&to=2026-11-26&type=settlement&basis=both&format=csv", rows);
    const csv = await csvResponse.text();
    expect(csv).toContain('"Source basis","synthetic"');
    expect(csv).toContain("event_deposit_credit_applied_subset_of_settled_revenue_satang");
    expect(csv).toContain("verified_event_deposit_held_unapplied_at_receipt_service_day_satang");
    expect(csv).not.toContain("verified_event_deposit_satang_unavailable");
  });

  it("excludes actual service-day rows from every synthetic settlement source", async () => {
    const sqlite = new DatabaseSync(":memory:");
    const now = new Date().toISOString();
    const token = "synthetic-session";
    const queries: string[] = [];
    sqlite.exec(`
      CREATE TABLE users (id TEXT, email TEXT, display_name TEXT, role TEXT, status TEXT, auth_provider TEXT);
      CREATE TABLE sessions (id TEXT, user_id TEXT, token_hash TEXT, csrf_token TEXT, issued_at TEXT,
        expires_at TEXT, last_seen_at TEXT, revoked_at TEXT, auth_method TEXT);
      CREATE TABLE employee_records (id TEXT, user_id TEXT, employment_status TEXT, classification TEXT);
      CREATE TABLE employee_auth_credentials (employee_record_id TEXT, activated_at TEXT, pin_hash TEXT);
      CREATE TABLE role_permissions (role TEXT, capability TEXT);
      CREATE TABLE service_days (id TEXT, business_date TEXT, is_synthetic INTEGER);
      CREATE TABLE actual_service_days (id TEXT, business_date TEXT, status TEXT, revision INTEGER);
      CREATE TABLE service_day_attributions (id TEXT, service_day_id TEXT, event_type TEXT, entity_id TEXT, is_synthetic INTEGER);
      CREATE TABLE bills (id TEXT, is_synthetic INTEGER);
      CREATE TABLE bill_payments (id TEXT, bill_id TEXT, method TEXT, status TEXT, received_amount_satang INTEGER,
        change_satang INTEGER, private_event_deposit_id TEXT);
      CREATE TABLE bill_payment_allocations (payment_id TEXT, amount_satang INTEGER, tip_satang INTEGER);
      CREATE TABLE private_event_deposits (id TEXT, is_synthetic INTEGER, received_service_day_id TEXT, method TEXT,
        received_amount_satang INTEGER, change_satang INTEGER, amount_satang INTEGER, status TEXT);
      CREATE TABLE service_day_refund_attributions (refund_id TEXT, service_day_id TEXT, method TEXT, amount_satang INTEGER, occurred_at TEXT);
      CREATE TABLE bill_refunds (id TEXT, bill_id TEXT, amount_satang INTEGER, tip_satang INTEGER);
      CREATE TABLE bill_adjustments (bill_id TEXT, amount_satang INTEGER, created_at TEXT);
      CREATE TABLE orders (id TEXT, is_synthetic INTEGER);
      CREATE TABLE order_change_history (source_order_id TEXT, action TEXT, created_at TEXT);
      CREATE TABLE service_day_recoveries (service_day_id TEXT, payment_id TEXT);
      CREATE TABLE weekly_settlement_report_snapshots (week_start_date TEXT PRIMARY KEY, week_end_date TEXT,
        prepared_at TEXT, scheduled_time TEXT, cron_expression TEXT, report_json TEXT);
    `);
    const statement = sqlite.prepare.bind(sqlite);
    statement("INSERT INTO users VALUES ('manager','manager@example.test','Manager','manager','active','development')").run();
    statement("INSERT INTO sessions VALUES ('session','manager',?,?,?, ?,?,NULL,'development')")
      .run(createHash("sha256").update(token).digest("hex"), "csrf", now,
        new Date(Date.now() + 60_000).toISOString(), now);
    statement("INSERT INTO role_permissions VALUES ('manager','analytics:read'),('manager','metrics:read')").run();
    statement("INSERT INTO service_days VALUES ('synthetic-day','2026-11-27',1),('legacy-actual-decoy','2026-11-27',0)").run();
    statement("INSERT INTO actual_service_days VALUES ('actual-day','2026-11-27','closed',3)").run();
    statement("INSERT INTO bills VALUES ('synthetic-bill',1),('actual-bill',0)").run();
    statement("CREATE TABLE bill_payment_reversals(id TEXT PRIMARY KEY,bill_id TEXT,payment_id TEXT,amount_satang INTEGER,tip_satang INTEGER)").run();
    statement(`INSERT INTO bill_payments VALUES
      ('synthetic-payment','synthetic-bill','cash','verified',12000,2000,NULL),
      ('actual-payment','actual-bill','cash','verified',100000,0,NULL)`).run();
    statement(`INSERT INTO bill_payment_allocations VALUES
      ('synthetic-payment',10000,0),('actual-payment',90000,0)`).run();
    statement(`INSERT INTO service_day_attributions VALUES
      ('synthetic-attribution','synthetic-day','payment.verified','synthetic-payment',1),
      ('actual-attribution','actual-day','payment.verified','actual-payment',0)`).run();
    statement(`INSERT INTO private_event_deposits VALUES
      ('synthetic-deposit',1,'synthetic-day','cash',3000,0,3000,'verified_held'),
      ('actual-deposit',0,'actual-day','cash',80000,0,80000,'verified_held')`).run();
    statement(`INSERT INTO bill_refunds VALUES
      ('synthetic-refund','synthetic-bill',1000,100),('actual-refund','actual-bill',7000,700)`).run();
    statement(`INSERT INTO service_day_refund_attributions VALUES
      ('synthetic-refund','synthetic-day','cash',1000,'2026-11-26T08:00:00.000Z'),
      ('actual-refund','actual-day','cash',7000,'2026-11-27T08:00:00.000Z')`).run();
    statement(`INSERT INTO bill_adjustments VALUES
      ('synthetic-bill',500,'2026-11-26T08:00:00.000Z'),('actual-bill',9000,'2026-11-27T08:00:00.000Z')`).run();
    statement("INSERT INTO orders VALUES ('synthetic-order',1),('actual-order',0)").run();
    statement(`INSERT INTO order_change_history VALUES
      ('synthetic-order','customer_cancel','2026-11-26T08:00:00.000Z'),
      ('synthetic-order','customer_edit','2026-11-26T08:01:00.000Z'),
      ('actual-order','customer_cancel','2026-11-27T08:00:00.000Z'),
      ('actual-order','customer_edit','2026-11-27T08:01:00.000Z')`).run();
    statement(`INSERT INTO service_day_recoveries VALUES
      ('synthetic-day','synthetic-payment'),('actual-day','actual-payment')`).run();

    const DB = {
      prepare(sql: string) {
        let values: unknown[] = [];
        const prepared = {
          bind(...next: unknown[]) { values = next; return prepared; },
          async first<T>() { return (sqlite.prepare(sql).get(...values as never[]) as T | undefined) ?? null; },
          async all<T>() {
            queries.push(sql);
            return { results: sqlite.prepare(sql).all(...values as never[]) as T[] };
          },
          async run() { return { meta: { changes: Number(sqlite.prepare(sql).run(...values as never[]).changes) } }; },
        };
        return prepared;
      },
    } as unknown as D1Database;
    try {
      const response = await worker.request("http://localhost/api/v1/admin/reports?from=2026-11-26&to=2026-11-27&type=settlement&basis=synthetic", {
        headers: { cookie: `nonna_session=${token}` },
      }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB } as unknown as Env);
      expect(response.status).toBe(200);
      const report = AdminReportSchema.parse(await response.json());
      expect(report.rows).toHaveLength(1);
      expect(report.rows[0]).toMatchObject({ recordDays: 1, settledRevenueSatang: 10000,
        cashReceivedSatang: 15000, cashChangeSatang: 2000, refundSatang: 1000, discountSatang: 500,
        depositHeldSatang: 3000, cancelledOrders: 1, replacedOrders: 1, recoveredPayments: 1 });
      expect(queries.some((sql) => sql.includes("FROM service_days WHERE is_synthetic = ?"))).toBe(true);
      expect(queries.some((sql) => sql.includes("attribution.is_synthetic = ?") && sql.includes("bill.is_synthetic = ?"))).toBe(true);
      expect(queries.some((sql) => sql.includes("FROM service_day_attributions attribution")
        && sql.includes("NOT EXISTS (SELECT 1 FROM bill_payment_reversals"))).toBe(true);
      expect(queries.some((sql) => sql.includes("deposit.is_synthetic = ?") && sql.includes("day.is_synthetic = ?"))).toBe(true);
      expect(queries.some((sql) => sql.includes("service_day_refund_attributions")
        && sql.includes("day.is_synthetic = ?") && sql.includes("bill.is_synthetic = ?"))).toBe(true);
      expect(queries.some((sql) => sql.includes("bill_adjustments") && sql.includes("bill.is_synthetic = ?"))).toBe(true);
      expect(queries.some((sql) => sql.includes("order_change_history") && sql.includes("source.is_synthetic = ?"))).toBe(true);
      expect(queries.some((sql) => sql.includes("service_day_recoveries")
        && sql.includes("day.is_synthetic = ?") && sql.includes("bill.is_synthetic = ?"))).toBe(true);

      const prepared = await prepareWeeklySettlementSnapshot(DB, {
        scheduledTime: Date.parse("2026-11-29T17:15:00.000Z"), cron: weeklySettlementCron,
      }, now);
      expect(prepared.report.period).toMatchObject({ from: "2026-11-23", to: "2026-11-29", granularity: "weekly" });
      expect(prepared.report.rows).toHaveLength(1);
      expect(prepared.report.rows[0]).toMatchObject({ recordDays: 1, settledRevenueSatang: 10000,
        cashReceivedSatang: 15000, refundSatang: 1000, discountSatang: 500, depositHeldSatang: 3000,
        cancelledOrders: 1, replacedOrders: 1, recoveredPayments: 1 });

      const beforeActualQueries = queries.length;
      const actualResponse = await worker.request(
        "http://localhost/api/v1/admin/reports?from=2026-11-26&to=2026-11-27&type=settlement&basis=actual",
        { headers: { cookie: `nonna_session=${token}` } },
        { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB } as unknown as Env,
      );
      expect(actualResponse.status).toBe(200);
      const actualReport = AdminReportSchema.parse(await actualResponse.json());
      expect(actualReport.basis).toBe("actual");
      expect(actualReport.rows).toHaveLength(1);
      expect(actualReport.rows[0]).toMatchObject({ basis: "actual", recordDays: 1, financialStatus: "unavailable" });
      expect(actualReport.rows[0]).toMatchObject({ settledRevenueSatang: null, cashReceivedSatang: null,
        refundSatang: null, depositSettledSatang: null, verifiedPayments: null });
      expect(actualReport.definitions.join(" ")).toContain("No synthetic ledger or daily estimate is used");
      const actualQueries = queries.slice(beforeActualQueries);
      expect(actualQueries.some((sql) => sql.includes("FROM actual_service_days"))).toBe(true);
      expect(actualQueries.some((sql) => /FROM (service_days|service_day_attributions|bill_payments|bills|private_event_deposits|bill_refunds|bill_adjustments)/.test(sql))).toBe(false);

      const actualCsv = await worker.request(
        "http://localhost/api/v1/admin/reports?from=2026-11-26&to=2026-11-27&type=settlement&basis=actual&format=csv",
        { headers: { cookie: `nonna_session=${token}` } }, { APP_ENV: "development", DEV_AUTH_ENABLED: "true", DB } as unknown as Env,
      );
      expect(actualCsv.status).toBe(200);
      const csv = await actualCsv.text();
      expect(csv).toContain("service_days_with_records");
      expect(csv).toContain('"Source basis","actual"');
      expect(csv).not.toContain(",90000,");
    } finally {
      sqlite.close();
    }
  });

  it("restricts settlement reports to financial roles and uses separate basis filters", async () => {
    const denied = await request("marketing", "from=2026-11-26&to=2026-11-27&type=settlement&basis=synthetic");
    expect(denied.response.status).toBe(403);
    expect(denied.queries).toHaveLength(0);
    const deniedActual = await request("marketing", "from=2026-11-26&to=2026-11-27&type=settlement&basis=actual");
    expect(deniedActual.response.status).toBe(403);
    expect(deniedActual.queries).toHaveLength(0);
    const actual = await request("manager", "from=2026-11-26&to=2026-11-27&type=settlement&basis=actual");
    const report = AdminReportSchema.parse(await actual.response.json());
    expect(actual.response.status).toBe(200);
    expect(report.rows).toEqual([]);
    expect(report.basis).toBe("actual");
    expect(actual.queries.some((sql) => sql.includes("FROM actual_service_days"))).toBe(true);
    expect(actual.queries.some((sql) => sql.includes("FROM service_days"))).toBe(false);
  });

  it("keeps staging actual settlement reports absent by default and denies non-financial protected roles", async () => {
    const skippedSql: string[] = [];
    const disabledDb = { prepare(sql: string) { skippedSql.push(sql); return { bind() { return this; }, async first() { return null; },
      async all() { return { results: [] }; }, async run() { return { meta: { changes: 0 } }; } }; } } as unknown as D1Database;
    const disabledEnv = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true", DB: disabledDb } as unknown as Env;
    const disabled = await worker.request("https://staging.example/api/v1/admin/reports?from=2026-11-26&to=2026-11-26&type=settlement&basis=actual", {}, disabledEnv);
    expect(disabled.status).toBe(404);
    expect(skippedSql).toHaveLength(0);
    const serviceDaysDisabledEnv = { ...disabledEnv, PROTECTED_ACTUAL_REPORTING_ENABLED: "true" } as unknown as Env;
    const serviceDaysDisabled = await worker.request("https://staging.example/api/v1/admin/reports?from=2026-11-26&to=2026-11-26&type=settlement&basis=actual", {}, serviceDaysDisabledEnv);
    expect(serviceDaysDisabled.status).toBe(404);
    expect(skippedSql).toHaveLength(0);

    const email = "marketing@example.test";
    const protectedQueries: string[] = [];
    let protectedRole = "marketing";
    let protectedCapabilities = [{ capability: "analytics:read" }];
    const protectedDb = { prepare(sql: string) {
      protectedQueries.push(sql);
      return { bind() { return this; },
        async first() {
          return sql.includes("FROM sessions s") ? { sessionId: "session", csrfToken: "csrf", id: "marketing-user", email,
            displayName: "Report user", role: protectedRole, authMethod: protectedRole === "manager" ? "employee_pin" : "email_password",
            verifiedEmailHash: await digest(email) } : null;
        },
        async all() { return { results: sql.includes("FROM role_permissions") ? protectedCapabilities : [] }; },
        async run() { return { meta: { changes: 1 } }; },
      };
    } } as unknown as D1Database;
    const protectedEnv = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "true",
      PROTECTED_ACTUAL_REPORTING_ENABLED: "true", PROTECTED_SERVICE_DAYS_ENABLED: "true", DB: protectedDb } as unknown as Env;
    const denied = await worker.request("https://staging.example/api/v1/admin/reports?from=2026-11-26&to=2026-11-26&type=settlement&basis=actual",
      { headers: { cookie: "nonna_session=protected-token" } }, protectedEnv);
    expect(denied.status).toBe(403);
    expect(protectedQueries.some((sql) => sql.includes("FROM service_day_attributions"))).toBe(false);

    protectedRole = "manager";
    protectedCapabilities = [{ capability: "analytics:read" }, { capability: "metrics:read" }];
    protectedQueries.length = 0;
    const allowed = await worker.request("https://staging.example/api/v1/admin/reports?from=2026-11-26&to=2026-11-26&type=settlement&basis=actual",
      { headers: { cookie: "nonna_session=protected-token" } }, protectedEnv);
    expect(allowed.status).toBe(200);
    expect(AdminReportSchema.parse(await allowed.json()).basis).toBe("actual");
    expect(protectedQueries.some((sql) => sql.includes("FROM actual_service_days"))).toBe(true);
    expect(protectedQueries.some((sql) => /FROM (service_days|service_day_attributions|bill_payments|bills|private_event_deposits|bill_refunds|bill_adjustments)/.test(sql))).toBe(false);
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
