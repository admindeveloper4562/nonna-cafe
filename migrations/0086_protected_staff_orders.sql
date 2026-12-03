DROP TRIGGER order_insert_guard;
CREATE TRIGGER order_insert_guard
BEFORE INSERT ON orders
WHEN NEW.status <> 'building' OR NEW.revision <> 0 OR NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  WHERE session.id = NEW.session_id AND session.status = 'active'
    AND session.is_synthetic = NEW.is_synthetic
    AND EXISTS (
      SELECT 1 FROM table_allocations allocation
      JOIN dining_tables table_row ON table_row.id = allocation.table_id
      JOIN zones zone ON zone.id = table_row.zone_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id
        AND allocation.is_synthetic = NEW.is_synthetic AND table_row.is_synthetic = NEW.is_synthetic
        AND zone.is_synthetic = NEW.is_synthetic AND table_row.operational_status = 'occupied'
    )
    AND NOT EXISTS (
      SELECT 1 FROM table_allocations allocation
      JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id
        AND allocation.is_synthetic = NEW.is_synthetic AND table_row.is_synthetic = NEW.is_synthetic
        AND table_row.operational_status <> 'occupied'
    )
    AND (
      (NEW.entry_source = 'guest' AND NEW.is_synthetic = 1 AND NEW.entered_by IS NULL
        AND NEW.guest_device_session_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM guest_device_sessions guest
          WHERE guest.id = NEW.guest_device_session_id AND guest.session_id = session.id
            AND guest.revoked_at IS NULL AND guest.is_synthetic = 1))
      OR
      (NEW.entry_source IN ('staff', 'event_preorder') AND NEW.is_synthetic = 1
        AND NEW.entered_by IS NOT NULL AND NEW.guest_device_session_id IS NULL
        AND EXISTS (SELECT 1 FROM users actor WHERE actor.id = NEW.entered_by AND actor.status = 'active'
          AND actor.auth_provider = 'development' AND actor.is_synthetic = 1
          AND (actor.role IN ('owner', 'manager') OR (actor.role = 'staff' AND EXISTS (
            SELECT 1 FROM employee_records employee WHERE employee.user_id = actor.id
              AND employee.is_synthetic = 1 AND employee.classification = 'R'
              AND employee.employment_status NOT IN ('resigned', 'suspended'))))))
      OR
      (NEW.entry_source = 'staff' AND NEW.is_synthetic = 0
        AND NEW.entered_by IS NOT NULL AND NEW.guest_device_session_id IS NULL
        AND EXISTS (SELECT 1 FROM users actor
          JOIN protected_auth_identities identity ON identity.user_id = actor.id
            AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL
          WHERE actor.id = NEW.entered_by AND actor.status = 'active' AND actor.is_synthetic = 0
            AND actor.auth_provider = 'development'
            AND (actor.role IN ('owner', 'manager') OR (actor.role = 'staff' AND EXISTS (
              SELECT 1 FROM employee_records employee WHERE employee.user_id = actor.id
                AND employee.is_synthetic = 0 AND employee.classification = 'R'
                AND employee.employment_status = 'active')))))
    )
)
BEGIN
  SELECT RAISE(ABORT, 'order_session_not_available');
END;
