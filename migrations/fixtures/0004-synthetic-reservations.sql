-- These values are synthetic development fixtures, not restaurant operating facts.
INSERT OR IGNORE INTO zones (id, prefix, name_th, name_en, capacity, active, is_synthetic, created_at, updated_at)
VALUES
  ('zone-test-a', 'ZA', 'โซนทดสอบ A', 'Synthetic zone A', 4, 1, 1, '2026-11-28T00:00:00Z', '2026-11-28T00:00:00Z'),
  ('zone-test-b', 'ZB', 'โซนทดสอบ B', 'Synthetic zone B', 6, 1, 1, '2026-11-28T00:00:00Z', '2026-11-28T00:00:00Z');

-- Filter existing fixture IDs before the overlap trigger runs.
WITH windows (id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic) AS (
  VALUES
  ('synthetic-window-0', NULL, 0, '10:00', '19:00', 120, 1, 1),
  ('synthetic-window-1', NULL, 1, '10:00', '19:00', 120, 1, 1),
  ('synthetic-window-2', NULL, 2, '10:00', '19:00', 120, 1, 1),
  ('synthetic-window-3', NULL, 3, '10:00', '19:00', 120, 1, 1),
  ('synthetic-window-4', NULL, 4, '10:00', '19:00', 120, 1, 1),
  ('synthetic-window-5', NULL, 5, '10:00', '19:00', 120, 1, 1),
  ('synthetic-window-6', NULL, 6, '10:00', '19:00', 120, 1, 1)
)
INSERT OR IGNORE INTO reservation_service_windows
  (id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic)
SELECT id, zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active, is_synthetic
FROM windows
WHERE NOT EXISTS (
  SELECT 1 FROM reservation_service_windows existing WHERE existing.id = windows.id
);

INSERT OR IGNORE INTO settings_revisions
  (id, setting_key, revision, value_json, state, author_id, created_at, published_at)
VALUES
  ('synthetic-reservation-policy-v1', 'reservation_policy', 1,
   '{"mode":"synthetic","enabled":true,"timeZone":"Asia/Bangkok","minLeadMinutes":60,"maxAdvanceDays":30,"minPartySize":1,"maxPartySize":6,"defaultDurationMinutes":120,"statusTokenTtlHours":720,"noticeVersion":"synthetic-development-v2"}',
   'published', 'dev-owner', '2026-11-28T00:00:00Z', '2026-11-28T00:00:00Z');

INSERT OR IGNORE INTO reservation_requests
  (id, public_reference, locale, business_date, requested_time_local, starts_at_utc,
   party_size, guest_name, contact_type, contact_value, consent_notice_version,
   status, status_token_hash, status_token_expires_at, is_synthetic, created_at, updated_at)
VALUES
  ('synthetic-expired-token', 'NNA-EXPIRED-SYNTHETIC-TOKEN', 'en', '2030-01-01', '11:00', '2030-01-01T04:00:00Z',
   1, 'Expired synthetic token fixture', 'phone', '0000000000', 'synthetic-development-v2',
   'expired', 'add5b41fc5a881fc87ef4640581ed5ff7fe5eab39640b3a3e6e8b90f0aa71730', '2000-01-01T00:00:00.000Z', 1,
   '2000-01-01T00:00:00.000Z', '2000-01-01T00:00:00.000Z');
