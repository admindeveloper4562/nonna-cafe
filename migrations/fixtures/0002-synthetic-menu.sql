-- Synthetic menu data only. Prices and names are not restaurant-approved.

INSERT OR IGNORE INTO media_asset_records (asset_id, source_sha256, source_platform, source_post_url, commercial_status, venue_review, people_review, watermark_review, owner_publication_status, created_at, original_key, mime, source_width, source_height, rights_holder, rights_state, ai_enhanced, local_development_approved) VALUES

  ('FB-000011', '262d89b4cde0b308e1c2dc601c3d624f6375a4b82d2faddbfcb73586da9b7f0b', 'Facebook', 'https://www.facebook.com/photo/?fbid=773173334851738&set=a.560875732748167', 'sponsor-confirmed-2026-11-27; owner publication acceptance pending', 'UNVERIFIED — owner review required', 'Uncertain', 'Not evident at contact-sheet scale', 'pending', '2026-11-27T00:00:00Z', '02-ORIGINALS/FACEBOOK/NONNA-FB-000011.jpg', 'image/jpeg', '1478', '1108', 'Sponsor authorization documented', 'approved', '0', '1'),
  ('FB-000035', 'd889ae125ca5c0c2766ad68989881e95c318a366b705b641788a4bfab34fd389', 'Facebook', 'https://www.facebook.com/photo.php?fbid=1542499197919144&set=pb.100064772345712.-2207520000&type=3', 'sponsor-confirmed-2026-11-27; owner publication acceptance pending', 'UNVERIFIED — owner review required', 'No visible identifiable person at contact-sheet scale', 'Not evident at contact-sheet scale', 'pending', '2026-11-27T00:00:00Z', '02-ORIGINALS/FACEBOOK/NONNA-FB-000035.jpg', 'image/jpeg', '1569', '1044', 'Sponsor authorization documented', 'approved', '0', '1'),
  ('IG-000025', '1f261cc8a7607ca13f348decee2bc4ad2a724e7229f656af55e227a2a45a4424', 'Instagram', 'https://www.instagram.com/p/CX0nowoP6Zw/', 'sponsor-confirmed-2026-11-27; owner publication acceptance pending', 'UNVERIFIED — owner review required', 'No visible identifiable person at contact-sheet scale', 'Not evident at contact-sheet scale', 'pending', '2026-11-27T00:00:00Z', '02-ORIGINALS/INSTAGRAM/NONNA-IG-000025.jpg', 'image/jpeg', '1080', '1350', 'Sponsor authorization documented', 'approved', '0', '1'),
  ('FB-000041', '91ec20af5fe01535f871860a99b5ae5eb5be18e645f3cae899b0284a34206c05', 'Facebook', 'https://www.facebook.com/photo.php?fbid=1376945431141189&set=pb.100064772345712.-2207520000&type=3', 'sponsor-confirmed-2026-11-27; owner publication acceptance pending', 'UNVERIFIED — owner review required', 'No visible identifiable person at contact-sheet scale', 'Not evident at contact-sheet scale', 'pending', '2026-11-27T00:00:00Z', '02-ORIGINALS/FACEBOOK/NONNA-FB-000041.jpg', 'image/jpeg', '2048', '1362', 'Sponsor authorization documented', 'approved', '0', '1');

INSERT OR IGNORE INTO media_translations (media_id, locale, alt, caption) VALUES

  ('FB-000011', 'th-TH', 'อาหารหลายจานจัดวางบนโต๊ะ มองจากด้านบน', NULL),
  ('FB-000011', 'en', 'Several dishes arranged on a table, viewed from above.', NULL),
  ('FB-000035', 'th-TH', 'เนื้อย่างหั่นชิ้นพร้อมผักและถ้วยน้ำจิ้ม', NULL),
  ('FB-000035', 'en', 'Sliced grilled meat with vegetables and dipping sauces.', NULL),
  ('IG-000025', 'th-TH', 'เครื่องดื่มสีสันสองแก้วบนระเบียง', NULL),
  ('IG-000025', 'en', 'Two colorful drinks on a terrace.', NULL),
  ('FB-000041', 'th-TH', 'เค้กตกแต่งด้วยสตรอว์เบอร์รี', NULL),
  ('FB-000041', 'en', 'A cake decorated with strawberries.', NULL);

INSERT OR IGNORE INTO media_derivatives (id, media_id, variant, object_key, mime, width, height, bytes, checksum, created_at) VALUES

  ('FB-000011-desktop-webp-480', 'FB-000011', 'desktop', 'v0.1.0/NONNA-FB-000011/desktop/01-NONNA-FB-000011-480w.webp', 'image/webp', '480', '360', '52142', 'ba5ed0f3a5c600eccc62c675539f6fdd86767aacbe6f55576a502dbe98874ce4', '2026-11-27T00:00:00Z'),
  ('FB-000011-desktop-webp-768', 'FB-000011', 'desktop', 'v0.1.0/NONNA-FB-000011/desktop/01-NONNA-FB-000011-768w.webp', 'image/webp', '768', '576', '113472', '36c84c31178a9ba72aafb9bb294605d5c90fb8786fa9d7e0c445baa4f54da484', '2026-11-27T00:00:00Z'),
  ('FB-000011-desktop-webp-1280', 'FB-000011', 'desktop', 'v0.1.0/NONNA-FB-000011/desktop/01-NONNA-FB-000011-1280w.webp', 'image/webp', '1280', '960', '248876', 'fb6f867c183e7537b7e88cdd00277a86e2d33671717c84e4545ed1aaeb12c26e', '2026-11-27T00:00:00Z'),
  ('FB-000011-desktop-webp-1478', 'FB-000011', 'desktop', 'v0.1.0/NONNA-FB-000011/desktop/01-NONNA-FB-000011-1478w.webp', 'image/webp', '1478', '1108', '296360', '09eb5e7dd747d23f6910ab17ba804b726fc739cb3dfc08b8940a6986bef28d87', '2026-11-27T00:00:00Z'),
  ('FB-000011-avif-avif-1280', 'FB-000011', 'avif', 'v0.1.0/NONNA-FB-000011/avif/01-NONNA-FB-000011-1280w.avif', 'image/avif', '1280', '960', '181187', '9b1c69d8671e140706e02be1254593c0b645fd8c384fdeeebf3cc523fee3a0f2', '2026-11-27T00:00:00Z'),
  ('FB-000035-desktop-webp-480', 'FB-000035', 'desktop', 'v0.1.0/NONNA-FB-000035/desktop/07-NONNA-FB-000035-480w.webp', 'image/webp', '480', '319', '41844', '0405cc83f2311225e4dc05f4c1a42569765203857a392af9904a06351ab8da11', '2026-11-27T00:00:00Z'),
  ('FB-000035-desktop-webp-768', 'FB-000035', 'desktop', 'v0.1.0/NONNA-FB-000035/desktop/07-NONNA-FB-000035-768w.webp', 'image/webp', '768', '511', '83422', 'f8d2f99929c79d8647a33c4569d8a41954492648974d2196f74b4521d6faa8ec', '2026-11-27T00:00:00Z'),
  ('FB-000035-desktop-webp-1280', 'FB-000035', 'desktop', 'v0.1.0/NONNA-FB-000035/desktop/07-NONNA-FB-000035-1280w.webp', 'image/webp', '1280', '852', '161346', '57bf3f12f8887bf4bc700c2264ea00b8fd1f8bb3fcb5e7da00619e576295f5b5', '2026-11-27T00:00:00Z'),
  ('FB-000035-desktop-webp-1569', 'FB-000035', 'desktop', 'v0.1.0/NONNA-FB-000035/desktop/07-NONNA-FB-000035-1569w.webp', 'image/webp', '1569', '1044', '195216', '03eb8fb2a2a7ee539171a99f058918f10b56812e2329dd8513794db43c78216c', '2026-11-27T00:00:00Z'),
  ('FB-000035-avif-avif-1280', 'FB-000035', 'avif', 'v0.1.0/NONNA-FB-000035/avif/07-NONNA-FB-000035-1280w.avif', 'image/avif', '1280', '852', '126321', '7422a820799eb1e8eea19b364dc8e3c3ceeedb00934d19317ffd9abcda6d0721', '2026-11-27T00:00:00Z'),
  ('IG-000025-desktop-webp-480', 'IG-000025', 'desktop', 'v0.1.0/NONNA-IG-000025/desktop/25-NONNA-IG-000025-480w.webp', 'image/webp', '480', '600', '44322', '665eb5a61e5ce77aae307e95e82ea9fc61ff26b269d2d92bb86cf90d6d07af61', '2026-11-27T00:00:00Z'),
  ('IG-000025-desktop-webp-768', 'IG-000025', 'desktop', 'v0.1.0/NONNA-IG-000025/desktop/25-NONNA-IG-000025-768w.webp', 'image/webp', '768', '960', '95984', 'f4e81ff00b8c299f7fac6b3425b7e6a1b55930b45d23470e512fd4233f5cde7a', '2026-11-27T00:00:00Z'),
  ('IG-000025-desktop-webp-1080', 'IG-000025', 'desktop', 'v0.1.0/NONNA-IG-000025/desktop/25-NONNA-IG-000025-1080w.webp', 'image/webp', '1080', '1350', '163830', 'a34d1f536beff27a6fb4afd7fa12d252b488a3c5a2292f3b02dc7a37aadaf92d', '2026-11-27T00:00:00Z'),
  ('IG-000025-avif-avif-1080', 'IG-000025', 'avif', 'v0.1.0/NONNA-IG-000025/avif/25-NONNA-IG-000025-1080w.avif', 'image/avif', '1080', '1350', '132291', '535cef9f8bd04ca3ff6d6c22eb9bf883712b23c02ac2bf34e95ce9250d8bd20d', '2026-11-27T00:00:00Z'),
  ('FB-000041-desktop-webp-480', 'FB-000041', 'desktop', 'v0.1.0/NONNA-FB-000041/desktop/11-NONNA-FB-000041-480w.webp', 'image/webp', '480', '319', '29578', 'e23cbab22df88db5f35e4be1b988874e82935ce5e95eb6a8544492f04215afc8', '2026-11-27T00:00:00Z'),
  ('FB-000041-desktop-webp-768', 'FB-000041', 'desktop', 'v0.1.0/NONNA-FB-000041/desktop/11-NONNA-FB-000041-768w.webp', 'image/webp', '768', '511', '57656', 'db66e6090179eb042971771662b6a35c5ed60fc30832b694a78b84272afc9975', '2026-11-27T00:00:00Z'),
  ('FB-000041-desktop-webp-1280', 'FB-000041', 'desktop', 'v0.1.0/NONNA-FB-000041/desktop/11-NONNA-FB-000041-1280w.webp', 'image/webp', '1280', '851', '116122', 'b5bc2ddcad346d1354ab0aa253e8122070185f6ef56461edbb994c5406229f94', '2026-11-27T00:00:00Z'),
  ('FB-000041-desktop-webp-1920', 'FB-000041', 'desktop', 'v0.1.0/NONNA-FB-000041/desktop/11-NONNA-FB-000041-1920w.webp', 'image/webp', '1920', '1277', '202108', 'bed7cad5f16b1239a10bb5f4600fda872f9d1fa8af22f67e050e00f94e4dc9e6', '2026-11-27T00:00:00Z'),
  ('FB-000041-avif-avif-1280', 'FB-000041', 'avif', 'v0.1.0/NONNA-FB-000041/avif/11-NONNA-FB-000041-1280w.avif', 'image/avif', '1280', '851', '99441', 'a6d6b47cf96c12d41bdea22065428c16ae8c52c5e4ae73b4da8d31a2a695a54f', '2026-11-27T00:00:00Z');

INSERT OR IGNORE INTO menu_categories (id, slug, sort_order, active, state, revision, is_synthetic, created_at, updated_at) VALUES

  ('cat-recommended', 'recommended', '0', '1', 'published', '1', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('cat-thai-food', 'thai-food', '1', '1', 'published', '1', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('cat-isan-food', 'isan-food', '2', '1', 'published', '1', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('cat-shared-dishes', 'shared-dishes', '3', '1', 'published', '1', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('cat-coffee', 'coffee', '4', '1', 'published', '1', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('cat-non-coffee', 'non-coffee', '5', '1', 'published', '1', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('cat-desserts', 'desserts', '6', '1', 'published', '1', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z');

UPDATE menu_categories SET published_revision = revision WHERE state = 'published' AND published_revision IS NULL;

INSERT OR IGNORE INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, created_at, published_at)
SELECT id, revision, slug, sort_order, active, state, created_at, updated_at
FROM menu_categories WHERE state = 'published';

INSERT OR IGNORE INTO menu_category_translations (category_id, locale, revision, name, state) VALUES

  ('cat-recommended', 'th-TH', '1', 'จานแนะนำ', 'published'),
  ('cat-recommended', 'en', '1', 'Recommended dishes', 'published'),
  ('cat-thai-food', 'th-TH', '1', 'อาหารไทย', 'published'),
  ('cat-thai-food', 'en', '1', 'Thai food', 'published'),
  ('cat-isan-food', 'th-TH', '1', 'อาหารอีสาน', 'published'),
  ('cat-isan-food', 'en', '1', 'Isan food', 'published'),
  ('cat-shared-dishes', 'th-TH', '1', 'จานแบ่งปัน', 'published'),
  ('cat-shared-dishes', 'en', '1', 'For sharing', 'published'),
  ('cat-coffee', 'th-TH', '1', 'กาแฟ', 'published'),
  ('cat-coffee', 'en', '1', 'Coffee', 'published'),
  ('cat-non-coffee', 'th-TH', '1', 'เครื่องดื่มไม่มีคาเฟอีน', 'published'),
  ('cat-non-coffee', 'en', '1', 'Non-coffee drinks', 'published'),
  ('cat-desserts', 'th-TH', '1', 'ของหวาน', 'published'),
  ('cat-desserts', 'en', '1', 'Desserts', 'published');

INSERT OR IGNORE INTO menu_items (id, slug, category_id, price_satang, currency, available, sold_out, image_id, sort_order, revision, is_synthetic, created_at, updated_at) VALUES

  ('item-sample-recommended', 'sample-recommended', 'cat-recommended', '18500', 'THB', '1', '0', 'FB-000011', '0', '0', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-thai-dish', 'sample-thai-dish', 'cat-thai-food', '16500', 'THB', '1', '0', 'FB-000035', '1', '0', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-isaan-dish', 'sample-isaan-dish', 'cat-isan-food', '17500', 'THB', '1', '0', 'FB-000035', '2', '0', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-sharing-dish', 'sample-sharing-dish', 'cat-shared-dishes', '24500', 'THB', '1', '0', 'FB-000011', '3', '0', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-coffee', 'sample-coffee', 'cat-coffee', '9500', 'THB', '1', '0', NULL, '4', '0', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-herbal-drink', 'sample-herbal-drink', 'cat-non-coffee', '8500', 'THB', '1', '0', 'IG-000025', '5', '0', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-dessert', 'sample-dessert', 'cat-desserts', '12500', 'THB', '1', '0', 'FB-000041', '6', '0', '1', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z');

INSERT OR IGNORE INTO menu_item_revisions (item_id, revision, category_id, price_satang, currency, available, sold_out, image_id, state, author_id, created_at, approved_at, published_at) VALUES

  ('item-sample-recommended', '1', 'cat-recommended', '18500', 'THB', '1', '0', 'FB-000011', 'published', 'dev-owner', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-thai-dish', '1', 'cat-thai-food', '16500', 'THB', '1', '0', 'FB-000035', 'published', 'dev-owner', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-isaan-dish', '1', 'cat-isan-food', '17500', 'THB', '1', '0', 'FB-000035', 'published', 'dev-owner', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-sharing-dish', '1', 'cat-shared-dishes', '24500', 'THB', '1', '0', 'FB-000011', 'published', 'dev-owner', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-coffee', '1', 'cat-coffee', '9500', 'THB', '1', '0', NULL, 'published', 'dev-owner', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-herbal-drink', '1', 'cat-non-coffee', '8500', 'THB', '1', '0', 'IG-000025', 'published', 'dev-owner', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z'),
  ('item-sample-dessert', '1', 'cat-desserts', '12500', 'THB', '1', '0', 'FB-000041', 'published', 'dev-owner', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z', '2026-11-27T00:00:00Z');

INSERT OR IGNORE INTO menu_translations (item_id, revision, locale, name, description, allergen_note, state) VALUES

  ('item-sample-recommended', '1', 'th-TH', 'ตัวอย่างเมนูแนะนำ', 'ตัวอย่างสำหรับพัฒนาระบบ รายการ วัตถุดิบ และสารก่อภูมิแพ้ยังไม่ได้รับการยืนยันจากร้าน', NULL, 'published'),
  ('item-sample-recommended', '1', 'en', 'Sample recommendation', 'Synthetic development content. The restaurant has not confirmed this item, its ingredients or allergens.', NULL, 'published'),
  ('item-sample-thai-dish', '1', 'th-TH', 'ตัวอย่างจานอาหารไทย', 'ตัวอย่างสำหรับพัฒนาระบบ รายการ วัตถุดิบ และสารก่อภูมิแพ้ยังไม่ได้รับการยืนยันจากร้าน', NULL, 'published'),
  ('item-sample-thai-dish', '1', 'en', 'Sample Thai dish', 'Synthetic development content. The restaurant has not confirmed this item, its ingredients or allergens.', NULL, 'published'),
  ('item-sample-isaan-dish', '1', 'th-TH', 'ตัวอย่างจานอาหารอีสาน', 'ตัวอย่างสำหรับพัฒนาระบบ รายการ วัตถุดิบ และสารก่อภูมิแพ้ยังไม่ได้รับการยืนยันจากร้าน', NULL, 'published'),
  ('item-sample-isaan-dish', '1', 'en', 'Sample Isan dish', 'Synthetic development content. The restaurant has not confirmed this item, its ingredients or allergens.', NULL, 'published'),
  ('item-sample-sharing-dish', '1', 'th-TH', 'ตัวอย่างจานแบ่งปัน', 'ตัวอย่างสำหรับพัฒนาระบบ รายการ วัตถุดิบ และสารก่อภูมิแพ้ยังไม่ได้รับการยืนยันจากร้าน', NULL, 'published'),
  ('item-sample-sharing-dish', '1', 'en', 'Sample sharing dish', 'Synthetic development content. The restaurant has not confirmed this item, its ingredients or allergens.', NULL, 'published'),
  ('item-sample-coffee', '1', 'th-TH', 'ตัวอย่างกาแฟ', 'ตัวอย่างสำหรับพัฒนาระบบ รายการ วัตถุดิบ และสารก่อภูมิแพ้ยังไม่ได้รับการยืนยันจากร้าน', NULL, 'published'),
  ('item-sample-coffee', '1', 'en', 'Sample coffee', 'Synthetic development content. The restaurant has not confirmed this item, its ingredients or allergens.', NULL, 'published'),
  ('item-sample-herbal-drink', '1', 'th-TH', 'ตัวอย่างเครื่องดื่ม', 'ตัวอย่างสำหรับพัฒนาระบบ รายการ วัตถุดิบ และสารก่อภูมิแพ้ยังไม่ได้รับการยืนยันจากร้าน', NULL, 'published'),
  ('item-sample-herbal-drink', '1', 'en', 'Sample drink', 'Synthetic development content. The restaurant has not confirmed this item, its ingredients or allergens.', NULL, 'published'),
  ('item-sample-dessert', '1', 'th-TH', 'ตัวอย่างของหวาน', 'ตัวอย่างสำหรับพัฒนาระบบ รายการ วัตถุดิบ และสารก่อภูมิแพ้ยังไม่ได้รับการยืนยันจากร้าน', NULL, 'published'),
  ('item-sample-dessert', '1', 'en', 'Sample dessert', 'Synthetic development content. The restaurant has not confirmed this item, its ingredients or allergens.', NULL, 'published');

UPDATE menu_items SET revision = 1, published_revision = 1 WHERE is_synthetic = 1 AND published_revision IS NULL;
