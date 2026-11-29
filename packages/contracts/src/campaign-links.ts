import { z } from "zod";

export const CampaignLinkSourceSchema = z.enum([
  "facebook", "instagram", "tiktok", "line", "google-business-profile", "website", "print", "event",
]);
export const CampaignLinkMediumSchema = z.enum([
  "organic-social", "paid-social", "qr-print", "owned-channel", "email", "event", "referral",
]);
export const CampaignLinkDestinationSchema = z.enum([
  "/", "/our-story", "/menu", "/experiences", "/gallery", "/reservations", "/feedback",
  "/promotions", "/events", "/journal", "/visit", "/contact", "/policies/privacy", "/policies/terms",
  "/en/", "/en/our-story", "/en/menu", "/en/experiences", "/en/gallery", "/en/reservations",
  "/en/feedback", "/en/promotions", "/en/events", "/en/journal", "/en/visit", "/en/contact",
  "/en/policies/privacy", "/en/policies/terms",
]);
export const CampaignLinkContentIdSchema = z.string().regex(/^link-[0-9a-f]{32}$/);

export const CampaignLinkFieldsSchema = z.object({
  source: CampaignLinkSourceSchema,
  medium: CampaignLinkMediumSchema,
  destinationPath: CampaignLinkDestinationSchema,
});

export const CampaignLinkCreateInputSchema = CampaignLinkFieldsSchema.extend({
  campaignId: z.string().uuid(),
  expectedCampaignRevision: z.number().int().positive(),
}).strict();

export const CampaignLinkStateSchema = z.enum(["active", "paused", "archived"]);
export const CampaignLinkStateInputSchema = z.object({ expectedRevision: z.number().int().positive() });

export const AdminCampaignLinkSchema = z.object({
  id: z.string().uuid(), code: z.string().regex(/^[0-9a-f]{32}$/), campaignId: z.string().uuid(), campaignSlug: z.string(),
  titleThai: z.string(), titleEnglish: z.string(), ...CampaignLinkFieldsSchema.shape, contentId: CampaignLinkContentIdSchema,
  state: CampaignLinkStateSchema, revision: z.number().int().positive(), createdAt: z.string().datetime(),
});
export const AdminCampaignLinksSchema = z.object({ links: z.array(AdminCampaignLinkSchema) });
export const CampaignLinkMutationSchema = z.object({ link: AdminCampaignLinkSchema, path: z.string().regex(/^\/r\/[0-9a-f]{32}$/) });
export const CampaignLinkStateResultSchema = z.object({ id: z.string().uuid(), state: CampaignLinkStateSchema, revision: z.number().int().positive() });

export type CampaignLinkCreateInput = z.infer<typeof CampaignLinkCreateInputSchema>;
export type AdminCampaignLink = z.infer<typeof AdminCampaignLinkSchema>;
