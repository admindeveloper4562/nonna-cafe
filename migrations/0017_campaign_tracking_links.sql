CREATE TABLE campaign_links (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (length(code) = 32),
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE RESTRICT,
  source TEXT NOT NULL CHECK (source IN ('facebook', 'instagram', 'tiktok', 'line', 'google-business-profile', 'website', 'print', 'event')),
  medium TEXT NOT NULL CHECK (medium IN ('organic-social', 'paid-social', 'qr-print', 'owned-channel', 'email', 'event', 'referral')),
  content_id TEXT NOT NULL UNIQUE CHECK (length(content_id) = 37),
  destination_path TEXT NOT NULL CHECK (destination_path IN (
    '/', '/our-story', '/menu', '/experiences', '/gallery', '/reservations', '/feedback', '/promotions', '/events', '/journal', '/visit', '/contact', '/policies/privacy', '/policies/terms',
    '/en/', '/en/our-story', '/en/menu', '/en/experiences', '/en/gallery', '/en/reservations', '/en/feedback', '/en/promotions', '/en/events', '/en/journal', '/en/visit', '/en/contact', '/en/policies/privacy', '/en/policies/terms'
  )),
  state TEXT NOT NULL CHECK (state IN ('active', 'paused', 'archived')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX campaign_links_campaign_state ON campaign_links (campaign_id, state, created_at DESC);
