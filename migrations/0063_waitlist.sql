CREATE TABLE waitlist_entries (
  id TEXT PRIMARY KEY,
  party_size INTEGER NOT NULL CHECK (party_size BETWEEN 1 AND 100),
  preferred_zone_id TEXT REFERENCES zones(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('waiting', 'called', 'seated', 'cancelled', 'no_show')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  seated_session_id TEXT REFERENCES dining_sessions(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED,
  created_by TEXT NOT NULL REFERENCES users(id),
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((status = 'seated' AND seated_session_id IS NOT NULL) OR (status <> 'seated' AND seated_session_id IS NULL))
);

CREATE INDEX waitlist_queue ON waitlist_entries (status, created_at, id);

CREATE TRIGGER waitlist_entry_identity_guard
BEFORE UPDATE OF id, created_by, is_synthetic, created_at ON waitlist_entries
WHEN NEW.id <> OLD.id OR NEW.created_by <> OLD.created_by OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_waitlist_identity');
END;

CREATE TRIGGER waitlist_entry_revision_guard
BEFORE UPDATE OF party_size, preferred_zone_id, status, seated_session_id ON waitlist_entries
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_waitlist_revision');
END;
