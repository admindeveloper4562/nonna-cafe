import { describe, expect, it } from "vitest";
import { AdminSettingsPatchInputSchema, PaymentPolicySchema } from "../../packages/contracts/src";

describe("partial restaurant settings updates", () => {
  it("does not reapply defaults to omitted fields", () => {
    const patch = AdminSettingsPatchInputSchema.parse({ expectedRevision: 5, phone: "020000000" });
    expect(patch).toEqual({ expectedRevision: 5, phone: "020000000" });
  });

  it("keeps explicitly supplied service policies", () => {
    const patch = AdminSettingsPatchInputSchema.parse({ expectedRevision: 5, icePolicy: { mode: "included" } });
    expect(patch).toEqual({ expectedRevision: 5, icePolicy: { mode: "included" } });
  });

  it("leaves payment, QR and VAT values unset until valid owner configuration", () => {
    expect(PaymentPolicySchema.parse({})).toEqual({ acceptedMethods: [], officialQrMediaAssetId: null, vatRatePercent: null });
    expect(PaymentPolicySchema.safeParse({ acceptedMethods: ["cash", "cash"], officialQrMediaAssetId: null, vatRatePercent: 7 }).success).toBe(false);
    expect(PaymentPolicySchema.safeParse({ acceptedMethods: ["bank_transfer"], officialQrMediaAssetId: "approved-asset", vatRatePercent: null }).success).toBe(true);
    expect(PaymentPolicySchema.safeParse({ acceptedMethods: ["cash"], officialQrMediaAssetId: null, vatRatePercent: 101 }).success).toBe(false);
  });
});
