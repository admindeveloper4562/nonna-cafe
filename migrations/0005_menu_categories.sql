ALTER TABLE menu_categories ADD COLUMN published_revision INTEGER;
ALTER TABLE menu_categories ADD COLUMN archived_at TEXT;
ALTER TABLE menu_category_translations ADD COLUMN description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 500);

UPDATE menu_categories SET published_revision = revision WHERE state = 'published';

CREATE TABLE menu_category_revisions (
  category_id TEXT NOT NULL REFERENCES menu_categories(id),
  revision INTEGER NOT NULL CHECK (revision > 0),
  slug TEXT NOT NULL CHECK (slug GLOB '[a-z0-9-]*'),
  sort_order INTEGER NOT NULL CHECK (sort_order >= 0),
  active INTEGER NOT NULL CHECK (active IN (0, 1)),
  state TEXT NOT NULL CHECK (state IN ('draft', 'review', 'approved', 'published', 'archived')),
  author_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  approved_at TEXT,
  published_at TEXT,
  PRIMARY KEY (category_id, revision)
);

INSERT INTO menu_category_revisions (category_id, revision, slug, sort_order, active, state, created_at, published_at)
SELECT id, revision, slug, sort_order, active, state, created_at, CASE WHEN state = 'published' THEN updated_at END
FROM menu_categories;

CREATE INDEX menu_category_revisions_state ON menu_category_revisions (state, created_at DESC);
CREATE INDEX menu_categories_publication ON menu_categories (published_revision, active, archived_at);
