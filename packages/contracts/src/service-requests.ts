import { z } from "zod";

export const ServiceRequestTypeSchema = z.enum(["assistance", "ice", "plates", "utensils", "takeaway_packaging", "bill"]);
export const ServiceRequestStatusSchema = z.enum(["requested", "acknowledged", "completed", "rejected"]);
export const ServiceRequestPricingStateSchema = z.enum(["no_charge", "awaiting_policy", "not_applicable"]);

export const GuestServiceRequestInputSchema = z.object({
  type: ServiceRequestTypeSchema,
  quantity: z.number().int().min(1).max(20).default(1),
}).strict().superRefine((value, context) => {
  if (["assistance", "bill"].includes(value.type) && value.quantity !== 1) {
    context.addIssue({ code: "custom", message: "This request does not accept a quantity.", path: ["quantity"] });
  }
});

export const ServiceRequestRecordSchema = z.object({
  id: z.string().uuid(), type: ServiceRequestTypeSchema,
  quantity: z.number().int().min(1).max(20), status: ServiceRequestStatusSchema,
  revision: z.number().int().positive(), pricingState: ServiceRequestPricingStateSchema,
  unitPriceSatang: z.number().int().nonnegative().nullable(), totalSatang: z.number().int().nonnegative().nullable(),
  createdAt: z.string().datetime(), updatedAt: z.string().datetime(), synthetic: z.literal(true),
}).strict();

export const GuestServiceRequestsSchema = z.object({ requests: z.array(ServiceRequestRecordSchema).max(100), synthetic: z.literal(true) }).strict();
export const GuestServiceRequestReceiptSchema = ServiceRequestRecordSchema;

export const StaffServiceRequestSchema = ServiceRequestRecordSchema.extend({
  sessionId: z.string().min(1),
  tableDisplay: z.string().min(1), zoneNames: z.string(),
  acknowledgedBy: z.string().nullable(), acknowledgedAt: z.string().datetime().nullable(),
  completedBy: z.string().nullable(), completedAt: z.string().datetime().nullable(),
  rejectedBy: z.string().nullable(), rejectedAt: z.string().datetime().nullable(),
  resolutionReason: z.string().nullable(), billId: z.string().nullable(),
}).strict();

export const StaffServiceRequestsSchema = z.object({ requests: z.array(StaffServiceRequestSchema).max(200), synthetic: z.literal(true) }).strict();

export const ServiceRequestActionInputSchema = z.object({
  action: z.enum(["acknowledge", "complete", "reject"]),
  expectedRevision: z.number().int().positive(),
  reason: z.string().trim().min(1).max(300).optional(),
}).strict().superRefine((value, context) => {
  if (value.action === "reject" && !value.reason?.trim()) {
    context.addIssue({ code: "custom", message: "Provide a reason when rejecting a request.", path: ["reason"] });
  }
});

export const ServiceRequestActionResultSchema = z.object({
  id: z.string().uuid(), status: ServiceRequestStatusSchema, revision: z.number().int().positive(),
  action: z.enum(["acknowledge", "complete", "reject"]), billReference: z.string().nullable(), synthetic: z.literal(true),
}).strict();

export type GuestServiceRequestInput = z.infer<typeof GuestServiceRequestInputSchema>;
export type GuestServiceRequests = z.infer<typeof GuestServiceRequestsSchema>;
export type ServiceRequestRecord = z.infer<typeof ServiceRequestRecordSchema>;
export type StaffServiceRequest = z.infer<typeof StaffServiceRequestSchema>;
