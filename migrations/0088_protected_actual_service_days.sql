CREATE TABLE actual_service_days (
  id TEXT PRIMARY KEY,
  business_date TEXT NOT NULL UNIQUE CHECK (length(business_date) = 10),
  status TEXT NOT NULL CHECK (status IN ('open', 'closing', 'closed')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  opened_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at TEXT NOT NULL,
  closing_started_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  closing_started_at TEXT,
  closed_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  closed_at TEXT,
  last_operation_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (status = 'open' AND closing_started_by IS NULL AND closing_started_at IS NULL AND closed_by IS NULL AND closed_at IS NULL)
    OR (status = 'closing' AND closing_started_by IS NOT NULL AND closing_started_at IS NOT NULL AND closed_by IS NULL AND closed_at IS NULL)
    OR (status = 'closed' AND closing_started_by IS NOT NULL AND closing_started_at IS NOT NULL AND closed_by IS NOT NULL AND closed_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX actual_service_days_one_open ON actual_service_days ((1)) WHERE status IN ('open', 'closing');
CREATE INDEX actual_service_days_status_date ON actual_service_days (status, business_date DESC);

CREATE TABLE actual_service_day_attributions (
  id TEXT PRIMARY KEY,
  service_day_id TEXT NOT NULL REFERENCES actual_service_days(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('dining_session.opened', 'dining_session.closed', 'order.submitted')),
  entity_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  UNIQUE (event_type, entity_id)
);

CREATE INDEX actual_service_day_attributions_day_time ON actual_service_day_attributions (service_day_id, occurred_at);

CREATE TRIGGER actual_service_day_insert_guard
BEFORE INSERT ON actual_service_days
WHEN NEW.status <> 'open' OR NEW.revision <> 1
  OR NEW.closing_started_by IS NOT NULL OR NEW.closing_started_at IS NOT NULL
  OR NEW.closed_by IS NOT NULL OR NEW.closed_at IS NOT NULL
  OR EXISTS (SELECT 1 FROM dining_sessions WHERE is_synthetic = 0 AND status = 'active')
  OR EXISTS (SELECT 1 FROM orders WHERE is_synthetic = 0
    AND status NOT IN ('delivered', 'rejected', 'cancelled', 'corrected'))
  OR NOT EXISTS (
    SELECT 1 FROM users actor
    JOIN protected_auth_identities identity ON identity.user_id = actor.id
    WHERE actor.id = NEW.opened_by AND actor.is_synthetic = 0 AND actor.status = 'active'
      AND actor.role IN ('owner', 'manager') AND identity.is_synthetic = 0
      AND identity.activated_at IS NOT NULL
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_actual_service_day_open');
END;

CREATE TRIGGER actual_service_day_identity_guard
BEFORE UPDATE OF id, business_date, opened_by, opened_at, created_at ON actual_service_days
WHEN NEW.id <> OLD.id OR NEW.business_date <> OLD.business_date OR NEW.opened_by <> OLD.opened_by
  OR NEW.opened_at <> OLD.opened_at OR NEW.created_at <> OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'immutable_actual_service_day_identity');
END;

CREATE TRIGGER actual_service_day_transition_guard
BEFORE UPDATE ON actual_service_days
WHEN NEW.revision <> OLD.revision + 1 OR NEW.last_operation_id = OLD.last_operation_id
  OR NOT (
    (OLD.status = 'open' AND NEW.status = 'closing'
      AND NEW.closing_started_by IS NOT NULL AND NEW.closing_started_at IS NOT NULL
      AND NEW.closed_by IS NULL AND NEW.closed_at IS NULL)
    OR (OLD.status = 'closing' AND NEW.status = 'closed'
      AND NEW.closing_started_by = OLD.closing_started_by AND NEW.closing_started_at = OLD.closing_started_at
      AND NEW.closed_by IS NOT NULL AND NEW.closed_at IS NOT NULL)
  )
BEGIN
  SELECT RAISE(ABORT, 'invalid_actual_service_day_transition');
END;

CREATE TRIGGER actual_service_day_close_blockers_guard
BEFORE UPDATE OF status ON actual_service_days
WHEN OLD.status = 'closing' AND NEW.status = 'closed' AND (
  EXISTS (SELECT 1 FROM dining_sessions WHERE is_synthetic = 0 AND status = 'active')
  OR EXISTS (SELECT 1 FROM orders WHERE is_synthetic = 0
    AND status NOT IN ('delivered', 'rejected', 'cancelled', 'corrected'))
)
BEGIN
  SELECT RAISE(ABORT, 'actual_service_day_has_unresolved_operations');
END;

CREATE TRIGGER actual_service_day_actor_guard
BEFORE UPDATE OF closing_started_by, closed_by ON actual_service_days
WHEN (NEW.closing_started_by IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM users actor JOIN protected_auth_identities identity ON identity.user_id = actor.id
    WHERE actor.id = NEW.closing_started_by AND actor.is_synthetic = 0 AND actor.status = 'active'
      AND actor.role IN ('owner', 'manager') AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL
  ))
  OR (NEW.closed_by IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM users actor JOIN protected_auth_identities identity ON identity.user_id = actor.id
    WHERE actor.id = NEW.closed_by AND actor.is_synthetic = 0 AND actor.status = 'active'
      AND actor.role IN ('owner', 'manager') AND identity.is_synthetic = 0 AND identity.activated_at IS NOT NULL
  ))
BEGIN
  SELECT RAISE(ABORT, 'actual_service_day_actor_required');
END;

CREATE TRIGGER actual_service_day_attribution_provenance_guard
BEFORE INSERT ON actual_service_day_attributions
WHEN NOT EXISTS (
  SELECT 1 FROM actual_service_days day
  WHERE day.id = NEW.service_day_id AND (
    (NEW.event_type IN ('dining_session.opened', 'dining_session.closed') AND EXISTS (
      SELECT 1 FROM dining_sessions session
      WHERE session.id = NEW.entity_id AND session.is_synthetic = 0
    ))
    OR (NEW.event_type = 'order.submitted' AND EXISTS (
      SELECT 1 FROM orders source WHERE source.id = NEW.entity_id AND source.is_synthetic = 0
    ))
  )
)
BEGIN
  SELECT RAISE(ABORT, 'actual_service_day_attribution_provenance_mismatch');
END;

CREATE TRIGGER actual_service_day_attribution_immutable_update
BEFORE UPDATE ON actual_service_day_attributions
BEGIN
  SELECT RAISE(ABORT, 'immutable_actual_service_day_attribution');
END;

CREATE TRIGGER actual_service_day_attribution_immutable_delete
BEFORE DELETE ON actual_service_day_attributions
BEGIN
  SELECT RAISE(ABORT, 'immutable_actual_service_day_attribution');
END;

CREATE TRIGGER actual_service_day_required_for_session
BEFORE INSERT ON dining_sessions
WHEN NEW.is_synthetic = 0 AND NOT EXISTS (SELECT 1 FROM actual_service_days WHERE status = 'open')
BEGIN
  SELECT RAISE(ABORT, 'actual_service_day_required');
END;

CREATE TRIGGER actual_service_day_required_for_order
BEFORE INSERT ON orders
WHEN NEW.is_synthetic = 0 AND NOT EXISTS (SELECT 1 FROM actual_service_days WHERE status = 'open')
BEGIN
  SELECT RAISE(ABORT, 'actual_service_day_required');
END;

CREATE TRIGGER actual_service_day_attribute_session_open
AFTER INSERT ON dining_sessions
WHEN NEW.is_synthetic = 0 AND NEW.source = 'dining'
BEGIN
  INSERT OR IGNORE INTO actual_service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at)
  SELECT 'actual-service-day-session-open-' || NEW.id, id, 'dining_session.opened', NEW.id, NEW.opened_at
  FROM actual_service_days WHERE status = 'open';
END;

CREATE TRIGGER actual_service_day_attribute_session_close
AFTER UPDATE OF status ON dining_sessions
WHEN OLD.status = 'active' AND NEW.status = 'closed' AND NEW.is_synthetic = 0 AND NEW.source = 'dining'
BEGIN
  INSERT OR IGNORE INTO actual_service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at)
  SELECT 'actual-service-day-session-close-' || NEW.id, id, 'dining_session.closed', NEW.id, NEW.closed_at
  FROM actual_service_days WHERE status = 'open';
END;

CREATE TRIGGER actual_service_day_attribute_order
AFTER INSERT ON orders
WHEN NEW.is_synthetic = 0
BEGIN
  INSERT OR IGNORE INTO actual_service_day_attributions (id, service_day_id, event_type, entity_id, occurred_at)
  SELECT 'actual-service-day-order-' || NEW.id, id, 'order.submitted', NEW.id, NEW.created_at
  FROM actual_service_days WHERE status = 'open';
END;
