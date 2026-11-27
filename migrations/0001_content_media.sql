CREATE TABLE IF NOT EXISTS content_page_revisions (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('th', 'en', 'de', 'zh-Hans')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  state TEXT NOT NULL CHECK (state IN ('draft', 'review', 'published')),
  title TEXT NOT NULL,
  content_json TEXT NOT NULL CHECK (json_valid(content_json)),
  created_at TEXT NOT NULL,
  published_at TEXT,
  UNIQUE (slug, locale, revision)
);

CREATE INDEX IF NOT EXISTS content_page_revisions_lookup
  ON content_page_revisions (slug, locale, state, revision DESC);

CREATE TABLE IF NOT EXISTS media_asset_records (
  asset_id TEXT PRIMARY KEY,
  source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64),
  source_platform TEXT NOT NULL,
  source_post_url TEXT NOT NULL,
  commercial_status TEXT NOT NULL,
  venue_review TEXT NOT NULL,
  people_review TEXT NOT NULL,
  watermark_review TEXT NOT NULL,
  owner_publication_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL
);
