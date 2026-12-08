/**
 * TheCity under development: access policy, gateway enforcement and audit.
 *
 * LoftLife is hotel-first for now. The city stays built, but only staff, beta
 * testers and an explicit allowlist may enter it, and the gateway — not the
 * client — decides. These tests run with the shipping default (restricted).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import WebSocket from 'ws';
import {
  canEnterMainWorld,
  isCityTravelDestination,
  MAIN_WORLD_NOTICE,
  worldAccessDeniedMessage,
  worldAccessPayload,
} from '../../shared/world-access.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-world-access-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';
delete process.env.LOFTLIFE_WORLD_ACCESS;
delete process.env.LOFTLIFE_BETA_TESTERS;

let startServer;
let closeDb;
let db;
let server;
let base;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb } = await import('../db.mjs'));
  db = (await import('../db.mjs')).db;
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

async function api(method, route, { token, body } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

async function newAccount() {
  const handle = `wa${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: {
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return { handle, token: res.json.token, user: res.json.user };
}

async function newGuest(displayName) {
  const res = await api('POST', '/api/guest/session', { body: { displayName } });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json;
}

function makeClient(port) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const queue = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    const index = waiters.findIndex((waiter) => waiter.pred(msg));
    if (index >= 0) {
      const [waiter] = waiters.splice(index, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(msg);
    } else {
      queue.push(msg);
    }
  });
  const opened = new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  return {
    opened,
    send(payload) {
      ws.send(JSON.stringify(payload));
    },
    waitFor(pred, timeoutMs = 4000) {
      const found = queue.findIndex(pred);
      if (found >= 0) return Promise.resolve(queue.splice(found, 1)[0]);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const index = waiters.findIndex((waiter) => waiter.timer === timer);
          if (index >= 0) waiters.splice(index, 1);
          reject(new Error('Timed out waiting for a realtime message'));
        }, timeoutMs);
        waiters.push({ pred, resolve, timer });
      });
    },
    close() {
      ws.close();
    },
  };
}

/* ------------------------------ the policy ------------------------------ */

test('policy: restricted by default, staff and beta testers keep access', () => {
  const player = canEnterMainWorld({ role: 'player', handle: 'someone' }, {});
  assert.equal(player.allowed, false);
  assert.equal(player.reason, 'under_development');
  assert.equal(player.title, 'THE CITY IS UNDER DEVELOPMENT');

  const guest = canEnterMainWorld({ isGuest: true }, {});
  assert.equal(guest.allowed, false);
  assert.equal(guest.reason, 'guest_restricted');

  const staff = canEnterMainWorld({ role: 'staff' }, {});
  assert.equal(staff.allowed, true);
  assert.equal(staff.badge, 'STAFF ACCESS');

  const beta = canEnterMainWorld({ role: 'beta' }, {});
  assert.equal(beta.allowed, true);
  assert.equal(beta.badge, 'BETA ACCESS');

  const listed = canEnterMainWorld(
    { role: 'player', handle: 'Keeper', email: 'keeper@example.test' },
    { LOFTLIFE_BETA_TESTERS: 'keeper, other@example.test' }
  );
  assert.equal(listed.allowed, true);
  assert.equal(listed.reason, 'beta_allowlist');

  const open = canEnterMainWorld({ isGuest: true }, { LOFTLIFE_WORLD_ACCESS: 'open' });
  assert.equal(open.allowed, true);
  assert.equal(open.status, 'live');
});

test('policy: payload and copy never leak another account and stay stable', () => {
  const payload = worldAccessPayload({ role: 'player', handle: 'someone' }, {});
  assert.equal(payload.allowed, false);
  assert.equal(payload.flag, 'restricted');
  assert.equal(payload.title, MAIN_WORLD_NOTICE.title);
  assert.equal(payload.message, MAIN_WORLD_NOTICE.message);
  assert.deepEqual(payload.notice, { ...MAIN_WORLD_NOTICE });
  assert.equal(worldAccessDeniedMessage(canEnterMainWorld({ role: 'player' }, {})), MAIN_WORLD_NOTICE.message);
});

test('policy: every city travel destination is recognisable', () => {
  assert.equal(isCityTravelDestination({ kind: 'city', location: 'world' }), true);
  assert.equal(isCityTravelDestination({ kind: 'city', location: 'airport' }), true);
  assert.equal(isCityTravelDestination({ kind: 'city', location: 'clothing_store' }), true);
  assert.equal(isCityTravelDestination({ kind: 'city', location: 'lobby' }), false);
  assert.equal(isCityTravelDestination({ kind: 'world', location: 'world' }), false);
  assert.equal(isCityTravelDestination(null), false);
});

/* --------------------------- gateway enforcement --------------------------- */

test('gateway: anonymous and player accounts are told the city is closed', async () => {
  const anon = await api('GET', '/api/world-access');
  assert.equal(anon.status, 200);
  assert.equal(anon.json.allowed, false);
  assert.equal(anon.json.status, 'under_development');

  // The first account on a fresh database bootstraps as admin, so demote this
  // one to the shipping default public role.
  const player = await newAccount();
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run('player', player.user.id);
  const own = await api('GET', '/api/world-access', { token: player.token });
  assert.equal(own.json.allowed, false);
  assert.equal(own.json.reason, 'under_development');

  const destinations = await api('GET', '/api/travel/destinations', { token: player.token });
  assert.equal(destinations.status, 200);
  assert.deepEqual(
    destinations.json.city.map((entry) => entry.location),
    ['lobby'],
    'only the hotel remains reachable; no street destination is offered'
  );
});

test('gateway: a public socket stays connected but cannot report a world pose', async () => {
  const player = await newAccount();
  const port = Number(new URL(base).port);
  const client = makeClient(port);
  await client.opened;
  client.send({ t: 'hello', token: player.token, place: { kind: 'city' } });
  const ready = await client.waitFor((m) => m.t === 'ready');
  assert.equal(ready.worldAccess.allowed, false, 'the transport reports the gate');
  assert.equal(
    ready.you.location,
    'lobby',
    'a restricted account joins as a hotel guest, never as a street presence'
  );

  client.send({ t: 'pose', x: 120, y: 0, z: 90, yaw: 0, location: 'world' });
  const refusal = await client.waitFor((m) => m.t === 'world_access');
  assert.equal(refusal.code, 'world_under_development');
  assert.equal(refusal.message, MAIN_WORLD_NOTICE.message);
  assert.equal(refusal.access.allowed, false);

  const snapshot = await client.waitFor(
    (m) =>
      m.t === 'snapshot' &&
      (m.players ?? []).some((entry) => entry.userId === player.user.id)
  );
  const me = snapshot.players.find((entry) => entry.userId === player.user.id);
  assert.equal(me.location, 'lobby', 'the pose never reaches the street');
  client.close();

  const guest = await newGuest('Locked Guest');
  const guestClient = makeClient(port);
  await guestClient.opened;
  guestClient.send({ t: 'hello', token: guest.token, place: { kind: 'city' } });
  const guestReady = await guestClient.waitFor((m) => m.t === 'ready');
  assert.equal(guestReady.worldAccess.allowed, false, 'guests never enter the city');
  guestClient.close();
});

test('gateway: rail travel into the city is refused for public accounts', async () => {
  const { startJourney, travelDestinations } = await import('../travel.mjs');
  const { TRANSIT_HUBS } = await import('../transit.mjs');
  const hub = TRANSIT_HUBS.find((entry) => entry.mode === 'rail');
  const player = {
    location: 'world',
    x: hub.x,
    z: hub.z,
    riding: null,
    journey: null,
  };
  const access = canEnterMainWorld({ role: 'player' }, {});
  assert.equal(
    travelDestinations(player, access).city.some((entry) => isCityTravelDestination(entry)),
    false
  );
  assert.throws(
    () => startJourney(player, { mode: 'rail', destinationId: 'city-plaza', access }),
    (error) => error.message === MAIN_WORLD_NOTICE.message
  );
});

test('gateway: staff accounts pass the same checks and every decision is audited', async () => {
  const staff = await newAccount();
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run('staff', staff.user.id);

  const own = await api('GET', '/api/world-access', { token: staff.token });
  assert.equal(own.json.allowed, true);
  assert.equal(own.json.reason, 'staff');
  assert.equal(own.json.badge, 'STAFF ACCESS');

  const destinations = await api('GET', '/api/travel/destinations', { token: staff.token });
  assert.ok(destinations.json.city.length >= 4, 'staff still see the preserved city');

  const port = Number(new URL(base).port);
  const client = makeClient(port);
  await client.opened;
  client.send({ t: 'hello', token: staff.token, place: { kind: 'city' } });
  const ready = await client.waitFor((m) => m.t === 'ready');
  assert.equal(ready.worldAccess.allowed, true);
  client.send({ t: 'pose', x: 120, y: 0, z: 90, yaw: 0, location: 'world' });
  const snapshot = await client.waitFor(
    (m) =>
      m.t === 'snapshot' &&
      (m.players ?? []).some((entry) => entry.userId === staff.user.id)
  );
  assert.equal(
    snapshot.players.find((entry) => entry.userId === staff.user.id).location,
    'world',
    'authorized staff keep the streets'
  );
  client.close();

  const granted = db
    .prepare("SELECT COUNT(*) AS total FROM audit_log WHERE action = 'world.access.granted'")
    .get();
  assert.ok(granted.total >= 1, 'authorized entries are recorded');
  const denied = db
    .prepare("SELECT COUNT(*) AS total FROM audit_log WHERE action = 'world.access.denied'")
    .get();
  assert.ok(denied.total >= 1, 'refusals are recorded');
});

test('gateway: reopening the flag restores public access without a rebuild', async () => {
  process.env.LOFTLIFE_WORLD_ACCESS = 'open';
  try {
    const anon = await api('GET', '/api/world-access');
    assert.equal(anon.json.allowed, true);
    assert.equal(anon.json.status, 'live');
    assert.equal(anon.json.flag, 'open');

    const destinations = await api('GET', '/api/travel/destinations');
    assert.ok(destinations.json.city.length >= 4, 'the city is advertised again');
  } finally {
    delete process.env.LOFTLIFE_WORLD_ACCESS;
  }
});
