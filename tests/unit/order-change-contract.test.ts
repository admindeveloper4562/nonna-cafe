import { describe, expect, it } from "vitest";
import {
  GuestOrderCancelInputSchema,
  GuestOrderEditInputSchema,
  GuestOrderInputSchema,
  ManagerOrderCorrectionInputSchema,
  MenuItemDraftInputSchema,
} from "../../packages/contracts/src";

describe("guarded order change contracts", () => {
  it("accepts revisioned customer edits and cancellation without client prices", () => {
    expect(GuestOrderEditInputSchema.parse({
      expectedRevision: 2,
      items: [{ itemId: "item-sample-thai-dish", quantity: 2 }],
    })).toEqual({
      expectedRevision: 2,
      items: [{ itemId: "item-sample-thai-dish", quantity: 2, specialInstructions: "", takeaway: false, optionChoiceIds: [] }],
    });
    expect(GuestOrderCancelInputSchema.safeParse({ expectedRevision: 0 }).success).toBe(false);
    expect(GuestOrderCancelInputSchema.safeParse({ expectedRevision: 1, totalSatang: 1 }).success).toBe(false);
  });

  it("accepts only published-option identifiers and never accepts a client-supplied price", () => {
    expect(GuestOrderInputSchema.parse({
      locale: "en", items: [{ itemId: "item-sample-coffee", quantity: 1, optionChoiceIds: ["extra-milk"] }],
    }).items[0]?.optionChoiceIds).toEqual(["extra-milk"]);
    expect(GuestOrderInputSchema.safeParse({
      locale: "en", items: [{ itemId: "item-sample-coffee", quantity: 1, optionChoiceIds: ["extra-milk", "extra-milk"] }],
    }).success).toBe(false);
    expect(GuestOrderInputSchema.safeParse({
      locale: "en", items: [{ itemId: "item-sample-coffee", quantity: 1, unitPriceSatang: 1 }],
    }).success).toBe(false);

    const choice = { id: "extra-milk", nameTh: "นมเพิ่ม", nameEn: "Extra milk", addPriceSatang: 1250 };
    const draft = { slug: "synthetic-coffee", categoryId: "cat-coffee", price: "95.00", available: true,
      soldOut: false, imageId: null, translations: [
        { locale: "th-TH", name: "กาแฟจำลอง", description: "", allergenNote: null },
        { locale: "en", name: "Synthetic coffee", description: "", allergenNote: null },
      ] };
    expect(MenuItemDraftInputSchema.safeParse({ ...draft, optionChoices: [choice, choice] }).success).toBe(false);
    expect(MenuItemDraftInputSchema.parse({ ...draft, optionChoices: [choice] }).optionChoices).toEqual([choice]);
  });

  it("rejects duplicate replacement items and requires a manager correction reason", () => {
    expect(GuestOrderEditInputSchema.safeParse({
      expectedRevision: 1,
      items: [
        { itemId: "item-sample-coffee", quantity: 1 },
        { itemId: "item-sample-coffee", quantity: 2 },
      ],
    }).success).toBe(false);
    expect(ManagerOrderCorrectionInputSchema.safeParse({
      expectedRevision: 3, reason: " ", items: [{ itemId: "item-sample-coffee", quantity: 1 }],
    }).success).toBe(false);
    expect(ManagerOrderCorrectionInputSchema.safeParse({
      expectedRevision: 3, reason: "Manager-approved count correction", items: [{ itemId: "item-sample-coffee", quantity: 1 }],
    }).success).toBe(true);
  });
});
