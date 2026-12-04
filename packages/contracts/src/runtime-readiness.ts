import { z } from "zod";
import { EffectiveConfigurationReadinessSchema } from "./settings";

const RuntimeStateSchema = z.enum(["ready", "unconfigured", "configured", "maintenance", "blocked"]);
const BindingStateSchema = z.enum(["bound", "missing"]);

export const PublicReadinessSchema = z.object({ status: z.enum(["ready", "not_ready"]) });

export const AdminRuntimeReadinessSchema = z.object({
  environment: z.enum(["development", "test", "staging", "production", "invalid"]),
  executionMode: z.enum(["worker", "isolated_test"]),
  lifecycle: z.enum(["unconfigured", "configured", "maintenance", "operational"]),
  provenance: z.enum(["synthetic", "isolated", "actual", "unknown"]),
  resourceScope: z.string(),
  state: RuntimeStateSchema,
  activation: z.object({ protectedAuth: z.boolean(), ownerAccess: z.boolean(), productionOperation: z.boolean(), publicContent: z.boolean() }),
  bindings: z.object({ database: BindingStateSchema, publicMedia: BindingStateSchema, privateMedia: BindingStateSchema, backups: BindingStateSchema }),
  configuration: EffectiveConfigurationReadinessSchema.optional(),
  providers: z.object({
    authEmail: z.object({ deliveryRequested: z.boolean(), liveDeliveryAuthorized: z.boolean() }),
    resend: z.object({ credentialConfigured: z.boolean(), deliveryRequested: z.boolean(), liveDeliveryAuthorized: z.boolean() }),
    line: z.object({ credentialConfigured: z.boolean(), deliveryRequested: z.boolean(), liveDeliveryAuthorized: z.boolean() }),
    systemNotifications: z.object({ deliveryRequested: z.boolean(), liveDeliveryAuthorized: z.boolean(), recipientConfigured: z.boolean(), applicationBaseUrlConfigured: z.boolean() }),
  }),
  secrets: z.object({
    ownerBootstrapEmailConfigured: z.boolean(), reservationTokenSecretConfigured: z.boolean(),
    resendApiKeyConfigured: z.boolean(), resendReplyToConfigured: z.boolean(),
    lineChannelTokenConfigured: z.boolean(), lineRecipientConfigured: z.boolean(),
    systemNotificationRecipientConfigured: z.boolean(),
  }),
  modules: z.array(z.object({
    id: z.string(), title: z.string(), state: z.enum(["enabled", "disabled", "blocked", "not_configurable"]),
    implementationAvailability: z.enum(["source_present", "partial", "not_started", "unassessed"]),
    implementationEvidence: z.array(z.string()),
    qualification: z.enum(["unverified"]),
    activation: z.object({ requested: z.boolean(), authorized: z.boolean(), effective: z.boolean() }),
    dependencies: z.array(z.string()), configurationRequirements: z.array(z.string()), blockers: z.array(z.string()),
    authorizationRequirements: z.array(z.object({
      capability: z.string(), roles: z.array(z.enum(["owner", "manager", "marketing", "staff"])),
      activationFlag: z.string(), accessBoundary: z.string(),
      status: z.enum(["disabled", "blocked", "authorized"]), blockers: z.array(z.string()),
    }).strict()),
    configurationReadiness: z.array(z.object({
      requirement: z.string(),
      status: z.enum(["missing", "configured", "invalid", "pending_verification", "verified", "approved", "externally_blocked"]),
    }).strict()),
  })),
  issues: z.array(z.string()),
});

export type AdminRuntimeReadiness = z.infer<typeof AdminRuntimeReadinessSchema>;
