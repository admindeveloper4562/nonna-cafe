import { expect, it } from "vitest";
import { elapsedPreparationSeconds, formatPreparationElapsed } from "../../apps/staff/src/kitchen-timing";

it("calculates and formats an elapsed preparation timer without going negative", () => {
  const startedAt = "2026-11-30T10:00:00.000Z";
  expect(elapsedPreparationSeconds(startedAt, Date.parse(startedAt) + 125_000)).toBe(125);
  expect(formatPreparationElapsed(125)).toBe("02:05");
  expect(formatPreparationElapsed(3_661)).toBe("1:01:01");
  expect(elapsedPreparationSeconds(startedAt, Date.parse(startedAt) - 1)).toBe(0);
});

it("keeps missing or invalid timer values unavailable", () => {
  expect(elapsedPreparationSeconds("not-a-timestamp", Date.now())).toBeNull();
  expect(formatPreparationElapsed(null)).toBe("—");
  expect(formatPreparationElapsed(Number.NaN)).toBe("—");
});
