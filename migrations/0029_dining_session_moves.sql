ALTER TABLE dining_sessions ADD COLUMN last_operation_id TEXT NOT NULL DEFAULT '';
UPDATE dining_sessions SET last_operation_id = id WHERE last_operation_id = '';
ALTER TABLE table_allocations ADD COLUMN operation_id TEXT NOT NULL DEFAULT '';
ALTER TABLE table_allocations ADD COLUMN released_by_operation_id TEXT;
UPDATE table_allocations SET operation_id = (
  SELECT last_operation_id FROM dining_sessions WHERE id = table_allocations.session_id
) WHERE operation_id = '';

DROP TRIGGER table_allocation_insert_guard;
CREATE TRIGGER table_allocation_insert_guard
BEFORE INSERT ON table_allocations
WHEN NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  JOIN dining_tables table_row ON table_row.id = NEW.table_id
  JOIN zones ON zones.id = table_row.zone_id
  WHERE session.id = NEW.session_id AND session.status = 'active'
    AND session.is_synthetic = NEW.is_synthetic AND session.last_operation_id = NEW.operation_id
    AND table_row.is_synthetic = NEW.is_synthetic AND table_row.operational_status = 'available'
    AND table_row.revision = NEW.table_revision AND zones.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'table_allocation_not_available');
END;

DROP TRIGGER table_allocation_identity_guard;
CREATE TRIGGER table_allocation_identity_guard
BEFORE UPDATE OF id, session_id, table_id, table_revision, allocated_by, allocated_at, is_synthetic, operation_id ON table_allocations
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.table_id <> OLD.table_id
  OR NEW.table_revision <> OLD.table_revision OR NEW.allocated_by <> OLD.allocated_by
  OR NEW.allocated_at <> OLD.allocated_at OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.operation_id <> OLD.operation_id
BEGIN
  SELECT RAISE(ABORT, 'immutable_table_allocation');
END;

CREATE TRIGGER table_allocation_release_guard
BEFORE UPDATE OF released_by, released_at, release_reason, released_by_operation_id ON table_allocations
WHEN OLD.released_at IS NOT NULL OR NEW.released_at IS NULL OR NEW.released_by IS NULL
  OR NEW.released_by_operation_id IS NULL OR NEW.release_reason IS NULL
  OR NOT EXISTS (
    SELECT 1 FROM dining_sessions session
    WHERE session.id = OLD.session_id AND session.status = 'active'
      AND session.last_operation_id = NEW.released_by_operation_id
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_table_allocation_release');
END;

DROP TRIGGER dining_session_revision_guard;
CREATE TRIGGER dining_session_revision_guard
BEFORE UPDATE OF status, party_size, closed_by, closed_at, last_operation_id ON dining_sessions
WHEN NEW.revision <> OLD.revision + 1 OR NEW.last_operation_id = OLD.last_operation_id
BEGIN
  SELECT RAISE(ABORT, 'invalid_dining_session_revision');
END;

CREATE TRIGGER dining_table_move_out_guard
BEFORE UPDATE OF operational_status ON dining_tables
WHEN OLD.operational_status = 'occupied' AND NEW.operational_status = 'needs_cleaning'
  AND NOT EXISTS (
    SELECT 1 FROM table_allocations allocation
    JOIN dining_sessions session ON session.id = allocation.session_id
    WHERE allocation.table_id = NEW.id AND allocation.released_at IS NOT NULL
      AND allocation.release_reason = 'moved' AND session.status = 'active'
      AND allocation.released_by_operation_id = session.last_operation_id
  )
BEGIN
  SELECT RAISE(ABORT, 'occupied_table_requires_audited_move');
END;
