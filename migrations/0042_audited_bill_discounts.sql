CREATE TABLE bill_adjustments (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  adjustment_type TEXT NOT NULL CHECK (adjustment_type = 'discount'),
  amount_satang INTEGER NOT NULL CHECK (amount_satang BETWEEN 1 AND 9007199254740991),
  discount_before_satang INTEGER NOT NULL CHECK (discount_before_satang BETWEEN 0 AND 9007199254740991),
  discount_after_satang INTEGER NOT NULL CHECK (discount_after_satang BETWEEN 0 AND 9007199254740991),
  total_before_satang INTEGER NOT NULL CHECK (total_before_satang BETWEEN 1 AND 9007199254740991),
  total_after_satang INTEGER NOT NULL CHECK (total_after_satang BETWEEN 1 AND 9007199254740991),
  bill_revision_before INTEGER NOT NULL CHECK (bill_revision_before > 0),
  bill_revision_after INTEGER NOT NULL CHECK (bill_revision_after = bill_revision_before + 1),
  portion_revision_before INTEGER NOT NULL CHECK (portion_revision_before > 0),
  portion_revision_after INTEGER NOT NULL CHECK (portion_revision_after = portion_revision_before + 1),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 300),
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  request_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (bill_id, idempotency_key),
  UNIQUE (bill_id, bill_revision_after),
  CHECK (discount_after_satang = discount_before_satang + amount_satang),
  CHECK (total_after_satang = total_before_satang - amount_satang)
);

CREATE INDEX bill_adjustments_bill_time ON bill_adjustments (bill_id, created_at DESC);

CREATE TRIGGER bill_adjustment_insert_guard
BEFORE INSERT ON bill_adjustments
WHEN NOT EXISTS (
  SELECT 1 FROM bills bill
  WHERE bill.id = NEW.bill_id AND bill.is_synthetic = 1 AND bill.status = 'outstanding'
    AND bill.revision = NEW.bill_revision_before
    AND bill.portion_revision = NEW.portion_revision_before
    AND bill.discount_satang = NEW.discount_before_satang
    AND bill.total_satang = NEW.total_before_satang
    AND bill.subtotal_satang = NEW.discount_after_satang + NEW.total_after_satang
    AND NEW.amount_satang < bill.total_satang
    AND NOT EXISTS (SELECT 1 FROM bill_payments payment WHERE payment.bill_id = bill.id)
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_adjustment');
END;

CREATE TRIGGER bill_adjustment_immutable_update
BEFORE UPDATE ON bill_adjustments
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_adjustment');
END;

CREATE TRIGGER bill_adjustment_immutable_delete
BEFORE DELETE ON bill_adjustments
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_adjustment');
END;

CREATE TRIGGER bill_adjustment_audit
AFTER INSERT ON bill_adjustments
BEGIN
  INSERT INTO audit_events (id, actor_id, action, entity_type, entity_id, request_id, occurred_at, details_json)
  VALUES ('bill-adjustment-' || NEW.id, NEW.actor_id, 'billing.bill.discounted', 'bill', NEW.bill_id,
    NEW.request_id, NEW.created_at,
    json_object('adjustmentId', NEW.id, 'amountSatang', NEW.amount_satang,
      'discountAfterSatang', NEW.discount_after_satang, 'totalBeforeSatang', NEW.total_before_satang,
      'totalAfterSatang', NEW.total_after_satang, 'billRevision', NEW.bill_revision_after,
      'reason', NEW.reason));
END;

DROP TRIGGER bill_identity_guard;
CREATE TRIGGER bill_identity_guard
BEFORE UPDATE OF id, session_id, bill_reference, subtotal_satang, discount_satang, total_satang, currency,
  is_synthetic, idempotency_key, request_hash, requested_by, request_id, requested_at, created_at ON bills
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.bill_reference <> OLD.bill_reference
  OR NEW.subtotal_satang <> OLD.subtotal_satang OR NEW.currency <> OLD.currency OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.requested_by <> OLD.requested_by OR NEW.request_id <> OLD.request_id
  OR NEW.requested_at <> OLD.requested_at OR NEW.created_at <> OLD.created_at
  OR ((NEW.discount_satang <> OLD.discount_satang OR NEW.total_satang <> OLD.total_satang)
    AND NOT EXISTS (
      SELECT 1 FROM bill_adjustments adjustment
      WHERE adjustment.bill_id = OLD.id AND adjustment.adjustment_type = 'discount'
        AND adjustment.bill_revision_before = OLD.revision AND adjustment.bill_revision_after = NEW.revision
        AND adjustment.portion_revision_before = OLD.portion_revision
        AND adjustment.portion_revision_after = NEW.portion_revision
        AND adjustment.discount_before_satang = OLD.discount_satang
        AND adjustment.discount_after_satang = NEW.discount_satang
        AND adjustment.total_before_satang = OLD.total_satang
        AND adjustment.total_after_satang = NEW.total_satang
    ))
BEGIN
  SELECT RAISE(ABORT, 'immutable_bill_snapshot');
END;

DROP TRIGGER bill_revision_guard;
CREATE TRIGGER bill_revision_guard
BEFORE UPDATE OF status, revision, portion_revision ON bills
WHEN NEW.revision <> OLD.revision + 1
  OR NOT (
    (NEW.portion_revision = OLD.portion_revision AND (
      NEW.status = OLD.status
      OR (OLD.status = 'outstanding' AND NEW.status IN ('partially_paid', 'settled'))
      OR (OLD.status = 'partially_paid' AND NEW.status = 'settled')
    ))
    OR (NEW.portion_revision = OLD.portion_revision + 1 AND OLD.status = 'outstanding' AND NEW.status = 'outstanding'
      AND NOT EXISTS (SELECT 1 FROM bill_payments WHERE bill_id = OLD.id)
      AND (SELECT COALESCE(SUM(amount_satang), -1) FROM bill_portions
        WHERE portion_set_id = (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)) = NEW.total_satang
      AND (COALESCE((SELECT mode FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision), 'single') <> 'items'
        OR (
          NOT EXISTS (SELECT 1 FROM bill_lines line WHERE line.bill_id = OLD.id AND line.quantity <>
            (SELECT COALESCE(SUM(portion_line.quantity), 0) FROM bill_portion_lines portion_line
              JOIN bill_portions portion ON portion.id = portion_line.portion_id
              WHERE portion.portion_set_id = (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)
                AND portion_line.source_order_item_id = line.source_order_item_id))
          AND NOT EXISTS (SELECT 1 FROM bill_portions portion WHERE portion.portion_set_id =
              (SELECT id FROM bill_portion_sets WHERE bill_id = OLD.id AND revision = NEW.portion_revision)
            AND NOT EXISTS (SELECT 1 FROM bill_portion_lines portion_line WHERE portion_line.portion_id = portion.id))
        ))
      AND (
        (NEW.discount_satang = OLD.discount_satang AND NEW.total_satang = OLD.total_satang)
        OR EXISTS (
          SELECT 1 FROM bill_adjustments adjustment
          WHERE adjustment.bill_id = OLD.id AND adjustment.adjustment_type = 'discount'
            AND adjustment.bill_revision_before = OLD.revision AND adjustment.bill_revision_after = NEW.revision
            AND adjustment.portion_revision_before = OLD.portion_revision
            AND adjustment.portion_revision_after = NEW.portion_revision
            AND adjustment.discount_before_satang = OLD.discount_satang
            AND adjustment.discount_after_satang = NEW.discount_satang
            AND adjustment.total_before_satang = OLD.total_satang
            AND adjustment.total_after_satang = NEW.total_satang
        )
      )
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_revision_or_transition');
END;

DROP TRIGGER bill_portion_set_guard;
CREATE TRIGGER bill_portion_set_guard
BEFORE INSERT ON bill_portion_sets
WHEN NOT EXISTS (
  SELECT 1 FROM bills bill WHERE bill.id = NEW.bill_id AND bill.status = 'outstanding'
    AND bill.revision = NEW.base_bill_revision
    AND (
      (NEW.revision = 1 AND NEW.mode = 'single' AND bill.portion_revision = 1
        AND NOT EXISTS (SELECT 1 FROM bill_portion_sets existing WHERE existing.bill_id = bill.id))
      OR (NEW.revision = bill.portion_revision + 1 AND NEW.mode <> 'single'
        AND NOT EXISTS (SELECT 1 FROM bill_payments payment WHERE payment.bill_id = bill.id))
      OR (NEW.revision = bill.portion_revision + 1 AND NEW.mode = 'single'
        AND NOT EXISTS (SELECT 1 FROM bill_payments payment WHERE payment.bill_id = bill.id)
        AND EXISTS (SELECT 1 FROM bill_adjustments adjustment
          WHERE adjustment.bill_id = bill.id AND adjustment.adjustment_type = 'discount'
            AND adjustment.bill_revision_before = bill.revision
            AND adjustment.portion_revision_after = NEW.revision
            AND adjustment.total_after_satang > 0))
    )
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_bill_portion_revision');
END;
