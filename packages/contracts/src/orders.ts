import { z } from "zod";
import { ApiLocaleSchema } from "./public";

const GuestOrderItemInputSchema = z.object({
  itemId: z.string().min(1).max(80),
  quantity: z.number().int().min(1).max(20),
  specialInstructions: z.string().trim().max(300).default(""),
  takeaway: z.boolean().default(false),
}).strict();

const GuestOrderItemsInputSchema = z.array(GuestOrderItemInputSchema).min(1).max(30).superRefine((items, context) => {
  if (new Set(items.map(({ itemId }) => itemId)).size !== items.length) {
    context.addIssue({ code: "custom", message: "Add each menu item once and adjust its quantity." });
  }
});

export const GuestOrderInputSchema = z.object({
  locale: ApiLocaleSchema,
  items: GuestOrderItemsInputSchema,
}).strict();

export const GuestOrderEditInputSchema = z.object({
  expectedRevision: z.number().int().positive(),
  items: GuestOrderItemsInputSchema,
}).strict();

export const GuestOrderCancelInputSchema = z.object({ expectedRevision: z.number().int().positive() }).strict();
export const ManagerOrderCorrectionInputSchema = GuestOrderEditInputSchema.extend({
  reason: z.string().trim().min(1).max(300),
}).strict();

export const ManagerOrderCorrectionContextSchema = z.object({
  orderId: z.string().uuid(),
  revision: z.number().int().positive(),
  status: z.enum(["submitted", "accepted", "preparing", "partially_ready", "ready", "delivered"]),
  locale: ApiLocaleSchema,
  items: z.array(z.object({
    itemId: z.string().min(1).max(80),
    name: z.string().min(1),
    quantity: z.number().int().positive(),
    unitPriceSatang: z.number().int().nonnegative(),
    lineTotalSatang: z.number().int().nonnegative(),
    specialInstructions: z.string(),
    takeaway: z.boolean(),
    status: z.enum(["submitted", "accepted", "preparing", "ready", "delivered"]),
  }).strict()).min(1).max(30),
  totalSatang: z.number().int().nonnegative(),
  currency: z.literal("THB"),
  synthetic: z.literal(true),
}).strict();

export const OrderChangeResultSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  replacementOrderId: z.string().uuid().nullable(),
  operation: z.enum(["edited", "cancelled", "corrected"]),
  status: z.enum(["cancelled", "corrected"]),
  revision: z.number().int().positive(),
  totalSatang: z.number().int().nonnegative(),
  currency: z.literal("THB"),
  synthetic: z.literal(true),
  created: z.boolean(),
});

export const GuestOrderReceiptSchema = z.object({
  id: z.string().uuid(),
  status: z.literal("submitted"),
  lineCount: z.number().int().positive(),
  totalSatang: z.number().int().nonnegative(),
  currency: z.literal("THB"),
  synthetic: z.literal(true),
});

export const GuestCurrentOrdersSchema = z.object({
  orders: z.array(z.object({
    orderId: z.string().uuid(),
    revision: z.number().int().positive(),
    status: z.enum(["submitted", "accepted", "preparing", "partially_ready", "ready", "delivered", "rejected", "cancelled", "corrected"]),
    canChange: z.boolean(),
    createdAt: z.string().datetime(),
    items: z.array(z.object({
      menuItemId: z.string().min(1),
      name: z.string().min(1),
      quantity: z.number().int().positive(),
      lineTotalSatang: z.number().int().nonnegative(),
      specialInstructions: z.string(),
      takeaway: z.boolean(),
    })),
    totalSatang: z.number().int().nonnegative(),
  })),
  totalSatang: z.number().int().nonnegative(),
  currency: z.literal("THB"),
  synthetic: z.literal(true),
});

export type GuestOrderInput = z.infer<typeof GuestOrderInputSchema>;
export type GuestOrderReceipt = z.infer<typeof GuestOrderReceiptSchema>;
export type GuestCurrentOrders = z.infer<typeof GuestCurrentOrdersSchema>;
export type GuestOrderEditInput = z.infer<typeof GuestOrderEditInputSchema>;
export type GuestOrderCancelInput = z.infer<typeof GuestOrderCancelInputSchema>;
export type ManagerOrderCorrectionInput = z.infer<typeof ManagerOrderCorrectionInputSchema>;
export type ManagerOrderCorrectionContext = z.infer<typeof ManagerOrderCorrectionContextSchema>;
export type OrderChangeResult = z.infer<typeof OrderChangeResultSchema>;
