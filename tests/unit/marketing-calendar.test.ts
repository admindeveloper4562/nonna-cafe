import { describe, expect, it } from "vitest";
import { CalendarDraftInputSchema, CalendarRangeSchema, CalendarRescheduleInputSchema } from "../../packages/contracts/src";

const item = {
  campaignId: null, channel: "instagram", contentType: "story", scheduledAt: "2026-12-01T03:30:00.000Z",
  assignedUserId: null, mediaAssetId: null, titleTh: "ฉบับทดสอบ", titleEn: null,
  captionTh: "", captionEn: "", reviewNotes: "",
};

describe("marketing calendar contract", () => {
  it("requires Thai source content and accepts a timezone-qualified schedule", () => {
    expect(CalendarDraftInputSchema.safeParse(item).success).toBe(true);
    expect(CalendarDraftInputSchema.safeParse({ ...item, titleTh: " " }).success).toBe(false);
    expect(CalendarDraftInputSchema.safeParse({ ...item, scheduledAt: "2026-12-01T10:30" }).success).toBe(false);
    expect(CalendarDraftInputSchema.safeParse({ ...item, hashtags: ["no-hash"] }).success).toBe(false);
  });

  it("requires an expected revision before rescheduling", () => {
    expect(CalendarRescheduleInputSchema.safeParse({ expectedRevision: 1, scheduledAt: item.scheduledAt }).success).toBe(true);
    expect(CalendarRescheduleInputSchema.safeParse({ expectedRevision: 0, scheduledAt: item.scheduledAt }).success).toBe(false);
  });

  it("accepts only bounded timezone-qualified ranges", () => {
    expect(CalendarRangeSchema.safeParse({ from: "2026-12-01T00:00:00+07:00", to: "2026-12-31T00:00:00+07:00" }).success).toBe(true);
    expect(CalendarRangeSchema.safeParse({ from: "2026-12-01T00:00:00", to: "2026-12-02T00:00:00Z" }).success).toBe(false);
    expect(CalendarRangeSchema.safeParse({ from: "2026-12-01T00:00:00Z", to: "2027-03-01T00:00:00Z" }).success).toBe(false);
  });
});
