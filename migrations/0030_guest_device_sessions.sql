CREATE TABLE guest_device_sessions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE RESTRICT,
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
  device_limit INTEGER NOT NULL CHECK (device_limit BETWEEN 1 AND 100),
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  revoked_at TEXT,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1))
);

CREATE INDEX guest_device_sessions_active ON guest_device_sessions (session_id, revoked_at, created_at);

CREATE TRIGGER guest_device_session_insert_guard
BEFORE INSERT ON guest_device_sessions
WHEN NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  JOIN table_allocations allocation ON allocation.session_id = session.id
  JOIN dining_tables table_row ON table_row.id = allocation.table_id
  WHERE session.id = NEW.session_id AND session.status = 'active' AND session.is_synthetic = NEW.is_synthetic
    AND session.last_operation_id = allocation.operation_id AND allocation.released_at IS NULL
    AND table_row.id = NEW.table_id AND table_row.operational_status = 'occupied' AND table_row.is_synthetic = NEW.is_synthetic
)
OR (SELECT count(*) FROM guest_device_sessions existing
    JOIN dining_sessions session ON session.id = existing.session_id
    WHERE existing.session_id = NEW.session_id AND existing.revoked_at IS NULL AND session.status = 'active'
      AND existing.is_synthetic = NEW.is_synthetic) >= NEW.device_limit
BEGIN
  SELECT RAISE(ABORT, 'guest_device_session_not_available');
END;

CREATE TRIGGER guest_device_session_identity_guard
BEFORE UPDATE OF id, session_id, table_id, token_hash, device_limit, created_at, is_synthetic ON guest_device_sessions
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.table_id <> OLD.table_id
  OR NEW.token_hash <> OLD.token_hash OR NEW.device_limit <> OLD.device_limit
  OR NEW.created_at <> OLD.created_at OR NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'immutable_guest_device_session');
END;

CREATE TRIGGER guest_device_session_revocation_guard
BEFORE UPDATE OF revoked_at ON guest_device_sessions
WHEN OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'invalid_guest_device_session_revocation');
END;

CREATE TRIGGER guest_device_session_last_seen_guard
BEFORE UPDATE OF last_seen_at ON guest_device_sessions
WHEN NEW.last_seen_at < OLD.last_seen_at
BEGIN
  SELECT RAISE(ABORT, 'guest_device_session_time_moved_backwards');
END;
