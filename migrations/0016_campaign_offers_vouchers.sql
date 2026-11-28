ALTER TABLE campaigns ADD COLUMN offer_redemption_limit INTEGER
  CHECK (offer_redemption_limit IS NULL OR offer_redemption_limit BETWEEN 1 AND 1000000);
ALTER TABLE campaigns ADD COLUMN promotion_public_display INTEGER NOT NULL DEFAULT 0
  CHECK (promotion_public_display IN (0, 1));
ALTER TABLE campaigns ADD COLUMN owner_publication_approved INTEGER NOT NULL DEFAULT 0
  CHECK (owner_publication_approved IN (0, 1));
ALTER TABLE campaigns ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 0
  CHECK (is_synthetic IN (0, 1));

CREATE TABLE vouchers (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  code_hash TEXT NOT NULL UNIQUE CHECK (length(code_hash) = 64),
  code_hint TEXT NOT NULL CHECK (length(code_hint) = 4),
  usage_limit INTEGER NOT NULL CHECK (usage_limit BETWEEN 1 AND 1000),
  valid_from TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('active', 'paused', 'archived')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (valid_until > valid_from)
);
CREATE INDEX vouchers_campaign_state ON vouchers (campaign_id, state, valid_until);

CREATE TABLE redemptions (
  id TEXT PRIMARY KEY,
  voucher_id TEXT NOT NULL REFERENCES vouchers(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  transaction_ref TEXT,
  actor_id TEXT NOT NULL REFERENCES users(id),
  request_id TEXT NOT NULL,
  redeemed_at TEXT NOT NULL
);
CREATE INDEX redemptions_voucher_time ON redemptions (voucher_id, redeemed_at);

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'promotions:read'), ('manager', 'promotions:write'),
  ('manager', 'vouchers:read'), ('manager', 'vouchers:write'), ('manager', 'vouchers:redeem'),
  ('marketing', 'promotions:read'), ('marketing', 'promotions:write'),
  ('staff', 'vouchers:redeem');
