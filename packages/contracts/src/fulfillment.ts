import { z } from "zod";
import { PublicMenuOptionChoiceSchema } from "./public";

const FulfillmentQueueItemsSchema = z.array(z.object({
    id: z.string().uuid(),
    itemName: z.string().min(1),
    quantity: z.number().int().positive().max(20),
    specialInstructions: z.string(),
    takeaway: z.boolean(),
    optionChoices: z.array(PublicMenuOptionChoiceSchema).max(12).default([]),
    tableDisplay: z.string().min(1),
    zoneNames: z.string(),
    status: z.enum(["ready", "delivered"]),
    pickedUpQuantity: z.number().int().nonnegative(),
    deliveredQuantity: z.number().int().nonnegative(),
    revision: z.number().int().nonnegative(),
    createdAt: z.string().datetime(),
  }));

export const FulfillmentQueueSchema = z.object({
  items: FulfillmentQueueItemsSchema,
  synthetic: z.literal(true),
});

export const ProtectedActualFulfillmentQueueSchema = z.object({
  items: FulfillmentQueueItemsSchema,
  synthetic: z.literal(false),
});

export const FulfillmentActionInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  action: z.enum(["pickup", "deliver", "report_issue"]),
  quantity: z.number().int().positive().max(20).optional(),
  issueCode: z.enum(["incorrect_item", "damaged_item", "other"]).optional(),
}).strict().superRefine((input, context) => {
  if (input.action === "report_issue" && (!input.issueCode || input.quantity !== undefined)) {
    context.addIssue({ code: "custom", path: ["issueCode"], message: "Choose an issue type and omit quantity." });
  }
  if (input.action !== "report_issue" && (!input.quantity || input.issueCode !== undefined)) {
    context.addIssue({ code: "custom", path: ["quantity"], message: "Pickup and delivery require a quantity only." });
  }
});

export const FulfillmentActionResultSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["pickup", "deliver", "report_issue"]),
  pickedUpQuantity: z.number().int().nonnegative(),
  deliveredQuantity: z.number().int().nonnegative(),
  revision: z.number().int().positive(),
  itemStatus: z.enum(["ready", "delivered"]),
});

export type FulfillmentQueue = z.infer<typeof FulfillmentQueueSchema>;
export type FulfillmentQueueItem = FulfillmentQueue["items"][number];
export type FulfillmentActionInput = z.infer<typeof FulfillmentActionInputSchema>;
