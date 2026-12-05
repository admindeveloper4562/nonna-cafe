import { z } from "zod";
import { ContentBlockSchema, MenuOptionChoicesSchema } from "./public";

export const AdminRoleSchema = z.enum(["owner", "manager", "marketing", "staff"]);

export const DevelopmentAccountSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  role: AdminRoleSchema,
});

export const AdminSessionSchema = z.object({
  user: DevelopmentAccountSchema.extend({ email: z.string().email() }),
  csrfToken: z.string().min(32),
  capabilities: z.array(z.string()),
});

const MenuTranslationInputSchema = z.object({
  locale: z.enum(["th-TH", "en"]),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(600),
  allergenNote: z.string().trim().max(400).nullable(),
});

const AdminMenuTranslationSchema = z.object({
  locale: z.enum(["th-TH", "en"]),
  name: z.string().max(160),
  description: z.string().max(600),
  allergenNote: z.string().max(400).nullable(),
});

export const MenuItemDraftInputSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  categoryId: z.string().min(1).max(80),
  price: z.string().regex(/^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/),
  preparationStation: z.enum(["food", "beverage"]).nullable().default(null),
  available: z.boolean(),
  soldOut: z.boolean(),
  imageId: z.string().min(1).max(100).nullable(),
  optionChoices: MenuOptionChoicesSchema.default([]),
  translations: z.array(MenuTranslationInputSchema).length(2),
}).superRefine((item, context) => {
  if (new Set(item.translations.map(({ locale }) => locale)).size !== 2) {
    context.addIssue({ code: "custom", path: ["translations"], message: "Provide one Thai and one English translation." });
  }
});

export const MenuItemEditInputSchema = MenuItemDraftInputSchema.extend({
  expectedRevision: z.number().int().nonnegative(),
});

export const MenuWorkflowInputSchema = z.object({ expectedRevision: z.number().int().positive() });
export const MenuRollbackInputSchema = MenuWorkflowInputSchema.extend({ targetRevision: z.number().int().positive() });

const MenuCategoryTranslationInputSchema = z.object({
  locale: z.enum(["th-TH", "en"]),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500),
});
const MenuCategoryTranslationsSchema = z.array(MenuCategoryTranslationInputSchema).length(2).superRefine((translations, context) => {
  if (new Set(translations.map(({ locale }) => locale)).size !== 2) {
    context.addIssue({ code: "custom", message: "Provide one Thai and one English translation." });
  }
});
const MenuCategoryInputSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  sortOrder: z.number().int().min(0).max(10000),
  translations: MenuCategoryTranslationsSchema,
});
export const MenuCategoryDraftInputSchema = MenuCategoryInputSchema;
export const MenuCategoryEditInputSchema = MenuCategoryInputSchema.extend({ expectedRevision: z.number().int().positive() });
export const MenuCategoryWorkflowInputSchema = MenuWorkflowInputSchema;
export const AdminMenuCategorySchema = z.object({
  id: z.string(), slug: z.string(), sortOrder: z.number().int().nonnegative(), active: z.boolean(),
  revision: z.number().int().positive(), publishedRevision: z.number().int().positive().nullable(),
  state: z.enum(["draft", "review", "approved", "published", "archived"]),
  name: z.string(), description: z.string(),
  translations: MenuCategoryTranslationsSchema,
});
export const AdminMenuCategoryRevisionsSchema = z.object({
  categoryId: z.string(), revisions: z.array(z.object({
    revision: z.number().int().positive(), sortOrder: z.number().int().nonnegative(),
    state: z.enum(["draft", "review", "approved", "published", "archived"]),
    createdAt: z.string(), publishedAt: z.string().nullable(),
  })),
});

export const AdminMenuItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  name: z.string(),
  description: z.string(),
  allergenNote: z.string().nullable(),
  priceSatang: z.number().int().nonnegative(),
  optionChoices: MenuOptionChoicesSchema.default([]),
  preparationStation: z.enum(["food", "beverage"]).nullable(),
  available: z.boolean(),
  soldOut: z.boolean(),
  imageId: z.string().nullable(),
  revision: z.number().int().nonnegative(),
  publishedRevision: z.number().int().positive().nullable(),
  state: z.enum(["draft", "review", "approved", "published", "archived", "unpublished"]),
  synthetic: z.boolean(),
  translations: z.array(AdminMenuTranslationSchema),
});

export const AdminMenuResponseSchema = z.object({
  categories: z.array(AdminMenuCategorySchema),
  items: z.array(AdminMenuItemSchema),
});
export const AdminMenuMediaResponseSchema = z.object({
  assets: z.array(z.object({ id: z.string().min(1).max(100), alt: z.string().nullable() })),
});
export const ProtectedPublishedMenuItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  priceSatang: z.number().int().nonnegative(),
  orderable: z.boolean(),
});
export const ProtectedAdminMenuResponseSchema = AdminMenuResponseSchema.extend({
  source: z.literal("protected_actual"),
  mediaAssets: AdminMenuMediaResponseSchema.shape.assets,
  publishedItems: z.array(ProtectedPublishedMenuItemSchema),
});

export const AdminMenuRevisionsSchema = z.object({
  itemId: z.string(),
  revisions: z.array(z.object({
    revision: z.number().int().positive(),
    state: z.enum(["draft", "review", "approved", "published", "archived"]),
    priceSatang: z.number().int().nonnegative(),
    preparationStation: z.enum(["food", "beverage"]).nullable(),
    available: z.boolean(),
    soldOut: z.boolean(),
    createdAt: z.string(),
    publishedAt: z.string().nullable(),
  })),
});

export const AdminOverviewSchema = z.object({
  counts: z.object({
    pages: z.number().int().nonnegative(),
    menuItems: z.number().int().nonnegative(),
    publishedMenuItems: z.number().int().nonnegative(),
    mediaAssets: z.number().int().nonnegative(),
    pendingMediaReview: z.number().int().nonnegative(),
  }),
  source: z.literal("local-d1"),
});

export const AdminMediaAssetSchema = z.object({
  id: z.string().min(1).max(100),
  category: z.string(),
  tags: z.array(z.string()),
  sourcePlatform: z.string(),
  sourceUrl: z.string().url().nullable(),
  checksum: z.string().regex(/^[a-f0-9]{64}$/),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  rightsState: z.enum(["unknown", "review", "approved", "restricted", "rejected"]),
  rightsRestrictions: z.string().nullable(),
  publicationDateStatus: z.string().nullable(),
  commercialStatus: z.string(),
  venueReview: z.string(),
  peopleReview: z.string(),
  watermarkReview: z.string(),
  publicationStatus: z.string(),
  alt: z.string().nullable(),
  altEn: z.string().nullable(),
  derivativeCount: z.number().int().nonnegative(),
  derivativeBytes: z.number().int().nonnegative(),
  revision: z.number().int().positive(),
  archived: z.boolean(),
  rightsHolder: z.string().nullable(),
  sourceFilename: z.string().nullable(),
  localDevelopmentApproved: z.boolean(),
  publicDerivativeUrl: z.string().startsWith("/media/").nullable(),
  replacementOfId: z.string().nullable(),
  replacedById: z.string().nullable(),
  focalPoint: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  placementReferences: z.array(z.object({ type: z.enum(["hero", "gallery", "menu", "experience", "other"]), pageSlug: z.string().nullable(), locale: z.string().nullable() })),
});

export const AdminMediaResponseSchema = z.object({ assets: z.array(AdminMediaAssetSchema) });
export const AdminMediaEditInputSchema = z.object({
  locale: z.enum(["th-TH", "en"]), alt: z.string().trim().min(1).max(500),
  focalX: z.number().min(0).max(1).multipleOf(0.1), focalY: z.number().min(0).max(1).multipleOf(0.1),
  expectedRevision: z.number().int().positive(),
  rightsHolder: z.string().trim().max(200).nullable().optional(),
  sourceUrl: z.string().url().nullable().optional(),
  rightsRestrictions: z.string().trim().max(1000).nullable().optional(),
});
export const AdminMediaRevisionInputSchema = z.object({ expectedRevision: z.number().int().positive() });
export const AdminMediaMutationSchema = z.object({ id: z.string(), revision: z.number().int().positive(), archived: z.boolean() });
const SupportedUploadImageSchema = z.enum(["image/jpeg", "image/png", "image/webp"]);
const UploadFileSchema = z.object({
  mime: SupportedUploadImageSchema,
  bytes: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  width: z.number().int().positive().max(2048),
  height: z.number().int().positive().max(2048),
});
export const AdminMediaUploadInputSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  source: UploadFileSchema.extend({ width: z.number().int().positive().max(20000), height: z.number().int().positive().max(20000) }),
  derivative: UploadFileSchema,
  sourceUrl: z.string().url().nullable(),
  rightsHolder: z.string().trim().max(200).nullable(),
  rightsRestrictions: z.string().trim().max(1000).nullable(),
  replacementOf: z.object({ id: z.string().min(1).max(100), expectedRevision: z.number().int().positive() }).nullable(),
  altTh: z.string().trim().min(1).max(500),
  altEn: z.string().trim().min(1).max(500),
}).superRefine((input, context) => {
  if (input.source.bytes > 10 * 1024 * 1024) context.addIssue({ code: "custom", path: ["source", "bytes"], message: "The source image exceeds 10 MB." });
  if (input.derivative.bytes > 3 * 1024 * 1024) context.addIssue({ code: "custom", path: ["derivative", "bytes"], message: "The derivative exceeds 3 MB." });
  if (input.source.width * input.source.height > 40_000_000) context.addIssue({ code: "custom", path: ["source"], message: "The source image exceeds 40 megapixels." });
});
export const AdminMediaUploadCreatedSchema = z.object({ uploadId: z.string(), assetId: z.string(), uploadToken: z.string().min(64), expiresAt: z.string().datetime() });
export const AdminMediaUploadFinalizeSchema = z.object({ assetId: z.string(), revision: z.number().int().positive(), state: z.literal("review") });
export const AdminMediaUploadCancelSchema = z.object({ assetId: z.string(), state: z.literal("cancelled") });
export const AdminMediaReviewInputSchema = z.object({ expectedRevision: z.number().int().positive(), decision: z.enum(["approve-local", "reject"]) });
export const AdminMediaReviewResultSchema = z.object({ id: z.string(), revision: z.number().int().positive(), rightsState: z.enum(["approved", "rejected"]), localDevelopmentApproved: z.boolean() });

const AdminPageInputSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
  kind: z.enum(["page", "experience"]),
  locale: z.enum(["th-TH", "en"]),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(320).nullable(),
  blocks: z.array(ContentBlockSchema).max(50),
});

export const AdminPageDraftInputSchema = AdminPageInputSchema;
export const AdminPageEditInputSchema = AdminPageInputSchema.omit({ slug: true, kind: true }).extend({
  expectedRevision: z.number().int().nonnegative(),
});
export const AdminPageWorkflowInputSchema = z.object({ locale: z.enum(["th-TH", "en"]), expectedRevision: z.number().int().positive() });
export const AdminPageRollbackInputSchema = AdminPageWorkflowInputSchema.extend({ targetRevision: z.number().int().positive() });
export type AdminPageDraftInput = z.infer<typeof AdminPageDraftInputSchema>;
export type AdminPageEditInput = z.infer<typeof AdminPageEditInputSchema>;

export const AdminPageRecordSchema = z.object({
  slug: z.string(), kind: z.enum(["page", "experience"]), locale: z.enum(["th-TH", "en"]),
  title: z.string(), description: z.string().nullable(), blocks: z.array(ContentBlockSchema),
  revision: z.number().int().positive(), publishedRevision: z.number().int().positive().nullable(),
  state: z.enum(["draft", "review", "approved", "published", "unpublished"]), synthetic: z.boolean(),
});
export const AdminPagesResponseSchema = z.object({ pages: z.array(AdminPageRecordSchema) });
export const AdminPageRevisionsSchema = z.object({
  slug: z.string(), locale: z.enum(["th-TH", "en"]),
  revisions: z.array(z.object({ revision: z.number().int().positive(), state: z.string(), title: z.string(), createdAt: z.string(), publishedAt: z.string().nullable() })),
});

export type AdminRole = z.infer<typeof AdminRoleSchema>;
export type AdminSession = z.infer<typeof AdminSessionSchema>;
export type DevelopmentAccount = z.infer<typeof DevelopmentAccountSchema>;
export type MenuItemDraftInput = z.infer<typeof MenuItemDraftInputSchema>;
export type AdminMenuCategory = z.infer<typeof AdminMenuCategorySchema>;
export type AdminMenuItem = z.infer<typeof AdminMenuItemSchema>;
export type AdminMenuResponse = z.infer<typeof AdminMenuResponseSchema>;
export type ProtectedAdminMenuResponse = z.infer<typeof ProtectedAdminMenuResponseSchema>;
export type AdminMenuRevisions = z.infer<typeof AdminMenuRevisionsSchema>;
export type AdminOverview = z.infer<typeof AdminOverviewSchema>;
export type AdminMediaResponse = z.infer<typeof AdminMediaResponseSchema>;
export type AdminPageRecord = z.infer<typeof AdminPageRecordSchema>;
export type AdminPagesResponse = z.infer<typeof AdminPagesResponseSchema>;
export type AdminPageRevisions = z.infer<typeof AdminPageRevisionsSchema>;
