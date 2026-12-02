INSERT OR IGNORE INTO pages (id, slug, kind, created_at, updated_at)
VALUES ('page_privacy', 'privacy', 'page', '2026-12-03T00:00:00.000Z', '2026-12-03T00:00:00.000Z');

INSERT OR IGNORE INTO content_page_revisions
  (id, slug, page_id, locale, revision, state, title, content_json, seo_json, author_id, approval_state, is_synthetic, created_at, published_at)
VALUES
  ('fixture-privacy-en-001', 'privacy', 'page_privacy', 'en', 1, 'published', 'Synthetic privacy notice',
   '[{"type":"paragraph","text":"Synthetic privacy notice for development tests only. This is not a real restaurant privacy policy."}]',
   '{"description":"Synthetic test notice; not for real visitor use."}', 'dev-owner', 'approved', 1,
   '2026-12-03T00:00:00.000Z', '2026-12-03T00:00:00.000Z'),
  ('fixture-privacy-th-001', 'privacy', 'page_privacy', 'th', 1, 'published', 'ประกาศความเป็นส่วนตัวสังเคราะห์',
   '[{"type":"paragraph","text":"ประกาศทดสอบสำหรับการพัฒนาเท่านั้น ไม่ใช่นโยบายความเป็นส่วนตัวจริงของร้านอาหาร"}]',
   '{"description":"ประกาศทดสอบเท่านั้น ไม่ใช่ประกาศสำหรับผู้เข้าชมจริง"}', 'dev-owner', 'approved', 1,
   '2026-12-03T00:00:00.000Z', '2026-12-03T00:00:00.000Z');

INSERT OR IGNORE INTO page_publications (page_id, locale, revision_id, published_at)
VALUES
  ('page_privacy', 'en', 'fixture-privacy-en-001', '2026-12-03T00:00:00.000Z'),
  ('page_privacy', 'th', 'fixture-privacy-th-001', '2026-12-03T00:00:00.000Z');
