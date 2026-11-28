ALTER TABLE media_uploads ADD COLUMN replacement_of TEXT REFERENCES media_asset_records(asset_id);
ALTER TABLE media_uploads ADD COLUMN replacement_expected_revision INTEGER CHECK (replacement_expected_revision IS NULL OR replacement_expected_revision > 0);

CREATE TABLE media_replacements (
  old_media_id TEXT PRIMARY KEY REFERENCES media_asset_records(asset_id),
  new_media_id TEXT NOT NULL UNIQUE REFERENCES media_asset_records(asset_id),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  CHECK (old_media_id <> new_media_id)
);

CREATE INDEX media_replacements_new_asset ON media_replacements (new_media_id);
