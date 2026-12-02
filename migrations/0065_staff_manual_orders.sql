-- Orders may be entered by an authorized staff member or trusted preorder conversion.
-- Existing rows retain the guest origin and their original device association.
-- D1's local SQLite engine does not support DROP NOT NULL. Preserve existing
-- guest links while replacing this non-key column with its nullable form; child
-- tables continue referencing the stable orders table name.
DROP TRIGGER order_insert_guard;
DROP TRIGGER order_identity_guard;
DROP TRIGGER order_change_history_insert_guard;
ALTER TABLE orders RENAME COLUMN guest_device_session_id TO legacy_guest_device_session_id;
ALTER TABLE orders ADD COLUMN guest_device_session_id TEXT
  REFERENCES guest_device_sessions(id) ON DELETE RESTRICT;
UPDATE orders SET guest_device_session_id = legacy_guest_device_session_id;
ALTER TABLE orders DROP COLUMN legacy_guest_device_session_id;
ALTER TABLE orders ADD COLUMN entry_source TEXT NOT NULL DEFAULT 'guest'
  CHECK (entry_source IN ('guest', 'staff', 'event_preorder'));
ALTER TABLE orders ADD COLUMN entered_by TEXT REFERENCES users(id) ON DELETE RESTRICT;

CREATE TRIGGER order_insert_guard
BEFORE INSERT ON orders
WHEN NEW.status <> 'building' OR NEW.revision <> 0 OR NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  WHERE session.id = NEW.session_id AND session.status = 'active' AND session.is_synthetic = NEW.is_synthetic
    AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id AND table_row.operational_status = 'occupied')
    AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'occupied')
    AND (
      (NEW.entry_source = 'guest' AND NEW.entered_by IS NULL AND NEW.guest_device_session_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM guest_device_sessions guest
          WHERE guest.id = NEW.guest_device_session_id AND guest.session_id = session.id
            AND guest.revoked_at IS NULL AND guest.is_synthetic = NEW.is_synthetic))
      OR
      (NEW.entry_source IN ('staff', 'event_preorder') AND NEW.is_synthetic = 1
        AND NEW.entered_by IS NOT NULL AND NEW.guest_device_session_id IS NULL
        AND EXISTS (SELECT 1 FROM users actor WHERE actor.id = NEW.entered_by AND actor.status = 'active'
          AND actor.auth_provider = 'development'
          AND (actor.role IN ('owner', 'manager') OR (actor.role = 'staff' AND EXISTS (
            SELECT 1 FROM employee_records employee WHERE employee.user_id = actor.id
              AND employee.classification = 'R' AND employee.employment_status NOT IN ('resigned', 'suspended'))))))
    )
)
BEGIN
  SELECT RAISE(ABORT, 'order_session_not_available');
END;

CREATE TRIGGER order_identity_guard
BEFORE UPDATE OF id, session_id, guest_device_session_id, idempotency_key, request_hash, total_satang,
  currency, locale, is_synthetic, created_at, entry_source, entered_by ON orders
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id
  OR NEW.guest_device_session_id IS NOT OLD.guest_device_session_id
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.total_satang <> OLD.total_satang OR NEW.currency <> OLD.currency OR NEW.locale <> OLD.locale
  OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.created_at <> OLD.created_at
  OR NEW.entry_source <> OLD.entry_source OR NEW.entered_by IS NOT OLD.entered_by
BEGIN
  SELECT RAISE(ABORT, 'immutable_order_identity');
END;

CREATE TRIGGER order_change_history_insert_guard
BEFORE INSERT ON order_change_history
WHEN NEW.result_revision <> NEW.expected_revision + 1
  OR NOT EXISTS (
    SELECT 1 FROM orders source
    JOIN dining_sessions session ON session.id = source.session_id AND session.status = 'active'
    WHERE source.id = NEW.source_order_id AND source.session_id = NEW.session_id AND source.is_synthetic = 1
      AND source.revision = NEW.expected_revision AND source.status NOT IN ('cancelled', 'corrected', 'rejected')
      AND NOT EXISTS (SELECT 1 FROM bills WHERE session_id = source.session_id AND is_synthetic = 1)
      AND (
        (NEW.action IN ('customer_edit', 'customer_cancel') AND NEW.actor_id IS NULL
          AND source.entry_source = 'guest' AND source.guest_device_session_id IS NOT NULL
          AND source.status IN ('submitted', 'accepted')
          AND EXISTS (SELECT 1 FROM order_items item WHERE item.order_id = source.id AND item.status IN ('submitted', 'accepted'))
          AND NOT EXISTS (SELECT 1 FROM order_items item WHERE item.order_id = source.id AND item.status IN ('preparing', 'ready', 'delivered')))
        OR
        (NEW.action = 'manager_correction' AND NEW.actor_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM users actor WHERE actor.id = NEW.actor_id AND actor.role = 'manager')
          AND source.status IN ('submitted', 'accepted', 'preparing', 'partially_ready', 'ready', 'delivered')
          AND EXISTS (SELECT 1 FROM order_items item WHERE item.order_id = source.id AND item.status IN ('preparing', 'ready', 'delivered')))
      )
  )
  OR (NEW.action = 'customer_cancel' AND (NEW.replacement_order_id IS NOT NULL OR NEW.result_total_satang <> 0))
  OR (NEW.action <> 'customer_cancel' AND NOT EXISTS (
    SELECT 1 FROM orders replacement JOIN orders source ON source.id = NEW.source_order_id
    WHERE replacement.id = NEW.replacement_order_id AND replacement.session_id = NEW.session_id
      AND replacement.guest_device_session_id IS source.guest_device_session_id
      AND replacement.entry_source = source.entry_source AND replacement.entered_by IS source.entered_by
      AND replacement.locale = source.locale AND replacement.is_synthetic = 1
      AND replacement.status = 'submitted' AND replacement.revision = 1
      AND replacement.idempotency_key = NEW.idempotency_key
      AND replacement.total_satang = NEW.result_total_satang
  ))
BEGIN
  SELECT RAISE(ABORT, 'order_change_snapshot_conflict');
END;
