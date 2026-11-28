ALTER TABLE reservation_service_windows ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0);
ALTER TABLE reservation_service_windows ADD COLUMN updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));
ALTER TABLE reservation_blackouts ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0);
ALTER TABLE reservation_blackouts ADD COLUMN updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));

CREATE TRIGGER reservation_service_window_overlap_insert
BEFORE INSERT ON reservation_service_windows
WHEN NEW.active = 1 AND EXISTS (
  SELECT 1 FROM reservation_service_windows existing
  WHERE existing.active = 1 AND existing.weekday = NEW.weekday
    AND existing.zone_id IS NEW.zone_id
    AND existing.starts_at_local < NEW.ends_at_local
    AND existing.ends_at_local > NEW.starts_at_local
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_service_window_overlap');
END;

CREATE TRIGGER reservation_service_window_overlap_update
BEFORE UPDATE OF zone_id, weekday, starts_at_local, ends_at_local, active ON reservation_service_windows
WHEN NEW.active = 1 AND EXISTS (
  SELECT 1 FROM reservation_service_windows existing
  WHERE existing.id <> OLD.id AND existing.active = 1 AND existing.weekday = NEW.weekday
    AND existing.zone_id IS NEW.zone_id
    AND existing.starts_at_local < NEW.ends_at_local
    AND existing.ends_at_local > NEW.starts_at_local
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_service_window_overlap');
END;

CREATE TRIGGER reservation_window_revision_guard
BEFORE UPDATE OF zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active ON reservation_service_windows
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_reservation_window_revision');
END;

CREATE TRIGGER reservation_window_allocation_guard
BEFORE UPDATE OF zone_id, weekday, starts_at_local, ends_at_local, duration_minutes, active ON reservation_service_windows
WHEN EXISTS (
  SELECT 1 FROM reservation_allocations allocation
  JOIN reservation_requests request ON request.id = allocation.reservation_id
  WHERE allocation.released_at IS NULL AND request.status = 'confirmed'
    AND request.business_date >= date('now', '+7 hours')
    AND (OLD.zone_id IS NULL OR OLD.zone_id = allocation.zone_id)
    AND CAST(strftime('%w', request.business_date) AS INTEGER) = OLD.weekday
    AND request.requested_time_local >= OLD.starts_at_local
    AND time(request.requested_time_local, '+' || OLD.duration_minutes || ' minutes') <= OLD.ends_at_local
    AND NOT (NEW.active = 1 AND (NEW.zone_id IS NULL OR NEW.zone_id = allocation.zone_id)
      AND CAST(strftime('%w', request.business_date) AS INTEGER) = NEW.weekday
      AND request.requested_time_local >= NEW.starts_at_local
      AND time(request.requested_time_local, '+' || NEW.duration_minutes || ' minutes') <= NEW.ends_at_local)
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_window_in_use');
END;

CREATE TRIGGER reservation_blackout_revision_guard
BEFORE UPDATE OF business_date, zone_id, reason_code, active ON reservation_blackouts
WHEN NEW.revision <> OLD.revision + 1
BEGIN
  SELECT RAISE(ABORT, 'invalid_reservation_blackout_revision');
END;

CREATE TRIGGER reservation_blackout_allocation_guard_insert
BEFORE INSERT ON reservation_blackouts
WHEN NEW.active = 1 AND EXISTS (
  SELECT 1 FROM reservation_allocations allocation
  JOIN reservation_requests request ON request.id = allocation.reservation_id
  WHERE allocation.released_at IS NULL AND request.status = 'confirmed'
    AND request.business_date = NEW.business_date
    AND (NEW.zone_id IS NULL OR NEW.zone_id = allocation.zone_id)
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_blackout_in_use');
END;

CREATE TRIGGER reservation_blackout_allocation_guard_update
BEFORE UPDATE OF business_date, zone_id, active ON reservation_blackouts
WHEN NEW.active = 1 AND EXISTS (
  SELECT 1 FROM reservation_allocations allocation
  JOIN reservation_requests request ON request.id = allocation.reservation_id
  WHERE allocation.released_at IS NULL AND request.status = 'confirmed'
    AND request.business_date = NEW.business_date
    AND (NEW.zone_id IS NULL OR NEW.zone_id = allocation.zone_id)
)
BEGIN
  SELECT RAISE(ABORT, 'reservation_blackout_in_use');
END;
