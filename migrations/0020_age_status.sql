-- 0020: official age status (MINOR / 18+ / 21+) for Trust & Safety.
--
-- The date of birth is private: it is stored only so the server can derive a
-- classification, and is never returned to another player. Verification state,
-- expiry and revocation decide whether an adult status is granted at all.
--
-- Existing rows stay untouched and default to MINOR because they have no
-- verified date of birth.

ALTER TABLE ll_player_verifications
  ADD COLUMN IF NOT EXISTS date_of_birth TEXT;
ALTER TABLE ll_player_verifications
  ADD COLUMN IF NOT EXISTS age_expires_at BIGINT;
ALTER TABLE ll_player_verifications
  ADD COLUMN IF NOT EXISTS age_revoked_at BIGINT;

ALTER TABLE ll_worlds
  ADD COLUMN IF NOT EXISTS age_rating TEXT NOT NULL DEFAULT 'all';

CREATE INDEX IF NOT EXISTS ll_worlds_age_rating ON ll_worlds(age_rating);

INSERT INTO ll_schema_migrations(version) VALUES ('0020_age_status')
  ON CONFLICT (version) DO NOTHING;
