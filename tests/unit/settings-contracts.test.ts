import { describe, expect, it } from "vitest";
import { AdminSettingsPatchInputSchema } from "../../packages/contracts/src";

describe("partial restaurant settings updates", () => {
  it("does not reapply defaults to omitted fields", () => {
    const patch = AdminSettingsPatchInputSchema.parse({ expectedRevision: 5, phone: "020000000" });
    expect(patch).toEqual({ expectedRevision: 5, phone: "020000000" });
  });

  it("keeps explicitly supplied service policies", () => {
    const patch = AdminSettingsPatchInputSchema.parse({ expectedRevision: 5, icePolicy: { mode: "included" } });
    expect(patch).toEqual({ expectedRevision: 5, icePolicy: { mode: "included" } });
  });
});
