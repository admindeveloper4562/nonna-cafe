DROP TRIGGER private_event_insert_guard;

CREATE TRIGGER private_event_insert_guard
BEFORE INSERT ON private_events
WHEN NEW.status <> 'scheduled' OR NEW.revision <> 1 OR NEW.dining_session_id IS NOT NULL
  OR NEW.preorder_revision <> 0 OR NEW.preorder_status <> 'none'
  OR NOT EXISTS (
    SELECT 1 FROM reservation_requests request
    JOIN reservation_allocations allocation ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    WHERE request.id = NEW.reservation_id AND request.status = 'confirmed'
      AND request.revision >= 2 AND request.is_synthetic = 1
  )
  OR EXISTS (SELECT 1 FROM dining_sessions session WHERE session.reservation_id = NEW.reservation_id)
  OR (NEW.deposit_policy_revision IS NULL AND EXISTS (
    SELECT 1 FROM settings_revisions policy
    WHERE policy.setting_key = NEW.deposit_policy_key AND policy.state = 'published'
  ))
  OR (NEW.deposit_policy_revision IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM settings_revisions policy
    WHERE policy.setting_key = NEW.deposit_policy_key
      AND policy.revision = NEW.deposit_policy_revision
      AND policy.state = 'published'
      AND CASE WHEN json_valid(policy.value_json) THEN
        json_type(policy.value_json, '$') = 'object'
        AND json_type(policy.value_json, '$.mode') = 'text'
        AND (
          (json_extract(policy.value_json, '$.mode') = 'no_deposit'
            AND json_remove(policy.value_json, '$.mode') = '{}')
          OR
          (json_extract(policy.value_json, '$.mode') = 'fixed'
            AND json_type(policy.value_json, '$.amountSatang') = 'integer'
            AND json_extract(policy.value_json, '$.amountSatang') > 0
            AND json_remove(policy.value_json, '$.mode', '$.amountSatang') = '{}')
        )
      ELSE 0 END
  ))
BEGIN
  SELECT RAISE(ABORT, 'private_event_requires_confirmed_reservation_and_published_deposit_policy');
END;
