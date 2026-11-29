CREATE TABLE dining_sessions (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  party_size INTEGER NOT NULL CHECK (party_size BETWEEN 1 AND 100),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  opened_by TEXT NOT NULL REFERENCES users(id),
  opened_at TEXT NOT NULL,
  closed_by TEXT REFERENCES users(id),
  closed_at TEXT,
  CHECK ((status = 'active' AND closed_by IS NULL AND closed_at IS NULL)
      OR (status = 'closed' AND closed_by IS NOT NULL AND closed_at IS NOT NULL))
);

CREATE INDEX dining_sessions_active_time ON dining_sessions (status, opened_at DESC);

CREATE TABLE table_allocations (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE RESTRICT,
  table_revision INTEGER NOT NULL CHECK (table_revision > 0),
  allocated_by TEXT NOT NULL REFERENCES users(id),
  allocated_at TEXT NOT NULL,
  released_by TEXT REFERENCES users(id),
  released_at TEXT,
  release_reason TEXT CHECK (release_reason IS NULL OR release_reason IN ('moved', 'session_closed')),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  CHECK ((released_at IS NULL AND released_by IS NULL AND release_reason IS NULL)
      OR (released_at IS NOT NULL AND released_by IS NOT NULL AND release_reason IS NOT NULL))
);

CREATE UNIQUE INDEX table_allocations_one_active_table ON table_allocations (table_id) WHERE released_at IS NULL;
CREATE UNIQUE INDEX table_allocations_one_active_pair ON table_allocations (session_id, table_id) WHERE released_at IS NULL;
CREATE INDEX table_allocations_session_history ON table_allocations (session_id, allocated_at, released_at);

CREATE TRIGGER table_allocation_insert_guard
BEFORE INSERT ON table_allocations
WHEN NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  JOIN dining_tables table_row ON table_row.id = NEW.table_id
  JOIN zones ON zones.id = table_row.zone_id
  WHERE session.id = NEW.session_id AND session.status = 'active'
    AND session.is_synthetic = NEW.is_synthetic
    AND table_row.is_synthetic = NEW.is_synthetic AND table_row.operational_status = 'available'
    AND table_row.revision = NEW.table_revision AND zones.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'table_allocation_not_available');
END;

CREATE TRIGGER table_allocation_identity_guard
BEFORE UPDATE OF id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic ON table_allocations
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.table_id <> OLD.table_id
  OR NEW.table_revision <> OLD.table_revision OR NEW.allocated_by <> OLD.allocated_by
  OR NEW.allocated_at <> OLD.allocated_at OR NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'immutable_table_allocation');
END;

CREATE TRIGGER dining_table_occupancy_guard
BEFORE UPDATE OF operational_status ON dining_tables
WHEN NEW.operational_status = 'occupied' AND OLD.operational_status <> 'occupied'
  AND NOT EXISTS (
    SELECT 1 FROM table_allocations allocation
    JOIN dining_sessions session ON session.id = allocation.session_id
    WHERE allocation.table_id = NEW.id AND allocation.released_at IS NULL
      AND allocation.is_synthetic = NEW.is_synthetic AND session.status = 'active'
  )
BEGIN
  SELECT RAISE(ABORT, 'occupied_table_requires_active_session');
END;

CREATE TRIGGER dining_table_active_allocation_guard
BEFORE UPDATE OF operational_status ON dining_tables
WHEN NEW.operational_status = 'available' AND EXISTS (
  SELECT 1 FROM table_allocations WHERE table_id = NEW.id AND released_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'active_dining_allocation_prevents_availability');
END;

CREATE TRIGGER dining_session_identity_guard
BEFORE UPDATE OF id, is_synthetic, opened_by, opened_at ON dining_sessions
WHEN NEW.id <> OLD.id OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.opened_by <> OLD.opened_by OR NEW.opened_at <> OLD.opened_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_dining_session_identity');
END;

CREATE TRIGGER dining_session_revision_guard
BEFORE UPDATE OF status, party_size, closed_by, closed_at ON dining_sessions
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_dining_session_revision');
END;

INSERT OR IGNORE INTO role_permissions (role, capability) VALUES
  ('manager', 'dining:read'), ('manager', 'dining:write'),
  ('staff', 'dining:read'), ('staff', 'dining:write');
