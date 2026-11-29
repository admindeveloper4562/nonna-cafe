import { describe, expect, it } from "vitest";
import { CampaignAttributionReportSchema, ReservationRequestInputSchema } from "../../packages/contracts/src";

const request = {
  locale: "en", businessDate: "2026-12-01", requestedTimeLocal: "11:00", partySize: 2,
  seatingPreference: null, guestName: "Synthetic guest", contactType: "email", contactValue: "guest@example.test",
  specialRequest: null, consentNoticeVersion: "development-v1", privacyNoticeAccepted: true,
};

describe("attribution contracts", () => {
  it("accepts only bounded direct campaign evidence and fixed self-reported sources", () => {
    expect(ReservationRequestInputSchema.safeParse({ ...request, campaignContentId: `link-${"a".repeat(32)}`, selfReportedSource: "instagram" }).success).toBe(true);
    expect(ReservationRequestInputSchema.safeParse({ ...request, campaignContentId: "https://evil.example", selfReportedSource: "other" }).success).toBe(false);
    expect(ReservationRequestInputSchema.safeParse({ ...request, selfReportedSource: "guest@example.test" }).success).toBe(false);
  });

  it("keeps campaign revenue unavailable and estimates unmeasured until transaction evidence exists", () => {
    const report = {
      period: { from: "2026-12-01", to: "2026-12-01", timeZone: "Asia/Bangkok", untilExclusiveUtc: "2026-12-01T17:00:00.000Z" },
      methodology: {
        linkRule: "server_redirect_open; not a person or visit",
        reservationRule: "matching active link parameter on this request only; not proof of a click or visit",
        voucherRule: "staff-recorded redemption count; no transaction amount inferred",
        sourcePrecedence: "matching active link parameter receives campaign association; self-reported source remains separate",
        conflictRule: "different direct-link and self-reported channels are counted as conflicts, not silently merged",
        attributedRevenueStatus: "unavailable without verified transaction-level campaign evidence",
        incrementalRevenueStatus: "not measured",
        causalContributionStatus: "not established",
      },
      actualReservationSources: { trackedLinkRequests: 0, selfReportedOnlyRequests: 0, unattributedRequests: 0, sourceConflicts: 0 },
      syntheticReservationSources: { trackedLinkRequests: 1, selfReportedOnlyRequests: 2, unattributedRequests: 1, sourceConflicts: 0 },
      campaignsTruncated: false,
      campaigns: [{
        campaignId: "f5000000-0000-4000-8000-000000000001", slug: "synthetic", titleThai: null, titleEnglish: "Synthetic",
        syntheticCampaign: true,
        actual: { linkOpens: 0, qrOpens: 0, reservationRequests: 0, confirmedReservations: 0, arrivedReservations: 0, voucherRedemptions: 0 },
        synthetic: { linkOpens: 2, qrOpens: 1, reservationRequests: 1, confirmedReservations: 1, arrivedReservations: 0, voucherRedemptions: 1 },
        attributedRevenueSatang: null,
      }],
    };
    expect(CampaignAttributionReportSchema.parse(report).campaigns[0]?.attributedRevenueSatang).toBeNull();
    expect(CampaignAttributionReportSchema.safeParse({ ...report, campaigns: [{ ...report.campaigns[0], attributedRevenueSatang: 100 }] }).success).toBe(false);
  });
});
