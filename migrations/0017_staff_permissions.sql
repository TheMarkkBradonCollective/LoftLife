-- LoftLife staff permissions: moderation workflow, appeals, support, room
-- access, notifications and system announcements.
--
-- Additive only. Existing accounts, staff assignments, reports, audit rows,
-- wallets and rooms are untouched. City Creator and Member are deliberately
-- NOT added to `ll_staff_assignments`: City Creator is derived from approved
-- city ownership and Member is the baseline for every account, so neither is a
-- staff appointment and neither can ever be granted by hand.

-- ---------------------------------------------------------------------------
-- Moderation actions: append-only history of warnings, restrictions,
-- suspensions, escalations and staff notes. A row records the previous and new
-- account state so a review can reconstruct what changed. Revocation marks the
-- row; it is never deleted.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ll_moderation_actions (
  id                  TEXT PRIMARY KEY,
  target_id           TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  actor_id            TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  report_id           TEXT,
  kind                TEXT NOT NULL CHECK (kind IN ('warning','restriction','suspension','escalation','note')),
  reason              TEXT NOT NULL,
  details             TEXT NOT NULL DEFAULT '',
  duration_hours      INTEGER,
  expires_at          BIGINT,
  previous_state_json TEXT NOT NULL DEFAULT '{}',
  new_state_json      TEXT NOT NULL DEFAULT '{}',
  created_at          BIGINT NOT NULL,
  revoked_at          BIGINT,
  revoked_by          TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  revoke_reason       TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ll_moderation_actions_target ON ll_moderation_actions(target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ll_moderation_actions_created ON ll_moderation_actions(created_at DESC);

-- ---------------------------------------------------------------------------
-- Appeals. A player may appeal a moderation action; a reviewer with
-- `review_appeals` upholds or overturns it. Reviewing never edits history.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ll_moderation_appeals (
  id            TEXT PRIMARY KEY,
  action_id     TEXT NOT NULL REFERENCES ll_moderation_actions(id) ON DELETE CASCADE,
  target_id     TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  message       TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','upheld','overturned')),
  reviewed_by   TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  review_note   TEXT NOT NULL DEFAULT '',
  created_at    BIGINT NOT NULL,
  reviewed_at   BIGINT
);
CREATE INDEX IF NOT EXISTS ll_moderation_appeals_status ON ll_moderation_appeals(status, created_at DESC);
CREATE INDEX IF NOT EXISTS ll_moderation_appeals_target ON ll_moderation_appeals(target_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Support requests. The queue is staff-visible; a player sees only their own
-- requests. Notes are separate append-only rows.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ll_support_requests (
  id           TEXT PRIMARY KEY,
  user_id      TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  category     TEXT NOT NULL,
  subject      TEXT NOT NULL DEFAULT '',
  body         TEXT NOT NULL DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','assigned','resolved','closed')),
  priority     TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  assignee_id  TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  created_at   BIGINT NOT NULL,
  updated_at   BIGINT NOT NULL,
  closed_at    BIGINT
);
CREATE INDEX IF NOT EXISTS ll_support_requests_status ON ll_support_requests(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS ll_support_requests_user ON ll_support_requests(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ll_support_notes (
  id          TEXT PRIMARY KEY,
  request_id  TEXT NOT NULL REFERENCES ll_support_requests(id) ON DELETE CASCADE,
  author_id   TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  body        TEXT NOT NULL,
  created_at  BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_support_notes_request ON ll_support_notes(request_id, created_at);

-- ---------------------------------------------------------------------------
-- Staff notifications. `user_id` targets one account; `role` targets every
-- holder of a role. `dedupe_key` is unique so a retried request can never
-- create the same notification twice.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ll_staff_notifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT REFERENCES ll_accounts(id) ON DELETE CASCADE,
  role        TEXT,
  kind        TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  link        TEXT NOT NULL DEFAULT '',
  dedupe_key  TEXT NOT NULL UNIQUE,
  created_at  BIGINT NOT NULL,
  read_at     BIGINT
);
CREATE INDEX IF NOT EXISTS ll_staff_notifications_user ON ll_staff_notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ll_staff_notifications_role ON ll_staff_notifications(role, created_at DESC);

-- ---------------------------------------------------------------------------
-- In-game system announcements. Retiring deactivates; rows are never deleted.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ll_admin_announcements (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL DEFAULT '',
  severity    TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warning','critical')),
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  BIGINT NOT NULL,
  expires_at  BIGINT
);
CREATE INDEX IF NOT EXISTS ll_admin_announcements_active ON ll_admin_announcements(active, created_at DESC);

-- ---------------------------------------------------------------------------
-- Recorded room access grants. A staff member can only reach a private room
-- they do not own when a grant exists here; the grant requires the explicit
-- `manage_room_permissions` capability and is audited. Revocation keeps the
-- row for the record.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ll_room_access_grants (
  id           TEXT PRIMARY KEY,
  room_id      TEXT NOT NULL,
  room_kind    TEXT NOT NULL CHECK (room_kind IN ('suite','world')),
  owner_id     TEXT REFERENCES ll_accounts(id) ON DELETE CASCADE,
  granted_to   TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  granted_by   TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  access_level TEXT NOT NULL DEFAULT 'view' CHECK (access_level IN ('view','enter','manage')),
  reason       TEXT NOT NULL,
  expires_at   BIGINT,
  revoked_at   BIGINT,
  created_at   BIGINT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ll_room_access_grants_live
  ON ll_room_access_grants(room_id, granted_to, access_level) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS ll_room_access_grants_grantee ON ll_room_access_grants(granted_to, created_at DESC);

-- ---------------------------------------------------------------------------
-- The administrative audit trail is append-only, like the ledger. No
-- administrative request can rewrite or delete a recorded action; revocation
-- and review are recorded as new rows.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ll_reject_admin_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'administrative audit history is append-only';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS ll_admin_audit_immutable ON ll_admin_audit;
CREATE TRIGGER ll_admin_audit_immutable
  BEFORE UPDATE OR DELETE ON ll_admin_audit
  FOR EACH ROW EXECUTE FUNCTION ll_reject_admin_audit_mutation();

INSERT INTO ll_schema_migrations(version) VALUES ('0017_staff_permissions') ON CONFLICT (version) DO NOTHING;
