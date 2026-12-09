import { z } from "zod";
import { CuratedAltSchema, CuratedCopySchema, CuratedDetailsSchema, CuratedIdSchema, CuratedLocaleSchema, CuratedPageSchema, CuratedPageSlugSchema,
  CuratedShaSchema, type CuratedLocale, type CuratedPageSlug } from "./shared/staging-curated-content";

// Only the staging wrapper imports this module. The R2 inventory is managed
// independently of Git; never accept an object key, external image URL or a
// bucket selector from a request or a manifest.
export const curatedManifestKey = "staging-preview/customer-content/v1/manifest.json";
const photoPrefix = "staging-preview/customer-content/v1/photos/";
const manifestLimit = 192 * 1024;
const photoLimit = 3 * 1024 * 1024;
const reviewRef = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/);
const reviewed = z.object({ status: z.literal("cleared-for-private-preview"), reference: reviewRef }).strict();
const page = z.object({ slug: CuratedPageSlugSchema, th: CuratedCopySchema, en: CuratedCopySchema,
  corroboration: reviewed, placements: z.array(z.object({ photoId: CuratedIdSchema, review: reviewed }).strict()).max(60) }).strict();
const detailsFields = CuratedDetailsSchema.omit({ source: true, locale: true });
const photo = z.object({
  id: CuratedIdSchema, sha256: CuratedShaSchema, bytes: z.number().int().min(20).max(photoLimit),
  width: z.number().int().min(1).max(2400), height: z.number().int().min(1).max(2400),
  alt: z.object({ th: CuratedAltSchema, en: CuratedAltSchema }).strict(),
  kind: z.literal("restaurant-photo"), format: z.literal("webp-derivative"),
  sponsor: z.literal("approved"), venue: z.literal("verified"), people: z.literal("no-identifiable-people"),
  watermark: z.literal("clear"), review: reviewed,
}).strict();
export const CuratedManifestSchema = z.object({
  version: z.literal(1), review: reviewed,
  pages: z.array(page).max(5),
  details: z.object({ corroboration: reviewed, th: detailsFields, en: detailsFields }).strict().nullable(),
  photos: z.array(photo).max(60),
}).strict().superRefine((value, context) => {
  const invalid = (message: string) => context.addIssue({ code: "custom", message });
  const ids = new Set(value.photos.map((asset) => asset.id));
  if (ids.size !== value.photos.length || new Set(value.photos.map((asset) => asset.sha256)).size !== value.photos.length) invalid("Duplicate photo inventory");
  if (new Set(value.pages.map((entry) => entry.slug)).size !== value.pages.length) invalid("Duplicate page inventory");
  const referenced = new Set<string>();
  for (const entry of value.pages) {
    if (new Set(entry.placements.map((placement) => placement.photoId)).size !== entry.placements.length || entry.placements.some((placement) => !ids.has(placement.photoId))) invalid("Invalid reviewed placement");
    for (const placement of entry.placements) referenced.add(placement.photoId);
    if ((!entry.th.paragraphs.length || !entry.en.paragraphs.length) && !entry.placements.length) invalid("Empty curated page");
  }
  if (referenced.size !== ids.size) invalid("Unplaced photo inventory");
  if (value.details) {
    const { th, en } = value.details;
    if (th.phone !== en.phone || th.directionsUrl !== en.directionsUrl
      || JSON.stringify(th.socialLinks) !== JSON.stringify(en.socialLinks)
      || JSON.stringify([...th.openingHours].sort((a, b) => a.weekday - b.weekday)) !== JSON.stringify([...en.openingHours].sort((a, b) => a.weekday - b.weekday))) invalid("Inconsistent business facts across languages");
  }
});

type Route = { kind: "page"; slug: CuratedPageSlug; locale: CuratedLocale }
  | { kind: "details"; locale: CuratedLocale }
  | { kind: "photo"; slug: CuratedPageSlug; locale: CuratedLocale; id: string; sha256: string };
const missing = () => Response.json({ status: "not_found" }, { status: 404 });
const unavailable = () => Response.json({ status: "unavailable" }, { status: 503 });

function routeFor(path: string): Route | null {
  const parts = path.split("/");
  if (parts.slice(0, 5).join("/") !== "/api/v1/staging-preview/curated") return null;
  if (parts[5] === "details" && parts.length === 7) {
    const locale = CuratedLocaleSchema.safeParse(parts[6]);
    return locale.success ? { kind: "details", locale: locale.data } : null;
  }
  if ((parts[5] === "page" && parts.length === 8) || (parts[5] === "photo" && parts.length === 10)) {
    const slug = CuratedPageSlugSchema.safeParse(parts[6]);
    const locale = CuratedLocaleSchema.safeParse(parts[7]);
    if (!slug.success || !locale.success) return null;
    if (parts[5] === "page") return { kind: "page", slug: slug.data, locale: locale.data };
    const id = CuratedIdSchema.safeParse(parts[8]);
    const hash = /^([a-f0-9]{64})\.webp$/.exec(parts[9]);
    return id.success && hash ? { kind: "photo", slug: slug.data, locale: locale.data, id: id.data, sha256: hash[1] } : null;
  }
  return null;
}

async function genuinelyEmpty(db: D1Database, route: Route): Promise<boolean> {
  // A missing projection can also mean an unapproved or damaged publication.
  // Do not replace a published-but-hidden profile, an archived page, or a
  // publication pointer that exists but cannot be projected.
  if (route.kind === "details") {
    return !(await db.prepare(`SELECT 1 AS present FROM settings_revisions revision
      LEFT JOIN users author ON author.id = revision.author_id
      WHERE revision.setting_key = 'restaurant_profile' AND revision.state = 'published'
        AND (author.is_synthetic = 0 OR author.id IS NULL) LIMIT 1`).first());
  }
  return !(await db.prepare(`SELECT 1 AS present FROM protected_page_routes route
    JOIN pages page ON page.id = route.page_id AND page.is_synthetic = 0
    WHERE route.public_slug = ? AND (page.archived_at IS NOT NULL
      OR EXISTS (SELECT 1 FROM page_publications publication WHERE publication.page_id = page.id AND publication.locale = ?)
      OR EXISTS (SELECT 1 FROM content_page_revisions revision WHERE revision.page_id = page.id
        AND revision.locale = ? AND revision.state = 'published')) LIMIT 1`)
    .bind(route.slug, route.locale, route.locale).first());
}

async function boundedObject(bucket: Pick<R2Bucket, "get">, key: string, maxBytes: number, mime: string, exactSize?: number) {
  const object = await bucket.get(key);
  if (!object) return null;
  if (!Number.isSafeInteger(object.size) || object.size < 1 || object.size > maxBytes
    || (exactSize !== undefined && object.size !== exactSize) || object.httpMetadata?.contentType !== mime) throw new Error("Invalid private object");
  const bytes = await object.arrayBuffer();
  if (bytes.byteLength !== object.size) throw new Error("Invalid private object length");
  return bytes;
}

// Accept only a bounded still-image derivative container, without EXIF, XMP,
// embedded ICC profiles, animation or trailing data. This is a container and
// dimension check, not image decoding or independent content review.
function webpContainer(bytes: ArrayBuffer, width: number, height: number): boolean {
  const data = new Uint8Array(bytes);
  const view = new DataView(bytes);
  const tag = (offset: number) => String.fromCharCode(...data.subarray(offset, offset + 4));
  if (data.length < 20 || tag(0) !== "RIFF" || tag(8) !== "WEBP" || view.getUint32(4, true) + 8 !== data.length) return false;
  let offset = 12, image = false, extended = false, alpha = false, alphaAllowed = false;
  const u24 = (at: number) => data[at] | data[at + 1] << 8 | data[at + 2] << 16;
  while (offset < data.length) {
    if (offset + 8 > data.length) return false;
    const kind = tag(offset), length = view.getUint32(offset + 4, true), start = offset + 8;
    const next = start + length + (length % 2);
    if (next > data.length || (length % 2 && data[next - 1] !== 0) || image) return false;
    if (kind === "VP8X") {
      if (offset !== 12 || length !== 10 || (data[start] & ~0x10) !== 0
        || data[start + 1] || data[start + 2] || data[start + 3]
        || u24(start + 4) + 1 !== width || u24(start + 7) + 1 !== height) return false;
      extended = true;
      alphaAllowed = (data[start] & 0x10) !== 0;
    } else if (kind === "ALPH") {
      if (!extended || !alphaAllowed || alpha || length < 2) return false;
      alpha = true;
    } else if (kind === "VP8 ") {
      if (length < 10 || (data[start] & 1) || data[start + 3] !== 0x9d || data[start + 4] !== 1 || data[start + 5] !== 0x2a
        || (view.getUint16(start + 6, true) & 0x3fff) !== width || (view.getUint16(start + 8, true) & 0x3fff) !== height
        || (extended && alpha !== alphaAllowed)) return false;
      image = true;
    } else if (kind === "VP8L") {
      if (alpha || length < 5 || data[start] !== 0x2f) return false;
      const bits = view.getUint32(start + 1, true);
      if ((bits >>> 29) !== 0 || (bits & 0x3fff) + 1 !== width || ((bits >>> 14) & 0x3fff) + 1 !== height) return false;
      image = true;
    } else return false;
    offset = next;
  }
  return image && offset === data.length;
}

/** Only invoked after the authenticated, named staging wrapper has validated its profile. */
export async function stagingCuratedContentResponse(url: URL, db: D1Database, bucket: Pick<R2Bucket, "get">): Promise<Response> {
  try {
    const route = routeFor(url.pathname);
    if (!route || url.search) return missing();
    if (!await genuinelyEmpty(db, route)) return missing();
    const raw = await boundedObject(bucket, curatedManifestKey, manifestLimit, "application/json");
    if (!raw) return missing();
    const manifest = CuratedManifestSchema.safeParse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)));
    if (!manifest.success) return unavailable();
    const { data } = manifest;
    if (route.kind === "details") {
      return data.details ? Response.json(CuratedDetailsSchema.parse({ ...data.details[route.locale], locale: route.locale, source: "reviewed-private-staging" })) : missing();
    }
    const entry = data.pages.find((candidate) => candidate.slug === route.slug);
    if (!entry) return missing();
    const inventory = data.photos.filter((asset) => entry.placements.some((placement) => placement.photoId === asset.id));
    if (route.kind === "photo") {
      const asset = inventory.find((candidate) => candidate.id === route.id && candidate.sha256 === route.sha256);
      if (!asset) return missing();
      const bytes = await boundedObject(bucket, `${photoPrefix}${asset.sha256}.webp`, photoLimit, "image/webp", asset.bytes);
      if (!bytes || !webpContainer(bytes, asset.width, asset.height)) return unavailable();
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (digest !== asset.sha256) return unavailable();
      return new Response(bytes, { headers: { "Content-Type": "image/webp", "Content-Length": String(bytes.byteLength), "Content-Disposition": "inline" } });
    }
    const photos = entry.placements.map(({ photoId: id }) => {
      const asset = inventory.find((candidate) => candidate.id === id);
      if (!asset) throw new Error("Invalid reviewed placement");
      return { id, alt: asset.alt[route.locale], width: asset.width, height: asset.height,
        src: `/api/v1/staging-preview/curated/photo/${route.slug}/${route.locale}/${id}/${asset.sha256}.webp` };
    });
    return Response.json(CuratedPageSchema.parse({ ...entry[route.locale], slug: route.slug, locale: route.locale, photos, source: "reviewed-private-staging" }));
  } catch { return unavailable(); }
}
