import type { RuntimeEnvironment } from "./environment-policy";

// This capability is attached to a fresh per-request bindings object only by
// the authenticated Preview wrapper. No header, cookie, query, or env flag
// alone grants it; the ordinary production publication policy is unchanged.
const authorizedBindings = new WeakSet<object>();

export function namedStagingPreviewUrl(url: URL): boolean {
  return url.protocol === "https:" && !url.port && !url.username && !url.password
    && /^(?:staging|[a-f0-9]{8})-nonna\.admin-developer4562\.workers\.dev$/.test(url.hostname);
}

export function grantStagingWebsiteRead(env: RuntimeEnvironment, url: URL): void {
  if (namedStagingPreviewUrl(url) && env.APP_ENV === "staging" && env.APP_LIFECYCLE === "maintenance"
    && env.DATA_PROVENANCE === "isolated" && env.RESOURCE_SCOPE === "staging" && env.DEV_AUTH_ENABLED === "false") {
    authorizedBindings.add(env);
  }
}

export function stagingWebsiteReadAuthorized(env: RuntimeEnvironment): boolean {
  return authorizedBindings.has(env) && env.APP_ENV === "staging" && env.APP_LIFECYCLE === "maintenance"
    && env.DATA_PROVENANCE === "isolated" && env.RESOURCE_SCOPE === "staging" && env.DEV_AUTH_ENABLED === "false";
}

export function stagingWebsiteProjection(path: string, method: string): boolean {
  return method === "GET" && /^\/api\/v1\/public\/(?:menu|site-navigation|restaurant-settings|experiences|pages\/[a-z0-9-]{1,80})$/.test(path);
}

// Preview media is limited to owner-approved assets actually referenced by a
// published actual menu revision or page placement. Never expose a payment QR
// merely because it has media approval. The alias `asset` is used by callers.
const mediaScope = `
  AND EXISTS (SELECT 1 FROM users owner WHERE owner.id = asset.approval_actor
    AND owner.role = 'owner' AND owner.is_synthetic = 0)
  AND (EXISTS (SELECT 1 FROM menu_items item
    JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = item.published_revision
    JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = 0
    JOIN menu_category_revisions category_revision ON category_revision.category_id = category.id
      AND category_revision.revision = category.published_revision AND category_revision.state = 'published' AND category_revision.active = 1
    WHERE item.is_synthetic = 0 AND item.archived_at IS NULL AND revision.state = 'published'
      AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
      AND asset.asset_id = COALESCE((SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = revision.image_id), revision.image_id))
    OR EXISTS (SELECT 1 FROM placements placement
      JOIN content_page_revisions revision ON revision.id = placement.page_revision_id
      JOIN page_publications publication ON publication.revision_id = revision.id AND publication.page_id = revision.page_id AND publication.locale = revision.locale
      JOIN pages page ON page.id = revision.page_id AND page.is_synthetic = 0 AND page.archived_at IS NULL
      JOIN protected_page_routes route ON route.page_id = page.id
      WHERE revision.is_synthetic = 0 AND revision.state = 'published' AND revision.approval_state = 'approved'
        AND asset.asset_id = COALESCE((SELECT new_media_id FROM media_replacement_projection WHERE old_media_id = placement.media_id), placement.media_id)))
  AND NOT EXISTS (SELECT 1 FROM settings_revisions settings JOIN users author ON author.id = settings.author_id AND author.is_synthetic = 0
    WHERE settings.setting_key = 'restaurant_profile' AND settings.state = 'published'
      AND asset.asset_id = COALESCE((SELECT new_media_id FROM media_replacement_projection
        WHERE old_media_id = json_extract(settings.value_json, '$.paymentPolicy.officialQrMediaAssetId')),
        json_extract(settings.value_json, '$.paymentPolicy.officialQrMediaAssetId')))`;

export function stagingWebsiteMediaScope(alias: "asset" | "media" = "asset"): string {
  return alias === "asset" ? mediaScope : mediaScope.replaceAll("asset.", "media.");
}
