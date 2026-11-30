ALTER TABLE dining_sessions ADD COLUMN reservation_id TEXT REFERENCES reservation_requests(id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX dining_sessions_one_per_reservation
  ON dining_sessions (reservation_id) WHERE reservation_id IS NOT NULL;

CREATE TRIGGER dining_session_reservation_insert_guard
BEFORE INSERT ON dining_sessions
WHEN NEW.reservation_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM reservation_requests request
  JOIN reservation_allocations allocation ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
  WHERE request.id = NEW.reservation_id AND request.status = 'confirmed'
    AND request.is_synthetic = NEW.is_synthetic AND request.party_size = NEW.party_size
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_session_requires_confirmed_booking');
END;

CREATE TRIGGER reservation_session_table_zone_guard
BEFORE INSERT ON table_allocations
WHEN EXISTS (SELECT 1 FROM dining_sessions WHERE id = NEW.session_id AND reservation_id IS NOT NULL)
  AND NOT EXISTS (
    SELECT 1 FROM dining_sessions session
    JOIN reservation_allocations reservation_allocation
      ON reservation_allocation.reservation_id = session.reservation_id AND reservation_allocation.released_at IS NULL
    JOIN dining_tables selected_table ON selected_table.id = NEW.table_id
    WHERE session.id = NEW.session_id AND reservation_allocation.zone_id = selected_table.zone_id
  )
BEGIN
  SELECT RAISE(ABORT, 'reservation_table_must_match_reserved_zone');
END;

CREATE TRIGGER dining_session_reservation_identity_guard
BEFORE UPDATE OF reservation_id ON dining_sessions
WHEN NEW.reservation_id IS NOT OLD.reservation_id
BEGIN
  SELECT RAISE(ABORT, 'immutable_dining_session_reservation');
END;

CREATE TRIGGER reservation_arrival_requires_active_session
BEFORE UPDATE OF status ON reservation_requests
WHEN NEW.status = 'arrived' AND OLD.status <> 'arrived' AND (
  NOT EXISTS (
    SELECT 1 FROM dining_sessions session
    JOIN reservation_allocations booking ON booking.reservation_id = session.reservation_id AND booking.released_at IS NULL
    JOIN table_allocations allocation ON allocation.session_id = session.id AND allocation.released_at IS NULL
    JOIN dining_tables table_row ON table_row.id = allocation.table_id AND table_row.operational_status = 'occupied'
    WHERE session.reservation_id = NEW.id AND session.status = 'active'
      AND session.is_synthetic = NEW.is_synthetic AND session.party_size = NEW.party_size
  )
  OR COALESCE((SELECT SUM(table_row.capacity) FROM dining_sessions session
    JOIN table_allocations allocation ON allocation.session_id = session.id AND allocation.released_at IS NULL
    JOIN dining_tables table_row ON table_row.id = allocation.table_id AND table_row.operational_status = 'occupied'
    WHERE session.reservation_id = NEW.id AND session.status = 'active' AND session.is_synthetic = NEW.is_synthetic), 0) < NEW.party_size
  OR EXISTS (
    SELECT 1 FROM dining_sessions session
    JOIN table_allocations first_allocation ON first_allocation.session_id = session.id AND first_allocation.released_at IS NULL
    JOIN table_allocations second_allocation ON second_allocation.session_id = session.id AND second_allocation.released_at IS NULL
      AND first_allocation.table_id < second_allocation.table_id
    WHERE session.reservation_id = NEW.id AND NOT EXISTS (
      SELECT 1 FROM table_compatibility pair WHERE pair.active = 1 AND pair.is_synthetic = NEW.is_synthetic
        AND ((pair.first_table_id = first_allocation.table_id AND pair.second_table_id = second_allocation.table_id)
          OR (pair.first_table_id = second_allocation.table_id AND pair.second_table_id = first_allocation.table_id))
    )
  )
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_arrival_requires_occupied_session');
END;

CREATE TRIGGER reservation_capacity_active_sessions_insert
BEFORE INSERT ON reservation_allocations
WHEN NEW.released_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'reservation_capacity_exceeded')
    WHERE COALESCE((SELECT SUM(guest_count) FROM reservation_allocations
      WHERE zone_id = NEW.zone_id AND released_at IS NULL
        AND starts_at_utc < NEW.ends_at_utc AND ends_at_utc > NEW.starts_at_utc), 0)
      + COALESCE((SELECT SUM(session.party_size) FROM dining_sessions session
        WHERE session.status = 'active' AND session.is_synthetic = (SELECT is_synthetic FROM reservation_requests WHERE id = NEW.reservation_id) AND EXISTS (
          SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL AND table_row.zone_id = NEW.zone_id
            AND table_row.operational_status = 'occupied'
        )), 0) + NEW.guest_count >
      (SELECT capacity FROM zones WHERE id = NEW.zone_id AND active = 1);
END;

CREATE TRIGGER reservation_capacity_active_sessions_update
BEFORE UPDATE OF zone_id, guest_count, released_at ON reservation_allocations
WHEN NEW.released_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'reservation_capacity_exceeded')
    WHERE COALESCE((SELECT SUM(guest_count) FROM reservation_allocations
      WHERE zone_id = NEW.zone_id AND released_at IS NULL AND id <> NEW.id
        AND starts_at_utc < NEW.ends_at_utc AND ends_at_utc > NEW.starts_at_utc), 0)
      + COALESCE((SELECT SUM(session.party_size) FROM dining_sessions session
        WHERE session.status = 'active' AND session.is_synthetic = (SELECT is_synthetic FROM reservation_requests WHERE id = NEW.reservation_id) AND EXISTS (
          SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
          WHERE allocation.session_id = session.id AND allocation.released_at IS NULL AND table_row.zone_id = NEW.zone_id
            AND table_row.operational_status = 'occupied'
        )), 0) + NEW.guest_count >
      (SELECT capacity FROM zones WHERE id = NEW.zone_id AND active = 1);
END;

CREATE TRIGGER reservation_zone_active_sessions_guard
BEFORE UPDATE OF capacity, active ON zones
WHEN (NEW.active = 0 AND EXISTS (
    SELECT 1 FROM dining_sessions session JOIN table_allocations allocation ON allocation.session_id = session.id
      JOIN dining_tables table_row ON table_row.id = allocation.table_id
    WHERE session.status = 'active' AND allocation.released_at IS NULL AND table_row.zone_id = OLD.id
  ))
  OR COALESCE((SELECT SUM(session.party_size) FROM dining_sessions session
    WHERE session.status = 'active' AND session.is_synthetic = NEW.is_synthetic AND EXISTS (
      SELECT 1 FROM table_allocations allocation JOIN dining_tables table_row ON table_row.id = allocation.table_id
      WHERE allocation.session_id = session.id AND allocation.released_at IS NULL AND table_row.zone_id = OLD.id
        AND table_row.operational_status = 'occupied'
    )), 0) > NEW.capacity
  OR EXISTS (SELECT 1 FROM reservation_allocations allocation
    WHERE allocation.zone_id = OLD.id AND allocation.released_at IS NULL AND julianday(allocation.ends_at_utc) > julianday('now')
      AND (SELECT SUM(overlap.guest_count) FROM reservation_allocations overlap
        WHERE overlap.zone_id = OLD.id AND overlap.released_at IS NULL
          AND overlap.starts_at_utc < allocation.ends_at_utc AND overlap.ends_at_utc > allocation.starts_at_utc)
        + COALESCE((SELECT SUM(session.party_size) FROM dining_sessions session
          WHERE session.status = 'active' AND session.is_synthetic = NEW.is_synthetic AND EXISTS (
            SELECT 1 FROM table_allocations table_allocation JOIN dining_tables table_row ON table_row.id = table_allocation.table_id
            WHERE table_allocation.session_id = session.id AND table_allocation.released_at IS NULL
              AND table_row.zone_id = OLD.id AND table_row.operational_status = 'occupied'
          )), 0) > NEW.capacity)
BEGIN
  SELECT RAISE(ABORT, 'reservation_zone_capacity_in_use');
END;
