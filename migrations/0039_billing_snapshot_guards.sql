CREATE UNIQUE INDEX bill_payment_allocation_one_portion
  ON bill_payment_allocations (payment_id);

CREATE TRIGGER bill_snapshot_requires_accepted_items
BEFORE INSERT ON bills
WHEN EXISTS (
  SELECT 1 FROM orders order_row JOIN order_items item ON item.order_id = order_row.id
  WHERE order_row.session_id = NEW.session_id AND order_row.is_synthetic = 1
    AND item.is_synthetic = 1 AND item.status = 'submitted'
)
BEGIN
  SELECT RAISE(ABORT, 'bill_requires_accepted_order_items');
END;

CREATE TRIGGER bill_snapshot_item_rejection_guard
BEFORE UPDATE OF status ON order_items
WHEN NEW.status IN ('rejected', 'cancelled', 'corrected')
  AND EXISTS (
    SELECT 1 FROM orders order_row JOIN bills bill ON bill.session_id = order_row.session_id
    WHERE order_row.id = OLD.order_id AND bill.is_synthetic = 1
  )
BEGIN
  SELECT RAISE(ABORT, 'bill_requires_manager_adjustment');
END;
