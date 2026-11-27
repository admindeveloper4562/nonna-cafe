INSERT OR IGNORE INTO content_page_revisions
  (id, slug, locale, revision, state, title, content_json, created_at)
VALUES
  ('fixture-page-th-001', 'fixture-only', 'th', 1, 'draft', 'ข้อมูลทดสอบเท่านั้น', '{"notice":"synthetic fixture"}', '2026-11-27T00:00:00Z');

INSERT OR IGNORE INTO media_asset_records
  (asset_id, source_sha256, source_platform, source_post_url, commercial_status,
   venue_review, people_review, watermark_review, owner_publication_status, created_at)
VALUES
  ('fixture-asset-001', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
   'synthetic', 'https://example.invalid/fixture', 'synthetic-only', 'synthetic-only',
   'synthetic-only', 'synthetic-only', 'not-publishable', '2026-11-27T00:00:00Z');
