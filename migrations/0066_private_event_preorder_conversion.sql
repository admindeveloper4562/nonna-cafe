ALTER TABLE orders ADD COLUMN private_event_id TEXT REFERENCES private_events(id) ON DELETE RESTRICT;
ALTER TABLE private_events ADD COLUMN preorder_order_id TEXT REFERENCES orders(id) ON DELETE RESTRICT;
ALTER TABLE private_events ADD COLUMN preorder_converted_by TEXT REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE private_events ADD COLUMN preorder_converted_at TEXT;
ALTER TABLE private_events ADD COLUMN preorder_review_reason TEXT
  CHECK (preorder_review_reason IS NULL OR preorder_review_reason IN ('menu_changed', 'menu_unavailable', 'locale_mismatch'));
ALTER TABLE private_events ADD COLUMN preorder_reviewed_by TEXT REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE private_events ADD COLUMN preorder_reviewed_at TEXT;

CREATE INDEX orders_private_event ON orders (private_event_id, created_at) WHERE private_event_id IS NOT NULL;
CREATE UNIQUE INDEX private_event_preorder_review_audit
  ON audit_events(entity_id)
  WHERE entity_type = 'private_event' AND action = 'private_event.preorders.review_required';

CREATE TRIGGER order_private_event_insert_guard
BEFORE INSERT ON orders
WHEN (NEW.entry_source = 'event_preorder' AND NOT EXISTS (
    SELECT 1 FROM private_events event
    JOIN dining_sessions session ON session.id = event.dining_session_id
      AND session.id = NEW.session_id AND session.status = 'active' AND session.is_synthetic = 1
    JOIN users actor ON actor.id = NEW.entered_by AND actor.status = 'active'
      AND actor.auth_provider = 'development' AND actor.role IN ('owner', 'manager')
    WHERE event.id = NEW.private_event_id AND event.is_synthetic = 1 AND event.status = 'arrived'
      AND NEW.is_synthetic = 1 AND NEW.guest_device_session_id IS NULL AND NEW.entered_by IS NOT NULL
      AND ((event.preorder_status IN ('pending_conversion', 'requires_review') AND event.preorder_order_id IS NULL)
        OR (event.preorder_status = 'converted' AND event.preorder_order_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM orders root_order WHERE root_order.id = event.preorder_order_id
            AND root_order.private_event_id = event.id AND root_order.session_id = event.dining_session_id
            AND root_order.entry_source = 'event_preorder')))
      AND EXISTS (SELECT 1 FROM private_event_preorders preorder WHERE preorder.private_event_id = event.id
        AND preorder.revision = event.preorder_revision)
  )) OR (NEW.entry_source <> 'event_preorder' AND NEW.private_event_id IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'order_private_event_link_conflict');
END;

CREATE TRIGGER order_private_event_link_immutable
BEFORE UPDATE OF private_event_id ON orders
WHEN NEW.private_event_id IS NOT OLD.private_event_id
BEGIN
  SELECT RAISE(ABORT, 'immutable_order_private_event_link');
END;

CREATE TRIGGER order_change_history_event_link_guard
BEFORE INSERT ON order_change_history
WHEN NEW.action = 'manager_correction'
  AND EXISTS (SELECT 1 FROM orders source WHERE source.id = NEW.source_order_id AND source.entry_source = 'event_preorder')
  AND NOT EXISTS (SELECT 1 FROM orders source JOIN orders replacement ON replacement.id = NEW.replacement_order_id
    WHERE source.id = NEW.source_order_id AND replacement.private_event_id IS source.private_event_id
      AND replacement.entry_source = 'event_preorder' AND replacement.session_id = source.session_id)
BEGIN
  SELECT RAISE(ABORT, 'order_correction_private_event_link_conflict');
END;

DROP TRIGGER private_event_revision_guard;
CREATE TRIGGER private_event_revision_guard
BEFORE UPDATE ON private_events
WHEN NEW.revision <> OLD.revision + 1
  OR (OLD.status = 'arrived' AND NEW.status <> 'arrived')
  OR (OLD.status = 'cancelled' AND NEW.status <> 'cancelled')
  OR (NEW.status <> OLD.status AND NOT (
      (OLD.status = 'scheduled' AND NEW.status = 'arrived'
        AND NEW.dining_session_id IS NOT NULL AND NEW.arrived_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = NEW.dining_session_id
          AND session.reservation_id = NEW.reservation_id AND session.status = 'active' AND session.is_synthetic = 1))
      OR (OLD.status = 'scheduled' AND NEW.status = 'cancelled'
        AND EXISTS (SELECT 1 FROM reservation_requests request WHERE request.id = NEW.reservation_id
          AND request.status IN ('cancelled', 'declined', 'expired', 'no_show')))))
  OR (NEW.preorder_status <> OLD.preorder_status AND NOT (
      (OLD.preorder_status IN ('none', 'draft') AND NEW.preorder_status = 'draft' AND NEW.status = 'scheduled')
      OR (OLD.preorder_status = 'draft' AND NEW.preorder_status = 'approved' AND NEW.status = 'scheduled'
        AND NEW.preorder_revision > 0 AND NEW.preorder_approved_by IS NOT NULL AND NEW.preorder_approved_at IS NOT NULL)
      OR (OLD.preorder_status = 'approved' AND NEW.preorder_status = 'pending_conversion' AND NEW.status = 'arrived')
      OR (OLD.preorder_status = 'pending_conversion' AND NEW.preorder_status = 'requires_review'
        AND NEW.status = 'arrived' AND NEW.preorder_review_reason IS NOT NULL)
      OR (OLD.preorder_status = 'pending_conversion' AND NEW.preorder_status = 'converted'
        AND NEW.status = 'arrived' AND NEW.preorder_order_id IS NOT NULL)
      OR (OLD.preorder_status = 'requires_review' AND NEW.preorder_status = 'converted'
        AND NEW.status = 'arrived' AND NEW.preorder_order_id IS NOT NULL
        AND NEW.preorder_reviewed_by IS NOT NULL AND NEW.preorder_reviewed_at IS NOT NULL)
      OR (OLD.preorder_status IN ('draft', 'approved') AND NEW.preorder_status = 'cancelled' AND NEW.status = 'cancelled')))
  OR (NEW.preorder_revision <> OLD.preorder_revision AND NOT (
      NEW.preorder_revision = OLD.preorder_revision + 1 AND NEW.status = 'scheduled'
      AND NEW.preorder_status = 'draft' AND NEW.preorder_approved_by IS NULL AND NEW.preorder_approved_at IS NULL))
  OR (NEW.dining_session_id IS NOT OLD.dining_session_id AND NOT (
      OLD.dining_session_id IS NULL AND NEW.dining_session_id IS NOT NULL AND NEW.status = 'arrived'))
  OR (NEW.deposit_policy_revision IS NOT OLD.deposit_policy_revision)
BEGIN
  SELECT RAISE(ABORT, 'invalid_private_event_revision_or_transition');
END;

CREATE TRIGGER private_event_preorder_conversion_guard
BEFORE UPDATE ON private_events
WHEN (OLD.preorder_order_id IS NOT NULL AND NEW.preorder_order_id IS NOT OLD.preorder_order_id)
  OR (OLD.preorder_converted_by IS NOT NULL AND NEW.preorder_converted_by IS NOT OLD.preorder_converted_by)
  OR (OLD.preorder_converted_at IS NOT NULL AND NEW.preorder_converted_at IS NOT OLD.preorder_converted_at)
  OR (OLD.preorder_review_reason IS NOT NULL AND NEW.preorder_review_reason IS NOT OLD.preorder_review_reason)
  OR (OLD.preorder_reviewed_by IS NOT NULL AND NEW.preorder_reviewed_by IS NOT OLD.preorder_reviewed_by)
  OR (OLD.preorder_reviewed_at IS NOT NULL AND NEW.preorder_reviewed_at IS NOT OLD.preorder_reviewed_at)
  OR (NEW.preorder_status = 'requires_review' AND NEW.preorder_review_reason IS NULL)
  OR (NEW.preorder_status NOT IN ('requires_review', 'converted') AND NEW.preorder_review_reason IS NOT NULL)
  OR (NEW.preorder_status = 'converted' AND (NEW.preorder_order_id IS NULL OR NEW.preorder_converted_by IS NULL
    OR NEW.preorder_converted_at IS NULL OR NOT EXISTS (SELECT 1 FROM orders order_row
      WHERE order_row.id = NEW.preorder_order_id AND order_row.private_event_id = NEW.id
        AND order_row.entry_source = 'event_preorder' AND order_row.session_id = NEW.dining_session_id
        AND order_row.entered_by = NEW.preorder_converted_by AND order_row.guest_device_session_id IS NULL
        AND order_row.is_synthetic = 1 AND order_row.status <> 'building')))
  OR (NEW.preorder_status = 'converted' AND ((NEW.preorder_review_reason IS NULL
      AND (NEW.preorder_reviewed_by IS NOT NULL OR NEW.preorder_reviewed_at IS NOT NULL))
    OR (NEW.preorder_review_reason IS NOT NULL AND (NEW.preorder_reviewed_by IS NULL OR NEW.preorder_reviewed_at IS NULL
      OR NEW.preorder_reviewed_by IS NOT NEW.preorder_converted_by))))
  OR (NEW.preorder_status <> 'converted' AND (NEW.preorder_order_id IS NOT NULL
    OR NEW.preorder_converted_by IS NOT NULL OR NEW.preorder_converted_at IS NOT NULL
    OR NEW.preorder_reviewed_by IS NOT NULL OR NEW.preorder_reviewed_at IS NOT NULL))
BEGIN
  SELECT RAISE(ABORT, 'invalid_private_event_preorder_conversion');
END;

CREATE TRIGGER private_event_conversion_requires_lines
BEFORE UPDATE OF preorder_status ON private_events
WHEN NEW.preorder_status = 'converted' AND NOT EXISTS (
  SELECT 1 FROM private_event_preorders preorder
  WHERE preorder.private_event_id = NEW.id AND preorder.revision = NEW.preorder_revision
)
BEGIN
  SELECT RAISE(ABORT, 'private_event_preorders_required');
END;
