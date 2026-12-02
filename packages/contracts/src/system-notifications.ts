import { z } from "zod";

export const SystemNotificationClassificationSchema = z.enum([
  "privacy_request_received", "privacy_owner_action_required", "privacy_request_lifecycle", "critical_system_incident",
]);
export const SystemNotificationItemSchema = z.object({
  id: z.string().min(1).max(80),
  classification: SystemNotificationClassificationSchema,
  reference: z.string().min(8).max(32),
  cmsPath: z.string().startsWith("/admin/"),
  requestType: z.enum(["access", "correction", "delete", "anonymize", "offboard", "revoke_token"]).nullable(),
  recordType: z.enum(["reservation", "feedback", "staff", "payment_evidence"]).nullable(),
  requestStatus: z.enum(["open", "approved", "completed", "denied"]).nullable(),
  incidentType: z.enum(["backup_failure", "recovery_failure", "critical_operational"]).nullable(),
  occurredAt: z.string().datetime({ offset: true }),
  isSynthetic: z.boolean(),
  state: z.enum(["pending", "retry", "accepted", "failed"]),
  attempts: z.number().int().min(0).max(4),
  maxAttempts: z.literal(4),
  nextAttemptAt: z.string().datetime({ offset: true }).nullable(),
  errorCode: z.string().max(80).nullable(),
  providerAcceptedAt: z.string().datetime({ offset: true }).nullable(),
  revision: z.number().int().positive(),
});
export const SystemNotificationQueueSchema = z.object({
  items: z.array(SystemNotificationItemSchema).max(100),
  deliveryEnabled: z.boolean(),
  recipientConfigured: z.boolean(),
});
export const SystemNotificationIncidentInputSchema = z.object({
  classification: z.enum(["backup_failure", "recovery_failure", "critical_operational"]),
  evidenceReference: z.string().regex(/^(?:gh-run|backup-run|recovery-run|incident):[A-Za-z0-9._/-]{6,90}$/),
}).strict();
export const SystemNotificationIncidentResultSchema = z.object({ id: z.string().uuid(), reference: z.string().regex(/^INC-[A-F0-9]{8}$/), verifiedAt: z.string().datetime({ offset: true }) });
export const SystemNotificationDispatchResultSchema = z.object({
  id: z.string().min(1), state: z.enum(["pending", "retry", "accepted", "failed"]),
  attempts: z.number().int().min(0).max(4), revision: z.number().int().positive(), providerAccepted: z.boolean(),
});
