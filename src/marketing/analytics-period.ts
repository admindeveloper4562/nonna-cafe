export function analyticsPeriod(from: string, to: string) {
  const fromUtc = new Date(Date.parse(`${from}T00:00:00.000Z`) - 7 * 60 * 60 * 1000).toISOString();
  const toDay = Date.parse(`${to}T00:00:00.000Z`) + 24 * 60 * 60 * 1000;
  return {
    startUtc: fromUtc,
    endUtc: new Date(toDay - 7 * 60 * 60 * 1000).toISOString(),
    untilExclusiveUtc: new Date(toDay - 7 * 60 * 60 * 1000).toISOString(),
  };
}
