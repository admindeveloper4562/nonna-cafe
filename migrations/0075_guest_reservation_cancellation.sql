-- Preserve explicit actor provenance when a guest releases a reserved table.
DROP TRIGGER IF EXISTS reservation_table_allocation_insert_guard;
DROP TRIGGER IF EXISTS reservation_table_allocation_identity_guard;
DROP TRIGGER IF EXISTS reservation_table_allocation_release_guard;
DROP TRIGGER IF EXISTS dining_table_reservation_status_guard;
DROP TRIGGER IF EXISTS table_allocation_insert_guard;

ALTER TABLE reservation_table_allocations RENAME TO reservation_table_allocations_previous;

CREATE TABLE reservation_table_allocations (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservation_requests(id) ON DELETE RESTRICT,
  table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE RESTRICT,
  operation_id TEXT NOT NULL CHECK (length(operation_id) BETWEEN 1 AND 80),
  table_revision INTEGER NOT NULL CHECK (table_revision > 0),
  allocated_by TEXT NOT NULL REFERENCES users(id),
  allocated_at TEXT NOT NULL,
  released_by TEXT REFERENCES users(id),
  released_at TEXT,
  release_reason TEXT CHECK (release_reason IS NULL OR release_reason IN ('reassigned', 'unassigned', 'guest_arrived', 'cancelled', 'no_show')),
  release_actor_type TEXT CHECK (release_actor_type IS NULL OR release_actor_type IN ('staff', 'guest')),
  CHECK ((released_at IS NULL AND released_by IS NULL AND release_reason IS NULL AND release_actor_type IS NULL)
      OR (released_at IS NOT NULL AND release_reason IS NOT NULL
        AND ((release_actor_type = 'staff' AND released_by IS NOT NULL)
          OR (release_actor_type = 'guest' AND released_by IS NULL AND release_reason = 'cancelled'))))
);

INSERT INTO reservation_table_allocations
  (id, reservation_id, table_id, operation_id, table_revision, allocated_by, allocated_at,
   released_by, released_at, release_reason, release_actor_type)
SELECT id, reservation_id, table_id, operation_id, table_revision, allocated_by, allocated_at,
       released_by, released_at, release_reason,
       CASE WHEN released_at IS NULL THEN NULL ELSE 'staff' END
FROM reservation_table_allocations_previous;

DROP TABLE reservation_table_allocations_previous;

CREATE UNIQUE INDEX reservation_table_allocations_one_active_table
  ON reservation_table_allocations (table_id) WHERE released_at IS NULL;
CREATE UNIQUE INDEX reservation_table_allocations_one_active_pair
  ON reservation_table_allocations (reservation_id, table_id) WHERE released_at IS NULL;
CREATE INDEX reservation_table_allocations_history
  ON reservation_table_allocations (reservation_id, allocated_at, released_at);

CREATE TRIGGER reservation_table_allocation_insert_guard
BEFORE INSERT ON reservation_table_allocations
WHEN NEW.released_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'reservation_table_assignment_not_available')
    WHERE NOT EXISTS (
      SELECT 1 FROM reservation_requests request
      JOIN reservation_allocations booking ON booking.reservation_id = request.id AND booking.released_at IS NULL
      JOIN dining_tables table_row ON table_row.id = NEW.table_id
      WHERE request.id = NEW.reservation_id AND request.status = 'confirmed'
        AND request.table_assignment_operation_id = NEW.operation_id
        AND request.is_synthetic = table_row.is_synthetic AND booking.zone_id = table_row.zone_id
        AND table_row.operational_status = 'available' AND table_row.revision = NEW.table_revision
        AND EXISTS (SELECT 1 FROM zones WHERE id = table_row.zone_id AND active = 1)
    );
END;

CREATE TRIGGER reservation_table_allocation_identity_guard
BEFORE UPDATE OF id, reservation_id, table_id, operation_id, table_revision, allocated_by, allocated_at ON reservation_table_allocations
WHEN NEW.id <> OLD.id OR NEW.reservation_id <> OLD.reservation_id OR NEW.table_id <> OLD.table_id
  OR NEW.operation_id <> OLD.operation_id OR NEW.table_revision <> OLD.table_revision
  OR NEW.allocated_by <> OLD.allocated_by OR NEW.allocated_at <> OLD.allocated_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_reservation_table_allocation');
END;

CREATE TRIGGER reservation_table_allocation_release_guard
BEFORE UPDATE OF released_by, released_at, release_reason, release_actor_type ON reservation_table_allocations
WHEN OLD.released_at IS NOT NULL OR NEW.released_at IS NULL
  OR NOT ((NEW.release_actor_type = 'staff' AND NEW.released_by IS NOT NULL)
    OR (NEW.release_actor_type = 'guest' AND NEW.released_by IS NULL AND NEW.release_reason = 'cancelled'))
BEGIN
  SELECT RAISE(ABORT, 'invalid_reservation_table_release');
END;

CREATE TRIGGER dining_table_reservation_status_guard
BEFORE UPDATE OF operational_status ON dining_tables
WHEN (NEW.operational_status = 'reserved' AND (OLD.operational_status <> 'available' OR NOT EXISTS (
    SELECT 1 FROM reservation_table_allocations assignment
    JOIN reservation_requests request ON request.id = assignment.reservation_id
    WHERE assignment.table_id = NEW.id AND assignment.released_at IS NULL AND request.status = 'confirmed'
  )))
  OR (OLD.operational_status = 'reserved' AND NEW.operational_status = 'available' AND NOT EXISTS (
    SELECT 1 FROM reservation_table_allocations assignment
    JOIN reservation_requests request ON request.id = assignment.reservation_id
    WHERE assignment.table_id = NEW.id AND assignment.released_at = NEW.updated_at
      AND assignment.release_reason IN ('reassigned', 'unassigned', 'cancelled', 'no_show')
      AND ((assignment.release_reason IN ('reassigned', 'unassigned') AND request.status = 'confirmed')
        OR (assignment.release_reason IN ('cancelled', 'no_show') AND request.status = assignment.release_reason))
  ))
  OR (OLD.operational_status = 'reserved' AND NEW.operational_status = 'occupied' AND NOT EXISTS (
    SELECT 1 FROM reservation_table_allocations assignment
    JOIN dining_sessions session ON session.reservation_id = assignment.reservation_id AND session.status = 'active'
    JOIN table_allocations allocation ON allocation.session_id = session.id AND allocation.table_id = assignment.table_id
      AND allocation.released_at IS NULL
    WHERE assignment.table_id = NEW.id AND assignment.released_at IS NULL
  ))
  OR (OLD.operational_status = 'reserved' AND NEW.operational_status NOT IN ('available', 'occupied'))
BEGIN
  SELECT RAISE(ABORT, 'invalid_reserved_table_transition');
END;

CREATE TRIGGER table_allocation_insert_guard
BEFORE INSERT ON table_allocations
WHEN NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  JOIN dining_tables table_row ON table_row.id = NEW.table_id
  JOIN zones ON zones.id = table_row.zone_id
  WHERE session.id = NEW.session_id AND session.status = 'active'
    AND session.is_synthetic = NEW.is_synthetic
    AND table_row.is_synthetic = NEW.is_synthetic AND table_row.revision = NEW.table_revision AND zones.active = 1
    AND (table_row.operational_status = 'available' OR (table_row.operational_status = 'reserved'
      AND session.reservation_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM reservation_table_allocations assignment
        WHERE assignment.reservation_id = session.reservation_id AND assignment.table_id = table_row.id AND assignment.released_at IS NULL
      )))
)
BEGIN
  SELECT RAISE(ABORT, 'table_allocation_not_available');
END;
