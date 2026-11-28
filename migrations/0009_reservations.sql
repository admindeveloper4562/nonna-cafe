CREATE TABLE zones (
  id TEXT PRIMARY KEY,
  name_th TEXT NOT NULL,
  name_en TEXT NOT NULL,
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TRIGGER reservation_zone_revision_guard
BEFORE UPDATE OF name_th, name_en, capacity, active ON zones
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_zone_revision');
END;

CREATE TABLE reservation_service_windows (
  id TEXT PRIMARY KEY,
  zone_id TEXT REFERENCES zones(id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts_at_local TEXT NOT NULL CHECK (starts_at_local GLOB '[0-2][0-9]:[0-5][0-9]'),
  ends_at_local TEXT NOT NULL CHECK (ends_at_local GLOB '[0-2][0-9]:[0-5][0-9]' AND ends_at_local > starts_at_local),
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes BETWEEN 15 AND 1440),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1))
);

CREATE UNIQUE INDEX reservation_service_window_unique
  ON reservation_service_windows (COALESCE(zone_id, ''), weekday, starts_at_local);
CREATE INDEX reservation_service_windows_lookup
  ON reservation_service_windows (weekday, active, starts_at_local, ends_at_local);

CREATE TABLE reservation_blackouts (
  id TEXT PRIMARY KEY,
  business_date TEXT NOT NULL,
  zone_id TEXT REFERENCES zones(id),
  reason_code TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1))
);

CREATE UNIQUE INDEX reservation_blackout_scope
  ON reservation_blackouts (business_date, COALESCE(zone_id, ''));

CREATE TABLE reservation_requests (
  id TEXT PRIMARY KEY,
  public_reference TEXT NOT NULL UNIQUE,
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  business_date TEXT NOT NULL,
  requested_time_local TEXT NOT NULL CHECK (requested_time_local GLOB '[0-2][0-9]:[0-5][0-9]'),
  starts_at_utc TEXT NOT NULL,
  party_size INTEGER NOT NULL CHECK (party_size BETWEEN 1 AND 100),
  seating_preference TEXT REFERENCES zones(id),
  guest_name TEXT NOT NULL CHECK (length(trim(guest_name)) BETWEEN 1 AND 120),
  contact_type TEXT NOT NULL CHECK (contact_type IN ('phone', 'email')),
  contact_value TEXT NOT NULL CHECK (length(trim(contact_value)) BETWEEN 3 AND 254),
  special_request TEXT CHECK (special_request IS NULL OR length(special_request) <= 500),
  consent_notice_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'declined', 'cancelled', 'expired', 'arrived', 'no_show')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  status_token_hash TEXT NOT NULL UNIQUE CHECK (length(status_token_hash) = 64),
  status_token_expires_at TEXT NOT NULL,
  is_synthetic INTEGER NOT NULL DEFAULT 0 CHECK (is_synthetic IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX reservation_requests_schedule
  ON reservation_requests (business_date, status, requested_time_local, created_at);
CREATE INDEX reservation_requests_status_expiry
  ON reservation_requests (status_token_expires_at, status);

CREATE TABLE reservation_events (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservation_requests(id) ON DELETE RESTRICT,
  event_key TEXT NOT NULL UNIQUE,
  prior_state TEXT CHECK (prior_state IS NULL OR prior_state IN ('pending', 'confirmed', 'declined', 'cancelled', 'expired', 'arrived', 'no_show')),
  next_state TEXT NOT NULL CHECK (next_state IN ('pending', 'confirmed', 'declined', 'cancelled', 'expired', 'arrived', 'no_show')),
  actor_id TEXT REFERENCES users(id),
  reason_code TEXT NOT NULL,
  request_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  UNIQUE (reservation_id, revision)
);

CREATE INDEX reservation_events_history
  ON reservation_events (reservation_id, occurred_at, revision);

CREATE TABLE reservation_allocations (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservation_requests(id) ON DELETE RESTRICT,
  zone_id TEXT NOT NULL REFERENCES zones(id) ON DELETE RESTRICT,
  guest_count INTEGER NOT NULL CHECK (guest_count > 0),
  starts_at_utc TEXT NOT NULL,
  ends_at_utc TEXT NOT NULL CHECK (ends_at_utc > starts_at_utc),
  allocated_by TEXT NOT NULL REFERENCES users(id),
  allocated_at TEXT NOT NULL,
  released_at TEXT,
  release_reason TEXT
);

CREATE UNIQUE INDEX reservation_one_active_allocation
  ON reservation_allocations (reservation_id) WHERE released_at IS NULL;
CREATE INDEX reservation_allocations_zone_active
  ON reservation_allocations (zone_id, released_at, starts_at_utc, ends_at_utc);

CREATE TRIGGER reservation_zone_capacity_guard
BEFORE UPDATE OF capacity, active ON zones
WHEN (NEW.active = 0 AND EXISTS (SELECT 1 FROM reservation_allocations allocation
    WHERE allocation.zone_id = OLD.id AND allocation.released_at IS NULL
      AND julianday(allocation.ends_at_utc) > julianday('now')))
  OR EXISTS (SELECT 1 FROM reservation_allocations allocation
    WHERE allocation.zone_id = OLD.id AND allocation.released_at IS NULL
      AND julianday(allocation.ends_at_utc) > julianday('now')
      AND (SELECT SUM(overlap.guest_count) FROM reservation_allocations overlap
        WHERE overlap.zone_id = OLD.id AND overlap.released_at IS NULL
          AND overlap.starts_at_utc < allocation.ends_at_utc
          AND overlap.ends_at_utc > allocation.starts_at_utc) > NEW.capacity)
BEGIN
  SELECT RAISE(ABORT, 'reservation_zone_capacity_in_use');
END;

CREATE TRIGGER reservation_revision_guard
BEFORE UPDATE OF status, revision ON reservation_requests
WHEN NEW.revision <> OLD.revision + CASE WHEN NEW.status <> OLD.status THEN 1 ELSE 0 END
BEGIN
  SELECT RAISE(ABORT, 'invalid_reservation_revision');
END;

CREATE TRIGGER reservation_transition_guard
BEFORE UPDATE OF status ON reservation_requests
WHEN OLD.status <> NEW.status AND NOT (
  (OLD.status = 'pending' AND NEW.status IN ('confirmed', 'declined', 'cancelled', 'expired')) OR
  (OLD.status = 'confirmed' AND NEW.status IN ('arrived', 'cancelled', 'no_show'))
)
BEGIN
  SELECT RAISE(ABORT, 'invalid_reservation_transition');
END;

CREATE TRIGGER reservation_allocation_capacity_insert
BEFORE INSERT ON reservation_allocations
WHEN NEW.released_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'reservation_not_confirmed')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests
      WHERE id = NEW.reservation_id AND status = 'confirmed' AND party_size = NEW.guest_count);
  SELECT RAISE(ABORT, 'reservation_zone_unavailable')
    WHERE NOT EXISTS (SELECT 1 FROM zones WHERE id = NEW.zone_id AND active = 1);
  SELECT RAISE(ABORT, 'reservation_service_window_unavailable')
    WHERE NOT EXISTS (
      SELECT 1 FROM reservation_requests request
      JOIN reservation_service_windows window ON window.active = 1
        AND window.weekday = CAST(strftime('%w', NEW.starts_at_utc, '+7 hours') AS INTEGER)
        AND (window.zone_id IS NULL OR window.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id AND request.starts_at_utc = NEW.starts_at_utc
        AND window.starts_at_local <= strftime('%H:%M', NEW.starts_at_utc, '+7 hours')
        AND window.ends_at_local >= strftime('%H:%M', NEW.ends_at_utc, '+7 hours')
    );
  SELECT RAISE(ABORT, 'reservation_blackout')
    WHERE EXISTS (SELECT 1 FROM reservation_requests request
      JOIN reservation_blackouts blackout ON blackout.business_date = request.business_date AND blackout.active = 1
        AND (blackout.zone_id IS NULL OR blackout.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_capacity_exceeded')
    WHERE COALESCE((SELECT SUM(guest_count) FROM reservation_allocations
      WHERE zone_id = NEW.zone_id AND released_at IS NULL
        AND starts_at_utc < NEW.ends_at_utc AND ends_at_utc > NEW.starts_at_utc), 0) + NEW.guest_count >
      (SELECT capacity FROM zones WHERE id = NEW.zone_id AND active = 1);
END;

CREATE TRIGGER reservation_allocation_capacity_update
BEFORE UPDATE OF zone_id, guest_count, released_at ON reservation_allocations
WHEN NEW.released_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'reservation_not_confirmed')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests
      WHERE id = NEW.reservation_id AND status = 'confirmed' AND party_size = NEW.guest_count);
  SELECT RAISE(ABORT, 'reservation_zone_unavailable')
    WHERE NOT EXISTS (SELECT 1 FROM zones WHERE id = NEW.zone_id AND active = 1);
  SELECT RAISE(ABORT, 'reservation_service_window_unavailable')
    WHERE NOT EXISTS (
      SELECT 1 FROM reservation_requests request
      JOIN reservation_service_windows window ON window.active = 1
        AND window.weekday = CAST(strftime('%w', NEW.starts_at_utc, '+7 hours') AS INTEGER)
        AND (window.zone_id IS NULL OR window.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id AND request.starts_at_utc = NEW.starts_at_utc
        AND window.starts_at_local <= strftime('%H:%M', NEW.starts_at_utc, '+7 hours')
        AND window.ends_at_local >= strftime('%H:%M', NEW.ends_at_utc, '+7 hours')
    );
  SELECT RAISE(ABORT, 'reservation_blackout')
    WHERE EXISTS (SELECT 1 FROM reservation_requests request
      JOIN reservation_blackouts blackout ON blackout.business_date = request.business_date AND blackout.active = 1
        AND (blackout.zone_id IS NULL OR blackout.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_capacity_exceeded')
    WHERE COALESCE((SELECT SUM(guest_count) FROM reservation_allocations
      WHERE zone_id = NEW.zone_id AND released_at IS NULL AND id <> NEW.id
        AND starts_at_utc < NEW.ends_at_utc AND ends_at_utc > NEW.starts_at_utc), 0) + NEW.guest_count >
      (SELECT capacity FROM zones WHERE id = NEW.zone_id AND active = 1);
END;

CREATE TABLE reservation_idempotency (
  idempotency_key_hash TEXT PRIMARY KEY CHECK (length(idempotency_key_hash) = 64),
  payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64),
  reservation_id TEXT NOT NULL UNIQUE REFERENCES reservation_requests(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX reservation_idempotency_expiry
  ON reservation_idempotency (expires_at);

CREATE TABLE notification_outbox (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES reservation_requests(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('synthetic', 'email', 'line')),
  state TEXT NOT NULL CHECK (state IN ('pending', 'sending', 'retry', 'delivered', 'failed', 'cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at TEXT,
  last_error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  delivered_at TEXT
);

CREATE INDEX notification_outbox_delivery
  ON notification_outbox (state, next_attempt_at, created_at);

CREATE TABLE reservation_rate_limits (
  scope TEXT NOT NULL CHECK (scope IN ('create', 'status')),
  identifier_hash TEXT NOT NULL CHECK (length(identifier_hash) = 64),
  window_started_at TEXT NOT NULL,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (scope, identifier_hash)
);
