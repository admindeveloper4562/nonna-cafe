CREATE TABLE service_requests_rebuild (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  guest_device_session_id TEXT NOT NULL REFERENCES guest_device_sessions(id) ON DELETE RESTRICT,
  request_type TEXT NOT NULL CHECK (request_type IN ('assistance', 'ice', 'plates', 'utensils', 'takeaway_packaging', 'bill')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'acknowledged', 'completed', 'rejected')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  pricing_state TEXT NOT NULL CHECK (pricing_state IN ('no_charge', 'awaiting_policy', 'not_applicable')),
  unit_price_satang INTEGER CHECK (unit_price_satang IS NULL OR unit_price_satang BETWEEN 0 AND 9007199254740991),
  total_satang INTEGER CHECK (total_satang IS NULL OR total_satang BETWEEN 0 AND 9007199254740991),
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  request_id TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  acknowledged_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  acknowledged_at TEXT,
  completed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  completed_at TEXT,
  rejected_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  rejected_at TEXT,
  resolution_reason TEXT CHECK (resolution_reason IS NULL OR length(trim(resolution_reason)) BETWEEN 1 AND 300),
  UNIQUE (session_id, idempotency_key),
  CHECK (
    (request_type IN ('assistance', 'plates', 'utensils')
      AND pricing_state = 'no_charge' AND unit_price_satang = 0 AND total_satang = 0)
    OR (request_type IN ('ice', 'takeaway_packaging') AND (
      (pricing_state = 'awaiting_policy' AND unit_price_satang IS NULL AND total_satang IS NULL)
      OR (pricing_state = 'no_charge' AND unit_price_satang = 0 AND total_satang = 0)
    ))
    OR (request_type = 'bill' AND pricing_state = 'not_applicable' AND unit_price_satang IS NULL AND total_satang IS NULL)
  ),
  CHECK ((status = 'requested' AND acknowledged_by IS NULL AND acknowledged_at IS NULL AND completed_by IS NULL AND completed_at IS NULL AND rejected_by IS NULL AND rejected_at IS NULL)
    OR (status = 'acknowledged' AND acknowledged_by IS NOT NULL AND acknowledged_at IS NOT NULL AND completed_by IS NULL AND completed_at IS NULL AND rejected_by IS NULL AND rejected_at IS NULL)
    OR (status = 'completed' AND acknowledged_by IS NOT NULL AND acknowledged_at IS NOT NULL AND completed_by IS NOT NULL AND completed_at IS NOT NULL AND rejected_by IS NULL AND rejected_at IS NULL)
    OR (status = 'rejected' AND rejected_by IS NOT NULL AND rejected_at IS NOT NULL AND resolution_reason IS NOT NULL AND completed_by IS NULL AND completed_at IS NULL))
);

INSERT INTO service_requests_rebuild (
  id, session_id, guest_device_session_id, request_type, quantity, status, revision, pricing_state,
  unit_price_satang, total_satang, idempotency_key, request_hash, request_id, is_synthetic, created_at, updated_at,
  acknowledged_by, acknowledged_at, completed_by, completed_at, rejected_by, rejected_at, resolution_reason
)
SELECT id, session_id, guest_device_session_id, request_type, quantity, status, revision, pricing_state,
  unit_price_satang, total_satang, idempotency_key, request_hash, request_id, is_synthetic, created_at, updated_at,
  acknowledged_by, acknowledged_at, completed_by, completed_at, rejected_by, rejected_at, resolution_reason
FROM service_requests;

CREATE TABLE service_request_events_rebuild (
  id TEXT PRIMARY KEY,
  service_request_id TEXT NOT NULL REFERENCES service_requests_rebuild(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  action TEXT NOT NULL CHECK (action IN ('requested', 'acknowledge', 'complete', 'reject')),
  status TEXT NOT NULL CHECK (status IN ('requested', 'acknowledged', 'completed', 'rejected')),
  actor_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL CHECK (length(idempotency_key) BETWEEN 16 AND 100),
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^a-f0-9]*'),
  request_id TEXT NOT NULL,
  reason TEXT CHECK (reason IS NULL OR length(trim(reason)) BETWEEN 1 AND 300),
  occurred_at TEXT NOT NULL,
  UNIQUE (service_request_id, revision),
  UNIQUE (service_request_id, idempotency_key)
);

INSERT INTO service_request_events_rebuild (
  id, service_request_id, revision, action, status, actor_id, idempotency_key, request_hash, request_id, reason, occurred_at
)
SELECT id, service_request_id, revision, action, status, actor_id, idempotency_key, request_hash, request_id, reason, occurred_at
FROM service_request_events;

DROP TABLE service_request_events;
DROP TABLE service_requests;
ALTER TABLE service_requests_rebuild RENAME TO service_requests;
ALTER TABLE service_request_events_rebuild RENAME TO service_request_events;

CREATE INDEX service_requests_session_queue ON service_requests (session_id, created_at DESC, status);
CREATE INDEX service_requests_staff_queue ON service_requests (status, created_at DESC) WHERE is_synthetic = 1;
CREATE INDEX service_request_events_history ON service_request_events (service_request_id, revision);

CREATE TRIGGER service_request_event_insert_guard
BEFORE INSERT ON service_request_events
WHEN NOT EXISTS (
  SELECT 1 FROM service_requests request WHERE request.id = NEW.service_request_id
    AND request.revision = NEW.revision AND request.status = NEW.status
    AND ((NEW.revision = 1 AND NEW.action = 'requested' AND NEW.actor_id IS NULL)
      OR (NEW.revision > 1 AND NEW.action = 'acknowledge' AND request.acknowledged_by = NEW.actor_id)
      OR (NEW.revision > 1 AND NEW.action = 'complete' AND request.completed_by = NEW.actor_id)
      OR (NEW.revision > 1 AND NEW.action = 'reject' AND request.rejected_by = NEW.actor_id))
)
BEGIN
  SELECT RAISE(ABORT, 'service_request_event_without_matching_state');
END;

CREATE TRIGGER service_request_event_immutable_update
BEFORE UPDATE ON service_request_events
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_request_event');
END;

CREATE TRIGGER service_request_event_immutable_delete
BEFORE DELETE ON service_request_events
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_request_event');
END;

CREATE TRIGGER service_request_insert_guard
BEFORE INSERT ON service_requests
WHEN NEW.status <> 'requested' OR NEW.revision <> 1 OR NOT EXISTS (
  SELECT 1 FROM dining_sessions session
  JOIN guest_device_sessions guest ON guest.session_id = session.id
  WHERE session.id = NEW.session_id AND session.status = 'active' AND session.is_synthetic = 1
    AND guest.id = NEW.guest_device_session_id AND guest.revoked_at IS NULL AND guest.is_synthetic = 1
    AND EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id AND table_row.operational_status = 'occupied')
    AND NOT EXISTS (SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL
        AND allocation.operation_id = session.last_operation_id AND table_row.operational_status <> 'occupied')
)
BEGIN
  SELECT RAISE(ABORT, 'service_request_session_not_available');
END;

CREATE TRIGGER service_request_identity_guard
BEFORE UPDATE OF id, session_id, guest_device_session_id, request_type, quantity, pricing_state,
  unit_price_satang, total_satang, idempotency_key, request_hash, request_id, is_synthetic, created_at ON service_requests
WHEN NEW.id <> OLD.id OR NEW.session_id <> OLD.session_id OR NEW.guest_device_session_id <> OLD.guest_device_session_id
  OR NEW.request_type <> OLD.request_type OR NEW.quantity <> OLD.quantity OR NEW.pricing_state <> OLD.pricing_state
  OR NEW.unit_price_satang IS NOT OLD.unit_price_satang OR NEW.total_satang IS NOT OLD.total_satang
  OR NEW.idempotency_key <> OLD.idempotency_key OR NEW.request_hash <> OLD.request_hash
  OR NEW.request_id <> OLD.request_id OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_service_request');
END;

CREATE TRIGGER service_request_state_guard
BEFORE UPDATE OF status, revision, acknowledged_by, acknowledged_at, completed_by, completed_at,
  rejected_by, rejected_at, resolution_reason ON service_requests
WHEN NEW.revision <> OLD.revision + 1 OR NOT (
  (OLD.status = 'requested' AND NEW.status IN ('acknowledged', 'rejected'))
  OR (OLD.status = 'acknowledged' AND NEW.status IN ('completed', 'rejected'))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_service_request_transition');
END;

CREATE TRIGGER service_request_unconfigured_completion_guard
BEFORE UPDATE OF status ON service_requests
WHEN NEW.status = 'completed' AND (
  (OLD.request_type IN ('ice', 'takeaway_packaging') AND OLD.pricing_state = 'awaiting_policy')
  OR (OLD.request_type = 'bill' AND NOT EXISTS (
    SELECT 1 FROM bills WHERE session_id = OLD.session_id AND is_synthetic = 1
  ))
)
BEGIN
  SELECT RAISE(ABORT, 'service_request_requires_configuration_or_authoritative_bill');
END;
