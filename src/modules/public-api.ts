import { Hono, type Context } from "hono";
import {
  ApiErrorSchema,
  ApiLocaleSchema,
  MenuOptionChoicesSchema,
  PublicExperiencesResponseSchema,
  PublicMenuQuerySchema,
  PublicMenuResponseSchema,
  PublicPageSchema,
  PublicWebsiteNavigationSchema,
  WebsiteNavigationSettingsSchema,
  type PublicPage,
} from "../../packages/contracts/src";
import { resolveGuestTable } from "./guest-ordering";
import { publicContentServingAuthorized } from "../runtime/environment-policy";
import { stagingWebsiteReadAuthorized, stagingWebsiteMediaScope } from "../runtime/staging-website-preview";

type PublicApiEnv = { Bindings: Env; Variables: { requestId: string } };
type MenuRow = {
  id: string;
  slug: string;
  categoryId: string;
  name: string;
  description: string;
  allergenNote: string | null;
  priceSatang: number;
  optionChoicesJson: string;
  currency: "THB";
  orderable: number;
  available: number;
  soldOut: number;
  imageId: string | null;
  synthetic: number;
  revision: number;
};
type CategoryRow = { id: string; slug: string; name: string; description: string; sortOrder: number; synthetic: number };
type PageRow = {
  slug: string;
  revision: number;
  title: string;
  contentJson: string;
  seoJson: string;
  synthetic: number;
};

export const publicApi = new Hono<PublicApiEnv>();
publicApi.post("/tables/:locator/resolve", resolveGuestTable);

publicApi.get("/site-navigation", async (context) => {
  const locale = context.req.query("locale");
  if (locale !== "th" && locale !== "en") return failure(context, "INVALID_REQUEST", "Choose Thai or English.", 400);
  if (!context.env.DB) return unavailable(context);
  try {
    const synthetic = Number(context.env.APP_ENV === "development");
    const row = await context.env.DB.prepare(`SELECT revision.revision, revision.value_json AS valueJson,
        author.is_synthetic AS synthetic
      FROM settings_revisions revision JOIN users author ON author.id = revision.author_id
      WHERE revision.setting_key = 'website_navigation' AND revision.state = 'published' AND author.is_synthetic = ?
      ORDER BY revision.revision DESC LIMIT 1`).bind(synthetic).first<{ revision: number; valueJson: string; synthetic: number }>();
    if (!row) return failure(context, "NOT_FOUND", "Published site navigation was not found.", 404);
    const settings = WebsiteNavigationSettingsSchema.parse(JSON.parse(row.valueJson));
    const links = settings.links;
    const response = PublicWebsiteNavigationSchema.parse({
      revision: row.revision,
      locale,
      headerLinks: links.filter((link) => link.inHeader).map((link) => ({ path: link.path, label: locale === "th" ? link.labelTh : link.labelEn })),
      footerLinks: links.filter((link) => link.inFooter).map((link) => ({ path: link.path, label: locale === "th" ? link.labelTh : link.labelEn })),
      synthetic: row.synthetic === 1,
    });
    context.header("Cache-Control", response.synthetic ? "no-store" : publicCache);
    return context.json(response);
  } catch { return unavailable(context); }
});

publicApi.get("/pages/:slug", async (context) => {
  const slug = context.req.param("slug");
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return failure(context, "INVALID_REQUEST", "The page address is invalid.", 400, { slug: ["Use lowercase letters, numbers, and hyphens."] });
  const localeResult = ApiLocaleSchema.safeParse(context.req.query("locale") ?? "th-TH");
  if (!localeResult.success) return failure(context, "INVALID_REQUEST", "The requested language is not available.", 400, { locale: ["Choose th-TH or en."] });
  if (!context.env.DB) return unavailable(context);

  try {
    const locale = storageLocale(localeResult.data);
    const row = protectedCmsEnabled(context)
      ? await context.env.DB.prepare(`
      SELECT route.public_slug AS slug, r.revision, r.title, r.content_json AS contentJson,
             r.seo_json AS seoJson, r.is_synthetic AS synthetic
      FROM protected_page_routes route
      JOIN pages p ON p.id = route.page_id AND p.is_synthetic = 0
      JOIN page_publications publication ON publication.page_id = p.id AND publication.locale = ?
      JOIN content_page_revisions r ON r.id = publication.revision_id AND r.page_id = p.id AND r.is_synthetic = 0
      WHERE route.public_slug = ? AND p.kind = 'page' AND p.archived_at IS NULL
        AND r.locale = publication.locale AND r.state = 'published'
        ${stagingWebsiteReadAuthorized(context.env) ? "AND r.approval_state = 'approved'" : ''}
      LIMIT 1
    `).bind(locale, slug).first<PageRow>()
      : await context.env.DB.prepare(`
      SELECT p.slug, r.revision, r.title, r.content_json AS contentJson,
             r.seo_json AS seoJson, r.is_synthetic AS synthetic
      FROM pages p
      JOIN page_publications publication ON publication.page_id = p.id AND publication.locale = ?
      JOIN content_page_revisions r ON r.id = publication.revision_id AND r.page_id = p.id
      WHERE p.slug = ? AND p.kind = 'page' AND p.archived_at IS NULL
        AND r.locale = publication.locale AND r.state = 'published'
        AND p.is_synthetic = 1 AND r.is_synthetic = 1 AND ? = 1
      LIMIT 1
    `).bind(locale, slug, Number(context.env.APP_ENV === "development")).first<PageRow>();

    if (!row) return failure(context, "NOT_FOUND", "The published page was not found.", 404);
    const page = parsePage(row, localeResult.data);
    if (!page) return unavailable(context);
    const blocks = await filterPublicBlocks(context.env.DB, [page.blocks], context.env.APP_ENV === "development", stagingWebsiteReadAuthorized(context.env));
    const response = PublicPageSchema.parse({ ...page, blocks: blocks[0] });
    context.header("Cache-Control", response.synthetic ? "no-store" : publicCache);
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

publicApi.get("/experiences", async (context) => {
  const localeResult = ApiLocaleSchema.safeParse(context.req.query("locale") ?? "th-TH");
  if (!localeResult.success) return failure(context, "INVALID_REQUEST", "The requested language is not available.", 400, { locale: ["Choose th-TH or en."] });
  if (!context.env.DB) return unavailable(context);

  try {
    const locale = storageLocale(localeResult.data);
    const result = protectedCmsEnabled(context)
      ? await context.env.DB.prepare(`
      SELECT route.public_slug AS slug, r.revision, r.title, r.content_json AS contentJson,
             r.seo_json AS seoJson, r.is_synthetic AS synthetic
      FROM protected_page_routes route
      JOIN pages p ON p.id = route.page_id AND p.is_synthetic = 0
      JOIN page_publications publication ON publication.page_id = p.id AND publication.locale = ?
      JOIN content_page_revisions r ON r.id = publication.revision_id AND r.page_id = p.id AND r.is_synthetic = 0
      WHERE p.kind = 'experience' AND p.archived_at IS NULL
        AND r.locale = publication.locale AND r.state = 'published'
        ${stagingWebsiteReadAuthorized(context.env) ? "AND r.approval_state = 'approved'" : ''}
      ORDER BY route.public_slug LIMIT 20
    `).bind(locale).all<PageRow>()
      : await context.env.DB.prepare(`
      SELECT p.slug, r.revision, r.title, r.content_json AS contentJson,
             r.seo_json AS seoJson, r.is_synthetic AS synthetic
      FROM pages p
      JOIN page_publications publication ON publication.page_id = p.id AND publication.locale = ?
      JOIN content_page_revisions r ON r.id = publication.revision_id AND r.page_id = p.id
      WHERE p.kind = 'experience' AND p.archived_at IS NULL
        AND r.locale = publication.locale AND r.state = 'published'
        AND p.is_synthetic = 1 AND r.is_synthetic = 1 AND ? = 1
      ORDER BY p.slug LIMIT 20
    `).bind(locale, Number(context.env.APP_ENV === "development")).all<PageRow>();
    const pages = result.results.map((row) => parsePage(row, localeResult.data));
    if (pages.some((page) => page === null)) return unavailable(context);
    const concretePages = pages as PublicPage[];
    const blocks = await filterPublicBlocks(context.env.DB, concretePages.map((page) => page.blocks), context.env.APP_ENV === "development", stagingWebsiteReadAuthorized(context.env));
    const response = PublicExperiencesResponseSchema.parse({
      locale: localeResult.data,
      items: concretePages.map((page, index) => ({ ...page, blocks: blocks[index] })),
    });
    context.header("Cache-Control", response.items.some((page) => page.synthetic) ? "no-store" : publicCache);
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

publicApi.get("/menu", async (context) => {
  const parsed = PublicMenuQuerySchema.safeParse(context.req.query());
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "query", [issue.message]]));
    return failure(context, "INVALID_REQUEST", "The menu request is invalid.", 400, fieldErrors);
  }
  if (!context.env.DB) return unavailable(context);

  const { locale, q, category, limit, offset } = parsed.data;
  const includeSynthetic = context.env.APP_ENV === "development";
  const preview = stagingWebsiteReadAuthorized(context.env);
  const storage = locale;
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;

  try {
    const categoryRows = await context.env.DB.prepare(`
      SELECT c.id, category_revision.slug, translation.name, translation.description,
             category_revision.sort_order AS sortOrder, c.is_synthetic AS synthetic
      FROM menu_categories c
      JOIN menu_category_revisions category_revision ON category_revision.category_id = c.id
        AND category_revision.revision = c.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
      JOIN menu_category_translations translation
        ON translation.category_id = c.id AND translation.locale = ?
       AND translation.revision = c.published_revision AND translation.state = 'published'
      WHERE c.active = 1 AND c.state = 'published' AND c.archived_at IS NULL AND (c.is_synthetic = 0 OR ? = 1)
      ORDER BY category_revision.sort_order, c.id
    `).bind(storage, Number(includeSynthetic)).all<CategoryRow>();
    const categories = categoryRows.results;
    if (category && !categories.some((item) => item.slug === category)) {
      return failure(context, "NOT_FOUND", "The requested menu category was not found.", 404);
    }

    const filter = `
      c.active = 1 AND c.state = 'published' AND c.archived_at IS NULL AND c.published_revision IS NOT NULL
      AND translation.state = 'published'
      AND (item.is_synthetic = 0 OR ? = 1)
      ${preview ? 'AND c.is_synthetic = 0' : ''}
      AND (? IS NULL OR category_revision.slug = ?)
      AND (? = '' OR translation.name LIKE ? ESCAPE '\\' OR translation.description LIKE ? ESCAPE '\\')
      AND revision.state = 'published'
    `;
    const bindFilter = [Number(includeSynthetic), category ?? null, category ?? null, q, like, like] as const;
    const totalRow = await context.env.DB.prepare(`
      SELECT COUNT(*) AS total
      FROM menu_items item
      JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = item.published_revision
      JOIN menu_categories c ON c.id = revision.category_id
      JOIN menu_category_revisions category_revision ON category_revision.category_id = c.id AND category_revision.revision = c.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
      JOIN menu_translations translation ON translation.item_id = item.id AND translation.revision = revision.revision AND translation.locale = ?
      WHERE item.archived_at IS NULL AND ${filter}
    `).bind(storage, ...bindFilter).first<{ total: number }>();
    const result = await context.env.DB.prepare(`
      SELECT item.id, item.slug, revision.category_id AS categoryId,
             translation.name, translation.description, translation.allergen_note AS allergenNote,
             revision.price_satang AS priceSatang, revision.option_choices_json AS optionChoicesJson, revision.currency,
             CASE WHEN revision.available = 1 AND COALESCE(station_control.is_paused, 0) = 1
               THEN 0 ELSE revision.available END AS available,
             CASE WHEN revision.sold_out = 1 OR COALESCE(item_availability.is_sold_out, 0) = 1
               THEN 1 ELSE 0 END AS soldOut,
             CASE WHEN revision.preparation_station IN ('food', 'beverage') THEN 1 ELSE 0 END AS orderable,
             CASE WHEN media.asset_id IS NOT NULL AND ? = 1
               THEN COALESCE((SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = revision.image_id), revision.image_id)
               ELSE NULL END AS imageId,
             item.is_synthetic AS synthetic, revision.revision
      FROM menu_items item
      JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = item.published_revision
      JOIN menu_categories c ON c.id = revision.category_id
      JOIN menu_category_revisions category_revision ON category_revision.category_id = c.id AND category_revision.revision = c.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
      JOIN menu_translations translation ON translation.item_id = item.id AND translation.revision = revision.revision AND translation.locale = ?
      LEFT JOIN preparation_station_controls station_control ON station_control.station = revision.preparation_station
        AND station_control.is_synthetic = item.is_synthetic
      LEFT JOIN preparation_item_availability item_availability ON item_availability.menu_item_id = item.id
        AND item_availability.station = revision.preparation_station AND item_availability.is_synthetic = item.is_synthetic
      LEFT JOIN media_asset_records media ON media.asset_id = COALESCE(
        (SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = revision.image_id), revision.image_id)
        AND media.rights_state = 'approved' AND media.archived_at IS NULL
        AND ((media.local_development_approved = 1 AND ? = 1) OR media.owner_publication_status = 'approved')
        ${preview ? stagingWebsiteMediaScope("media") : ''}
      WHERE item.archived_at IS NULL AND ${filter}
      ORDER BY category_revision.sort_order, item.sort_order, item.id
      LIMIT ? OFFSET ?
    `).bind(Number(preview || context.env.MEDIA_PUBLISHING_ENABLED === "true"), storage, Number(includeSynthetic), ...bindFilter, limit, offset).all<MenuRow>();

    const response = PublicMenuResponseSchema.parse({
      locale,
      categories: categories.map(({ id, slug, name, description, sortOrder }) => ({ id, slug, name, description, sortOrder })),
      items: result.results.map((item) => ({
        ...item,
        optionChoices: MenuOptionChoicesSchema.parse(JSON.parse(item.optionChoicesJson)).map((choice) => ({
          id: choice.id, name: locale === "th-TH" ? choice.nameTh : choice.nameEn, addPriceSatang: choice.addPriceSatang,
        })),
        available: Boolean(item.available),
        soldOut: Boolean(item.soldOut),
        orderable: !preview && Boolean(item.orderable),
        synthetic: Boolean(item.synthetic),
      })),
      pagination: {
        offset,
        limit,
        total: totalRow?.total ?? 0,
        hasMore: offset + result.results.length < (totalRow?.total ?? 0),
      },
      syntheticContent: categories.some((item) => Boolean(item.synthetic)) || result.results.some((item) => Boolean(item.synthetic)),
    });
    context.header("Cache-Control", response.syntheticContent ? "no-store" : publicCache);
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

const publicCache = "public, max-age=60, s-maxage=300, stale-while-revalidate=600";

function storageLocale(locale: "th-TH" | "en"): "th" | "en" {
  return locale === "th-TH" ? "th" : "en";
}

function parsePage(row: PageRow, locale: "th-TH" | "en"): PublicPage | null {
  try {
    const seo = JSON.parse(row.seoJson) as { description?: unknown };
    return PublicPageSchema.parse({
      slug: row.slug,
      locale,
      revision: row.revision,
      title: row.title,
      description: typeof seo.description === "string" ? seo.description : null,
      blocks: JSON.parse(row.contentJson) as unknown,
      synthetic: Boolean(row.synthetic),
    });
  } catch {
    return null;
  }
}

async function filterPublicBlocks(
  db: D1Database,
  groups: PublicPage["blocks"][],
  includeSynthetic: boolean,
  preview = false,
): Promise<PublicPage["blocks"][]> {
  const assetIds = [...new Set(groups.flatMap((blocks) => blocks.flatMap((block) =>
    block.type === "image" ? [block.assetId] : block.type === "gallery" ? block.assetIds : [],
  )))];
  const replacementIds = new Map<string, string>();
  if (assetIds.length) {
    const placeholders = assetIds.map(() => "?").join(",");
    const replacements = await db.prepare(`SELECT old_media_id AS oldId, new_media_id AS newId
      FROM media_replacement_projection WHERE old_media_id IN (${placeholders})`).bind(...assetIds).all<{ oldId: string; newId: string }>();
    replacements.results.forEach(({ oldId, newId }) => replacementIds.set(oldId, newId));
  }
  const resolvedAssetIds = [...new Set(assetIds.map((id) => replacementIds.get(id) ?? id))];
  const itemIds = [...new Set(groups.flatMap((blocks) => blocks.flatMap((block) =>
    block.type === "menu-highlights" ? block.itemIds : [],
  )))];
  const mediaIds = new Set<string>();
  if (resolvedAssetIds.length) {
    const placeholders = resolvedAssetIds.map(() => "?").join(",");
    const rows = await db.prepare(`
      SELECT asset_id FROM media_asset_records asset
      WHERE asset_id IN (${placeholders}) AND rights_state = 'approved'
        AND archived_at IS NULL
        AND ((local_development_approved = 1 AND ? = 1) OR owner_publication_status = 'approved')
        ${preview ? stagingWebsiteMediaScope() : ''}
    `).bind(...resolvedAssetIds, Number(includeSynthetic)).all<{ asset_id: string }>();
    rows.results.forEach((row) => mediaIds.add(row.asset_id));
  }
  const menuIds = new Set<string>();
  if (itemIds.length) {
    const placeholders = itemIds.map(() => "?").join(",");
    const rows = await db.prepare(`
      SELECT item.id FROM menu_items item
      JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = item.published_revision AND revision.state = 'published'
      WHERE item.id IN (${placeholders}) AND item.archived_at IS NULL AND (item.is_synthetic = 0 OR ? = 1)
    `).bind(...itemIds, Number(includeSynthetic)).all<{ id: string }>();
    rows.results.forEach((row) => menuIds.add(row.id));
  }
  return groups.map((blocks) => {
    const visible: PublicPage["blocks"] = [];
    for (const block of blocks) {
      if (block.type === "image") {
        const assetId = replacementIds.get(block.assetId) ?? block.assetId;
        if (mediaIds.has(assetId)) visible.push({ ...block, assetId });
      } else if (block.type === "gallery") {
        const allowed = block.assetIds.map((id) => replacementIds.get(id) ?? id).filter((id) => mediaIds.has(id));
        if (allowed.length) visible.push({ ...block, assetIds: allowed });
      } else if (block.type === "menu-highlights") {
        const allowed = block.itemIds.filter((id) => menuIds.has(id));
        if (allowed.length) visible.push({ ...block, itemIds: allowed });
      } else {
        visible.push(block);
      }
    }
    return visible;
  });
}

function failure(
  context: Context<PublicApiEnv>,
  code: string,
  message: string,
  status: 400 | 404 | 503,
  fieldErrors?: Record<string, string[]>,
) {
  const payload = ApiErrorSchema.parse({ code, message, requestId: context.get("requestId"), fieldErrors });
  return context.json(payload, status, { "Cache-Control": "no-store" });
}

function unavailable(context: Context<PublicApiEnv>) {
  console.error(JSON.stringify({ level: "error", code: "PUBLIC_CONTENT_UNAVAILABLE", requestId: context.get("requestId") }));
  return failure(context, "SERVICE_UNAVAILABLE", "Published content is temporarily unavailable.", 503);
}

function protectedCmsEnabled(context: Context<PublicApiEnv>) {
  return stagingWebsiteReadAuthorized(context.env) || ((String(context.env.APP_ENV) === "production" || String(context.env.APP_ENV) === "test")
    && publicContentServingAuthorized(context.env));
}
