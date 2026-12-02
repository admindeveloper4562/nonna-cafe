import { z } from "zod";

export const RmsNotificationEventTypeSchema = z.enum([
  "payment_evidence_uploaded",
  "payment_verified",
  "payment_rejected",
]);

export const RmsNotificationStateSchema = z.enum(["pending", "retry", "accepted", "delivered", "failed"]);

export const RmsNotificationSchema = z.object({
  id: z.string().min(1),
  eventType: RmsNotificationEventTypeSchema,
  channel: z.literal("line"),
  billReference: z.string().min(1),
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

export type RmsNotification = z.infer<typeof RmsNotificationSchema>;
export type RmsNotificationProcessInput = z.infer<typeof RmsNotificationProcessInputSchema>;
export type RmsNotificationDeliveryInput = z.infer<typeof RmsNotificationDeliveryInputSchema>;
