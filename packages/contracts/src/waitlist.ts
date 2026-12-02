import { z } from "zod";

export const WaitlistStatusSchema = z.enum(["waiting", "called", "seated", "cancelled", "no_show"]);

export const WaitlistEntrySchema = z.object({
  id: z.string().uuid(),
  partySize: z.number().int().min(1).max(100),
  preferredZoneId: z.string().min(1).nullable(),
  preferredZoneName: z.string().min(1).nullable(),
  status: WaitlistStatusSchema,
  revision: z.number().int().positive(),
  seatedSessionId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  synthetic: z.literal(true),
}).strict();

export const WaitlistListSchema = z.object({ entries: z.array(WaitlistEntrySchema).max(500), synthetic: z.literal(true) }).strict();

export const WaitlistCreateInputSchema = z.object({
  partySize: z.number().int().min(1).max(100),
  preferredZoneId: z.string().min(1).max(80).nullable().default(null),
}).strict();

export const WaitlistTransitionInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  status: z.enum(["waiting", "called", "cancelled", "no_show"]),
  priorityExceptionReason: z.string().trim().min(1).max(300).optional(),
}).strict();

export const WaitlistSeatInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  tableIds: z.array(z.string().min(1).max(80)).min(1).max(10),
  priorityExceptionReason: z.string().trim().min(1).max(300).optional(),
}).strict().refine((value) => new Set(value.tableIds).size === value.tableIds.length, "Choose each table once.");

export const WaitlistMutationResultSchema = z.object({
  id: z.string().uuid(),
  status: WaitlistStatusSchema,
  revision: z.number().int().positive(),
  diningSessionId: z.string().uuid().nullable(),
}).strict();

export const WaitlistSeatResultSchema = z.object({
  waitlistId: z.string().uuid(),
  revision: z.number().int().positive(),
  status: z.literal("seated"),
  diningSessionId: z.string().uuid(),
  partySize: z.number().int().min(1).max(100),
  tableCount: z.number().int().positive().max(10),
  synthetic: z.literal(true),
}).strict();

export type WaitlistEntry = z.infer<typeof WaitlistEntrySchema>;
export type WaitlistStatus = z.infer<typeof WaitlistStatusSchema>;
export type WaitlistList = z.infer<typeof WaitlistListSchema>;
export type WaitlistCreateInput = z.infer<typeof WaitlistCreateInputSchema>;
export type WaitlistTransitionInput = z.infer<typeof WaitlistTransitionInputSchema>;
export type WaitlistSeatInput = z.infer<typeof WaitlistSeatInputSchema>;
export type WaitlistSeatResult = z.infer<typeof WaitlistSeatResultSchema>;
