CREATE TABLE bill_receipt_reference_sequences (
  receipt_date TEXT PRIMARY KEY CHECK (
    length(receipt_date) = 8 AND receipt_date NOT GLOB '*[^0-9]*'
  ),
  last_number INTEGER NOT NULL CHECK (last_number BETWEEN 1 AND 9999)
);

CREATE TABLE bill_payment_receipts (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL UNIQUE REFERENCES bill_payments(id) ON DELETE RESTRICT,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  receipt_date TEXT NOT NULL CHECK (length(receipt_date) = 8 AND receipt_date NOT GLOB '*[^0-9]*'),
  receipt_reference TEXT NOT NULL UNIQUE CHECK (
    length(receipt_reference) = 17
    AND substr(receipt_reference, 1, 4) = 'REC-'
    AND substr(receipt_reference, 5, 8) = receipt_date
    AND substr(receipt_reference, 13, 1) = '-'
    AND substr(receipt_reference, 14, 4) NOT GLOB '*[^0-9]*'
  ),
  issued_at TEXT NOT NULL,
  snapshot_json TEXT NOT NULL CHECK (length(snapshot_json) <= 80000 AND json_valid(snapshot_json)),
  snapshot_sha256 TEXT NOT NULL CHECK (length(snapshot_sha256) = 64 AND snapshot_sha256 NOT GLOB '*[^a-f0-9]*'),
  issued_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX bill_payment_receipts_bill ON bill_payment_receipts (bill_id, issued_at DESC);

CREATE TRIGGER bill_receipt_sequence_increment_guard
BEFORE UPDATE ON bill_receipt_reference_sequences
WHEN NEW.receipt_date <> OLD.receipt_date OR NEW.last_number <> OLD.last_number + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_receipt_sequence_transition');
END;

CREATE TRIGGER bill_receipt_sequence_delete_guard
BEFORE DELETE ON bill_receipt_reference_sequences
BEGIN
  SELECT RAISE(ABORT, 'bill_receipt_sequence_is_audited');
END;

CREATE TRIGGER bill_payment_receipt_insert_guard
BEFORE INSERT ON bill_payment_receipts
WHEN NOT EXISTS (
  SELECT 1 FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
  JOIN bill_payment_allocations allocation ON allocation.payment_id = payment.id
  JOIN bill_portions portion ON portion.id = allocation.portion_id
  WHERE payment.id = NEW.payment_id AND payment.bill_id = NEW.bill_id
    AND payment.status = 'verified' AND payment.verified_by = NEW.issued_by
    AND NEW.receipt_date = strftime('%Y%m%d', NEW.issued_at, '+7 hours')
    AND json_extract(NEW.snapshot_json, '$.schemaVersion') = 1
    AND json_extract(NEW.snapshot_json, '$.documentType') = 'ordinary_receipt'
    AND json_extract(NEW.snapshot_json, '$.isTaxDocument') = 0
    AND json_extract(NEW.snapshot_json, '$.timezone') = 'Asia/Bangkok'
    AND json_extract(NEW.snapshot_json, '$.bill.reference') = bill.bill_reference
    AND json_extract(NEW.snapshot_json, '$.bill.currency') = bill.currency
    AND json_extract(NEW.snapshot_json, '$.bill.subtotalSatang') = bill.subtotal_satang
    AND json_extract(NEW.snapshot_json, '$.bill.discountSatang') = bill.discount_satang
    AND json_extract(NEW.snapshot_json, '$.bill.totalSatang') = bill.total_satang
    AND json_extract(NEW.snapshot_json, '$.payment.method') = payment.method
    AND json_extract(NEW.snapshot_json, '$.payment.billAmountSatang') = allocation.amount_satang
    AND json_extract(NEW.snapshot_json, '$.payment.tipSatang') = allocation.tip_satang
    AND json_extract(NEW.snapshot_json, '$.payment.receivedAmountSatang') = payment.received_amount_satang
    AND json_extract(NEW.snapshot_json, '$.payment.changeSatang') = payment.change_satang
    AND json_extract(NEW.snapshot_json, '$.payment.portionPosition') = portion.position
    AND bill.is_synthetic = 1 AND portion.portion_set_id = (
      SELECT set_row.id FROM bill_portion_sets set_row
      WHERE set_row.bill_id = bill.id AND set_row.revision = bill.portion_revision
    )
) OR NOT EXISTS (
  SELECT 1 FROM bill_receipt_reference_sequences sequence
  WHERE sequence.receipt_date = NEW.receipt_date
    AND sequence.last_number = CAST(substr(NEW.receipt_reference, 14, 4) AS INTEGER)
)
BEGIN
  SELECT RAISE(ABORT, 'bill_receipt_requires_verified_payment_and_sequence');
END;

CREATE TRIGGER bill_payment_receipt_immutable_update
BEFORE UPDATE ON bill_payment_receipts
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_receipt');
END;

CREATE TRIGGER bill_payment_receipt_immutable_delete
BEFORE DELETE ON bill_payment_receipts
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_payment_receipt');
END;

CREATE TRIGGER bill_payment_receipt_issue_audit
AFTER INSERT ON bill_payment_receipts
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
    VALUES ('bill-payment-receipt-' || NEW.id, NEW.issued_by, 'billing.receipt.issued',
      'payment_receipt', NEW.id, NEW.request_id, NEW.issued_at,
      json_object('receiptReference', NEW.receipt_reference, 'paymentId', NEW.payment_id, 'billId', NEW.bill_id));
END;
