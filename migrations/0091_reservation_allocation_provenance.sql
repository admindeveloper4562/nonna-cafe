DROP TRIGGER reservation_allocation_capacity_insert;
CREATE TRIGGER reservation_allocation_capacity_insert
BEFORE INSERT ON reservation_allocations
WHEN NEW.released_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'reservation_not_confirmed')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests
      WHERE id = NEW.reservation_id AND status = 'confirmed' AND party_size = NEW.guest_count);
  SELECT RAISE(ABORT, 'reservation_scope_mismatch')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests request JOIN zones zone
      ON zone.id = NEW.zone_id AND zone.is_synthetic = request.is_synthetic
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_zone_unavailable')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests request JOIN zones zone
      ON zone.id = NEW.zone_id AND zone.active = 1 AND zone.is_synthetic = request.is_synthetic
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_service_window_unavailable')
    WHERE NOT EXISTS (
      SELECT 1 FROM reservation_requests request
      JOIN reservation_service_windows window ON window.active = 1 AND window.is_synthetic = request.is_synthetic
        AND window.weekday = CAST(strftime('%w', NEW.starts_at_utc, '+7 hours') AS INTEGER)
        AND (window.zone_id IS NULL OR window.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id AND request.starts_at_utc = NEW.starts_at_utc
        AND window.starts_at_local <= strftime('%H:%M', NEW.starts_at_utc, '+7 hours')
        AND window.ends_at_local >= strftime('%H:%M', NEW.ends_at_utc, '+7 hours')
    );
  SELECT RAISE(ABORT, 'reservation_blackout')
    WHERE EXISTS (SELECT 1 FROM reservation_requests request
      JOIN reservation_blackouts blackout ON blackout.business_date = request.business_date AND blackout.active = 1
        AND blackout.is_synthetic = request.is_synthetic
        AND (blackout.zone_id IS NULL OR blackout.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_capacity_exceeded')
    WHERE COALESCE((SELECT SUM(allocation.guest_count) FROM reservation_allocations allocation
      JOIN reservation_requests request ON request.id = allocation.reservation_id
      WHERE allocation.zone_id = NEW.zone_id AND request.is_synthetic =
        (SELECT is_synthetic FROM reservation_requests WHERE id = NEW.reservation_id)
        AND allocation.released_at IS NULL AND allocation.starts_at_utc < NEW.ends_at_utc
        AND allocation.ends_at_utc > NEW.starts_at_utc), 0) + NEW.guest_count >
      (SELECT zone.capacity FROM zones zone JOIN reservation_requests request
        ON request.id = NEW.reservation_id AND zone.is_synthetic = request.is_synthetic
        WHERE zone.id = NEW.zone_id AND zone.active = 1);
END;

DROP TRIGGER reservation_allocation_capacity_update;
CREATE TRIGGER reservation_allocation_capacity_update
BEFORE UPDATE OF zone_id, guest_count, released_at ON reservation_allocations
WHEN NEW.released_at IS NULL
BEGIN
  SELECT RAISE(ABORT, 'reservation_not_confirmed')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests
      WHERE id = NEW.reservation_id AND status = 'confirmed' AND party_size = NEW.guest_count);
  SELECT RAISE(ABORT, 'reservation_scope_mismatch')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests request JOIN zones zone
      ON zone.id = NEW.zone_id AND zone.is_synthetic = request.is_synthetic
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_zone_unavailable')
    WHERE NOT EXISTS (SELECT 1 FROM reservation_requests request JOIN zones zone
      ON zone.id = NEW.zone_id AND zone.active = 1 AND zone.is_synthetic = request.is_synthetic
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_service_window_unavailable')
    WHERE NOT EXISTS (
      SELECT 1 FROM reservation_requests request
      JOIN reservation_service_windows window ON window.active = 1 AND window.is_synthetic = request.is_synthetic
        AND window.weekday = CAST(strftime('%w', NEW.starts_at_utc, '+7 hours') AS INTEGER)
        AND (window.zone_id IS NULL OR window.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id AND request.starts_at_utc = NEW.starts_at_utc
        AND window.starts_at_local <= strftime('%H:%M', NEW.starts_at_utc, '+7 hours')
        AND window.ends_at_local >= strftime('%H:%M', NEW.ends_at_utc, '+7 hours')
    );
  SELECT RAISE(ABORT, 'reservation_blackout')
    WHERE EXISTS (SELECT 1 FROM reservation_requests request
      JOIN reservation_blackouts blackout ON blackout.business_date = request.business_date AND blackout.active = 1
        AND blackout.is_synthetic = request.is_synthetic
        AND (blackout.zone_id IS NULL OR blackout.zone_id = NEW.zone_id)
      WHERE request.id = NEW.reservation_id);
  SELECT RAISE(ABORT, 'reservation_capacity_exceeded')
    WHERE COALESCE((SELECT SUM(allocation.guest_count) FROM reservation_allocations allocation
      JOIN reservation_requests request ON request.id = allocation.reservation_id
      WHERE allocation.zone_id = NEW.zone_id AND allocation.id <> NEW.id AND request.is_synthetic =
        (SELECT is_synthetic FROM reservation_requests WHERE id = NEW.reservation_id)
        AND allocation.released_at IS NULL AND allocation.starts_at_utc < NEW.ends_at_utc
        AND allocation.ends_at_utc > NEW.starts_at_utc), 0) + NEW.guest_count >
      (SELECT zone.capacity FROM zones zone JOIN reservation_requests request
        ON request.id = NEW.reservation_id AND zone.is_synthetic = request.is_synthetic
        WHERE zone.id = NEW.zone_id AND zone.active = 1);
END;
