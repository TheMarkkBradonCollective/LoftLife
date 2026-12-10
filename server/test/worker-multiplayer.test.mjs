/**
 * Production-path acceptance tests for the Cloudflare Worker + Durable Object.
 *
 * Runs the shipping `src/cloudflare/worker.ts` fetch handler and the real
 * `LoftLifeRealtime` Durable Object class against an in-memory Neon `/sql`
 * stub and an in-process WebSocketPair. No Cloudflare account or database is
 * needed, so these cover the code that deploys; they do not replace a run
 * against the real Neon project and Durable Object binding.
 *
 * Covered here:
 *   - the 64-player shared city and its full rejection
 *   - registered accounts joining TheCity and seeing each other move
 *   - the airport spawn being accepted, impossible movement rejected
 *   - party invite/accept and "join leader" relocating across instances
 *   - joinFriend relocating across instances
 *   - guest identity, guest restrictions and guest presence
 *   - session expiry closing a live socket
 *   - chat writes reaching the Neon SQL layer
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CITY_LANDMARKS } from '../../shared/city-landmarks.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-worker-mp-'));
const SECRET = 'worker-multiplayer-secret-0123456789abcdef';
const ORIGIN = 'https://loftlife.test';
const AIRPORT_SPAWN = CITY_LANDMARKS.airport.arrival;

const realFetch = globalThis.fetch;
const NativeResponse = globalThis.Response;

/** In-memory stand-in for the Neon HTTP endpoint. */
const db = {
  accounts: [],
  sessions: [],
  guests: [],
  worlds: [],
  chatInserts: [],
};

function sqlResponse(fields, rows, command = 'SELECT') {
  return new Response(JSON.stringify({ fields, rows, rowCount: rows.length, command }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (!url.endsWith('/sql')) return realFetch(input, init);
  const body = JSON.parse(String(init?.body ?? '{}'));
  const query = String(body.query ?? '');
  const params = body.params ?? [];
  const text = (fields, rows, command) =>
    sqlResponse(fields.map((name) => ({ name, dataTypeID: 25 })), rows, command);

  if (/^\s*INSERT INTO ll_guest_sessions/i.test(query)) {
    const roomNumber = params[5];
    if (db.guests.some((row) => row.guest_room_number === roomNumber)) {
      return text(['guest_room_number'], []);
    }
    db.guests.push({
      jti_hash: params[0], guest_id: params[1], display_name: params[2],
      created_at: params[3], expires_at: params[4], guest_room_number: roomNumber,
    });
    return text(['guest_room_number'], [[roomNumber]], 'INSERT');
  }
  if (/^\s*DELETE FROM ll_guest_sessions/i.test(query)) {
    if (/expires_at <=/i.test(query)) {
      for (let i = db.guests.length - 1; i >= 0; i -= 1) {
        if (db.guests[i].expires_at <= params[0]) db.guests.splice(i, 1);
      }
    } else {
      const index = db.guests.findIndex((row) => row.jti_hash === params[0]);
      if (index >= 0) db.guests.splice(index, 1);
    }
    return sqlResponse([], [], 'DELETE');
  }
  if (/SELECT guest_id, display_name FROM ll_guest_sessions/i.test(query)) {
    const row = db.guests.find(
      (candidate) =>
        candidate.jti_hash === params[0] &&
        candidate.guest_id === params[1] &&
        candidate.expires_at > params[2]
    );
    return text(['guest_id', 'display_name'], row ? [[row.guest_id, row.display_name]] : []);
  }
  if (/FROM ll_sessions s JOIN ll_accounts a/i.test(query)) {
    const session = db.sessions.find(
      (row) => row.jti_hash === params[0] && row.account_id === params[1] && row.expires_at > params[2]
    );
    const account = session && db.accounts.find((row) => row.id === session.account_id);
    if (!account || Number(account.suspended_until ?? 0) > Number(params[3])) {
      return text(['id', 'handle', 'display_name', 'role'], []);
    }
    return text(
      ['id', 'handle', 'display_name', 'role'],
      [[account.id, account.handle, account.display_name, account.role]]
    );
  }
  if (/SELECT avatar_json FROM ll_profiles WHERE user_id=\$1/i.test(query)) {
    return text(['avatar_json'], []);
  }
  if (/SELECT id FROM ll_accounts WHERE handle=\$1/i.test(query)) {
    const account = db.accounts.find((row) => row.handle === String(params[0]).toLowerCase());
    return text(['id'], account ? [[account.id]] : []);
  }
  if (/SELECT id, owner_id, access, status, max_visitors FROM ll_worlds/i.test(query)) {
    const world = db.worlds.find((row) => row.id === params[0]);
    return text(
      ['id', 'owner_id', 'access', 'status', 'max_visitors'],
      world ? [[world.id, world.owner_id, world.access, world.status, world.max_visitors]] : []
    );
  }
  if (/FROM ll_world_collaborators/i.test(query)) return text(['user_id', 'role'], []);
  if (/FROM ll_blocks/i.test(query)) return text(['?column?'], []);
  if (/FROM ll_accounts a LEFT JOIN ll_profiles p/i.test(query)) {
    const rawIds = params[0];
    const ids = Array.isArray(rawIds)
      ? rawIds
      : typeof rawIds === 'string'
      ? rawIds.replace(/[{}[\]"\s]/g, '').split(',').filter(Boolean)
      : [];
    return text(
      ['id', 'handle', 'display_name'],
      db.accounts
        .filter((account) => ids.includes(account.id))
        .map((account) => [account.id, account.handle, account.display_name])
    );
  }
  if (/INSERT INTO ll_chat_messages/i.test(query)) {
    db.chatInserts.push({ id: params[0], scope: params[1], scope_id: params[2], user_id: params[3], body: params[4] });
    return sqlResponse([], [], 'INSERT');
  }
  return sqlResponse([], [], 'OK');
};

// Workers allow a 101 Response carrying `webSocket`; Node's Response does not.
function ResponseShim(body, init) {
  if (init?.status === 101 && init.webSocket) {
    const response = Object.create(NativeResponse.prototype);
    Object.defineProperties(response, {
      status: { value: 101 },
      ok: { value: false },
      statusText: { value: 'Switching Protocols' },
      headers: { value: new Headers() },
      webSocket: { value: init.webSocket },
    });
    return response;
  }
  return new NativeResponse(body, init);
}
ResponseShim.json = NativeResponse.json.bind(NativeResponse);
ResponseShim.redirect = NativeResponse.redirect.bind(NativeResponse);
ResponseShim.error = NativeResponse.error.bind(NativeResponse);
globalThis.Response = ResponseShim;

class FakeSocket {
  static OPEN = 1;
  constructor() {
    this.readyState = FakeSocket.OPEN;
    this.messages = [];
    this.attachment = undefined;
  }
  send(data) {
    this.messages.push(JSON.parse(String(data)));
  }
  close(code, reason) {
    this.readyState = 3;
    this.closeInfo = { code, reason };
    if (!this.messages.some((message) => message.t === 'close')) {
      this.messages.push({ t: 'close', code, reason });
    }
  }
  serializeAttachment(value) {
    this.attachment = value;
  }
  deserializeAttachment() {
    return this.attachment;
  }
}

const pairs = [];
globalThis.WebSocketPair = class {
  constructor() {
    const client = new FakeSocket();
    const server = new FakeSocket();
    server.send = (data) => client.messages.push(JSON.parse(String(data)));
    server.close = (code, reason) => {
      server.readyState = 3;
      server.closeInfo = { code, reason };
    };
    pairs.push({ client, server });
    this[0] = client;
    this[1] = server;
  }
};
if (!globalThis.WebSocket) {
  globalThis.WebSocket = class {
    static OPEN = 1;
  };
}

let worker;
let RealtimeDo;
let env;
/** name -> Durable Object instance, matching idFromName routing. */
const dos = new Map();

function createStorageContext(map = new Map()) {
  const storage = map;
  let alarm = null;
  const sockets = [];
  return {
    /** The backing map, so a test can evict and keep the same storage. */
    __map: storage,
    acceptWebSocket(socket) {
      sockets.push(socket);
    },
    // A real Durable Object stops returning closed sockets.
    getWebSockets() {
      return sockets.filter((socket) => socket.readyState === FakeSocket.OPEN);
    },
    // The real object holds requests until the constructor's async load ends.
    blockConcurrencyWhile(fn) {
      this.__pending = (this.__pending ?? Promise.resolve()).then(fn);
    },
    storage: {
      async get(key) {
        return storage.get(key);
      },
      async put(key, value) {
        storage.set(key, value);
      },
      async setAlarm(at) {
        alarm = at;
      },
      async getAlarm() {
        return alarm;
      },
    },
  };
}

const durableContexts = new Map();
function durable(name) {
  const key = String(name);
  if (!dos.has(key)) {
    const ctx = createStorageContext();
    durableContexts.set(key, ctx);
    dos.set(key, new RealtimeDo(ctx, env));
  }
  return dos.get(key);
}

/** Storage map of the live Durable Object for an instance name. */
function storageFor(name) {
  durable(name);
  return durableContexts.get(String(name)).__map;
}

/** Build a fresh Durable Object over an existing storage map. */
function restartDurable(name, map) {
  const key = String(name);
  const ctx = createStorageContext(map);
  const fresh = new RealtimeDo(ctx, env);
  durableContexts.set(key, ctx);
  dos.set(key, fresh);
  return fresh;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const firstMessage = (pair, type) => pair.client.messages.find((message) => message.t === type);
const lastSnapshot = (pair) =>
  [...pair.client.messages].reverse().find((message) => message.t === 'snapshot');
/**
 * Wait for a snapshot that satisfies `predicate`.
 *
 * Snapshots are throttled to 10 Hz, so a fixed sleep is a race on a loaded
 * machine. Polling the real messages keeps the assertion exact without betting
 * on wall-clock timing.
 */
async function waitForSnapshot(pair, predicate, timeout = 1500) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const snapshot = lastSnapshot(pair);
    if (snapshot && predicate(snapshot)) return snapshot;
    await sleep(10);
  }
  return lastSnapshot(pair);
}

function websocketRequest(instance) {
  return new Request(`${ORIGIN}/ws?instance=${encodeURIComponent(instance)}`, {
    headers: { Upgrade: 'websocket' },
  });
}

async function connect(instance, token, place, avatar) {
  const response = await worker.fetch(websocketRequest(instance), env);
  assert.equal(response.status, 101, `expected an upgrade for ${instance}`);
  const pair = pairs.at(-1);
  const instanceId = instance === 'city' ? 'city:main' : instance;
  await durable(instanceId).webSocketMessage(
    pair.server,
    JSON.stringify({ t: 'hello', token, place, avatar })
  );
  return { pair, instanceId, server: durable(instanceId) };
}

async function send(connection, payload) {
  await durable(connection.instanceId).webSocketMessage(
    connection.pair.server,
    JSON.stringify(payload)
  );
}

async function guestSession(displayName, ip = '10.1.0.1') {
  const response = await worker.fetch(
    new Request(`${ORIGIN}/api/guest/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
      body: JSON.stringify({ displayName }),
    }),
    env
  );
  assert.equal(response.status, 201, await response.clone().text());
  return response.json();
}

async function createAccount(handle, { ttlSeconds = 3600 } = {}) {
  const { signAuthToken, sha256Hex } = await import('../../shared/auth-core.mjs');
  const id = `usr_${handle}`;
  const account = {
    id,
    handle,
    email: `${handle}@example.test`,
    display_name: `${handle[0].toUpperCase()}${handle.slice(1)}`,
    role: 'player',
    suspended_until: 0,
  };
  db.accounts.push(account);
  const sid = randomUUID();
  const issuedAt = Math.floor(Date.now() / 1000);
  const exp = issuedAt + ttlSeconds;
  db.sessions.push({ jti_hash: await sha256Hex(sid), account_id: id, expires_at: exp * 1000 });
  const token = await signAuthToken(
    { sub: id, handle, role: 'player', name: account.display_name, sid, iat: issuedAt, exp },
    SECRET
  );
  return { account, token };
}

before(async () => {
  const outfile = path.join(WORK_DIR, 'worker.mjs');
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'esbuild'),
    [
      path.join(ROOT, 'src/cloudflare/worker.ts'),
      '--bundle', '--format=esm', '--platform=node', '--log-level=warning',
      `--outfile=${outfile}`,
    ],
    { cwd: ROOT, stdio: 'inherit' }
  );
  const workerModule = await import(pathToFileURL(outfile).href);
  worker = workerModule.default;
  RealtimeDo = workerModule.LoftLifeRealtime;

  env = { DATABASE_URL: 'postgresql://test:test@fake.neon.test/loftlife', LOFTLIFE_SESSION_SECRET: SECRET };
  env.REALTIME = {
    idFromName(name) {
      return String(name);
    },
    get(name) {
      const instance = durable(name);
      return { fetch: (request) => instance.fetch(request) };
    },
  };
  db.worlds.push({ id: 'test-world', owner_id: 'usr_alice', access: 'public', status: 'available', max_visitors: 30 });
});

/* -------------------------------------------------------------------------- */

test('worker: TheCity admits 64 players and rejects the 65th', async () => {
  const sessions = [];
  for (let index = 0; index < 65; index += 1) {
    sessions.push(await createAccount(`capacity${index}`));
  }

  const admitted = [];
  for (let index = 0; index < 64; index += 1) {
    const connection = await connect('city', sessions[index].token, { kind: 'city' });
    const ready = firstMessage(connection.pair, 'ready');
    assert.ok(ready, `guest ${index} must be admitted: ${JSON.stringify(connection.pair.client.messages)}`);
    assert.equal(ready.instance.id, 'city:main');
    assert.equal(ready.instance.capacity, 64);
    admitted.push(connection);
  }

  const overflow = await connect('city', sessions[64].token, { kind: 'city' });
  const failure = firstMessage(overflow.pair, 'error');
  assert.equal(failure?.code, 'instance_full');
  assert.equal(overflow.pair.server.closeInfo?.code, 1013);

  const presence = await worker.fetch(new Request(`${ORIGIN}/api/presence`), env);
  const body = await presence.json();
  const city = body.instances.find((entry) => entry.id === 'city:main');
  assert.equal(body.cityCapacity, 64);
  assert.equal(city.count, 64);

  for (const connection of admitted) connection.pair.server.close(1000, 'done');
});

test('worker: registered players share TheCity, spawn correctly and cannot teleport', async () => {
  const alice = await createAccount('alice', { ttlSeconds: 3600 });
  const bob = await createAccount('bob', { ttlSeconds: 3600 });
  const a = await connect('city', alice.token, { kind: 'city' });
  const b = await connect('city', bob.token, { kind: 'city' });

  const readyA = firstMessage(a.pair, 'ready');
  assert.equal(readyA.you.name, 'Alice');
  assert.equal(readyA.you.isGuest, false);
  const readyB = firstMessage(b.pair, 'ready');
  assert.ok(readyB.players.some((player) => player.userId === alice.account.id));

  await sleep(120);
  await send(a, { t: 'pose', ...AIRPORT_SPAWN, y: 0, yaw: 1.2, location: 'world' });
  const seen = lastSnapshot(b.pair);
  const atSpawn = seen.players.find((player) => player.userId === alice.account.id);
  assert.ok(atSpawn, 'the other player receives a snapshot');
  assert.equal(atSpawn.x, AIRPORT_SPAWN.x, 'the airport spawn must not be clamped');
  assert.equal(atSpawn.z, AIRPORT_SPAWN.z);
  assert.equal(a.pair.server.readyState, FakeSocket.OPEN, 'spawning must not disconnect');

  // Map sharing travels with the existing pose stream: a stable destination id
  // and the floor are relayed, and clearing the destination removes it.
  await sleep(120);
  await send(a, {
    t: 'pose', ...AIRPORT_SPAWN, y: 0, yaw: 1.2,
    location: 'hallway', floor: 8, destination: 'suite:508',
  });
  const sharing = lastSnapshot(b.pair).players.find((player) => player.userId === alice.account.id);
  assert.equal(sharing.destination, 'suite:508');
  assert.equal(sharing.floor, 8);
  await sleep(120);
  await send(a, {
    t: 'pose', ...AIRPORT_SPAWN, y: 0, yaw: 1.2,
    location: 'hallway', floor: 8, destination: null,
  });
  const stopped = lastSnapshot(b.pair).players.find((player) => player.userId === alice.account.id);
  assert.equal(stopped.destination, null);

  // Placement is accepted for a short window after joining; age it so this
  // check exercises the walking speed limit rather than the spawn grace.
  a.pair.server.serializeAttachment({ ...a.pair.server.deserializeAttachment(), joinedAt: Date.now() - 10_000 });

  // A 350 m jump in one tick is not walkable.
  await sleep(120);
  await send(a, { t: 'pose', x: 980, z: 900, y: 0, yaw: 0, location: 'world' });
  await sleep(120);
  const afterJump = lastSnapshot(b.pair).players.find((player) => player.userId === alice.account.id);
  assert.equal(afterJump.x, AIRPORT_SPAWN.x, 'teleporting is rejected');
  assert.equal(afterJump.z, AIRPORT_SPAWN.z);

  // City chat is delivered and written to Neon for registered players.
  await send(a, { t: 'chat', scope: 'city', body: 'hello from the edge' });
  const chat = b.pair.client.messages.find((message) => message.t === 'chat');
  assert.equal(chat?.body, 'hello from the edge');
  assert.ok(
    db.chatInserts.some((row) => row.body === 'hello from the edge' && row.scope === 'city'),
    'registered city chat is persisted'
  );

  a.pair.server.close(1000, 'done');
  b.pair.server.close(1000, 'done');
});

test('worker: party "join leader" and joinFriend relocate across instances', async () => {
  const alice = await createAccount('alice', { ttlSeconds: 3600 });
  const bob = await createAccount('bob', { ttlSeconds: 3600 });

  const hostWorld = await connect('world:test-world', alice.token, { kind: 'world', worldId: 'test-world' });
  assert.equal(firstMessage(hostWorld.pair, 'ready').instance.id, 'world:test-world');
  const guestCity = await connect('city', bob.token, { kind: 'city' });
  assert.equal(firstMessage(guestCity.pair, 'ready').instance.id, 'city:main');

  await send(hostWorld, { t: 'party', action: 'create' });
  const created = firstMessage(hostWorld.pair, 'party');
  assert.ok(created, 'creating a party answers the leader');
  assert.equal(created.party.leaderId, alice.account.id);

  await send(hostWorld, { t: 'party', action: 'invite', handle: 'bob' });
  const invited = guestCity.pair.client.messages.find(
    (message) => message.t === 'party' && message.invites?.length
  );
  assert.ok(invited, `the invite reaches the member: ${JSON.stringify(guestCity.pair.client.messages)}`);

  await send(guestCity, { t: 'party', action: 'accept' });
  const joined = guestCity.pair.client.messages.find(
    (message) => message.t === 'party' && message.party?.members?.some((entry) => entry.userId === bob.account.id)
  );
  assert.ok(joined, 'accepting the invite joins the party');

  // "Join leader" is a move, not a second invite accept.
  await send(guestCity, { t: 'party', action: 'join' });
  const relocate = firstMessage(guestCity.pair, 'relocate');
  assert.deepEqual(relocate?.instance, {
    id: 'world:test-world', kind: 'world', worldId: 'test-world',
  });

  // joinFriend uses the same relocation path.
  const friendCity = await connect('city', bob.token, { kind: 'city' });
  await send(friendCity, { t: 'joinFriend', handle: 'alice' });
  assert.deepEqual(firstMessage(friendCity.pair, 'relocate')?.instance, {
    id: 'world:test-world', kind: 'world', worldId: 'test-world',
  });

  hostWorld.pair.server.close(1000, 'done');
  guestCity.pair.server.close(1000, 'done');
  friendCity.pair.server.close(1000, 'done');
});

test('worker: guests are labelled, restricted and counted in presence', async () => {
  const guest = await guestSession('Sky Visitor', '10.3.0.1');
  const connection = await connect('city', guest.token, { kind: 'city' });
  const ready = firstMessage(connection.pair, 'ready');
  assert.equal(ready.you.isGuest, true);
  assert.equal(ready.you.name, 'Guest User - Sky Visitor');

  await send(connection, { t: 'party', action: 'create' });
  await send(connection, { t: 'joinFriend', handle: 'alice' });
  await send(connection, { t: 'voice', kind: 'offer', to: 'nobody', data: {} });
  const errors = connection.pair.client.messages.filter((message) => message.t === 'error');
  assert.equal(errors.length, 3, JSON.stringify(errors));
  assert.ok(errors.every((error) => error.code === 'forbidden'));

  // Nearby chat is permitted for guests.
  await send(connection, { t: 'chat', scope: 'local', mode: 'say', body: 'hi nearby' });
  assert.ok(connection.pair.client.messages.some((message) => message.t === 'chat' && message.scope === 'local'));

  const presence = await worker.fetch(new Request(`${ORIGIN}/api/presence`), env);
  const body = await presence.json();
  const city = body.instances.find((entry) => entry.id === 'city:main');
  assert.ok(city.count >= 1, 'guests count toward city presence');

  connection.pair.server.close(1000, 'done');
});

test('worker: a guest can reconnect with the same unexpired first-visit token', async () => {
  const guest = await guestSession('Returning Visitor', '10.3.0.2');
  const first = await connect('city', guest.token, { kind: 'city' });
  assert.equal(firstMessage(first.pair, 'ready')?.you.name, 'Guest User - Returning Visitor');

  first.pair.server.close(1000, 'temporary disconnect');
  const second = await connect('city', guest.token, { kind: 'city' });
  const ready = firstMessage(second.pair, 'ready');
  assert.equal(ready?.you.isGuest, true);
  assert.equal(ready?.you.userId, guest.guest.id);
  assert.equal(ready?.you.name, 'Guest User - Returning Visitor');

  second.pair.server.close(1000, 'done');
});

test('worker: a live socket is closed when its session expires', async () => {
  const short = await createAccount('expiring', { ttlSeconds: 2 });
  const connection = await connect('city', short.token, { kind: 'city' });
  assert.ok(firstMessage(connection.pair, 'ready'));

  await sleep(2100);
  await connection.server.alarm();
  const failure = firstMessage(connection.pair, 'error');
  assert.equal(failure?.code, 'unauthorized');
  assert.equal(connection.pair.server.closeInfo?.code, 1008);
  assert.equal(connection.pair.server.closeInfo?.reason, 'session_expired');
});


test('worker: pose floor and suite room are broadcast so floors never merge', async () => {
  const alice = await createAccount('flooralice');
  const bob = await createAccount('floorbob');
  const a = await connect('city', alice.token, { kind: 'city' });
  const b = await connect('city', bob.token, { kind: 'city' });

  // Snapshots are throttled to 10 Hz, so wait for the broadcast instead of
  // sleeping a fixed time.
  await sleep(120);
  await send(a, { t: 'pose', x: 1, z: 2, y: 0, yaw: 0, location: 'resident_room', floor: 5, room: '501' });
  const snapshot = await waitForSnapshot(b.pair, (frame) =>
    frame.players.some((player) => player.userId === alice.account.id && player.floor === 5)
  );
  const seen = snapshot.players.find((player) => player.userId === alice.account.id);
  assert.equal(seen.floor, 5, 'the production snapshot carries the floor');
  assert.equal(seen.room, '501', 'the suite number is broadcast');

  // Pose messages are throttled; let the pose settle before changing floor.
  await sleep(150);
  await send(a, { t: 'pose', x: 1, z: 2, y: 0, yaw: 0, location: 'hallway', floor: 6, room: null });
  const movedFrame = await waitForSnapshot(b.pair, (frame) =>
    frame.players.some((player) => player.userId === alice.account.id && player.floor === 6)
  );
  const moved = movedFrame.players.find((player) => player.userId === alice.account.id);
  assert.equal(moved.floor, 6, 'a floor change is broadcast');
  assert.equal(moved.room, null, 'leaving the suite clears the room');

  a.pair.server.close(1000, 'done');
  b.pair.server.close(1000, 'done');
});

test('worker: a live outfit change is broadcast over the Durable Object', async () => {
  const session = await guestSession('Live Style', '10.9.0.9');
  const first = await connect('city', session.token, { kind: 'city' }, {
    name: 'Live Style', skinTone: '#ae7248', hairStyle: 'locs', hairColor: '#6b3e26',
    topStyle: 'tee', topColor: '#b55436', bottomStyle: 'jeans', bottomColor: '#364152',
    shoeColor: '#f0ece3', accessory: 'none',
  });
  const other = await guestSession('Style Watcher', '10.9.0.10');
  const watcher = await connect('city', other.token, { kind: 'city' });

  await send(first, {
    t: 'appearance',
    avatar: {
      name: 'Live Style', skinTone: '#ae7248', hairStyle: 'bob', hairColor: '#2b1b12',
      topStyle: 'tee', topColor: '#25476a', bottomStyle: 'jeans', bottomColor: '#364152',
      shoeColor: '#f0ece3', accessory: 'none',
    },
  });
  const update = watcher.pair.client.messages.find((message) => message.t === 'appearance');
  assert.ok(update, 'the watcher receives the appearance update');
  assert.equal(update.avatar.hairStyle, 'bob');
  assert.equal(update.avatar.topColor, '#25476a');

  first.pair.server.close(1000, 'done');
  watcher.pair.server.close(1000, 'done');
});

test('worker: voice signalling is refused across floors and suites', async () => {
  const alice = await createAccount('voicealice');
  const bob = await createAccount('voicebob');
  const a = await connect('city', alice.token, { kind: 'city' });
  const b = await connect('city', bob.token, { kind: 'city' });
  const bobConn = firstMessage(b.pair, 'ready').you.connId;

  await send(a, { t: 'pose', x: 0, z: 1, y: 0, yaw: 0, location: 'hallway', floor: 5, voice: true, voiceMode: 'say' });
  await send(b, { t: 'pose', x: 0, z: 2, y: 0, yaw: 0, location: 'hallway', floor: 6, voice: true, voiceMode: 'say' });
  const before = b.pair.client.messages.filter((message) => message.t === 'voice').length;
  await send(a, { t: 'voice', to: bobConn, kind: 'offer', data: { type: 'offer', sdp: 'v=0' } });
  assert.equal(
    b.pair.client.messages.filter((message) => message.t === 'voice').length,
    before,
    'a player on another floor is never signalled'
  );

  // Move together on floor 6 and the relay works.
  await sleep(100);
  await send(a, { t: 'pose', x: 0, z: 3, y: 0, yaw: 0, location: 'hallway', floor: 6, voice: true, voiceMode: 'say' });
  await send(a, { t: 'voice', to: bobConn, kind: 'offer', data: { type: 'offer', sdp: 'v=0' } });
  const delivered = b.pair.client.messages.filter((message) => message.t === 'voice');
  assert.equal(delivered.length, before + 1);
  assert.equal(delivered.at(-1).from.userId, alice.account.id);

  a.pair.server.close(1000, 'done');
  b.pair.server.close(1000, 'done');
});

test('worker: guest appearance is replicated instead of falling back to each viewer avatar', async () => {
  const session = await guestSession('Style Check', '10.9.0.1');
  const avatar = {
    name: 'Style Check', skinTone: '#ae7248', hairStyle: 'locs', hairColor: '#6b3e26',
    topStyle: 'jacket', topColor: '#b55436', bottomStyle: 'jeans', bottomColor: '#364152',
    shoeColor: '#f0ece3', accessory: 'none',
  };
  const connection = await connect('city', session.token, { kind: 'city' }, avatar);
  const ready = firstMessage(connection.pair, 'ready');
  assert.deepEqual(ready.you.avatar, avatar);
  assert.equal(ready.you.isGuest, true);
});

/* ───────────────────────────── shared lifts ───────────────────────────── */

function latestElevatorState(connection) {
  return [...connection.pair.client.messages].reverse().find((message) => message.t === 'elevator_state');
}

async function waitForElevator(connection, predicate, timeout = 9000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const state = latestElevatorState(connection);
    if (state && predicate(state)) return state;
    await sleep(50);
  }
  return null;
}

function carIn(state, id) {
  return state?.cars?.find((car) => car.elevatorId === id);
}

async function lastElevatorResult(connection, action) {
  for (let i = 0; i < 80; i += 1) {
    const result = [...connection.pair.client.messages].reverse().find(
      (message) => message.t === 'elevator_result' && message.action === action
    );
    if (result) return result;
    await sleep(50);
  }
  return null;
}

test('worker: a guest calls, shares, rides and leaves one lift car', async () => {
  const session = await guestSession('Lift Guest', '10.11.0.1');
  const a = await connect('city', session.token, { kind: 'city' });
  const bSession = await guestSession('Lift Guest B', '10.11.0.2');
  const b = await connect('city', bSession.token, { kind: 'city' });

  await send(a, { t: 'elevator', action: 'call', bankId: 'lift-bank-a', floor: 1, direction: 'up' });
  const opened = await waitForElevator(a, (state) => carIn(state, 'lift-bank-a-1')?.door === 'open');
  assert.ok(opened, 'the car answers the call and opens');

  await send(a, { t: 'elevator', action: 'enter', elevatorId: 'lift-bank-a-1' });
  const aIn = await lastElevatorResult(a, 'enter');
  assert.equal(aIn?.ok, true, `A boarded: ${aIn?.code ?? 'ok'}`);
  assert.ok(a.pair.client.messages.some((message) => message.t === 'shell_state' && message.shell === 'meridian.lift.bank-a-1'));

  await send(b, { t: 'elevator', action: 'enter', elevatorId: 'lift-bank-a-1' });
  const bIn = await lastElevatorResult(b, 'enter');
  assert.equal(bIn?.ok, true, `B boarded: ${bIn?.code ?? 'ok'}`);
  const shared = await waitForElevator(b, (state) => carIn(state, 'lift-bank-a-1')?.occupancy === 2);
  assert.ok(shared, 'both passengers share one occupancy count');

  await send(a, { t: 'elevator', action: 'press', elevatorId: 'lift-bank-a-1', floor: 5 });
  const denied = await lastElevatorResult(a, 'press');
  assert.equal(denied?.ok, false, 'a guest cannot press another residential floor');
  assert.equal(denied?.code, 'shell_forbidden');

  await send(a, { t: 'elevator', action: 'press', elevatorId: 'lift-bank-a-1', floor: 2 });
  const requested = await waitForElevator(b, (state) => carIn(state, 'lift-bank-a-1')?.carCalls?.includes(2));
  assert.ok(requested, 'B sees the shared request for L2');

  await send(a, { t: 'elevator', action: 'door', elevatorId: 'lift-bank-a-1', door: 'close' });
  const arrived = await waitForElevator(a, (state) => {
    const car = carIn(state, 'lift-bank-a-1');
    return car?.floor === 2 && car?.door === 'open';
  }, 15000);
  assert.ok(arrived, 'the car travels to L2 and opens');

  await send(a, { t: 'elevator', action: 'exit', elevatorId: 'lift-bank-a-1' });
  const aOut = await lastElevatorResult(a, 'exit');
  assert.equal(aOut?.ok, true);
  assert.equal(aOut?.floor, 2);
  assert.ok(a.pair.client.messages.some((message) => message.t === 'shell_state' && message.shell === 'meridian.l2.casino-entry'));

  await send(b, { t: 'elevator', action: 'exit', elevatorId: 'lift-bank-a-1' });
  const bOut = await lastElevatorResult(b, 'exit');
  assert.equal(bOut?.ok, true);
  const empty = await waitForElevator(a, (state) => carIn(state, 'lift-bank-a-1')?.occupancy === 0);
  assert.ok(empty, 'the car is empty after both leave');

  a.pair.server.close(1000, 'done');
  b.pair.server.close(1000, 'done');
});

test('worker: closing a rider socket frees the seat even with the doors closed', async () => {
  const session = await guestSession('Lift Ghost', '10.12.0.1');
  const a = await connect('city', session.token, { kind: 'city' });
  await send(a, { t: 'elevator', action: 'call', bankId: 'lift-bank-a', floor: 1, direction: 'up' });
  const openState = await waitForElevator(a, (state) =>
    state.cars.some((car) => car.floor === 1 && car.door === 'open'), 20000
  );
  assert.ok(openState, 'a car answers at L1');
  const car = openState.cars.find((entry) => entry.floor === 1 && entry.door === 'open');
  await send(a, { t: 'elevator', action: 'enter', elevatorId: car.elevatorId });
  assert.equal((await lastElevatorResult(a, 'enter'))?.ok, true);
  await send(a, { t: 'elevator', action: 'door', elevatorId: car.elevatorId, door: 'close' });
  await sleep(1200);
  await a.server.webSocketClose(a.pair.server);
  await sleep(800);
  const state = latestElevatorState(a);
  assert.equal(carIn(state, car.elevatorId)?.occupancy, 0, 'no ghost seat is left behind');
  a.pair.server.close(1000, 'done');
});

test('worker: a lift ride survives a Durable Object restart', async () => {
  const storage = storageFor('city:main');
  const session = await guestSession('Lift Restart', '10.13.0.1');
  const a = await connect('city', session.token, { kind: 'city' });
  await send(a, { t: 'elevator', action: 'call', bankId: 'lift-bank-a', floor: 1, direction: 'up' });
  const open = await waitForElevator(a, (state) => carIn(state, 'lift-bank-a-1')?.door === 'open', 20000);
  assert.ok(open, 'a car answers at L1');
  await send(a, { t: 'elevator', action: 'enter', elevatorId: 'lift-bank-a-1' });
  assert.equal((await lastElevatorResult(a, 'enter'))?.ok, true, 'the guest boards');
  await send(a, { t: 'elevator', action: 'press', elevatorId: 'lift-bank-a-1', floor: 2 });
  await send(a, { t: 'elevator', action: 'door', elevatorId: 'lift-bank-a-1', door: 'close' });
  const arrived = await waitForElevator(
    a,
    (state) => {
      const car = carIn(state, 'lift-bank-a-1');
      return car?.floor === 2 && car?.door === 'open';
    },
    15000
  );
  assert.ok(arrived, 'the car reaches L2');

  // The state must be on disk, not only in memory.
  let saved = null;
  for (let i = 0; i < 60; i += 1) {
    saved = storage.get('elevator-state');
    if (saved?.cars?.find((car) => car.id === 'lift-bank-a-1')?.floor === 2) break;
    await sleep(100);
  }
  assert.ok(saved, 'the lift state was written to storage');
  const record = saved.cars.find((car) => car.id === 'lift-bank-a-1');
  assert.equal(record.floor, 2, 'the saved car keeps its floor');
  assert.equal(record.passengers, undefined, 'passenger seats are never persisted');

  a.pair.server.close(1000, 'restart');
  await sleep(200);

  // A fresh object over the same storage, as after an eviction.
  restartDurable('city:main', storage);
  await durableContexts.get('city:main').__pending;

  const bSession = await guestSession('Lift After Restart', '10.13.0.2');
  const b = await connect('city', bSession.token, { kind: 'city' });
  const restored = await waitForElevator(
    b,
    (state) => {
      const car = carIn(state, 'lift-bank-a-1');
      return car?.floor === 2 && car?.door === 'closed' && car?.occupancy === 0;
    },
    10000
  );
  assert.ok(restored, 'the car keeps its floor, has no ghost seats and its doors are shut');

  await send(b, { t: 'elevator', action: 'call', bankId: 'lift-bank-a', floor: 1, direction: 'up' });
  const callResult = await lastElevatorResult(b, 'call');
  assert.equal(callResult?.ok, true, 'a restored bank still takes a call');
  // The dispatcher may pick a different unit of the bank; follow its answer.
  const answered = await waitForElevator(
    b,
    (state) => carIn(state, callResult?.elevatorId)?.availability !== 'idle',
    8000
  );
  assert.ok(answered, 'the bank answers the call after the restart');
  b.pair.server.close(1000, 'done');
});
