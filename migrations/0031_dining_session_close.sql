CREATE TRIGGER dining_session_status_transition_guard
BEFORE UPDATE OF status ON dining_sessions
WHEN NEW.status <> OLD.status AND NOT (OLD.status = 'active' AND NEW.status = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'invalid_dining_session_transition');
END;

DROP TRIGGER table_allocation_release_guard;
CREATE TRIGGER table_allocation_release_guard
BEFORE UPDATE OF released_by, released_at, release_reason, released_by_operation_id ON table_allocations
WHEN OLD.released_at IS NOT NULL OR NEW.released_at IS NULL OR NEW.released_by IS NULL
  OR NEW.released_by_operation_id IS NULL OR NEW.release_reason IS NULL
  OR NOT EXISTS (
    SELECT 1 FROM dining_sessions session
    WHERE session.id = OLD.session_id AND session.last_operation_id = NEW.released_by_operation_id
      AND ((NEW.release_reason = 'moved' AND session.status = 'active')
        OR (NEW.release_reason = 'session_closed' AND session.status = 'closed'
          AND session.closed_by = NEW.released_by AND session.closed_at = NEW.released_at))
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_table_allocation_release');
END;

DROP TRIGGER dining_table_move_out_guard;
CREATE TRIGGER dining_table_move_out_guard
BEFORE UPDATE OF operational_status ON dining_tables
WHEN OLD.operational_status = 'occupied' AND NEW.operational_status = 'needs_cleaning'
  AND NOT EXISTS (
    SELECT 1 FROM table_allocations allocation
    JOIN dining_sessions session ON session.id = allocation.session_id
    WHERE allocation.table_id = NEW.id AND allocation.released_at IS NOT NULL
      AND allocation.released_by_operation_id = session.last_operation_id
      AND ((allocation.release_reason = 'moved' AND session.status = 'active')
        OR (allocation.release_reason = 'session_closed' AND session.status = 'closed'
          AND session.closed_by = allocation.released_by AND session.closed_at = allocation.released_at))
  )
BEGIN
  SELECT RAISE(ABORT, 'occupied_table_requires_audited_move_or_departure');
END;
