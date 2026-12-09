/**
 * LoftLife persistence layer.
 *
 * Uses Node's built-in `node:sqlite` (Node >= 22.5, stable in Node 24) so the
 * whole server runs with zero native dependencies. The database file lives in
 * LOFTLIFE_DATA_DIR (default ./data, git-ignored). Under the Node test runner
 * each test process gets its own temporary file, because test files run in
 * parallel and a shared SQLite file is both a lock hazard and shared state.
 *
 * All writes that must stay consistent use `tx()`, which takes SQLite's
 * IMMEDIATE write lock so concurrent requests cannot interleave a
 * read-modify-write sequence (this is what makes wallet balances safe).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** `node:test` sets this inside each test process, so parallel files never share a file. */
const testProcess = Boolean(process.env.NODE_TEST_CONTEXT);

export const DATA_DIR = process.env.LOFTLIFE_DATA_DIR
  ? path.resolve(process.env.LOFTLIFE_DATA_DIR)
  : testProcess
    ? fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-test-db-'))
    : path.resolve(process.cwd(), 'data');

fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = process.env.LOFTLIFE_DB_PATH
  ? path.resolve(process.env.LOFTLIFE_DB_PATH)
  : path.join(DATA_DIR, 'loftlife.db');

export const db = new DatabaseSync(DB_PATH);

/**
 * `PRAGMA journal_mode = WAL` needs a moment of exclusive access and does not
 * always honour busy_timeout, so a second process starting at the same time
 * can see SQLITE_BUSY (errno 5). Wait and retry instead of failing the boot.
 */
function execRetryingBusy(sql, attempts = 8) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      db.exec(sql);
      return;
    } catch (error) {
      if (error?.errcode !== 5 || attempt >= attempts) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100 * attempt);
    }
  }
}

// Take the lock wait first. Opening a database file another process is writing
// (a second test file in parallel, or a restart racing the old process)
// otherwise fails immediately with SQLITE_BUSY before this pragma is applied.
db.exec('PRAGMA busy_timeout = 10000;');

execRetryingBusy(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
`);

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  handle          TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email           TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash   TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'player',
  created_at      INTEGER NOT NULL,
  suspended_until INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS profiles (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_json  TEXT NOT NULL,
  bio          TEXT NOT NULL DEFAULT '',
  -- Voice range + microphone mode + sensitivity, synced to the account.
  voice_json   TEXT NOT NULL DEFAULT '{}',
  -- Keybindings and touch layout, synced per account.
  controls_json TEXT NOT NULL DEFAULT '{}',
  controls_updated_at INTEGER NOT NULL DEFAULT 0,
  -- HUD layout (elements, anchors, scale, opacity, accent), synced per account.
  hud_json     TEXT NOT NULL DEFAULT '{}',
  hud_updated_at INTEGER NOT NULL DEFAULT 0,
  updated_at   INTEGER NOT NULL
);

/* Two active currencies: yuanzi (paper banknotes) and tongbao (coins). Each is
   a separate spendable balance in this table and a separate balance in
   bank_accounts; nothing converts one into the other.
   
   marks and cash are the retired MARKS period. They are retained (never
   deleted) as frozen audit columns: no new row may credit them, they are not
   spendable, and the wallet API reports them as retained. Migration 0018
   reverses the recorded 0015 fold into yuanzi/tongbao up to the retained
   balance, so no value is created and no history is lost. */
CREATE TABLE IF NOT EXISTS wallets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  yuanzi  INTEGER NOT NULL DEFAULT 0 CHECK (yuanzi >= 0),
  tongbao INTEGER NOT NULL DEFAULT 0 CHECK (tongbao >= 0),
  marks   INTEGER NOT NULL DEFAULT 0 CHECK (marks >= 0),
  cash    INTEGER NOT NULL DEFAULT 0 CHECK (cash >= 0),
  cubits  INTEGER NOT NULL DEFAULT 0 CHECK (cubits >= 0)
);

/* One append-only money history. The status column distinguishes a completed
   charge from a failed attempt (recorded with delta 0 so the player can see why
   nothing arrived). */
CREATE TABLE IF NOT EXISTS ledger (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency        TEXT NOT NULL
                    CHECK (currency IN ('marks','cash','yuanzi','tongbao','cubits')),
  account         TEXT NOT NULL DEFAULT 'wallet' CHECK (account IN ('wallet','bank','cash')),
  delta           INTEGER NOT NULL,
  balance_after   INTEGER NOT NULL,
  reason          TEXT NOT NULL,
  ref             TEXT,
  idempotency_key TEXT,
  status          TEXT NOT NULL DEFAULT 'completed'
                    CHECK (status IN ('completed','failed','refunded')),
  failure_code    TEXT,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_idem
  ON ledger(idempotency_key) WHERE idempotency_key IS NOT NULL;

/* One ownership record per account, item and kind. Purchase metadata travels
   with the row so the inventory can show what was paid and when. */
CREATE TABLE IF NOT EXISTS inventory (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('furniture','clothing')),
  catalog_id  TEXT NOT NULL,
  qty         INTEGER NOT NULL DEFAULT 1 CHECK (qty >= 0),
  variant     TEXT,
  price_paid  INTEGER,
  currency    TEXT,
  ledger_id   TEXT,
  acquired_at INTEGER NOT NULL,
  UNIQUE (user_id, kind, catalog_id)
);

/* Promotional item and MARKS grants, one row per staff/automated grant. The
   matching wallet and ownership changes are written separately. */
CREATE TABLE IF NOT EXISTS promo_grants (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('currency','item','marks')),
  catalog_id  TEXT,
  item_kind   TEXT,
  qty         INTEGER NOT NULL DEFAULT 1,
  -- amount/currency describe a money grant; marks is the historical column
  -- kept for pre-revival rows and is never written again.
  currency    TEXT,
  amount      INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
  marks       INTEGER NOT NULL DEFAULT 0,
  reason      TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS promo_grants_user ON promo_grants(user_id, created_at DESC);

-- Unlimited named outfits, account-scoped so they follow the player across
-- devices. Only the wardrobe slice of an avatar is stored here.
CREATE TABLE IF NOT EXISTS outfits (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  config_json TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS outfits_user ON outfits(user_id, created_at DESC);

-- TG-Banking account and immutable payment/transfer receipts. The spendable
-- MARKS wallet lives in wallets; the bank account holds deposited MARKS.
CREATE TABLE IF NOT EXISTS bank_accounts (
  user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  account_number TEXT NOT NULL UNIQUE,
  card_last4    TEXT NOT NULL,
  card_status   TEXT NOT NULL DEFAULT 'active',
  -- Retired MARKS balance, frozen for audit. Never spent or credited.
  balance       INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  -- The two live balances. Deposits and withdrawals move these only.
  yuanzi_balance  INTEGER NOT NULL DEFAULT 0 CHECK (yuanzi_balance >= 0),
  tongbao_balance INTEGER NOT NULL DEFAULT 0 CHECK (tongbao_balance >= 0),
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bank_payments (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL CHECK (kind IN ('deposit','withdrawal','payment')),
  method          TEXT NOT NULL CHECK (method IN ('wallet','card','cash')),
  amount          INTEGER NOT NULL CHECK (amount > 0),
  currency        TEXT NOT NULL DEFAULT 'yuanzi'
                    CHECK (currency IN ('yuanzi','tongbao','marks','cubits')),
  merchant        TEXT,
  ref             TEXT,
  atm_id          TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS bank_payments_user ON bank_payments(user_id, created_at DESC);

-- One hotel suite per player, plus the shared decoration state of it.
CREATE TABLE IF NOT EXISTS suites (
  id           TEXT PRIMARY KEY,
  owner_id     TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  number       TEXT NOT NULL,
  floor        INTEGER NOT NULL,
  name         TEXT NOT NULL,
  items_json   TEXT NOT NULL DEFAULT '[]',
  surfaces_json TEXT NOT NULL DEFAULT '{}',
  mood         TEXT NOT NULL DEFAULT 'morning',
  is_public    INTEGER NOT NULL DEFAULT 0,
  media_json   TEXT NOT NULL DEFAULT '{}',
  updated_at   INTEGER NOT NULL
);

-- A suite's default furnished template, plus the players its owner authorized
-- to change furniture. The layout itself stays in the suites.items_json column; a grant
-- gives an editor furniture changes only, never template or permission changes.
CREATE TABLE IF NOT EXISTS suite_editor_grants (
  suite_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (suite_id, user_id)
);

-- Independent Meridian room designs: one current record per shell, plus an
-- append-only revision history for rollback. The design payload is the same
-- JSON the renderer and the shared validator use, so no second schema exists.
CREATE TABLE IF NOT EXISTS meridian_room_designs (
  shell_id     TEXT PRIMARY KEY,
  design_json  TEXT NOT NULL,
  revision     INTEGER NOT NULL,
  updated_by   TEXT,
  updated_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS meridian_room_design_revisions (
  shell_id     TEXT NOT NULL,
  revision     INTEGER NOT NULL,
  design_json  TEXT NOT NULL,
  updated_by   TEXT,
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (shell_id, revision)
);
CREATE INDEX IF NOT EXISTS meridian_design_revisions_shell
  ON meridian_room_design_revisions(shell_id, revision DESC);

CREATE TABLE IF NOT EXISTS worlds (
  id           TEXT PRIMARY KEY,
  owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'hangout',
  description  TEXT NOT NULL DEFAULT '',
  access       TEXT NOT NULL DEFAULT 'private'
               CHECK (access IN ('public','private','invite','friends','collab')),
  published    INTEGER NOT NULL DEFAULT 0,
  items_json   TEXT NOT NULL DEFAULT '[]',
  surfaces_json TEXT NOT NULL DEFAULT '{}',
  mood         TEXT NOT NULL DEFAULT 'morning',
  media_json   TEXT NOT NULL DEFAULT '{}',
  max_visitors INTEGER NOT NULL DEFAULT 30,
  status       TEXT NOT NULL DEFAULT 'offline',
  foundation   TEXT NOT NULL DEFAULT 'TG-MapDefault',
  layout_json  TEXT,
  published_layout_json TEXT,
  settings_json TEXT NOT NULL DEFAULT '{}',
  layout_version INTEGER NOT NULL DEFAULT 0,
  published_version INTEGER NOT NULL DEFAULT 0,
  redo_json    TEXT NOT NULL DEFAULT '[]',
  undo_json    TEXT NOT NULL DEFAULT '[]',
  is_official  INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS worlds_owner ON worlds(owner_id);
CREATE INDEX IF NOT EXISTS worlds_public ON worlds(published, access);

CREATE TABLE IF NOT EXISTS world_collaborators (
  world_id  TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'builder'
            CHECK (role IN ('co_owner','moderator','builder','member')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (world_id, user_id)
);

-- Build areas and their owner/co-owner approvals.
CREATE TABLE IF NOT EXISTS world_plots (
  id           TEXT PRIMARY KEY,
  world_id     TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  x            INTEGER NOT NULL,
  z            INTEGER NOT NULL,
  w            INTEGER NOT NULL,
  d            INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'available'
               CHECK (status IN ('available','requested','approved','denied')),
  requested_by TEXT,
  assigned_to  TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS world_plots_world ON world_plots(world_id);

-- Every structural revision, used for undo/redo, history and restoration.
CREATE TABLE IF NOT EXISTS world_snapshots (
  id          TEXT PRIMARY KEY,
  world_id    TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  revision    INTEGER NOT NULL,
  actor_id    TEXT,
  action      TEXT NOT NULL,
  detail      TEXT NOT NULL DEFAULT '',
  layout_json TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (world_id, revision)
);
CREATE INDEX IF NOT EXISTS world_snapshots_world ON world_snapshots(world_id, revision DESC);

CREATE TABLE IF NOT EXISTS world_invites (
  world_id   TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (world_id, user_id)
);

-- Friendship rows store the pair with a < b so one relationship has one row.
CREATE TABLE IF NOT EXISTS friendships (
  a            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL CHECK (status IN ('pending','accepted')),
  requested_by TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);

CREATE TABLE IF NOT EXISTS blocks (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id         TEXT PRIMARY KEY,
  scope      TEXT NOT NULL CHECK (scope IN ('city','world','dm','party')),
  scope_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_scope ON chat_messages(scope, scope_id, created_at DESC);

-- Per-account preferences and per-conversation read markers for the platform UI.
CREATE TABLE IF NOT EXISTS account_settings (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data_json  TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS dm_reads (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peer_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, peer_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id             TEXT PRIMARY KEY,
  reporter_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason         TEXT NOT NULL,
  details        TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewed','actioned')),
  created_at     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         TEXT PRIMARY KEY,
  actor_id   TEXT,
  action     TEXT NOT NULL,
  detail     TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_created ON audit_log(created_at DESC);

-- One LoftLife account <-> one Discord account. Codes are single-use and
-- stored as digests only; the plaintext code exists only to be pasted into
-- Discord once.
CREATE TABLE IF NOT EXISTS discord_links (
  user_id          TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  discord_user_id  TEXT NOT NULL UNIQUE,
  discord_username TEXT NOT NULL DEFAULT '',
  linked_at        INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS discord_links_discord ON discord_links(discord_user_id);

CREATE TABLE IF NOT EXISTS discord_link_codes (
  code_hash   TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL,
  consumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS discord_link_codes_user ON discord_link_codes(user_id, created_at DESC);

-- Append-only audit trail for Discord role synchronization. Mirrors
-- migrations/0014_discord_role_sync_audit.sql for the Neon deployment.
CREATE TABLE IF NOT EXISTS discord_role_sync_audit (
  id              TEXT PRIMARY KEY,
  user_id         TEXT REFERENCES users(id) ON DELETE SET NULL,
  discord_user_id TEXT NOT NULL,
  action          TEXT NOT NULL,
  detail          TEXT NOT NULL DEFAULT '',
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS discord_role_sync_audit_user ON discord_role_sync_audit(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS discord_role_sync_audit_created ON discord_role_sync_audit(created_at DESC);

-- Discord support tickets. The private conversation lives in a Discord thread;
-- this row is the durable record (owner, category, status, assignee, ids,
-- transcript summary), and notes are append-only child rows. Mirrors
-- migrations/0016_discord_tickets_announcements.sql for Neon.
CREATE TABLE IF NOT EXISTS discord_tickets (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT REFERENCES users(id) ON DELETE SET NULL,
  discord_user_id     TEXT NOT NULL,
  category            TEXT NOT NULL,
  subject             TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'open',
  assignee_discord_id TEXT,
  thread_id           TEXT NOT NULL DEFAULT '',
  channel_id          TEXT NOT NULL DEFAULT '',
  transcript          TEXT NOT NULL DEFAULT '',
  opened_at           INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL,
  closed_at           INTEGER
);
CREATE INDEX IF NOT EXISTS discord_tickets_user ON discord_tickets(discord_user_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS discord_tickets_status ON discord_tickets(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS discord_ticket_notes (
  id                 TEXT PRIMARY KEY,
  ticket_id          TEXT NOT NULL REFERENCES discord_tickets(id) ON DELETE CASCADE,
  author_discord_id  TEXT NOT NULL,
  body               TEXT NOT NULL,
  created_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS discord_ticket_notes_ticket ON discord_ticket_notes(ticket_id, created_at);

-- Announcement outbox. Only rows approved by the platform may be claimed by the
-- gateway; a claim flips status to 'published' in the same statement, so a
-- restart or a second gateway can never post an item twice.
CREATE TABLE IF NOT EXISTS discord_announcements (
  id                 TEXT PRIMARY KEY,
  kind               TEXT NOT NULL,
  title              TEXT NOT NULL,
  body               TEXT NOT NULL DEFAULT '',
  version            TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'approved',
  approved_at        INTEGER NOT NULL,
  published_at       INTEGER,
  discord_message_id TEXT,
  error              TEXT NOT NULL DEFAULT '',
  updated_at         INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS discord_announcements_status ON discord_announcements(status, approved_at);

-- Creator Asset Library administration. One row per catalog asset a staff
-- member has overridden. Absent row = the shipped catalog record is used, so
-- this table only ever holds deliberate staff changes (retire/restore, rename,
-- re-categorise, replacement thumbnail). Retired assets stay resolvable so
-- existing player rooms never break; they are only hidden from the browser.
CREATE TABLE IF NOT EXISTS asset_overrides (
  id           TEXT PRIMARY KEY,
  availability TEXT NOT NULL DEFAULT 'available'
                 CHECK (availability IN ('available','retired')),
  name         TEXT,
  category     TEXT,
  thumbnail    TEXT,
  updated_by   TEXT,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS asset_overrides_updated ON asset_overrides(updated_at DESC);

-- Meridian original asset library. The shipped catalog above stays code-owned;
-- these tables hold files the team uploads. One asset has immutable versions:
-- a published room pins an asset id + version, so a new version never rewrites
-- a published design. The files live in LOFTLIFE_DATA_DIR/meridian-assets.
CREATE TABLE IF NOT EXISTS meridian_asset_categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  custom     INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS meridian_assets (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  category        TEXT NOT NULL,
  tags_json       TEXT NOT NULL DEFAULT '[]',
  collection      TEXT NOT NULL DEFAULT '',
  description     TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'available'
                    CHECK (status IN ('available','archived')),
  current_version INTEGER NOT NULL DEFAULT 1,
  created_by      TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS meridian_assets_category ON meridian_assets(category, status);
CREATE INDEX IF NOT EXISTS meridian_assets_updated ON meridian_assets(updated_at DESC);

CREATE TABLE IF NOT EXISTS meridian_asset_versions (
  asset_id     TEXT NOT NULL REFERENCES meridian_assets(id) ON DELETE CASCADE,
  version      INTEGER NOT NULL,
  source_path  TEXT NOT NULL,
  model_path   TEXT NOT NULL,
  preview_path TEXT,
  bytes        INTEGER NOT NULL,
  sha256       TEXT NOT NULL,
  stats_json   TEXT NOT NULL DEFAULT '{}',
  created_by   TEXT,
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (asset_id, version)
);
CREATE INDEX IF NOT EXISTS meridian_asset_versions_sha ON meridian_asset_versions(sha256);
`);

/* ---------------------- profile and social identity ----------------------
 * AURA, PULSE, STREAKS, VERIFIED and ACHIEVEMENTS. Every score is written by
 * the server from observed events; there is no client-writable score column.
 * Mirrors migrations/0019_profile_social_identity.sql for Neon.
 */
db.exec(`
CREATE TABLE IF NOT EXISTS player_identity (
  user_id              TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  aura                 INTEGER NOT NULL DEFAULT 0 CHECK (aura >= 0),
  pulse                INTEGER NOT NULL DEFAULT 0 CHECK (pulse >= 0),
  connections_lifetime INTEGER NOT NULL DEFAULT 0 CHECK (connections_lifetime >= 0),
  best_streak_days     INTEGER NOT NULL DEFAULT 0 CHECK (best_streak_days >= 0),
  membership_tier      TEXT NOT NULL DEFAULT 'member'
                         CHECK (membership_tier IN ('member','city_creator','staff')),
  membership_since     INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS aura_events (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL,
  points          INTEGER NOT NULL CHECK (points > 0),
  ref             TEXT,
  day_key         TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS aura_events_user ON aura_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS aura_events_day ON aura_events(user_id, day_key);

CREATE TABLE IF NOT EXISTS pulse_events (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL,
  points          INTEGER NOT NULL CHECK (points > 0),
  ref             TEXT,
  day_key         TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pulse_events_user ON pulse_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS pulse_events_day ON pulse_events(user_id, day_key);

/* One row per unique player pair for ever; the lifetime total counts these. */
CREATE TABLE IF NOT EXISTS player_connections (
  user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peer_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  first_connected_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, peer_id)
);
CREATE INDEX IF NOT EXISTS player_connections_peer ON player_connections(peer_id);

CREATE TABLE IF NOT EXISTS streaks (
  id                  TEXT PRIMARY KEY,
  a                   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b                   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status              TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired')),
  started_at          INTEGER NOT NULL,
  last_interaction_at INTEGER NOT NULL,
  best_days           INTEGER NOT NULL DEFAULT 1 CHECK (best_days >= 1),
  updated_at          INTEGER NOT NULL,
  UNIQUE (a, b)
);
CREATE INDEX IF NOT EXISTS streaks_pair ON streaks(a, b);
CREATE INDEX IF NOT EXISTS streaks_status ON streaks(status, last_interaction_at);

CREATE TABLE IF NOT EXISTS achievement_awards (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  stage          INTEGER NOT NULL CHECK (stage >= 1),
  label          TEXT NOT NULL DEFAULT '',
  awarded_at     INTEGER NOT NULL,
  UNIQUE (user_id, achievement_id, stage)
);
CREATE INDEX IF NOT EXISTS achievement_awards_user ON achievement_awards(user_id, awarded_at DESC);

CREATE TABLE IF NOT EXISTS player_verifications (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'unverified'
                 CHECK (status IN ('unverified','pending','verified','rejected')),
  statement    TEXT NOT NULL DEFAULT '',
  requested_at INTEGER,
  reviewed_at  INTEGER,
  reviewed_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  note         TEXT NOT NULL DEFAULT '',
  updated_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS verification_events (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id   TEXT REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS verification_events_user ON verification_events(user_id, created_at DESC);
`);

// Official age status (Trust & Safety): the date of birth is private and only
// used to derive MINOR / 18+ / 21+ server-side. Older databases gain the
// columns in place; every existing account stays MINOR until reviewed.
const ageVerificationColumns = db
  .prepare('PRAGMA table_info(player_verifications)')
  .all()
  .map((row) => row.name);
if (!ageVerificationColumns.includes('date_of_birth')) {
  db.exec('ALTER TABLE player_verifications ADD COLUMN date_of_birth TEXT');
}
if (!ageVerificationColumns.includes('age_expires_at')) {
  db.exec('ALTER TABLE player_verifications ADD COLUMN age_expires_at INTEGER');
}
if (!ageVerificationColumns.includes('age_revoked_at')) {
  db.exec('ALTER TABLE player_verifications ADD COLUMN age_revoked_at INTEGER');
}
const ageWorldColumns = db
  .prepare('PRAGMA table_info(worlds)')
  .all()
  .map((row) => row.name);
if (!ageWorldColumns.includes('age_rating')) {
  db.exec("ALTER TABLE worlds ADD COLUMN age_rating TEXT NOT NULL DEFAULT 'all'");
}

// Databases created before voice preferences existed keep their rows; the
// column is added in place instead of requiring a rebuild.
const profileColumns = db
  .prepare('PRAGMA table_info(profiles)')
  .all()
  .map((row) => row.name);
if (!profileColumns.includes('voice_json')) {
  db.exec("ALTER TABLE profiles ADD COLUMN voice_json TEXT NOT NULL DEFAULT '{}'");
}
if (!profileColumns.includes('controls_json')) {
  db.exec("ALTER TABLE profiles ADD COLUMN controls_json TEXT NOT NULL DEFAULT '{}'");
}
if (!profileColumns.includes('controls_updated_at')) {
  db.exec('ALTER TABLE profiles ADD COLUMN controls_updated_at INTEGER NOT NULL DEFAULT 0');
}
if (!profileColumns.includes('hud_json')) {
  db.exec("ALTER TABLE profiles ADD COLUMN hud_json TEXT NOT NULL DEFAULT '{}'");
}
if (!profileColumns.includes('hud_updated_at')) {
  db.exec('ALTER TABLE profiles ADD COLUMN hud_updated_at INTEGER NOT NULL DEFAULT 0');
}

// Existing databases predate the city-building columns and the role set.
const worldColumns = db
  .prepare('PRAGMA table_info(worlds)')
  .all()
  .map((row) => row.name);
const WORLD_COLUMN_DEFAULTS = {
  status: "TEXT NOT NULL DEFAULT 'offline'",
  foundation: "TEXT NOT NULL DEFAULT 'TG-MapDefault'",
  layout_json: 'TEXT',
  published_layout_json: 'TEXT',
  settings_json: "TEXT NOT NULL DEFAULT '{}'",
  layout_version: 'INTEGER NOT NULL DEFAULT 0',
  published_version: 'INTEGER NOT NULL DEFAULT 0',
  redo_json: "TEXT NOT NULL DEFAULT '[]'",
  undo_json: "TEXT NOT NULL DEFAULT '[]'",
  is_official: 'INTEGER NOT NULL DEFAULT 0',
  media_json: "TEXT NOT NULL DEFAULT '{}'",
};
const suiteColumns = db
  .prepare('PRAGMA table_info(suites)')
  .all()
  .map((row) => row.name);
if (!suiteColumns.includes('media_json')) {
  db.exec("ALTER TABLE suites ADD COLUMN media_json TEXT NOT NULL DEFAULT '{}'");
}
// Room templates: the default arrangement a suite is furnished from, and the
// revision every accepted layout write increments (optimistic concurrency).
if (!suiteColumns.includes('suite_template_id')) {
  db.exec('ALTER TABLE suites ADD COLUMN suite_template_id TEXT');
}
if (!suiteColumns.includes('layout_revision')) {
  db.exec('ALTER TABLE suites ADD COLUMN layout_revision INTEGER NOT NULL DEFAULT 0');
}
for (const [column, definition] of Object.entries(WORLD_COLUMN_DEFAULTS)) {
  if (!worldColumns.includes(column)) {
    db.exec(`ALTER TABLE worlds ADD COLUMN ${column} ${definition}`);
  }
}

/* ------------------------------ MARKS migration ----------------------------
 * LoftLife used to carry several currencies (yuanzi, tongbao, cubits). MARKS
 * replaced all of them. This block upgrades an existing SQLite file in place:
 * it adds the MARKS balance, rebuilds the ledger so its currency CHECK accepts
 * MARKS (and its new status columns), and then moves every legacy balance into
 * MARKS once - each conversion is written to the append-only ledger under
 * reason 'currency.migrate', so no value appears from nowhere and nothing is
 * silently dropped. `schema_meta` guarantees the conversion runs exactly once.
 */
db.exec(`CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);

/* ------------------- two-currency revival upgrades ------------------------
 * An older SQLite file predates Yuanzi/Tongbao holding their own bank balances
 * and predates currency/timezone columns on the identity tables. These are
 * additive; nothing is dropped and no balance is rewritten except by the
 * audited 0015 reversal below.
 */
const bankColumns = db
  .prepare('PRAGMA table_info(bank_accounts)')
  .all()
  .map((row) => row.name);
if (!bankColumns.includes('yuanzi_balance')) {
  db.exec('ALTER TABLE bank_accounts ADD COLUMN yuanzi_balance INTEGER NOT NULL DEFAULT 0 CHECK (yuanzi_balance >= 0)');
}
if (!bankColumns.includes('tongbao_balance')) {
  db.exec('ALTER TABLE bank_accounts ADD COLUMN tongbao_balance INTEGER NOT NULL DEFAULT 0 CHECK (tongbao_balance >= 0)');
}

const bankPaymentSql =
  db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='bank_payments'").get()?.sql ?? '';
if (bankPaymentSql && !bankPaymentSql.includes("'tongbao'")) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN IMMEDIATE;
    DROP TRIGGER IF EXISTS bank_payment_no_update;
    DROP TRIGGER IF EXISTS bank_payment_no_delete;
    ALTER TABLE bank_payments RENAME TO bank_payments_legacy;
    CREATE TABLE bank_payments (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind            TEXT NOT NULL CHECK (kind IN ('deposit','withdrawal','payment')),
      method          TEXT NOT NULL CHECK (method IN ('wallet','card','cash')),
      amount          INTEGER NOT NULL CHECK (amount > 0),
      currency        TEXT NOT NULL DEFAULT 'yuanzi'
                        CHECK (currency IN ('yuanzi','tongbao','marks','cubits')),
      merchant        TEXT,
      ref             TEXT,
      atm_id          TEXT,
      idempotency_key TEXT NOT NULL UNIQUE,
      created_at      INTEGER NOT NULL
    );
    INSERT INTO bank_payments (id,user_id,kind,method,amount,currency,merchant,ref,atm_id,idempotency_key,created_at)
      SELECT id,user_id,kind,method,amount,currency,merchant,ref,atm_id,idempotency_key,created_at
      FROM bank_payments_legacy;
    DROP TABLE bank_payments_legacy;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

const promoGrantSql =
  db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='promo_grants'").get()?.sql ?? '';
if (promoGrantSql && !promoGrantSql.includes('currency')) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN IMMEDIATE;
    ALTER TABLE promo_grants RENAME TO promo_grants_legacy;
    CREATE TABLE promo_grants (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
      kind        TEXT NOT NULL CHECK (kind IN ('currency','item','marks')),
      catalog_id  TEXT,
      item_kind   TEXT,
      qty         INTEGER NOT NULL DEFAULT 1,
      currency    TEXT,
      amount      INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
      marks       INTEGER NOT NULL DEFAULT 0,
      reason      TEXT NOT NULL,
      created_at  INTEGER NOT NULL
    );
    INSERT INTO promo_grants (id,user_id,actor_id,kind,catalog_id,item_kind,qty,marks,reason,created_at)
      SELECT id,user_id,actor_id,kind,catalog_id,item_kind,qty,marks,reason,created_at
      FROM promo_grants_legacy;
    DROP TABLE promo_grants_legacy;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

const walletColumns = db
  .prepare('PRAGMA table_info(wallets)')
  .all()
  .map((row) => row.name);
if (!walletColumns.includes('marks')) {
  db.exec('ALTER TABLE wallets ADD COLUMN marks INTEGER NOT NULL DEFAULT 0 CHECK (marks >= 0)');
}
if (!walletColumns.includes('cash')) {
  db.exec('ALTER TABLE wallets ADD COLUMN cash INTEGER NOT NULL DEFAULT 0 CHECK (cash >= 0)');
}
if (!walletColumns.includes('yuanzi')) {
  db.exec('ALTER TABLE wallets ADD COLUMN yuanzi INTEGER NOT NULL DEFAULT 0 CHECK (yuanzi >= 0)');
}
if (!walletColumns.includes('tongbao')) {
  db.exec('ALTER TABLE wallets ADD COLUMN tongbao INTEGER NOT NULL DEFAULT 0 CHECK (tongbao >= 0)');
}
if (!walletColumns.includes('cubits')) {
  db.exec('ALTER TABLE wallets ADD COLUMN cubits INTEGER NOT NULL DEFAULT 0 CHECK (cubits >= 0)');
}

const ledgerSql =
  db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='ledger'").get()?.sql ?? '';
if (!ledgerSql.includes("'marks'")) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    DROP TRIGGER IF EXISTS ledger_no_update;
    DROP TRIGGER IF EXISTS ledger_no_delete;
    BEGIN IMMEDIATE;
    ALTER TABLE ledger RENAME TO ledger_legacy;
    CREATE TABLE ledger (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      currency        TEXT NOT NULL
                        CHECK (currency IN ('marks','cash','yuanzi','tongbao','cubits')),
      account         TEXT NOT NULL DEFAULT 'wallet' CHECK (account IN ('wallet','bank','cash')),
      delta           INTEGER NOT NULL,
      balance_after   INTEGER NOT NULL,
      reason          TEXT NOT NULL,
      ref             TEXT,
      idempotency_key TEXT,
      status          TEXT NOT NULL DEFAULT 'completed'
                        CHECK (status IN ('completed','failed','refunded')),
      failure_code    TEXT,
      created_at      INTEGER NOT NULL
    );
    INSERT INTO ledger (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, created_at)
      SELECT id, user_id, currency, 'wallet', delta, balance_after, reason, ref, idempotency_key, 'completed', created_at
      FROM ledger_legacy;
    DROP TABLE ledger_legacy;
    DROP INDEX IF EXISTS ledger_user;
    DROP INDEX IF EXISTS ledger_idem;
    CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS ledger_idem
      ON ledger(idempotency_key) WHERE idempotency_key IS NOT NULL;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

// Ownership metadata and outfit rename timestamps are additive columns.
const inventoryColumns = db
  .prepare('PRAGMA table_info(inventory)')
  .all()
  .map((row) => row.name);
for (const [column, definition] of Object.entries({
  variant: 'TEXT',
  price_paid: 'INTEGER',
  currency: 'TEXT',
  ledger_id: 'TEXT',
})) {
  if (!inventoryColumns.includes(column)) {
    db.exec(`ALTER TABLE inventory ADD COLUMN ${column} ${definition}`);
  }
}
const outfitColumns = db
  .prepare('PRAGMA table_info(outfits)')
  .all()
  .map((row) => row.name);
if (!outfitColumns.includes('updated_at')) {
  db.exec('ALTER TABLE outfits ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0');
}

// Convert pre-MARKS balances exactly once, keeping an audit row per legacy
// currency. The converted account's spending power is preserved 1:1.
const marksMigrated = db
  .prepare("SELECT value FROM schema_meta WHERE key = 'marks_migration'")
  .get();
if (!marksMigrated) {
  const legacy = db
    .prepare('SELECT user_id, yuanzi, tongbao, cubits FROM wallets')
    .all();
  if (legacy.length > 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const insert = db.prepare(
        `INSERT INTO ledger (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, created_at)
         VALUES (?, ?, 'marks', 'wallet', ?, ?, 'currency_migrate', ?, ?, 'completed', ?)`
      );
      const update = db.prepare('UPDATE wallets SET marks = marks + ?, yuanzi = 0, tongbao = 0, cubits = 0 WHERE user_id = ?');
      const at = Date.now();
      let seq = 0;
      for (const row of legacy) {
        const parts = [
          ['yuanzi', Number(row.yuanzi ?? 0)],
          ['tongbao', Number(row.tongbao ?? 0)],
          ['cubits', Number(row.cubits ?? 0)],
        ].filter(([, amount]) => amount > 0);
        if (parts.length === 0) continue;
        let running = 0;
        for (const [currency, amount] of parts) {
          running += amount;
          seq += 1;
          insert.run(
            `led_migrate_${at.toString(36)}_${seq}`,
            row.user_id,
            amount,
            running,
            currency,
            `migrate:${row.user_id}:${currency}`,
            at
          );
        }
        update.run(running, row.user_id);
      }
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Reported by the original error.
      }
      throw error;
    }
  }
  db.prepare("INSERT INTO schema_meta (key, value) VALUES ('marks_migration', ?)")
    .run(String(Date.now()));
}

/* ------------------------ two-currency revival (0018) ---------------------
 * MARKS is retired. Migration 0015 folded every pre-MARKS balance into MARKS
 * 1:1 and recorded one ledger row per original currency. This block reverses
 * exactly those recorded conversions at the same 1:1 factor, capped by the
 * MARKS the account still holds, so no value is created and a player who has
 * already spent the converted money receives nothing twice. Every restored
 * amount is an append-only 'currency_restore' ledger row. Cubit amounts stay
 * frozen in MARKS pending a product decision (docs/ECONOMY.md). Runs once.
 */
const currencyRevival = db
  .prepare("SELECT value FROM schema_meta WHERE key = 'currency_revival'")
  .get();
if (!currencyRevival) {
  const migrationRows = db
    .prepare(
      `SELECT user_id, ref AS currency, SUM(delta) AS amount
       FROM ledger
       WHERE reason = 'currency_migrate' AND status = 'completed'
         AND ref IN ('yuanzi','tongbao') AND delta > 0
       GROUP BY user_id, ref
       ORDER BY user_id, CASE ref WHEN 'yuanzi' THEN 1 ELSE 2 END`
    )
    .all();
  if (migrationRows.length > 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const walletOf = db.prepare('SELECT yuanzi, tongbao, marks FROM wallets WHERE user_id = ?');
      const insert = db.prepare(
        `INSERT INTO ledger (id, user_id, currency, account, delta, balance_after, reason, ref, idempotency_key, status, created_at)
         VALUES (?, ?, ?, 'wallet', ?, ?, 'currency_restore', ?, ?, 'completed', ?)`
      );
      const bump = db.prepare(
        `UPDATE wallets SET yuanzi = yuanzi + ?, tongbao = tongbao + ?, marks = marks - ? WHERE user_id = ?`
      );
      const at = Date.now();
      let currentUser = null;
      let wallet = null;
      let restoredYuanzi = 0;
      let restoredTongbao = 0;
      const flush = () => {
        if (!currentUser || restoredYuanzi + restoredTongbao === 0) return;
        bump.run(restoredYuanzi, restoredTongbao, restoredYuanzi + restoredTongbao, currentUser);
      };
      for (const row of migrationRows) {
        if (row.user_id !== currentUser) {
          flush();
          currentUser = row.user_id;
          wallet = walletOf.get(currentUser);
          restoredYuanzi = 0;
          restoredTongbao = 0;
        }
        if (!wallet) continue;
        const available = Number(wallet.marks ?? 0) - restoredYuanzi - restoredTongbao;
        const restore = Math.max(0, Math.min(Number(row.amount ?? 0), available));
        if (restore <= 0) continue;
        const balanceAfter =
          row.currency === 'yuanzi'
            ? Number(wallet.yuanzi ?? 0) + restoredYuanzi + restore
            : Number(wallet.tongbao ?? 0) + restoredTongbao + restore;
        const key = `restore:${row.user_id}:${row.currency}`;
        if (!db.prepare('SELECT 1 AS hit FROM ledger WHERE idempotency_key = ?').get(key)) {
          insert.run(
            `led_restore_${newId('r')}`,
            row.user_id,
            row.currency,
            restore,
            balanceAfter,
            row.currency,
            key,
            at
          );
          if (row.currency === 'yuanzi') restoredYuanzi += restore;
          else restoredTongbao += restore;
        }
      }
      flush();
      db.exec('COMMIT');
    } catch (error) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Reported by the original error.
      }
      throw error;
    }
  }
  db.prepare("INSERT INTO schema_meta (key, value) VALUES ('currency_revival', ?)")
    .run(String(Date.now()));
}

// Financial history is append-only. Corrections must be new compensating
// entries, never edits or deletes of past balances.
db.exec(`
  CREATE TRIGGER IF NOT EXISTS ledger_no_update
    BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS ledger_no_delete
    BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'ledger is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS bank_payment_no_update
    BEFORE UPDATE ON bank_payments BEGIN SELECT RAISE(ABORT, 'bank payments are append-only'); END;
  CREATE TRIGGER IF NOT EXISTS bank_payment_no_delete
    BEFORE DELETE ON bank_payments BEGIN SELECT RAISE(ABORT, 'bank payments are append-only'); END;
  CREATE TRIGGER IF NOT EXISTS audit_no_update
    BEFORE UPDATE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
  CREATE TRIGGER IF NOT EXISTS audit_no_delete
    BEFORE DELETE ON audit_log BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
`);

// Older SQLite files only allow the legacy 'editor' role. Rebuild the table
// with the current role set while preserving assignments.
const collaboratorSql = db
  .prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='world_collaborators'")
  .get()?.sql ?? '';
if (/role\s+TEXT[^,]*CHECK\s*\(\s*role\s+IN\s*\(\s*'editor'\s*\)/i.test(collaboratorSql)) {
  db.exec(`
    PRAGMA foreign_keys = OFF;
    BEGIN IMMEDIATE;
    ALTER TABLE world_collaborators RENAME TO world_collaborators_legacy;
    CREATE TABLE world_collaborators (
      world_id  TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
      user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role      TEXT NOT NULL DEFAULT 'builder'
                CHECK (role IN ('co_owner','moderator','builder','member')),
      created_at INTEGER NOT NULL,
      PRIMARY KEY (world_id, user_id)
    );
    INSERT INTO world_collaborators (world_id, user_id, role, created_at)
      SELECT world_id, user_id, CASE WHEN role='editor' THEN 'builder' ELSE role END, created_at
      FROM world_collaborators_legacy;
    DROP TABLE world_collaborators_legacy;
    COMMIT;
    PRAGMA foreign_keys = ON;
  `);
}

/** Run `fn` inside an IMMEDIATE transaction; rolls back on any throw. */
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Rollback failure is reported by the original error below.
    }
    throw error;
  }
}

let counter = 0;
/** Short, sortable, collision-resistant identifier. */
export function newId(prefix = 'id') {
  counter = (counter + 1) % 0xffff;
  const time = Date.now().toString(36);
  const rand = crypto.randomBytes(5).toString('hex');
  return `${prefix}_${time}${counter.toString(36)}${rand}`;
}

export function now() {
  return Date.now();
}

export function audit(actorId, action, detail = '') {
  db.prepare(
    'INSERT INTO audit_log (id, actor_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(newId('aud'), actorId ?? null, action, detail, now());
}

export function closeDb() {
  try {
    db.close();
  } catch {
    // Already closed.
  }
}
