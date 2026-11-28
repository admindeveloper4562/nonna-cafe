-- Stable, synthetic-only source rows for BI-002 end-to-end checks.
INSERT OR IGNORE INTO campaigns
  (id, slug, objective, target_audience, start_at, end_at, budget_satang, responsible_user_id, status, revision,
   approved_by, approved_at, created_by, created_at, updated_at, offer_redemption_limit, promotion_public_display,
   owner_publication_approved, is_synthetic)
VALUES
  ('f5000000-0000-4000-8000-000000000001', 'synthetic-funnel-fixture', 'Test reporting', 'Synthetic only',
   '2026-11-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', NULL, 'dev-manager', 'active', 1,
   'dev-manager', '2026-11-01T00:00:00.000Z', 'dev-manager', '2026-11-01T00:00:00.000Z',
   '2026-11-01T00:00:00.000Z', 10, 0, 0, 1);

INSERT OR IGNORE INTO campaign_revisions (campaign_id, revision, state, snapshot_json, actor_id, request_id, created_at)
VALUES ('f5000000-0000-4000-8000-000000000001', 1, 'active', '{}', 'dev-manager', 'synthetic-bi-fixture', '2026-11-01T00:00:00.000Z');

INSERT OR IGNORE INTO vouchers
  (id, campaign_id, code_hash, code_hint, usage_limit, valid_from, valid_until, state, revision, created_by, created_at, updated_at)
VALUES
  ('f5000000-0000-4000-8000-000000000002', 'f5000000-0000-4000-8000-000000000001',
   'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', 'SYN1', 10,
   '2026-11-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', 'active', 1, 'dev-manager',
   '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z');

INSERT OR IGNORE INTO redemptions (id, voucher_id, idempotency_key, transaction_ref, actor_id, request_id, redeemed_at)
VALUES ('f5000000-0000-4000-8000-000000000003', 'f5000000-0000-4000-8000-000000000002',
  'synthetic-bi-redemption-001', NULL, 'dev-staff', 'synthetic-bi-fixture', '2026-11-26T06:00:00.000Z');

INSERT OR IGNORE INTO reservation_requests
  (id, public_reference, locale, business_date, requested_time_local, starts_at_utc, party_size, guest_name,
   contact_type, contact_value, consent_notice_version, status, revision, status_token_hash,
   status_token_expires_at, is_synthetic, created_at, updated_at)
VALUES
  ('f5000000-0000-4000-8000-000000000011', 'NNA-BI-ARRIVED', 'en', '2026-11-26', '11:00', '2026-11-26T04:00:00.000Z',
   3, 'Synthetic funnel guest A', 'phone', '0000000001', 'synthetic-only', 'arrived', 3,
   'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '2030-01-01T00:00:00.000Z', 1,
   '2026-11-26T02:00:00.000Z', '2026-11-26T04:00:00.000Z'),
  ('f5000000-0000-4000-8000-000000000012', 'NNA-BI-CONFIRMED', 'en', '2026-11-27', '12:00', '2026-11-27T05:00:00.000Z',
   2, 'Synthetic funnel guest B', 'phone', '0000000002', 'synthetic-only', 'confirmed', 2,
   'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', '2030-01-01T00:00:00.000Z', 1,
   '2026-11-26T20:00:00.000Z', '2026-11-26T21:00:00.000Z'),
  ('f5000000-0000-4000-8000-000000000013', 'NNA-BI-PENDING', 'en', '2026-11-27', '13:00', '2026-11-27T06:00:00.000Z',
   4, 'Synthetic funnel guest C', 'phone', '0000000003', 'synthetic-only', 'pending', 1,
   'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc', '2030-01-01T00:00:00.000Z', 1,
   '2026-11-27T16:00:00.000Z', '2026-11-27T16:00:00.000Z');

INSERT OR IGNORE INTO reservation_events
  (id, reservation_id, event_key, prior_state, next_state, actor_id, reason_code, request_id, occurred_at, revision)
VALUES
  ('f5000000-0000-4000-8000-000000000021', 'f5000000-0000-4000-8000-000000000011', 'synthetic-bi-a-pending', NULL, 'pending', NULL, 'request_received', 'synthetic-bi-fixture', '2026-11-26T02:00:00.000Z', 1),
  ('f5000000-0000-4000-8000-000000000022', 'f5000000-0000-4000-8000-000000000011', 'synthetic-bi-a-confirmed', 'pending', 'confirmed', 'dev-manager', 'synthetic_test', 'synthetic-bi-fixture', '2026-11-26T03:00:00.000Z', 2),
  ('f5000000-0000-4000-8000-000000000023', 'f5000000-0000-4000-8000-000000000011', 'synthetic-bi-a-arrived', 'confirmed', 'arrived', 'dev-staff', 'synthetic_test', 'synthetic-bi-fixture', '2026-11-26T04:00:00.000Z', 3),
  ('f5000000-0000-4000-8000-000000000024', 'f5000000-0000-4000-8000-000000000012', 'synthetic-bi-b-pending', NULL, 'pending', NULL, 'request_received', 'synthetic-bi-fixture', '2026-11-26T20:00:00.000Z', 1),
  ('f5000000-0000-4000-8000-000000000025', 'f5000000-0000-4000-8000-000000000012', 'synthetic-bi-b-confirmed', 'pending', 'confirmed', 'dev-manager', 'synthetic_test', 'synthetic-bi-fixture', '2026-11-26T21:00:00.000Z', 2),
  ('f5000000-0000-4000-8000-000000000026', 'f5000000-0000-4000-8000-000000000013', 'synthetic-bi-c-pending', NULL, 'pending', NULL, 'request_received', 'synthetic-bi-fixture', '2026-11-27T16:00:00.000Z', 1);

INSERT OR IGNORE INTO analytics_events
  (id, event_key, event_name, route_id, target_id, locale, campaign_id, campaign_link_id, provenance,
   client_occurred_at, received_at, is_synthetic)
VALUES
  ('f5000000-0000-4000-8000-000000000031', 'f5000000-0000-4000-8000-000000000041', 'page_view', '/', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-26T02:10:00.000Z', '2026-11-26T02:10:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000032', 'f5000000-0000-4000-8000-000000000042', 'page_view', '/menu', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-26T02:11:00.000Z', '2026-11-26T02:11:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000033', 'f5000000-0000-4000-8000-000000000043', 'page_view', '/menu', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-26T03:10:00.000Z', '2026-11-26T03:10:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000034', 'f5000000-0000-4000-8000-000000000044', 'page_view', '/experiences', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-27T02:10:00.000Z', '2026-11-27T02:10:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000035', 'f5000000-0000-4000-8000-000000000045', 'page_view', '/gallery', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-27T03:10:00.000Z', '2026-11-27T03:10:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000036', 'f5000000-0000-4000-8000-000000000046', 'menu_view', '/menu', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-26T02:12:00.000Z', '2026-11-26T02:12:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000037', 'f5000000-0000-4000-8000-000000000047', 'menu_view', '/menu', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-27T03:12:00.000Z', '2026-11-27T03:12:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000038', 'f5000000-0000-4000-8000-000000000048', 'menu_item_interaction', '/menu', 'item-sample-fixture', 'en', NULL, NULL, 'client_unverified', '2026-11-26T02:13:00.000Z', '2026-11-26T02:13:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000039', 'f5000000-0000-4000-8000-000000000049', 'menu_item_interaction', '/menu', 'item-sample-fixture', 'en', NULL, NULL, 'client_unverified', '2026-11-26T02:14:00.000Z', '2026-11-26T02:14:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000051', 'f5000000-0000-4000-8000-000000000052', 'menu_item_interaction', '/menu', 'item-sample-fixture', 'en', NULL, NULL, 'client_unverified', '2026-11-27T03:13:00.000Z', '2026-11-27T03:13:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000053', 'f5000000-0000-4000-8000-000000000054', 'menu_item_interaction', '/menu', 'item-sample-fixture', 'en', NULL, NULL, 'client_unverified', '2026-11-27T03:14:00.000Z', '2026-11-27T03:14:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000055', 'f5000000-0000-4000-8000-000000000056', 'gallery_interaction', '/gallery', 'FB-000012', 'en', NULL, NULL, 'client_unverified', '2026-11-27T03:15:00.000Z', '2026-11-27T03:15:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000057', 'f5000000-0000-4000-8000-000000000058', 'reservation_start', '/reservations', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-26T02:15:00.000Z', '2026-11-26T02:15:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000059', 'f5000000-0000-4000-8000-000000000060', 'reservation_start', '/reservations', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-27T03:16:00.000Z', '2026-11-27T03:16:01.000Z', 1),
  ('f5000000-0000-4000-8000-000000000061', 'f5000000-0000-4000-8000-000000000062', 'reservation_start', '/reservations', NULL, 'en', NULL, NULL, 'client_unverified', '2026-11-27T03:17:00.000Z', '2026-11-27T03:17:01.000Z', 1);
