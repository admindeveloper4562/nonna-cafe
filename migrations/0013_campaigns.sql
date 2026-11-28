CREATE TABLE campaigns (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  objective TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  budget_satang INTEGER CHECK (budget_satang IS NULL OR budget_satang >= 0),
  responsible_user_id TEXT REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'active', 'ended')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  approved_by TEXT REFERENCES users(id),
  approved_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (end_at > start_at)
);
CREATE INDEX campaigns_status_schedule ON campaigns (status, start_at, end_at);

CREATE TABLE campaign_translations (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 3000),
  offer_terms TEXT CHECK (offer_terms IS NULL OR length(offer_terms) <= 2000),
  PRIMARY KEY (campaign_id, locale)
);

CREATE TABLE campaign_channels (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('facebook', 'instagram', 'tiktok', 'line', 'google-business-profile', 'website', 'print', 'event')),
  PRIMARY KEY (campaign_id, channel)
);

CREATE TABLE campaign_revisions (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK (revision > 0),
  state TEXT NOT NULL CHECK (state IN ('draft', 'approved', 'active', 'ended')),
  snapshot_json TEXT NOT NULL CHECK (json_valid(snapshot_json)),
  actor_id TEXT NOT NULL REFERENCES users(id),
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (campaign_id, revision)
);
CREATE INDEX campaign_revisions_history ON campaign_revisions (campaign_id, revision DESC);

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'campaigns:read'),
  ('manager', 'campaigns:write'),
  ('manager', 'campaigns:approve'),
  ('manager', 'analytics:read'),
  ('manager', 'reports:read');
