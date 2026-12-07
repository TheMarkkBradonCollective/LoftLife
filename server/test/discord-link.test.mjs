/**
 * Discord account-linking integration tests against a real HTTP server and a
 * real SQLite database in a temp directory. Verifies one-to-one linking,
 * single-use codes, service signatures and unlink behaviour.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { hmacHex } from '../../shared/discord-link.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-discord-test-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';
const SERVICE_SECRET = 'test-discord-service-secret-0123456789abcdef';
process.env.DISCORD_SERVICE_SECRET = SERVICE_SECRET;

let startServer;
let closeDb;
let server;
let base;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  base = `http://127.0.0.1:${started.port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb?.();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter += 1)}`;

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

async function newAccount() {
  const handle = `d${uniq()}`;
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

async function service(method, route, body) {
  const raw = body === undefined ? '' : JSON.stringify(body);
  const timestamp = String(Date.now());
  const signed = raw || `${method} ${route}`;
  const signature = await hmacHex(SERVICE_SECRET, `${timestamp}.${signed}`);
  return api(method, route, {
    body: raw ? body : undefined,
    headers: {
      'x-loftlife-timestamp': timestamp,
      'x-loftlife-signature': signature,
    },
  });
}

const discordId = () => `9${String(Date.now()).slice(-14)}${Math.floor(Math.random() * 90 + 10)}`;

test('link code requires a signed-in LoftLife account', async () => {
  const res = await api('POST', '/api/discord/link/code');
  assert.equal(res.status, 401);
});

test('the full link, lookup, duplicate-prevention and unlink flow', async () => {
  // The first account on a fresh database is the platform administrator; use
  // it as a seed so the accounts under test are ordinary players.
  await newAccount();
  const alice = await newAccount();
  const discord = discordId();

  const codeRes = await api('POST', '/api/discord/link/code', { token: alice.token });
  assert.equal(codeRes.status, 201, JSON.stringify(codeRes.json));
  assert.match(codeRes.json.code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.ok(codeRes.json.expiresAt > Date.now());
  assert.match(codeRes.json.instructions, /\/link code:/);

  const immediate = await api('POST', '/api/discord/link/code', { token: alice.token });
  assert.equal(immediate.status, 429, 'a second code needs a short cooldown');

  const verified = await service('POST', '/api/discord/service/verify', {
    code: codeRes.json.code,
    discordUserId: discord,
    discordUsername: 'alice#0001',
  });
  assert.equal(verified.status, 200, JSON.stringify(verified.json));
  assert.equal(verified.json.linked, true);
  assert.equal(verified.json.handle, alice.handle);
  assert.equal(verified.json.discordUserId, discord);
  assert.equal(verified.json.staffRole, null);
  assert.equal(verified.json.player, true, 'an active linked account is a player');
  assert.equal(verified.json.cityCreator, false, 'no live city yet');
  assert.equal(verified.json.seniorModerator, false, 'ordinary account');

  const status = await api('GET', '/api/discord/status', { token: alice.token });
  assert.equal(status.status, 200);
  assert.equal(status.json.linked, true);
  assert.equal(status.json.discordUserId, discord);

  const lookup = await service('GET', `/api/discord/service/lookup?discordUserId=${discord}`);
  assert.equal(lookup.status, 200);
  assert.equal(lookup.json.linked, true);
  assert.equal(lookup.json.handle, alice.handle);

  // The same code cannot be redeemed twice.
  const replay = await service('POST', '/api/discord/service/verify', {
    code: codeRes.json.code,
    discordUserId: discordId(),
    discordUsername: 'someone#0002',
  });
  assert.equal(replay.status, 404);

  // A Discord account cannot be linked to a second LoftLife account.
  const bob = await newAccount();
  const bobCode = await api('POST', '/api/discord/link/code', { token: bob.token });
  assert.equal(bobCode.status, 201);
  const stolen = await service('POST', '/api/discord/service/verify', {
    code: bobCode.json.code,
    discordUserId: discord,
    discordUsername: 'bob#0003',
  });
  assert.equal(stolen.status, 409, JSON.stringify(stolen.json));
  assert.equal(stolen.json.code, 'conflict');

  const unlinked = await service('POST', '/api/discord/service/unlink', { discordUserId: discord });
  assert.equal(unlinked.status, 200);
  assert.equal(unlinked.json.unlinked, true);

  const afterStatus = await api('GET', '/api/discord/status', { token: alice.token });
  assert.equal(afterStatus.json.linked, false);

  const orphan = await service('GET', `/api/discord/service/lookup?discordUserId=${discord}`);
  assert.equal(orphan.json.linked, false);
});

test('an invalid code and a forged signature are rejected', async () => {
  const bad = await service('POST', '/api/discord/service/verify', {
    code: 'ZZZZ-ZZZZ',
    discordUserId: discordId(),
    discordUsername: 'nobody',
  });
  assert.equal(bad.status, 404);
  assert.equal(bad.json.code, 'invalid_code');

  const forged = await api('POST', '/api/discord/service/verify', {
    body: { code: 'ABCD-2345', discordUserId: discordId() },
    headers: {
      'x-loftlife-timestamp': String(Date.now()),
      'x-loftlife-signature': 'f'.repeat(64),
    },
  });
  assert.equal(forged.status, 401);

  const noSignature = await api('POST', '/api/discord/service/verify', {
    body: { code: 'ABCD-2345', discordUserId: discordId() },
  });
  assert.equal(noSignature.status, 401);
});

test('a suspended account cannot be linked', async () => {
  const carol = await newAccount();
  const codeRes = await api('POST', '/api/discord/link/code', { token: carol.token });
  assert.equal(codeRes.status, 201);

  const { db } = await import('../db.mjs');
  db.prepare('UPDATE users SET suspended_until = ? WHERE handle = ?').run(
    Date.now() + 60 * 60 * 1000,
    carol.handle
  );

  const verified = await service('POST', '/api/discord/service/verify', {
    code: codeRes.json.code,
    discordUserId: discordId(),
    discordUsername: 'carol#0004',
  });
  assert.equal(verified.status, 403);
  assert.equal(verified.json.code, 'suspended');
});

test('backend facts drive player and City Creator, not Discord roles', async () => {
  const erin = await newAccount();
  const codeRes = await api('POST', '/api/discord/link/code', { token: erin.token });
  const discord = discordId();
  const verified = await service('POST', '/api/discord/service/verify', {
    code: codeRes.json.code,
    discordUserId: discord,
    discordUsername: 'erin#0006',
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.json.player, true);
  assert.equal(verified.json.cityCreator, false);

  const { db } = await import('../db.mjs');
  const user = db.prepare('SELECT id FROM users WHERE handle = ?').get(erin.handle);
  const at = Date.now();
  db.prepare(
    'INSERT INTO worlds (id, owner_id, name, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(`w_${at}`, user.id, 'Erin City', 'live', at, at);

  const lookup = await service('GET', `/api/discord/service/lookup?discordUserId=${discord}`);
  assert.equal(lookup.status, 200);
  assert.equal(lookup.json.cityCreator, true, 'approved city ownership authorizes the role');

  // A suspended account stops being a player, without any Discord change.
  db.prepare('UPDATE users SET suspended_until = ? WHERE id = ?').run(at + 60_000, user.id);
  const suspended = await service('GET', `/api/discord/service/lookup?discordUserId=${discord}`);
  assert.equal(suspended.json.player, false);
});

test('role sync audit is signed, append-only and bounded', async () => {
  const frank = await newAccount();
  const codeRes = await api('POST', '/api/discord/link/code', { token: frank.token });
  const discord = discordId();
  const verified = await service('POST', '/api/discord/service/verify', {
    code: codeRes.json.code,
    discordUserId: discord,
    discordUsername: 'frank#0007',
  });
  assert.equal(verified.status, 200);

  const events = Array.from({ length: 30 }, (_, index) => ({
    action: 'role.granted',
    detail: `Role ${index}`,
  }));
  events.push({ action: 'x'.repeat(200), detail: 'd'.repeat(900) });

  const unsigned = await api('POST', '/api/discord/service/audit', {
    body: { discordUserId: discord, events },
  });
  assert.equal(unsigned.status, 401, 'audit requires the service signature');

  const recorded = await service('POST', '/api/discord/service/audit', {
    discordUserId: discord,
    events,
  });
  assert.equal(recorded.status, 200, JSON.stringify(recorded.json));
  assert.equal(recorded.json.recorded, 25, 'events are capped');

  const { db } = await import('../db.mjs');
  const rows = db
    .prepare('SELECT user_id, action, detail FROM discord_role_sync_audit WHERE discord_user_id = ?')
    .all(discord);
  assert.equal(rows.length, 25);
  assert.ok(rows.every((row) => row.user_id), 'audit joins the linked account');
  assert.ok(rows.every((row) => row.detail.length <= 400));

  const invalid = await service('POST', '/api/discord/service/audit', {
    discordUserId: 'not-a-snowflake',
    events,
  });
  assert.equal(invalid.status, 400);
});

test('a player can unlink themselves without the bot', async () => {
  const dave = await newAccount();
  const codeRes = await api('POST', '/api/discord/link/code', { token: dave.token });
  const discord = discordId();
  const verified = await service('POST', '/api/discord/service/verify', {
    code: codeRes.json.code,
    discordUserId: discord,
    discordUsername: 'dave#0005',
  });
  assert.equal(verified.status, 200);

  const unlink = await api('DELETE', '/api/discord/link', { token: dave.token });
  assert.equal(unlink.status, 200);
  assert.equal(unlink.json.unlinked, true);
  assert.equal(unlink.json.discordUserId, discord);
});
