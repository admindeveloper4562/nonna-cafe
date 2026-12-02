-- A receipt snapshot is intentionally bounded to 200 lines by its contract.
-- Prevent creating a bill that the receipt document cannot represent fully.
CREATE TRIGGER bill_snapshot_line_limit
BEFORE INSERT ON bills
WHEN (
  SELECT COUNT(*)
  FROM orders order_row
  JOIN order_items item ON item.order_id = order_row.id
  WHERE order_row.session_id = NEW.session_id AND order_row.is_synthetic = 1
    AND order_row.status NOT IN ('rejected', 'cancelled')
    AND item.is_synthetic = 1 AND item.status NOT IN ('rejected', 'cancelled', 'corrected')
) > 200
BEGIN
  SELECT RAISE(ABORT, 'bill_snapshot_exceeds_supported_line_limit');
END;

-- Defend the immutable receipt independently of the route. Array positions
-- correspond to the bill's stable created_at/source-item ordering.
CREATE TRIGGER bill_payment_receipt_lines_complete
BEFORE INSERT ON bill_payment_receipts
WHEN json_array_length(NEW.snapshot_json, '$.lines') <> (
    SELECT COUNT(*) FROM bill_lines WHERE bill_id = NEW.bill_id
  )
  OR COALESCE((
    SELECT SUM(CAST(json_extract(receipt_line.value, '$.totalSatang') AS INTEGER))
    FROM json_each(NEW.snapshot_json, '$.lines') receipt_line
  ), -1) <> COALESCE((
    SELECT SUM(total_satang) FROM bill_lines WHERE bill_id = NEW.bill_id
  ), -1)
  OR EXISTS (
    SELECT 1
    FROM json_each(NEW.snapshot_json, '$.lines') receipt_line
    LEFT JOIN (
      SELECT source_order_item_id, item_name_snapshot, locale, quantity,
        unit_price_satang, total_satang,
        ROW_NUMBER() OVER (ORDER BY created_at, source_order_item_id) - 1 AS line_index
      FROM bill_lines WHERE bill_id = NEW.bill_id
    ) billed_line ON billed_line.line_index = CAST(receipt_line.key AS INTEGER)
    WHERE billed_line.source_order_item_id IS NULL
      OR json_extract(receipt_line.value, '$.name') IS NOT billed_line.item_name_snapshot
      OR json_extract(receipt_line.value, '$.locale') IS NOT billed_line.locale
      OR json_extract(receipt_line.value, '$.quantity') IS NOT billed_line.quantity
      OR json_extract(receipt_line.value, '$.unitPriceSatang') IS NOT billed_line.unit_price_satang
      OR json_extract(receipt_line.value, '$.totalSatang') IS NOT billed_line.total_satang
  )
  OR COALESCE((
    SELECT SUM(CAST(json_extract(receipt_line.value, '$.totalSatang') AS INTEGER))
    FROM json_each(NEW.snapshot_json, '$.lines') receipt_line
  ), -1) <> (SELECT subtotal_satang FROM bills WHERE id = NEW.bill_id)
BEGIN
  SELECT RAISE(ABORT, 'bill_receipt_snapshot_incomplete');
END;
