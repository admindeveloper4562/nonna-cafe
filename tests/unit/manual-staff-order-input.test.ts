import { describe, expect, it } from "vitest";
import { GuestOrderInputSchema } from "../../packages/contracts/src";

describe("staff order provenance", () => {
  it("does not accept origin or actor fields from an order request", () => {
    const order = { locale: "th-TH", items: [{ itemId: "item-sample-coffee", quantity: 1 }] };

    expect(GuestOrderInputSchema.safeParse(order).success).toBe(true);
    expect(GuestOrderInputSchema.safeParse({ ...order, entrySource: "staff" }).success).toBe(false);
    expect(GuestOrderInputSchema.safeParse({ ...order, enteredBy: "dev-manager" }).success).toBe(false);
  });
});
