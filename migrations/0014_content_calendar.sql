CREATE TABLE content_calendar (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('facebook', 'instagram', 'tiktok', 'line', 'google-business-profile', 'website', 'print', 'event')),
  content_type TEXT NOT NULL CHECK (content_type IN ('facebook-post', 'instagram-post', 'reel', 'story', 'line-announcement', 'website-article', 'website-promotion')),
  scheduled_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'review', 'approved', 'published')),
  assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  media_asset_id TEXT REFERENCES media_asset_records(asset_id) ON DELETE SET NULL,
  title_th TEXT NOT NULL CHECK (length(trim(title_th)) BETWEEN 1 AND 200),
  title_en TEXT CHECK (title_en IS NULL OR length(title_en) <= 200),
  caption_th TEXT NOT NULL DEFAULT '' CHECK (length(caption_th) <= 5000),
  caption_en TEXT NOT NULL DEFAULT '' CHECK (length(caption_en) <= 5000),
  review_notes TEXT NOT NULL DEFAULT '' CHECK (length(review_notes) <= 3000),
  revision INTEGER NOT NULL CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_by TEXT NOT NULL REFERENCES users(id),
  reviewed_by TEXT REFERENCES users(id),
  approved_at TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((status = 'published' AND published_at IS NOT NULL) OR (status <> 'published' AND published_at IS NULL))
);
CREATE INDEX content_calendar_schedule ON content_calendar (scheduled_at, status);
CREATE INDEX content_calendar_campaign ON content_calendar (campaign_id, scheduled_at);
CREATE INDEX content_calendar_channel ON content_calendar (channel, scheduled_at);

CREATE TABLE content_calendar_revisions (
  item_id TEXT NOT NULL REFERENCES content_calendar(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL CHECK (revision > 0),
  state TEXT NOT NULL CHECK (state IN ('draft', 'review', 'approved', 'published')),
  snapshot_json TEXT NOT NULL CHECK (json_valid(snapshot_json)),
  actor_id TEXT NOT NULL REFERENCES users(id),
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (item_id, revision)
);
CREATE INDEX content_calendar_revision_history ON content_calendar_revisions (item_id, revision DESC);
