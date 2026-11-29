ALTER TABLE media_asset_records ADD COLUMN category TEXT NOT NULL DEFAULT 'unclassified';
ALTER TABLE media_asset_records ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags_json));
ALTER TABLE media_asset_records ADD COLUMN individual_restrictions TEXT;
ALTER TABLE media_asset_records ADD COLUMN publication_date_status TEXT;

CREATE INDEX media_assets_category_rights ON media_asset_records (category, rights_state, owner_publication_status);
CREATE UNIQUE INDEX placements_default_asset_unique
  ON placements (media_id, placement_type) WHERE page_revision_id IS NULL;
