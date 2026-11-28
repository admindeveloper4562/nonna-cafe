import { Hono } from "hono";
import {
  AdminMenuResponseSchema,
  AdminMenuCategoryRevisionsSchema,
  AdminMenuRevisionsSchema,
  AdminMediaEditInputSchema,
  AdminMediaMutationSchema,
  AdminMediaResponseSchema,
  AdminMediaRevisionInputSchema,
  AdminOverviewSchema,
  AdminPageDraftInputSchema,
  AdminPageEditInputSchema,
  AdminPageRecordSchema,
  AdminPageRevisionsSchema,
  AdminPagesResponseSchema,
  AdminPageRollbackInputSchema,
  AdminPageWorkflowInputSchema,
  MenuItemDraftInputSchema,
  MenuItemEditInputSchema,
  MenuCategoryDraftInputSchema,
  MenuCategoryEditInputSchema,
  MenuCategoryWorkflowInputSchema,
  MenuRollbackInputSchema,
  MenuWorkflowInputSchema,
} from "../../packages/contracts/src";
import {
  apiFailure,
  getActor,
  hasCapability,
  type Actor,
  type RequestEnvironment,
  type RequestContext,
  validCsrf,
} from "./auth";
import type { ContentBlock } from "../../packages/contracts/src";

export const adminApi = new Hono<RequestEnvironment>();
type PageRow = {
  slug: string; kind: "page" | "experience"; locale: "th" | "en"; revision: number;
  state: "draft" | "review" | "published"; approvalState: "none" | "pending" | "approved" | "rejected";
  title: string; seoJson: string; contentJson: string; synthetic: number; publishedRevision: number | null;
};
type MediaRow = {
  id: string; sourcePlatform: string; sourceUrl: string; checksum: string;
  width: number | null; height: number | null; category: string; tagsJson: string;
  rightsState: "unknown" | "review" | "approved" | "restricted" | "rejected";
  rightsRestrictions: string | null; publicationDateStatus: string | null;
  commercialStatus: string; venueReview: string; peopleReview: string; watermarkReview: string;
  publicationStatus: string; alt: string | null; altEn: string | null;
  derivativeCount: number; derivativeBytes: number; revision: number; archivedAt: string | null;
  focalX: number; focalY: number;
};

adminApi.get("/pages", async (context) => {
  const access = await authorize(context, "content:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const result = await db.prepare(`
      SELECT page.slug, page.kind, current.locale, current.revision, current.state,
             current.approval_state AS approvalState, current.title,
             current.seo_json AS seoJson, current.content_json AS contentJson,
             current.is_synthetic AS synthetic, published.revision AS publishedRevision
      FROM pages page
      JOIN content_page_revisions current ON current.page_id = page.id
        AND current.revision = (SELECT MAX(latest.revision) FROM content_page_revisions latest WHERE latest.page_id = page.id AND latest.locale = current.locale)
      LEFT JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = current.locale
      LEFT JOIN content_page_revisions published ON published.id = publication.revision_id
      WHERE page.archived_at IS NULL
      ORDER BY page.slug, current.locale
    `).all<PageRow>();
    const response = AdminPagesResponseSchema.parse({ pages: result.results.map(toAdminPage) });
    context.header("Cache-Control", "no-store");
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

adminApi.get("/pages/:slug/revisions", async (context) => {
  const access = await authorize(context, "content:read");
  if (access instanceof Response) return access;
  const locale = parseStorageLocale(context.req.query("locale"));
  if (!locale) return apiFailure(context, "INVALID_REQUEST", "Choose Thai or English content.", 400);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const slug = context.req.param("slug");
  try {
    const result = await db.prepare(`
      SELECT content.revision, CASE WHEN content.approval_state = 'approved' THEN 'approved' ELSE content.state END AS state,
             content.title, content.created_at AS createdAt, content.published_at AS publishedAt
      FROM content_page_revisions content
      JOIN pages page ON page.id = content.page_id
      WHERE page.slug = ? AND content.locale = ?
      ORDER BY content.revision DESC
    `).bind(slug, locale).all();
    if (!result.results.length) return apiFailure(context, "NOT_FOUND", "Page revisions were not found.", 404);
    const response = AdminPageRevisionsSchema.parse({ slug, locale: apiLocale(locale), revisions: result.results });
    context.header("Cache-Control", "no-store");
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

adminApi.post("/pages", async (context) => {
  const access = await authorize(context, "content:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const parsed = AdminPageDraftInputSchema.safeParse(await context.req.json().catch(() => null));
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  if (!(await validContentMedia(db, input.blocks, context.env.APP_ENV === "development"))) return apiFailure(context, "INVALID_REQUEST", "Select images approved for local development or publication.", 422);
  try {
    const existing = await db.prepare("SELECT id, kind FROM pages WHERE slug = ? AND archived_at IS NULL").bind(input.slug).first<{ id: string; kind: string }>();
    if (existing && existing.kind !== input.kind) return apiFailure(context, "CONFLICT", "This page address is already used by another content type.", 409);
    if (existing) {
      const current = await db.prepare("SELECT 1 AS found FROM content_page_revisions WHERE page_id = ? AND locale = ? LIMIT 1").bind(existing.id, storageLocale(input.locale)).first();
      if (current) return apiFailure(context, "CONFLICT", "This page already has content in that language.", 409);
    }
    const pageId = existing?.id ?? crypto.randomUUID();
    const revisionId = crypto.randomUUID();
    const now = new Date().toISOString();
    const statements = [
      ...(existing ? [] : [db.prepare("INSERT INTO pages (id, slug, kind, created_at, updated_at) VALUES (?, ?, ?, ?, ?)").bind(pageId, input.slug, input.kind, now, now)]),
      db.prepare(`INSERT INTO content_page_revisions
        (id, slug, locale, revision, state, title, content_json, created_at, page_id, seo_json, author_id, approval_state, is_synthetic)
        VALUES (?, ?, ?, 1, 'draft', ?, ?, ?, ?, ?, ?, 'none', 1)`)
        .bind(revisionId, input.slug, storageLocale(input.locale), input.title, JSON.stringify(input.blocks), now, pageId, JSON.stringify({ description: input.description }), access.user.id),
      audit(db, access, "content.page.created", "page", pageId, context.get("requestId"), now, 1),
    ];
    await db.batch(statements);
    context.header("Cache-Control", "no-store");
    return context.json({ slug: input.slug, locale: input.locale, revision: 1, state: "draft" }, 201);
  } catch {
    return unavailable(context);
  }
});

adminApi.patch("/pages/:slug", async (context) => {
  const access = await authorize(context, "content:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const parsed = AdminPageEditInputSchema.safeParse(await context.req.json().catch(() => null));
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  if (!(await validContentMedia(db, input.blocks, context.env.APP_ENV === "development"))) return apiFailure(context, "INVALID_REQUEST", "Select images approved for local development or publication.", 422);
  const slug = context.req.param("slug");
  const locale = storageLocale(input.locale);
  const now = new Date().toISOString();
  const revision = input.expectedRevision + 1;
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO content_page_revisions
        (id, slug, locale, revision, state, title, content_json, created_at, page_id, seo_json, author_id, approval_state, is_synthetic)
        SELECT ?, page.slug, ?, ?, 'draft', ?, ?, ?, page.id, ?, ?, 'none', 1
        FROM pages page WHERE page.slug = ? AND page.archived_at IS NULL
          AND ? = COALESCE((SELECT MAX(latest.revision) FROM content_page_revisions latest WHERE latest.page_id = page.id AND latest.locale = ?), 0)`)
        .bind(crypto.randomUUID(), locale, revision, input.title, JSON.stringify(input.blocks), now, JSON.stringify({ description: input.description }), access.user.id, slug, input.expectedRevision, locale),
      db.prepare("UPDATE pages SET updated_at = ? WHERE slug = ? AND archived_at IS NULL").bind(now, slug),
      audit(db, access, "content.page.draft.saved", "page", slug, context.get("requestId"), now, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The page changed. Reload it before saving.", 409);
    return context.json({ slug, locale: input.locale, revision, state: "draft" });
  } catch {
    return unavailable(context);
  }
});

for (const [action, capability, from, approval, to] of [
  ["review", "content:review", "draft", "pending", "review"],
  ["approve", "content:review", "review", "approved", "approved"],
  ["publish", "content:publish", "review", "approved", "published"],
] as const) {
  adminApi.post(`/pages/:slug/${action}`, async (context) => {
    const access = await authorize(context, capability, true);
    if (access instanceof Response) return access;
    const db = context.env.DB;
    if (!db) return unavailable(context);
    const parsed = AdminPageWorkflowInputSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
    const { locale: apiLocaleValue, expectedRevision } = parsed.data;
    const locale = storageLocale(apiLocaleValue);
    const slug = context.req.param("slug");
    const now = new Date().toISOString();
    try {
      const dbState = action === "approve" ? "review" : to;
      const requiredApproval = action === "review" ? "none" : action === "approve" ? "pending" : "approved";
      const statements = [db.prepare(`UPDATE content_page_revisions SET
        state = ?, approval_state = ?, ${to === "published" ? "published_at = ?" : "published_at = published_at"}
        WHERE page_id = (SELECT id FROM pages WHERE slug = ? AND archived_at IS NULL)
          AND locale = ? AND revision = ? AND state = ?
          AND revision = (SELECT MAX(latest.revision) FROM content_page_revisions latest WHERE latest.page_id = content_page_revisions.page_id AND latest.locale = ?)
          AND approval_state = ?`)
        .bind(...(to === "published" ? [dbState, approval, now, slug, locale, expectedRevision, from, locale, requiredApproval] : [dbState, approval, slug, locale, expectedRevision, from, locale, requiredApproval])),
      ];
      if (action === "publish") statements.push(db.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
        SELECT revision.page_id, revision.locale, revision.id, ? FROM content_page_revisions revision
        JOIN pages page ON page.id = revision.page_id
        WHERE page.slug = ? AND revision.locale = ? AND revision.revision = ? AND revision.state = 'published'
        ON CONFLICT(page_id, locale) DO UPDATE SET revision_id = excluded.revision_id, published_at = excluded.published_at`).bind(now, slug, locale, expectedRevision));
      statements.push(audit(db, access, `content.page.${action}`, "page", slug, context.get("requestId"), now, expectedRevision));
      const result = await db.batch(statements);
      if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The page revision cannot make that transition.", 409);
      return context.json({ slug, locale: apiLocaleValue, revision: expectedRevision, state: to });
    } catch {
      return unavailable(context);
    }
  });
}

adminApi.post("/pages/:slug/rollback", async (context) => {
  const access = await authorize(context, "content:publish", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const parsed = AdminPageRollbackInputSchema.safeParse(await context.req.json().catch(() => null));
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { locale: apiLocaleValue, expectedRevision, targetRevision } = parsed.data;
  if (targetRevision === expectedRevision) return apiFailure(context, "INVALID_REQUEST", "Choose a previous published revision.", 422);
  const slug = context.req.param("slug");
  const locale = storageLocale(apiLocaleValue);
  const revision = expectedRevision + 1;
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO content_page_revisions
        (id, slug, locale, revision, state, title, content_json, created_at, published_at, page_id, seo_json, author_id, approval_state, is_synthetic)
        SELECT ?, target.slug, target.locale, ?, 'published', target.title, target.content_json, ?, ?, target.page_id, target.seo_json, ?, 'approved', target.is_synthetic
        FROM content_page_revisions target JOIN pages page ON page.id = target.page_id
        WHERE page.slug = ? AND target.locale = ? AND target.revision = ? AND target.state = 'published'
          AND target.revision <> ? AND ? = (SELECT MAX(latest.revision) FROM content_page_revisions latest WHERE latest.page_id = target.page_id AND latest.locale = target.locale)`)
        .bind(crypto.randomUUID(), revision, now, now, access.user.id, slug, locale, targetRevision, expectedRevision, expectedRevision),
      db.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
        SELECT revision.page_id, revision.locale, revision.id, ? FROM content_page_revisions revision
        JOIN pages page ON page.id = revision.page_id
        WHERE page.slug = ? AND revision.locale = ? AND revision.revision = ? AND revision.state = 'published'
        ON CONFLICT(page_id, locale) DO UPDATE SET revision_id = excluded.revision_id, published_at = excluded.published_at`).bind(now, slug, locale, revision),
      audit(db, access, "content.page.rollback", "page", slug, context.get("requestId"), now, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The selected page revision is unavailable or the page changed.", 409);
    return context.json({ slug, locale: apiLocaleValue, revision, state: "published", restoredRevision: targetRevision });
  } catch {
    return unavailable(context);
  }
});

adminApi.get("/overview", async (context) => {
  const access = await authorize(context, "menu:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const counts = await db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM pages WHERE archived_at IS NULL) AS pages,
        (SELECT COUNT(*) FROM menu_items WHERE archived_at IS NULL) AS menuItems,
        (SELECT COUNT(*) FROM menu_items WHERE archived_at IS NULL AND published_revision IS NOT NULL) AS publishedMenuItems,
        (SELECT COUNT(*) FROM media_asset_records) AS mediaAssets,
        (SELECT COUNT(*) FROM media_asset_records WHERE owner_publication_status = 'pending' OR rights_state IN ('unknown', 'review')) AS pendingMediaReview
    `).first();
    const response = AdminOverviewSchema.parse({ counts, source: "local-d1" });
    context.header("Cache-Control", "no-store");
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

adminApi.get("/menu", async (context) => {
  const access = await authorize(context, "menu:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const [categoryRows, itemRows] = await Promise.all([
      db.prepare(`
        SELECT category.id, category.slug, category.revision, category.published_revision AS publishedRevision,
               current.sort_order AS sortOrder, current.active, current.state,
               th.name AS thName, th.description AS thDescription,
               en.name AS enName, en.description AS enDescription
        FROM menu_categories category
        JOIN menu_category_revisions current ON current.category_id = category.id AND current.revision = category.revision
        LEFT JOIN menu_category_translations th ON th.category_id = category.id AND th.revision = category.revision AND th.locale = 'th-TH'
        LEFT JOIN menu_category_translations en ON en.category_id = category.id AND en.revision = category.revision AND en.locale = 'en'
        WHERE category.archived_at IS NULL
        ORDER BY current.sort_order, category.id
      `).all<{
        id: string; slug: string; revision: number; publishedRevision: number | null;
        sortOrder: number; active: number; state: "draft" | "review" | "approved" | "published" | "archived";
        thName: string | null; thDescription: string | null; enName: string | null; enDescription: string | null;
      }>(),
      db.prepare(`
        SELECT item.id, item.slug, item.category_id AS categoryId,
               COALESCE(category_translation.name, category.slug) AS categoryName,
               item.price_satang AS priceSatang, item.available, item.sold_out AS soldOut,
               item.image_id AS imageId, item.revision, item.published_revision AS publishedRevision,
               item.is_synthetic AS synthetic, COALESCE(revision.state, 'unpublished') AS state,
               COALESCE(th.name, '') AS thName, COALESCE(th.description, '') AS thDescription,
               th.allergen_note AS thAllergenNote,
               COALESCE(en.name, '') AS enName, COALESCE(en.description, '') AS enDescription,
               en.allergen_note AS enAllergenNote
        FROM menu_items item
        JOIN menu_categories category ON category.id = item.category_id
        LEFT JOIN menu_category_translations category_translation
          ON category_translation.category_id = category.id AND category_translation.locale = 'th-TH'
         AND category_translation.revision = category.revision
        LEFT JOIN menu_item_revisions revision
          ON revision.item_id = item.id AND revision.revision = item.revision
        LEFT JOIN menu_translations th
          ON th.item_id = item.id AND th.revision = item.revision AND th.locale = 'th-TH'
        LEFT JOIN menu_translations en
          ON en.item_id = item.id AND en.revision = item.revision AND en.locale = 'en'
        ORDER BY category.sort_order, item.sort_order, item.created_at DESC
      `).all<{
        id: string; slug: string; categoryId: string; categoryName: string; priceSatang: number;
        available: number; soldOut: number; imageId: string | null; revision: number;
        publishedRevision: number | null; synthetic: number;
        state: "draft" | "review" | "approved" | "published" | "archived" | "unpublished";
        thName: string; thDescription: string; thAllergenNote: string | null;
        enName: string; enDescription: string; enAllergenNote: string | null;
      }>(),
    ]);
    const response = AdminMenuResponseSchema.parse({
      categories: categoryRows.results.map((row) => ({
        ...row, active: Boolean(row.active),
        name: row.thName || row.enName || row.slug, description: row.thDescription ?? "",
        translations: [
          { locale: "th-TH", name: row.thName ?? "", description: row.thDescription ?? "" },
          { locale: "en", name: row.enName ?? "", description: row.enDescription ?? "" },
        ],
      })),
      items: itemRows.results.map((row) => ({
        ...row,
        available: Boolean(row.available),
        soldOut: Boolean(row.soldOut),
        synthetic: Boolean(row.synthetic),
        name: row.thName || row.enName || row.slug,
        description: row.thDescription,
        allergenNote: row.thAllergenNote,
        translations: [
          { locale: "th-TH", name: row.thName, description: row.thDescription, allergenNote: row.thAllergenNote },
          { locale: "en", name: row.enName, description: row.enDescription, allergenNote: row.enAllergenNote },
        ],
      })),
    });
    context.header("Cache-Control", "no-store");
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

adminApi.get("/menu/categories/:id/revisions", async (context) => {
  const access = await authorize(context, "menu:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const categoryId = context.req.param("id");
  try {
    const result = await db.prepare(`SELECT revision, sort_order AS sortOrder, state, created_at AS createdAt, published_at AS publishedAt
      FROM menu_category_revisions WHERE category_id = ? ORDER BY revision DESC`).bind(categoryId).all();
    if (!result.results.length) return apiFailure(context, "NOT_FOUND", "The menu category was not found.", 404);
    context.header("Cache-Control", "no-store");
    return context.json(AdminMenuCategoryRevisionsSchema.parse({ categoryId, revisions: result.results }));
  } catch { return unavailable(context); }
});

adminApi.post("/menu/categories", async (context) => {
  const access = await authorize(context, "menu:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const parsed = MenuCategoryDraftInputSchema.safeParse(await context.req.json().catch(() => null));
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  const id = crypto.randomUUID();
  try {
    if (await db.prepare("SELECT 1 FROM menu_categories WHERE slug = ?").bind(input.slug).first()) {
      return apiFailure(context, "CONFLICT", "A menu category already uses this address.", 409);
    }
    const now = new Date().toISOString();
    await db.batch([
      db.prepare(`INSERT INTO menu_categories (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, 1, 'draft', 1, 1, ?, ?)`).bind(id, input.slug, input.sortOrder, now, now),
      db.prepare(`INSERT INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, author_id, created_at)
        VALUES (?, 1, ?, ?, 1, 'draft', ?, ?)`).bind(id, input.slug, input.sortOrder, access.user.id, now),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_category_translations (category_id, locale, revision, name, state, description)
        VALUES (?, ?, 1, ?, 'draft', ?)`).bind(id, translation.locale, translation.name, translation.description)),
      categoryAudit(db, access, "menu.category.created", id, context.get("requestId"), now, 1),
    ]);
    context.header("Cache-Control", "no-store");
    return context.json({ id, revision: 1, state: "draft" }, 201);
  } catch {
    if (await db.prepare("SELECT 1 FROM menu_categories WHERE slug = ?").bind(input.slug).first()) return apiFailure(context, "CONFLICT", "A menu category already uses this address.", 409);
    return unavailable(context);
  }
});

adminApi.patch("/menu/categories/:id", async (context) => {
  const access = await authorize(context, "menu:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const parsed = MenuCategoryEditInputSchema.safeParse(await context.req.json().catch(() => null));
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { expectedRevision, ...input } = parsed.data;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const revision = expectedRevision + 1;
  try {
    if (await db.prepare("SELECT 1 FROM menu_categories WHERE slug = ? AND id <> ?").bind(input.slug, id).first()) {
      return apiFailure(context, "CONFLICT", "A menu category already uses this address.", 409);
    }
    const result = await db.batch([
      db.prepare(`UPDATE menu_categories SET slug = ?, revision = ?, updated_at = ?
        WHERE id = ? AND revision = ? AND archived_at IS NULL AND state <> 'archived'`)
        .bind(input.slug, revision, now, id, expectedRevision),
      db.prepare(`INSERT INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, author_id, created_at)
        SELECT id, ?, slug, ?, 1, 'draft', ?, ? FROM menu_categories WHERE id = ? AND revision = ?`)
        .bind(revision, input.sortOrder, access.user.id, now, id, revision),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_category_translations (category_id, locale, revision, name, state, description)
        SELECT ?, ?, ?, ?, 'draft', ? WHERE EXISTS (SELECT 1 FROM menu_categories WHERE id = ? AND revision = ?)`)
        .bind(id, translation.locale, revision, translation.name, translation.description, id, revision)),
      categoryAudit(db, access, "menu.category.draft.saved", id, context.get("requestId"), now, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The category changed or was archived. Reload it before saving.", 409);
    context.header("Cache-Control", "no-store");
    return context.json({ id, revision, state: "draft" });
  } catch {
    const [current, duplicate] = await Promise.all([
      db.prepare("SELECT revision FROM menu_categories WHERE id = ?").bind(id).first<{ revision: number }>(),
      db.prepare("SELECT 1 FROM menu_categories WHERE slug = ? AND id <> ?").bind(input.slug, id).first(),
    ]);
    if (duplicate) return apiFailure(context, "CONFLICT", "A menu category already uses this address.", 409);
    if (!current || current.revision !== expectedRevision) return apiFailure(context, "CONFLICT", "The category changed or was archived. Reload it before saving.", 409);
    return unavailable(context);
  }
});

for (const [action, capability, from, to] of [
  ["review", "menu:review", "draft", "review"],
  ["approve", "menu:review", "review", "approved"],
  ["publish", "menu:publish", "approved", "published"],
] as const) {
  adminApi.post(`/menu/categories/:id/${action}`, async (context) => {
    const access = await authorize(context, capability, true);
    if (access instanceof Response) return access;
    const db = context.env.DB;
    if (!db) return unavailable(context);
    const parsed = MenuCategoryWorkflowInputSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
    const id = context.req.param("id");
    const { expectedRevision } = parsed.data;
    const now = new Date().toISOString();
    try {
      const statements = [db.prepare(`UPDATE menu_category_revisions SET state = ?,
          ${to === "approved" ? "approved_at = ?" : to === "published" ? "published_at = ?" : "approved_at = approved_at"}
        WHERE category_id = ? AND revision = ? AND state = ?
          AND EXISTS (SELECT 1 FROM menu_categories WHERE id = ? AND revision = ? AND archived_at IS NULL)`)
        .bind(...(to === "review" ? [to, id, expectedRevision, from, id, expectedRevision] : [to, now, id, expectedRevision, from, id, expectedRevision]))];
      if (to === "published") {
        statements.push(db.prepare(`UPDATE menu_category_translations SET state = 'published'
          WHERE category_id = ? AND revision = ? AND state = 'draft'`).bind(id, expectedRevision));
        statements.push(db.prepare(`UPDATE menu_categories SET slug = (SELECT slug FROM menu_category_revisions WHERE category_id = ? AND revision = ?),
          sort_order = (SELECT sort_order FROM menu_category_revisions WHERE category_id = ? AND revision = ?),
          active = 1, state = 'published', published_revision = ?, archived_at = NULL, updated_at = ?
          WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM menu_category_revisions WHERE category_id = ? AND revision = ? AND state = 'published')`)
          .bind(id, expectedRevision, id, expectedRevision, expectedRevision, now, id, expectedRevision, id, expectedRevision));
      }
      statements.push(categoryAudit(db, access, `menu.category.${action}`, id, context.get("requestId"), now, expectedRevision));
      const result = await db.batch(statements);
      if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The current category revision cannot make that transition.", 409);
      context.header("Cache-Control", "no-store");
      return context.json({ id, revision: expectedRevision, state: to });
    } catch { return unavailable(context); }
  });
}

adminApi.post("/menu/categories/:id/archive", async (context) => {
  const access = await authorize(context, "menu:archive", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const parsed = MenuCategoryWorkflowInputSchema.safeParse(await context.req.json().catch(() => null));
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const id = context.req.param("id");
  const expectedRevision = parsed.data.expectedRevision;
  const activeItems = await db.prepare("SELECT COUNT(*) AS count FROM menu_items WHERE category_id = ? AND archived_at IS NULL").bind(id).first<{ count: number }>();
  if ((activeItems?.count ?? 0) > 0) return apiFailure(context, "CONFLICT", "Archive or move every active menu item in this category before archiving it.", 409);
  const now = new Date().toISOString();
  const revision = expectedRevision + 1;
  try {
    const result = await db.batch([
      db.prepare(`UPDATE menu_categories SET revision = ?, state = 'archived', active = 0, published_revision = NULL, archived_at = ?, updated_at = ?
        WHERE id = ? AND revision = ? AND archived_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM menu_items WHERE category_id = ? AND archived_at IS NULL)`)
        .bind(revision, now, now, id, expectedRevision, id),
      db.prepare(`INSERT INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, author_id, created_at)
        SELECT id, ?, slug, sort_order, 0, 'archived', ?, ? FROM menu_categories WHERE id = ? AND revision = ?`)
        .bind(revision, access.user.id, now, id, revision),
      categoryAudit(db, access, "menu.category.archived", id, context.get("requestId"), now, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The category changed or now contains active menu items.", 409);
    return context.json({ id, revision, state: "archived" });
  } catch { return unavailable(context); }
});

adminApi.get("/media", async (context) => {
  const access = await authorize(context, "media:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const archived = context.req.query("archived") === "true";
  try {
    const [result, placementRows] = await Promise.all([
      db.prepare(`
        SELECT asset.asset_id AS id, asset.source_platform AS sourcePlatform,
               asset.source_post_url AS sourceUrl, asset.source_sha256 AS checksum,
               asset.source_width AS width, asset.source_height AS height,
               asset.category, asset.tags_json AS tagsJson,
               asset.rights_state AS rightsState, asset.individual_restrictions AS rightsRestrictions,
               asset.publication_date_status AS publicationDateStatus,
               asset.commercial_status AS commercialStatus, asset.venue_review AS venueReview,
               asset.people_review AS peopleReview, asset.watermark_review AS watermarkReview,
               asset.owner_publication_status AS publicationStatus,
               (SELECT alt FROM media_translations WHERE media_id = asset.asset_id AND locale = 'th-TH' LIMIT 1) AS alt,
               (SELECT alt FROM media_translations WHERE media_id = asset.asset_id AND locale = 'en' LIMIT 1) AS altEn,
               (SELECT COUNT(*) FROM media_derivatives WHERE media_id = asset.asset_id) AS derivativeCount,
               COALESCE((SELECT SUM(bytes) FROM media_derivatives WHERE media_id = asset.asset_id), 0) AS derivativeBytes,
               asset.metadata_revision AS revision, asset.archived_at AS archivedAt,
               COALESCE((SELECT focal_x FROM placements WHERE media_id = asset.asset_id AND page_revision_id IS NULL AND placement_type = 'other' LIMIT 1), 0.5) AS focalX,
               COALESCE((SELECT focal_y FROM placements WHERE media_id = asset.asset_id AND page_revision_id IS NULL AND placement_type = 'other' LIMIT 1), 0.5) AS focalY
        FROM media_asset_records asset
        WHERE (asset.local_development_approved = 1 OR asset.owner_publication_status = 'approved')
          AND ((? = 1 AND asset.archived_at IS NOT NULL) OR (? = 0 AND asset.archived_at IS NULL))
        ORDER BY asset.asset_id
      `).bind(Number(archived), Number(archived)).all<MediaRow>(),
      db.prepare(`
        SELECT placement.media_id AS assetId, placement.placement_type AS type,
               page.slug AS pageSlug, revision.locale AS locale
        FROM placements placement
        JOIN content_page_revisions revision ON revision.id = placement.page_revision_id
        JOIN pages page ON page.id = revision.page_id
        WHERE EXISTS (SELECT 1 FROM media_asset_records asset WHERE asset.asset_id = placement.media_id
          AND (asset.local_development_approved = 1 OR asset.owner_publication_status = 'approved')
          AND ((? = 1 AND asset.archived_at IS NOT NULL) OR (? = 0 AND asset.archived_at IS NULL)))
        ORDER BY page.slug, placement.placement_type
      `).bind(Number(archived), Number(archived)).all<{ assetId: string; type: "hero" | "gallery" | "menu" | "experience" | "other"; pageSlug: string; locale: string }>(),
    ]);
    const placements = new Map<string, Array<{ type: "hero" | "gallery" | "menu" | "experience" | "other"; pageSlug: string; locale: string }>>();
    for (const row of placementRows.results) placements.set(row.assetId, [...(placements.get(row.assetId) ?? []), row]);
    context.header("Cache-Control", "no-store");
    return context.json(AdminMediaResponseSchema.parse({ assets: result.results.map((asset) => ({
      id: asset.id, category: asset.category, tags: JSON.parse(asset.tagsJson),
      sourcePlatform: asset.sourcePlatform, sourceUrl: asset.sourceUrl, checksum: asset.checksum,
      width: asset.width, height: asset.height, rightsState: asset.rightsState,
      rightsRestrictions: asset.rightsRestrictions, publicationDateStatus: asset.publicationDateStatus,
      commercialStatus: asset.commercialStatus, venueReview: asset.venueReview,
      peopleReview: asset.peopleReview, watermarkReview: asset.watermarkReview,
      publicationStatus: asset.publicationStatus, alt: asset.alt, altEn: asset.altEn,
      derivativeCount: asset.derivativeCount, derivativeBytes: asset.derivativeBytes,
      revision: asset.revision, archived: Boolean(asset.archivedAt),
      focalPoint: { x: asset.focalX, y: asset.focalY }, placementReferences: placements.get(asset.id) ?? [],
    })) }));
  } catch {
    return unavailable(context);
  }
});

adminApi.patch("/media/:id", async (context) => {
  const access = await authorize(context, "media:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const parsed = AdminMediaEditInputSchema.safeParse(await context.req.json().catch(() => null));
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const id = context.req.param("id");
  const input = parsed.data;
  const now = new Date().toISOString();
  const revision = input.expectedRevision + 1;
  try {
    const result = await db.batch([
      db.prepare("UPDATE media_asset_records SET metadata_revision = ? WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL")
        .bind(revision, id, input.expectedRevision),
      db.prepare(`INSERT INTO media_translations (media_id, locale, alt)
        SELECT ?, ?, ? WHERE changes() = 1 AND EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL)
        ON CONFLICT(media_id, locale) DO UPDATE SET alt = excluded.alt`)
        .bind(id, input.locale, input.alt, id, revision),
      db.prepare(`INSERT INTO placements (id, page_revision_id, media_id, placement_type, focal_x, focal_y, created_at)
        SELECT ?, NULL, ?, 'other', ?, ?, ? WHERE changes() = 1 AND EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL)
        ON CONFLICT(id) DO UPDATE SET focal_x = excluded.focal_x, focal_y = excluded.focal_y`)
        .bind(`media-focal-${id}`, id, input.focalX, input.focalY, now, id, revision),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'media.metadata.updated', 'media_asset', ?, ?, ?, ?
        WHERE changes() = 1 AND EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL)`)
        .bind(crypto.randomUUID(), access.user.id, id, context.get("requestId"), now, JSON.stringify({ revision }), id, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The media metadata changed or is archived.", 409);
    return context.json(AdminMediaMutationSchema.parse({ id, revision, archived: false }));
  } catch {
    return unavailable(context);
  }
});

for (const [action, archived] of [["archive", true], ["restore", false]] as const) {
  adminApi.post(`/media/:id/${action}`, async (context) => {
    const access = await authorize(context, "media:write", true);
    if (access instanceof Response) return access;
    const db = context.env.DB;
    if (!db) return unavailable(context);
    const parsed = AdminMediaRevisionInputSchema.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
    const id = context.req.param("id");
    const revision = parsed.data.expectedRevision + 1;
    const now = new Date().toISOString();
    const stateGuard = archived ? "archived_at IS NULL" : "archived_at IS NOT NULL";
    try {
      const result = await db.batch([
        db.prepare(`UPDATE media_asset_records SET archived_at = ?, metadata_revision = ?
          WHERE asset_id = ? AND metadata_revision = ? AND ${stateGuard}`)
          .bind(archived ? now : null, revision, id, parsed.data.expectedRevision),
        db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
          SELECT ?, ?, ?, 'media_asset', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND metadata_revision = ? AND archived_at ${archived ? "IS NOT NULL" : "IS NULL"})`)
          .bind(crypto.randomUUID(), access.user.id, `media.${action}`, id, context.get("requestId"), now, JSON.stringify({ revision }), id, revision),
      ]);
      if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The media asset changed or is already in that state.", 409);
      return context.json(AdminMediaMutationSchema.parse({ id, revision, archived }));
    } catch {
      return unavailable(context);
    }
  });
}

adminApi.get("/menu/items/:id/revisions", async (context) => {
  const access = await authorize(context, "menu:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const itemId = context.req.param("id");
  try {
    const item = await db.prepare("SELECT id FROM menu_items WHERE id = ? LIMIT 1").bind(itemId).first();
    if (!item) return apiFailure(context, "NOT_FOUND", "The menu item was not found.", 404);
    const result = await db.prepare(`
      SELECT revision, state, price_satang AS priceSatang, available, sold_out AS soldOut,
             created_at AS createdAt, published_at AS publishedAt
      FROM menu_item_revisions WHERE item_id = ? ORDER BY revision DESC
    `).bind(itemId).all<{
      revision: number; state: "draft" | "review" | "approved" | "published" | "archived";
      priceSatang: number; available: number; soldOut: number; createdAt: string; publishedAt: string | null;
    }>();
    const response = AdminMenuRevisionsSchema.parse({
      itemId,
      revisions: result.results.map((revision) => ({ ...revision, available: Boolean(revision.available), soldOut: Boolean(revision.soldOut) })),
    });
    context.header("Cache-Control", "no-store");
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

adminApi.post("/menu/items", async (context) => {
  const access = await authorize(context, "menu:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await context.req.json().catch(() => null);
  const parsed = MenuItemDraftInputSchema.safeParse(body);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  const priceSatang = toSatang(input.price);
  try {
    if (!(await validCategory(db, input.categoryId))) return apiFailure(context, "INVALID_REQUEST", "Choose an active menu category.", 422, { categoryId: ["The category is unavailable."] });
    if (!(await validImage(db, input.imageId, context.env.APP_ENV === "development"))) return apiFailure(context, "INVALID_REQUEST", "Choose an image approved for this environment.", 422, { imageId: ["The image is not approved for local development or publication."] });
    const slugExists = await db.prepare("SELECT 1 AS found FROM menu_items WHERE slug = ? LIMIT 1").bind(input.slug).first();
    if (slugExists) return apiFailure(context, "CONFLICT", "A menu item already uses this address.", 409, { slug: ["Choose a different address."] });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const statements = [
      db.prepare(`INSERT INTO menu_items
        (id, slug, category_id, price_satang, currency, available, sold_out, image_id, sort_order, revision, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'THB', ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM menu_items WHERE category_id = ?), 0, 1, ?, ?)`)
        .bind(id, input.slug, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, input.categoryId, now, now),
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, state, author_id, created_at)
        VALUES (?, 1, ?, ?, 'THB', ?, ?, ?, 'draft', ?, ?)`)
        .bind(id, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, access.user.id, now),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_translations
        (item_id, revision, locale, name, description, allergen_note, state)
        VALUES (?, 1, ?, ?, ?, ?, 'draft')`)
        .bind(id, translation.locale, translation.name, translation.description, translation.allergenNote)),
      db.prepare("UPDATE menu_items SET revision = 1 WHERE id = ? AND revision = 0").bind(id),
      audit(db, access, "menu.item.created", "menu_item", id, context.get("requestId"), now, 1),
    ];
    await db.batch(statements);
    context.header("Cache-Control", "no-store");
    return context.json({ id, revision: 1, state: "draft" }, 201);
  } catch {
    return unavailable(context);
  }
});

adminApi.patch("/menu/items/:id", async (context) => {
  const access = await authorize(context, "menu:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await context.req.json().catch(() => null);
  const parsed = MenuItemEditInputSchema.safeParse(body);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { expectedRevision, ...input } = parsed.data;
  const priceSatang = toSatang(input.price);
  const id = context.req.param("id");
  try {
    if (!(await validCategory(db, input.categoryId))) return apiFailure(context, "INVALID_REQUEST", "Choose an active menu category.", 422, { categoryId: ["The category is unavailable."] });
    if (!(await validImage(db, input.imageId, context.env.APP_ENV === "development"))) return apiFailure(context, "INVALID_REQUEST", "Choose an image approved for this environment.", 422, { imageId: ["The image is not approved for local development or publication."] });
    const now = new Date().toISOString();
    const revision = expectedRevision + 1;
    const result = await db.batch([
      db.prepare(`UPDATE menu_items SET category_id = ?, price_satang = ?, currency = 'THB', available = ?, sold_out = ?, image_id = ?, revision = ?, updated_at = ?
        WHERE id = ? AND revision = ? AND archived_at IS NULL`)
        .bind(input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, revision, now, id, expectedRevision),
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, state, author_id, created_at)
        SELECT ?, ?, ?, ?, 'THB', ?, ?, ?, 'draft', ?, ?
        WHERE EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND revision = ?)`)
        .bind(id, revision, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, access.user.id, now, id, revision),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_translations
        (item_id, revision, locale, name, description, allergen_note, state)
        SELECT ?, ?, ?, ?, ?, ?, 'draft'
        WHERE EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND revision = ?)`)
        .bind(id, revision, translation.locale, translation.name, translation.description, translation.allergenNote, id, revision)),
      audit(db, access, "menu.item.draft.updated", "menu_item", id, context.get("requestId"), now, revision, id, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The menu item changed. Reload it before editing.", 409);
    context.header("Cache-Control", "no-store");
    return context.json({ id, revision, state: "draft" });
  } catch {
    return unavailable(context);
  }
});

for (const [action, from, to, capability] of [
  ["review", "draft", "review", "menu:review"],
  ["approve", "review", "approved", "menu:review"],
  ["publish", "approved", "published", "menu:publish"],
] as const) {
  adminApi.post(`/menu/items/:id/${action}`, async (context) => {
    const access = await authorize(context, capability, true);
    if (access instanceof Response) return access;
    const db = context.env.DB;
    if (!db) return unavailable(context);
    const body = await context.req.json().catch(() => null);
    const parsed = MenuWorkflowInputSchema.safeParse(body);
    if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
    const { expectedRevision } = parsed.data;
    const id = context.req.param("id");
    const now = new Date().toISOString();
    try {
      const changes = await db.batch([
        db.prepare(`UPDATE menu_item_revisions SET state = ?, ${to === "approved" ? "approved_at = ?" : to === "published" ? "published_at = ?" : "approved_at = approved_at"}
          WHERE item_id = ? AND revision = ? AND state = ?
            AND EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND revision = ? AND archived_at IS NULL)`)
          .bind(...(to === "review" ? [to, id, expectedRevision, from, id, expectedRevision] : [to, now, id, expectedRevision, from, id, expectedRevision])),
        db.prepare(`UPDATE menu_translations SET state = ? WHERE item_id = ? AND revision = ? AND state = ?
          AND EXISTS (SELECT 1 FROM menu_items item JOIN menu_item_revisions current
            ON current.item_id = item.id AND current.revision = item.revision
            WHERE item.id = ? AND item.revision = ? AND current.state = ?)`)
          .bind(to, id, expectedRevision, from, id, expectedRevision, to),
        ...(to === "published" ? [db.prepare("UPDATE menu_items SET published_revision = ?, updated_at = ? WHERE id = ? AND revision = ? AND archived_at IS NULL").bind(expectedRevision, now, id, expectedRevision)] : []),
        audit(db, access, `menu.item.${action}`, "menu_item", id, context.get("requestId"), now, expectedRevision, id, expectedRevision),
      ]);
      if (changes[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The current menu revision cannot make that transition.", 409);
      context.header("Cache-Control", "no-store");
      return context.json({ id, revision: expectedRevision, state: to });
    } catch {
      return unavailable(context);
    }
  });
}

adminApi.post("/menu/items/:id/archive", async (context) => {
  const access = await authorize(context, "menu:archive", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await context.req.json().catch(() => null);
  const parsed = MenuWorkflowInputSchema.safeParse(body);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { expectedRevision } = parsed.data;
  const id = context.req.param("id");
  const now = new Date().toISOString();
  const revision = expectedRevision + 1;
  try {
    const result = await db.batch([
      db.prepare("UPDATE menu_items SET revision = ?, archived_at = ?, updated_at = ? WHERE id = ? AND revision = ? AND archived_at IS NULL")
        .bind(revision, now, now, id, expectedRevision),
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, state, author_id, created_at)
        SELECT id, ?, category_id, price_satang, currency, available, sold_out, image_id, 'archived', ?, ?
        FROM menu_items WHERE id = ? AND revision = ?`)
        .bind(revision, access.user.id, now, id, revision),
      db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, description, allergen_note, state)
        SELECT item_id, ?, locale, name, description, allergen_note, 'archived'
        FROM menu_translations WHERE item_id = ? AND revision = ?
          AND EXISTS (SELECT 1 FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'archived')`)
        .bind(revision, id, expectedRevision, id, revision),
      audit(db, access, "menu.item.archived", "menu_item", id, context.get("requestId"), now, revision, id, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The menu item changed. Reload it before archiving.", 409);
    return context.json({ id, revision, state: "archived" });
  } catch {
    return unavailable(context);
  }
});

adminApi.post("/menu/items/:id/rollback", async (context) => {
  const access = await authorize(context, "menu:publish", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const body = await context.req.json().catch(() => null);
  const parsed = MenuRollbackInputSchema.safeParse(body);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { expectedRevision, targetRevision } = parsed.data;
  const id = context.req.param("id");
  if (targetRevision === expectedRevision) return apiFailure(context, "INVALID_REQUEST", "Choose a previous published revision.", 422);
  const now = new Date().toISOString();
  const revision = expectedRevision + 1;
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, state, author_id, created_at, approved_at, published_at)
        SELECT item_id, ?, category_id, price_satang, currency, available, sold_out, image_id, 'published', ?, ?, ?, ?
        FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'
          AND EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND revision = ? AND archived_at IS NULL)`)
        .bind(revision, access.user.id, now, now, now, id, targetRevision, id, expectedRevision),
      db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, description, allergen_note, state)
        SELECT item_id, ?, locale, name, description, allergen_note, 'published'
        FROM menu_translations WHERE item_id = ? AND revision = ? AND state = 'published'
          AND EXISTS (SELECT 1 FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published')`)
        .bind(revision, id, targetRevision, id, revision),
      db.prepare(`UPDATE menu_items SET
        category_id = (SELECT category_id FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
        price_satang = (SELECT price_satang FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
        currency = 'THB',
        available = (SELECT available FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
        sold_out = (SELECT sold_out FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
        image_id = (SELECT image_id FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
        revision = ?, published_revision = ?, archived_at = NULL, updated_at = ?
        WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published')`)
        .bind(id, targetRevision, id, targetRevision, id, targetRevision, id, targetRevision, id, targetRevision, revision, revision, now, id, expectedRevision, id, revision),
      audit(db, access, "menu.item.rollback", "menu_item", id, context.get("requestId"), now, revision, id, revision),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The selected revision is unavailable or the item changed.", 409);
    return context.json({ id, revision, state: "published", restoredRevision: targetRevision });
  } catch {
    return unavailable(context);
  }
});

async function authorize(context: RequestContext, capability: string, mutation = false): Promise<Actor | Response> {
  const actor = await getActor(context);
  if (!actor) return apiFailure(context, "UNAUTHORIZED", "Sign in to the local development workspace.", 401);
  if (!hasCapability(actor, capability)) return apiFailure(context, "FORBIDDEN", "This account cannot perform that action.", 403);
  if (mutation && !validCsrf(context, actor)) return apiFailure(context, "CSRF_REJECTED", "The request could not be verified.", 403);
  return actor;
}

function toAdminPage(row: PageRow) {
  let seo: unknown;
  let blocks: unknown;
  try { seo = JSON.parse(row.seoJson); blocks = JSON.parse(row.contentJson); }
  catch { throw new Error("Stored page revision is malformed."); }
  const description = seo && typeof seo === "object" && "description" in seo && typeof seo.description === "string" ? seo.description : null;
  return AdminPageRecordSchema.parse({
    slug: row.slug, kind: row.kind, locale: apiLocale(row.locale), title: row.title,
    description,
    blocks, revision: row.revision, publishedRevision: row.publishedRevision,
    state: row.state === "published" ? "published" : row.approvalState === "approved" ? "approved" : row.state,
    synthetic: Boolean(row.synthetic),
  });
}

function storageLocale(locale: "th-TH" | "en") { return locale === "th-TH" ? "th" : "en"; }
function apiLocale(locale: "th" | "en") { return locale === "th" ? "th-TH" : "en"; }
function parseStorageLocale(locale: string | undefined): "th" | "en" | null {
  return locale === "th-TH" || locale === "th" ? "th" : locale === "en" ? "en" : null;
}

async function validContentMedia(db: D1Database, blocks: ContentBlock[], localDevelopment: boolean) {
  const ids = [...new Set(blocks.flatMap((block) => block.type === "image" ? [block.assetId] : block.type === "gallery" ? block.assetIds : []))];
  if (!ids.length) return true;
  const placeholders = ids.map(() => "?").join(",");
  const result = await db.prepare(`SELECT asset_id FROM media_asset_records WHERE asset_id IN (${placeholders})
    AND archived_at IS NULL AND rights_state = 'approved'
    AND ((? = 1 AND local_development_approved = 1) OR owner_publication_status = 'approved')`)
    .bind(...ids, Number(localDevelopment)).all<{ asset_id: string }>();
  return result.results.length === ids.length;
}

async function validCategory(db: D1Database, id: string) {
  return Boolean(await db.prepare("SELECT 1 AS found FROM menu_categories WHERE id = ? AND active = 1 AND state = 'published' AND published_revision IS NOT NULL AND archived_at IS NULL LIMIT 1").bind(id).first());
}

async function validImage(db: D1Database, id: string | null, localDevelopment: boolean) {
  if (!id) return true;
  return Boolean(await db.prepare(`SELECT 1 AS found FROM media_asset_records
    WHERE asset_id = ? AND archived_at IS NULL AND rights_state = 'approved'
      AND ((? = 1 AND local_development_approved = 1) OR owner_publication_status = 'approved') LIMIT 1`)
    .bind(id, Number(localDevelopment)).first());
}

function toSatang(price: string) {
  const [baht, fraction = ""] = price.split(".");
  return Number(baht) * 100 + Number(fraction.padEnd(2, "0"));
}

function audit(db: D1Database, actor: Actor, action: string, entityType: string, entityId: string, requestId: string, now: string, revision: number, guardId?: string, guardRevision?: number) {
  if (guardId && guardRevision !== undefined) {
    return db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
      SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND revision = ?)`)
      .bind(crypto.randomUUID(), actor.user.id, action, entityType, entityId, requestId, now, JSON.stringify({ revision }), guardId, guardRevision);
  }
  return db.prepare("INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), actor.user.id, action, entityType, entityId, requestId, now, JSON.stringify({ revision }));
}

function categoryAudit(db: D1Database, actor: Actor, action: string, id: string, requestId: string, now: string, revision: number) {
  return db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'menu_category', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM menu_categories WHERE id = ? AND revision = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, action, id, requestId, now, JSON.stringify({ revision }), id, revision);
}

function validationFailure(context: RequestContext, issues: [string, string][]) {
  const fieldErrors = Object.fromEntries(issues.map(([field, message]) => [field, [message]]));
  return apiFailure(context, "INVALID_REQUEST", "Check the highlighted menu fields.", 422, fieldErrors);
}

function unavailable(context: RequestContext) {
  console.error(JSON.stringify({ level: "error", code: "ADMIN_DATA_UNAVAILABLE", requestId: context.get("requestId") }));
  return apiFailure(context, "SERVICE_UNAVAILABLE", "The local management data is temporarily unavailable.", 503);
}
