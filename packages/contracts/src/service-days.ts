import { z } from "zod";

export const ServiceDayStatusSchema = z.enum(["open", "closing", "closed"]);

export const ServiceDaySchema = z.object({
  id: z.string().min(1),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: ServiceDayStatusSchema,
  revision: z.number().int().positive(),
  openedBy: z.string().min(1),
  openedAt: z.string().datetime(),
  closingStartedBy: z.string().min(1).nullable(),
  closingStartedAt: z.string().datetime().nullable(),
  closedBy: z.string().min(1).nullable(),
  closedAt: z.string().datetime().nullable(),
});

export const ServiceDayCloseBlockersSchema = z.object({
  activeSessions: z.number().int().nonnegative(),
  unsettledBills: z.number().int().nonnegative(),
  pendingPaymentVerifications: z.number().int().nonnegative(),
  financialReconciliationIssues: z.number().int().nonnegative(),
  unreconciledPaymentMethods: z.number().int().nonnegative(),
});

export const ServiceDayReconciliationMethodSchema = z.enum(["cash", "bank_transfer"]);
const satang = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const revision = z.number().int().positive();

export const ServiceDayReconciliationRecordSchema = z.object({
  id: z.string().min(1), serviceDayId: z.string().min(1), method: ServiceDayReconciliationMethodSchema,
  revision, expectedPaymentCount: z.number().int().positive(), expectedSatang: satang, countedSatang: satang,
  varianceReason: z.string().min(1).max(300).nullable(), actorId: z.string().min(1),
  createdAt: z.string().datetime(),
});

export const ServiceDayReconciliationStatusSchema = z.object({
  method: ServiceDayReconciliationMethodSchema,
  expectedPaymentCount: z.number().int().nonnegative(), expectedSatang: satang,
  status: z.enum(["not_required", "required", "stale", "reconciled"]),
  record: ServiceDayReconciliationRecordSchema.nullable(),
});

export const ServiceDayCurrentSchema = z.object({
  serviceDay: ServiceDaySchema.nullable(),
  blockers: ServiceDayCloseBlockersSchema,
  reconciliations: z.array(ServiceDayReconciliationStatusSchema).length(2),
});

export const ServiceDayOpenInputSchema = z.object({}).strict();
export const ServiceDayCloseInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();
export const ServiceDayReconciliationInputSchema = z.object({
  method: ServiceDayReconciliationMethodSchema,
  expectedRevision: z.number().int().nonnegative(),
  expectedPaymentCount: z.number().int().positive(),
  expectedSatang: satang,
  countedSatang: satang,
  varianceReason: z.string().trim().max(300).default(""),
}).strict().superRefine((value, context) => {
  if (value.countedSatang !== value.expectedSatang && !value.varianceReason) {
    context.addIssue({ code: "custom", path: ["varianceReason"], message: "Record a reason for the reconciliation variance." });
  }
});

export const ServiceDayReconciliationResultSchema = z.object({
  record: ServiceDayReconciliationRecordSchema,
  created: z.boolean(),
});

export const ServiceDayMutationSchema = z.object({
  serviceDay: ServiceDaySchema,
  blockers: ServiceDayCloseBlockersSchema,
});

export type ServiceDay = z.infer<typeof ServiceDaySchema>;
export type ServiceDayCloseBlockers = z.infer<typeof ServiceDayCloseBlockersSchema>;
export type ServiceDayReconciliationInput = z.infer<typeof ServiceDayReconciliationInputSchema>;
