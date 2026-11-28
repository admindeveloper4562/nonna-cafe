import { describe, expect, it } from "vitest";
import { bahtToSatang, bangkokInputToUtc, utcToBangkokInput } from "../../src/marketing/campaign-fields";

describe("marketing campaign field conversion", () => {
  it("converts decimal baht to integer satang without floating point rounding", () => {
    expect(bahtToSatang("120")).toBe(12000);
    expect(bahtToSatang("120.05")).toBe(12005);
    expect(bahtToSatang("")).toBeNull();
    expect(bahtToSatang("1.005")).toBeUndefined();
    expect(bahtToSatang("1e4")).toBeUndefined();
  });

  it("treats datetime-local inputs as Asia/Bangkok regardless of device timezone", () => {
    const utc = bangkokInputToUtc("2026-12-01T10:30");
    expect(utc).toBe("2026-12-01T03:30:00.000Z");
    expect(utcToBangkokInput(utc!)).toBe("2026-12-01T10:30");
    expect(bangkokInputToUtc("not-a-date")).toBeUndefined();
    expect(bangkokInputToUtc("2026-02-31T10:30")).toBeUndefined();
    expect(bangkokInputToUtc("2026-12-01T24:00")).toBeUndefined();
  });
});
