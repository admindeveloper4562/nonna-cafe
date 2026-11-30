CREATE TABLE payment_evidence_legal_holds (
  id TEXT PRIMARY KEY,
  evidence_id TEXT NOT NULL REFERENCES bill_payment_evidence(id) ON DELETE RESTRICT,
  reason_code TEXT NOT NULL CHECK (reason_code IN ('legal_review', 'dispute', 'regulatory_request', 'other')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  released_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  released_at TEXT,
  is_synthetic INTEGER NOT NULL CHECK (is_synthetic = 1),
  UNIQUE (evidence_id, idempotency_key),
  CHECK ((active = 1 AND released_by IS NULL AND released_at IS NULL)
      OR (active = 0 AND released_by IS NOT NULL AND released_at IS NOT NULL))
);

CREATE INDEX payment_evidence_holds_lookup ON payment_evidence_legal_holds (evidence_id, active, created_at DESC);
CREATE UNIQUE INDEX payment_evidence_one_active_hold ON payment_evidence_legal_holds (evidence_id) WHERE active = 1;

CREATE TRIGGER payment_evidence_hold_source_guard
BEFORE INSERT ON payment_evidence_legal_holds
WHEN NOT EXISTS (
  SELECT 1 FROM bill_payment_evidence evidence
  WHERE evidence.id = NEW.evidence_id AND evidence.is_synthetic = 1 AND evidence.disposition_status = 'retained'
)
BEGIN
  SELECT RAISE(ABORT, 'payment_evidence_hold_requires_retained_evidence');
END;

CREATE TRIGGER payment_evidence_hold_update_guard
BEFORE UPDATE ON payment_evidence_legal_holds
WHEN NEW.id <> OLD.id OR NEW.evidence_id <> OLD.evidence_id OR NEW.reason_code <> OLD.reason_code
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.created_by <> OLD.created_by OR NEW.created_at <> OLD.created_at OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.revision <> OLD.revision + 1
  OR NOT (OLD.active = 1 AND NEW.active = 0 AND NEW.released_by IS NOT NULL AND NEW.released_at IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'payment_evidence_hold_transition_invalid');
END;

CREATE TRIGGER payment_evidence_hold_delete_guard
BEFORE DELETE ON payment_evidence_legal_holds
BEGIN
  SELECT RAISE(ABORT, 'payment_evidence_hold_is_audited');
END;

CREATE TRIGGER payment_evidence_disposition_hold_guard
BEFORE UPDATE OF disposition_status ON bill_payment_evidence
WHEN NEW.disposition_status = 'disposing'
  AND EXISTS (SELECT 1 FROM payment_evidence_legal_holds hold WHERE hold.evidence_id = NEW.id AND hold.active = 1)
BEGIN
  SELECT RAISE(ABORT, 'payment_evidence_active_legal_hold');
END;
