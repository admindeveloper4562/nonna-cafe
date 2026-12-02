import { z } from "zod";

export const RmsNotificationEventTypeSchema = z.enum([
  "payment_evidence_uploaded",
  "payment_verified",
  "payment_rejected",
  "service_day_summary",
]);

const satang = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const businessDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const RmsNotificationServiceDaySummaryPayloadSchema = z.object({
  businessDate,
  verifiedPayments: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  settledRevenueSatang: satang,
  cashReceivedSatang: satang,
  cashChangeSatang: satang,
  cashSettledSatang: satang,
  bankTransferSettledSatang: satang,
  tipSatang: satang,
  refundSatang: satang,
  refundedTipSatang: satang,
  recoveredPayments: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
}).strict();

export const RmsNotificationStateSchema = z.enum(["pending", "retry", "accepted", "delivered", "failed"]);

export const RmsNotificationSchema = z.object({
  id: z.string().min(1),
  eventType: RmsNotificationEventTypeSchema,
  channel: z.literal("line"),
  billReference: z.string().min(1).nullable(),
  serviceDayDate: businessDate.nullable(),
  state: RmsNotificationStateSchema,
  attempts: z.number().int().min(0).max(4),
  maxAttempts: z.literal(4),
  nextAttemptAt: z.string().datetime().nullable(),
  errorCode: z.enum([
    "synthetic_transient_failure",
    "synthetic_permanent_failure",
    "synthetic_retry_exhausted",
    "provider_transport_failed",
    "provider_request_rejected",
    "provider_invalid_message",
    "provider_retry_exhausted",
  ]).nullable(),
  deliveryMode: z.enum(["synthetic", "provider"]).nullable(),
  revision: z.number().int().positive(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  acceptedAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
});

export const RmsNotificationQueueSchema = z.object({
  items: z.array(RmsNotificationSchema),
  synthetic: z.literal(true),
  externalDeliveryEnabled: z.boolean(),
});

export const RmsNotificationProcessInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  syntheticOutcome: z.enum(["delivered", "transient_failure", "permanent_failure"]),
}).strict();

export const RmsNotificationProcessResultSchema = z.object({
  id: z.string().min(1),
  state: RmsNotificationStateSchema,
  attempts: z.number().int().min(1).max(4),
  revision: z.number().int().positive(),
  created: z.boolean(),
  synthetic: z.boolean(),
});

export const RmsNotificationDeliveryInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
}).strict();

export const RmsNotificationDeliveryResultSchema = RmsNotificationProcessResultSchema.extend({
  state: z.enum(["accepted", "retry", "failed"]),
  synthetic: z.literal(false),
});

export const RmsNotificationServiceDaySummaryResultSchema = z.object({
  id: z.string().min(1),
  serviceDayId: z.string().min(1),
  businessDate,
  state: RmsNotificationStateSchema,
  revision: z.number().int().positive(),
  created: z.boolean(),
  summary: RmsNotificationServiceDaySummaryPayloadSchema,
}).strict();

export type RmsNotification = z.infer<typeof RmsNotificationSchema>;
export type RmsNotificationProcessInput = z.infer<typeof RmsNotificationProcessInputSchema>;
export type RmsNotificationDeliveryInput = z.infer<typeof RmsNotificationDeliveryInputSchema>;
export type RmsNotificationServiceDaySummaryPayload = z.infer<typeof RmsNotificationServiceDaySummaryPayloadSchema>;
