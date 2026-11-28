import { describe, expect, it } from "vitest";
import { parsePercentBasisPoints, projectScenario } from "../../src/metrics/scenario-calculations";

describe("assumption-based financial scenarios", () => {
  it("uses integer satang and basis points without treating a projection as actual data", () => {
    expect(projectScenario({ customersPerDay: 10, averageSpendSatang: 2500, operatingDays: 5, contributionMarginBps: 3000 }, {
      customerGrowthBps: 1000, spendGrowthBps: 2000, marketingCostSatang: 50000,
    })).toEqual({ baselineRevenueSatang: 125_000, projectedRevenueSatang: 165_000, incrementalRevenueSatang: 40_000, estimatedContributionSatang: -38_000 });
  });

  it("keeps missing assumptions and zero denominators unavailable and bounds overflow", () => {
    expect(projectScenario({ customersPerDay: null, averageSpendSatang: 100, operatingDays: 1, contributionMarginBps: null }, {
      customerGrowthBps: 0, spendGrowthBps: 0, marketingCostSatang: 0,
    }).projectedRevenueSatang).toBeNull();
    expect(projectScenario({ customersPerDay: 0, averageSpendSatang: 100, operatingDays: 1, contributionMarginBps: null }, {
      customerGrowthBps: 0, spendGrowthBps: 0, marketingCostSatang: 0,
    })).toEqual({ baselineRevenueSatang: 0, projectedRevenueSatang: 0, incrementalRevenueSatang: 0, estimatedContributionSatang: null });
    expect(projectScenario({ customersPerDay: 100_000, averageSpendSatang: Number.MAX_SAFE_INTEGER, operatingDays: 366, contributionMarginBps: 5000 }, {
      customerGrowthBps: 0, spendGrowthBps: 0, marketingCostSatang: 0,
    }).baselineRevenueSatang).toBeNull();
  });

  it("parses signed percentage assumptions as bounded basis points", () => {
    expect(parsePercentBasisPoints("12.35", -10_000, 100_000)).toBe(1235);
    expect(parsePercentBasisPoints("-4.5", -10_000, 100_000)).toBe(-450);
    expect(parsePercentBasisPoints("", 0, 10_000)).toBeNull();
    expect(parsePercentBasisPoints("1.234", -10_000, 100_000)).toBeUndefined();
    expect(parsePercentBasisPoints("-100.01", -10_000, 100_000)).toBeUndefined();
  });

  it("rounds negative contribution estimates symmetrically and never calls them profit", () => {
    expect(projectScenario({ customersPerDay: 1, averageSpendSatang: 101, operatingDays: 1, contributionMarginBps: 5000 }, {
      customerGrowthBps: 0, spendGrowthBps: -10000, marketingCostSatang: 0,
    }).estimatedContributionSatang).toBe(-51);
  });
});
