import { z } from "zod";

export const AdminSystemHealthSchema = z.object({
  applicationVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  environment: z.enum(["development", "test", "staging", "production"]),
  checkedAt: z.string().datetime(),
  database: z.object({ appliedMigrations: z.number().int().nonnegative(), latestMigration: z.string().nullable() }),
  mediaBinding: z.enum(["bound", "not_configured"]),
  features: z.object({ developmentAuth: z.boolean(), reservations: z.boolean(), analytics: z.boolean(), mediaPublishing: z.boolean() }),
  notifications: z.object({ pending: z.number().int().nonnegative(), retry: z.number().int().nonnegative(), failed: z.number().int().nonnegative() }),
  externalMonitoring: z.literal("not_configured"),
  providerBackups: z.literal("not_configured"),
});

export type AdminSystemHealth = z.infer<typeof AdminSystemHealthSchema>;
