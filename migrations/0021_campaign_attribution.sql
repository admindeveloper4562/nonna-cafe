-- Preserve direct reservation source evidence without identity stitching.
ALTER TABLE reservation_requests ADD COLUMN campaign_link_id TEXT REFERENCES campaign_links(id) ON DELETE RESTRICT;
ALTER TABLE reservation_requests ADD COLUMN self_reported_source TEXT CHECK (self_reported_source IS NULL OR self_reported_source IN (
  'facebook', 'instagram', 'tiktok', 'line', 'google-business-profile', 'friend', 'print', 'event', 'walk-in', 'other'
));

CREATE INDEX reservation_campaign_attribution
  ON reservation_requests (campaign_link_id, created_at) WHERE campaign_link_id IS NOT NULL;
CREATE INDEX reservation_reported_source
  ON reservation_requests (self_reported_source, created_at) WHERE self_reported_source IS NOT NULL;
