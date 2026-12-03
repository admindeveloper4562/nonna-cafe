ALTER TABLE pages ADD COLUMN is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic IN (0, 1));

CREATE TABLE protected_page_routes (
  page_id TEXT PRIMARY KEY REFERENCES pages(id) ON DELETE RESTRICT,
  public_slug TEXT NOT NULL UNIQUE CHECK (
    length(public_slug) BETWEEN 1 AND 80
    AND public_slug NOT GLOB '*[^a-z0-9-]*'
    AND substr(public_slug, 1, 1) GLOB '[a-z0-9]'
    AND substr(public_slug, -1, 1) GLOB '[a-z0-9]'
    AND public_slug NOT LIKE '%--%'
  ),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TRIGGER pages_synthetic_status_immutable
BEFORE UPDATE OF is_synthetic ON pages
WHEN NEW.is_synthetic <> OLD.is_synthetic
BEGIN
  SELECT RAISE(ABORT, 'pages_synthetic_status_immutable');
END;

CREATE TRIGGER protected_page_identity_immutable
BEFORE UPDATE OF slug, kind ON pages
WHEN OLD.is_synthetic = 0 AND (NEW.slug <> OLD.slug OR NEW.kind <> OLD.kind)
BEGIN
  SELECT RAISE(ABORT, 'protected_page_identity_immutable');
END;

CREATE TRIGGER protected_page_route_insert_guard
BEFORE INSERT ON protected_page_routes
WHEN NOT EXISTS (
  SELECT 1 FROM pages page
  JOIN users author ON author.id = NEW.created_by
  WHERE page.id = NEW.page_id AND page.is_synthetic = 0
    AND author.is_synthetic = 0 AND author.status = 'active'
    AND author.role IN ('owner', 'manager')
)
BEGIN
  SELECT RAISE(ABORT, 'protected_page_route_requires_actual_page_author');
END;

CREATE TRIGGER protected_page_route_identity_immutable
BEFORE UPDATE ON protected_page_routes
BEGIN
  SELECT RAISE(ABORT, 'protected_page_route_identity_immutable');
END;

CREATE TRIGGER protected_page_route_no_delete
BEFORE DELETE ON protected_page_routes
BEGIN
  SELECT RAISE(ABORT, 'protected_page_route_no_delete');
END;

CREATE TRIGGER content_page_revision_provenance_insert_guard
BEFORE INSERT ON content_page_revisions
WHEN NEW.page_id IS NULL OR NOT EXISTS (
  SELECT 1 FROM pages page
  WHERE page.id = NEW.page_id AND page.is_synthetic = NEW.is_synthetic
) OR (NEW.author_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM users author
  WHERE author.id = NEW.author_id AND author.is_synthetic = NEW.is_synthetic
)) OR (NEW.is_synthetic = 0 AND (
  NEW.author_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM protected_page_routes route
    JOIN users editor ON editor.id = NEW.author_id
    WHERE route.page_id = NEW.page_id AND editor.is_synthetic = 0
      AND editor.status = 'active' AND editor.role IN ('owner', 'manager')
  )
))
BEGIN
  SELECT RAISE(ABORT, 'content_page_revision_provenance_mismatch');
END;

CREATE TRIGGER content_page_revision_provenance_immutable
BEFORE UPDATE OF page_id, is_synthetic, author_id ON content_page_revisions
WHEN NEW.page_id IS NOT OLD.page_id OR NEW.is_synthetic <> OLD.is_synthetic OR NEW.author_id IS NOT OLD.author_id
BEGIN
  SELECT RAISE(ABORT, 'content_page_revision_provenance_immutable');
END;

CREATE TRIGGER protected_page_revision_content_immutable
BEFORE UPDATE ON content_page_revisions
WHEN OLD.is_synthetic = 0 AND (
  NEW.id <> OLD.id OR NEW.slug <> OLD.slug OR NEW.locale <> OLD.locale
  OR NEW.revision <> OLD.revision OR NEW.title <> OLD.title
  OR NEW.content_json <> OLD.content_json OR NEW.created_at <> OLD.created_at
  OR NEW.page_id <> OLD.page_id OR NEW.seo_json <> OLD.seo_json
  OR NEW.author_id <> OLD.author_id OR NEW.is_synthetic <> OLD.is_synthetic
)
BEGIN
  SELECT RAISE(ABORT, 'protected_page_revision_content_immutable');
END;

CREATE TRIGGER protected_page_revision_no_delete
BEFORE DELETE ON content_page_revisions
WHEN OLD.is_synthetic = 0
BEGIN
  SELECT RAISE(ABORT, 'protected_page_revision_no_delete');
END;
