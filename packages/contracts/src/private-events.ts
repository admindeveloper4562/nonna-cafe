import { z } from "zod";
import { ApiLocaleSchema } from "./public";

export const PrivateEventStatusSchema = z.enum(["scheduled", "arrived", "cancelled"]);
export const PrivateEventPreorderStatusSchema = z.enum([
  "none", "draft", "approved", "pending_conversion", "requires_review", "converted", "cancelled",
]);

/** A contact-free projection. Reservation contact fields are deliberately absent. */
export const PrivateEventSchema = z.object({
  id: z.string().uuid(),
  reservationId: z.string().uuid(),
  eventLabel: z.string().min(1).max(120),
  status: PrivateEventStatusSchema,
  revision: z.number().int().positive(),
  businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requestedTimeLocal: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  partySize: z.number().int().positive(),
  zoneId: z.string().nullable(),
  diningSessionId: z.string().uuid().nullable(),
  preorderStatus: PrivateEventPreorderStatusSchema,
  preorderRevision: z.number().int().nonnegative(),
  depositPolicyStatus: z.literal("unconfigured"),
  synthetic: z.literal(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const PrivateEventListSchema = z.object({ events: z.array(PrivateEventSchema).max(100), synthetic: z.literal(true) });

export const PrivateEventCreateInputSchema = z.object({
  expectedReservationRevision: z.number().int().positive(),
  reservationId: z.string().uuid(),
  eventLabel: z.string().trim().min(1).max(120),
}).strict();

export const PrivateEventPreorderLineInputSchema = z.object({
  itemId: z.string().min(1).max(80),
  locale: ApiLocaleSchema,
  quantity: z.number().int().min(1).max(20),
  specialInstructions: z.string().trim().max(300).default(""),
  takeaway: z.boolean().default(false),
}).strict();

export const PrivateEventPreordersDraftInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  items: z.array(PrivateEventPreorderLineInputSchema).min(1).max(20),
}).strict().superRefine((value, context) => {
  if (new Set(value.items.map((item) => item.itemId)).size !== value.items.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Choose each menu item once." });
  }
});

export const PrivateEventPreorderApprovalInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();

export const PrivateEventPreorderLineSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().min(1).max(80),
  menuRevision: z.number().int().positive(),
  itemName: z.string().min(1).max(160),
  locale: ApiLocaleSchema,
  quantity: z.number().int().min(1).max(20),
  specialInstructions: z.string().max(300),
  takeaway: z.boolean(),
  synthetic: z.literal(true),
});

export const PrivateEventPreordersSchema = z.object({
  event: PrivateEventSchema,
  items: z.array(PrivateEventPreorderLineSchema).max(20),
  conversionStatus: z.enum(["not_ready", "pending_conversion", "manual_review_required"]),
  synthetic: z.literal(true),
});

export type PrivateEvent = z.infer<typeof PrivateEventSchema>;
export type PrivateEventPreorderLine = z.infer<typeof PrivateEventPreorderLineSchema>;
