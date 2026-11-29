ALTER TABLE media_asset_records ADD COLUMN metadata_revision INTEGER NOT NULL DEFAULT 1 CHECK (metadata_revision > 0);
ALTER TABLE media_asset_records ADD COLUMN archived_at TEXT;

CREATE INDEX media_assets_archived_lookup ON media_asset_records (archived_at, category, asset_id);
