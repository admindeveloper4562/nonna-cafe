CREATE TRIGGER paid_table_departure_guard
BEFORE UPDATE OF operational_status ON dining_tables
WHEN OLD.operational_status = 'paid' AND NEW.operational_status = 'needs_cleaning'
  AND NOT EXISTS (
    SELECT 1 FROM table_allocations allocation
    JOIN dining_sessions session ON session.id = allocation.session_id
    JOIN bills bill ON bill.session_id = session.id AND bill.status = 'settled'
    WHERE allocation.table_id = OLD.id AND allocation.released_at IS NOT NULL
      AND allocation.release_reason = 'session_closed'
      AND allocation.released_by_operation_id = session.last_operation_id
      AND session.status = 'closed'
  )
BEGIN
  SELECT RAISE(ABORT, 'paid_table_requires_settled_departure');
END;
