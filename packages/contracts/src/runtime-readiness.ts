import { z } from "zod";

const RuntimeStateSchema = z.enum(["ready", "unconfigured", "maintenance", "blocked"]);
const BindingStateSchema = z.enum(["bound", "missing"]);

export const PublicReadinessSchema = z.object({ status: z.enum(["ready", "not_ready"]) });

export const AdminRuntimeReadinessSchema = z.object({
  environment: z.enum(["development", "staging", "production", "invalid"]),
  executionMode: z.enum(["worker", "isolated_test"]),
  lifecycle: z.enum(["unconfigured", "maintenance", "operational"]),
  provenance: z.enum(["synthetic", "isolated", "actual", "unknown"]),
  resourceScope: z.string(),
  state: RuntimeStateSchema,
  activation: z.object({ protectedAuth: z.boolean(), ownerAccess: z.boolean(), productionOperation: z.boolean(), publicContent: z.boolean() }),
  bindings: z.object({ database: BindingStateSchema, publicMedia: BindingStateSchema, privateMedia: BindingStateSchema, backups: BindingStateSchema }),
  providers: z.object({
    resend: z.object({ credentialConfigured: z.boolean(), deliveryRequested: z.boolean(), liveDeliveryAuthorized: z.boolean() }),
    line: z.object({ credentialConfigured: z.boolean(), deliveryRequested: z.boolean(), liveDeliveryAuthorized: z.boolean() }),
  }),
  secrets: z.object({
    ownerBootstrapEmailConfigured: z.boolean(), reservationTokenSecretConfigured: z.boolean(),
    resendApiKeyConfigured: z.boolean(), resendReplyToConfigured: z.boolean(),
    lineChannelTokenConfigured: z.boolean(), lineRecipientConfigured: z.boolean(),
  }),
  modules: z.array(z.object({
    id: z.string(), title: z.string(), state: z.enum(["enabled", "disabled", "blocked", "not_configurable"]),
    implementationAvailability: z.enum(["source_present", "partial", "not_started", "unassessed"]),
    qualification: z.enum(["unverified"]),
    activation: z.object({ requested: z.boolean(), authorized: z.boolean(), effective: z.boolean() }),
    dependencies: z.array(z.string()), configurationRequirements: z.array(z.string()), blockers: z.array(z.string()),
  })),
  issues: z.array(z.string()),
});

export type AdminRuntimeReadiness = z.infer<typeof AdminRuntimeReadinessSchema>;
