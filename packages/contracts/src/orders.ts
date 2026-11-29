import { z } from "zod";
import { ApiLocaleSchema } from "./public";

export const GuestOrderInputSchema = z.object({
  locale: ApiLocaleSchema,
  items: z.array(z.object({
    itemId: z.string().min(1).max(80),
    quantity: z.number().int().min(1).max(20),
    specialInstructions: z.string().trim().max(300).default(""),
    takeaway: z.boolean().default(false),
  }).strict()).min(1).max(30).superRefine((items, context) => {
    if (new Set(items.map(({ itemId }) => itemId)).size !== items.length) {
      context.addIssue({ code: "custom", message: "Add each menu item once and adjust its quantity." });
    }
  }),
}).strict();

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
    createdAt: z.string().datetime(),
    items: z.array(z.object({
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
