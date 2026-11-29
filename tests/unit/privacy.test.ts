import { describe, expect, it } from "vitest";
import { PrivacyRequestInputSchema } from "../../packages/contracts/src";
import { privacyPolicyGate } from "../../src/modules/privacy";

describe("privacy policy and request contracts", () => {
  it("fails closed for production until an approved, non-synthetic policy is authorized", () => {
    expect(privacyPolicyGate("production", false, false)).toBe(false);
    expect(privacyPolicyGate("production", true, true)).toBe(false);
    expect(privacyPolicyGate("production", true, false)).toBe(true);
    expect(privacyPolicyGate("staging", false, true)).toBe(true);
    expect(privacyPolicyGate("staging", true, false)).toBe(false);
  });

  it("limits status-token revocation to reservations and requires explicit correction values", () => {
    const base = { idempotencyKey: "f5000000-0000-4000-8000-000000000001", targetId: "synthetic-record" };
    expect(PrivacyRequestInputSchema.safeParse({ ...base, requestType: "revoke_token", recordType: "reservation" }).success).toBe(true);
    expect(PrivacyRequestInputSchema.safeParse({ ...base, requestType: "revoke_token", recordType: "feedback" }).success).toBe(false);
    expect(PrivacyRequestInputSchema.safeParse({ ...base, requestType: "correction", recordType: "reservation" }).success).toBe(false);
    expect(PrivacyRequestInputSchema.safeParse({ ...base, requestType: "offboard", recordType: "reservation" }).success).toBe(false);
  });
});
