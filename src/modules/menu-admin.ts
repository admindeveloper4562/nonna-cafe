import { Hono } from "hono";
import {
  AdminMenuCategoryRevisionsSchema,
  AdminMenuMediaResponseSchema,
  AdminMenuRevisionsSchema,
  ProtectedAdminMenuResponseSchema,
  MenuCategoryDraftInputSchema,
  MenuCategoryEditInputSchema,
  MenuCategoryWorkflowInputSchema,
  MenuItemDraftInputSchema,
  MenuItemEditInputSchema,
  MenuRollbackInputSchema,
  MenuWorkflowInputSchema,
} from "../../packages/contracts/src";
import { apiFailure, getProtectedActor, type Actor, type RequestContext, type RequestEnvironment } from "./auth";
import { readBoundedJsonBody } from "./request-body";

export const menuAdminApi = new Hono<RequestEnvironment>();

menuAdminApi.get("/protected/menu", async (context) => {
  const actor = await authorize(context, "menu:read");
  if (actor instanceof Response) return actor;
  const db = context.env.DB!;
  try {
    const [categories, items, publishedItems, mediaAssets] = await Promise.all([
      db.prepare(`SELECT category.id, category.slug, category.revision, category.published_revision AS publishedRevision,
          current.sort_order AS sortOrder, current.active, current.state,
          th.name AS thName, th.description AS thDescription,
          en.name AS enName, en.description AS enDescription
        FROM menu_categories category
        JOIN menu_category_revisions current ON current.category_id = category.id AND current.revision = category.revision
        LEFT JOIN menu_category_translations th ON th.category_id = category.id AND th.revision = category.revision AND th.locale = 'th-TH'
        LEFT JOIN menu_category_translations en ON en.category_id = category.id AND en.revision = category.revision AND en.locale = 'en'
        WHERE category.is_synthetic = 0 AND category.archived_at IS NULL
        ORDER BY current.sort_order, category.id`).all<MenuCategoryRow>(),
      db.prepare(`SELECT item.id, item.slug, item.category_id AS categoryId,
          COALESCE(category_translation.name, category.slug) AS categoryName,
          item.price_satang AS priceSatang, revision.preparation_station AS preparationStation,
          item.available, item.sold_out AS soldOut, item.image_id AS imageId,
          item.revision, item.published_revision AS publishedRevision,
          COALESCE(revision.state, 'unpublished') AS state,
          COALESCE(th.name, '') AS thName, COALESCE(th.description, '') AS thDescription,
          th.allergen_note AS thAllergenNote, COALESCE(revision.option_choices_json, '[]') AS optionChoicesJson,
          COALESCE(en.name, '') AS enName, COALESCE(en.description, '') AS enDescription,
          en.allergen_note AS enAllergenNote
        FROM menu_items item
        JOIN menu_categories category ON category.id = item.category_id AND category.is_synthetic = 0
        LEFT JOIN menu_category_translations category_translation
          ON category_translation.category_id = category.id AND category_translation.locale = 'th-TH'
          AND category_translation.revision = category.revision
        LEFT JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = item.revision
        LEFT JOIN menu_translations th ON th.item_id = item.id AND th.revision = item.revision AND th.locale = 'th-TH'
        LEFT JOIN menu_translations en ON en.item_id = item.id AND en.revision = item.revision AND en.locale = 'en'
        WHERE item.is_synthetic = 0
        ORDER BY category.slug, item.sort_order, item.created_at DESC`).all<MenuItemRow>(),
      db.prepare(`SELECT item.id, COALESCE(th.name, en.name, item.slug) AS name,
          revision.price_satang AS priceSatang,
          CASE WHEN revision.preparation_station IN ('food', 'beverage') THEN 1 ELSE 0 END AS orderable
        FROM menu_items item
        JOIN menu_item_revisions revision ON revision.item_id = item.id
          AND revision.revision = item.published_revision AND revision.state = 'published'
        JOIN menu_categories category ON category.id = revision.category_id
          AND category.is_synthetic = 0 AND category.archived_at IS NULL
        JOIN menu_category_revisions category_revision ON category_revision.category_id = category.id
          AND category_revision.revision = category.published_revision
          AND category_revision.state = 'published' AND category_revision.active = 1
        LEFT JOIN menu_translations th ON th.item_id = item.id AND th.revision = revision.revision AND th.locale = 'th'
        LEFT JOIN menu_translations en ON en.item_id = item.id AND en.revision = revision.revision AND en.locale = 'en'
        WHERE item.is_synthetic = 0 AND item.archived_at IS NULL
        ORDER BY category_revision.sort_order, item.sort_order, item.id LIMIT 1050`).all<PublishedMenuItemRow>(),
      db.prepare(`SELECT asset.asset_id AS id,
          (SELECT translation.alt FROM media_translations translation WHERE translation.media_id = asset.asset_id AND translation.locale = 'th-TH' LIMIT 1) AS alt
        FROM media_asset_records asset
        WHERE asset.archived_at IS NULL AND asset.rights_state = 'approved'
          AND asset.owner_publication_status = 'approved'
          AND EXISTS (SELECT 1 FROM media_derivatives derivative WHERE derivative.media_id = asset.asset_id)
        ORDER BY asset.asset_id`).all<{ id: string; alt: string | null }>(),
    ]);
    const media = AdminMenuMediaResponseSchema.parse({ assets: mediaAssets.results });
    const response = ProtectedAdminMenuResponseSchema.parse({
      source: "protected_actual",
      mediaAssets: media.assets,
      categories: categories.results.map((row) => ({
        ...row,
        active: Boolean(row.active),
        name: row.thName || row.enName || row.slug,
        description: row.thDescription ?? "",
        translations: [
          { locale: "th-TH", name: row.thName ?? "", description: row.thDescription ?? "" },
          { locale: "en", name: row.enName ?? "", description: row.enDescription ?? "" },
        ],
      })),
      items: items.results.map((row) => ({
        ...row,
        available: Boolean(row.available), soldOut: Boolean(row.soldOut), synthetic: false,
        name: row.thName || row.enName || row.slug,
        description: row.thDescription,
        allergenNote: row.thAllergenNote,
        optionChoices: JSON.parse(row.optionChoicesJson) as unknown,
        translations: [
          { locale: "th-TH", name: row.thName, description: row.thDescription, allergenNote: row.thAllergenNote },
          { locale: "en", name: row.enName, description: row.enDescription, allergenNote: row.enAllergenNote },
        ],
      })),
      publishedItems: publishedItems.results.map((row) => ({ ...row, orderable: Boolean(row.orderable) })),
    });
    context.header("Cache-Control", "private, no-store");
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

menuAdminApi.get("/protected/menu/categories/:id/revisions", async (context) => {
  const actor = await authorize(context, "menu:read");
  if (actor instanceof Response) return actor;
  const id = context.req.param("id");
  try {
    const category = await context.env.DB!.prepare("SELECT id FROM menu_categories WHERE id = ? AND is_synthetic = 0")
      .bind(id).first<{ id: string }>();
    if (!category) return notFound(context);
    const rows = await context.env.DB!.prepare(`SELECT revision, sort_order AS sortOrder, state,
        created_at AS createdAt, published_at AS publishedAt
      FROM menu_category_revisions WHERE category_id = ? ORDER BY revision DESC`).bind(id).all();
    context.header("Cache-Control", "private, no-store");
    return context.json(AdminMenuCategoryRevisionsSchema.parse({ categoryId: id, revisions: rows.results }));
  } catch { return unavailable(context); }
});

menuAdminApi.post("/protected/menu/categories", async (context) => {
  const actor = await authorize(context, "menu:write", true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context);
  if (body instanceof Response) return body;
  const parsed = MenuCategoryDraftInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  const db = context.env.DB!;
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    if (await db.prepare("SELECT 1 FROM menu_categories WHERE slug = ?").bind(input.slug).first()) return conflict(context, "A menu category already uses this address.");
    await db.batch([
      db.prepare(`INSERT INTO menu_categories (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at)
        VALUES (?, ?, ?, 1, 'draft', 1, 0, ?, ?)`).bind(id, input.slug, input.sortOrder, now, now),
      db.prepare(`INSERT INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, author_id, created_at)
        SELECT ?, 1, ?, ?, 1, 'draft', ?, ? WHERE EXISTS (
          SELECT 1 FROM menu_categories WHERE id = ? AND revision = 1 AND is_synthetic = 0)`)
        .bind(id, input.slug, input.sortOrder, actor.user.id, now, id),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_category_translations
        (category_id, locale, revision, name, state, description)
        SELECT ?, ?, 1, ?, 'draft', ? WHERE EXISTS (SELECT 1 FROM menu_categories WHERE id = ? AND revision = 1 AND is_synthetic = 0)`)
        .bind(id, translation.locale, translation.name, translation.description, id)),
      audit(db, actor, "menu.category.created", "menu_category", id, context.get("requestId"), now, 1),
    ]);
    if (!(await confirmed(db, "menu_categories", id, 1, context.get("requestId"), "menu.category.created"))) return conflict(context, "The menu category could not be created.");
    context.header("Cache-Control", "private, no-store");
    return context.json({ id, revision: 1, state: "draft" }, 201);
  } catch {
    return await db.prepare("SELECT 1 FROM menu_categories WHERE slug = ?").bind(input.slug).first()
      ? conflict(context, "A menu category already uses this address.") : unavailable(context);
  }
});

menuAdminApi.patch("/protected/menu/categories/:id", async (context) => {
  const actor = await authorize(context, "menu:write", true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context);
  if (body instanceof Response) return body;
  const parsed = MenuCategoryEditInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { expectedRevision, ...input } = parsed.data;
  const id = context.req.param("id");
  const revision = expectedRevision + 1;
  const now = new Date().toISOString();
  const db = context.env.DB!;
  try {
    if (await db.prepare("SELECT 1 FROM menu_categories WHERE slug = ? AND id <> ?").bind(input.slug, id).first()) return conflict(context, "A menu category already uses this address.");
    await db.batch([
      db.prepare(`UPDATE menu_categories SET slug = ?, revision = ?, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND revision = ? AND archived_at IS NULL AND state <> 'archived'`)
        .bind(input.slug, revision, now, id, expectedRevision),
      db.prepare(`INSERT INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, author_id, created_at)
        SELECT id, ?, slug, ?, 1, 'draft', ?, ? FROM menu_categories WHERE id = ? AND is_synthetic = 0 AND revision = ?`)
        .bind(revision, input.sortOrder, actor.user.id, now, id, revision),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_category_translations
        (category_id, locale, revision, name, state, description)
        SELECT ?, ?, ?, ?, 'draft', ? WHERE EXISTS (SELECT 1 FROM menu_categories WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
        .bind(id, translation.locale, revision, translation.name, translation.description, id, revision)),
      audit(db, actor, "menu.category.draft.saved", "menu_category", id, context.get("requestId"), now, revision, id, revision),
    ]);
    if (!(await confirmed(db, "menu_categories", id, revision, context.get("requestId"), "menu.category.draft.saved"))) return conflict(context, "The category changed or was archived. Reload it before saving.");
    return context.json({ id, revision, state: "draft" });
  } catch { return conflict(context, "The category changed or its slug is already in use."); }
});

for (const [action, capability, from, to] of [
  ["review", "menu:review", "draft", "review"],
  ["approve", "menu:review", "review", "approved"],
  ["publish", "menu:publish", "approved", "published"],
] as const) {
  menuAdminApi.post(`/protected/menu/categories/:id/${action}`, async (context) => {
    const actor = await authorize(context, capability, true);
    if (actor instanceof Response) return actor;
    const body = await readInput(context);
    if (body instanceof Response) return body;
    const parsed = MenuCategoryWorkflowInputSchema.safeParse(body);
    if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
    const id = context.req.param("id");
    const { expectedRevision } = parsed.data;
    const now = new Date().toISOString();
    const db = context.env.DB!;
    try {
      const statements = [db.prepare(`UPDATE menu_category_revisions SET state = ?,
          ${to === "approved" ? "approved_at = ?" : to === "published" ? "published_at = ?" : "approved_at = approved_at"}
        WHERE category_id = ? AND revision = ? AND state = ?
          AND EXISTS (SELECT 1 FROM menu_categories WHERE id = ? AND is_synthetic = 0 AND revision = ? AND archived_at IS NULL)`)
        .bind(...(to === "review" ? [to, id, expectedRevision, from, id, expectedRevision] : [to, now, id, expectedRevision, from, id, expectedRevision]))];
      statements.push(auditAfterChange(db, actor, `menu.category.${action}`, "menu_category", id, context.get("requestId"), now, expectedRevision, id, expectedRevision));
      if (to === "published") {
        statements.push(db.prepare(`UPDATE menu_category_translations SET state = 'published'
          WHERE category_id = ? AND revision = ? AND state = 'draft'
            AND EXISTS (SELECT 1 FROM menu_categories WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
          .bind(id, expectedRevision, id, expectedRevision));
        statements.push(db.prepare(`UPDATE menu_categories SET
            slug = (SELECT slug FROM menu_category_revisions WHERE category_id = ? AND revision = ?),
            sort_order = (SELECT sort_order FROM menu_category_revisions WHERE category_id = ? AND revision = ?),
            active = 1, state = 'published', published_revision = ?, archived_at = NULL, updated_at = ?
          WHERE id = ? AND is_synthetic = 0 AND revision = ?
            AND EXISTS (SELECT 1 FROM menu_category_revisions WHERE category_id = ? AND revision = ? AND state = 'published')`)
          .bind(id, expectedRevision, id, expectedRevision, expectedRevision, now, id, expectedRevision, id, expectedRevision));
      }
      const results = await db.batch(statements);
      if (results[0]?.meta.changes !== 1 || !(await hasAudit(db, "menu_category", id, context.get("requestId"), `menu.category.${action}`))) {
        return conflict(context, "The current category revision cannot make that transition.");
      }
      return context.json({ id, revision: expectedRevision, state: to });
    } catch { return conflict(context, "The current category revision cannot make that transition."); }
  });
}

menuAdminApi.post("/protected/menu/categories/:id/archive", async (context) => {
  const actor = await authorize(context, "menu:archive", true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context);
  if (body instanceof Response) return body;
  const parsed = MenuCategoryWorkflowInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const id = context.req.param("id");
  const { expectedRevision } = parsed.data;
  const revision = expectedRevision + 1;
  const now = new Date().toISOString();
  const db = context.env.DB!;
  const activeItemsInCategory = `
    SELECT 1 FROM menu_items item
    WHERE item.is_synthetic = 0 AND item.archived_at IS NULL
      AND (item.category_id = ? OR EXISTS (
        SELECT 1 FROM menu_item_revisions published
        WHERE published.item_id = item.id AND published.revision = item.published_revision
          AND published.state = 'published' AND published.category_id = ?
      ))`;
  const activeItem = await db.prepare(activeItemsInCategory).bind(id, id).first();
  if (activeItem) return conflict(context, "Archive or move every active actual menu item before archiving this category.");
  try {
    const results = await db.batch([
      db.prepare(`UPDATE menu_categories SET revision = ?, state = 'archived', active = 0, published_revision = NULL, archived_at = ?, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND revision = ? AND archived_at IS NULL
          AND NOT EXISTS (${activeItemsInCategory})`)
        .bind(revision, now, now, id, expectedRevision, id, id),
      auditAfterChange(db, actor, "menu.category.archived", "menu_category", id, context.get("requestId"), now, revision, id, revision),
      db.prepare(`INSERT INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, author_id, created_at)
        SELECT id, ?, slug, sort_order, 0, 'archived', ?, ? FROM menu_categories WHERE id = ? AND is_synthetic = 0 AND revision = ?`)
        .bind(revision, actor.user.id, now, id, revision),
    ]);
    if (results[0]?.meta.changes !== 1 || !(await hasAudit(db, "menu_category", id, context.get("requestId"), "menu.category.archived"))) return conflict(context, "The category changed or still contains active menu items.");
    return context.json({ id, revision, state: "archived" });
  } catch { return conflict(context, "The category could not be archived."); }
});

menuAdminApi.get("/protected/menu/items/:id/revisions", async (context) => {
  const actor = await authorize(context, "menu:read");
  if (actor instanceof Response) return actor;
  const id = context.req.param("id");
  try {
    const item = await context.env.DB!.prepare("SELECT id FROM menu_items WHERE id = ? AND is_synthetic = 0")
      .bind(id).first<{ id: string }>();
    if (!item) return notFound(context);
    const rows = await context.env.DB!.prepare(`SELECT revision, state, price_satang AS priceSatang,
        preparation_station AS preparationStation, available, sold_out AS soldOut,
        created_at AS createdAt, published_at AS publishedAt
      FROM menu_item_revisions WHERE item_id = ? ORDER BY revision DESC`).bind(id).all<MenuRevisionRow>();
    context.header("Cache-Control", "private, no-store");
    return context.json(AdminMenuRevisionsSchema.parse({ itemId: id, revisions: rows.results.map((row) => ({
      ...row, available: Boolean(row.available), soldOut: Boolean(row.soldOut),
    })) }));
  } catch { return unavailable(context); }
});

menuAdminApi.post("/protected/menu/items", async (context) => {
  const actor = await authorize(context, "menu:write", true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context);
  if (body instanceof Response) return body;
  const parsed = MenuItemDraftInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  const priceSatang = toSatang(input.price);
  const db = context.env.DB!;
  try {
    if (!(await validCategory(db, input.categoryId))) return apiFailure(context, "INVALID_REQUEST", "Choose an active actual menu category.", 422);
    if (!(await validImage(db, input.imageId))) return apiFailure(context, "INVALID_REQUEST", "Choose an approved public image or leave the image unset.", 422);
    if (await db.prepare("SELECT 1 FROM menu_items WHERE slug = ? LIMIT 1").bind(input.slug).first()) return conflict(context, "A menu item already uses this address.");
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const results = await db.batch([
      db.prepare(`INSERT INTO menu_items
        (id, slug, category_id, price_satang, currency, available, sold_out, image_id, sort_order, revision, is_synthetic, created_at, updated_at)
        SELECT ?, ?, ?, ?, 'THB', ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM menu_items WHERE category_id = ? AND is_synthetic = 0), 0, 0, ?, ?
        WHERE EXISTS (${activeActualCategory})`)
        .bind(id, input.slug, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, input.categoryId, now, now, input.categoryId),
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json, state, author_id, created_at)
        SELECT ?, 1, ?, ?, 'THB', ?, ?, ?, ?, ?, 'draft', ?, ? WHERE EXISTS (
          SELECT 1 FROM menu_items WHERE id = ? AND is_synthetic = 0 AND revision = 0)`)
        .bind(id, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, input.preparationStation,
          JSON.stringify(input.optionChoices), actor.user.id, now, id),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_translations
        (item_id, revision, locale, name, description, allergen_note, state)
        SELECT ?, 1, ?, ?, ?, ?, 'draft' WHERE EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND is_synthetic = 0 AND revision = 0)`)
        .bind(id, translation.locale, translation.name, translation.description, translation.allergenNote, id)),
      db.prepare("UPDATE menu_items SET revision = 1 WHERE id = ? AND is_synthetic = 0 AND revision = 0").bind(id),
      auditAfterChange(db, actor, "menu.item.created", "menu_item", id, context.get("requestId"), now, 1, id, 1),
    ]);
    if (results[0]?.meta.changes !== 1 || !(await confirmed(db, "menu_items", id, 1, context.get("requestId"), "menu.item.created"))) {
      return conflict(context, "The category changed or the menu item could not be created.");
    }
    context.header("Cache-Control", "private, no-store");
    return context.json({ id, revision: 1, state: "draft" }, 201);
  } catch { return unavailable(context); }
});

menuAdminApi.patch("/protected/menu/items/:id", async (context) => {
  const actor = await authorize(context, "menu:write", true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context);
  if (body instanceof Response) return body;
  const parsed = MenuItemEditInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { expectedRevision, ...input } = parsed.data;
  const id = context.req.param("id");
  const revision = expectedRevision + 1;
  const priceSatang = toSatang(input.price);
  const now = new Date().toISOString();
  const db = context.env.DB!;
  if (!(await validCategory(db, input.categoryId))) return apiFailure(context, "INVALID_REQUEST", "Choose an active actual menu category.", 422);
  if (!(await validImage(db, input.imageId))) return apiFailure(context, "INVALID_REQUEST", "Choose an approved public image or leave the image unset.", 422);
  try {
    const results = await db.batch([
      db.prepare(`UPDATE menu_items SET category_id = ?, price_satang = ?, currency = 'THB', available = ?, sold_out = ?,
          image_id = ?, revision = ?, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND revision = ? AND archived_at IS NULL
          AND EXISTS (${activeActualCategory})`)
        .bind(input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, revision, now, id, expectedRevision, input.categoryId),
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json, state, author_id, created_at)
        SELECT ?, ?, ?, ?, 'THB', ?, ?, ?, ?, ?, 'draft', ?, ? WHERE EXISTS (
          SELECT 1 FROM menu_items WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
        .bind(id, revision, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, input.preparationStation,
          JSON.stringify(input.optionChoices), actor.user.id, now, id, revision),
      ...input.translations.map((translation) => db.prepare(`INSERT INTO menu_translations
        (item_id, revision, locale, name, description, allergen_note, state)
        SELECT ?, ?, ?, ?, ?, ?, 'draft' WHERE EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
        .bind(id, revision, translation.locale, translation.name, translation.description, translation.allergenNote, id, revision)),
      audit(db, actor, "menu.item.draft.updated", "menu_item", id, context.get("requestId"), now, revision, id, revision),
    ]);
    if (results[0]?.meta.changes !== 1 || !(await confirmed(db, "menu_items", id, revision, context.get("requestId"), "menu.item.draft.updated"))) {
      return conflict(context, "The menu item or category changed. Reload before editing.");
    }
    return context.json({ id, revision, state: "draft" });
  } catch { return conflict(context, "The menu item changed or could not be saved."); }
});

for (const [action, from, to, capability] of [
  ["review", "draft", "review", "menu:review"],
  ["approve", "review", "approved", "menu:review"],
  ["publish", "approved", "published", "menu:publish"],
] as const) {
  menuAdminApi.post(`/protected/menu/items/:id/${action}`, async (context) => {
    const actor = await authorize(context, capability, true);
    if (actor instanceof Response) return actor;
    const body = await readInput(context);
    if (body instanceof Response) return body;
    const parsed = MenuWorkflowInputSchema.safeParse(body);
    if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
    const id = context.req.param("id");
    const { expectedRevision } = parsed.data;
    const now = new Date().toISOString();
    const db = context.env.DB!;
    try {
      const statements = [db.prepare(`UPDATE menu_item_revisions SET state = ?,
          ${to === "approved" ? "approved_at = ?" : to === "published" ? "published_at = ?" : "approved_at = approved_at"}
        WHERE item_id = ? AND revision = ? AND state = ?
          AND EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND is_synthetic = 0 AND revision = ? AND archived_at IS NULL)`)
        .bind(...(to === "review" ? [to, id, expectedRevision, from, id, expectedRevision] : [to, now, id, expectedRevision, from, id, expectedRevision]))];
      statements.push(auditAfterChange(db, actor, `menu.item.${action}`, "menu_item", id, context.get("requestId"), now, expectedRevision, id, expectedRevision));
      statements.push(db.prepare(`UPDATE menu_translations SET state = ? WHERE item_id = ? AND revision = ? AND state = ?
        AND EXISTS (SELECT 1 FROM menu_items item JOIN menu_item_revisions current
          ON current.item_id = item.id AND current.revision = item.revision
          WHERE item.id = ? AND item.is_synthetic = 0 AND item.revision = ? AND current.state = ?)`)
        .bind(to, id, expectedRevision, from, id, expectedRevision, to));
      if (to === "published") statements.push(db.prepare(`UPDATE menu_items SET published_revision = ?, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND revision = ? AND archived_at IS NULL
          AND EXISTS (SELECT 1 FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published')`)
        .bind(expectedRevision, now, id, expectedRevision, id, expectedRevision));
      const results = await db.batch(statements);
      if (results[0]?.meta.changes !== 1 || !(await hasAudit(db, "menu_item", id, context.get("requestId"), `menu.item.${action}`))) {
        return conflict(context, "The current menu revision cannot make that transition.");
      }
      return context.json({ id, revision: expectedRevision, state: to });
    } catch { return conflict(context, "The current menu revision cannot make that transition."); }
  });
}

menuAdminApi.post("/protected/menu/items/:id/archive", async (context) => {
  const actor = await authorize(context, "menu:archive", true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context);
  if (body instanceof Response) return body;
  const parsed = MenuWorkflowInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const id = context.req.param("id");
  const { expectedRevision } = parsed.data;
  const revision = expectedRevision + 1;
  const now = new Date().toISOString();
  const db = context.env.DB!;
  try {
    const results = await db.batch([
      db.prepare(`UPDATE menu_items SET revision = ?, archived_at = ?, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND revision = ? AND archived_at IS NULL`)
        .bind(revision, now, now, id, expectedRevision),
      auditAfterChange(db, actor, "menu.item.archived", "menu_item", id, context.get("requestId"), now, revision, id, revision),
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json, state, author_id, created_at)
        SELECT item.id, ?, source.category_id, source.price_satang, source.currency, source.available, source.sold_out,
          source.image_id, source.preparation_station, source.option_choices_json, 'archived', ?, ?
        FROM menu_items item JOIN menu_item_revisions source ON source.item_id = item.id AND source.revision = ?
        WHERE item.id = ? AND item.is_synthetic = 0 AND item.revision = ?`)
        .bind(revision, actor.user.id, now, expectedRevision, id, revision),
      db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, description, allergen_note, state)
        SELECT item_id, ?, locale, name, description, allergen_note, 'archived' FROM menu_translations
        WHERE item_id = ? AND revision = ? AND EXISTS (
          SELECT 1 FROM menu_items WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
        .bind(revision, id, expectedRevision, id, revision),
    ]);
    if (results[0]?.meta.changes !== 1 || !(await hasAudit(db, "menu_item", id, context.get("requestId"), "menu.item.archived"))) return conflict(context, "The menu item changed. Reload it before archiving.");
    return context.json({ id, revision, state: "archived" });
  } catch { return conflict(context, "The menu item could not be archived."); }
});

menuAdminApi.post("/protected/menu/items/:id/rollback", async (context) => {
  const actor = await authorize(context, "menu:publish", true);
  if (actor instanceof Response) return actor;
  const body = await readInput(context);
  if (body instanceof Response) return body;
  const parsed = MenuRollbackInputSchema.safeParse(body);
  if (!parsed.success) return invalid(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { expectedRevision, targetRevision } = parsed.data;
  const id = context.req.param("id");
  if (targetRevision === expectedRevision) return apiFailure(context, "INVALID_REQUEST", "Choose a previous published revision.", 422);
  const revision = expectedRevision + 1;
  const now = new Date().toISOString();
  const db = context.env.DB!;
  try {
    const results = await db.batch([
      db.prepare(`INSERT INTO menu_item_revisions
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json,
          state, author_id, created_at, approved_at, published_at)
        SELECT source.item_id, ?, source.category_id, source.price_satang, source.currency, source.available, source.sold_out,
          source.image_id, source.preparation_station, source.option_choices_json, 'published', ?, ?, ?, ?
        FROM menu_item_revisions source JOIN menu_items item ON item.id = source.item_id AND item.is_synthetic = 0
        WHERE source.item_id = ? AND source.revision = ? AND source.state = 'published' AND item.revision = ? AND item.archived_at IS NULL
          AND EXISTS (
            SELECT 1 FROM menu_categories category
            JOIN menu_category_revisions published ON published.category_id = category.id
              AND published.revision = category.published_revision AND published.state = 'published' AND published.active = 1
            WHERE category.id = source.category_id AND category.is_synthetic = 0
              AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
          )`)
        .bind(revision, actor.user.id, now, now, now, id, targetRevision, expectedRevision),
      db.prepare(`INSERT INTO menu_translations (item_id, revision, locale, name, description, allergen_note, state)
        SELECT source.item_id, ?, source.locale, source.name, source.description, source.allergen_note, 'published'
        FROM menu_translations source JOIN menu_items item ON item.id = source.item_id AND item.is_synthetic = 0
        WHERE source.item_id = ? AND source.revision = ? AND source.state = 'published' AND item.revision = ?
          AND EXISTS (
            SELECT 1 FROM menu_item_revisions restored
            WHERE restored.item_id = item.id AND restored.revision = ? AND restored.state = 'published'
          )`)
        .bind(revision, id, targetRevision, expectedRevision, revision),
      db.prepare(`UPDATE menu_items SET
          category_id = (SELECT category_id FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
          price_satang = (SELECT price_satang FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
          currency = 'THB',
          available = (SELECT available FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
          sold_out = (SELECT sold_out FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
          image_id = (SELECT image_id FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published'),
          revision = ?, published_revision = ?, archived_at = NULL, updated_at = ?
        WHERE id = ? AND is_synthetic = 0 AND revision = ? AND EXISTS (
          SELECT 1 FROM menu_item_revisions WHERE item_id = ? AND revision = ? AND state = 'published')`)
        .bind(id, revision, id, revision, id, revision, id, revision, id, revision, revision, revision, now, id, expectedRevision, id, revision),
      auditAfterChange(db, actor, "menu.item.rollback", "menu_item", id, context.get("requestId"), now, revision, id, revision),
    ]);
    if (results[0]?.meta.changes !== 1 || results[2]?.meta.changes !== 1
      || !(await hasAudit(db, "menu_item", id, context.get("requestId"), "menu.item.rollback"))) {
      return conflict(context, "The selected revision is unavailable, its category is no longer published, or the item changed.");
    }
    return context.json({ id, revision, state: "published", restoredRevision: targetRevision });
  } catch { return conflict(context, "The selected revision is unavailable or the item changed."); }
});

async function authorize(context: RequestContext, capability: string, mutation = false): Promise<Actor | Response> {
  return getProtectedActor(context, String(context.env.PROTECTED_CMS_ENABLED) === "true", capability, mutation, "configuration");
}

async function readInput(context: RequestContext) {
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) return apiFailure(context, "INVALID_REQUEST", "A JSON request body is required.", 400);
  const result = await readBoundedJsonBody(context.req.raw, 256 * 1024);
  if (result.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The menu request is too large.", 413);
  if (result.kind === "invalid") return apiFailure(context, "INVALID_REQUEST", "The menu request is invalid.", 400);
  return result.value;
}

const activeActualCategory = `SELECT 1 FROM menu_categories WHERE id = ? AND is_synthetic = 0
  AND active = 1 AND state = 'published' AND published_revision IS NOT NULL AND archived_at IS NULL`;

async function validCategory(db: D1Database, id: string) {
  return Boolean(await db.prepare(activeActualCategory).bind(id).first());
}

async function validImage(db: D1Database, id: string | null) {
  if (!id) return true;
  return Boolean(await db.prepare(`SELECT 1 FROM media_asset_records WHERE asset_id = ? AND archived_at IS NULL
    AND rights_state = 'approved' AND owner_publication_status = 'approved'
    AND EXISTS (SELECT 1 FROM media_derivatives WHERE media_id = asset_id) LIMIT 1`).bind(id).first());
}

function toSatang(price: string) {
  const [baht, fraction = ""] = price.split(".");
  return Number(baht) * 100 + Number(fraction.padEnd(2, "0"));
}

function audit(db: D1Database, actor: Actor, action: string, entityType: string, entityId: string,
  requestId: string, now: string, revision: number, guardId?: string, guardRevision?: number) {
  const values = [crypto.randomUUID(), actor.user.id, action, entityType, entityId, requestId, now, JSON.stringify({ revision })];
  if (guardId && guardRevision !== undefined) return db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (
      SELECT 1 FROM ${entityType === "menu_item" ? "menu_items" : "menu_categories"}
      WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
    .bind(...values, guardId, guardRevision);
  return db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values);
}

function auditAfterChange(db: D1Database, actor: Actor, action: string, entityType: "menu_item" | "menu_category", entityId: string,
  requestId: string, now: string, revision: number, guardId: string, guardRevision: number) {
  const table = entityType === "menu_item" ? "menu_items" : "menu_categories";
  return db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1 AND EXISTS (
      SELECT 1 FROM ${table} WHERE id = ? AND is_synthetic = 0 AND revision = ?)`)
    .bind(crypto.randomUUID(), actor.user.id, action, entityType, entityId, requestId, now, JSON.stringify({ revision }), guardId, guardRevision);
}

async function confirmed(db: D1Database, table: "menu_items" | "menu_categories", id: string, revision: number, requestId: string, action: string) {
  const [record, event] = await Promise.all([
    db.prepare(`SELECT id FROM ${table} WHERE id = ? AND is_synthetic = 0 AND revision = ?`).bind(id, revision).first(),
    db.prepare("SELECT 1 FROM audit_events WHERE entity_id = ? AND request_id = ? AND action = ? LIMIT 1").bind(id, requestId, action).first(),
  ]);
  return Boolean(record && event);
}

async function hasAudit(db: D1Database, entityType: string, id: string, requestId: string, action: string) {
  return Boolean(await db.prepare(`SELECT 1 FROM audit_events WHERE entity_type = ? AND entity_id = ? AND request_id = ? AND action = ? LIMIT 1`)
    .bind(entityType, id, requestId, action).first());
}

function invalid(context: RequestContext, issues: [string, string][]) {
  return apiFailure(context, "INVALID_REQUEST", "Check the highlighted menu fields.", 422,
    Object.fromEntries(issues.map(([field, message]) => [field, [message]])));
}

function notFound(context: RequestContext) {
  return apiFailure(context, "NOT_FOUND", "The requested menu record was not found.", 404);
}

function conflict(context: RequestContext, message: string) {
  return apiFailure(context, "CONFLICT", message, 409);
}

function unavailable(context: RequestContext) {
  console.error(JSON.stringify({ level: "error", code: "MENU_DATA_UNAVAILABLE", requestId: context.get("requestId") }));
  return apiFailure(context, "SERVICE_UNAVAILABLE", "The menu management data is temporarily unavailable.", 503);
}

type MenuCategoryRow = {
  id: string; slug: string; revision: number; publishedRevision: number | null; sortOrder: number;
  active: number; state: "draft" | "review" | "approved" | "published" | "archived";
  thName: string | null; thDescription: string | null; enName: string | null; enDescription: string | null;
};
type MenuItemRow = {
  id: string; slug: string; categoryId: string; categoryName: string; priceSatang: number;
  preparationStation: "food" | "beverage" | null; available: number; soldOut: number; imageId: string | null;
  revision: number; publishedRevision: number | null; state: "draft" | "review" | "approved" | "published" | "archived" | "unpublished";
  thName: string; thDescription: string; thAllergenNote: string | null; optionChoicesJson: string;
  enName: string; enDescription: string; enAllergenNote: string | null;
};
type PublishedMenuItemRow = { id: string; name: string; priceSatang: number; orderable: number };
type MenuRevisionRow = {
  revision: number; state: "draft" | "review" | "approved" | "published" | "archived";
  priceSatang: number; preparationStation: "food" | "beverage" | null;
  available: number; soldOut: number; createdAt: string; publishedAt: string | null;
};
