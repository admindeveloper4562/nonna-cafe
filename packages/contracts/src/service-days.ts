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

export const ProtectedActualServiceDayBlockersSchema = z.object({
  activeSessions: z.number().int().nonnegative(),
  unresolvedOrders: z.number().int().nonnegative(),
});

export const ProtectedActualServiceDayCurrentSchema = z.object({
  synthetic: z.literal(false),
  serviceDay: ServiceDaySchema.nullable(),
  blockers: ProtectedActualServiceDayBlockersSchema,
});

export const ProtectedActualServiceDayMutationSchema = z.object({
  synthetic: z.literal(false),
  serviceDay: ServiceDaySchema,
  blockers: ProtectedActualServiceDayBlockersSchema,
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

export const ServiceDayRecoverySchema = z.object({
  id: z.string().min(1),
  serviceDayId: z.string().min(1),
  paymentId: z.string().min(1),
  paperReference: z.string().min(3).max(80),
  originalOccurredAt: z.string().datetime(),
  actorId: z.string().min(1),
  createdAt: z.string().datetime(),
});

export const ServiceDayRecoveryPaymentSchema = z.object({
  paymentId: z.string().min(1),
  billReference: z.string().min(1),
  method: ServiceDayReconciliationMethodSchema,
  receivedSatang: satang,
  changeSatang: satang,
  verifiedAt: z.string().datetime(),
  recovery: ServiceDayRecoverySchema.nullable(),
});

export const ServiceDayCurrentSchema = z.object({
  serviceDay: ServiceDaySchema.nullable(),
  blockers: ServiceDayCloseBlockersSchema,
  reconciliations: z.array(ServiceDayReconciliationStatusSchema).length(2),
  recoveryPayments: z.array(ServiceDayRecoveryPaymentSchema).default([]),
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

export const ServiceDayRecoveryInputSchema = z.object({
  paymentId: z.string().min(1).max(100),
  paperReference: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{2,79}$/),
  originalOccurredAt: z.string().datetime(),
}).strict();

export const ServiceDayRecoveryResultSchema = z.object({
  record: ServiceDayRecoverySchema,
  created: z.boolean(),
});

export const ServiceDayPaperPaymentInputSchema = z.object({
  paperReference: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{2,79}$/),
  existingBillReference: z.string().trim().min(1).max(80).optional(),
  totalSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  method: ServiceDayReconciliationMethodSchema,
  receivedSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  transactionReference: z.string().trim().min(1).max(120).optional(),
  originalOccurredAt: z.string().datetime(),
  confirmReceived: z.literal(true),
}).strict().superRefine((value, context) => {
  if (value.method === "bank_transfer") {
    if (!value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "A bank transfer reference is required." });
    if (value.receivedSatang !== value.totalSatang) context.addIssue({ code: "custom", path: ["receivedSatang"], message: "A recovered transfer must match the recorded bill amount." });
  } else {
    if (value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "Cash payments do not use a transfer reference." });
    if (value.receivedSatang < value.totalSatang) context.addIssue({ code: "custom", path: ["receivedSatang"], message: "Cash received cannot be less than the recovered bill amount." });
  }
});

export const ServiceDayPaperPaymentResultSchema = z.object({
  serviceDayId: z.string().min(1),
  paperReference: z.string().min(3).max(80),
  billId: z.string().min(1),
  billReference: z.string().min(1),
  paymentId: z.string().min(1),
  method: ServiceDayReconciliationMethodSchema,
  totalSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  receivedSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  changeSatang: satang,
  originalOccurredAt: z.string().datetime(),
  recordedAt: z.string().datetime(),
  actorId: z.string().min(1),
  created: z.boolean(),
  linkedExisting: z.boolean(),
});

export const ServiceDayMutationSchema = z.object({
  serviceDay: ServiceDaySchema,
  blockers: ServiceDayCloseBlockersSchema,
});

export type ServiceDay = z.infer<typeof ServiceDaySchema>;
export type ServiceDayCloseBlockers = z.infer<typeof ServiceDayCloseBlockersSchema>;
export type ProtectedActualServiceDayBlockers = z.infer<typeof ProtectedActualServiceDayBlockersSchema>;
export type ServiceDayReconciliationInput = z.infer<typeof ServiceDayReconciliationInputSchema>;
export type ServiceDayRecovery = z.infer<typeof ServiceDayRecoverySchema>;
export type ServiceDayRecoveryInput = z.infer<typeof ServiceDayRecoveryInputSchema>;
export type ServiceDayPaperPaymentInput = z.infer<typeof ServiceDayPaperPaymentInputSchema>;
