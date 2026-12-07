/**
 * Worker-level city test.
 *
 * Runs the shipping Worker fetch handler and the real LoftLifeRealtime DO with
 * two guest clients, without a Neon or Cloudflare account:
 *   - Neon HTTP is served by an in-memory /sql stub.
 *   - WebSocketPair is a small in-process pair that records what each side sends.
 *   - The DO ctx is an in-memory hibernation stand-in.
 *
 * This exercises the same code paths as production: guest session creation,
 * /ws instance routing, token verification against guest rows, presence, pose
 * snapshots and city chat.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-worker-city-'));
const SECRET = 'worker-city-two-client-secret-0123456789';
const ORIGIN = 'https://loftlife.test';

const realFetch = globalThis.fetch;
const NativeResponse = globalThis.Response;
const guestRows = [];
const routed = [];
const pairs = [];

function sqlResponse(fields, rows, command = 'SELECT') {
  return new Response(JSON.stringify({ fields, rows, rowCount: rows.length, command }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

// The Worker and DO reach Neon through fetch. Serve only the queries this test
// needs and fail loudly if the real network would be used.
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (!url.endsWith('/sql')) return realFetch(input, init);

  const body = JSON.parse(String(init?.body ?? '{}'));
  const query = String(body.query ?? '');
  const params = body.params ?? [];

  if (/^\s*INSERT INTO ll_guest_sessions/i.test(query)) {
    const roomNumber = params[5];
    if (guestRows.some((row) => row.guest_room_number === roomNumber)) {
      return sqlResponse([{ name: 'guest_room_number', dataTypeID: 25 }], [], 'INSERT');
    }
    guestRows.push({
      jti_hash: params[0],
      guest_id: params[1],
      display_name: params[2],
      created_at: params[3],
      expires_at: params[4],
      guest_room_number: roomNumber,
    });
    return sqlResponse([{ name: 'guest_room_number', dataTypeID: 25 }], [[roomNumber]], 'INSERT');
  }
  if (/^\s*DELETE FROM ll_guest_sessions/i.test(query)) {
    if (/expires_at <=/i.test(query)) {
      for (let i = guestRows.length - 1; i >= 0; i -= 1) {
        if (guestRows[i].expires_at <= params[0]) guestRows.splice(i, 1);
      }
    } else {
      const index = guestRows.findIndex((row) => row.jti_hash === params[0]);
      if (index >= 0) guestRows.splice(index, 1);
    }
    return sqlResponse([], [], 'DELETE');
  }
  if (/SELECT guest_id, display_name FROM ll_guest_sessions/i.test(query)) {
    const row = guestRows.find(
      (candidate) =>
        candidate.jti_hash === params[0] &&
        candidate.guest_id === params[1] &&
        candidate.expires_at > params[2]
    );
    return sqlResponse(
      [
        { name: 'guest_id', dataTypeID: 25 },
        { name: 'display_name', dataTypeID: 25 },
      ],
      row ? [[row.guest_id, row.display_name]] : []
    );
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
  }

  serializeAttachment(value) {
    this.attachment = value;
  }

  deserializeAttachment() {
    return this.attachment;
  }
}

globalThis.WebSocketPair = class {
  constructor() {
    const client = new FakeSocket();
    const server = new FakeSocket();
    // Sending server -> client is what a real pair does; record on the client.
    server.send = (data) => client.messages.push(JSON.parse(String(data)));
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
let durable;
let env;

function websocketRequest(instance) {
  return new Request(`${ORIGIN}/ws?instance=${encodeURIComponent(instance)}`, {
    headers: { Upgrade: 'websocket' },
  });
}

async function openGuest(displayName) {
  const sessionResponse = await worker.fetch(
    new Request(`${ORIGIN}/api/guest/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ displayName }),
    }),
    env
  );
  assert.equal(sessionResponse.status, 201);
  const session = await sessionResponse.json();

  const upgrade = await worker.fetch(websocketRequest('city'), env);
  assert.equal(upgrade.status, 101);
  const pair = pairs.at(-1);
  await durable.webSocketMessage(
    pair.server,
    JSON.stringify({ t: 'hello', token: session.token, place: { kind: 'city' } })
  );
  return { session, pair };
}

const firstMessage = (pair, type) => pair.client.messages.find((message) => message.t === type);

before(async () => {
  const outfile = path.join(WORK_DIR, 'worker.mjs');
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'esbuild'),
    [
      path.join(ROOT, 'src/cloudflare/worker.ts'),
      '--bundle',
      '--format=esm',
      '--platform=node',
      '--log-level=warning',
      `--outfile=${outfile}`,
    ],
    { cwd: ROOT, stdio: 'inherit' }
  );

  const workerModule = await import(pathToFileURL(outfile).href);
  worker = workerModule.default;

  const storage = new Map();
  const sockets = [];
  const ctx = {
    acceptWebSocket(socket) {
      sockets.push(socket);
    },
    getWebSockets() {
      return sockets;
    },
    storage: {
      async get(key) {
        return storage.get(key);
      },
      async put(key, value) {
        storage.set(key, value);
      },
      async setAlarm() {},
    },
  };

  env = {
    DATABASE_URL: 'postgresql://test:test@fake.neon.test/loftlife',
    LOFTLIFE_SESSION_SECRET: SECRET,
    // These tests exercise the preserved city machinery, so they run as if the
    // world were reopened. The lockdown itself is asserted separately below
    // and in server/test/world-access.test.mjs.
    LOFTLIFE_WORLD_ACCESS: 'open',
  };
  durable = new workerModule.LoftLifeRealtime(ctx, env);
  env.REALTIME = {
    idFromName(name) {
      routed.push(name);
      return name;
    },
    get() {
      return { fetch: (request) => durable.fetch(request) };
    },
  };
});

after(() => {
  fs.rmSync(WORK_DIR, { recursive: true, force: true });
});

test('worker: /ws resolves city requests and rejects other city shards', async () => {
  routed.length = 0;

  const bad = await worker.fetch(websocketRequest('city:foo'), env);
  assert.equal(bad.status, 400);
  assert.deepEqual(routed, [], 'an invalid city shard must not reach a Durable Object');

  const empty = await worker.fetch(websocketRequest(''), env);
  assert.equal(empty.status, 400);

  const city = await worker.fetch(websocketRequest('city'), env);
  assert.equal(city.status, 101);
  assert.deepEqual(routed, ['city:main']);

  const world = await worker.fetch(websocketRequest('world:test-world'), env);
  assert.equal(world.status, 101);
  assert.deepEqual(routed, ['city:main', 'world:test-world']);
});

test('worker: two guests share TheCity, see movement and city chat', async () => {
  const guestA = await openGuest('Sky Visitor');
  const guestB = await openGuest('River Guest');

  const readyA = firstMessage(guestA.pair, 'ready');
  assert.equal(readyA.instance.id, 'city:main');
  assert.equal(readyA.you.isGuest, true);
  assert.equal(readyA.you.name, 'Guest User - Sky Visitor');
  assert.equal(readyA.you.voice, false, 'guest visitors never advertise private voice');

  const readyB = firstMessage(guestB.pair, 'ready');
  assert.equal(readyB.instance.id, 'city:main');
  assert.ok(readyB.players.some((player) => player.userId === guestA.session.guest.id));
  assert.equal(readyB.players.find((player) => player.userId === guestA.session.guest.id).voice, false);

  await new Promise((resolve) => setImmediate(resolve));
  const join = firstMessage(guestA.pair, 'join');
  assert.equal(join.player.name, 'Guest User - River Guest');

  // Snapshots are throttled to 10 Hz; let the join snapshot clear.
  await new Promise((resolve) => setTimeout(resolve, 120));
  await durable.webSocketMessage(
    guestB.pair.server,
    JSON.stringify({ t: 'pose', x: 14, y: 0, z: -6, yaw: 0.5, location: 'world' })
  );
  const snapshot = guestA.pair.client.messages.find(
    (message) =>
      message.t === 'snapshot' &&
      message.players.some((player) => player.userId === guestB.session.guest.id && player.x === 14)
  );
  assert.ok(snapshot, 'the first guest sees the second guest move');

  await durable.webSocketMessage(
    guestB.pair.server,
    JSON.stringify({ t: 'chat', scope: 'city', body: 'Hello from the Worker' })
  );
  const chat = guestA.pair.client.messages.find(
    (message) => message.t === 'chat' && message.body === 'Hello from the Worker'
  );
  assert.ok(chat, 'city chat is broadcast to the other guest');
  assert.equal(chat.from.isGuest, true);
  assert.equal(chat.from.displayName, 'Guest User - River Guest');
  assert.equal(chat.scopeId, 'main');

  const liveBefore = await durable.fetch(new Request('https://loftlife-internal/internal/presence?details=1'));
  const liveBeforeBody = await liveBefore.json();
  assert.equal(liveBeforeBody.online, 2, 'presence reports the two active city connections');
  assert.equal(liveBeforeBody.players.length, 2);
  const globalPresence = await durable.fetch(new Request('https://loftlife-internal/internal/party/presence-snapshot?details=1'));
  const globalPresenceBody = await globalPresence.json();
  assert.equal(globalPresenceBody.online, 2, 'global presence reconciles against the actual city sockets');
  const publicPresenceResponse = await worker.fetch(new Request(`${ORIGIN}/api/presence`), env);
  const publicPresence = await publicPresenceResponse.json();
  assert.equal(publicPresence.online, 2, 'the public HUD count comes from reconciled live sockets');

  const duplicateUpgrade = await worker.fetch(websocketRequest('city'), env);
  assert.equal(duplicateUpgrade.status, 101);
  const duplicatePair = pairs.at(-1);
  await durable.webSocketMessage(duplicatePair.server, JSON.stringify({
    t: 'hello', token: guestA.session.token, place: { kind: 'city' },
  }));
  const duplicateReady = firstMessage(duplicatePair, 'ready');
  assert.equal(duplicateReady.instance.count, 2, 'reconnecting the same account does not inflate the count');
  assert.equal(guestA.pair.server.readyState, 1, 'guest sessions may connect from a second device');
  const deduplicatedPresence = await durable.fetch(new Request('https://loftlife-internal/internal/presence'));
  assert.equal((await deduplicatedPresence.json()).online, 2);


  // Chat is throttled to one message per 700 ms before the guest scope guard.
  await new Promise((resolve) => setTimeout(resolve, 720));
  await durable.webSocketMessage(
    guestB.pair.server,
    JSON.stringify({ t: 'chat', scope: 'dm', to: 'someone', body: 'private' })
  );
  const denied = guestB.pair.client.messages.find(
    (message) => message.t === 'error' && message.code === 'forbidden'
  );
  assert.ok(denied, `guests cannot use direct messages: ${JSON.stringify(guestB.pair.client.messages)}`);

  await durable.webSocketMessage(
    guestB.pair.server,
    JSON.stringify({ t: 'voice', to: readyA.you.connId, kind: 'offer', data: {} })
  );
  assert.ok(guestB.pair.client.messages.some((message) => message.t === 'error' && message.code === 'forbidden'),
    'guest visitors cannot use voice signalling');

  await durable.webSocketMessage(
    guestB.pair.server,
    JSON.stringify({ t: 'party', action: 'create' })
  );
  assert.equal(
    guestB.pair.client.messages.filter((message) => message.t === 'error' && message.code === 'forbidden').length,
    3
  );

  const worldUpgrade = await worker.fetch(websocketRequest('world:test-world'), env);
  assert.equal(worldUpgrade.status, 101);
  const worldPair = pairs.at(-1);
  await durable.webSocketMessage(
    worldPair.server,
    JSON.stringify({ t: 'hello', token: guestB.session.token, place: { kind: 'world', worldId: 'test-world' } })
  );
  assert.equal(
    worldPair.client.messages.find((message) => message.t === 'error')?.code,
    'forbidden'
  );

  const staleAttachment = guestB.pair.server.deserializeAttachment();
  guestB.pair.server.serializeAttachment({ ...staleAttachment, lastSeen: Date.now() - 120_000 });
  await durable.alarm();
  const liveAfter = await durable.fetch(new Request('https://loftlife-internal/internal/presence?details=1'));
  const liveAfterBody = await liveAfter.json();
  assert.equal(liveAfterBody.online, 1, 'stale sockets are removed from the live player count');
  assert.equal(liveAfterBody.players[0].userId, guestA.session.guest.id);
  assert.ok(duplicatePair.client.messages.some((message) => message.t === 'leave' && message.connId === readyB.you.connId),
    'remaining players receive the stale player leave event');
});

test('worker: scheduled transit and intercity gateways are exposed without AI cars', async () => {
  const transitResponse = await worker.fetch(new Request(`${ORIGIN}/api/transit`), env);
  assert.equal(transitResponse.status, 200);
  const transit = await transitResponse.json();
  assert.ok(transit.lines.filter((line) => line.kind === 'bus').length >= 3);
  assert.ok(transit.lines.filter((line) => line.kind === 'rail').length >= 2);
  assert.deepEqual(transit.taxis, [], 'taxi destination data is not exposed as an active fleet');
  assert.ok(transit.hubs.some((hub) => hub.id === 'central-station'));

  const destinationsResponse = await worker.fetch(
    new Request(`${ORIGIN}/api/travel/destinations`),
    env
  );
  assert.equal(destinationsResponse.status, 200);
  const destinations = await destinationsResponse.json();
  assert.ok(destinations.city.length >= 4);
  assert.deepEqual(destinations.worlds, [], 'guests cannot list player worlds');

  // Flip the same env binding to the shipping default: the worker must stop
  // advertising city destinations to the public.
  env.LOFTLIFE_WORLD_ACCESS = 'restricted';
  try {
    const lockedResponse = await worker.fetch(
      new Request(`${ORIGIN}/api/travel/destinations`),
      env
    );
    assert.equal(lockedResponse.status, 200);
    const locked = await lockedResponse.json();
    assert.deepEqual(
      locked.city.map((entry) => entry.location),
      ['lobby'],
      'only the hotel remains reachable while the streets are closed'
    );
    assert.equal(locked.worldAccess.allowed, false);
    assert.equal(locked.worldAccess.title, 'THE CITY IS UNDER DEVELOPMENT');
  } finally {
    env.LOFTLIFE_WORLD_ACCESS = 'open';
  }

  const guest = await openGuest('Transit Guest');
  const snapshot = guest.pair.client.messages.filter((message) => message.t === 'snapshot').at(-1);
  assert.ok(snapshot, 'the city sends a vehicle snapshot');
  assert.ok(snapshot.vehicles.some((vehicle) => vehicle.kind === 'bus'));
  assert.ok(snapshot.vehicles.some((vehicle) => vehicle.kind === 'rail'));
  assert.equal(snapshot.vehicles.some((vehicle) => vehicle.kind === 'taxi'), false);

  const travelGuest = await openGuest('Rail Guest');
  const hub = transit.hubs.find((entry) => entry.id === 'central-station');
  await durable.webSocketMessage(
    travelGuest.pair.server,
    JSON.stringify({ t: 'pose', x: hub.x, y: 0, z: hub.z, yaw: 0, location: 'world' })
  );
  await durable.webSocketMessage(
    travelGuest.pair.server,
    JSON.stringify({ t: 'travel', action: 'start', mode: 'rail', destinationId: 'city-plaza' })
  );
  const boarding = travelGuest.pair.client.messages.find(
    (message) => message.t === 'travel' && message.action === 'boarding'
  );
  assert.ok(boarding, 'boarding a server-owned intercity journey');
  assert.equal(boarding.journey.destination.id, 'city-plaza');
  assert.ok(boarding.journey.arriveAt > boarding.journey.departAt);
});
