ALTER TABLE content_calendar ADD COLUMN hook_th TEXT NOT NULL DEFAULT '' CHECK (length(hook_th) <= 500);
ALTER TABLE content_calendar ADD COLUMN hook_en TEXT NOT NULL DEFAULT '' CHECK (length(hook_en) <= 500);
ALTER TABLE content_calendar ADD COLUMN cta_th TEXT NOT NULL DEFAULT '' CHECK (length(cta_th) <= 500);
ALTER TABLE content_calendar ADD COLUMN cta_en TEXT NOT NULL DEFAULT '' CHECK (length(cta_en) <= 500);
ALTER TABLE content_calendar ADD COLUMN hashtags_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(hashtags_json));
ALTER TABLE content_calendar ADD COLUMN series TEXT CHECK (series IS NULL OR length(series) <= 100);
