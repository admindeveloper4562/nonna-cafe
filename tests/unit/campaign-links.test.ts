import { describe, expect, it } from "vitest";
import { CampaignLinkContentIdSchema, CampaignLinkCreateInputSchema, CampaignLinkFieldsSchema } from "../../packages/contracts/src";
import { buildCampaignTrackingDestination } from "../../src/marketing/tracking-links";

describe("campaign tracking links", () => {
  it("accepts only allowlisted app destinations and non-identifying campaign labels", () => {
    const base = { campaignId: crypto.randomUUID(), expectedCampaignRevision: 3, source: "instagram", medium: "qr-print", destinationPath: "/promotions" };
    expect(CampaignLinkCreateInputSchema.safeParse(base).success).toBe(true);
    expect(CampaignLinkFieldsSchema.safeParse({ ...base, destinationPath: "https://outside.example" }).success).toBe(false);
    expect(CampaignLinkFieldsSchema.safeParse({ ...base, destinationPath: "/promotions?next=https://outside.example" }).success).toBe(false);
    expect(CampaignLinkCreateInputSchema.safeParse({ ...base, contentId: "guest@example.com" }).success).toBe(false);
    expect(CampaignLinkContentIdSchema.safeParse("link-0123456789abcdef0123456789abcdef").success).toBe(true);
    expect(CampaignLinkContentIdSchema.safeParse("phone-081-234-5678").success).toBe(false);
  });

  it("keeps UTM attribution on internal destinations and marks expired offers", () => {
    const campaignId = "00000000-0000-4000-8000-000000000001";
    const contentId = "link-0123456789abcdef0123456789abcdef";
    expect(buildCampaignTrackingDestination({ destinationPath: "/en/promotions", source: "facebook", medium: "organic-social", contentId, campaignId, expiredOffer: true }))
      .toBe(`/en/promotions?utm_source=facebook&utm_medium=organic-social&utm_campaign=${campaignId}&utm_content=${contentId}&offer=expired`);
    expect(buildCampaignTrackingDestination({ destinationPath: "//evil.example", source: "facebook", medium: "organic-social", contentId, campaignId })).toBeUndefined();
    expect(buildCampaignTrackingDestination({ destinationPath: "/menu", source: "facebook", medium: "organic-social", contentId, campaignId: "bad" })).toBeUndefined();
  });
});
