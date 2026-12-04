import { z } from "zod";
import { BusinessDaySchema } from "./analytics-reports";

export const AdminReportTypeSchema = z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "campaign", "reservation", "feedback", "financial", "settlement", "completeness"]);
export const AdminReportBasisSchema = z.enum(["actual", "synthetic", "both"]);
export const AdminReportQuerySchema = z.object({
  from: BusinessDaySchema,
  to: BusinessDaySchema,
  type: AdminReportTypeSchema,
  basis: AdminReportBasisSchema.default("both"),
  comparison: z.enum(["none", "previous_period"]).default("none"),
  format: z.enum(["json", "csv"]).default("json"),
}).strict().superRefine(({ from, to, type, comparison }, context) => {
  const first = Date.parse(`${from}T00:00:00.000Z`);
  const last = Date.parse(`${to}T00:00:00.000Z`);
  const maxDays = type === "yearly" || type === "quarterly" ? 3660
    : type === "weekly" || type === "monthly" || type === "settlement" ? 366 : 93;
  if (last < first || last - first > (maxDays - 1) * 24 * 60 * 60 * 1000) {
    context.addIssue({ code: "custom", message: `Report range must be between 1 and ${maxDays} Bangkok calendar days.` });
  }
  if (comparison === "previous_period" && !["weekly", "monthly", "quarterly", "yearly"].includes(type)) {
    context.addIssue({ code: "custom", path: ["comparison"], message: "Previous-period comparison is available for calendar reports only." });
  }
});

const count = z.number().int().nonnegative();
const money = z.number().int().safe().nonnegative().nullable();
const nullableCount = count.nullable();
const ReportRowSchema = z.object({
  period: z.string().min(1).max(23),
  basis: z.enum(["actual", "synthetic"]),
  campaignSlug: z.string().max(100).nullable(),
  eventRecords: nullableCount,
  pageViews: nullableCount,
  menuViews: nullableCount,
  reservationRequests: nullableCount,
  confirmedRequests: nullableCount,
  arrivedReservations: nullableCount,
  requestedPartySize: nullableCount,
  arrivedPartySizeBooked: nullableCount,
  redemptions: nullableCount,
  reviewedFeedback: nullableCount,
  averageFeedbackRating: z.number().min(1).max(5).nullable(),
  expectedDays: count,
  recordDays: nullableCount,
  revenueDays: nullableCount,
  transactionDays: nullableCount,
  guestDays: nullableCount,
  marketingCostDays: nullableCount,
  revenueSatang: money,
  transactions: nullableCount,
  guests: nullableCount,
  marketingCostSatang: money,
  financialStatus: z.enum(["restricted", "unavailable", "partial", "complete", "not_applicable"]),
  sourceTypes: z.array(z.enum(["pos", "accounting", "bank", "manual", "other"])),
  verificationStates: z.array(z.enum(["verified", "estimated", "unverified"])),
  revisionCount: nullableCount,
  linkOpens: nullableCount,
  qrOpens: nullableCount,
  attributedRevenueSatang: z.null(),
  settledRevenueSatang: money.optional(),
  cashReceivedSatang: money.optional(),
  cashChangeSatang: money.optional(),
  cashSettledSatang: money.optional(),
  bankTransferSettledSatang: money.optional(),
  tipSatang: money.optional(),
  refundSatang: money.optional(),
  refundedTipSatang: money.optional(),
  discountSatang: money.optional(),
  depositSettledSatang: money.optional(),
  depositHeldSatang: money.optional(),
  verifiedPayments: nullableCount.optional(),
  cancelledOrders: nullableCount.optional(),
  replacedOrders: nullableCount.optional(),
  recoveredPayments: nullableCount.optional(),
});

export const AdminReportSchema = z.object({
  reportVersion: z.literal("0.1.0"),
  type: AdminReportTypeSchema,
  period: z.object({ from: z.string(), to: z.string(), timeZone: z.literal("Asia/Bangkok"), granularity: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly", "campaign"]) }),
  basis: AdminReportBasisSchema,
  generatedAt: z.string().datetime(),
  definitions: z.array(z.string().min(1).max(300)).max(12),
  rows: z.array(ReportRowSchema).max(200),
  comparison: z.object({ from: BusinessDaySchema, to: BusinessDaySchema, rows: z.array(ReportRowSchema).max(200) }).optional(),
  truncated: z.boolean(),
});

export const PreparedWeeklySettlementReportSchema = z.object({
  weekStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weekEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preparedAt: z.string().datetime(),
  scheduledTime: z.string().datetime(),
  cronExpression: z.literal("15 17 * * 0"),
  report: AdminReportSchema,
}).strict().refine((snapshot) => snapshot.report.type === "settlement"
  && snapshot.report.basis === "synthetic"
  && snapshot.report.period.timeZone === "Asia/Bangkok"
  && snapshot.report.period.from === snapshot.weekStartDate
  && snapshot.report.period.to === snapshot.weekEndDate
  && snapshot.report.period.granularity === "weekly", "Invalid weekly settlement snapshot provenance");

export type AdminReport = z.infer<typeof AdminReportSchema>;
export type AdminReportQuery = z.infer<typeof AdminReportQuerySchema>;
export type PreparedWeeklySettlementReport = z.infer<typeof PreparedWeeklySettlementReportSchema>;
