import { z } from "zod";

const count = z.number().int().nonnegative();

const EvidenceCountsSchema = z.object({
  linkOpens: count,
  qrOpens: count,
  reservationRequests: count,
  confirmedReservations: count,
  arrivedReservations: count,
  voucherRedemptions: count,
});

const ReservationSourceTotalsSchema = z.object({
  trackedLinkRequests: count,
  selfReportedOnlyRequests: count,
  unattributedRequests: count,
  sourceConflicts: count,
});

export const CampaignAttributionReportSchema = z.object({
  period: z.object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    timeZone: z.literal("Asia/Bangkok"),
    untilExclusiveUtc: z.string().datetime(),
  }).strict(),
  methodology: z.object({
    linkRule: z.literal("server_redirect_open; not a person or visit"),
    reservationRule: z.literal("matching active link parameter on this request only; not proof of a click or visit"),
    voucherRule: z.literal("staff-recorded redemption count; no transaction amount inferred"),
    sourcePrecedence: z.literal("matching active link parameter receives campaign association; self-reported source remains separate"),
    conflictRule: z.literal("different direct-link and self-reported channels are counted as conflicts, not silently merged"),
    attributedRevenueStatus: z.literal("unavailable without verified transaction-level campaign evidence"),
    incrementalRevenueStatus: z.literal("not measured"),
    causalContributionStatus: z.literal("not established"),
  }),
  actualReservationSources: ReservationSourceTotalsSchema,
  syntheticReservationSources: ReservationSourceTotalsSchema,
  campaigns: z.array(z.object({
    campaignId: z.string().uuid(),
    slug: z.string(),
    titleThai: z.string().nullable(),
    titleEnglish: z.string().nullable(),
    syntheticCampaign: z.boolean(),
    actual: EvidenceCountsSchema,
    synthetic: EvidenceCountsSchema,
    attributedRevenueSatang: z.null(),
  })).max(200),
  campaignsTruncated: z.boolean(),
}).strict();

export type CampaignAttributionReport = z.infer<typeof CampaignAttributionReportSchema>;
export type CampaignAttributionEvidenceCounts = z.infer<typeof EvidenceCountsSchema>;
