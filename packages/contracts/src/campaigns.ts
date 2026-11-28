import { z } from "zod";

export const CampaignChannelSchema = z.enum([
  "facebook", "instagram", "tiktok", "line", "google-business-profile", "website", "print", "event",
]);
export const CampaignStatusSchema = z.enum(["draft", "approved", "active", "ended"]);

const CampaignTranslationSchema = z.object({
  locale: z.enum(["th-TH", "en"]),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(3000),
  offerTerms: z.string().max(2000).nullable(),
});

const CampaignDraftFieldsSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  objective: z.string().trim().min(1).max(500),
  targetAudience: z.string().trim().max(500),
  startAt: z.string().datetime({ offset: true }),
  endAt: z.string().datetime({ offset: true }),
  budgetSatang: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
  offerRedemptionLimit: z.number().int().min(1).max(1_000_000).nullable().default(null),
  promotionPublicDisplay: z.boolean().default(false),
  isSynthetic: z.boolean().default(true),
  responsibleUserId: z.string().min(1).max(80).nullable(),
  channels: z.array(CampaignChannelSchema).min(1).max(8),
  translations: z.array(CampaignTranslationSchema).length(2),
}).superRefine((campaign, context) => {
  if (new Date(campaign.endAt).getTime() <= new Date(campaign.startAt).getTime()) {
    context.addIssue({ code: "custom", path: ["endAt"], message: "Campaign end must be after its start." });
  }
  if (new Set(campaign.channels).size !== campaign.channels.length) {
    context.addIssue({ code: "custom", path: ["channels"], message: "Campaign channels must be unique." });
  }
  if (new Set(campaign.translations.map(({ locale }) => locale)).size !== 2) {
    context.addIssue({ code: "custom", path: ["translations"], message: "Provide Thai and English campaign content." });
  }
  if (campaign.promotionPublicDisplay && campaign.translations.some(({ offerTerms }) => !offerTerms?.trim())) {
    context.addIssue({ code: "custom", path: ["translations"], message: "Both Thai and English terms are required for a displayed offer." });
  }
});

export const CampaignDraftInputSchema = CampaignDraftFieldsSchema;
export const CampaignEditInputSchema = z.intersection(CampaignDraftFieldsSchema, z.object({ expectedRevision: z.number().int().positive() }));
export const CampaignWorkflowInputSchema = z.object({ expectedRevision: z.number().int().positive() });

export const AdminCampaignSchema = z.object({
  id: z.string().min(1), slug: z.string(), objective: z.string(), targetAudience: z.string(),
  startAt: z.string().datetime(), endAt: z.string().datetime(), budgetSatang: z.number().int().nonnegative().nullable(),
  offerRedemptionLimit: z.number().int().positive().max(1_000_000).nullable().default(null),
  promotionPublicDisplay: z.boolean().default(false), ownerPublicationApproved: z.boolean().default(false), isSynthetic: z.boolean().default(false),
  responsibleUserId: z.string().nullable(), status: CampaignStatusSchema, revision: z.number().int().positive(),
  approvedBy: z.string().nullable(), approvedAt: z.string().datetime().nullable(),
  createdBy: z.string(), createdAt: z.string().datetime(), updatedAt: z.string().datetime(),
  channels: z.array(CampaignChannelSchema), translations: z.array(CampaignTranslationSchema).length(2),
});

export const AdminCampaignsResponseSchema = z.object({ campaigns: z.array(AdminCampaignSchema) });
export const AdminCampaignMutationSchema = z.object({ campaign: AdminCampaignSchema });
export const AdminCampaignRevisionsSchema = z.object({
  campaignId: z.string(),
  revisions: z.array(z.object({
    revision: z.number().int().positive(), state: CampaignStatusSchema,
    snapshot: AdminCampaignSchema, actorId: z.string(), createdAt: z.string().datetime(),
  })),
});
export const MarketingOverviewSchema = z.object({
  campaignCount: z.number().int().nonnegative(),
  draftCount: z.number().int().nonnegative(),
  approvedCount: z.number().int().nonnegative(),
  activeCount: z.number().int().nonnegative(),
  endedCount: z.number().int().nonnegative(),
});

export type CampaignDraftInput = z.infer<typeof CampaignDraftInputSchema>;
export type AdminCampaign = z.infer<typeof AdminCampaignSchema>;
