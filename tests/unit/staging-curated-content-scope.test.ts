import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, expect, it, vi } from "vitest";
import app from "../../src/worker";
import { createStagingPreviewWorker } from "../../src/staging-preview-worker";
import { CuratedManifestSchema, curatedManifestKey } from "../../src/staging-curated-content";
import { CuratedPageSchema } from "../../src/shared/staging-curated-content";

const origin = "https://staging-nonna.admin-developer4562.workers.dev";
const prefix = "/api/v1/staging-preview/curated";
const storyPath = `${prefix}/page/our-story/en`;
const galleryPath = `${prefix}/page/gallery/en`;
const detailsPath = `${prefix}/details/en`;
// Test-only, generated 2x2 solid-color lossless WebP; never restaurant media.
const picture = Uint8Array.from(Buffer.from("UklGRh4AAABXRUJQVlA4TBEAAAAvAUAAAAdQlFKUp/+BiOh/AAA=", "base64"));
const pictureHash = createHash("sha256").update(picture).digest("hex");
const photoKey = `staging-preview/customer-content/v1/photos/${pictureHash}.webp`;
const photoPath = `${prefix}/photo/gallery/en/test-image/${pictureHash}.webp`;
const review = { status: "cleared-for-private-preview", reference: "test-only-review" };
const dates = Array.from({ length: 7 }, (_, weekday) => ({ weekday, status: "closed", opensAt: null, closesAt: null }));
const details = { displayName: "Test venue", address: "Test-only address", phone: null, parking: null,
  directionsUrl: null, socialLinks: { facebook: null, instagram: null, line: null, tiktok: null }, openingHours: dates };
function inventory() {
  return { version: 1, review,
    pages: [
      { slug: "our-story", th: { title: "ทดสอบ", paragraphs: ["ข้อมูลทดสอบ"] }, en: { title: "Test story", paragraphs: ["Fictional test text"] }, corroboration: review, placements: [] },
      { slug: "gallery", th: { title: "ทดสอบภาพ", paragraphs: [] }, en: { title: "Test gallery", paragraphs: [] }, corroboration: review,
        placements: [{ photoId: "test-image", review }] },
    ], details: { corroboration: review, th: details, en: details },
    photos: [{ id: "test-image", sha256: pictureHash, bytes: picture.length, width: 2, height: 2,
      alt: { th: "สีทดสอบ", en: "Test color swatch" }, kind: "restaurant-photo", format: "webp-derivative",
      sponsor: "approved", venue: "verified", people: "no-identifiable-people", watermark: "clear", review }],
  };
}
function object(bytes: Uint8Array, contentType: string) {
  return { size: bytes.byteLength, httpMetadata: { contentType }, arrayBuffer: async () => Uint8Array.from(bytes).buffer };
}
const databases: DatabaseSync[] = [];
afterEach(() => { for (const db of databases.splice(0)) db.close(); });

class ReadStatement {
  constructor(private readonly sqlite: DatabaseSync, private readonly sql: string, private readonly args: SQLInputValue[] = []) {}
  bind(...args: SQLInputValue[]) { return new ReadStatement(this.sqlite, this.sql, args); }
  async first() { return this.sqlite.prepare(this.sql).get(...this.args) ?? null; }
}
function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  databases.push(sqlite);
  sqlite.exec("PRAGMA foreign_keys=ON");
  const directory = join(process.cwd(), "migrations");
  for (const name of readdirSync(directory).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort()) {
    sqlite.exec(readFileSync(join(directory, name), "utf8"));
  }
  const prepare = vi.fn((sql: string) => new ReadStatement(sqlite, sql));
  const stored = new Map<string, ReturnType<typeof object>>();
  const putFixture = (value: unknown) => stored.set(curatedManifestKey, object(new TextEncoder().encode(JSON.stringify(value)), "application/json"));
  putFixture(inventory());
  stored.set(photoKey, object(picture, "image/webp"));
  const get = vi.fn(async (key: string) => stored.get(key) ?? null);
  const assets = vi.fn();
  const bucket = { list: async () => ({ objects: [] }) };
  const secret = createHash("sha256").update(crypto.randomUUID()).digest("hex");
  const env = { APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging",
    DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: "false", STAGING_PREVIEW_WEBSITE_ENABLED: "true",
    STAGING_PREVIEW_ACCESS_SECRET: secret, DB: { prepare }, ASSETS: { fetch: assets }, MEDIA: bucket, PRIVATE_MEDIA: { get }, BACKUPS: bucket,
  } as unknown as Parameters<ReturnType<typeof createStagingPreviewWorker>["fetch"]>[1];
  const dispatch = vi.fn(async () => new Response(null, { status: 404 }));
  const wrapper = createStagingPreviewWorker(dispatch);
  const request = (path: string, method = "GET", host = origin) => new Request(host + path, { method, headers: { Authorization: `Basic ${btoa(`preview:${secret}`)}` } });
  return { sqlite, env, wrapper, request, get, prepare, dispatch, stored, putFixture };
}

it("never reads curated objects before the named, opted-in Preview authentication wall", async () => {
  const { env, wrapper, request, get, prepare, dispatch } = fixture();
  expect((await wrapper.fetch(new Request(origin + storyPath), env)).status).toBe(401);
  expect((await wrapper.fetch(new Request(origin + photoPath), env)).status).toBe(401);
  expect((await wrapper.fetch(request(storyPath), { ...env, STAGING_PREVIEW_WEBSITE_ENABLED: "false" })).status).toBe(404);
  expect((await wrapper.fetch(request(storyPath, "POST"), env)).status).toBe(404);
  expect((await wrapper.fetch(request(storyPath + "?key=anything"), env)).status).toBe(404);
  expect((await wrapper.fetch(request(`${prefix}/photo/gallery/en/test-image/not-an-approved-object.webp`), env)).status).toBe(404);
  expect((await wrapper.fetch(request(storyPath, "GET", "https://unrelated.example"), env)).status).toBe(503);
  expect((await wrapper.fetch(request(storyPath), { ...env, APP_ENV: "production" } as unknown as typeof env)).status).toBe(503);
  expect(get).not.toHaveBeenCalled();
  expect(prepare).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
  expect((await app.fetch(request(storyPath), env)).status).toBe(404);
  expect((await app.fetch(request(photoPath), { ...env, APP_ENV: "production" } as unknown as typeof env)).status).toBe(404);
  expect(get).not.toHaveBeenCalled();
});

it("returns only sanitized reviewed projections and exact digest-bound photo placements", async () => {
  const { env, wrapper, request, get, dispatch } = fixture();
  const story = await wrapper.fetch(request(storyPath), env);
  expect(story.status).toBe(200);
  expect(story.headers.get("Cache-Control")).toContain("no-store");
  expect(story.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
  expect(await story.json()).toEqual({ slug: "our-story", locale: "en", title: "Test story", paragraphs: ["Fictional test text"], photos: [], source: "reviewed-private-staging" });
  const gallery = CuratedPageSchema.parse(await (await wrapper.fetch(request(galleryPath), env)).json());
  expect(gallery.photos).toEqual([{ id: "test-image", alt: "Test color swatch", width: 2, height: 2, src: photoPath }]);
  const contact = await wrapper.fetch(request(detailsPath), env);
  expect(await contact.json()).toEqual({ ...details, source: "reviewed-private-staging", locale: "en" });
  const denied = await wrapper.fetch(request(photoPath.replace("/gallery/", "/our-story/")), env);
  expect(denied.status).toBe(404);
  expect((await wrapper.fetch(request(photoPath.replace(pictureHash, "f".repeat(64))), env)).status).toBe(404);
  expect(get.mock.calls.every(([key]) => key === curatedManifestKey)).toBe(true);
  const photo = await wrapper.fetch(request(photoPath), env);
  expect(photo.status).toBe(200);
  expect(photo.headers.get("Content-Type")).toBe("image/webp");
  expect(photo.headers.get("Cache-Control")).toContain("private");
  expect(photo.headers.get("Cache-Control")).toContain("no-store");
  expect(new Uint8Array(await photo.arrayBuffer())).toEqual(picture);
  expect(get.mock.calls.at(-1)).toEqual([photoKey]);
  expect(dispatch).not.toHaveBeenCalled();
});

it("defers to existing published CMS state and never masks withdrawn or unavailable publications", async () => {
  const { sqlite, env, wrapper, request, get } = fixture();
  const now = new Date().toISOString();
  // Actual-shaped but fictional records confined to this disposable test DB.
  sqlite.prepare(`INSERT INTO users (id,email,display_name,role,status,auth_provider,created_at,updated_at,is_synthetic)
    VALUES ('fixture-editor','fixture-editor@example.test','Test editor','owner','active','development',?,?,0)`).run(now, now);
  sqlite.prepare(`INSERT INTO pages (id,slug,kind,created_at,updated_at,is_synthetic) VALUES ('fixture-page','internal-fixture-page','page',?,?,0)`).run(now, now);
  sqlite.prepare(`INSERT INTO protected_page_routes (page_id,public_slug,created_by,created_at) VALUES ('fixture-page','our-story','fixture-editor',?)`).run(now);
  sqlite.prepare(`INSERT INTO content_page_revisions (id,slug,locale,revision,state,title,content_json,created_at,published_at,page_id,seo_json,author_id,approval_state,is_synthetic)
    VALUES ('fixture-revision','internal-fixture-page','en',1,'published','Test published title','{}',?,?,'fixture-page','{}','fixture-editor','approved',0)`).run(now, now);
  sqlite.prepare(`INSERT INTO page_publications (page_id,locale,revision_id,published_at) VALUES ('fixture-page','en','fixture-revision',?)`).run(now);
  expect((await wrapper.fetch(request(storyPath), env)).status).toBe(404);
  // A published profile that is not projectable is not permission to substitute a fallback.
  sqlite.prepare(`INSERT INTO settings_revisions (id,setting_key,revision,value_json,state,author_id,created_at,published_at)
    VALUES ('fixture-settings','restaurant_profile',1,'{}','published','fixture-editor',?,?)`).run(now, now);
  expect((await wrapper.fetch(request(detailsPath), env)).status).toBe(404);
  expect(get).not.toHaveBeenCalled();
  sqlite.prepare("UPDATE pages SET archived_at=? WHERE id='fixture-page'").run(now);
  expect((await wrapper.fetch(request(`${prefix}/page/our-story/th`), env)).status).toBe(404);
  expect(get).not.toHaveBeenCalled();
  const unavailable = { ...env, DB: { prepare() { throw new Error("database unavailable"); } } } as unknown as typeof env;
  expect((await wrapper.fetch(request(galleryPath), unavailable)).status).toBe(503);
  expect(get).not.toHaveBeenCalled();
});

it("fails closed for unreviewed content, unapproved media, oversized objects and mismatching derivatives", async () => {
  const { env, wrapper, request, stored, putFixture, get } = fixture();
  const manifest = inventory();
  expect(CuratedManifestSchema.safeParse(manifest).success).toBe(true);
  expect(CuratedManifestSchema.safeParse({ ...manifest, photos: [{ ...manifest.photos[0], kind: "payment-qr" }] }).success).toBe(false);
  expect(CuratedManifestSchema.safeParse({ ...manifest, photos: [{ ...manifest.photos[0], people: "unreviewed" }] }).success).toBe(false);
  expect(CuratedManifestSchema.safeParse({ ...manifest, photos: [{ ...manifest.photos[0], watermark: "uncertain" }] }).success).toBe(false);
  expect(CuratedManifestSchema.safeParse({ ...manifest, photos: [{ ...manifest.photos[0], objectKey: "unapproved-key" }] }).success).toBe(false);
  expect(CuratedManifestSchema.safeParse({ ...manifest, pages: [{ ...manifest.pages[0], corroboration: { ...review, status: "pending" } }] }).success).toBe(false);
  putFixture({ ...manifest, photos: [{ ...manifest.photos[0], sponsor: "pending" }] });
  expect((await wrapper.fetch(request(galleryPath), env)).status).toBe(503);
  expect(get.mock.calls.every(([key]) => key === curatedManifestKey)).toBe(true);
  putFixture(manifest);
  const oversized = vi.fn(async () => new ArrayBuffer(0));
  stored.set(curatedManifestKey, { size: 192 * 1024 + 1, httpMetadata: { contentType: "application/json" }, arrayBuffer: oversized });
  expect((await wrapper.fetch(request(storyPath), env)).status).toBe(503);
  expect(oversized).not.toHaveBeenCalled();
  putFixture(manifest);
  const changed = picture.slice(); changed[changed.length - 2] ^= 1;
  stored.set(photoKey, object(changed, "image/webp"));
  expect((await wrapper.fetch(request(photoPath), env)).status).toBe(503);
  stored.delete(photoKey);
  expect((await wrapper.fetch(request(photoPath), env)).status).toBe(503);
  stored.delete(curatedManifestKey);
  expect((await wrapper.fetch(request(storyPath), env)).status).toBe(404);
});
