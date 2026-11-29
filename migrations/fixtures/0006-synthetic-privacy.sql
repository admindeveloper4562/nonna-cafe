INSERT OR IGNORE INTO retention_policies
  (id, record_type, purpose, retention_days, state, approved_by, approved_at, is_synthetic, created_at, updated_at)
VALUES
  ('fixture-retention-reservation', 'reservation', 'Synthetic development policy only', 30, 'active', 'dev-owner', '2026-11-29T00:00:00Z', 1, '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z'),
  ('fixture-retention-feedback', 'feedback', 'Synthetic development policy only', 60, 'active', 'dev-owner', '2026-11-29T00:00:00Z', 1, '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z'),
  ('fixture-retention-staff', 'staff', 'Synthetic development policy only', 90, 'active', 'dev-owner', '2026-11-29T00:00:00Z', 1, '2026-11-29T00:00:00Z', '2026-11-29T00:00:00Z');
