CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'marketing', 'staff')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'disabled')),
  auth_provider TEXT NOT NULL CHECK (auth_provider IN ('development', 'cloudflare-access')),
  provider_subject TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE role_permissions (
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'marketing', 'staff')),
  capability TEXT NOT NULL,
  PRIMARY KEY (role, capability)
);

INSERT INTO role_permissions (role, capability) VALUES
  ('owner', '*'),
  ('manager', 'menu:read'), ('manager', 'menu:write'), ('manager', 'menu:review'), ('manager', 'menu:publish'), ('manager', 'menu:archive'),
  ('manager', 'content:read'), ('manager', 'content:write'), ('manager', 'content:review'), ('manager', 'content:publish'),
  ('manager', 'media:read'), ('manager', 'media:write'), ('manager', 'media:review'), ('manager', 'media:publish'),
  ('manager', 'reservations:read'), ('manager', 'reservations:write'), ('manager', 'metrics:read'), ('manager', 'metrics:write'),
  ('marketing', 'menu:read'), ('marketing', 'content:read'), ('marketing', 'content:write'), ('marketing', 'media:read'), ('marketing', 'media:write'), ('marketing', 'campaigns:read'), ('marketing', 'campaigns:write'), ('marketing', 'analytics:read'),
  ('staff', 'menu:read'), ('staff', 'reservations:read'), ('staff', 'reservations:write'), ('staff', 'feedback:read');

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT
);

CREATE INDEX sessions_active_lookup ON sessions (token_hash, expires_at) WHERE revoked_at IS NULL;

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(details_json))
);

CREATE INDEX audit_events_entity_time ON audit_events (entity_type, entity_id, occurred_at DESC);
CREATE INDEX audit_events_actor_time ON audit_events (actor_id, occurred_at DESC);

CREATE TABLE pages (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (slug GLOB '[a-z0-9-]*'),
  kind TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('page', 'experience')),
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO pages (id, slug, kind, created_at, updated_at)
SELECT 'page_' || slug, slug, 'page', MIN(created_at), MAX(created_at)
FROM content_page_revisions
GROUP BY slug;

ALTER TABLE content_page_revisions ADD COLUMN page_id TEXT REFERENCES pages(id);
ALTER TABLE content_page_revisions ADD COLUMN seo_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(seo_json));
ALTER TABLE content_page_revisions ADD COLUMN author_id TEXT REFERENCES users(id);
ALTER TABLE content_page_revisions ADD COLUMN approval_state TEXT NOT NULL DEFAULT 'none' CHECK (approval_state IN ('none', 'pending', 'approved', 'rejected'));
ALTER TABLE content_page_revisions ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1));

UPDATE content_page_revisions SET page_id = 'page_' || slug, is_synthetic = 1;

CREATE UNIQUE INDEX content_page_revisions_id_page_locale
  ON content_page_revisions (id, page_id, locale);
CREATE INDEX content_page_revisions_phase3_lookup
  ON content_page_revisions (page_id, locale, state, revision DESC);

CREATE TABLE page_publications (
  page_id TEXT NOT NULL REFERENCES pages(id),
  locale TEXT NOT NULL,
  revision_id TEXT NOT NULL,
  published_at TEXT NOT NULL,
  PRIMARY KEY (page_id, locale),
  FOREIGN KEY (revision_id, page_id, locale) REFERENCES content_page_revisions (id, page_id, locale)
);

INSERT INTO page_publications (page_id, locale, revision_id, published_at)
SELECT revision.page_id, revision.locale, revision.id, COALESCE(revision.published_at, revision.created_at)
FROM content_page_revisions AS revision
JOIN (
  SELECT page_id, locale, MAX(revision) AS revision
  FROM content_page_revisions
  WHERE state = 'published'
  GROUP BY page_id, locale
) AS latest ON latest.page_id = revision.page_id AND latest.locale = revision.locale AND latest.revision = revision.revision;

ALTER TABLE media_asset_records ADD COLUMN original_key TEXT;
ALTER TABLE media_asset_records ADD COLUMN mime TEXT NOT NULL DEFAULT 'image/jpeg';
ALTER TABLE media_asset_records ADD COLUMN source_width INTEGER CHECK (source_width IS NULL OR source_width > 0);
ALTER TABLE media_asset_records ADD COLUMN source_height INTEGER CHECK (source_height IS NULL OR source_height > 0);
ALTER TABLE media_asset_records ADD COLUMN rights_holder TEXT;
ALTER TABLE media_asset_records ADD COLUMN rights_state TEXT NOT NULL DEFAULT 'review' CHECK (rights_state IN ('unknown', 'review', 'approved', 'restricted', 'rejected'));
ALTER TABLE media_asset_records ADD COLUMN approval_actor TEXT REFERENCES users(id);
ALTER TABLE media_asset_records ADD COLUMN ai_enhanced INTEGER NOT NULL DEFAULT 0 CHECK (ai_enhanced IN (0, 1));
ALTER TABLE media_asset_records ADD COLUMN captured_at TEXT;
ALTER TABLE media_asset_records ADD COLUMN local_development_approved INTEGER NOT NULL DEFAULT 0 CHECK (local_development_approved IN (0, 1));

CREATE INDEX media_assets_rights_lookup ON media_asset_records (rights_state, owner_publication_status, local_development_approved);

CREATE VIEW media_assets AS
SELECT asset_id AS id, source_sha256 AS checksum, source_platform, source_post_url AS source_url,
       original_key, mime, source_width, source_height, rights_holder, rights_state,
       approval_actor, ai_enhanced, captured_at, local_development_approved,
       commercial_status, venue_review, people_review, watermark_review,
       owner_publication_status, created_at
FROM media_asset_records;

CREATE TABLE media_derivatives (
  id TEXT PRIMARY KEY,
  media_id TEXT NOT NULL REFERENCES media_asset_records(asset_id) ON DELETE CASCADE,
  variant TEXT NOT NULL CHECK (variant IN ('desktop', 'mobile', 'avif', 'thumbnail')),
  object_key TEXT NOT NULL UNIQUE,
  mime TEXT NOT NULL CHECK (mime IN ('image/avif', 'image/webp', 'image/jpeg', 'image/png')),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  bytes INTEGER NOT NULL CHECK (bytes > 0),
  checksum TEXT NOT NULL CHECK (length(checksum) = 64),
  created_at TEXT NOT NULL
);

CREATE INDEX media_derivatives_asset_variant ON media_derivatives (media_id, variant, width);

CREATE TABLE media_translations (
  media_id TEXT NOT NULL REFERENCES media_asset_records(asset_id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en', 'de-DE', 'zh-Hans')),
  alt TEXT NOT NULL,
  caption TEXT,
  PRIMARY KEY (media_id, locale)
);

CREATE TABLE placements (
  id TEXT PRIMARY KEY,
  page_revision_id TEXT REFERENCES content_page_revisions(id),
  media_id TEXT NOT NULL REFERENCES media_asset_records(asset_id),
  placement_type TEXT NOT NULL CHECK (placement_type IN ('hero', 'gallery', 'menu', 'experience', 'other')),
  focal_x REAL NOT NULL DEFAULT 0.5 CHECK (focal_x BETWEEN 0 AND 1),
  focal_y REAL NOT NULL DEFAULT 0.5 CHECK (focal_y BETWEEN 0 AND 1),
  created_at TEXT NOT NULL,
  UNIQUE (page_revision_id, media_id, placement_type)
);

CREATE TABLE menu_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (slug GLOB '[a-z0-9-]*'),
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'archived')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE menu_category_translations (
  category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en', 'de-DE', 'zh-Hans')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  name TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('draft', 'published')),
  PRIMARY KEY (category_id, locale, revision)
);

CREATE TABLE menu_items (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (slug GLOB '[a-z0-9-]*'),
  category_id TEXT NOT NULL REFERENCES menu_categories(id),
  price_satang INTEGER NOT NULL CHECK (price_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
  sold_out INTEGER NOT NULL DEFAULT 0 CHECK (sold_out IN (0, 1)),
  image_id TEXT REFERENCES media_asset_records(asset_id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  published_revision INTEGER,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX menu_items_category_status ON menu_items (category_id, archived_at, sort_order);

CREATE TABLE menu_item_revisions (
  item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK (revision > 0),
  category_id TEXT NOT NULL REFERENCES menu_categories(id),
  price_satang INTEGER NOT NULL CHECK (price_satang >= 0),
  currency TEXT NOT NULL DEFAULT 'THB' CHECK (currency = 'THB'),
  available INTEGER NOT NULL CHECK (available IN (0, 1)),
  sold_out INTEGER NOT NULL CHECK (sold_out IN (0, 1)),
  image_id TEXT REFERENCES media_asset_records(asset_id),
  state TEXT NOT NULL CHECK (state IN ('draft', 'review', 'approved', 'published', 'archived')),
  author_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  approved_at TEXT,
  published_at TEXT,
  PRIMARY KEY (item_id, revision),
  UNIQUE (item_id, revision, state)
);

CREATE INDEX menu_item_revisions_state ON menu_item_revisions (state, created_at DESC);

CREATE TABLE menu_translations (
  item_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en', 'de-DE', 'zh-Hans')),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 600),
  allergen_note TEXT CHECK (allergen_note IS NULL OR length(allergen_note) <= 400),
  state TEXT NOT NULL CHECK (state IN ('draft', 'review', 'approved', 'published', 'archived')),
  PRIMARY KEY (item_id, revision, locale),
  FOREIGN KEY (item_id, revision) REFERENCES menu_item_revisions (item_id, revision) ON DELETE CASCADE
);

CREATE INDEX menu_translations_locale_state ON menu_translations (locale, state, name);

CREATE TRIGGER menu_item_publication_guard
BEFORE UPDATE OF published_revision ON menu_items
WHEN NEW.published_revision IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM menu_item_revisions
  WHERE item_id = NEW.id AND revision = NEW.published_revision AND state = 'published'
)
BEGIN
  SELECT RAISE(ABORT, 'published revision must exist and be published');
END;

CREATE TABLE settings_revisions (
  id TEXT PRIMARY KEY,
  setting_key TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  value_json TEXT NOT NULL CHECK (json_valid(value_json)),
  state TEXT NOT NULL CHECK (state IN ('draft', 'approved', 'published', 'archived')),
  author_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  published_at TEXT,
  UNIQUE (setting_key, revision)
);

CREATE INDEX settings_revisions_lookup ON settings_revisions (setting_key, state, revision DESC);

CREATE INDEX pages_slug_status ON pages (slug, archived_at);
