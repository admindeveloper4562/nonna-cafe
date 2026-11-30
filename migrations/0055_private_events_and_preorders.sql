CREATE TABLE private_events (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL UNIQUE REFERENCES reservation_requests(id) ON DELETE RESTRICT,
  event_label TEXT NOT NULL CHECK (length(trim(event_label)) BETWEEN 1 AND 120),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'arrived', 'cancelled')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  dining_session_id TEXT UNIQUE REFERENCES dining_sessions(id) ON DELETE RESTRICT,
  preorder_revision INTEGER NOT NULL DEFAULT 0 CHECK (preorder_revision >= 0),
  preorder_status TEXT NOT NULL DEFAULT 'none' CHECK (preorder_status IN ('none', 'draft', 'approved', 'pending_conversion', 'requires_review', 'converted', 'cancelled')),
  preorder_approved_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
  preorder_approved_at TEXT,
  deposit_policy_key TEXT NOT NULL DEFAULT 'private_event_policy' CHECK (deposit_policy_key = 'private_event_policy'),
  deposit_policy_revision INTEGER CHECK (deposit_policy_revision IS NULL OR deposit_policy_revision > 0),
  is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  arrived_at TEXT,
  CHECK ((status = 'scheduled' AND dining_session_id IS NULL AND arrived_at IS NULL)
      OR (status = 'arrived' AND dining_session_id IS NOT NULL AND arrived_at IS NOT NULL)
      OR (status = 'cancelled' AND dining_session_id IS NULL AND arrived_at IS NULL)),
  CHECK ((preorder_status = 'approved' AND preorder_approved_by IS NOT NULL AND preorder_approved_at IS NOT NULL)
      OR preorder_status IN ('none', 'draft', 'cancelled')
      OR (preorder_status IN ('pending_conversion', 'requires_review', 'converted')
          AND preorder_approved_by IS NOT NULL AND preorder_approved_at IS NOT NULL)),
  FOREIGN KEY (deposit_policy_key, deposit_policy_revision) REFERENCES settings_revisions(setting_key, revision) ON DELETE RESTRICT
);

CREATE INDEX private_events_schedule ON private_events (status, created_at DESC, id);
CREATE INDEX private_events_session ON private_events (dining_session_id) WHERE dining_session_id IS NOT NULL;

CREATE TABLE private_event_preorders (
  id TEXT PRIMARY KEY,
  private_event_id TEXT NOT NULL REFERENCES private_events(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE RESTRICT,
  menu_revision INTEGER NOT NULL CHECK (menu_revision > 0),
  item_name_snapshot TEXT NOT NULL CHECK (length(trim(item_name_snapshot)) BETWEEN 1 AND 160),
  locale TEXT NOT NULL CHECK (locale IN ('th-TH', 'en')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  special_instructions TEXT NOT NULL DEFAULT '' CHECK (length(special_instructions) <= 300),
  takeaway INTEGER NOT NULL DEFAULT 0 CHECK (takeaway IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE (private_event_id, revision, menu_item_id),
  FOREIGN KEY (menu_item_id, menu_revision) REFERENCES menu_item_revisions(item_id, revision) ON DELETE RESTRICT
);

CREATE INDEX private_event_preorders_revision ON private_event_preorders (private_event_id, revision, created_at);

CREATE TRIGGER private_event_insert_guard
BEFORE INSERT ON private_events
WHEN NEW.status <> 'scheduled' OR NEW.revision <> 1 OR NEW.dining_session_id IS NOT NULL
  OR NEW.preorder_revision <> 0 OR NEW.preorder_status <> 'none' OR NEW.deposit_policy_revision IS NOT NULL
  OR NOT EXISTS (
    SELECT 1 FROM reservation_requests request
    JOIN reservation_allocations allocation ON allocation.reservation_id = request.id AND allocation.released_at IS NULL
    WHERE request.id = NEW.reservation_id AND request.status = 'confirmed'
      AND request.revision >= 2 AND request.is_synthetic = 1
  )
  OR EXISTS (SELECT 1 FROM dining_sessions session WHERE session.reservation_id = NEW.reservation_id)
BEGIN
  SELECT RAISE(ABORT, 'private_event_requires_confirmed_reservation');
END;

CREATE TRIGGER private_event_identity_guard
BEFORE UPDATE OF id, reservation_id, event_label, is_synthetic, created_by, created_at, deposit_policy_key ON private_events
WHEN NEW.id <> OLD.id OR NEW.reservation_id <> OLD.reservation_id OR NEW.is_synthetic <> OLD.is_synthetic
  OR NEW.event_label <> OLD.event_label OR NEW.created_by <> OLD.created_by OR NEW.created_at <> OLD.created_at
  OR NEW.deposit_policy_key <> OLD.deposit_policy_key
BEGIN
  SELECT RAISE(ABORT, 'immutable_private_event_identity');
END;

CREATE TRIGGER private_event_revision_guard
BEFORE UPDATE ON private_events
WHEN NEW.revision <> OLD.revision + 1
  OR (OLD.status = 'arrived' AND NEW.status <> 'arrived')
  OR (OLD.status = 'cancelled' AND NEW.status <> 'cancelled')
  OR (NEW.status <> OLD.status AND NOT (
      (OLD.status = 'scheduled' AND NEW.status = 'arrived'
        AND NEW.dining_session_id IS NOT NULL AND NEW.arrived_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM dining_sessions session WHERE session.id = NEW.dining_session_id
          AND session.reservation_id = NEW.reservation_id AND session.status = 'active' AND session.is_synthetic = 1))
      OR (OLD.status = 'scheduled' AND NEW.status = 'cancelled'
        AND EXISTS (SELECT 1 FROM reservation_requests request WHERE request.id = NEW.reservation_id
          AND request.status IN ('cancelled', 'declined', 'expired', 'no_show')))))
  OR (NEW.preorder_status <> OLD.preorder_status AND NOT (
      (OLD.preorder_status IN ('none', 'draft') AND NEW.preorder_status = 'draft' AND NEW.status = 'scheduled')
      OR (OLD.preorder_status = 'draft' AND NEW.preorder_status = 'approved' AND NEW.status = 'scheduled'
        AND NEW.preorder_revision > 0 AND NEW.preorder_approved_by IS NOT NULL AND NEW.preorder_approved_at IS NOT NULL)
      OR (OLD.preorder_status = 'approved' AND NEW.preorder_status = 'pending_conversion' AND NEW.status = 'arrived')
      OR (OLD.preorder_status IN ('draft', 'approved') AND NEW.preorder_status = 'cancelled' AND NEW.status = 'cancelled')))
  OR (NEW.preorder_revision <> OLD.preorder_revision AND NOT (
      NEW.preorder_revision = OLD.preorder_revision + 1 AND NEW.status = 'scheduled'
      AND NEW.preorder_status = 'draft' AND NEW.preorder_approved_by IS NULL AND NEW.preorder_approved_at IS NULL))
  OR (NEW.dining_session_id IS NOT OLD.dining_session_id AND NOT (
      OLD.dining_session_id IS NULL AND NEW.dining_session_id IS NOT NULL AND NEW.status = 'arrived'))
  OR (NEW.deposit_policy_revision IS NOT OLD.deposit_policy_revision)
BEGIN
  SELECT RAISE(ABORT, 'invalid_private_event_revision_or_transition');
END;

CREATE TRIGGER private_event_session_link
AFTER INSERT ON dining_sessions
WHEN NEW.reservation_id IS NOT NULL
BEGIN
  UPDATE private_events SET status = 'arrived', dining_session_id = NEW.id,
    preorder_status = CASE WHEN preorder_status = 'approved' THEN 'pending_conversion' ELSE preorder_status END,
    revision = revision + 1, updated_at = NEW.opened_at, arrived_at = NEW.opened_at
  WHERE reservation_id = NEW.reservation_id AND status = 'scheduled' AND dining_session_id IS NULL;
END;

CREATE TRIGGER private_event_reservation_cancellation
AFTER UPDATE OF status ON reservation_requests
WHEN NEW.status IN ('cancelled', 'declined', 'expired', 'no_show') AND OLD.status <> NEW.status
BEGIN
  UPDATE private_events SET status = 'cancelled',
    preorder_status = CASE WHEN preorder_status IN ('draft', 'approved') THEN 'cancelled' ELSE preorder_status END,
    revision = revision + 1, updated_at = NEW.updated_at
  WHERE reservation_id = NEW.id AND status = 'scheduled';
END;

CREATE TRIGGER private_event_preorder_insert_guard
BEFORE INSERT ON private_event_preorders
WHEN NOT EXISTS (
  SELECT 1 FROM private_events event
  JOIN reservation_requests request ON request.id = event.reservation_id
  JOIN menu_items item ON item.id = NEW.menu_item_id AND item.is_synthetic = 1
    AND item.archived_at IS NULL AND item.published_revision = NEW.menu_revision
  JOIN menu_item_revisions revision ON revision.item_id = item.id AND revision.revision = NEW.menu_revision
    AND revision.state = 'published' AND revision.available = 1 AND revision.sold_out = 0
  JOIN menu_categories category ON category.id = revision.category_id AND category.is_synthetic = 1
    AND category.active = 1 AND category.state = 'published' AND category.archived_at IS NULL
  JOIN menu_translations translation ON translation.item_id = item.id AND translation.revision = NEW.menu_revision
    AND translation.locale = NEW.locale AND translation.state = 'published' AND translation.name = NEW.item_name_snapshot
  WHERE event.id = NEW.private_event_id AND event.status = 'scheduled' AND event.is_synthetic = 1
    AND event.preorder_status = 'draft' AND event.preorder_revision = NEW.revision
    AND request.status = 'confirmed' AND request.is_synthetic = 1
)
BEGIN
  SELECT RAISE(ABORT, 'private_event_preorder_not_available');
END;

CREATE TRIGGER private_event_preorder_immutable_update
BEFORE UPDATE ON private_event_preorders
BEGIN
  SELECT RAISE(ABORT, 'immutable_private_event_preorder');
END;

CREATE TRIGGER private_event_preorder_immutable_delete
BEFORE DELETE ON private_event_preorders
BEGIN
  SELECT RAISE(ABORT, 'immutable_private_event_preorder');
END;

CREATE TRIGGER private_event_preorder_approval_requires_lines
BEFORE UPDATE OF preorder_status ON private_events
WHEN NEW.preorder_status = 'approved' AND NOT EXISTS (
  SELECT 1 FROM private_event_preorders preorder
  WHERE preorder.private_event_id = NEW.id AND preorder.revision = NEW.preorder_revision
)
BEGIN
  SELECT RAISE(ABORT, 'private_event_preorders_required');
END;

CREATE TRIGGER private_event_immutable_delete
BEFORE DELETE ON private_events
BEGIN
  SELECT RAISE(ABORT, 'immutable_private_event');
END;
