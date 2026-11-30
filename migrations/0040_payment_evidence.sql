CREATE TABLE bill_payment_evidence (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE RESTRICT,
  payment_id TEXT NOT NULL UNIQUE REFERENCES bill_payments(id) ON DELETE RESTRICT,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size INTEGER NOT NULL CHECK (byte_size BETWEEN 1 AND 5242880),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
  status TEXT NOT NULL CHECK (status IN ('uploading', 'pending', 'accepted', 'rejected')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  uploaded_at TEXT NOT NULL,
  reviewed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_at TEXT,
  review_reason TEXT CHECK (review_reason IS NULL OR length(review_reason) BETWEEN 1 AND 300),
  disposition_status TEXT NOT NULL DEFAULT 'retained' CHECK (disposition_status IN ('retained', 'disposing', 'disposed')),
  disposition_requested_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  disposition_requested_at TEXT,
  disposed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  disposed_at TEXT,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic = 1),
  UNIQUE (payment_id, idempotency_key),
  CHECK ((status IN ('uploading', 'pending') AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_reason IS NULL)
      OR (status = 'accepted' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_reason IS NULL)
      OR (status = 'rejected' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_reason IS NOT NULL)),
  CHECK ((disposition_status = 'retained' AND disposition_requested_by IS NULL AND disposition_requested_at IS NULL AND disposed_by IS NULL AND disposed_at IS NULL)
      OR (disposition_status = 'disposing' AND disposition_requested_by IS NOT NULL AND disposition_requested_at IS NOT NULL AND disposed_by IS NULL AND disposed_at IS NULL)
      OR (disposition_status = 'disposed' AND disposition_requested_by IS NOT NULL AND disposition_requested_at IS NOT NULL AND disposed_by IS NOT NULL AND disposed_at IS NOT NULL))
);

CREATE INDEX bill_payment_evidence_bill ON bill_payment_evidence (bill_id, uploaded_at DESC);
CREATE INDEX bill_payment_evidence_retention ON bill_payment_evidence (disposition_status, payment_id);

CREATE TRIGGER bill_payment_evidence_source_guard
BEFORE INSERT ON bill_payment_evidence
WHEN NOT EXISTS (
  SELECT 1 FROM bill_payments payment JOIN bills bill ON bill.id = payment.bill_id
  WHERE payment.id = NEW.payment_id AND payment.bill_id = NEW.bill_id
    AND payment.method = 'bank_transfer' AND payment.status = 'pending' AND bill.is_synthetic = 1
)
BEGIN
  SELECT RAISE(ABORT, 'payment_evidence_requires_pending_synthetic_transfer');
END;

CREATE TRIGGER bill_payment_evidence_update_guard
BEFORE UPDATE ON bill_payment_evidence
WHEN NEW.id <> OLD.id OR NEW.bill_id <> OLD.bill_id OR NEW.payment_id <> OLD.payment_id
  OR NEW.object_key <> OLD.object_key OR NEW.content_type <> OLD.content_type
  OR NEW.byte_size <> OLD.byte_size OR NEW.sha256 <> OLD.sha256
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.uploaded_by <> OLD.uploaded_by OR NEW.uploaded_at <> OLD.uploaded_at
  OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.revision <> OLD.revision + 1
  OR NOT (
    (NEW.status = OLD.status AND NEW.reviewed_by IS OLD.reviewed_by AND NEW.reviewed_at IS OLD.reviewed_at AND NEW.review_reason IS OLD.review_reason)
    OR (OLD.status = 'uploading' AND NEW.status = 'pending' AND NEW.reviewed_by IS NULL AND NEW.reviewed_at IS NULL AND NEW.review_reason IS NULL)
    OR (OLD.status = 'pending' AND NEW.status IN ('accepted', 'rejected') AND NEW.reviewed_by IS NOT NULL AND NEW.reviewed_at IS NOT NULL
      AND ((NEW.status = 'accepted' AND NEW.review_reason IS NULL) OR (NEW.status = 'rejected' AND NEW.review_reason IS NOT NULL)))
  )
  OR NOT (
    (NEW.disposition_status = OLD.disposition_status
      AND NEW.disposition_requested_by IS OLD.disposition_requested_by AND NEW.disposition_requested_at IS OLD.disposition_requested_at
      AND NEW.disposed_by IS OLD.disposed_by AND NEW.disposed_at IS OLD.disposed_at)
    OR (OLD.disposition_status = 'retained' AND NEW.disposition_status = 'disposing'
      AND NEW.disposition_requested_by IS NOT NULL AND NEW.disposition_requested_at IS NOT NULL AND NEW.disposed_by IS NULL AND NEW.disposed_at IS NULL)
    OR (OLD.disposition_status = 'disposing' AND NEW.disposition_status = 'disposed'
      AND NEW.disposition_requested_by IS OLD.disposition_requested_by AND NEW.disposition_requested_at IS OLD.disposition_requested_at
      AND NEW.disposed_by IS NOT NULL AND NEW.disposed_at IS NOT NULL)
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_payment_evidence_update');
END;

INSERT INTO role_permissions (role, capability) VALUES
  ('owner', 'billing:evidence:read'), ('owner', 'billing:evidence:review'), ('owner', 'billing:evidence:dispose'),
  ('manager', 'billing:evidence:read'), ('manager', 'billing:evidence:review');
