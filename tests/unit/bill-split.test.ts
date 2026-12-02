import { describe, expect, it } from "vitest";
import { BillSplitInputSchema } from "../../packages/contracts/src/billing";
import { buildBillPortions, buildPrivateEventBillPortions } from "../../src/modules/bill-split";

const lines = [
  { id: "rice", quantity: 2, unitPriceSatang: 1_250, totalSatang: 2_500 },
  { id: "tea", quantity: 1, unitPriceSatang: 2_001, totalSatang: 2_001 },
];

describe("bill split conservation", () => {
  it("distributes equal-split remainder in satang", () => {
    const input = BillSplitInputSchema.parse({ mode: "equal", expectedRevision: 1, parts: 3 });
    expect(buildBillPortions(input, lines, 4_501).map(({ amountSatang }) => amountSatang)).toEqual([1_501, 1_500, 1_500]);
  });

  it("keeps the largest supported equal split exact and safe", () => {
    const input = BillSplitInputSchema.parse({ mode: "equal", expectedRevision: 1, parts: 20 });
    const amounts = buildBillPortions(input, lines, Number.MAX_SAFE_INTEGER).map(({ amountSatang }) => amountSatang);
    expect(amounts.every(Number.isSafeInteger)).toBe(true);
    expect(amounts.reduce((sum, amount) => sum + BigInt(amount), 0n)).toBe(BigInt(Number.MAX_SAFE_INTEGER));
  });

  it("rejects custom parts that do not sum exactly", () => {
    const input = BillSplitInputSchema.parse({ mode: "custom", expectedRevision: 1, amountsSatang: [2_000, 2_500] });
    expect(() => buildBillPortions(input, lines, 4_501)).toThrow(/exact outstanding bill/);
  });

  it("requires item quantities to be assigned once and conserves their prices", () => {
    const input = BillSplitInputSchema.parse({ mode: "items", expectedRevision: 1, portions: [
      { label: "A", lines: [{ lineId: "rice", quantity: 1 }, { lineId: "tea", quantity: 1 }] },
      { label: "B", lines: [{ lineId: "rice", quantity: 1 }] },
    ] });
    expect(buildBillPortions(input, lines, 4_501).map(({ amountSatang }) => amountSatang)).toEqual([3_251, 1_250]);
    const duplicate = BillSplitInputSchema.parse({ mode: "items", expectedRevision: 1, portions: [
      { lines: [{ lineId: "rice", quantity: 2 }] }, { lines: [{ lineId: "rice", quantity: 1 }, { lineId: "tea", quantity: 1 }] },
    ] });
    expect(() => buildBillPortions(duplicate, lines, 4_501)).toThrow(/more than once/);
  });

  it("partitions converted event items from the rest of one shared session bill", () => {
    const portions = buildPrivateEventBillPortions("event-1", [
      { id: "preorder-item", quantity: 2, unitPriceSatang: 1_250, totalSatang: 2_500, privateEventId: "event-1" },
      { id: "walk-in-item", quantity: 1, unitPriceSatang: 2_001, totalSatang: 2_001, privateEventId: null },
    ], 4_501);
    expect(portions).toMatchObject([
      { amountSatang: 2_500, label: "Private event", lines: [{ lineId: "preorder-item", quantity: 2, amountSatang: 2_500 }] },
      { amountSatang: 2_001, label: "Other session items", lines: [{ lineId: "walk-in-item", quantity: 1, amountSatang: 2_001 }] },
    ]);
    expect(portions.reduce((sum, portion) => sum + portion.amountSatang, 0)).toBe(4_501);
  });

  it("keeps event-only bills in one portion and rejects adjustments or unrelated event lines", () => {
    const eventOnly = buildPrivateEventBillPortions("event-1", [
      { id: "preorder-item", quantity: 2, unitPriceSatang: 1_250, totalSatang: 2_500, privateEventId: "event-1" },
    ], 2_500);
    expect(eventOnly).toHaveLength(1);
    expect(() => buildPrivateEventBillPortions("event-1", [
      { id: "preorder-item", quantity: 1, unitPriceSatang: 1_250, totalSatang: 1_250, privateEventId: "event-1" },
      { id: "other-event-item", quantity: 1, unitPriceSatang: 2_001, totalSatang: 2_001, privateEventId: "event-2" },
    ], 3_251)).toThrow(/complete private event partition/);
    expect(() => buildPrivateEventBillPortions("event-1", [
      { id: "preorder-item", quantity: 1, unitPriceSatang: 1_250, totalSatang: 1_250, privateEventId: "event-1" },
    ], 1_000)).toThrow(/adjustments/);
  });
});
