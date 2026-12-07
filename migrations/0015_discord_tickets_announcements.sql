-- Discord support tickets and the announcement outbox.
--
-- Tickets are private support conversations. The conversation itself lives in a
-- private Discord thread; this table stores only the record: who opened it, the
-- category, status, assignee, the thread/channel ids and a short transcript
-- summary. Staff notes are separate, append-only rows. No message body of a
-- ticket is ever exposed on a public channel, and no secret is stored here.
--
-- Announcements are an outbox: the platform writes a row only for work that is
-- completed, verified and approved for public communication. The gateway claims
-- approved rows atomically, so two gateway instances can never post the same
-- announcement twice, and a restart never re-posts one that already went out.
CREATE TABLE IF NOT EXISTS ll_discord_tickets (
  id                  TEXT PRIMARY KEY,
  user_id             TEXT REFERENCES ll_accounts(id) ON DELETE SET NULL,
  discord_user_id     TEXT NOT NULL,
  category            TEXT NOT NULL,
  subject             TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'open',
  assignee_discord_id TEXT,
  thread_id           TEXT NOT NULL DEFAULT '',
  channel_id          TEXT NOT NULL DEFAULT '',
  transcript          TEXT NOT NULL DEFAULT '',
  opened_at           BIGINT NOT NULL,
  updated_at          BIGINT NOT NULL,
  closed_at           BIGINT
);
CREATE INDEX IF NOT EXISTS ll_discord_tickets_user ON ll_discord_tickets(discord_user_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS ll_discord_tickets_status ON ll_discord_tickets(status, updated_at DESC);

CREATE TABLE IF NOT EXISTS ll_discord_ticket_notes (
  id                 TEXT PRIMARY KEY,
  ticket_id          TEXT NOT NULL REFERENCES ll_discord_tickets(id) ON DELETE CASCADE,
  author_discord_id  TEXT NOT NULL,
  body               TEXT NOT NULL,
  created_at         BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_discord_ticket_notes_ticket ON ll_discord_ticket_notes(ticket_id, created_at);

CREATE TABLE IF NOT EXISTS ll_discord_announcements (
  id                 TEXT PRIMARY KEY,
  kind               TEXT NOT NULL,
  title              TEXT NOT NULL,
  body               TEXT NOT NULL DEFAULT '',
  version            TEXT NOT NULL DEFAULT '',
  status             TEXT NOT NULL DEFAULT 'approved',
  approved_at        BIGINT NOT NULL,
  published_at       BIGINT,
  discord_message_id TEXT,
  error              TEXT NOT NULL DEFAULT '',
  updated_at         BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS ll_discord_announcements_status ON ll_discord_announcements(status, approved_at);

INSERT INTO ll_schema_migrations(version) VALUES ('0015_discord_tickets_announcements') ON CONFLICT (version) DO NOTHING;
