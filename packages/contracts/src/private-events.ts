import { z } from "zod";
import { ApiLocaleSchema } from "./public";

export const PrivateEventStatusSchema = z.enum(["scheduled", "arrived", "cancelled"]);
export const PrivateEventPreorderStatusSchema = z.enum([
  "none", "draft", "approved", "pending_conversion", "requires_review", "converted", "cancelled",
]);
export const PrivateEventDepositPolicySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("unconfigured") }).strict(),
  z.object({ mode: z.literal("no_deposit") }).strict(),
  z.object({ mode: z.literal("fixed"), amountSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict(),
]);
export const PrivateEventDepositPolicyInputSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("no_deposit") }).strict(),
  z.object({ mode: z.literal("fixed"), amountSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict(),
]);
export const PrivateEventDepositPolicyDraftInputSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  policy: PrivateEventDepositPolicyInputSchema,
}).strict();
export const PrivateEventDepositPolicyWorkflowInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();
const PrivateEventDepositPolicyRevisionSchema = z.object({
  revision: z.number().int().positive(),
  state: z.enum(["draft", "approved", "published", "archived"]),
  policy: PrivateEventDepositPolicyInputSchema,
  verifiedAt: z.string().datetime().nullable(),
  publishedAt: z.string().datetime().nullable(),
}).strict();
export const AdminPrivateEventDepositPolicySchema = z.object({
  current: PrivateEventDepositPolicyRevisionSchema.nullable(),
  latest: PrivateEventDepositPolicyRevisionSchema.nullable(),
  latestRevision: z.number().int().nonnegative(),
}).strict();
export const PrivateEventDepositPolicyDraftResultSchema = z.object({
  id: z.string().uuid(), revision: z.number().int().positive(), state: z.literal("draft"),
}).strict();
export const PrivateEventDepositPolicyTransitionResultSchema = z.object({
  revision: z.number().int().positive(), state: z.enum(["approved", "published"]),
}).strict();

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
  coordinatorUserId: z.string().min(1).max(80).nullable(),
  coordinatorDisplayName: z.string().max(120).nullable(),
  diningSessionId: z.string().uuid().nullable(),
  preorderStatus: PrivateEventPreorderStatusSchema,
  preorderRevision: z.number().int().nonnegative(),
  preorderOrderId: z.string().uuid().nullable(),
  preorderOrderTotalSatang: z.number().int().nonnegative().nullable(),
  preorderReviewReason: z.enum(["menu_changed", "menu_unavailable", "locale_mismatch"]).nullable(),
  depositPolicyRevision: z.number().int().positive().nullable(),
  depositPolicy: PrivateEventDepositPolicySchema,
  depositPolicyStatus: z.enum(["unconfigured", "no_deposit", "fixed_amount"]),
  synthetic: z.literal(true),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const PrivateEventListSchema = z.object({ events: z.array(PrivateEventSchema).max(100), synthetic: z.literal(true) });

export const PrivateEventCoordinatorsSchema = z.object({
  coordinators: z.array(z.object({ id: z.string().min(1).max(80), displayName: z.string().min(1).max(120) }).strict()).max(100),
  synthetic: z.literal(true),
}).strict();

export const PrivateEventCoordinatorAssignmentInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  coordinatorUserId: z.string().trim().min(1).max(80).nullable(),
}).strict();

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
export const PrivateEventDepositStatusSchema = z.enum(["pending", "verified_held", "applied", "owner_review", "rejected"]);
export const PrivateEventDepositSchema = z.object({
  id: z.string().uuid(), privateEventId: z.string().uuid(), amountSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  method: z.enum(["cash", "bank_transfer"]), status: PrivateEventDepositStatusSchema, revision: z.number().int().positive(),
  transactionReference: z.string().max(120).nullable(), receivedAmountSatang: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(),
  changeSatang: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), serviceDayId: z.string().nullable(),
  submittedBy: z.string().min(1), verifiedBy: z.string().nullable(), appliedPaymentId: z.string().nullable(),
  rejectionReason: z.string().nullable(), ownerReviewReason: z.string().nullable(),
  createdAt: z.string().datetime(), verifiedAt: z.string().datetime().nullable(), appliedAt: z.string().datetime().nullable(),
}).strict();
export const PrivateEventDepositListSchema = z.object({ privateEventId: z.string().uuid(), deposits: z.array(PrivateEventDepositSchema).max(10), synthetic: z.literal(true) }).strict();
export const PrivateEventDepositCreateInputSchema = z.object({ method: z.enum(["cash", "bank_transfer"]),
  transactionReference: z.string().trim().min(1).max(120).nullable().default(null) }).strict().superRefine((value, context) => {
  if (value.method === "bank_transfer" && !value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "A transfer reference is required." });
  if (value.method === "cash" && value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "Cash deposits do not use a transfer reference." });
});
export const PrivateEventDepositVerifyInputSchema = z.object({ expectedRevision: z.number().int().positive(),
  receivedAmountSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict();
export const PrivateEventDepositRejectInputSchema = z.object({ expectedRevision: z.number().int().positive(),
  reason: z.string().trim().min(1).max(300) }).strict();
export const PrivateEventDepositResultSchema = z.object({ deposit: PrivateEventDepositSchema, created: z.boolean() }).strict();
export const PrivateEventPreorderConversionInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  acceptCurrentMenu: z.boolean().default(false),
}).strict();
export const PrivateEventDepositPolicyVerificationResultSchema = z.object({
  revision: z.number().int().positive(), status: z.literal("verified"), verifiedAt: z.string().datetime(),
}).strict();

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
  conversionStatus: z.enum(["not_ready", "pending_conversion", "manual_review_required", "converted"]),
  synthetic: z.literal(true),
});

export type PrivateEvent = z.infer<typeof PrivateEventSchema>;
export type PrivateEventCoordinator = z.infer<typeof PrivateEventCoordinatorsSchema>["coordinators"][number];
export type PrivateEventDeposit = z.infer<typeof PrivateEventDepositSchema>;
export type PrivateEventPreorderLine = z.infer<typeof PrivateEventPreorderLineSchema>;
export type PrivateEventDepositPolicy = z.infer<typeof PrivateEventDepositPolicySchema>;
export type PrivateEventDepositPolicyInput = z.infer<typeof PrivateEventDepositPolicyInputSchema>;
