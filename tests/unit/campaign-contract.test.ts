import { describe, expect, it } from "vitest";
import { CampaignDraftInputSchema, CampaignEditInputSchema, MarketingOverviewSchema } from "../../packages/contracts/src";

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

describe("marketing overview contract", () => {
  const empty = {
    period: { from: "2026-11-01", to: "2026-11-30", timeZone: "Asia/Bangkok" },
    campaigns: { total: 0, draft: 0, approved: 0, active: 0, ended: 0, synthetic: 0, nonSynthetic: 0 },
    content: { total: 0, draft: 0, review: 0, approved: 0, published: 0, synthetic: 0, nonSynthetic: 0 },
    engagement: { campaignLinkOpens: 0, campaignLinkOpensSynthetic: 0, campaignLinkOpensNonSynthetic: 0, qrCodeOpens: 0, qrCodeOpensSynthetic: 0, qrCodeOpensNonSynthetic: 0 },
    redemptions: { total: 0, synthetic: 0, nonSynthetic: 0 },
    campaignRevenue: { status: "unavailable", revenueSatang: null },
  };

  it("accepts persisted zero counts while keeping unavailable campaign revenue null", () => {
    expect(MarketingOverviewSchema.parse(empty).campaignRevenue.revenueSatang).toBeNull();
  });

  it("rejects negative aggregates and invented zero revenue", () => {
    expect(MarketingOverviewSchema.safeParse({ ...empty, campaigns: { ...empty.campaigns, total: -1 } }).success).toBe(false);
    expect(MarketingOverviewSchema.safeParse({ ...empty, campaignRevenue: { status: "unavailable", revenueSatang: 0 } }).success).toBe(false);
  });
});
