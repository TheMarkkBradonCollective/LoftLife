/**
 * Creator Asset Library — live multiplayer room sync.
 *
 * Two real WebSocket clients stand in the same suite. The owner publishes a
 * customized layout; the gateway validates and persists it, then the visitor
 * receives the accepted layout. A visitor cannot publish, and a player in a
 * different room never sees the update.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import WebSocket from 'ws';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-creator-sync-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let server;
let base;
let port;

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
  const handle = `c${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: {
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  const me = await api('GET', '/api/auth/me', { token: res.json.token });
  assert.equal(me.status, 200, JSON.stringify(me.json));
  return { handle, token: res.json.token, user: res.json.user, suite: me.json.suite };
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
          reject(new Error(`Timed out waiting for a realtime message; saw ${JSON.stringify(queue.slice(-4))}`));
        }, timeoutMs);
        waiters.push({ pred, resolve, timer });
      });
    },
    close() {
      ws.close();
    },
  };
}

async function joinRoom(token, roomNumber) {
  const client = makeClient();
  await client.opened;
  client.send({ t: 'hello', token, place: { kind: 'city' } });
  await client.waitFor((msg) => msg.t === 'ready');
  client.send({
    t: 'pose',
    x: 0,
    z: 0,
    y: 0,
    yaw: 0,
    location: 'room',
    room: roomNumber,
  });
  return client;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const LAYOUT = {
  items: [
    {
      uid: 'it_creator_1',
      catalogId: 'world_sofa_charcoal',
      gx: 2.25,
      gz: 3,
      rot: 0,
      color: '#e8e1d4',
      level: 0,
      finish: 'uph_boucle',
      scale: 1.1,
      groupId: 'grp_demo',
    },
  ],
  surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
  mood: 'golden',
};

test('the owner publishes a live suite layout and the visitor receives it', async () => {
  const owner = await newAccount();
  const visitor = await newAccount();
  const roomNumber = owner.suite.number;

  const ownerClient = await joinRoom(owner.token, roomNumber);
  const visitorClient = await joinRoom(visitor.token, roomNumber);

  ownerClient.send({ t: 'room', action: 'state', roomNumber, ...LAYOUT });

  const received = await visitorClient.waitFor(
    (msg) => msg.t === 'room' && msg.roomNumber === roomNumber
  );
  assert.equal(received.action, 'state');
  assert.equal(received.revision >= 1, true);
  assert.equal(received.by, owner.user.id);
  assert.equal(received.items.length, 1);
  assert.equal(received.items[0].finish, 'uph_boucle');
  assert.equal(received.items[0].scale, 1.1);
  assert.equal(received.items[0].groupId, 'grp_demo');
  assert.equal(received.items[0].gx, 2.25, 'precision placement survives the broadcast');
  assert.equal(received.mood, 'golden');

  // The accepted layout is persisted, so a later visit loads it.
  const saved = await api('GET', '/api/auth/me', { token: owner.token });
  assert.equal(saved.json.suite.items[0].finish, 'uph_boucle');

  ownerClient.close();
  visitorClient.close();
});

test('a visitor cannot publish another player’s suite layout', async () => {
  const owner = await newAccount();
  const visitor = await newAccount();
  const roomNumber = owner.suite.number;
  const ownerClient = await joinRoom(owner.token, roomNumber);
  const visitorClient = await joinRoom(visitor.token, roomNumber);

  visitorClient.send({ t: 'room', action: 'state', roomNumber, ...LAYOUT });
  const error = await visitorClient.waitFor((msg) => msg.t === 'error');
  assert.equal(error.code, 'forbidden');

  ownerClient.close();
  visitorClient.close();
});

test('an unsupported finish is refused by the gateway', async () => {
  const owner = await newAccount();
  const roomNumber = owner.suite.number;
  const ownerClient = await joinRoom(owner.token, roomNumber);

  ownerClient.send({
    t: 'room',
    action: 'state',
    roomNumber,
    items: [
      {
        uid: 'it_bad',
        catalogId: 'world_rug_lattice',
        gx: 2,
        gz: 2,
        rot: 0,
        color: '#e8e1d4',
        level: 0,
        finish: 'stone_carrara',
      },
    ],
    surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
    mood: 'morning',
  });
  const error = await ownerClient.waitFor((msg) => msg.t === 'error');
  assert.equal(error.code, 'bad_request');
  assert.match(error.message, /finish|rug/i);

  ownerClient.close();
});

test('a player standing in a different suite sees nothing', async () => {
  const owner = await newAccount();
  const other = await newAccount();
  const roomNumber = owner.suite.number;
  const otherRoom = other.suite.number;

  const ownerClient = await joinRoom(owner.token, roomNumber);
  const outsiderClient = await joinRoom(other.token, otherRoom);

  ownerClient.send({ t: 'room', action: 'state', roomNumber, ...LAYOUT });

  let leaked = null;
  try {
    leaked = await outsiderClient.waitFor(
      (msg) => msg.t === 'room' && msg.roomNumber === roomNumber,
      600
    );
  } catch {
    leaked = null;
  }
  assert.equal(leaked, null, 'a layout must not be sent to another suite');

  ownerClient.close();
  outsiderClient.close();
  await sleep(20);
});
