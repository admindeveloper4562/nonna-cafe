import type { BillSplitInput } from "../../packages/contracts/src";

export type BillSplitLine = { id: string; quantity: number; unitPriceSatang: number; totalSatang: number };
export type BillPortion = { amountSatang: number; label: string; lines: Array<{ lineId: string; quantity: number; amountSatang: number }> };

export function buildBillPortions(input: BillSplitInput, billLines: BillSplitLine[], totalSatang: number): BillPortion[] {
  if (!Number.isSafeInteger(totalSatang) || totalSatang < 0) throw new Error("The bill total is not a valid THB amount.");
  if (input.mode === "equal") {
    const each = Math.floor(totalSatang / input.parts);
    const remainder = totalSatang % input.parts;
    return Array.from({ length: input.parts }, (_, index) => ({
      amountSatang: each + (index < remainder ? 1 : 0), label: "", lines: [],
    }));
  }
  if (input.mode === "custom") {
    const sum = input.amountsSatang.reduce((total, amount) => total + amount, 0);
    if (!Number.isSafeInteger(sum) || sum !== totalSatang) throw new Error("Custom portions must add up to the exact outstanding bill.");
    return input.amountsSatang.map((amountSatang) => ({ amountSatang, label: "", lines: [] }));
  }

  const source = new Map(billLines.map((line) => [line.id, line]));
  const allocated = new Map<string, number>();
  const portions = input.portions.map((portion) => {
    const withinPortion = new Set<string>();
    const lines = portion.lines.map(({ lineId, quantity }) => {
      const line = source.get(lineId);
      if (!line || withinPortion.has(lineId)) throw new Error("Choose each bill item once per portion.");
      withinPortion.add(lineId);
      const totalQuantity = (allocated.get(lineId) ?? 0) + quantity;
      if (totalQuantity > line.quantity) throw new Error("An item quantity cannot be allocated more than once.");
      allocated.set(lineId, totalQuantity);
      const amountSatang = line.unitPriceSatang * quantity;
      if (!Number.isSafeInteger(amountSatang)) throw new Error("The portion is outside the supported THB range.");
      return { lineId, quantity, amountSatang };
    });
    const amountSatang = lines.reduce((total, line) => total + line.amountSatang, 0);
    if (!Number.isSafeInteger(amountSatang)) throw new Error("The portion is outside the supported THB range.");
    return { amountSatang, label: portion.label, lines };
  });
  if (allocated.size !== source.size || billLines.some((line) => allocated.get(line.id) !== line.quantity)) {
    throw new Error("Every billed item quantity must be assigned exactly once.");
  }
  if (portions.reduce((sum, portion) => sum + portion.amountSatang, 0) !== totalSatang) {
    throw new Error("Item portions must conserve every satang in the bill.");
  }
  return portions;
}
