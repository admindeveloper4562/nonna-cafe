INSERT OR IGNORE INTO users
  (id, email, display_name, role, status, auth_provider, created_at, updated_at)
VALUES
  ('dev-owner', 'owner@nonna.test', 'Synthetic Owner', 'owner', 'active', 'development', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('dev-manager', 'manager@nonna.test', 'Synthetic Manager', 'manager', 'active', 'development', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('dev-marketing', 'marketing@nonna.test', 'Synthetic Marketing', 'marketing', 'active', 'development', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('dev-staff', 'staff@nonna.test', 'Synthetic Receptionist', 'staff', 'active', 'development', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('dev-cook', 'cook@nonna.test', 'Synthetic Cook', 'staff', 'active', 'development', '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z'),
  ('dev-carrier', 'carrier@nonna.test', 'Synthetic Food Carrier', 'staff', 'active', 'development', '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z');

INSERT OR IGNORE INTO pages (id, slug, kind, created_at, updated_at)
VALUES
  ('page_fixture-only', 'fixture-only', 'page', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('page_our-story', 'our-story', 'page', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('page_sample-evening', 'sample-evening', 'experience', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z');

INSERT OR IGNORE INTO content_page_revisions
  (id, slug, page_id, locale, revision, state, title, content_json, seo_json, author_id, approval_state, is_synthetic, created_at)
VALUES
  ('fixture-page-th-001', 'fixture-only', 'page_fixture-only', 'th', 1, 'draft', 'ข้อมูลทดสอบเท่านั้น', '[{"type":"paragraph","text":"Synthetic draft fixture; not public."}]', '{}', 'dev-owner', 'none', 1, '2026-11-27T00:00:00Z');

UPDATE content_page_revisions SET content_json = '[{"type":"paragraph","text":"Synthetic draft fixture; not public."}]'
WHERE id = 'fixture-page-th-001' AND state = 'draft' AND is_synthetic = 1;

INSERT OR IGNORE INTO content_page_revisions
  (id, slug, page_id, locale, revision, state, title, content_json, seo_json, author_id, approval_state, is_synthetic, created_at, published_at)
VALUES
  ('fixture-story-th-001', 'our-story', 'page_our-story', 'th', 1, 'published', 'เรื่องราวตัวอย่าง', '[{"type":"paragraph","text":"เนื้อหาตัวอย่างสำหรับทดสอบระบบ ยังไม่ใช่ข้อมูลที่ร้านรับรอง"}]', '{"description":"เนื้อหาตัวอย่างเท่านั้น"}', 'dev-owner', 'approved', 1, '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('fixture-story-en-001', 'our-story', 'page_our-story', 'en', 1, 'published', 'Sample story', '[{"type":"paragraph","text":"Synthetic content for platform testing; not restaurant-approved."}]', '{"description":"Synthetic sample content"}', 'dev-owner', 'approved', 1, '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('fixture-experience-th-001', 'sample-evening', 'page_sample-evening', 'th', 1, 'published', 'ประสบการณ์ตัวอย่าง', '[{"type":"paragraph","text":"เนื้อหาตัวอย่างสำหรับทดสอบระบบเท่านั้น"}]', '{}', 'dev-owner', 'approved', 1, '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('fixture-experience-en-001', 'sample-evening', 'page_sample-evening', 'en', 1, 'published', 'Sample experience', '[{"type":"paragraph","text":"Synthetic sample content for development only."}]', '{}', 'dev-owner', 'approved', 1, '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z');

INSERT OR IGNORE INTO page_publications (page_id, locale, revision_id, published_at)
VALUES
  ('page_our-story', 'th', 'fixture-story-th-001', '2026-11-27T00:00:00Z'),
  ('page_our-story', 'en', 'fixture-story-en-001', '2026-11-27T00:00:00Z'),
  ('page_sample-evening', 'th', 'fixture-experience-th-001', '2026-11-27T00:00:00Z'),
  ('page_sample-evening', 'en', 'fixture-experience-en-001', '2026-11-27T00:00:00Z');

INSERT OR IGNORE INTO media_asset_records
  (asset_id, source_sha256, source_platform, source_post_url, commercial_status,
   venue_review, people_review, watermark_review, owner_publication_status, created_at)
VALUES
  ('fixture-asset-001', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
   'synthetic', 'https://example.invalid/fixture', 'synthetic-only', 'synthetic-only',
   'synthetic-only', 'synthetic-only', 'not-publishable', '2026-11-27T00:00:00Z');
