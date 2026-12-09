import { Hono } from "hono";
import {
  AdminMenuResponseSchema,
  AdminMenuCategoryRevisionsSchema,
  AdminMenuRevisionsSchema,
  AdminMediaEditInputSchema,
  AdminMediaMutationSchema,
  AdminMediaResponseSchema,
  AdminMediaRevisionInputSchema,
  AdminMediaUploadInputSchema,
  AdminMediaUploadCreatedSchema,
  AdminMediaUploadFinalizeSchema,
  AdminMediaUploadCancelSchema,
  AdminMediaReviewInputSchema,
  AdminMediaReviewResultSchema,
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
  getProtectedActor,
  hasCapability,
  type Actor,
  type RequestEnvironment,
  type RequestContext,
  validCsrf,
} from "./auth";
import type { ContentBlock } from "../../packages/contracts/src";
import { inspectImage, type SupportedImageMime } from "../media/inspect-image";
import { readBoundedJsonBody } from "./request-body";

export const adminApi = new Hono<RequestEnvironment>();
type PageRow = {
  slug: string; kind: "page" | "experience"; locale: "th" | "en"; revision: number;
  state: "draft" | "review" | "published"; approvalState: "none" | "pending" | "approved" | "rejected";
  title: string; seoJson: string; contentJson: string; synthetic: number; publishedRevision: number | null;
};
type MediaRow = {
  id: string; sourcePlatform: string; sourceUrl: string | null; checksum: string;
  width: number | null; height: number | null; category: string; tagsJson: string;
  rightsState: "unknown" | "review" | "approved" | "restricted" | "rejected";
  rightsRestrictions: string | null; publicationDateStatus: string | null;
  commercialStatus: string; venueReview: string; peopleReview: string; watermarkReview: string;
  publicationStatus: string; alt: string | null; altEn: string | null;
  derivativeCount: number; derivativeBytes: number; revision: number; archivedAt: string | null;
  focalX: number; focalY: number;
  rightsHolder: string | null; sourceFilename: string | null; localDevelopmentApproved: number;
  replacementOfId: string | null; replacedById: string | null;
};

adminApi.get("/protected/pages", async (context) => {
  const access = await authorizeProtectedPages(context, "content:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  try {
    const result = await db.prepare(`
      SELECT route.public_slug AS slug, page.kind, current.locale, current.revision, current.state,
             current.approval_state AS approvalState, current.title,
             current.seo_json AS seoJson, current.content_json AS contentJson,
             current.is_synthetic AS synthetic, published.revision AS publishedRevision
      FROM protected_page_routes route
      JOIN pages page ON page.id = route.page_id AND page.is_synthetic = 0
      JOIN content_page_revisions current ON current.page_id = page.id AND current.is_synthetic = 0
        AND current.revision = (SELECT MAX(latest.revision) FROM content_page_revisions latest
          WHERE latest.page_id = page.id AND latest.locale = current.locale AND latest.is_synthetic = 0)
      LEFT JOIN page_publications publication ON publication.page_id = page.id AND publication.locale = current.locale
      LEFT JOIN content_page_revisions published ON published.id = publication.revision_id
        AND published.page_id = page.id AND published.is_synthetic = 0
      WHERE page.archived_at IS NULL AND page.is_synthetic = 0 AND current.is_synthetic = 0
      ORDER BY route.public_slug, current.locale
    `).all<PageRow>();
    const response = AdminPagesResponseSchema.parse({ pages: result.results.map(toAdminPage) });
    context.header("Cache-Control", "no-store");
    return context.json(response);
  } catch {
    return unavailable(context);
  }
});

adminApi.get("/protected/pages/:slug/revisions", async (context) => {
  const access = await authorizeProtectedPages(context, "content:read");
  if (access instanceof Response) return access;
  const locale = parseStorageLocale(context.req.query("locale"));
  if (!locale) return apiFailure(context, "INVALID_REQUEST", "Choose Thai or English content.", 400);
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const slug = context.req.param("slug");
  try {
    const result = await db.prepare(`
      SELECT content.revision, CASE WHEN content.state = 'published' THEN 'published'
        WHEN content.approval_state = 'approved' THEN 'approved' ELSE content.state END AS state,
             content.title, content.created_at AS createdAt, content.published_at AS publishedAt
      FROM protected_page_routes route
      JOIN pages page ON page.id = route.page_id AND page.is_synthetic = 0
      JOIN content_page_revisions content ON content.page_id = page.id AND content.is_synthetic = 0
      WHERE route.public_slug = ? AND content.locale = ?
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

adminApi.post("/protected/pages", async (context) => {
  const access = await authorizeProtectedPages(context, "content:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminPageDraftInputSchema.safeParse(requestBody);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  if (!(await validContentMedia(db, input.blocks, false))) return apiFailure(context, "INVALID_REQUEST", "Select images approved for publication.", 422);
  const existing = await db.prepare(`SELECT page.id, page.slug AS internalSlug, page.kind FROM protected_page_routes route
    JOIN pages page ON page.id = route.page_id WHERE route.public_slug = ? AND page.is_synthetic = 0`)
    .bind(input.slug).first<{ id: string; internalSlug: string; kind: "page" | "experience" }>();
  if (existing?.kind !== undefined && existing.kind !== input.kind) {
    return apiFailure(context, "CONFLICT", "This page address is already used by another content type.", 409);
  }
  if (existing && await db.prepare(`SELECT 1 AS found FROM content_page_revisions
    WHERE page_id = ? AND locale = ? AND is_synthetic = 0 LIMIT 1`)
    .bind(existing.id, storageLocale(input.locale)).first()) {
    return apiFailure(context, "CONFLICT", "This page already has content in that language.", 409);
  }

  const pageId = existing?.id ?? crypto.randomUUID();
  const internalSlug = existing?.internalSlug ?? `protected-${crypto.randomUUID().replaceAll("-", "")}`;
  const revisionId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await db.batch([
      ...(!existing ? [
        db.prepare(`INSERT INTO pages (id, slug, kind, is_synthetic, created_at, updated_at)
          VALUES (?, ?, ?, 0, ?, ?)`).bind(pageId, internalSlug, input.kind, now, now),
        db.prepare(`INSERT INTO protected_page_routes (page_id, public_slug, created_by, created_at)
          VALUES (?, ?, ?, ?)`).bind(pageId, input.slug, access.user.id, now),
      ] : []),
      db.prepare(`INSERT INTO content_page_revisions
        (id, slug, locale, revision, state, title, content_json, created_at, page_id, seo_json, author_id, approval_state, is_synthetic)
        VALUES (?, ?, ?, 1, 'draft', ?, ?, ?, ?, ?, ?, 'none', 0)`)
        .bind(revisionId, internalSlug, storageLocale(input.locale), input.title, JSON.stringify(input.blocks), now,
          pageId, JSON.stringify({ description: input.description }), access.user.id),
      ...(existing ? [db.prepare("UPDATE pages SET updated_at = ? WHERE id = ? AND is_synthetic = 0").bind(now, pageId)] : []),
      pageAudit(db, access, existing ? "content.page.translation.created" : "content.page.created", input.slug,
        storageLocale(input.locale), context.get("requestId"), now, 1, "draft", "none", pageId, revisionId),
    ]);
    context.header("Cache-Control", "no-store");
    return context.json({ slug: input.slug, locale: input.locale, revision: 1, state: "draft" }, 201);
  } catch {
    const duplicate = await db.prepare(`SELECT 1 AS found FROM content_page_revisions revision
      JOIN protected_page_routes route ON route.page_id = revision.page_id
      WHERE route.public_slug = ? AND revision.locale = ? AND revision.is_synthetic = 0`)
      .bind(input.slug, storageLocale(input.locale)).first();
    return duplicate ? apiFailure(context, "CONFLICT", "This page already has content in that language.", 409) : unavailable(context);
  }
});

adminApi.patch("/protected/pages/:slug", async (context) => {
  const access = await authorizeProtectedPages(context, "content:write", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminPageEditInputSchema.safeParse(requestBody);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  if (!(await validContentMedia(db, input.blocks, false))) return apiFailure(context, "INVALID_REQUEST", "Select images approved for publication.", 422);
  const slug = context.req.param("slug");
  const locale = storageLocale(input.locale);
  const now = new Date().toISOString();
  const revision = input.expectedRevision + 1;
  const revisionId = crypto.randomUUID();
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO content_page_revisions
        (id, slug, locale, revision, state, title, content_json, created_at, page_id, seo_json, author_id, approval_state, is_synthetic)
        SELECT ?, page.slug, ?, ?, 'draft', ?, ?, ?, page.id, ?, ?, 'none', 0
        FROM protected_page_routes route JOIN pages page ON page.id = route.page_id
        WHERE route.public_slug = ? AND page.is_synthetic = 0 AND page.archived_at IS NULL
          AND ? = COALESCE((SELECT MAX(latest.revision) FROM content_page_revisions latest
            WHERE latest.page_id = page.id AND latest.locale = ? AND latest.is_synthetic = 0), 0)`)
        .bind(revisionId, locale, revision, input.title, JSON.stringify(input.blocks), now,
          JSON.stringify({ description: input.description }), access.user.id, slug, input.expectedRevision, locale),
      db.prepare(`UPDATE pages SET updated_at = ? WHERE id = (
        SELECT route.page_id FROM protected_page_routes route WHERE route.public_slug = ?
      ) AND is_synthetic = 0 AND EXISTS (SELECT 1 FROM content_page_revisions current
        WHERE current.id = ? AND current.page_id = pages.id AND current.locale = ? AND current.revision = ? AND current.is_synthetic = 0)`)
        .bind(now, slug, revisionId, locale, revision),
      pageAudit(db, access, "content.page.draft.saved", slug, locale, context.get("requestId"), now, revision,
        "draft", "none", undefined, revisionId),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The page changed. Reload it before saving.", 409);
    return context.json({ slug, locale: input.locale, revision, state: "draft" });
  } catch {
    return protectedPageConflict(context, db, slug, input.expectedRevision, locale);
  }
});

for (const [action, capability, from, approval, to] of [
  ["review", "content:review", "draft", "pending", "review"],
  ["approve", "content:review", "review", "approved", "approved"],
  ["publish", "content:publish", "review", "approved", "published"],
] as const) {
  adminApi.post(`/protected/pages/:slug/${action}`, async (context) => {
    const access = await authorizeProtectedPages(context, capability, true);
    if (access instanceof Response) return access;
    const db = context.env.DB;
    if (!db) return unavailable(context);
    const requestBody = await readAdminJson(context);
    if (requestBody instanceof Response) return requestBody;
    const parsed = AdminPageWorkflowInputSchema.safeParse(requestBody);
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
        WHERE page_id = (SELECT route.page_id FROM protected_page_routes route
          JOIN pages page ON page.id = route.page_id AND page.is_synthetic = 0
          WHERE route.public_slug = ?)
          AND is_synthetic = 0 AND locale = ? AND revision = ? AND state = ?
          AND revision = (SELECT MAX(latest.revision) FROM content_page_revisions latest
            WHERE latest.page_id = content_page_revisions.page_id AND latest.locale = ? AND latest.is_synthetic = 0)
          AND approval_state = ?`)
        .bind(...(to === "published" ? [dbState, approval, now, slug, locale, expectedRevision, from, locale, requiredApproval]
          : [dbState, approval, slug, locale, expectedRevision, from, locale, requiredApproval]))];
      if (action === "publish") statements.push(db.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
        SELECT revision.page_id, revision.locale, revision.id, ? FROM content_page_revisions revision
        JOIN pages page ON page.id = revision.page_id AND page.is_synthetic = 0
        JOIN protected_page_routes route ON route.page_id = page.id
        WHERE route.public_slug = ? AND revision.locale = ? AND revision.revision = ?
          AND revision.state = 'published' AND revision.is_synthetic = 0 AND revision.published_at = ?
        ON CONFLICT(page_id, locale) DO UPDATE SET revision_id = excluded.revision_id, published_at = excluded.published_at`)
        .bind(now, slug, locale, expectedRevision, now));
      const auditState = to === "published" ? "published" : to === "approved" ? "review" : "review";
      const auditApproval = to === "published" ? "approved" : approval;
      statements.push(pageAudit(db, access, `content.page.${action}`, slug, locale,
        context.get("requestId"), now, expectedRevision, auditState, auditApproval));
      const result = await db.batch(statements);
      if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The page revision cannot make that transition.", 409);
      return context.json({ slug, locale: apiLocaleValue, revision: expectedRevision, state: to });
    } catch {
      return protectedPageConflict(context, db, slug, expectedRevision, locale);
    }
  });
}

adminApi.post("/protected/pages/:slug/rollback", async (context) => {
  const access = await authorizeProtectedPages(context, "content:publish", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminPageRollbackInputSchema.safeParse(requestBody);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const { locale: apiLocaleValue, expectedRevision, targetRevision } = parsed.data;
  if (targetRevision === expectedRevision) return apiFailure(context, "INVALID_REQUEST", "Choose a previous published revision.", 422);
  const slug = context.req.param("slug");
  const locale = storageLocale(apiLocaleValue);
  const revision = expectedRevision + 1;
  const revisionId = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`INSERT INTO content_page_revisions
        (id, slug, locale, revision, state, title, content_json, created_at, published_at, page_id, seo_json, author_id, approval_state, is_synthetic)
        SELECT ?, target.slug, target.locale, ?, 'published', target.title, target.content_json, ?, ?, target.page_id,
          target.seo_json, ?, 'approved', 0
        FROM content_page_revisions target
        JOIN pages page ON page.id = target.page_id AND page.is_synthetic = 0
        JOIN protected_page_routes route ON route.page_id = page.id
        WHERE route.public_slug = ? AND target.locale = ? AND target.revision = ? AND target.state = 'published'
          AND target.is_synthetic = 0 AND target.revision <> ?
          AND ? = (SELECT MAX(latest.revision) FROM content_page_revisions latest
            WHERE latest.page_id = target.page_id AND latest.locale = target.locale AND latest.is_synthetic = 0)`)
        .bind(revisionId, revision, now, now, access.user.id, slug, locale, targetRevision, expectedRevision, expectedRevision),
      db.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
        SELECT revision.page_id, revision.locale, revision.id, ? FROM content_page_revisions revision
        JOIN pages page ON page.id = revision.page_id AND page.is_synthetic = 0
        JOIN protected_page_routes route ON route.page_id = page.id
        WHERE route.public_slug = ? AND revision.locale = ? AND revision.id = ?
          AND revision.state = 'published' AND revision.is_synthetic = 0 AND revision.published_at = ?
        ON CONFLICT(page_id, locale) DO UPDATE SET revision_id = excluded.revision_id, published_at = excluded.published_at`)
        .bind(now, slug, locale, revisionId, now),
      pageAudit(db, access, "content.page.rollback", slug, locale, context.get("requestId"), now, revision,
        "published", "approved", undefined, revisionId),
    ]);
    if (result[0]?.meta.changes !== 1) return apiFailure(context, "CONFLICT", "The selected page revision is unavailable or the page changed.", 409);
    return context.json({ slug, locale: apiLocaleValue, revision, state: "published", restoredRevision: targetRevision });
  } catch {
    return protectedPageConflict(context, db, slug, expectedRevision, locale);
  }
});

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
      WHERE page.archived_at IS NULL AND page.is_synthetic = 1 AND current.is_synthetic = 1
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
      WHERE page.slug = ? AND page.is_synthetic = 1 AND content.is_synthetic = 1 AND content.locale = ?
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
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminPageDraftInputSchema.safeParse(requestBody);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  if (!(await validContentMedia(db, input.blocks, context.env.APP_ENV === "development"))) return apiFailure(context, "INVALID_REQUEST", "Select images approved for local development or publication.", 422);
  try {
    const existing = await db.prepare("SELECT id, kind FROM pages WHERE slug = ? AND is_synthetic = 1 AND archived_at IS NULL").bind(input.slug).first<{ id: string; kind: string }>();
    if (existing && existing.kind !== input.kind) return apiFailure(context, "CONFLICT", "This page address is already used by another content type.", 409);
    if (existing) {
      const current = await db.prepare("SELECT 1 AS found FROM content_page_revisions WHERE page_id = ? AND is_synthetic = 1 AND locale = ? LIMIT 1").bind(existing.id, storageLocale(input.locale)).first();
      if (current) return apiFailure(context, "CONFLICT", "This page already has content in that language.", 409);
    }
    const pageId = existing?.id ?? crypto.randomUUID();
    const revisionId = crypto.randomUUID();
    const now = new Date().toISOString();
    const statements = [
      ...(existing ? [] : [db.prepare("INSERT INTO pages (id, slug, kind, is_synthetic, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)").bind(pageId, input.slug, input.kind, now, now)]),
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
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminPageEditInputSchema.safeParse(requestBody);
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
        FROM pages page WHERE page.slug = ? AND page.is_synthetic = 1 AND page.archived_at IS NULL
          AND ? = COALESCE((SELECT MAX(latest.revision) FROM content_page_revisions latest
            WHERE latest.page_id = page.id AND latest.locale = ? AND latest.is_synthetic = 1), 0)`)
        .bind(crypto.randomUUID(), locale, revision, input.title, JSON.stringify(input.blocks), now, JSON.stringify({ description: input.description }), access.user.id, slug, input.expectedRevision, locale),
      db.prepare("UPDATE pages SET updated_at = ? WHERE slug = ? AND is_synthetic = 1 AND archived_at IS NULL").bind(now, slug),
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
    const requestBody = await readAdminJson(context);
    if (requestBody instanceof Response) return requestBody;
    const parsed = AdminPageWorkflowInputSchema.safeParse(requestBody);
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
        WHERE page_id = (SELECT id FROM pages WHERE slug = ? AND is_synthetic = 1 AND archived_at IS NULL)
          AND is_synthetic = 1 AND locale = ? AND revision = ? AND state = ?
          AND revision = (SELECT MAX(latest.revision) FROM content_page_revisions latest
            WHERE latest.page_id = content_page_revisions.page_id AND latest.locale = ? AND latest.is_synthetic = 1)
          AND approval_state = ?`)
        .bind(...(to === "published" ? [dbState, approval, now, slug, locale, expectedRevision, from, locale, requiredApproval] : [dbState, approval, slug, locale, expectedRevision, from, locale, requiredApproval])),
      ];
      if (action === "publish") statements.push(db.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
        SELECT revision.page_id, revision.locale, revision.id, ? FROM content_page_revisions revision
        JOIN pages page ON page.id = revision.page_id AND page.is_synthetic = 1
        WHERE page.slug = ? AND revision.locale = ? AND revision.revision = ? AND revision.state = 'published' AND revision.is_synthetic = 1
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
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminPageRollbackInputSchema.safeParse(requestBody);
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
        FROM content_page_revisions target JOIN pages page ON page.id = target.page_id AND page.is_synthetic = 1
        WHERE page.slug = ? AND target.locale = ? AND target.revision = ? AND target.state = 'published' AND target.is_synthetic = 1
          AND target.revision <> ? AND ? = (SELECT MAX(latest.revision) FROM content_page_revisions latest
            WHERE latest.page_id = target.page_id AND latest.locale = target.locale AND latest.is_synthetic = 1)`)
        .bind(crypto.randomUUID(), revision, now, now, access.user.id, slug, locale, targetRevision, expectedRevision, expectedRevision),
      db.prepare(`INSERT INTO page_publications (page_id, locale, revision_id, published_at)
        SELECT revision.page_id, revision.locale, revision.id, ? FROM content_page_revisions revision
        JOIN pages page ON page.id = revision.page_id AND page.is_synthetic = 1
        WHERE page.slug = ? AND revision.locale = ? AND revision.revision = ? AND revision.state = 'published' AND revision.is_synthetic = 1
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
               item.price_satang AS priceSatang, revision.preparation_station AS preparationStation,
               item.available, item.sold_out AS soldOut,
               item.image_id AS imageId, item.revision, item.published_revision AS publishedRevision,
               item.is_synthetic AS synthetic, COALESCE(revision.state, 'unpublished') AS state,
               COALESCE(th.name, '') AS thName, COALESCE(th.description, '') AS thDescription,
               th.allergen_note AS thAllergenNote, COALESCE(revision.option_choices_json, '[]') AS optionChoicesJson,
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
        preparationStation: "food" | "beverage" | null;
        available: number; soldOut: number; imageId: string | null; revision: number;
        publishedRevision: number | null; synthetic: number;
        state: "draft" | "review" | "approved" | "published" | "archived" | "unpublished";
        thName: string; thDescription: string; thAllergenNote: string | null;
        optionChoicesJson: string;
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
        optionChoices: JSON.parse(row.optionChoicesJson) as unknown,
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
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = MenuCategoryDraftInputSchema.safeParse(requestBody);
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
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = MenuCategoryEditInputSchema.safeParse(requestBody);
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
    const requestBody = await readAdminJson(context);
    if (requestBody instanceof Response) return requestBody;
    const parsed = MenuCategoryWorkflowInputSchema.safeParse(requestBody);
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
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = MenuCategoryWorkflowInputSchema.safeParse(requestBody);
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

adminApi.post("/media/uploads", async (context) => {
  const access = await authorize(context, "media.upload", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  const bucket = context.env.MEDIA;
  if (!db || !bucket) return unavailable(context);
  const bodyResult = await readAdminJson(context);
  if (bodyResult instanceof Response) return bodyResult;
  const body = bodyResult && typeof bodyResult === "object" ? bodyResult as Record<string, unknown> : null;
  const source = body?.source as Record<string, unknown> | undefined;
  const derivative = body?.derivative as Record<string, unknown> | undefined;
  if (typeof source?.bytes === "number" && source.bytes > 10 * 1024 * 1024 || typeof derivative?.bytes === "number" && derivative.bytes > 3 * 1024 * 1024) {
    return apiFailure(context, "UPLOAD_TOO_LARGE", "The image exceeds the upload size limit.", 413);
  }
  const supported = ["image/jpeg", "image/png", "image/webp"];
  if (typeof source?.mime === "string" && !supported.includes(source.mime) || typeof derivative?.mime === "string" && !supported.includes(derivative.mime)) {
    return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "Upload a JPEG, PNG or WebP image.", 415);
  }
  const parsed = AdminMediaUploadInputSchema.safeParse(body);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const input = parsed.data;
  if ([...input.filename].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    return apiFailure(context, "INVALID_REQUEST", "The filename contains unsupported characters.", 422);
  }
  try {
    if (input.replacementOf) {
      const target = await db.prepare(`SELECT asset_id FROM media_asset_records
        WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL AND rights_state = 'approved'
          AND ((local_development_approved = 1 AND ? = 1) OR owner_publication_status = 'approved')
          AND NOT EXISTS (SELECT 1 FROM media_replacements WHERE old_media_id = asset_id)`)
        .bind(input.replacementOf.id, input.replacementOf.expectedRevision, Number(context.env.APP_ENV === "development"))
        .first<{ asset_id: string }>();
      if (!target) return apiFailure(context, "CONFLICT", "The replacement target changed, is not approved, or already has a replacement.", 409);
    }
    const duplicate = await db.prepare(`SELECT asset.asset_id FROM media_asset_records asset
      WHERE asset.source_platform = 'browser-upload' AND asset.source_sha256 = ?
        AND NOT EXISTS (SELECT 1 FROM media_uploads upload WHERE upload.asset_id = asset.asset_id AND upload.cancelled_at IS NOT NULL)
      LIMIT 1`)
      .bind(input.source.sha256).first<{ asset_id: string }>();
    if (duplicate) return apiFailure(context, "DUPLICATE_MEDIA", "This source image has already been uploaded. Review the existing Media Studio record.", 409);
    const uploadId = crypto.randomUUID();
    const assetId = `UPLOAD-${uploadId}`;
    const token = randomSecret();
    const tokenHash = await sha256(token);
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
    const originalKey = `private/originals/${uploadId}/${crypto.randomUUID()}`;
    const extension = input.derivative.mime === "image/jpeg" ? "jpg" : input.derivative.mime.slice("image/".length);
    const derivativeKey = `private/derivatives/${uploadId}/${crypto.randomUUID()}.${extension}`;
    await db.batch([
      db.prepare(`INSERT INTO media_asset_records
        (asset_id, source_sha256, source_platform, source_post_url, commercial_status, venue_review, people_review,
         watermark_review, owner_publication_status, created_at, original_key, mime, rights_holder, rights_state,
         local_development_approved, category, tags_json, individual_restrictions, publication_date_status,
         metadata_revision, source_filename)
        VALUES (?, ?, 'browser-upload', ?, 'uploader-asserted-unverified', 'not-reviewed', 'not-reviewed',
         'not-reviewed', 'pending', ?, ?, ?, ?, 'review', 0, 'user-uploads', '[]', ?, 'not-supplied', 1, ?)`)
        .bind(assetId, input.source.sha256, input.sourceUrl ?? "", createdAt, originalKey, input.source.mime,
          input.rightsHolder, input.rightsRestrictions, input.filename),
      db.prepare(`INSERT INTO media_uploads
        (upload_id, asset_id, created_by, upload_token_hash, filename, original_key, original_mime, original_bytes,
         original_sha256, original_width, original_height, derivative_key, derivative_mime, derivative_bytes,
         derivative_sha256, derivative_width, derivative_height, expires_at, created_at, replacement_of, replacement_expected_revision)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(uploadId, assetId, access.user.id, tokenHash, input.filename, originalKey, input.source.mime,
          input.source.bytes, input.source.sha256, input.source.width, input.source.height, derivativeKey,
          input.derivative.mime, input.derivative.bytes, input.derivative.sha256, input.derivative.width,
          input.derivative.height, expiresAt, createdAt, input.replacementOf?.id ?? null, input.replacementOf?.expectedRevision ?? null),
      db.prepare(`INSERT INTO media_translations (media_id, locale, alt) VALUES (?, 'th-TH', ?), (?, 'en', ?)`)
        .bind(assetId, input.altTh, assetId, input.altEn),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        VALUES (?, ?, 'media.upload.initiated', 'media_asset', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), access.user.id, assetId, context.get("requestId"), createdAt, JSON.stringify({ uploadId })),
    ]);
    context.header("Cache-Control", "private, no-store");
    return context.json(AdminMediaUploadCreatedSchema.parse({ uploadId, assetId, uploadToken: token, expiresAt }), 201);
  } catch { return unavailable(context); }
});

adminApi.put("/media/uploads/:uploadId/:part", async (context) => {
  const access = await authorize(context, "media.upload", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  const bucket = context.env.MEDIA;
  if (!db || !bucket) return unavailable(context);
  const part = context.req.param("part");
  if (part !== "original" && part !== "derivative") return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
  const uploadId = context.req.param("uploadId");
  const token = context.req.header("x-upload-token") ?? "";
  const tokenHash = await sha256(token);
  const upload = await db.prepare(`SELECT asset_id AS assetId, created_by AS createdBy, upload_token_hash AS tokenHash,
      expires_at AS expiresAt, original_key AS originalKey, original_mime AS originalMime,
      original_bytes AS originalBytes, original_sha256 AS originalSha256,
      derivative_key AS derivativeKey, derivative_mime AS derivativeMime,
      derivative_bytes AS derivativeBytes, derivative_sha256 AS derivativeSha256,
      derivative_width AS derivativeWidth, derivative_height AS derivativeHeight,
      original_uploaded_at AS originalUploadedAt, derivative_uploaded_at AS derivativeUploadedAt,
      finalized_at AS finalizedAt, cancelled_at AS cancelledAt
    FROM media_uploads WHERE upload_id = ? LIMIT 1`).bind(uploadId).first<{
      assetId: string; createdBy: string; tokenHash: string; expiresAt: string; originalKey: string; originalMime: SupportedImageMime;
      originalBytes: number; originalSha256: string; derivativeKey: string; derivativeMime: SupportedImageMime;
      derivativeBytes: number; derivativeSha256: string; derivativeWidth: number; derivativeHeight: number;
      originalUploadedAt: string | null; derivativeUploadedAt: string | null; finalizedAt: string | null; cancelledAt: string | null;
    }>();
  if (!upload || upload.createdBy !== access.user.id || !token || tokenHash !== upload.tokenHash) return apiFailure(context, "FORBIDDEN", "The upload target is invalid.", 403);
  if (upload.cancelledAt || upload.finalizedAt || upload.expiresAt <= new Date().toISOString()) return apiFailure(context, "UPLOAD_EXPIRED", "This upload target has expired. Start a new upload.", 410);
  const expected = part === "original"
    ? { key: upload.originalKey, mime: upload.originalMime, bytes: upload.originalBytes, checksum: upload.originalSha256 }
    : { key: upload.derivativeKey, mime: upload.derivativeMime, bytes: upload.derivativeBytes, checksum: upload.derivativeSha256 };
  const bytes = await readBoundedBody(context.req.raw.body, expected.bytes);
  if (!bytes) return apiFailure(context, "INVALID_UPLOAD", "The uploaded file size does not match the declared image.", 422);
  if (context.req.header("content-type")?.split(";")[0]?.trim() !== expected.mime) return apiFailure(context, "UNSUPPORTED_MEDIA_TYPE", "The uploaded image format does not match its declaration.", 415);
  const info = await inspectImage(bytes, expected.mime);
  if (!info || await sha256(bytes) !== expected.checksum) return apiFailure(context, "INVALID_UPLOAD", "The image could not be verified. Choose a valid JPEG, PNG or WebP file.", 422);
  if (part === "derivative" && (info.width !== upload.derivativeWidth || info.height !== upload.derivativeHeight || info.width > 2048 || info.height > 2048)) {
    return apiFailure(context, "INVALID_UPLOAD", "The generated image dimensions do not match the upload record.", 422);
  }
  if (part === "original" && (info.width * info.height > 40_000_000)) return apiFailure(context, "INVALID_UPLOAD", "The source image exceeds 40 megapixels.", 422);
  try {
    await bucket.put(expected.key, bytes, {
      httpMetadata: { contentType: expected.mime, cacheControl: "private, no-store" },
      customMetadata: { sha256: expected.checksum, uploadId },
    });
    const now = new Date().toISOString();
    const column = part === "original" ? "original_uploaded_at" : "derivative_uploaded_at";
    const dimensionsUpdate = part === "original" ? ", original_width = ?, original_height = ?" : "";
    const result = await db.prepare(`UPDATE media_uploads SET ${column} = COALESCE(${column}, ?) ${dimensionsUpdate}
      WHERE upload_id = ? AND created_by = ? AND upload_token_hash = ? AND cancelled_at IS NULL AND finalized_at IS NULL AND expires_at > ?`)
      .bind(...(part === "original" ? [now, info.width, info.height] : [now]), uploadId, access.user.id, tokenHash, now).run();
    if ((result.meta.changes ?? 0) !== 1) {
      const current = await db.prepare(`SELECT ${column} AS uploadedAt, cancelled_at AS cancelledAt, expires_at AS expiresAt FROM media_uploads WHERE upload_id = ?`)
        .bind(uploadId).first<{ uploadedAt: string | null; cancelledAt: string | null; expiresAt: string }>();
      if (current?.uploadedAt && !current.cancelledAt) return context.body(null, 204);
      if (current?.cancelledAt || !current || current.expiresAt <= now) await bucket.delete(expected.key);
      return apiFailure(context, "UPLOAD_EXPIRED", "This upload target is no longer available.", 410);
    }
    context.header("Cache-Control", "private, no-store");
    return context.body(null, 204);
  } catch { return unavailable(context); }
});

adminApi.post("/media/uploads/:uploadId/finalize", async (context) => {
  const access = await authorize(context, "media.upload", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const uploadId = context.req.param("uploadId");
  const tokenHash = await sha256(context.req.header("x-upload-token") ?? "");
  const upload = await db.prepare(`SELECT asset_id AS assetId, created_by AS createdBy, upload_token_hash AS tokenHash,
      expires_at AS expiresAt, derivative_key AS derivativeKey, derivative_mime AS derivativeMime,
      derivative_width AS derivativeWidth, derivative_height AS derivativeHeight, derivative_bytes AS derivativeBytes,
      derivative_sha256 AS derivativeSha256, original_width AS originalWidth, original_height AS originalHeight,
      original_uploaded_at AS originalUploadedAt, derivative_uploaded_at AS derivativeUploadedAt,
      finalized_at AS finalizedAt, cancelled_at AS cancelledAt
    FROM media_uploads WHERE upload_id = ? LIMIT 1`).bind(uploadId).first<{
      assetId: string; createdBy: string; tokenHash: string; expiresAt: string; derivativeKey: string;
      derivativeMime: SupportedImageMime; derivativeWidth: number; derivativeHeight: number; derivativeBytes: number;
      derivativeSha256: string; originalWidth: number | null; originalHeight: number | null;
      originalUploadedAt: string | null; derivativeUploadedAt: string | null; finalizedAt: string | null; cancelledAt: string | null;
    }>();
  if (!upload || upload.createdBy !== access.user.id || !tokenHash || tokenHash !== upload.tokenHash) return apiFailure(context, "FORBIDDEN", "The upload target is invalid.", 403);
  if (upload.finalizedAt) return apiFailure(context, "CONFLICT", "This upload has already been finalized.", 409);
  if (upload.cancelledAt || upload.expiresAt <= new Date().toISOString()) return apiFailure(context, "UPLOAD_EXPIRED", "This upload target has expired. Start a new upload.", 410);
  if (!upload.originalUploadedAt || !upload.derivativeUploadedAt || !upload.originalWidth || !upload.originalHeight) {
    return apiFailure(context, "CONFLICT", "Transfer both the private original and its responsive derivative before review.", 409);
  }
  const now = new Date().toISOString();
  try {
    const result = await db.batch([
      db.prepare(`UPDATE media_asset_records SET source_width = ?, source_height = ?, metadata_revision = 2
        WHERE asset_id = ? AND metadata_revision = 1 AND archived_at IS NULL
          AND EXISTS (SELECT 1 FROM media_uploads WHERE upload_id = ? AND finalized_at IS NULL AND cancelled_at IS NULL AND expires_at > ?)`)
        .bind(upload.originalWidth, upload.originalHeight, upload.assetId, uploadId, now),
      db.prepare(`INSERT INTO media_derivatives (id, media_id, variant, object_key, mime, width, height, bytes, checksum, created_at)
        SELECT ?, asset_id, 'desktop', derivative_key, derivative_mime, derivative_width, derivative_height, derivative_bytes, derivative_sha256, ?
        FROM media_uploads WHERE upload_id = ? AND finalized_at IS NULL AND cancelled_at IS NULL AND original_uploaded_at IS NOT NULL
          AND derivative_uploaded_at IS NOT NULL AND expires_at > ?
          AND EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = media_uploads.asset_id AND metadata_revision = 2 AND archived_at IS NULL)`)
        .bind(crypto.randomUUID(), now, uploadId, now),
      db.prepare(`UPDATE media_uploads SET finalized_at = ? WHERE upload_id = ? AND finalized_at IS NULL AND cancelled_at IS NULL
        AND original_uploaded_at IS NOT NULL AND derivative_uploaded_at IS NOT NULL AND expires_at > ?
        AND EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = media_uploads.asset_id AND metadata_revision = 2 AND archived_at IS NULL)`)
        .bind(now, uploadId, now),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'media.upload.finalized', 'media_asset', ?, ?, ?, ? WHERE EXISTS
          (SELECT 1 FROM media_uploads WHERE upload_id = ? AND finalized_at = ?)`)
        .bind(crypto.randomUUID(), access.user.id, upload.assetId, context.get("requestId"), now, JSON.stringify({ uploadId }), uploadId, now),
    ]);
    if ((result[0]?.meta.changes ?? 0) !== 1) return apiFailure(context, "CONFLICT", "The upload changed before it could be finalized.", 409);
    context.header("Cache-Control", "private, no-store");
    return context.json(AdminMediaUploadFinalizeSchema.parse({ assetId: upload.assetId, revision: 2, state: "review" }), 201);
  } catch { return unavailable(context); }
});

adminApi.post("/media/uploads/:uploadId/cancel", async (context) => {
  const access = await authorize(context, "media.upload", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  const bucket = context.env.MEDIA;
  if (!db || !bucket) return unavailable(context);
  const uploadId = context.req.param("uploadId");
  const tokenHash = await sha256(context.req.header("x-upload-token") ?? "");
  const now = new Date().toISOString();
  const upload = await db.prepare(`SELECT asset_id AS assetId, created_by AS createdBy, upload_token_hash AS tokenHash,
      original_key AS originalKey, derivative_key AS derivativeKey, finalized_at AS finalizedAt, cancelled_at AS cancelledAt
    FROM media_uploads WHERE upload_id = ? LIMIT 1`).bind(uploadId).first<{
      assetId: string; createdBy: string; tokenHash: string; originalKey: string; derivativeKey: string; finalizedAt: string | null; cancelledAt: string | null;
    }>();
  if (!upload || upload.createdBy !== access.user.id || !tokenHash || tokenHash !== upload.tokenHash) return apiFailure(context, "FORBIDDEN", "The upload target is invalid.", 403);
  if (upload.finalizedAt) return apiFailure(context, "CONFLICT", "A reviewed upload cannot be cancelled. Archive it through Media Studio.", 409);
  if (!upload.cancelledAt) {
    const result = await db.batch([
      db.prepare("UPDATE media_uploads SET cancelled_at = ? WHERE upload_id = ? AND finalized_at IS NULL AND cancelled_at IS NULL").bind(now, uploadId),
      db.prepare(`UPDATE media_asset_records SET archived_at = ?, metadata_revision = metadata_revision + 1
        WHERE asset_id = ? AND archived_at IS NULL AND rights_state = 'review'
          AND EXISTS (SELECT 1 FROM media_uploads WHERE upload_id = ? AND cancelled_at = ? AND finalized_at IS NULL)`)
        .bind(now, upload.assetId, uploadId, now),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'media.upload.cancelled', 'media_asset', ?, ?, ?, '{}'
        WHERE EXISTS (SELECT 1 FROM media_uploads WHERE upload_id = ? AND cancelled_at = ? AND finalized_at IS NULL)`)
        .bind(crypto.randomUUID(), access.user.id, upload.assetId, context.get("requestId"), now, uploadId, now),
    ]);
    if ((result[0]?.meta.changes ?? 0) !== 1) {
      const latest = await db.prepare("SELECT finalized_at AS finalizedAt, cancelled_at AS cancelledAt FROM media_uploads WHERE upload_id = ?")
        .bind(uploadId).first<{ finalizedAt: string | null; cancelledAt: string | null }>();
      if (latest?.finalizedAt || !latest) return apiFailure(context, "CONFLICT", "The upload was finalized before it could be cancelled.", 409);
    }
  }
  const latest = await db.prepare("SELECT finalized_at AS finalizedAt, cancelled_at AS cancelledAt FROM media_uploads WHERE upload_id = ?")
    .bind(uploadId).first<{ finalizedAt: string | null; cancelledAt: string | null }>();
  if (latest?.finalizedAt || !latest?.cancelledAt) return apiFailure(context, "CONFLICT", "The upload is no longer cancellable.", 409);
  await Promise.all([bucket.delete(upload.originalKey), bucket.delete(upload.derivativeKey)]);
  context.header("Cache-Control", "private, no-store");
  return context.json(AdminMediaUploadCancelSchema.parse({ assetId: upload.assetId, state: "cancelled" }));
});

adminApi.get("/media/:id/preview", async (context) => {
  const access = await authorize(context, "media:read");
  if (access instanceof Response) return access;
  const db = context.env.DB;
  const bucket = context.env.MEDIA;
  if (!db || !bucket) return unavailable(context);
  try {
    const derivative = await db.prepare(`SELECT derivative.object_key AS objectKey, derivative.mime AS mime
      FROM media_derivatives derivative JOIN media_asset_records asset ON asset.asset_id = derivative.media_id
      WHERE derivative.media_id = ? AND asset.archived_at IS NULL
      ORDER BY CASE derivative.variant WHEN 'desktop' THEN 0 WHEN 'thumbnail' THEN 1 ELSE 2 END, derivative.width DESC LIMIT 1`)
      .bind(context.req.param("id")).first<{ objectKey: string; mime: SupportedImageMime }>();
    if (!derivative || !["image/jpeg", "image/png", "image/webp"].includes(derivative.mime)) return apiFailure(context, "NOT_FOUND", "The requested media was not found.", 404);
    const object = await bucket.get(derivative.objectKey);
    if (!object) return apiFailure(context, "NOT_FOUND", "The requested media was not found.", 404);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("Content-Type", derivative.mime);
    headers.set("Content-Disposition", "inline");
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    return new Response(object.body, { headers });
  } catch { return unavailable(context); }
});

adminApi.post("/media/:id/review", async (context) => {
  const access = await authorize(context, "media:review", true);
  if (access instanceof Response) return access;
  const db = context.env.DB;
  if (!db) return unavailable(context);
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminMediaReviewInputSchema.safeParse(requestBody);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const id = context.req.param("id");
  const { decision, expectedRevision } = parsed.data;
  const revision = expectedRevision + 1;
  const approved = decision === "approve-local";
  if (approved && context.env.APP_ENV !== "development") {
    return apiFailure(context, "FORBIDDEN", "Local media approval is unavailable in this environment. The existing publication remains unchanged.", 403);
  }
  const localDevelopmentApproved = approved && context.env.APP_ENV === "development";
  const now = new Date().toISOString();
  try {
    const upload = await db.prepare(`SELECT replacement_of AS replacementOf, replacement_expected_revision AS expectedRevision
      FROM media_uploads WHERE asset_id = ? AND finalized_at IS NOT NULL AND cancelled_at IS NULL LIMIT 1`)
      .bind(id).first<{ replacementOf: string | null; expectedRevision: number | null }>();
    if (!upload) return apiFailure(context, "CONFLICT", "The uploaded image is not ready for review.", 409);
    const statements = [
      db.prepare(`UPDATE media_asset_records SET rights_state = ?, approval_actor = ?, local_development_approved = ?, metadata_revision = ?
        WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL AND source_platform = 'browser-upload' AND rights_state = 'review'
          AND EXISTS (SELECT 1 FROM media_derivatives WHERE media_id = ?)
          AND EXISTS (SELECT 1 FROM media_translations WHERE media_id = ? AND locale = 'th-TH' AND length(trim(alt)) > 0)
          AND EXISTS (SELECT 1 FROM media_translations WHERE media_id = ? AND locale = 'en' AND length(trim(alt)) > 0)
          AND (? = 0 OR EXISTS (SELECT 1 FROM media_asset_records old
            WHERE old.asset_id = (SELECT replacement_of FROM media_uploads WHERE asset_id = ?)
              AND old.metadata_revision = (SELECT replacement_expected_revision FROM media_uploads WHERE asset_id = ?)
              AND old.archived_at IS NULL AND old.rights_state = 'approved'
              AND ((old.local_development_approved = 1 AND ? = 1) OR old.owner_publication_status = 'approved')
              AND NOT EXISTS (SELECT 1 FROM media_replacements WHERE old_media_id = old.asset_id)))`)
        .bind(approved ? "approved" : "rejected", approved ? access.user.id : null, Number(localDevelopmentApproved), revision,
          id, expectedRevision, id, id, id, Number(approved && Boolean(upload.replacementOf)), id, id, Number(context.env.APP_ENV === "development")),
    ];
    // The upload row fixes the intended replacement revision so review cannot silently remap changed content.
    const replacementStatements = approved && upload.replacementOf && upload.expectedRevision ? [
      db.prepare(`INSERT INTO media_replacements (old_media_id, new_media_id, created_by, created_at)
        SELECT replacement_of, asset_id, ?, ? FROM media_uploads WHERE asset_id = ? AND replacement_of IS NOT NULL
          AND replacement_expected_revision = ? AND EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND metadata_revision = ? AND rights_state = 'approved' AND local_development_approved = ?)`)
        .bind(access.user.id, now, id, upload.expectedRevision, id, revision, Number(localDevelopmentApproved)),
      db.prepare(`UPDATE media_asset_records SET archived_at = ?, metadata_revision = metadata_revision + 1
        WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL
          AND EXISTS (SELECT 1 FROM media_replacements WHERE old_media_id = ? AND new_media_id = ?)`)
        .bind(now, upload.replacementOf, upload.expectedRevision, upload.replacementOf, id),
      db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, 'media.replacement.applied', 'media_asset', ?, ?, ?, ?
        WHERE EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND archived_at = ?)`)
        .bind(crypto.randomUUID(), access.user.id, upload.replacementOf, context.get("requestId"), now, JSON.stringify({ replacementId: id }), upload.replacementOf, now),
    ] : [];
    const auditStatement = db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
        SELECT ?, ?, ?, 'media_asset', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND metadata_revision = ?)`)
        .bind(crypto.randomUUID(), access.user.id, approved ? "media.review.approved-local" : "media.review.rejected", id,
          context.get("requestId"), now, JSON.stringify({ revision, replacementOf: upload.replacementOf }), id, revision);
    const result = await db.batch([...statements, ...replacementStatements, auditStatement]);
    if ((result[0]?.meta.changes ?? 0) !== 1) return apiFailure(context, "CONFLICT", "The media changed, lacks bilingual descriptions, or its replacement target changed.", 409);
    if (replacementStatements.length && ((result[1]?.meta.changes ?? 0) !== 1 || (result[2]?.meta.changes ?? 0) !== 1)) {
      return apiFailure(context, "CONFLICT", "The replacement could not be applied without changing an existing placement.", 409);
    }
    context.header("Cache-Control", "private, no-store");
    return context.json(AdminMediaReviewResultSchema.parse({ id, revision, rightsState: approved ? "approved" : "rejected", localDevelopmentApproved }));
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
               asset.rights_holder AS rightsHolder, asset.source_filename AS sourceFilename,
               asset.local_development_approved AS localDevelopmentApproved,
               CASE WHEN asset.archived_at IS NULL AND asset.rights_state = 'approved' AND
                 ((? = 1 AND asset.local_development_approved = 1) OR asset.owner_publication_status = 'approved')
                 THEN (SELECT '/media/' || derivative.object_key FROM media_derivatives derivative
                   WHERE derivative.media_id = asset.asset_id ORDER BY derivative.width DESC LIMIT 1) END AS publicDerivativeUrl,
               (SELECT replacement_of FROM media_uploads WHERE asset_id = asset.asset_id LIMIT 1) AS replacementOfId,
               (SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = asset.asset_id LIMIT 1) AS replacedById,
               (SELECT alt FROM media_translations WHERE media_id = asset.asset_id AND locale = 'th-TH' LIMIT 1) AS alt,
               (SELECT alt FROM media_translations WHERE media_id = asset.asset_id AND locale = 'en' LIMIT 1) AS altEn,
               (SELECT COUNT(*) FROM media_derivatives WHERE media_id = asset.asset_id) AS derivativeCount,
               COALESCE((SELECT SUM(bytes) FROM media_derivatives WHERE media_id = asset.asset_id), 0) AS derivativeBytes,
               asset.metadata_revision AS revision, asset.archived_at AS archivedAt,
               COALESCE((SELECT focal_x FROM placements WHERE media_id = asset.asset_id AND page_revision_id IS NULL AND placement_type = 'other' LIMIT 1), 0.5) AS focalX,
               COALESCE((SELECT focal_y FROM placements WHERE media_id = asset.asset_id AND page_revision_id IS NULL AND placement_type = 'other' LIMIT 1), 0.5) AS focalY
        FROM media_asset_records asset
        WHERE ((asset.local_development_approved = 1 OR asset.owner_publication_status = 'approved')
            OR (asset.source_platform = 'browser-upload' AND NOT EXISTS
              (SELECT 1 FROM media_uploads upload WHERE upload.asset_id = asset.asset_id AND upload.cancelled_at IS NOT NULL)))
          AND ((? = 1 AND asset.archived_at IS NOT NULL) OR (? = 0 AND asset.archived_at IS NULL))
        ORDER BY asset.asset_id
      `).bind(Number(context.env.APP_ENV === "development"), Number(archived), Number(archived)).all<MediaRow & { publicDerivativeUrl: string | null }>(),
      db.prepare(`
        SELECT COALESCE((SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = placement.media_id), placement.media_id) AS assetId,
               placement.placement_type AS type,
               page.slug AS pageSlug, revision.locale AS locale
        FROM placements placement
        JOIN content_page_revisions revision ON revision.id = placement.page_revision_id
        JOIN pages page ON page.id = revision.page_id
        WHERE EXISTS (SELECT 1 FROM media_asset_records asset WHERE asset.asset_id = COALESCE(
            (SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = placement.media_id), placement.media_id)
          AND (asset.local_development_approved = 1 OR asset.owner_publication_status = 'approved')
          AND ((? = 1 AND asset.archived_at IS NOT NULL) OR (? = 0 AND asset.archived_at IS NULL)))
        UNION ALL
        SELECT COALESCE((SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = revision.image_id), revision.image_id) AS assetId,
               'menu' AS type, item.slug AS pageSlug, NULL AS locale
        FROM menu_items item
        JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = item.published_revision
        WHERE revision.image_id IS NOT NULL AND item.archived_at IS NULL
          AND EXISTS (SELECT 1 FROM media_asset_records asset WHERE asset.asset_id = COALESCE(
            (SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = revision.image_id), revision.image_id)
            AND (asset.local_development_approved = 1 OR asset.owner_publication_status = 'approved')
            AND ((? = 1 AND asset.archived_at IS NOT NULL) OR (? = 0 AND asset.archived_at IS NULL)))
        ORDER BY pageSlug, type
      `).bind(Number(archived), Number(archived), Number(archived), Number(archived)).all<{ assetId: string; type: "hero" | "gallery" | "menu" | "experience" | "other"; pageSlug: string; locale: string | null }>(),
    ]);
    const placements = new Map<string, Array<{ type: "hero" | "gallery" | "menu" | "experience" | "other"; pageSlug: string; locale: string | null }>>();
    for (const row of placementRows.results) placements.set(row.assetId, [...(placements.get(row.assetId) ?? []), row]);
    context.header("Cache-Control", "no-store");
    return context.json(AdminMediaResponseSchema.parse({ assets: result.results.map((asset) => ({
      id: asset.id, category: asset.category, tags: JSON.parse(asset.tagsJson),
      sourcePlatform: asset.sourcePlatform, sourceUrl: asset.sourceUrl || null, checksum: asset.checksum,
      width: asset.width, height: asset.height, rightsState: asset.rightsState,
      rightsRestrictions: asset.rightsRestrictions, publicationDateStatus: asset.publicationDateStatus,
      commercialStatus: asset.commercialStatus, venueReview: asset.venueReview,
      peopleReview: asset.peopleReview, watermarkReview: asset.watermarkReview,
      publicationStatus: asset.publicationStatus, alt: asset.alt, altEn: asset.altEn,
      derivativeCount: asset.derivativeCount, derivativeBytes: asset.derivativeBytes,
      revision: asset.revision, archived: Boolean(asset.archivedAt), rightsHolder: asset.rightsHolder,
      sourceFilename: asset.sourceFilename, localDevelopmentApproved: Boolean(asset.localDevelopmentApproved),
      publicDerivativeUrl: asset.publicDerivativeUrl,
      replacementOfId: asset.replacementOfId, replacedById: asset.replacedById,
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
  const requestBody = await readAdminJson(context);
  if (requestBody instanceof Response) return requestBody;
  const parsed = AdminMediaEditInputSchema.safeParse(requestBody);
  if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
  const id = context.req.param("id");
  const input = parsed.data;
  const now = new Date().toISOString();
  const revision = input.expectedRevision + 1;
  const rightsHolderProvided = input.rightsHolder !== undefined;
  const sourceUrlProvided = input.sourceUrl !== undefined;
  const restrictionsProvided = input.rightsRestrictions !== undefined;
  try {
    const result = await db.batch([
      db.prepare(`UPDATE media_asset_records SET metadata_revision = ?,
          rights_holder = CASE WHEN ? = 1 THEN ? ELSE rights_holder END,
          source_post_url = CASE WHEN ? = 1 THEN ? ELSE source_post_url END,
          individual_restrictions = CASE WHEN ? = 1 THEN ? ELSE individual_restrictions END
        WHERE asset_id = ? AND metadata_revision = ? AND archived_at IS NULL`)
        .bind(revision, Number(rightsHolderProvided), input.rightsHolder ?? null, Number(sourceUrlProvided), input.sourceUrl ?? "",
          Number(restrictionsProvided), input.rightsRestrictions ?? null, id, input.expectedRevision),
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
    const requestBody = await readAdminJson(context);
    if (requestBody instanceof Response) return requestBody;
    const parsed = AdminMediaRevisionInputSchema.safeParse(requestBody);
    if (!parsed.success) return validationFailure(context, parsed.error.issues.map((issue) => [issue.path.join(".") || "body", issue.message]));
    const id = context.req.param("id");
    if (archived) {
      const references = await db.prepare(`SELECT
          (SELECT COUNT(*) FROM placements WHERE media_id = ? AND page_revision_id IS NOT NULL) +
          (SELECT COUNT(*) FROM menu_items WHERE image_id = ? AND archived_at IS NULL) +
          (SELECT COUNT(*) FROM media_replacement_projection WHERE new_media_id = ?) AS count`)
        .bind(id, id, id).first<{ count: number }>();
      if ((references?.count ?? 0) > 0) return apiFailure(context, "CONFLICT", "This image is still used by content or a replacement mapping. Replace or remove the relevant placements before archiving it.", 409);
    } else {
      const replacement = await db.prepare("SELECT 1 AS found FROM media_replacements WHERE old_media_id = ? LIMIT 1")
        .bind(context.req.param("id")).first();
      if (replacement) return apiFailure(context, "CONFLICT", "This image has an approved replacement. Restore the replacement asset instead.", 409);
    }
    const revision = parsed.data.expectedRevision + 1;
    const now = new Date().toISOString();
    const stateGuard = archived ? `archived_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM placements WHERE media_id = media_asset_records.asset_id AND page_revision_id IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM menu_items WHERE image_id = media_asset_records.asset_id AND archived_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM media_replacement_projection WHERE new_media_id = media_asset_records.asset_id)`
      : `archived_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM media_replacements WHERE old_media_id = media_asset_records.asset_id)`;
    try {
      const result = await db.batch([
        db.prepare(`UPDATE media_asset_records SET archived_at = ?, metadata_revision = ?
          WHERE asset_id = ? AND metadata_revision = ? AND ${stateGuard}`)
          .bind(archived ? now : null, revision, id, parsed.data.expectedRevision),
        db.prepare(`INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
          SELECT ?, ?, ?, 'media_asset', ?, ?, ?, ? WHERE changes() = 1 AND EXISTS (SELECT 1 FROM media_asset_records WHERE asset_id = ? AND metadata_revision = ? AND archived_at ${archived ? "IS NOT NULL" : "IS NULL"})`)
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
             preparation_station AS preparationStation,
             created_at AS createdAt, published_at AS publishedAt
      FROM menu_item_revisions WHERE item_id = ? ORDER BY revision DESC
    `).bind(itemId).all<{
      revision: number; state: "draft" | "review" | "approved" | "published" | "archived";
      preparationStation: "food" | "beverage" | null;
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
  const body = await readAdminJson(context);
  if (body instanceof Response) return body;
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
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json, state, author_id, created_at)
        VALUES (?, 1, ?, ?, 'THB', ?, ?, ?, ?, ?, 'draft', ?, ?)`)
        .bind(id, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, input.preparationStation,
          JSON.stringify(input.optionChoices), access.user.id, now),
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
  const body = await readAdminJson(context);
  if (body instanceof Response) return body;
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
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json, state, author_id, created_at)
        SELECT ?, ?, ?, ?, 'THB', ?, ?, ?, ?, ?, 'draft', ?, ?
        WHERE EXISTS (SELECT 1 FROM menu_items WHERE id = ? AND revision = ?)`)
        .bind(id, revision, input.categoryId, priceSatang, Number(input.available), Number(input.soldOut), input.imageId, input.preparationStation,
          JSON.stringify(input.optionChoices), access.user.id, now, id, revision),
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
    const body = await readAdminJson(context);
    if (body instanceof Response) return body;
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
  const body = await readAdminJson(context);
  if (body instanceof Response) return body;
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
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id,
         preparation_station, option_choices_json, state, author_id, created_at)
        SELECT item.id, ?, source.category_id, source.price_satang, source.currency, source.available,
          source.sold_out, source.image_id, source.preparation_station, source.option_choices_json, 'archived', ?, ?
        FROM menu_items item JOIN menu_item_revisions source
          ON source.item_id = item.id AND source.revision = ?
        WHERE item.id = ? AND item.revision = ?`)
        .bind(revision, access.user.id, now, expectedRevision, id, expectedRevision),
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
  const body = await readAdminJson(context);
  if (body instanceof Response) return body;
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
        (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json, state, author_id, created_at, approved_at, published_at)
        SELECT item_id, ?, category_id, price_satang, currency, available, sold_out, image_id, preparation_station, option_choices_json, 'published', ?, ?, ?, ?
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

async function authorizeProtectedPages(
  context: RequestContext,
  capability: string,
  mutation = false,
): Promise<(Actor & { executionScope: "protected_actual" }) | Response> {
  const featureEnabled = String(context.env.PROTECTED_CMS_ENABLED) === "true";
  const actor = await getProtectedActor(context, featureEnabled, capability, mutation, "configuration");
  if (actor instanceof Response) return actor;
  if (actor.user.role !== "owner" && actor.user.role !== "manager") {
    return apiFailure(context, "FORBIDDEN", "This account cannot manage restaurant content.", 403);
  }
  return actor;
}

function pageAudit(
  db: D1Database,
  actor: Actor,
  action: string,
  slug: string,
  locale: "th" | "en",
  requestId: string,
  now: string,
  revision: number,
  state: "draft" | "review" | "published",
  approvalState: "none" | "pending" | "approved",
  pageId?: string,
  revisionId?: string,
) {
  return db.prepare(`INSERT INTO audit_events
    (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    SELECT ?, ?, ?, 'page', ?, ?, ?, ? WHERE EXISTS (
      SELECT 1 FROM protected_page_routes route
      JOIN pages page ON page.id = route.page_id AND page.is_synthetic = 0
      JOIN content_page_revisions content ON content.page_id = page.id AND content.is_synthetic = 0
      WHERE route.public_slug = ? AND content.locale = ? AND content.revision = ?
        AND content.state = ? AND content.approval_state = ?
        AND content.revision = (SELECT MAX(latest.revision) FROM content_page_revisions latest
          WHERE latest.page_id = page.id AND latest.locale = content.locale AND latest.is_synthetic = 0)
        AND (? IS NULL OR page.id = ?) AND (? IS NULL OR content.id = ?)
    ) AND NOT EXISTS (
      SELECT 1 FROM audit_events prior WHERE prior.action = ? AND prior.entity_type = 'page'
        AND prior.entity_id = ? AND prior.details_json = ?
    )`).bind(...[
    crypto.randomUUID(), actor.user.id, action, slug, requestId, now, JSON.stringify({ revision, locale }),
    slug, locale, revision, state, approvalState, pageId ?? null, pageId ?? null, revisionId ?? null, revisionId ?? null,
    action, slug, JSON.stringify({ revision, locale }),
  ]);
}

async function protectedPageConflict(
  context: RequestContext,
  db: D1Database,
  slug: string,
  expectedRevision?: number,
  locale?: "th" | "en",
) {
  try {
    const current = await db.prepare(`SELECT MAX(content.revision) AS revision
      FROM protected_page_routes route
      JOIN pages page ON page.id = route.page_id AND page.is_synthetic = 0
      LEFT JOIN content_page_revisions content ON content.page_id = page.id AND content.is_synthetic = 0
        AND (? IS NULL OR content.locale = ?)
      WHERE route.public_slug = ? GROUP BY page.id`).bind(locale ?? null, locale ?? null, slug).first<{ revision: number | null }>();
    if (!current) return apiFailure(context, "NOT_FOUND", "The requested resource was not found.", 404);
    if (expectedRevision !== undefined && current.revision !== expectedRevision) {
      return apiFailure(context, "CONFLICT", "The page changed. Reload it before saving.", 409);
    }
    return unavailable(context);
  } catch {
    return unavailable(context);
  }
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

async function readAdminJson(context: RequestContext): Promise<unknown | Response> {
  if (!context.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return apiFailure(context, "INVALID_REQUEST", "A JSON request body is required.", 400);
  }
  const body = await readBoundedJsonBody(context.req.raw, 256 * 1024);
  if (body.kind === "too-large") return apiFailure(context, "PAYLOAD_TOO_LARGE", "The request body is too large.", 413);
  return body.kind === "valid" ? body.value : null;
}

function unavailable(context: RequestContext) {
  console.error(JSON.stringify({ level: "error", code: "ADMIN_DATA_UNAVAILABLE", requestId: context.get("requestId") }));
  return apiFailure(context, "SERVICE_UNAVAILABLE", "The local management data is temporarily unavailable.", 503);
}

function randomSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string | Uint8Array) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer as ArrayBuffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readBoundedBody(stream: ReadableStream<Uint8Array> | null, expectedBytes: number) {
  if (!stream || expectedBytes <= 0) return null;
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > expectedBytes) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } catch { return null; }
  if (length !== expectedBytes) return null;
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
