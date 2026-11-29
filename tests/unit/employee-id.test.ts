import { describe, expect, it } from "vitest";
import { formatEmployeeId } from "../../src/modules/employee-id";

describe("employee display IDs", () => {
  it("uses independent-prefix-compatible numbering and expands after 999", () => {
    expect(formatEmployeeId("R", 1)).toBe("R001");
    expect(formatEmployeeId("C", 999)).toBe("C999");
    expect(formatEmployeeId("S", 1000)).toBe("S1000");
  });

  it("rejects invalid sequence numbers", () => {
    expect(() => formatEmployeeId("M", 0)).toThrow(RangeError);
    expect(() => formatEmployeeId("O", Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});
