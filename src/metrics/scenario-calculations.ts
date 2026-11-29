export type ScenarioAssumptions = {
  customersPerDay: number | null;
  averageSpendSatang: number | null;
  operatingDays: number | null;
  contributionMarginBps: number | null;
};

export type ScenarioCase = { customerGrowthBps: number | null; spendGrowthBps: number | null; marketingCostSatang: number | null };

export type ScenarioProjection = {
  baselineRevenueSatang: number | null;
  projectedRevenueSatang: number | null;
  incrementalRevenueSatang: number | null;
  estimatedContributionSatang: number | null;
};

export function projectScenario(assumptions: ScenarioAssumptions, scenario: ScenarioCase): ScenarioProjection {
  const unavailable = { baselineRevenueSatang: null, projectedRevenueSatang: null, incrementalRevenueSatang: null, estimatedContributionSatang: null };
  if (!validBase(assumptions) || !validCase(scenario)) return unavailable;

  const customers = BigInt(assumptions.customersPerDay!);
  const days = BigInt(assumptions.operatingDays!);
  const spend = BigInt(assumptions.averageSpendSatang!);
  const baselineRevenue = customers * days * spend;
  const projectedCustomers = roundedRatio(customers * BigInt(10_000 + scenario.customerGrowthBps!), 10_000n);
  const projectedSpend = roundedRatio(spend * BigInt(10_000 + scenario.spendGrowthBps!), 10_000n);
  const projectedRevenue = projectedCustomers * days * projectedSpend;
  const baseline = safeInteger(baselineRevenue);
  const projected = safeInteger(projectedRevenue);
  const incremental = safeInteger(projectedRevenue - baselineRevenue);
  if (baseline === null || projected === null || incremental === null) return unavailable;
  const contribution = assumptions.contributionMarginBps === null || scenario.marketingCostSatang === null
    ? null
    : safeInteger(roundedRatio(BigInt(incremental) * BigInt(assumptions.contributionMarginBps), 10_000n) - BigInt(scenario.marketingCostSatang));
  return { baselineRevenueSatang: baseline, projectedRevenueSatang: projected, incrementalRevenueSatang: incremental, estimatedContributionSatang: contribution };
}

export function parsePercentBasisPoints(value: string, min: number, max: number): number | null | undefined {
  const normalized = value.trim();
  if (!normalized) return null;
  const match = /^(-?)(0|[1-9]\d{0,3})(?:\.(\d{1,2}))?$/.exec(normalized);
  if (!match) return undefined;
  const amount = (BigInt(match[2]!) * 100n + BigInt((match[3] ?? "").padEnd(2, "0"))) * (match[1] ? -1n : 1n);
  if (amount < BigInt(min) || amount > BigInt(max)) return undefined;
  return Number(amount);
}

function validBase(value: ScenarioAssumptions): value is ScenarioAssumptions & { customersPerDay: number; averageSpendSatang: number; operatingDays: number } {
  return integer(value.customersPerDay, 0, 100_000) && integer(value.averageSpendSatang, 0, Number.MAX_SAFE_INTEGER)
    && integer(value.operatingDays, 1, 366) && (value.contributionMarginBps === null || integer(value.contributionMarginBps, 0, 10_000));
}

function validCase(value: ScenarioCase): value is ScenarioCase & { customerGrowthBps: number; spendGrowthBps: number } {
  return integer(value.customerGrowthBps, -10_000, 100_000) && integer(value.spendGrowthBps, -10_000, 100_000)
    && (value.marketingCostSatang === null || integer(value.marketingCostSatang, 0, Number.MAX_SAFE_INTEGER));
}

function integer(value: number | null, min: number, max: number): value is number {
  return value !== null && Number.isSafeInteger(value) && value >= min && value <= max;
}

function roundedRatio(numerator: bigint, denominator: bigint) {
  const rounded = (numerator < 0n ? -numerator : numerator) + denominator / 2n;
  return (numerator < 0n ? -rounded : rounded) / denominator;
}

function safeInteger(value: bigint) {
  return value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER) ? null : Number(value);
}
