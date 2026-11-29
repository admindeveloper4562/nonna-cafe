import { z } from "zod";

export const KitchenQueueSchema = z.object({
  items: z.array(z.object({
    id: z.string().uuid(),
    orderId: z.string().uuid(),
    tableDisplay: z.string().min(1),
    zoneNames: z.string(),
    itemName: z.string().min(1),
    quantity: z.number().int().positive(),
    specialInstructions: z.string(),
    takeaway: z.boolean(),
    status: z.enum(["submitted", "accepted", "preparing", "ready"]),
    revision: z.number().int().positive(),
    createdAt: z.string().datetime(),
    preparationStartedAt: z.string().datetime().nullable(),
  })),
  synthetic: z.literal(true),
});

export const KitchenTransitionInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  action: z.enum(["accept", "start", "ready", "reject", "delivered"]),
  reason: z.string().trim().max(300).optional(),
}).strict().superRefine((input, context) => {
  if (input.action === "reject" && !input.reason) context.addIssue({ code: "custom", path: ["reason"], message: "A reason is required to reject a kitchen item." });
});

export const KitchenTransitionResultSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["accepted", "preparing", "ready", "rejected", "delivered"]),
  revision: z.number().int().positive(),
});

export type KitchenQueue = z.infer<typeof KitchenQueueSchema>;
export type KitchenQueueItem = KitchenQueue["items"][number];
export type KitchenTransitionInput = z.infer<typeof KitchenTransitionInputSchema>;
