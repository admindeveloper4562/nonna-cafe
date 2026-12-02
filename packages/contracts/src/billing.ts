import { z } from "zod";
import { DiningTableStatusSchema } from "./zone-layout";
import { PublicMenuOptionChoiceSchema } from "./public";

const satang = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const receiptReference = z.string().regex(/^REC-\d{8}-\d{4}$/);

export const BillStatusSchema = z.enum(["outstanding", "partially_paid", "settled"]);
export const BillPaymentMethodSchema = z.enum(["cash", "bank_transfer"]);
export const BillAdjustmentSchema = z.object({
  id: z.string().min(1), type: z.literal("discount"), amountSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reason: z.string().min(1).max(300), actorId: z.string().min(1), createdAt: z.string().datetime(),
  billRevisionBefore: z.number().int().positive(), billRevisionAfter: z.number().int().positive(),
  totalBeforeSatang: satang, totalAfterSatang: satang,
});
export const BillRefundSchema = z.object({
  id: z.string().min(1), paymentId: z.string().min(1), amountSatang: satang, tipSatang: satang,
  method: BillPaymentMethodSchema, transactionReference: z.string().max(120).nullable(), reason: z.string().min(1).max(300),
  actorId: z.string().min(1), createdAt: z.string().datetime(),
  billRevisionBefore: z.number().int().positive(), billRevisionAfter: z.number().int().positive(),
  statusBefore: BillStatusSchema, statusAfter: BillStatusSchema,
});
export const BillPaymentVerificationReversalSchema = z.object({
  id: z.string().min(1), paymentId: z.string().min(1), amountSatang: satang, tipSatang: satang,
  reason: z.string().min(1).max(300), actorId: z.string().min(1), createdAt: z.string().datetime(),
  billRevisionBefore: z.number().int().positive(), billRevisionAfter: z.number().int().positive(),
  statusBefore: BillStatusSchema, statusAfter: BillStatusSchema,
});

export const StaffBillingSessionsSchema = z.object({
  acceptedPaymentMethods: z.array(BillPaymentMethodSchema).max(2),
  sessions: z.array(z.object({
    id: z.string().min(1),
    revision: z.number().int().positive(),
    partySize: z.number().int().positive(),
    tables: z.array(z.object({
      displayId: z.string().min(1), zoneName: z.string().min(1), status: DiningTableStatusSchema,
    })).min(1).max(10),
    bill: z.object({
      id: z.string().min(1), reference: z.string().min(1), status: BillStatusSchema,
      revision: z.number().int().positive(), totalSatang: satang, paidSatang: satang,
    }).nullable(),
  })).max(200),
});

export const BillDetailSchema = z.object({
  bill: z.object({
    id: z.string().min(1), sessionId: z.string().min(1), reference: z.string().min(1),
    status: BillStatusSchema, revision: z.number().int().positive(), portionRevision: z.number().int().positive(),
    subtotalSatang: satang, discountSatang: satang, totalSatang: satang, tipRevision: z.number().int().positive(),
    paidSatang: satang, outstandingSatang: satang, tipSatang: satang, tipPaidSatang: satang,
    currency: z.literal("THB"), synthetic: z.literal(true),
  }),
  lines: z.array(z.object({
    id: z.string().min(1), name: z.string().min(1), locale: z.enum(["th-TH", "en"]),
    station: z.enum(["food", "beverage"]), quantity: z.number().int().positive(),
    unitPriceSatang: satang, totalSatang: satang, specialInstructions: z.string(),
    takeaway: z.boolean(), optionChoices: z.array(PublicMenuOptionChoiceSchema).max(12).default([]), sourceStatus: z.string(),
    privateEventId: z.string().uuid().nullable(),
  })).max(200),
  portions: z.array(z.object({ id: z.string().min(1), position: z.number().int().positive(),
    amountSatang: satang, paidSatang: satang, outstandingSatang: satang,
    privateEventId: z.string().uuid().nullable().default(null) })).max(20),
  payments: z.array(z.object({ id: z.string().min(1), method: BillPaymentMethodSchema,
    status: z.enum(["pending", "verified", "rejected"]), revision: z.number().int().positive(),
    claimedAmountSatang: satang, transactionReference: z.string().max(120).nullable(),
    receivedAmountSatang: satang.nullable(), changeSatang: satang,
    privateEventDepositId: z.string().uuid().nullable().default(null),
    privateEventId: z.string().uuid().nullable().default(null),
    depositReceivedAmountSatang: satang.nullable().default(null), depositChangeSatang: satang.nullable().default(null),
    createdAt: z.string().datetime(), rejectionReason: z.string().nullable(),
    receiptReference: receiptReference.nullable(), verificationReversed: z.boolean().default(false) })).max(100),
  adjustments: z.array(BillAdjustmentSchema).max(50),
  refunds: z.array(BillRefundSchema).max(100),
  paymentVerificationReversals: z.array(BillPaymentVerificationReversalSchema).max(100),
});

export const BillRequestResultSchema = z.object({
  billId: z.string().min(1), reference: z.string().min(1), created: z.boolean(),
  amended: z.boolean().optional(), revision: z.number().int().positive().optional(),
  portionRevision: z.number().int().positive().optional(), totalSatang: satang.optional(),
});

export const BillReopenInputSchema = z.object({
  expectedBillRevision: z.number().int().positive(),
  expectedSessionRevision: z.number().int().positive(),
}).strict();

export const BillReopenResultSchema = z.object({
  billId: z.string().min(1), sessionId: z.string().min(1),
  state: z.enum(["open", "closed"]), billRevision: z.number().int().positive(),
  sessionRevision: z.number().int().positive(), created: z.boolean(),
});

const expectedRevision = z.number().int().positive();
export const BillSplitInputSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("equal"), expectedRevision, parts: z.number().int().min(2).max(20) }).strict(),
  z.object({ mode: z.literal("custom"), expectedRevision, amountsSatang: z.array(satang).min(2).max(20) }).strict(),
  z.object({ mode: z.literal("event"), expectedRevision, privateEventId: z.string().uuid() }).strict(),
  z.object({ mode: z.literal("items"), expectedRevision, portions: z.array(z.object({
    label: z.string().trim().max(80).default(""),
    lines: z.array(z.object({ lineId: z.string().min(1).max(100), quantity: z.number().int().min(1).max(20) }).strict()).min(1).max(200),
  }).strict()).min(2).max(20) }).strict(),
]);

export const BillSplitResultSchema = z.object({ billId: z.string().min(1), revision: expectedRevision, portions: BillDetailSchema.shape.portions });

export const BillDiscountInputSchema = z.object({
  expectedRevision,
  amountSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  reason: z.string().trim().min(1).max(300),
}).strict();
export const BillDiscountResultSchema = z.object({
  billId: z.string().min(1), adjustmentId: z.string().min(1), amountSatang: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  revision: expectedRevision, portionRevision: expectedRevision, discountSatang: satang, totalSatang: satang,
  created: z.boolean(),
});

export const BillRefundInputSchema = z.object({
  expectedRevision,
  paymentId: z.string().min(1).max(100),
  amountSatang: satang,
  tipSatang: satang.default(0),
  method: BillPaymentMethodSchema,
  transactionReference: z.string().trim().min(1).max(120).nullable().default(null),
  reason: z.string().trim().min(1).max(300),
  confirmCompleted: z.literal(true),
}).strict().superRefine((value, context) => {
  if (value.amountSatang + value.tipSatang <= 0) context.addIssue({ code: "custom", path: ["amountSatang"], message: "A refund must return bill or tip funds." });
  if (value.method === "bank_transfer" && !value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "A completed bank-transfer refund reference is required." });
  if (value.method === "cash" && value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "Cash refunds do not use a transfer reference." });
});
export const BillRefundResultSchema = z.object({
  billId: z.string().min(1), refundId: z.string().min(1), status: BillStatusSchema,
  revision: expectedRevision, created: z.boolean(),
});

export const BillPaymentVerificationReversalInputSchema = z.object({
  expectedRevision,
  paymentId: z.string().min(1).max(100),
  reason: z.string().trim().min(1).max(300),
  confirmIncorrectVerification: z.literal(true),
}).strict();
export const BillPaymentVerificationReversalResultSchema = z.object({
  billId: z.string().min(1), reversalId: z.string().min(1), status: BillStatusSchema,
  revision: expectedRevision, created: z.boolean(),
});

export const BillTipInputSchema = z.object({ expectedBillRevision: expectedRevision, expectedTipRevision: expectedRevision, amountSatang: satang }).strict();
export const BillTipResultSchema = z.object({ billId: z.string().min(1), billRevision: expectedRevision, tipRevision: expectedRevision, tipSatang: satang });

export const BillPaymentSubmitInputSchema = z.object({
  method: BillPaymentMethodSchema,
  claimedAmountSatang: satang.min(1),
  transactionReference: z.string().trim().min(1).max(120).nullable().default(null),
}).strict().superRefine((value, context) => {
  if (value.method === "bank_transfer" && !value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "A bank transfer reference is required." });
  if (value.method === "cash" && value.transactionReference) context.addIssue({ code: "custom", path: ["transactionReference"], message: "Cash payments do not use a transfer reference." });
});

export const BillPaymentResultSchema = z.object({ paymentId: z.string().min(1), status: z.enum(["pending", "verified", "rejected"]), revision: expectedRevision, created: z.boolean(), receiptReference: receiptReference.nullable().optional() });
export const BillPaymentVerifyInputSchema = z.object({
  expectedRevision,
  portionId: z.string().min(1).max(100),
  amountSatang: satang,
  tipSatang: satang.default(0),
  receivedAmountSatang: satang,
}).strict().refine((value) => value.amountSatang + value.tipSatang > 0, "A verified payment must allocate money to the bill or tip.");
export const BillPaymentRejectInputSchema = z.object({ expectedRevision, reason: z.string().trim().min(1).max(300) }).strict();

export const PaymentReceiptSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  documentType: z.literal("ordinary_receipt"),
  isTaxDocument: z.literal(false),
  timezone: z.literal("Asia/Bangkok"),
  issuer: z.object({
    displayNameTh: z.string().trim().min(1).max(160).nullable(),
    displayNameEn: z.string().trim().min(1).max(160).nullable(),
    addressTh: z.string().trim().min(1).max(500).nullable(),
    addressEn: z.string().trim().min(1).max(500).nullable(),
    paperWidthMm: z.union([z.literal(58), z.literal(80)]).nullable(),
  }).strict().default({ displayNameTh: null, displayNameEn: null, addressTh: null, addressEn: null, paperWidthMm: null }),
  bill: z.object({
    reference: z.string().min(1), currency: z.literal("THB"),
    subtotalSatang: satang, discountSatang: satang, totalSatang: satang,
  }).strict(),
  lines: z.array(z.object({
    name: z.string().min(1), locale: z.enum(["th-TH", "en"]), quantity: z.number().int().positive(),
    unitPriceSatang: satang, totalSatang: satang,
    optionChoices: z.array(PublicMenuOptionChoiceSchema).max(12).default([]),
  }).strict()).max(200),
  payment: z.object({
    method: BillPaymentMethodSchema, billAmountSatang: satang, tipSatang: satang,
    receivedAmountSatang: satang, changeSatang: satang, portionPosition: z.number().int().positive(),
  }).strict(),
}).strict();

export const PaymentReceiptSchema = z.object({
  id: z.string().min(1), receiptReference, issuedAt: z.string().datetime(),
  snapshot: PaymentReceiptSnapshotSchema,
}).strict();

export type BillDetail = z.infer<typeof BillDetailSchema>;
export type BillRefund = z.infer<typeof BillRefundSchema>;
export type BillRefundInput = z.infer<typeof BillRefundInputSchema>;
export type BillPaymentVerificationReversal = z.infer<typeof BillPaymentVerificationReversalSchema>;
export type BillPaymentVerificationReversalInput = z.infer<typeof BillPaymentVerificationReversalInputSchema>;
export type BillSplitInput = z.infer<typeof BillSplitInputSchema>;
export type BillPaymentSubmitInput = z.infer<typeof BillPaymentSubmitInputSchema>;
export type PaymentReceipt = z.infer<typeof PaymentReceiptSchema>;
export type PaymentReceiptSnapshot = z.infer<typeof PaymentReceiptSnapshotSchema>;
