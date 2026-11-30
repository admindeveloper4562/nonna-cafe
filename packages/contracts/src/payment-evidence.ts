import { z } from "zod";

export const PaymentEvidenceSchema = z.object({
  id: z.string().uuid(),
  paymentId: z.string().min(1),
  billId: z.string().min(1),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  byteSize: z.number().int().positive().max(5_242_880),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  status: z.enum(["uploading", "pending", "accepted", "rejected"]),
  revision: z.number().int().positive(),
  uploadedAt: z.string().datetime(),
  uploadedBy: z.string().min(1),
  reviewedAt: z.string().datetime().nullable(),
  reviewReason: z.enum(["image_unreadable", "evidence_mismatch", "not_transfer_slip", "duplicate", "other"]).nullable(),
  retentionEligibleAt: z.string().datetime().nullable(),
  retentionEligible: z.boolean(),
  dispositionStatus: z.enum(["retained", "disposing", "disposed"]),
  synthetic: z.literal(true),
}).strict();

export const PaymentEvidenceListSchema = z.object({
  evidence: z.array(PaymentEvidenceSchema).max(100),
}).strict();

export const PaymentEvidenceUploadResultSchema = z.object({
  evidence: PaymentEvidenceSchema,
  created: z.boolean(),
}).strict();

export const PaymentEvidenceReviewInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  decision: z.enum(["accepted", "rejected"]),
  reason: z.enum(["image_unreadable", "evidence_mismatch", "not_transfer_slip", "duplicate", "other"]).optional(),
}).strict().superRefine((value, context) => {
  if (value.decision === "rejected" && !value.reason) {
    context.addIssue({ code: "custom", path: ["reason"], message: "A rejection reason is required." });
  }
  if (value.decision === "accepted" && value.reason !== undefined) {
    context.addIssue({ code: "custom", path: ["reason"], message: "Accepted evidence does not carry a rejection reason." });
  }
});

export const PaymentEvidenceDispositionInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  reason: z.literal("retention_period_complete"),
}).strict();

export const PaymentEvidenceDispositionResultSchema = z.object({
  evidenceId: z.string().uuid(),
  dispositionStatus: z.enum(["disposing", "disposed"]),
  revision: z.number().int().positive(),
}).strict();

export type PaymentEvidence = z.infer<typeof PaymentEvidenceSchema>;
export type PaymentEvidenceReviewInput = z.infer<typeof PaymentEvidenceReviewInputSchema>;
export type PaymentEvidenceDispositionInput = z.infer<typeof PaymentEvidenceDispositionInputSchema>;
