/**
 * Discord support-ticket and announcement-outbox integration tests.
 *
 * Runs against a real HTTP server and a real SQLite database in a temp
 * directory, signing service requests exactly as the Discord gateway does.
 * Verifies the properties the gateway relies on: signatures, ticket scoping,
 * status transitions, notes, and a claim that can never return the same
 * announcement twice or leak a draft.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { hmacHex } from '../../shared/discord-link.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-discord-tickets-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';
const SERVICE_SECRET = 'test-discord-service-secret-0123456789abcdef';
process.env.DISCORD_SERVICE_SECRET = SERVICE_SECRET;

let server;
let base;

before(async () => {
  const { startServer } = await import('../index.mjs');
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  try {
    const { closeDb } = await import('../db.mjs');
    closeDb?.();
  } catch {
    // The server may never have started; nothing to close.
  }
  fs.rmSync(dataDir, { recursive: true, force: true });
});

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter += 1)}`;
const discordId = () => `9${String(Date.now()).slice(-14)}${Math.floor(Math.random() * 90 + 10)}`;
const ticketId = () => `LT-${uniq().slice(-8).toUpperCase()}`;

async function api(method, route, { token, body, headers = {} } = {}) {
  const raw = body === undefined ? undefined : JSON.stringify(body);
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      ...(raw ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw,
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

async function service(method, route, body) {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const timestamp = String(Date.now());
  const signature = await hmacHex(SERVICE_SECRET, `${timestamp}.${raw || `${method} ${route}`}`);
  return api(method, route, {
    body: raw ? body : undefined,
    headers: {
      'x-loftlife-timestamp': timestamp,
      'x-loftlife-signature': signature,
    },
  });
}

async function newAccount() {
  const handle = `t${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: {
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return { handle, token: res.json.token };
}

/** Create an account, link it to a fresh Discord id, return both. */
async function linkedPlayer() {
  const account = await newAccount();
  const codeRes = await api('POST', '/api/discord/link/code', { token: account.token });
  assert.equal(codeRes.status, 201, JSON.stringify(codeRes.json));
  const discord = discordId();
  const verified = await service('POST', '/api/discord/service/verify', {
    code: codeRes.json.code,
    discordUserId: discord,
    discordUsername: `${account.handle}#0001`,
  });
  assert.equal(verified.status, 200, JSON.stringify(verified.json));
  return { ...account, discord };
}

test('ticket routes require the service signature', async () => {
  const unsigned = await api('POST', '/api/discord/service/tickets', {
    body: { ticket: { id: ticketId(), discordUserId: discordId(), category: 'account' } },
  });
  assert.equal(unsigned.status, 401);

  const forged = await api('POST', '/api/discord/service/tickets', {
    body: { ticket: { id: ticketId(), discordUserId: discordId(), category: 'account' } },
    headers: {
      'x-loftlife-timestamp': String(Date.now()),
      'x-loftlife-signature': 'f'.repeat(64),
    },
  });
  assert.equal(forged.status, 401);

  const list = await api('GET', '/api/discord/service/tickets');
  assert.equal(list.status, 401, 'reading tickets is service-only too');
});

test('a ticket round-trips, is scoped to its linked player and records notes', async () => {
  const alice = await linkedPlayer();
  const other = await linkedPlayer();
  const id = ticketId();

  const created = await service('POST', '/api/discord/service/tickets', {
    ticket: {
      id,
      discordUserId: alice.discord,
      category: 'account',
      subject: 'Cannot sign in',
      threadId: '1234567890123456789',
      channelId: '1234567890123456789',
    },
    // A client-supplied user id must be ignored in favour of the link table.
    userId: '00000000-0000-0000-0000-000000000000',
  });
  assert.equal(created.status, 200, JSON.stringify(created.json));
  assert.equal(created.json.ticket.id, id);
  assert.equal(created.json.ticket.status, 'open');
  assert.equal(created.json.ticket.category, 'account');
  assert.ok(created.json.ticket.userId, 'the ticket joins the linked account');
  assert.notEqual(created.json.ticket.userId, '00000000-0000-0000-0000-000000000000');

  const mine = await service('GET', `/api/discord/service/tickets?discordUserId=${alice.discord}`);
  assert.equal(mine.status, 200);
  assert.deepEqual(mine.json.tickets.map((ticket) => ticket.id), [id]);

  const theirs = await service('GET', `/api/discord/service/tickets?discordUserId=${other.discord}`);
  assert.deepEqual(theirs.json.tickets, [], 'a player never sees another player’s tickets');

  const staffQueue = await service('GET', '/api/discord/service/tickets');
  assert.equal(staffQueue.status, 200);
  assert.ok(staffQueue.json.tickets.some((ticket) => ticket.id === id));

  const note = await service('POST', '/api/discord/service/tickets/note', {
    ticketId: id,
    authorDiscordId: other.discord,
    body: 'Verified the account by email.',
  });
  assert.equal(note.status, 200, JSON.stringify(note.json));
  assert.equal(note.json.note.ticketId, id);
  assert.match(note.json.note.body, /Verified the account/);

  const empty = await service('POST', '/api/discord/service/tickets/note', {
    ticketId: id,
    authorDiscordId: other.discord,
    body: '   ',
  });
  assert.equal(empty.status, 400);

  const unknown = await service('POST', '/api/discord/service/tickets/note', {
    ticketId: 'LT-NOPE1234',
    authorDiscordId: other.discord,
    body: 'Note for a ticket that does not exist.',
  });
  assert.equal(unknown.status, 404);

  const { db } = await import('../db.mjs');
  const rows = db.prepare('SELECT body, author_discord_id FROM discord_ticket_notes WHERE ticket_id = ?').all(id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].author_discord_id, other.discord);
});

test('assign, close and reopen move a ticket through its lifecycle', async () => {
  const player = await linkedPlayer();
  const id = ticketId();
  await service('POST', '/api/discord/service/tickets', {
    ticket: { id, discordUserId: player.discord, category: 'technical', subject: 'Crash on spawn' },
  });

  const assigned = await service('POST', '/api/discord/service/tickets/assign', {
    ticketId: id,
    assigneeDiscordId: discordId(),
  });
  assert.equal(assigned.status, 200, JSON.stringify(assigned.json));
  assert.equal(assigned.json.ticket.status, 'assigned');
  assert.match(assigned.json.ticket.assigneeDiscordId, /^\d{15,25}$/);

  const closed = await service('POST', '/api/discord/service/tickets/close', {
    ticketId: id,
    closedByDiscordId: player.discord,
    transcript: 'Player reported a spawn crash; fixed in the next build.',
  });
  assert.equal(closed.status, 200, JSON.stringify(closed.json));
  assert.equal(closed.json.ticket.status, 'closed');
  assert.ok(closed.json.ticket.closedAt > 0);
  assert.match(closed.json.ticket.transcript, /spawn crash/);

  const reopened = await service('POST', '/api/discord/service/tickets/reopen', { ticketId: id });
  assert.equal(reopened.status, 200);
  assert.equal(reopened.json.ticket.status, 'open');
  assert.equal(reopened.json.ticket.closedAt, null);

  const filter = await service('GET', '/api/discord/service/tickets?status=closed');
  assert.equal(filter.status, 200);
  assert.ok(!filter.json.tickets.some((ticket) => ticket.id === id), 'reopened tickets leave the closed queue');

  const invalidStatus = await service('POST', '/api/discord/service/tickets', {
    ticket: { id: ticketId(), discordUserId: player.discord, category: 'account', status: 'deleted' },
  });
  assert.equal(invalidStatus.status, 400);

  const missing = await service('POST', '/api/discord/service/tickets/close', { ticketId: 'LT-MISSING1' });
  assert.equal(missing.status, 404);
});

test('announcements are claimed once, never drafted, and failures are recorded', async () => {
  const { db } = await import('../db.mjs');
  const at = Date.now();
  db.prepare(
    `INSERT INTO discord_announcements (id,kind,title,body,version,status,approved_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run('ann-approved', 'feature', 'Rooftop pool opened', 'Verified in build 42.', '42', 'approved', at, at);
  db.prepare(
    `INSERT INTO discord_announcements (id,kind,title,body,version,status,approved_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run('ann-draft', 'feature', 'Unreleased experiment', 'Not approved.', '43', 'draft', at, at);

  const first = await service('POST', '/api/discord/service/announcements/claim', { limit: 10 });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.deepEqual(first.json.items.map((item) => item.id), ['ann-approved']);
  assert.ok(!first.json.items.some((item) => item.id === 'ann-draft'), 'a draft is never claimable');

  const second = await service('POST', '/api/discord/service/announcements/claim', { limit: 10 });
  assert.equal(second.status, 200);
  assert.deepEqual(second.json.items, [], 'a claimed announcement cannot be claimed twice');

  const recorded = await service('POST', '/api/discord/service/announcements/result', {
    id: 'ann-approved',
    ok: true,
    messageId: '1234567890123456789',
  });
  assert.equal(recorded.status, 200);
  const row = db.prepare('SELECT status, discord_message_id FROM discord_announcements WHERE id = ?').get('ann-approved');
  assert.equal(row.status, 'published');
  assert.equal(row.discord_message_id, '1234567890123456789');

  const failed = await service('POST', '/api/discord/service/announcements/result', {
    id: 'ann-draft',
    ok: false,
    error: 'x'.repeat(600),
  });
  assert.equal(failed.status, 200);
  const draftRow = db.prepare('SELECT status, error FROM discord_announcements WHERE id = ?').get('ann-draft');
  assert.equal(draftRow.status, 'failed');
  assert.ok(draftRow.error.length <= 300);

  const list = await service('GET', '/api/discord/service/announcements?status=published');
  assert.equal(list.status, 200);
  assert.ok(list.json.announcements.some((item) => item.id === 'ann-approved'));
  assert.ok(!list.json.announcements.some((item) => item.id === 'ann-draft'));
});

test('role-sync records an audit trail joined to the linked account', async () => {
  const player = await linkedPlayer();
  const unsigned = await api('POST', '/api/discord/service/role-sync', {
    body: { discordUserId: player.discord, events: [{ action: 'role.granted', detail: 'LoftLife | Member' }] },
  });
  assert.equal(unsigned.status, 401);

  const recorded = await service('POST', '/api/discord/service/role-sync', {
    discordUserId: player.discord,
    events: [
      { action: 'role.granted', detail: 'LoftLife | Member' },
      { action: 'role.granted', detail: 'LoftLife | Moderator' },
    ],
  });
  assert.equal(recorded.status, 200, JSON.stringify(recorded.json));
  assert.equal(recorded.json.recorded, 2);

  const { db } = await import('../db.mjs');
  const rows = db
    .prepare('SELECT user_id, action FROM discord_role_sync_audit WHERE discord_user_id = ?')
    .all(player.discord);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((row) => row.user_id), 'audit events join the account');
});
