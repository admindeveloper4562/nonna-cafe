import { describe, expect, it } from "vitest";
import { AdminSettingsPatchInputSchema, PaymentPolicySchema, RestaurantSettingsSchema, WebsiteNavigationSettingsSchema } from "../../packages/contracts/src";

describe("partial restaurant settings updates", () => {
  it("does not reapply defaults to omitted fields", () => {
    const patch = AdminSettingsPatchInputSchema.parse({ expectedRevision: 5, phone: "020000000" });
    expect(patch).toEqual({ expectedRevision: 5, phone: "020000000" });
  });

  it("keeps explicitly supplied service policies", () => {
    const patch = AdminSettingsPatchInputSchema.parse({ expectedRevision: 5, icePolicy: { mode: "included" } });
    expect(patch).toEqual({ expectedRevision: 5, icePolicy: { mode: "included" } });
  });

  it("leaves payment, destination, tax and receipt facts unset until owner configuration", () => {
    const empty = PaymentPolicySchema.parse({});
    expect(empty.acceptedMethods).toEqual([]);
    expect(empty.officialQrMediaAssetId).toBeNull();
    expect(empty.vatRatePercent).toBeNull();
    expect(empty.destination).toMatchObject({ bankName: null, accountHolderName: null, accountNumber: null, promptPayIdentifier: null });
    expect(empty.tax).toMatchObject({ registrationStatus: "unconfigured", treatment: "unconfigured", taxpayerId: null, taxInvoiceIssuance: false });
    expect(empty.receipt).toMatchObject({ paperWidthMm: null, printerModel: null, manualFallbackEnabled: null, numberFormat: "REC-YYYYMMDD-XXXX" });
    expect(PaymentPolicySchema.safeParse({ acceptedMethods: ["cash", "cash"] }).success).toBe(false);
    expect(PaymentPolicySchema.safeParse({ acceptedMethods: ["promptpay"], destination: { promptPayIdentifier: "0812345678", accountHolderName: "Synthetic owner" } }).success).toBe(true);
    expect(PaymentPolicySchema.safeParse({ acceptedMethods: ["bank_transfer"], officialQrMediaAssetId: "approved-asset", vatRatePercent: null }).success).toBe(true);
    expect(PaymentPolicySchema.safeParse({ acceptedMethods: ["cash"], vatRatePercent: 101 }).success).toBe(false);
    expect(PaymentPolicySchema.safeParse({ tax: { taxInvoiceIssuance: true } }).success).toBe(false);
  });

  it("validates unique real-date overrides and leaves parking instructions unset", () => {
    const overrides = RestaurantSettingsSchema.shape.dateOverrides;
    expect(RestaurantSettingsSchema.shape.parkingInstructionsTh.parse(undefined)).toBeNull();
    expect(RestaurantSettingsSchema.shape.parkingInstructionsEn.parse(undefined)).toBeNull();
    expect(overrides.parse(undefined)).toEqual([]);
    expect(overrides.safeParse([{ date: "2027-02-29", status: "closed", opensAt: null, closesAt: null }]).success).toBe(false);
    expect(overrides.safeParse([{ date: "2027-12-25", status: "unknown", opensAt: null, closesAt: null }]).success).toBe(false);
    expect(overrides.safeParse([
      { date: "2027-12-25", status: "closed", opensAt: null, closesAt: null },
      { date: "2027-12-25", status: "closed", opensAt: null, closesAt: null },
    ]).success).toBe(false);
    expect(overrides.safeParse([{ date: "2027-12-25", status: "open", opensAt: null, closesAt: "16:00" }]).success).toBe(false);
    expect(overrides.parse([{ date: "2027-12-25", status: "open", opensAt: "10:00", closesAt: "16:00" }])).toEqual([
      { date: "2027-12-25", status: "open", opensAt: "10:00", closesAt: "16:00" },
    ]);
    expect(AdminSettingsPatchInputSchema.parse({ expectedRevision: 5, parkingInstructionsTh: "Use the marked entrance", dateOverrides: [] })).toEqual({
      expectedRevision: 5, parkingInstructionsTh: "Use the marked entrance", dateOverrides: [],
    });
  });
});

describe("revisioned website navigation", () => {
  it("requires at least one navigable page", () => {
    expect(WebsiteNavigationSettingsSchema.safeParse({ links: [] }).success).toBe(false);
  });

  it("allows only known local routes with distinct, localized labels and placements", () => {
    expect(WebsiteNavigationSettingsSchema.parse({ links: [
      { path: "/menu", labelTh: "เมนู", labelEn: "Menu", inHeader: true, inFooter: false },
    ] })).toEqual({ links: [
      { path: "/menu", labelTh: "เมนู", labelEn: "Menu", inHeader: true, inFooter: false },
    ] });
    expect(WebsiteNavigationSettingsSchema.safeParse({ links: [
      { path: "/menu", labelTh: "เมนู", labelEn: "Menu", inHeader: true, inFooter: false },
      { path: "/menu", labelTh: "อาหาร", labelEn: "Food", inHeader: false, inFooter: true },
    ] }).success).toBe(false);
    expect(WebsiteNavigationSettingsSchema.safeParse({ links: [
      { path: "https://attacker.example", labelTh: "เมนู", labelEn: "Menu", inHeader: true, inFooter: false },
    ] }).success).toBe(false);
    expect(WebsiteNavigationSettingsSchema.safeParse({ links: [
      { path: "/menu", labelTh: " ", labelEn: "Menu", inHeader: true, inFooter: false },
    ] }).success).toBe(false);
    expect(WebsiteNavigationSettingsSchema.safeParse({ links: [
      { path: "/menu", labelTh: "เมนู", labelEn: "Menu", inHeader: false, inFooter: false },
    ] }).success).toBe(false);
  });
});
