CREATE TABLE analytics_ingest_guard (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  window_started_at TEXT NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts >= 0),
  retention_swept_day TEXT
);
INSERT INTO analytics_ingest_guard (singleton, window_started_at, attempts, retention_swept_day)
VALUES (1, '1970-01-01T00:00:00.000Z', 0, NULL);

CREATE TABLE analytics_events (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE CHECK (length(event_key) = 36),
  event_name TEXT NOT NULL CHECK (event_name IN (
    'page_view', 'menu_view', 'menu_item_interaction', 'gallery_interaction',
    'reservation_start', 'directions_click', 'campaign_link_visit', 'qr_code_visit'
  )),
  route_id TEXT NOT NULL CHECK (length(route_id) BETWEEN 1 AND 120),
  target_id TEXT CHECK (target_id IS NULL OR length(target_id) BETWEEN 1 AND 100),
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  campaign_link_id TEXT REFERENCES campaign_links(id) ON DELETE SET NULL,
  provenance TEXT NOT NULL CHECK (provenance IN ('client_unverified', 'server_redirect')),
  client_occurred_at TEXT,
  received_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  CHECK (
    (provenance = 'client_unverified' AND campaign_link_id IS NULL AND client_occurred_at IS NOT NULL)
    OR
    (provenance = 'server_redirect' AND campaign_link_id IS NOT NULL AND client_occurred_at IS NULL)
  )
);
CREATE INDEX analytics_events_received ON analytics_events (received_at, event_name, is_synthetic);
CREATE INDEX analytics_events_campaign ON analytics_events (campaign_id, received_at, event_name);
