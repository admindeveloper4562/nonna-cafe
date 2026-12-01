import { z } from "zod";

export const ApiLocaleSchema = z.enum(["th-TH", "en"]);
export type ApiLocale = z.infer<typeof ApiLocaleSchema>;
export type MenuOptionChoice = z.infer<typeof MenuOptionChoiceSchema>;
export type PublicMenuOptionChoice = z.infer<typeof PublicMenuOptionChoiceSchema>;

export const PublicMenuQuerySchema = z.object({
  locale: ApiLocaleSchema.default("th-TH"),
  q: z.string().trim().max(100).default(""),
  category: z.string().regex(/^[a-z0-9-]{1,80}$/).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(50),
  offset: z.coerce.number().int().min(0).max(1000).default(0),
});

export const PublicMenuCategorySchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().max(500),
  sortOrder: z.number().int(),
});

export const MenuOptionChoiceSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(40),
  nameTh: z.string().trim().min(1).max(100),
  nameEn: z.string().trim().min(1).max(100),
  addPriceSatang: z.number().int().min(0).max(99_999_999),
}).strict();

export const MenuOptionChoicesSchema = z.array(MenuOptionChoiceSchema).max(12).superRefine((choices, context) => {
  if (new Set(choices.map(({ id }) => id)).size !== choices.length) {
    context.addIssue({ code: "custom", message: "Menu option IDs must be unique." });
  }
});

export const PublicMenuOptionChoiceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  addPriceSatang: z.number().int().nonnegative(),
}).strict();

export const PublicMenuItemSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  categoryId: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  allergenNote: z.string().nullable(),
  priceSatang: z.number().int().nonnegative(),
  optionChoices: z.array(PublicMenuOptionChoiceSchema).max(12).default([]),
  currency: z.literal("THB"),
  orderable: z.boolean(),
  available: z.boolean(),
  soldOut: z.boolean(),
  imageId: z.string().nullable(),
  synthetic: z.boolean(),
  revision: z.number().int().positive(),
});

export const PublicMenuResponseSchema = z.object({
  locale: ApiLocaleSchema,
  categories: z.array(PublicMenuCategorySchema),
  items: z.array(PublicMenuItemSchema),
  pagination: z.object({
    offset: z.number().int().nonnegative(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    hasMore: z.boolean(),
  }),
  syntheticContent: z.boolean(),
});

export const ContentBlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), level: z.union([z.literal(2), z.literal(3)]), text: z.string().max(500) }),
  z.object({ type: z.literal("paragraph"), text: z.string().max(5000) }),
  z.object({ type: z.literal("image"), assetId: z.string().min(1).max(100), alt: z.string().max(500) }),
  z.object({ type: z.literal("menu-highlights"), itemIds: z.array(z.string()).max(12) }),
  z.object({ type: z.literal("gallery"), assetIds: z.array(z.string().min(1).max(100)).max(30) }),
  z.object({
    type: z.literal("cta"),
    label: z.string().min(1).max(100),
    href: z.string().max(2048).regex(/^(?:\/(?!\/)|#[\w-]+|https:\/\/[a-z0-9.-]+(?:\/|$))/i),
  }),
]);
export type ContentBlock = z.infer<typeof ContentBlockSchema>;

export const PublicPageSchema = z.object({
  slug: z.string().min(1),
  locale: ApiLocaleSchema,
  revision: z.number().int().positive(),
  title: z.string().min(1),
  description: z.string().nullable(),
  blocks: z.array(ContentBlockSchema),
  synthetic: z.boolean(),
});

export const PublicExperiencesResponseSchema = z.object({
  locale: ApiLocaleSchema,
  items: z.array(PublicPageSchema),
});

export type PublicMenuResponse = z.infer<typeof PublicMenuResponseSchema>;
export type PublicMenuItem = z.infer<typeof PublicMenuItemSchema>;
export type PublicPage = z.infer<typeof PublicPageSchema>;
export type PublicExperiencesResponse = z.infer<typeof PublicExperiencesResponseSchema>;
