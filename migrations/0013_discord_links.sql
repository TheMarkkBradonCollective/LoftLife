-- Discord account linking.
--
-- One LoftLife account links to at most one Discord account and vice versa.
-- Codes are single-use, expire after ten minutes and are stored as SHA-256
-- digests only; the plaintext code exists for the seconds it takes the player
-- to paste it into Discord.
CREATE TABLE IF NOT EXISTS ll_discord_links (
  user_id          TEXT PRIMARY KEY REFERENCES ll_accounts(id) ON DELETE CASCADE,
  discord_user_id  TEXT NOT NULL UNIQUE,
  discord_username TEXT NOT NULL DEFAULT '',
  linked_at        BIGINT NOT NULL,
  updated_at       BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_discord_links_discord ON ll_discord_links(discord_user_id);

CREATE TABLE IF NOT EXISTS ll_discord_link_codes (
  code_hash   TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  created_at  BIGINT NOT NULL,
  expires_at  BIGINT NOT NULL,
  consumed_at BIGINT
);
CREATE INDEX IF NOT EXISTS ll_discord_link_codes_user ON ll_discord_link_codes(user_id, created_at DESC);

INSERT INTO ll_schema_migrations(version) VALUES ('0013_discord_links') ON CONFLICT (version) DO NOTHING;
