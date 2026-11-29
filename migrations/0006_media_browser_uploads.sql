ALTER TABLE media_asset_records ADD COLUMN source_filename TEXT;

CREATE TABLE media_uploads (
  upload_id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL UNIQUE REFERENCES media_asset_records(asset_id),
  created_by TEXT NOT NULL REFERENCES users(id),
  upload_token_hash TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  original_key TEXT NOT NULL UNIQUE,
  original_mime TEXT NOT NULL CHECK (original_mime IN ('image/jpeg', 'image/png', 'image/webp')),
  original_bytes INTEGER NOT NULL CHECK (original_bytes > 0 AND original_bytes <= 10485760),
  original_sha256 TEXT NOT NULL CHECK (length(original_sha256) = 64),
  original_width INTEGER,
  original_height INTEGER,
  derivative_key TEXT NOT NULL UNIQUE,
  derivative_mime TEXT NOT NULL CHECK (derivative_mime IN ('image/jpeg', 'image/png', 'image/webp')),
  derivative_bytes INTEGER NOT NULL CHECK (derivative_bytes > 0 AND derivative_bytes <= 3145728),
  derivative_sha256 TEXT NOT NULL CHECK (length(derivative_sha256) = 64),
  derivative_width INTEGER NOT NULL CHECK (derivative_width > 0 AND derivative_width <= 2048),
  derivative_height INTEGER NOT NULL CHECK (derivative_height > 0 AND derivative_height <= 2048),
  expires_at TEXT NOT NULL,
  original_uploaded_at TEXT,
  derivative_uploaded_at TEXT,
  finalized_at TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX media_uploads_expiry ON media_uploads (expires_at, finalized_at, cancelled_at);

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'media.upload'),
  ('marketing', 'media.upload');
