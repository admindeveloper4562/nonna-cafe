import { describe, expect, it } from "vitest";
import { EmployeeCreateInputSchema } from "../../packages/contracts/src";

const valid = {
  classification: "R", fullName: "Synthetic Receptionist", nickname: null, email: "ROSTER@NONNA.TEST",
  phone: null, position: "Reception", employmentStartedOn: "2026-11-29", internalNotes: null, employmentStatus: "active",
};

describe("employee contract", () => {
  it("normalizes email and accepts unset optional business details", () => {
    expect(EmployeeCreateInputSchema.parse(valid)).toMatchObject({ email: "roster@nonna.test", phone: null, employmentStartedOn: "2026-11-29" });
  });

  it("rejects invalid classification, malformed email, impossible dates and extra fields", () => {
    expect(EmployeeCreateInputSchema.safeParse({ ...valid, classification: "X" }).success).toBe(false);
    expect(EmployeeCreateInputSchema.safeParse({ ...valid, email: "nope" }).success).toBe(false);
    expect(EmployeeCreateInputSchema.safeParse({ ...valid, employmentStartedOn: "2026-02-30" }).success).toBe(false);
    expect(EmployeeCreateInputSchema.safeParse({ ...valid, userId: "client-selected" }).success).toBe(false);
  });
});
