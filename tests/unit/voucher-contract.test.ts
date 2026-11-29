import { describe, expect, it } from "vitest";
import { VoucherCodeInputSchema, VoucherIssueInputSchema, VoucherRedeemInputSchema } from "../../packages/contracts/src";

describe("voucher input contracts", () => {
  it("normalizes the full entropy code and requires an idempotency key for redemption", () => {
    const code = "nonna-0123-4567-89ab-cdef-0123-4567-89ab-cdef";
    expect(VoucherCodeInputSchema.parse({ code }).code).toBe(code.toUpperCase());
    expect(VoucherRedeemInputSchema.safeParse({ code }).success).toBe(false);
  });

  it("rejects malformed codes and invalid date ranges before persistence", () => {
    expect(VoucherCodeInputSchema.safeParse({ code: "NONNA-1234" }).success).toBe(false);
    expect(VoucherIssueInputSchema.safeParse({
      usageLimit: 1,
      validFrom: "2026-11-28T10:00:00+07:00",
      validUntil: "2026-11-28T09:00:00+07:00",
      expectedCampaignRevision: 1,
    }).success).toBe(false);
  });
});
