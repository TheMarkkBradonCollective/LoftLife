-- 0019 Profile and social identity: AURA, PULSE, STREAKS, VERIFIED and
-- ACHIEVEMENTS.
--
-- Every score is server-authoritative. The tables below are the durable record
-- of what the server observed; there is no client-writable score column and no
-- way to submit an award, a balance or a verification flag through the API.
--
-- AURA and PULSE are event tables with unique idempotency keys and per-UTC-day
-- caps, so replaying a request or repeating one action cannot farm points.
-- STREAKS keeps one append-only row per unique player pair plus an
-- increment-only lifetime counter, so a lifetime total never decreases.
-- VERIFIED stores the request, the review and an append-only event history;
-- only staff with verify_players may change the outcome.

CREATE TABLE IF NOT EXISTS ll_player_identity (
  user_id              TEXT PRIMARY KEY REFERENCES ll_accounts(id) ON DELETE CASCADE,
  aura                 INTEGER NOT NULL DEFAULT 0 CHECK (aura >= 0),
  pulse                INTEGER NOT NULL DEFAULT 0 CHECK (pulse >= 0),
  connections_lifetime INTEGER NOT NULL DEFAULT 0 CHECK (connections_lifetime >= 0),
  best_streak_days     INTEGER NOT NULL DEFAULT 0 CHECK (best_streak_days >= 0),
  membership_tier      TEXT NOT NULL DEFAULT 'member'
                         CHECK (membership_tier IN ('member', 'city_creator', 'staff')),
  membership_since     BIGINT NOT NULL,
  updated_at           BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS ll_aura_events (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL,
  points          INTEGER NOT NULL CHECK (points > 0),
  ref             TEXT,
  day_key         TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at      BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_aura_events_user ON ll_aura_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ll_aura_events_day ON ll_aura_events(user_id, day_key);

CREATE TABLE IF NOT EXISTS ll_pulse_events (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL,
  points          INTEGER NOT NULL CHECK (points > 0),
  ref             TEXT,
  day_key         TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at      BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_pulse_events_user ON ll_pulse_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ll_pulse_events_day ON ll_pulse_events(user_id, day_key);

-- One row per unique pair, for ever. This table is what the lifetime total
-- counts; deleting or expiring a streak never touches it.
CREATE TABLE IF NOT EXISTS ll_player_connections (
  user_id           TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  peer_id           TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  first_connected_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, peer_id)
);
CREATE INDEX IF NOT EXISTS ll_player_connections_peer ON ll_player_connections(peer_id);

CREATE TABLE IF NOT EXISTS ll_streaks (
  id                  TEXT PRIMARY KEY,
  a                   TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  b                   TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired')),
  started_at          BIGINT NOT NULL,
  last_interaction_at BIGINT NOT NULL,
  best_days           INTEGER NOT NULL DEFAULT 1 CHECK (best_days >= 1),
  updated_at          BIGINT NOT NULL,
  UNIQUE (a, b)
);
CREATE INDEX IF NOT EXISTS ll_streaks_pair ON ll_streaks(a, b);
CREATE INDEX IF NOT EXISTS ll_streaks_status ON ll_streaks(status, last_interaction_at);

CREATE TABLE IF NOT EXISTS ll_achievement_awards (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  stage          INTEGER NOT NULL CHECK (stage >= 1),
  label          TEXT NOT NULL DEFAULT '',
  awarded_at     BIGINT NOT NULL,
  UNIQUE (user_id, achievement_id, stage)
);
CREATE INDEX IF NOT EXISTS ll_achievement_awards_user ON ll_achievement_awards(user_id, awarded_at DESC);

CREATE TABLE IF NOT EXISTS ll_player_verifications (
  user_id      TEXT PRIMARY KEY REFERENCES ll_accounts(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'unverified'
                 CHECK (status IN ('unverified', 'pending', 'verified', 'rejected')),
  statement    TEXT NOT NULL DEFAULT '',
  requested_at BIGINT,
  reviewed_at  BIGINT,
  reviewed_by  TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  note         TEXT NOT NULL DEFAULT '',
  updated_at   BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS ll_verification_events (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES ll_accounts(id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_verification_events_user ON ll_verification_events(user_id, created_at DESC);

INSERT INTO ll_schema_migrations(version) VALUES ('0019_profile_social_identity')
  ON CONFLICT (version) DO NOTHING;
