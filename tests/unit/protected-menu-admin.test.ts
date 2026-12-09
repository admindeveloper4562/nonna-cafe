import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { assumeAttestedProductOwner } from "./helpers/assume-attested-product-owner";
import { digest } from "../../src/modules/auth";
import worker from "../../src/worker";
import { expect, it } from "vitest";

const host = "https://staging-nonna.example.test";

function actualCategory() {
  return {
    id: "actual-category", slug: "noodles", revision: 1, publishedRevision: 1,
    sortOrder: 0, active: 1, state: "published", thName: "ก๋วยเตี๋ยว", thDescription: "",
    enName: "Noodles", enDescription: "",
  };
}

function actualItem() {
  return {
    id: "actual-item", slug: "noodle-soup", categoryId: "actual-category", categoryName: "ก๋วยเตี๋ยว",
    priceSatang: 12500, preparationStation: "food", available: 1, soldOut: 0, imageId: null,
    revision: 1, publishedRevision: 1, state: "published", thName: "ก๋วยเตี๋ยว", thDescription: "",
    thAllergenNote: null, optionChoicesJson: "[]", enName: "Noodle soup", enDescription: "",
    enAllergenNote: null,
  };
}

async function setup(options: { cms?: string; auth?: string; role?: "owner" | "manager"; firstChange?: number; archiveDb?: DatabaseSync; beforeArchive?: () => void; mutationDb?: DatabaseSync; beforeMutation?: () => void } = {}) {
  const email = options.role === "manager" ? "manager@example.test" : "owner@example.test";
  const queries: Array<{ sql: string; values: unknown[] }> = [];
  const batches: Array<Array<{ sql: string; values: unknown[] }>> = [];
  const session = {
    sessionId: "session-1", csrfToken: "csrf-token-123456789012345678901234", authMethod: "email_password",
    verifiedEmailHash: await digest(email), id: `${options.role ?? "owner"}-1`, email, displayName: "Test account",
    role: options.role ?? "owner",
  };
  const DB = {
    prepare(sql: string) {
      const query = { sql, values: [] as unknown[], bind(...values: unknown[]) { this.values = values; return this; } };
      queries.push(query);
      return {
        sql,
        get values() { return query.values; },
        bind(...values: unknown[]) { query.values = values; return this; },
        async first<T>() {
          if (sql.includes("SELECT s.id AS sessionId")) return session as T;
          if (sql.includes("FROM role_permissions")) return null;
          if (options.archiveDb && sql.includes("FROM menu_items") && sql.includes("archived_at IS NULL")) {
            return (options.archiveDb.prepare(sql).get(...query.values as SQLInputValue[]) as T) ?? null;
          }
          if (sql.includes("FROM menu_categories WHERE id = ? AND is_synthetic = 0")) return { found: 1 } as T;
          if (sql.includes("FROM menu_items WHERE id = ? AND is_synthetic = 0 AND revision = ?")) return { id: "actual-item" } as T;
          if (options.mutationDb && sql.includes("FROM audit_events")) {
            return (options.mutationDb.prepare(sql).get(...query.values as SQLInputValue[]) as T) ?? null;
          }
          if (sql.includes("FROM audit_events WHERE entity_id = ? AND request_id = ?")) return { found: 1 } as T;
          if (sql.includes("FROM menu_items WHERE slug = ?")) return null;
          if (sql.includes("FROM media_asset_records WHERE asset_id = ?")) return null;
          return null;
        },
        async all<T>() {
          if (sql.includes("FROM role_permissions")) return { results: [{ capability: "*" }] as T[] };
          if (sql.includes("FROM menu_categories category")) return { results: [actualCategory()] as T[] };
          if (sql.includes("FROM menu_items item") && sql.includes("revision.revision = item.published_revision")) {
            return { results: [{ id: "actual-item", name: "ก๋วยเตี๋ยว", priceSatang: 12500, orderable: 1 }] as T[] };
          }
          if (sql.includes("FROM menu_items item")) return { results: [actualItem()] as T[] };
          if (sql.includes("FROM media_asset_records asset")) return { results: [{ id: "approved-photo", alt: "Noodle bowl" }] as T[] };
          return { results: [] as T[] };
        },
        async run() { return { meta: { changes: 1 } }; },
      };
    },
    async batch(statements: Array<{ sql: string; values: unknown[] }>) {
      batches.push(statements);
      if (options.mutationDb) {
        const db = options.mutationDb;
        options.beforeMutation?.();
        db.exec("BEGIN");
        try {
          const results = statements.map(({ sql, values }) => ({
            meta: { changes: Number(db.prepare(sql).run(...values as SQLInputValue[]).changes) },
          }));
          db.exec("COMMIT");
          return results;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      }
      const update = statements[0];
      if (options.archiveDb && update?.sql.includes("UPDATE menu_categories")) {
        options.beforeArchive?.();
        const changes = Number(options.archiveDb.prepare(update.sql).run(...update.values as SQLInputValue[]).changes);
        return [{ meta: { changes } }, { meta: { changes: 0 } }, { meta: { changes: 0 } }];
      }
      return statements.map((_, index) => ({ meta: { changes: index === 0 ? options.firstChange ?? 1 : 1 } }));
    },
  } as unknown as D1Database;
  if (session.role === "owner") assumeAttestedProductOwner(DB, session);
  const env = {
    APP_ENV: "staging", APP_LIFECYCLE: "maintenance", DATA_PROVENANCE: "isolated", RESOURCE_SCOPE: "staging", DEV_AUTH_ENABLED: "false", PROTECTED_AUTH_ENABLED: options.auth ?? "true",
    PROTECTED_CMS_ENABLED: options.cms ?? "true", DB,
    ASSETS: { fetch: () => new Response() }, PUBLIC_ORIGIN: "",
  } as unknown as Env;
  return { env, queries, batches };
}

function request(path: string, method = "GET", body?: unknown) {
  return new Request(`${host}${path}`, {
    method,
    headers: {
      Cookie: "nonna_session=opaque-session", Origin: host,
      "X-CSRF-Token": "csrf-token-123456789012345678901234",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

it("keeps protected menu reads closed until both CMS gates are enabled", async () => {
  for (const overrides of [{ cms: "false" }, { auth: "false" }]) {
    const fixture = await setup(overrides);
    const response = await worker.fetch(request("/api/v1/admin/protected/menu"), fixture.env);
    expect(response.status).toBe(404);
    expect(fixture.queries).toHaveLength(0);
  }
});

it("returns only actual menu records and marks response provenance", async () => {
  const fixture = await setup();
  const response = await worker.fetch(request("/api/v1/admin/protected/menu"), fixture.env);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    source: "protected_actual",
    categories: [{ id: "actual-category" }],
    items: [{ id: "actual-item", synthetic: false, priceSatang: 12500, preparationStation: "food" }],
    publishedItems: [{ id: "actual-item", name: "ก๋วยเตี๋ยว", priceSatang: 12500, orderable: true }],
    mediaAssets: [{ id: "approved-photo", alt: "Noodle bowl" }],
  });
  const publishedItemsQuery = fixture.queries.find(({ sql }) => sql.includes("revision.revision = item.published_revision"));
  expect(publishedItemsQuery?.sql).toContain("category_revision.revision = category.published_revision");
  expect(publishedItemsQuery?.sql).toContain("category_revision.state = 'published' AND category_revision.active = 1");
  expect(publishedItemsQuery?.sql).toContain("item.is_synthetic = 0 AND item.archived_at IS NULL");
  const categoryQuery = fixture.queries.find(({ sql }) => sql.includes("FROM menu_categories category"));
  const itemQuery = fixture.queries.find(({ sql }) => sql.includes("FROM menu_items item"));
  const mediaQuery = fixture.queries.find(({ sql }) => sql.includes("FROM media_asset_records asset"));
  expect(categoryQuery?.sql).toContain("category.is_synthetic = 0");
  expect(itemQuery?.sql).toContain("item.is_synthetic = 0");
  expect(itemQuery?.sql).toContain("category.is_synthetic = 0");
  expect(mediaQuery?.sql).toContain("owner_publication_status = 'approved'");
});

it("creates menu items in actual provenance with integer satang and station assignment", async () => {
  const fixture = await setup();
  const response = await worker.fetch(request("/api/v1/admin/protected/menu/items", "POST", {
    slug: "owner-supplied-item", categoryId: "actual-category", price: "125.50", preparationStation: "food",
    available: true, soldOut: false, imageId: null, optionChoices: [],
    translations: [
      { locale: "th-TH", name: "เมนูจริง", description: "", allergenNote: null },
      { locale: "en", name: "Actual menu item", description: "", allergenNote: null },
    ],
  }), fixture.env);
  expect(response.status).toBe(201);
  const statements = fixture.batches[0] ?? [];
  const insert = statements.find(({ sql }) => sql.includes("INSERT INTO menu_items"));
  const revision = statements.find(({ sql }) => sql.includes("INSERT INTO menu_item_revisions"));
  expect(insert?.sql).toContain("is_synthetic");
  expect(insert?.sql).toContain("SELECT ?, ?, ?, ?, 'THB', ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM menu_items WHERE category_id = ? AND is_synthetic = 0), 0, 0");
  expect(insert?.values).toContain(12550);
  expect(revision?.values).toContain("food");
  expect(revision?.sql).toContain("FROM menu_items WHERE id = ? AND is_synthetic = 0");
});

it("does not report or audit a workflow transition when the guarded revision update changes no row", async () => {
  const fixture = await setup({ firstChange: 0 });
  const response = await worker.fetch(request("/api/v1/admin/protected/menu/items/actual-item/review", "POST", { expectedRevision: 1 }), fixture.env);
  expect(response.status).toBe(409);
  expect((await response.json() as { code: string }).code).toBe("CONFLICT");
  expect(fixture.batches[0]?.[1]?.sql).toContain("changes() = 1");
});


it("keeps a category with a published item even when its draft moved, including at the write guard", async () => {
  for (const concurrent of [false, true]) {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec(`
        CREATE TABLE menu_categories (
          id TEXT PRIMARY KEY, revision INTEGER, state TEXT, active INTEGER, published_revision INTEGER,
          archived_at TEXT, updated_at TEXT, is_synthetic INTEGER
        );
        CREATE TABLE menu_items (id TEXT PRIMARY KEY, category_id TEXT, published_revision INTEGER, is_synthetic INTEGER, archived_at TEXT);
        CREATE TABLE menu_item_revisions (item_id TEXT, revision INTEGER, category_id TEXT, state TEXT);
        INSERT INTO menu_categories VALUES ('published-category', 1, 'published', 1, 1, NULL, NULL, 0);
      `);
      const publish = () => db.exec(`
        INSERT INTO menu_items VALUES ('moved-item', 'draft-category', 1, 0, NULL);
        INSERT INTO menu_item_revisions VALUES ('moved-item', 1, 'published-category', 'published');
        INSERT INTO menu_item_revisions VALUES ('moved-item', 2, 'draft-category', 'draft');
      `);
      if (!concurrent) publish();
      const fixture = await setup({ archiveDb: db, beforeArchive: concurrent ? publish : undefined });
      const result = await worker.fetch(request("/api/v1/admin/protected/menu/categories/published-category/archive",
        "POST", { expectedRevision: 1 }), fixture.env);
      expect(result.status).toBe(409);
      expect(fixture.batches).toHaveLength(concurrent ? 1 : 0);
      expect(db.prepare("SELECT state FROM menu_categories").get()).toEqual({ state: "published" });
    } finally {
      db.close();
    }
  }
});

it.each([true, false])("only rolls back to a currently published actual category (archived: %s)", async (archived) => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE menu_categories (
        id TEXT PRIMARY KEY, is_synthetic INTEGER, active INTEGER, state TEXT, published_revision INTEGER, archived_at TEXT
      );
      CREATE TABLE menu_category_revisions (category_id TEXT, revision INTEGER, state TEXT, active INTEGER);
      CREATE TABLE menu_items (
        id TEXT PRIMARY KEY, is_synthetic INTEGER, category_id TEXT, revision INTEGER, published_revision INTEGER, archived_at TEXT,
        price_satang INTEGER, currency TEXT, available INTEGER, sold_out INTEGER, image_id TEXT, updated_at TEXT
      );
      CREATE TABLE menu_item_revisions (
        item_id TEXT, revision INTEGER, category_id TEXT, price_satang INTEGER, currency TEXT, available INTEGER,
        sold_out INTEGER, image_id TEXT, preparation_station TEXT, option_choices_json TEXT, state TEXT,
        author_id TEXT, created_at TEXT, approved_at TEXT, published_at TEXT, PRIMARY KEY (item_id, revision)
      );
      CREATE TABLE menu_translations (
        item_id TEXT, revision INTEGER, locale TEXT, name TEXT, description TEXT, allergen_note TEXT, state TEXT,
        FOREIGN KEY (item_id, revision) REFERENCES menu_item_revisions(item_id, revision)
      );
      CREATE TABLE audit_events (
        id TEXT, actor_id TEXT, action TEXT, entity_type TEXT, entity_id TEXT, request_id TEXT, occurred_at TEXT, details_json TEXT
      );
      INSERT INTO menu_categories VALUES ('old-category', 0, 1, 'published', 1, NULL);
      INSERT INTO menu_category_revisions VALUES ('old-category', 1, 'published', 1);
      INSERT INTO menu_items VALUES ('actual-item', 0, 'current-category', 2, 2, NULL, 20000, 'THB', 1, 0, NULL, NULL);
      INSERT INTO menu_item_revisions VALUES
        ('actual-item', 1, 'old-category', 12500, 'THB', 1, 0, NULL, 'food', '[]', 'published', NULL, NULL, NULL, NULL);
      INSERT INTO menu_translations VALUES ('actual-item', 1, 'th-TH', 'เมนูเดิม', '', NULL, 'published');
    `);
    if (archived) db.exec("UPDATE menu_categories SET state = 'archived', active = 0, published_revision = NULL, archived_at = '2026-12-03'");
    const fixture = await setup({ mutationDb: db });
    const result = await worker.fetch(request("/api/v1/admin/protected/menu/items/actual-item/rollback",
      "POST", { expectedRevision: 2, targetRevision: 1 }), fixture.env);
    expect(result.status).toBe(archived ? 409 : 200);
    expect(db.prepare("SELECT category_id, published_revision FROM menu_items").get()).toEqual({
      category_id: archived ? "current-category" : "old-category",
      published_revision: archived ? 2 : 3,
    });
    for (const table of ["menu_item_revisions", "menu_translations"]) {
      expect(db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE revision = 3`).get()).toEqual({ count: archived ? 0 : 1 });
    }
    expect(db.prepare("SELECT COUNT(*) AS count FROM audit_events").get()).toEqual({ count: archived ? 0 : 1 });
  } finally {
    db.close();
  }
});


it.each(["POST", "PATCH"])("rejects %s when the category is archived after preflight", async (method) => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE menu_categories (
        id TEXT PRIMARY KEY, is_synthetic INTEGER, active INTEGER, state TEXT, published_revision INTEGER, archived_at TEXT
      );
      CREATE TABLE menu_items (
        id TEXT PRIMARY KEY, slug TEXT, category_id TEXT, price_satang INTEGER, currency TEXT, available INTEGER,
        sold_out INTEGER, image_id TEXT, sort_order INTEGER, revision INTEGER, is_synthetic INTEGER,
        created_at TEXT, updated_at TEXT, archived_at TEXT
      );
      CREATE TABLE menu_item_revisions (
        item_id TEXT, revision INTEGER, category_id TEXT, price_satang INTEGER, currency TEXT, available INTEGER,
        sold_out INTEGER, image_id TEXT, preparation_station TEXT, option_choices_json TEXT, state TEXT, author_id TEXT, created_at TEXT
      );
      CREATE TABLE menu_translations (
        item_id TEXT, revision INTEGER, locale TEXT, name TEXT, description TEXT, allergen_note TEXT, state TEXT
      );
      CREATE TABLE audit_events (
        id TEXT, actor_id TEXT, action TEXT, entity_type TEXT, entity_id TEXT, request_id TEXT, occurred_at TEXT, details_json TEXT
      );
      INSERT INTO menu_categories VALUES ('target-category', 0, 1, 'published', 1, NULL);
      INSERT INTO menu_items (id, slug, category_id, revision, is_synthetic) VALUES
        ('actual-item', 'existing-item', 'current-category', 1, 0);
    `);
    const fixture = await setup({ mutationDb: db, beforeMutation: () => db.exec(
      "UPDATE menu_categories SET active = 0, state = 'archived', published_revision = NULL WHERE id = 'target-category'",
    ) });
    const payload = {
      slug: "new-menu-item", categoryId: "target-category", price: "125.50", preparationStation: "food",
      available: true, soldOut: false, imageId: null, optionChoices: [],
      translations: [
        { locale: "th-TH", name: "เมนูใหม่", description: "", allergenNote: null },
        { locale: "en", name: "New menu item", description: "", allergenNote: null },
      ],
    };
    const root = "/api/v1/admin/protected/menu/items";
    const response = await worker.fetch(request(method === "POST" ? root : `${root}/actual-item`, method,
      method === "POST" ? payload : { ...payload, expectedRevision: 1 }), fixture.env);
    expect(response.status).toBe(409);
    expect(fixture.batches).toHaveLength(1);
    expect(db.prepare("SELECT id, category_id, revision FROM menu_items").all()).toEqual([
      { id: "actual-item", category_id: "current-category", revision: 1 },
    ]);
    for (const table of ["menu_item_revisions", "menu_translations", "audit_events"]) {
      expect(db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()).toEqual({ count: 0 });
    }
  } finally {
    db.close();
  }
});
