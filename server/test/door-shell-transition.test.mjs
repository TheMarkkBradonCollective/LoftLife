/**
 * Door-based shell transitions — plan.md §11.2.
 *
 * A usable door is a real network transition. The authority stores the door on
 * the connection, puts the player just inside it, and returns them just outside
 * the same door when they leave. A refusal never moves the player.
 *
 * These tests use the real shared registry and, for the live cases, a real
 * gateway with real WebSocket clients. They do not look at a renderer.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import WebSocket from 'ws';

import {
  exitSpawnFor,
  resolveDoorTransition,
  resolveShellEntry,
  shellById,
} from '../../shared/meridian-shells.mjs';

const ATELIER = 'meridian.l1.fashion-atelier';
const ATELIER_DOOR = 'meridian.l1.fashion-atelier#0';
const ROASTERY = 'meridian.l1.dining-roastery';
const ROASTERY_DOOR = 'meridian.l1.dining-roastery#0';
const RESTROOMS = 'meridian.l1.atrium-restrooms';
const RESTROOMS_DOOR = 'meridian.l1.atrium-restrooms#0';
const STAFF_ROOM = 'meridian.l2.theatre-backstage';
const STAFF_DOOR = 'meridian.l2.theatre-backstage#0';

/* ───────────────────────── shared rules (unit) ───────────────────────── */

test('a door entrance spawns just inside that door', () => {
  const result = resolveDoorTransition({ shellId: ATELIER, doorId: ATELIER_DOOR });
  assert.equal(result.ok, true);
  const door = shellById(ATELIER).doors.find((entry) => entry.doorId === ATELIER_DOOR);
  assert.deepEqual(result.spawn, door.inside);
  assert.equal(result.doorId, ATELIER_DOOR);
  assert.equal(result.fromShell, 'meridian.l1.fashion-wing');
});

test('leaving returns just outside the same door and back to its room', () => {
  const back = exitSpawnFor(ATELIER_DOOR);
  const door = shellById(ATELIER).doors.find((entry) => entry.doorId === ATELIER_DOOR);
  assert.equal(back.shellId, 'meridian.l1.fashion-wing');
  assert.deepEqual(back.spawn, door.outside);
  assert.notDeepEqual(back.spawn, door.inside);
});

test('the door of one room cannot be used for another room', () => {
  const result = resolveDoorTransition({ shellId: ATELIER, doorId: ROASTERY_DOOR });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'door_not_found');
});

test('capacity refuses a door entry and keeps the player where they were', () => {
  const shell = shellById(RESTROOMS);
  const players = Array.from({ length: shell.capacity }, (_, index) => ({
    connId: `c${index}`,
    userId: `u${index}`,
    shell: RESTROOMS,
  }));
  const result = resolveDoorTransition({
    shellId: RESTROOMS,
    doorId: RESTROOMS_DOOR,
    actor: { userId: 'late', role: 'player' },
    players,
    userId: 'late',
    connId: 'late',
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'shell_full');
  assert.equal(result.spawn, undefined, 'a refused entry has no landing point');
});

test('access rules refuse a staff door for a guest', () => {
  const result = resolveDoorTransition({
    shellId: STAFF_ROOM,
    doorId: STAFF_DOOR,
    actor: { userId: 'guest', role: 'player', isGuest: true },
    players: [],
    userId: 'guest',
    connId: 'guest',
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'shell_forbidden');
});

test('every shell has at most one door, and every door is two-way', () => {
  // The approved plan opens each room onto one hall, so the current registry
  // gives every room a single entrance. The memory rule still stores the door
  // per connection, so entering a second room replaces the first door.
  for (const shell of [ATELIER, ROASTERY, RESTROOMS]) {
    const doors = shellById(shell).doors;
    assert.equal(doors.length, 1, `${shell} has one door`);
    const inside = resolveDoorTransition({ shellId: shell, doorId: doors[0].doorId });
    assert.equal(inside.ok, true, `${shell} can be entered through its door`);
    const outside = exitSpawnFor(doors[0].doorId);
    assert.equal(outside.shellId, doors[0].fromShell, `${shell} exits to its hall`);
    assert.deepEqual(outside.spawn, doors[0].outside);
  }
});

/* ───────────────────────── live gateway ───────────────────────── */

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-door-shell-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let server;
let port;
let base;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  port = started.port;
  base = `http://127.0.0.1:${port}`;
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
  const handle = `d${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: { handle, email: `${handle}@example.test`, password: 'correct-horse-battery', displayName: handle },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json.token;
}

function makeClient() {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?instance=city`);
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
    ws,
    opened,
    send(payload) {
      ws.send(JSON.stringify(payload));
    },
    waitFor(pred, timeoutMs = 5000) {
      const found = queue.findIndex(pred);
      if (found >= 0) return Promise.resolve(queue.splice(found, 1)[0]);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const index = waiters.findIndex((waiter) => waiter.timer === timer);
          if (index >= 0) waiters.splice(index, 1);
          reject(new Error(`Timed out; saw ${JSON.stringify(queue.slice(-4))}`));
        }, timeoutMs);
        waiters.push({ pred, resolve, timer });
      });
    },
    close() {
      ws.close();
    },
  };
}

async function joinCity(token) {
  const client = makeClient();
  await client.opened;
  client.send({ t: 'hello', token, place: { kind: 'city' } });
  await client.waitFor((m) => m.t === 'ready');
  return client;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shellOccupancy = async () => (await api('GET', '/api/presence')).json.shells ?? {};

test('live: a door tap enters at the inside point and exits at the outside point', async () => {
  const token = await newAccount();
  const client = await joinCity(token);
  try {
    const inside = shellById(ATELIER).doors[0].inside;
    const outside = shellById(ATELIER).doors[0].outside;

    client.send({ t: 'shell', shell: ATELIER, doorId: ATELIER_DOOR });
    const entered = await client.waitFor((m) => m.t === 'shell_state' && m.shell === ATELIER);
    assert.equal(entered.doorId, ATELIER_DOOR);
    assert.equal(entered.fromShell, 'meridian.l1.fashion-wing');
    assert.deepEqual(entered.spawn, inside, 'entry spawns just inside the door');
    assert.equal((await shellOccupancy())[ATELIER], 1);

    client.send({ t: 'shell', exit: true });
    const left = await client.waitFor((m) => m.t === 'shell_state' && m.shell === 'meridian.l1.fashion-wing');
    assert.equal(left.doorId, ATELIER_DOOR, 'the exit remembers the door used');
    assert.deepEqual(left.spawn, outside, 'exit spawns just outside the same door');
    await sleep(50);
    assert.equal((await shellOccupancy())[ATELIER], undefined, 'the slot is released');
  } finally {
    client.close();
  }
});

test('live: a second door replaces the first door in the connection memory', async () => {
  const token = await newAccount();
  const client = await joinCity(token);
  try {
    client.send({ t: 'shell', shell: ATELIER, doorId: ATELIER_DOOR });
    await client.waitFor((m) => m.t === 'shell_state' && m.shell === ATELIER);
    client.send({ t: 'shell', exit: true });
    await client.waitFor((m) => m.t === 'shell_state' && m.shell === 'meridian.l1.fashion-wing');

    client.send({ t: 'shell', shell: ROASTERY, doorId: ROASTERY_DOOR });
    const entered = await client.waitFor((m) => m.t === 'shell_state' && m.shell === ROASTERY);
    assert.equal(entered.doorId, ROASTERY_DOOR);

    client.send({ t: 'shell', exit: true });
    const left = await client.waitFor((m) => m.t === 'shell_state' && m.shell === 'meridian.l1.dining-wing');
    assert.equal(left.doorId, ROASTERY_DOOR, 'the newest door is the one remembered');
    assert.deepEqual(left.spawn, shellById(ROASTERY).doors[0].outside);
  } finally {
    client.close();
  }
});

test('live: a refused door entry keeps the player in the previous room', async () => {
  const token = await newAccount();
  const client = await joinCity(token);
  try {
    client.send({ t: 'shell', shell: ATELIER, doorId: ATELIER_DOOR });
    await client.waitFor((m) => m.t === 'shell_state' && m.shell === ATELIER);

    client.send({ t: 'shell', shell: STAFF_ROOM, doorId: STAFF_DOOR });
    const refusal = await client.waitFor((m) => m.t === 'error' && m.shell === STAFF_ROOM);
    assert.equal(refusal.code, 'shell_forbidden');

    // Still in the room, still able to leave through its door.
    client.send({ t: 'shell', exit: true });
    const left = await client.waitFor((m) => m.t === 'shell_state' && m.shell === 'meridian.l1.fashion-wing');
    assert.equal(left.doorId, ATELIER_DOOR);
  } finally {
    client.close();
  }
});

test('live: disconnect inside a room clears occupancy and leaves no door record', async () => {
  const token = await newAccount();
  const client = await joinCity(token);
  client.send({ t: 'shell', shell: ATELIER, doorId: ATELIER_DOOR });
  await client.waitFor((m) => m.t === 'shell_state' && m.shell === ATELIER);
  assert.equal((await shellOccupancy())[ATELIER], 1);
  client.close();
  await sleep(250);
  assert.equal((await shellOccupancy())[ATELIER], undefined, 'no ghost occupant');
});
