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
});

export const ServiceDayCurrentSchema = z.object({
  serviceDay: ServiceDaySchema.nullable(),
  blockers: ServiceDayCloseBlockersSchema,
});

export const ServiceDayOpenInputSchema = z.object({}).strict();
export const ServiceDayCloseInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();

export const ServiceDayMutationSchema = z.object({
  serviceDay: ServiceDaySchema,
  blockers: ServiceDayCloseBlockersSchema,
});

export type ServiceDay = z.infer<typeof ServiceDaySchema>;
export type ServiceDayCloseBlockers = z.infer<typeof ServiceDayCloseBlockersSchema>;
