CREATE TRIGGER bill_line_provenance_guard
BEFORE INSERT ON bill_lines
WHEN NOT EXISTS (
  SELECT 1 FROM bills bill
  JOIN orders source ON source.session_id = bill.session_id
  JOIN order_items item ON item.order_id = source.id
  WHERE bill.id = NEW.bill_id AND item.id = NEW.source_order_item_id
    AND bill.is_synthetic = source.is_synthetic AND bill.is_synthetic = item.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'bill_line_provenance_mismatch');
END;

CREATE TRIGGER service_day_attribution_provenance_guard
BEFORE INSERT ON service_day_attributions
WHEN NOT EXISTS (
  SELECT 1 FROM service_days day
  WHERE day.id = NEW.service_day_id AND day.is_synthetic = NEW.is_synthetic
    AND (
      (NEW.event_type IN ('dining_session.opened', 'dining_session.closed') AND EXISTS (
        SELECT 1 FROM dining_sessions session
        WHERE session.id = NEW.entity_id AND session.is_synthetic = NEW.is_synthetic
      ))
      OR (NEW.event_type = 'order.submitted' AND EXISTS (
        SELECT 1 FROM orders source
        WHERE source.id = NEW.entity_id AND source.is_synthetic = NEW.is_synthetic
      ))
      OR (NEW.event_type IN ('bill.requested', 'bill.settled') AND EXISTS (
        SELECT 1 FROM bills bill
        WHERE bill.id = NEW.entity_id AND bill.is_synthetic = NEW.is_synthetic
      ))
      OR (NEW.event_type IN ('payment.submitted', 'payment.verified', 'payment.rejected') AND EXISTS (
        SELECT 1 FROM bill_payments payment
        JOIN bills bill ON bill.id = payment.bill_id
        WHERE payment.id = NEW.entity_id AND bill.is_synthetic = NEW.is_synthetic
      ))
    )
)
BEGIN
  SELECT RAISE(ABORT, 'service_day_attribution_provenance_mismatch');
END;

CREATE TRIGGER service_day_attribution_immutable_update
BEFORE UPDATE ON service_day_attributions
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_attribution');
END;

CREATE TRIGGER service_day_attribution_immutable_delete
BEFORE DELETE ON service_day_attributions
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_day_attribution');
END;
