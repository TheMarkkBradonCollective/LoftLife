-- Room customization: default furnished templates, an explicit template
-- assignment per suite, and owner-authorized editors.
--
-- The layout itself is unchanged: it stays in suites.items_json. This adds the
-- starting template, the layout revision used for conflict-safe saves and the
-- grant table that lets an owner authorize another player.
ALTER TABLE suites ADD COLUMN IF NOT EXISTS suite_template_id TEXT;
ALTER TABLE suites ADD COLUMN IF NOT EXISTS layout_revision INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS suite_editor_grants (
  suite_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  granted_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (suite_id, user_id)
);
