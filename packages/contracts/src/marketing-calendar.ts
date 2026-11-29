import { z } from "zod";
import { CampaignChannelSchema } from "./campaigns";

export const CalendarContentTypeSchema = z.enum([
  "facebook-post", "instagram-post", "reel", "story", "line-announcement", "website-article", "website-promotion",
]);
export const CalendarStatusSchema = z.enum(["draft", "review", "approved", "published"]);

export const CalendarDraftInputSchema = z.object({
  campaignId: z.string().min(1).max(80).nullable(),
  channel: CampaignChannelSchema,
  contentType: CalendarContentTypeSchema,
  scheduledAt: z.string().datetime({ offset: true }),
  assignedUserId: z.string().min(1).max(80).nullable(),
  mediaAssetId: z.string().min(1).max(160).nullable(),
  titleTh: z.string().trim().min(1).max(200),
  titleEn: z.string().trim().max(200).nullable().default(null),
  captionTh: z.string().max(5000),
  captionEn: z.string().max(5000),
  hookTh: z.string().max(500).default(""),
  hookEn: z.string().max(500).default(""),
  ctaTh: z.string().max(500).default(""),
  ctaEn: z.string().max(500).default(""),
  hashtags: z.array(z.string().regex(/^#[\p{L}\p{N}_]{1,80}$/u)).max(30).default([]),
  series: z.string().trim().max(100).nullable().default(null),
  reviewNotes: z.string().max(3000),
});
export const CalendarEditInputSchema = z.intersection(CalendarDraftInputSchema, z.object({ expectedRevision: z.number().int().positive() }));
export const CalendarRescheduleInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  scheduledAt: z.string().datetime({ offset: true }),
});
export const CalendarWorkflowInputSchema = z.object({ expectedRevision: z.number().int().positive() });
export const CalendarRangeSchema = z.object({
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
}).superRefine((range, context) => {
  const duration = new Date(range.to).getTime() - new Date(range.from).getTime();
  if (duration <= 0 || duration > 62 * 24 * 60 * 60 * 1000) {
    context.addIssue({ code: "custom", path: ["to"], message: "Calendar range must be positive and no longer than 62 days." });
  }
});

export const CalendarItemSchema = z.object({
  id: z.string().min(1), campaignId: z.string().nullable(), channel: CampaignChannelSchema,
  contentType: CalendarContentTypeSchema, scheduledAt: z.string().datetime(), status: CalendarStatusSchema,
  assignedUserId: z.string().nullable(), assignedUserName: z.string().nullable(),
  mediaAssetId: z.string().nullable(), mediaPreviewUrl: z.string().nullable(), mediaAlt: z.string().nullable(),
  titleTh: z.string(), titleEn: z.string().nullable(), captionTh: z.string(), captionEn: z.string(),
  hookTh: z.string(), hookEn: z.string(), ctaTh: z.string(), ctaEn: z.string(), hashtags: z.array(z.string()), series: z.string().nullable(),
  reviewNotes: z.string(), revision: z.number().int().positive(), isSynthetic: z.boolean(),
  createdBy: z.string(), reviewedBy: z.string().nullable(), approvedAt: z.string().datetime().nullable(),
  publishedAt: z.string().datetime().nullable(), createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  campaignSlug: z.string().nullable(), campaignTitleTh: z.string().nullable(),
});
export const CalendarItemResponseSchema = z.object({ item: CalendarItemSchema });
export const CalendarListResponseSchema = z.object({ items: z.array(CalendarItemSchema) });
export const CalendarOptionsSchema = z.object({
  campaigns: z.array(z.object({ id: z.string(), slug: z.string(), titleTh: z.string() })),
  assignees: z.array(z.object({ id: z.string(), name: z.string(), role: z.enum(["owner", "manager", "marketing", "staff"]) })),
  media: z.array(z.object({ id: z.string(), url: z.string(), alt: z.string() })),
});
export const CalendarRevisionsSchema = z.object({
  itemId: z.string(), revisions: z.array(z.object({
    revision: z.number().int().positive(), state: CalendarStatusSchema, snapshot: CalendarItemSchema,
    actorId: z.string(), createdAt: z.string().datetime(),
  })),
});

export type CalendarDraftInput = z.infer<typeof CalendarDraftInputSchema>;
export type CalendarItem = z.infer<typeof CalendarItemSchema>;
