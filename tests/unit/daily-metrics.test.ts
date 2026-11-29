import { describe, expect, it } from "vitest";
import { DailyMetricValuesSchema } from "../../packages/contracts/src";
import { parseDailyMetricsCsv } from "../../src/metrics/parse-daily-metrics-csv";

const header = "business_date,revenue_satang,guests,transactions,food_revenue_satang,beverage_revenue_satang,ad_cost_satang,operating_expense_satang,value_basis,source_type,source_reference,verification_state";

describe("daily metric source validation", () => {
  it("preserves unknowns as null and accepts observed zero values and quoted references", () => {
    const result = parseDailyMetricsCsv(`${header}\r\n2099-01-01,0,0,0,,,0,,actual,pos,"POS report, close",verified\r\n`);
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([expect.objectContaining({
      businessDate: "2099-01-01", revenueSatang: 0, guests: 0, transactions: 0,
      foodRevenueSatang: null, beverageRevenueSatang: null, adCostSatang: 0,
      sourceReference: "POS report, close", valueBasis: "actual", verificationState: "verified",
    })]);
  });

  it("rejects duplicate dates and non-integer satang without reflecting unsafe input", () => {
    const result = parseDailyMetricsCsv(`${header}\n2099-01-01,123,1,1,,,,,actual,pos,source,unverified\n2099-01-01,124,1,1,,,,,actual,pos,source,unverified\n2099-01-02,=1+1,1,1,,,,,actual,pos,source,unverified\n`);
    expect(result.errors).toEqual([{ row: 3, code: "duplicate_date" }, { row: 4, code: "invalid_row" }]);
    expect(result.rows[0]?.revenueSatang).toBe(123);
    expect(JSON.stringify(result.errors)).not.toContain("=1+1");
  });

  it("rejects malformed quoting, unsupported headers, and estimated values marked verified", () => {
    expect(parseDailyMetricsCsv(`${header}\n2099-01-01,1,1,1,,,,,actual,pos,"missing quote,verified`).errors[0]?.code).toBe("invalid_row");
    expect(parseDailyMetricsCsv(`bad_header\n2099-01-01`).errors[0]?.code).toBe("invalid_row");
    expect(DailyMetricValuesSchema.safeParse({
      revenueSatang: 100, guests: null, transactions: 1, foodRevenueSatang: null, beverageRevenueSatang: null,
      adCostSatang: null, operatingExpenseSatang: null, valueBasis: "estimated", sourceType: "manual",
      sourceReference: "forecast", verificationState: "verified",
    }).success).toBe(false);
  });
});
