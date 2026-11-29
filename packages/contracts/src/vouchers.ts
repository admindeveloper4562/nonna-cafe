import { z } from "zod";

const voucherCode = z.string().trim().toUpperCase().regex(/^NONNA(?:-[0-9A-F]{4}){8}$/);

export const VoucherIssueInputSchema = z.object({
  usageLimit: z.number().int().min(1).max(1000),
  validFrom: z.string().datetime({ offset: true }),
  validUntil: z.string().datetime({ offset: true }),
  expectedCampaignRevision: z.number().int().positive(),
}).superRefine((value, context) => {
  if (Date.parse(value.validUntil) <= Date.parse(value.validFrom)) context.addIssue({ code: "custom", path: ["validUntil"], message: "Voucher end must be after its start." });
});

export const VoucherStateInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
});

export const VoucherCodeInputSchema = z.object({ code: voucherCode });
export const VoucherVerifyInputSchema = VoucherCodeInputSchema;
export const VoucherRedeemInputSchema = VoucherCodeInputSchema.extend({
  idempotencyKey: z.string().uuid(),
  transactionRef: z.string().trim().max(100).nullable().optional(),
});

export const AdminVoucherSchema = z.object({
  id: z.string().uuid(), codeHint: z.string().length(4), state: z.enum(["active", "paused", "archived"]),
  usageLimit: z.number().int().positive(), redemptionCount: z.number().int().nonnegative(),
  validFrom: z.string().datetime(), validUntil: z.string().datetime(), revision: z.number().int().positive(),
  createdAt: z.string().datetime(),
});
export const AdminVouchersSchema = z.object({ campaignId: z.string().uuid(), vouchers: z.array(AdminVoucherSchema) });
export const VoucherIssueResultSchema = z.object({ voucher: AdminVoucherSchema, code: voucherCode });
export const VoucherStateResultSchema = z.object({ id: z.string().uuid(), state: z.enum(["active", "paused", "archived"]), revision: z.number().int().positive() });
export const VoucherVerificationSchema = z.object({
  valid: z.literal(true), codeHint: z.string().length(4), title: z.string(), offerTerms: z.string(),
  remainingUses: z.number().int().nonnegative(), validUntil: z.string().datetime(), synthetic: z.boolean(),
});
export const VoucherRedemptionReceiptSchema = z.object({
  redemptionId: z.string().uuid(), codeHint: z.string().length(4), redeemedAt: z.string().datetime(),
});
export const PublicPromotionsSchema = z.object({
  locale: z.enum(["th-TH", "en"]), items: z.array(z.object({
    slug: z.string(), title: z.string(), description: z.string(), offerTerms: z.string(),
    startAt: z.string().datetime(), endAt: z.string().datetime(), synthetic: z.boolean(),
  })),
});
