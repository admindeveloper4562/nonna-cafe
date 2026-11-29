import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const time = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}, "Use a valid Asia/Bangkok business date.");
const money = z.number().int().safe().min(0).max(1_000_000_000_000).nullable();
const count = z.number().int().safe().min(0).max(1_000_000_000).nullable();
const valueBasis = z.enum(["actual", "estimated", "projected", "synthetic"]);
const verificationState = z.enum(["unverified", "verified", "estimated"]);
const sourceType = z.enum(["pos", "accounting", "bank", "manual", "other"]);

export const DailyMetricValuesSchema = z.object({
  revenueSatang: money,
  guests: count,
  transactions: count,
  foodRevenueSatang: money,
  beverageRevenueSatang: money,
  adCostSatang: money,
  operatingExpenseSatang: money,
  valueBasis,
  sourceType,
  sourceReference: z.string().trim().min(1).max(300),
  verificationState,
}).strict().superRefine((value, context) => {
  if (value.valueBasis === "estimated" && value.verificationState !== "estimated") {
    context.addIssue({ code: "custom", path: ["verificationState"], message: "Estimated records must remain marked estimated." });
  }
  if (value.valueBasis === "synthetic" && value.verificationState === "verified") {
    context.addIssue({ code: "custom", path: ["verificationState"], message: "Synthetic records cannot be verified business data." });
  }
});

export const DailyMetricWriteSchema = DailyMetricValuesSchema.extend({
  expectedRevision: z.number().int().min(0).max(1_000_000),
}).strict();
export const DailyMetricApprovalInputSchema = z.object({ expectedRevision: z.number().int().positive().max(1_000_000) }).strict();

export const DailyMetricCsvRowSchema = DailyMetricValuesSchema.extend({ businessDate: day }).strict();
export const DailyMetricRangeSchema = z.object({ from: day, to: day }).strict().refine(({ from, to }) => {
  const start = Date.parse(`${from}T00:00:00.000Z`);
  const end = Date.parse(`${to}T00:00:00.000Z`);
  return end >= start && end - start <= 92 * 86400000;
});

export const DailyMetricRecordSchema = DailyMetricValuesSchema.extend({
  businessDate: day,
  currentRevision: z.number().int().nonnegative(),
  approvedRevision: z.number().int().positive().nullable(),
  completeness: z.enum(["complete", "partial"]),
  approvalState: z.enum(["pending", "approved"]),
  entryMethod: z.enum(["manual", "csv_import"]),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  createdAt: z.string().datetime(),
  approvedAt: z.string().datetime().nullable(),
});
export const DailyMetricRevisionSchema = DailyMetricValuesSchema.extend({
  revision: z.number().int().positive(),
  completeness: z.enum(["complete", "partial"]),
  approvalState: z.enum(["pending", "approved"]),
  entryMethod: z.enum(["manual", "csv_import"]),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  createdAt: z.string().datetime(),
  approvedAt: z.string().datetime().nullable(),
});
export const DailyMetricRevisionListSchema = z.object({ businessDate: day, revisions: z.array(DailyMetricRevisionSchema).max(50) });

export const DailyMetricListSchema = z.object({ records: z.array(DailyMetricRecordSchema) });
export const DailyMetricMutationSchema = z.object({ record: DailyMetricRecordSchema });
export const DailyMetricPreviewSchema = z.object({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  valid: z.boolean(),
  rows: z.array(DailyMetricCsvRowSchema),
  errors: z.array(z.object({ row: z.number().int().positive(), code: z.enum(["invalid_row", "duplicate_date", "date_already_recorded", "duplicate_import"]) })),
});
export const DailyMetricImportResultSchema = z.object({ importId: z.string().uuid(), rowCount: z.number().int().positive(), sha256: z.string().regex(/^[a-f0-9]{64}$/) });

export type DailyMetricValues = z.infer<typeof DailyMetricValuesSchema>;
export type DailyMetricWrite = z.infer<typeof DailyMetricWriteSchema>;
export type DailyMetricRecord = z.infer<typeof DailyMetricRecordSchema>;
export type DailyMetricRevision = z.infer<typeof DailyMetricRevisionSchema>;
export type DailyMetricCsvRow = z.infer<typeof DailyMetricCsvRowSchema>;
