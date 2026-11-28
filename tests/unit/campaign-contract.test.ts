import { describe, expect, it } from "vitest";
import { CampaignDraftInputSchema, CampaignEditInputSchema } from "../../packages/contracts/src";

const draft = {
  slug: "local-test-campaign",
  objective: "Synthetic local workflow",
  targetAudience: "Development only",
  startAt: "2026-12-01T03:00:00.000Z",
  endAt: "2026-12-02T03:00:00.000Z",
  budgetSatang: null,
  responsibleUserId: null,
  channels: ["facebook", "instagram"],
  translations: [
    { locale: "th-TH", title: "แคมเปญทดสอบ", description: "ข้อมูลสังเคราะห์", offerTerms: null },
    { locale: "en", title: "Synthetic campaign", description: "Development fixture", offerTerms: null },
  ],
};

describe("campaign draft contract", () => {
  it("accepts an unknown budget, two locales, unique channels and a valid UTC window", () => {
    expect(CampaignDraftInputSchema.safeParse(draft).success).toBe(true);
  });

  it("rejects invalid windows, duplicate channels, repeated locales and unsafe budget values", () => {
    expect(CampaignDraftInputSchema.safeParse({ ...draft, endAt: draft.startAt }).success).toBe(false);
    expect(CampaignDraftInputSchema.safeParse({ ...draft, channels: ["line", "line"] }).success).toBe(false);
    expect(CampaignDraftInputSchema.safeParse({ ...draft, translations: [draft.translations[0], draft.translations[0]] }).success).toBe(false);
    expect(CampaignDraftInputSchema.safeParse({ ...draft, budgetSatang: 1.5 }).success).toBe(false);
  });

  it("requires a positive expected revision for edits", () => {
    expect(CampaignEditInputSchema.safeParse({ ...draft, expectedRevision: 1 }).success).toBe(true);
    expect(CampaignEditInputSchema.safeParse({ ...draft, expectedRevision: 0 }).success).toBe(false);
  });
});
