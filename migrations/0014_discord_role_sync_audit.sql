-- Discord role synchronization audit trail.
--
-- The gateway reports what it actually changed in Discord (role granted,
-- removed, migrated, created, deleted, retained). Events are append-only and
-- joined back to the LoftLife account when a link exists, so promotions,
-- demotions and revoked access can always be reconstructed. No message
-- content, token or secret is stored here.
CREATE TABLE IF NOT EXISTS ll_discord_role_sync_audit (
  id              TEXT PRIMARY KEY,
  user_id         TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  discord_user_id TEXT NOT NULL,
  action          TEXT NOT NULL,
  detail          TEXT NOT NULL DEFAULT '',
  created_at      BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_discord_role_sync_audit_user ON ll_discord_role_sync_audit(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ll_discord_role_sync_audit_created ON ll_discord_role_sync_audit(created_at DESC);

INSERT INTO ll_schema_migrations(version) VALUES ('0014_discord_role_sync_audit') ON CONFLICT (version) DO NOTHING;
