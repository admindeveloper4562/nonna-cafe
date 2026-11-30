import { describe, expect, it } from "vitest";
import { BillSplitInputSchema } from "../../packages/contracts/src/billing";
import { buildBillPortions } from "../../src/modules/bill-split";

const lines = [
  { id: "rice", quantity: 2, unitPriceSatang: 1_250, totalSatang: 2_500 },
  { id: "tea", quantity: 1, unitPriceSatang: 2_001, totalSatang: 2_001 },
];

describe("bill split conservation", () => {
  it("distributes equal-split remainder in satang", () => {
    const input = BillSplitInputSchema.parse({ mode: "equal", expectedRevision: 1, parts: 3 });
    expect(buildBillPortions(input, lines, 4_501).map(({ amountSatang }) => amountSatang)).toEqual([1_501, 1_500, 1_500]);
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
});
