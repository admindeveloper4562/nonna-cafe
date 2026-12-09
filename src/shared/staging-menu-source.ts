import { z } from "zod";

// Shared wire contract only. Never import the private source JSON here.
const id = z.string().min(1).max(160);
const label = z.string().max(500);
const price = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable();
const bilingual = { th: label, en: label };

export const StagingMenuSourceSchema = z.object({
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
  categories: z.array(z.object({ id, ...bilingual }).strict()).min(1).max(100),
  items: z.array(z.object({
    id, category: id, ...bilingual, priceSatang: price, priceUnderReview: z.boolean(),
    variants: z.array(z.object({ label: label.min(1), priceSatang: price, labelUnderReview: z.boolean() }).strict()).max(100),
  }).strict()).min(1).max(1000),
}).strict().superRefine((catalog, context) => {
  const categories = new Set(catalog.categories.map((category) => category.id));
  const items = new Set(catalog.items.map((item) => item.id));
  if (categories.size !== catalog.categories.length || items.size !== catalog.items.length
    || catalog.items.some((item) => !categories.has(item.category))
    || [...catalog.categories, ...catalog.items].some((entry) => !entry.th.trim() && !entry.en.trim())
    || catalog.items.some((item) => item.variants.some((variant) => !variant.label.trim()))) {
    context.addIssue({ code: "custom", message: "Invalid source catalog references or labels" });
  }
});

export type StagingMenuSource = z.infer<typeof StagingMenuSourceSchema>;
export type StagingMenuSourceItem = StagingMenuSource["items"][number];
