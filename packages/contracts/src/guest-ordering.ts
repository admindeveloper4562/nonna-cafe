import { z } from "zod";

export const GuestTableResolutionSchema = z.object({
  table: z.object({ displayId: z.string().min(1).max(32), zoneName: z.string().min(1).max(100) }).strict(),
  orderingAvailable: z.literal(true),
  synthetic: z.literal(true),
}).strict();

export type GuestTableResolution = z.infer<typeof GuestTableResolutionSchema>;
