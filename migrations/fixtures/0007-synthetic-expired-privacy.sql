-- A separate old reservation keeps analytics fixtures unchanged while exercising retention eligibility.
UPDATE reservation_requests
SET status_token_hash = 'a0fab1377f49a759b57f63318262ebe89fabfc990e8e93ceac2984561482b9d4'
WHERE id = 'f5000000-0000-4000-8000-000000000011' AND is_synthetic = 1;

INSERT OR IGNORE INTO reservation_requests
  (id, public_reference, locale, business_date, requested_time_local, starts_at_utc, party_size,
   guest_name, contact_type, contact_value, consent_notice_version, status, revision, status_token_hash,
   status_token_expires_at, is_synthetic, created_at, updated_at, status_token_revoked_at, privacy_revision)
VALUES
  ('synthetic-expired-privacy-reservation', 'NNA-EXPIRED-PRIVACY', 'en', '2020-01-01', '11:00', '2020-01-01T04:00:00.000Z', 1,
   'Expired synthetic privacy fixture', 'phone', '0000000004', 'synthetic-only', 'expired', 1,
   'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', '2030-01-01T00:00:00.000Z', 1,
   '2020-01-01T00:00:00.000Z', '2020-01-01T00:00:00.000Z', NULL, 1);
