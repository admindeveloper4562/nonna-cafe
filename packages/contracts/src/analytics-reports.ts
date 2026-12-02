import { z } from "zod";

const validDay = (value: string) => {
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
};

export const BusinessDaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(validDay);

export const AnalyticsFunnelQuerySchema = z.object({ from: BusinessDaySchema, to: BusinessDaySchema }).strict().refine(({ from, to }) => {
  const first = Date.parse(`${from}T00:00:00.000Z`);
  const last = Date.parse(`${to}T00:00:00.000Z`);
  return last >= first && last - first <= 92 * 24 * 60 * 60 * 1000;
});

const count = z.number().int().nonnegative();
const ratio = z.number().min(0).max(1).nullable();
const financialMetric = z.number().int().safe().nonnegative().nullable();
const FinancialDatasetSchema = z.object({
  status: z.enum(["complete", "partial", "unavailable", "restricted"]),
  periodDays: count,
  recordDays: count,
  revenueDays: count,
  transactionDays: count,
  guestDays: count,
  marketingCostDays: count,
  revenueSatang: financialMetric,
  transactionCount: financialMetric,
  guestCount: financialMetric,
  adCostSatang: financialMetric,
});

const FunnelDatasetSchema = z.object({
  hasRecords: z.boolean(),
  engagement: z.object({
    pageViews: count,
    menuViews: count,
    menuItemInteractions: count,
    galleryInteractions: count,
    reservationStarts: count,
    campaignLinkOpens: count,
    qrCodeOpens: count,
  }),
  reservationCohort: z.object({
    requests: count,
    requestedGuests: count,
    confirmedRequests: count,
    confirmationRate: ratio,
    arrivedParties: count,
    arrivedPartySize: count,
    arrivalRate: ratio,
  }),
  redemptions: count,
});

export const AnalyticsFunnelReportSchema = z.object({
  period: z.object({ from: BusinessDaySchema, to: BusinessDaySchema, timeZone: z.literal("Asia/Bangkok"), untilExclusiveUtc: z.string().datetime() }),
  actual: FunnelDatasetSchema,
  synthetic: FunnelDatasetSchema,
  financials: z.object({ actual: FinancialDatasetSchema, synthetic: FinancialDatasetSchema }),
});

export type AnalyticsFunnelReport = z.infer<typeof AnalyticsFunnelReportSchema>;

const trendCount = count.nullable();
const AnalyticsTrendPointSchema = z.object({
  date: BusinessDaySchema,
  eventRecords: count,
  pageViews: trendCount,
  menuViews: trendCount,
  reservationRequests: count,
  confirmations: count,
  arrivals: count,
  reviewedFeedback: count,
  averageFeedbackRating: z.number().min(1).max(5).nullable(),
});
const AnalyticsFinancialTrendPointSchema = z.object({
  date: BusinessDaySchema,
  recordPresent: z.boolean(),
  revenueSatang: financialMetric,
  transactions: financialMetric,
  guests: financialMetric,
  marketingCostSatang: financialMetric,
});

export const AnalyticsTrendReportSchema = z.object({
  period: z.object({ from: BusinessDaySchema, to: BusinessDaySchema, timeZone: z.literal("Asia/Bangkok") }),
  actual: z.array(AnalyticsTrendPointSchema).max(93),
  synthetic: z.array(AnalyticsTrendPointSchema).max(93),
  financials: z.object({
    status: z.enum(["available", "restricted"]),
    actual: z.array(AnalyticsFinancialTrendPointSchema).max(93).nullable(),
    synthetic: z.array(AnalyticsFinancialTrendPointSchema).max(93).nullable(),
  }),
});

export type AnalyticsTrendReport = z.infer<typeof AnalyticsTrendReportSchema>;
