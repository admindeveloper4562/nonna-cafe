import { z } from "zod";
import { PublicMenuOptionChoiceSchema } from "./public";

export const KitchenQueueSchema = z.object({
  items: z.array(z.object({
    id: z.string().uuid(),
    orderId: z.string().uuid(),
    tableDisplay: z.string().min(1),
    zoneNames: z.string(),
    itemName: z.string().min(1),
    optionChoices: z.array(PublicMenuOptionChoiceSchema).max(12).default([]),
    quantity: z.number().int().positive(),
    specialInstructions: z.string(),
    takeaway: z.boolean(),
    status: z.enum(["submitted", "accepted", "preparing", "ready"]),
    revision: z.number().int().positive(),
    createdAt: z.string().datetime(),
    preparationStartedAt: z.string().datetime().nullable(),
    delayReportedAt: z.string().datetime().nullable(),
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

export const KitchenStationOperationsSchema = z.object({
  station: z.enum(["food", "beverage"]),
  paused: z.boolean(),
  revision: z.number().int().nonnegative(),
  items: z.array(z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    publishedSoldOut: z.boolean(),
    soldOut: z.boolean(),
    revision: z.number().int().nonnegative(),
  }).strict()),
  synthetic: z.literal(true),
}).strict();

export const KitchenStationPauseInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  paused: z.boolean(),
}).strict();

export const KitchenStationPauseResultSchema = z.object({
  station: z.enum(["food", "beverage"]),
  paused: z.boolean(),
  revision: z.number().int().positive(),
}).strict();

export const KitchenItemAvailabilityInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  soldOut: z.boolean(),
}).strict();

export const KitchenItemAvailabilityResultSchema = z.object({
  id: z.string().min(1),
  soldOut: z.boolean(),
  revision: z.number().int().positive(),
}).strict();

export const KitchenIssueCodeSchema = z.enum(["delay", "equipment", "ingredient", "quality", "other"]);

export const KitchenIssueReportInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  issueCode: KitchenIssueCodeSchema,
}).strict();

export const KitchenIssueRecordSchema = z.object({
  id: z.string().min(1),
  itemId: z.string().min(1),
  orderId: z.string().min(1),
  itemName: z.string().min(1),
  itemStatus: z.enum(["submitted", "accepted", "preparing", "ready", "rejected", "cancelled", "corrected", "delivered"]),
  issueCode: KitchenIssueCodeSchema,
  reportedAt: z.string().datetime(),
});

export const KitchenIssueInboxSchema = z.object({
  issues: z.array(KitchenIssueRecordSchema).max(100),
  synthetic: z.literal(true),
}).strict();

export const KitchenIssueReportResultSchema = z.object({
  issue: KitchenIssueRecordSchema,
  created: z.boolean(),
}).strict();

export const KitchenIssueAcknowledgeInputSchema = z.object({}).strict();

export const KitchenIssueAcknowledgeResultSchema = z.object({
  issueId: z.string().min(1),
  acknowledgedAt: z.string().datetime(),
  created: z.boolean(),
}).strict();

export type KitchenQueue = z.infer<typeof KitchenQueueSchema>;
export type KitchenQueueItem = KitchenQueue["items"][number];
export type KitchenTransitionInput = z.infer<typeof KitchenTransitionInputSchema>;
export type KitchenStationOperations = z.infer<typeof KitchenStationOperationsSchema>;
export type KitchenStationPauseInput = z.infer<typeof KitchenStationPauseInputSchema>;
export type KitchenItemAvailabilityInput = z.infer<typeof KitchenItemAvailabilityInputSchema>;
export type KitchenIssueCode = z.infer<typeof KitchenIssueCodeSchema>;
export type KitchenIssueRecord = z.infer<typeof KitchenIssueRecordSchema>;
export type KitchenIssueReportInput = z.infer<typeof KitchenIssueReportInputSchema>;
