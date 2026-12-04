ALTER TABLE private_events ADD COLUMN coordinator_user_id TEXT
  REFERENCES users(id) ON DELETE RESTRICT;

CREATE INDEX private_events_coordinator ON private_events (coordinator_user_id)
  WHERE coordinator_user_id IS NOT NULL;

CREATE TRIGGER private_event_coordinator_guard
BEFORE UPDATE OF coordinator_user_id ON private_events
WHEN NEW.coordinator_user_id IS NOT OLD.coordinator_user_id
  AND NEW.coordinator_user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM users
    WHERE id = NEW.coordinator_user_id AND role = 'manager' AND status = 'active' AND is_synthetic = 1
  )
BEGIN
  SELECT RAISE(ABORT, 'private_event_coordinator_must_be_active_synthetic_manager');
END;
