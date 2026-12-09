import { describe, expect, it } from "vitest";
import { ownerEmailRolloutBindings } from "../../scripts/staging-owner-email-rollout.mjs";

const now = Date.parse("2026-12-09T05:00:00.000Z");
const context = {
  profile: "owner-workspace", website: "true", ownerMfaRollout: "true",
  ownerAddress: "owner@example.invalid", origin: "https://example.invalid",
  wallKey: "a".repeat(64), ownerKey: "b".repeat(64), now,
};
const input = {
  STAGING_OWNER_EMAIL_ENABLED: "true", STAGING_OWNER_EMAIL_DELIVERY_APPROVED: "true",
  STAGING_OWNER_EMAIL_RESEND_API_KEY: "re_fixture_only_not_a_credential",
  STAGING_OWNER_EMAIL_CODE_KEY: "c".repeat(64),
};
const approval = {
  approvalId: "d".repeat(32), approved: true, email: context.ownerAddress,
  origin: context.origin, issuedAt: new Date(now - 30_000).toISOString(),
  expiresAt: new Date(now + 30_000).toISOString(),
};
describe("isolated email-code rollout inputs", () => {
  it("adds nothing when disabled even with dormant staging secrets", () => {
    expect(ownerEmailRolloutBindings({ ...input, STAGING_OWNER_EMAIL_ENABLED: "" }, context)).toEqual({});
  });
  it("accepts only the dedicated rollout keys, with enrollment optional", () => {
    expect(ownerEmailRolloutBindings(input, context)).toEqual(input);
    const verified = { ...input, STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL: JSON.stringify(approval) };
    expect(ownerEmailRolloutBindings(verified, context)).toEqual(verified);
  });
  it("rejects an unapproved mode, missing wall isolation and a competing invite", () => {
    expect(() => ownerEmailRolloutBindings({ ...input, STAGING_OWNER_EMAIL_DELIVERY_APPROVED: "" }, context)).toThrow(/preflight/);
    for (const c of [{ ...context, profile: "gate-only" }, { ...context, website: "false" },
      { ...context, ownerMfaRollout: "false" }, { ...context, legacyApproval: "present" }]) {
      expect(() => ownerEmailRolloutBindings(input, c)).toThrow(/preflight/);
    }
  });
  it("omits an otherwise-valid expired enrollment approval from the deployment", () => {
    const expired = { ...approval, expiresAt: new Date(now).toISOString() };
    expect(ownerEmailRolloutBindings({ ...input, STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL: JSON.stringify(expired) }, context)).toEqual(input);
  });
  it("rejects reused keys, invalid windows, wrong owners and wrong origins", () => {
    expect(() => ownerEmailRolloutBindings({ ...input, STAGING_OWNER_EMAIL_CODE_KEY: context.wallKey }, context)).toThrow(/preflight/);
    for (const bad of [{ ...approval, email: "other@example.invalid" }, { ...approval, origin: "https://wrong.example.invalid" },
      { ...approval, expiresAt: new Date(now - 31_000).toISOString() }, { ...approval, expiresAt: new Date(now + 901_000).toISOString() }]) {
      expect(() => ownerEmailRolloutBindings({ ...input, STAGING_OWNER_EMAIL_ENROLLMENT_APPROVAL: JSON.stringify(bad) }, context)).toThrow(/preflight/);
    }
  });
});
