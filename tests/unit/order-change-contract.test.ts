import { describe, expect, it } from "vitest";
import {
  GuestOrderCancelInputSchema,
  GuestOrderEditInputSchema,
  ManagerOrderCorrectionInputSchema,
} from "../../packages/contracts/src";

describe("guarded order change contracts", () => {
  it("accepts revisioned customer edits and cancellation without client prices", () => {
    expect(GuestOrderEditInputSchema.parse({
      expectedRevision: 2,
      items: [{ itemId: "item-sample-thai-dish", quantity: 2 }],
    })).toEqual({
      expectedRevision: 2,
      items: [{ itemId: "item-sample-thai-dish", quantity: 2, specialInstructions: "", takeaway: false }],
    });
    expect(GuestOrderCancelInputSchema.safeParse({ expectedRevision: 0 }).success).toBe(false);
    expect(GuestOrderCancelInputSchema.safeParse({ expectedRevision: 1, totalSatang: 1 }).success).toBe(false);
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
