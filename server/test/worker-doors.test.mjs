/**
 * Durable Object door synchronisation acceptance tests.
 *
 * Bundles the shipping `src/cloudflare/realtime.ts` Durable Object and drives
 * it in-process with a Neon `/sql` stub, a durable-storage double and fake
 * sockets. Covers:
 *   - lobby + own-suite doors present in `ready`
 *   - owner lock broadcast to every player in the instance
 *   - a non-owner cannot unlock or open a locked suite door
 *   - administrative roles can unlock any door
 *   - lock state survives a fresh Durable Object instance using the same
 *     durable storage (eviction / re-instantiation)
 *   - unknown door ids and malformed actions are rejected explicitly
 *
 * This exercises the deployed class, but it is not a live workerd/Neon test.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { doorInteractionPoints } from '../../shared/doors.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WORK_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-worker-doors-'));
const SECRET = 'worker-doors-secret-0123456789abcdef';
const ORIGIN = 'https://loftlife.test';
const INSTANCE = 'city:main';

const realFetch = globalThis.fetch;
const NativeResponse = globalThis.Response;

const db = {
  accounts: [],
  sessions: [],
  suites: [],
};

function sqlResponse(fields, rows, command = 'SELECT') {
  return new Response(JSON.stringify({ fields, rows, rowCount: rows.length, command }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

/** Minimal Neon HTTP endpoint: only the queries this DO issues in the tests. */
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input.url;
  if (!url.endsWith('/sql')) return realFetch(input, init);
  const body = JSON.parse(String(init?.body ?? '{}'));
  const query = String(body.query ?? '');
  const params = body.params ?? [];
  const text = (fields, rows, command) =>
    sqlResponse(fields.map((name) => ({ name, dataTypeID: 25 })), rows, command);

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
  if (/SELECT number FROM ll_suites WHERE owner_id=\$1/i.test(query)) {
    const suite = db.suites.find((row) => row.owner_id === params[0]);
    return text(['number'], suite ? [[suite.number]] : []);
  }
  if (/FROM ll_suites s/i.test(query) && /WHERE s\.number = \$1/i.test(query)) {
    const suite = db.suites.find((row) => row.number === params[0]);
    if (!suite) {
      return text(
        ['owner_id', 'number', 'floor', 'name', 'items_json', 'surfaces_json', 'mood', 'display_name', 'avatar_json'],
        []
      );
    }
    return text(
      ['owner_id', 'number', 'floor', 'name', 'items_json', 'surfaces_json', 'mood', 'display_name', 'avatar_json'],
      [[
        suite.owner_id,
        suite.number,
        suite.floor,
        suite.name,
        '[]',
        '{}',
        'morning',
        suite.display_name,
        null,
      ]]
    );
  }
  if (/FROM ll_blocks/i.test(query)) return text(['?column?'], []);
  if (/FROM ll_world_collaborators/i.test(query)) return text(['user_id', 'role'], []);
  return sqlResponse([], [], 'OK');
};

class FakeSocket {
  static OPEN = 1;
  constructor() {
    this.readyState = FakeSocket.OPEN;
    this.messages = [];
    this.attachment = undefined;
    this.closeInfo = null;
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

function pair() {
  const client = new FakeSocket();
  const server = new FakeSocket();
  server.send = (data) => client.messages.push(JSON.parse(String(data)));
  server.close = (code, reason) => {
    server.readyState = 3;
    server.closeInfo = { code, reason };
  };
  return { client, server };
}

function storageContext(store = new Map()) {
  const sockets = [];
  return {
    store,
    sockets,
    acceptWebSocket(socket) {
      sockets.push(socket);
    },
    getWebSockets() {
      return sockets.filter((socket) => socket.readyState === FakeSocket.OPEN);
    },
    storage: {
      async get(key) {
        return store.get(key);
      },
      async put(key, value) {
        store.set(key, value);
      },
      async setAlarm() {},
      async getAlarm() {
        return null;
      },
    },
  };
}

let RealtimeDo;
let env;

/** A Durable Object instance plus a socket helper sharing one storage map. */
function makeDo(store = new Map()) {
  const ctx = storageContext(store);
  const instance = new RealtimeDo(ctx, env);
  async function connect(token) {
    const sockets = pair();
    ctx.acceptWebSocket(sockets.server);
    sockets.server.serializeAttachment({ instanceId: INSTANCE, pending: true, pendingSince: Date.now() });
    await instance.webSocketMessage(
      sockets.server,
      JSON.stringify({ t: 'hello', token, place: { kind: 'city' } })
    );
    return sockets;
  }
  async function send(sockets, payload) {
    await instance.webSocketMessage(sockets.server, JSON.stringify(payload));
  }
  return { instance, ctx, connect, send, store };
}

const firstMessage = (sockets, type) => sockets.client.messages.find((message) => message.t === type);
const lastMessage = (sockets, type) =>
  [...sockets.client.messages].reverse().find((message) => message.t === type);

async function createAccount(handle, role = 'player') {
  const { signAuthToken, sha256Hex } = await import('../../shared/auth-core.mjs');
  const id = `usr_${handle}`;
  db.accounts.push({
    id,
    handle,
    email: `${handle}@example.test`,
    display_name: `${handle[0].toUpperCase()}${handle.slice(1)}`,
    role,
    suspended_until: 0,
  });
  const sid = globalThis.crypto.randomUUID();
  const issuedAt = Math.floor(Date.now() / 1000);
  const exp = issuedAt + 3600;
  db.sessions.push({ jti_hash: await sha256Hex(sid), account_id: id, expires_at: exp * 1000 });
  const token = await signAuthToken(
    { sub: id, handle, role, name: handle, sid, iat: issuedAt, exp },
    SECRET
  );
  return { id, token };
}

before(async () => {
  const outfile = path.join(WORK_DIR, 'realtime.mjs');
  execFileSync(
    path.join(ROOT, 'node_modules', '.bin', 'esbuild'),
    [
      path.join(ROOT, 'src/cloudflare/realtime.ts'),
      '--bundle',
      '--format=esm',
      '--platform=node',
      '--log-level=warning',
      `--outfile=${outfile}`,
    ],
    { cwd: ROOT, stdio: 'inherit' }
  );
  const module = await import(pathToFileURL(outfile).href);
  RealtimeDo = module.LoftLifeRealtime;
  env = {
    DATABASE_URL: 'postgresql://test:test@fake.neon.test/loftlife',
    LOFTLIFE_SESSION_SECRET: SECRET,
  };
  assert.equal(typeof RealtimeDo, 'function');
});

test('door: ready lists public lobby doors and the owner suite + bathroom', async () => {
  const alice = await createAccount('dooralice');
  db.suites.push({
    owner_id: alice.id,
    number: '402',
    floor: 4,
    name: 'Alice Suite',
    display_name: 'Alice',
  });
  const city = makeDo();
  const sockets = await city.connect(alice.token);
  const ready = firstMessage(sockets, 'ready');
  assert.ok(ready, JSON.stringify(sockets.client.messages));
  const ids = new Set((ready.doors ?? []).map((door) => door.id));
  assert.ok(ids.has('lobby:fashion'), 'Floor 1 doors are public and always described');
  assert.ok(ids.has('lobby:dining'));
  assert.ok(ids.has('lobby:entertainment'));
  assert.ok(ids.has('lobby:lifestyle'));
  assert.ok(ids.has('lobby:restrooms'));
  assert.ok(ids.has('suite-entry:402'), 'the owner suite door is described');
  assert.ok(ids.has('suite-bath:402'), 'the ensuite bathroom door is described');
  const suite = ready.doors.find((door) => door.id === 'suite-entry:402');
  assert.equal(suite.locked, false, 'suite doors start unlocked');
  assert.equal(suite.ownerId, alice.id, 'ownership is resolved server-side');
});

test('door: owner lock reaches every player, non-owner is rejected, admin may unlock', async () => {
  const alice = await createAccount('lockalice');
  const bob = await createAccount('lockbob');
  const admin = await createAccount('lockadmin', 'admin');
  db.suites.push({
    owner_id: alice.id,
    number: '405',
    floor: 4,
    name: 'Alice Suite',
    display_name: 'Alice',
  });
  const city = makeDo();
  const a = await city.connect(alice.token);
  const b = await city.connect(bob.token);
  const point = doorInteractionPoints('suite-entry:405').find((p) => p.location === 'hallway');
  for (const socket of [a, b]) {
    await city.send(socket, { t: 'pose', x: point.x, y: 0, z: point.z, yaw: 0, location: 'hallway' });
  }

  await city.send(a, { t: 'door', doorId: 'suite-entry:405', action: 'open' });
  assert.equal(lastMessage(a, 'door')?.door.open, true);
  assert.equal(lastMessage(b, 'door')?.door.open, true, 'open state is shared');
  assert.equal(lastMessage(b, 'door')?.door.revision, 1);

  await city.send(a, { t: 'door', doorId: 'suite-entry:405', action: 'lock' });
  const lockedForAlice = lastMessage(a, 'door')?.door;
  const lockedForBob = lastMessage(b, 'door')?.door;
  assert.equal(lockedForAlice?.locked, true);
  assert.equal(lockedForAlice?.open, false, 'locking closes the leaf');
  assert.equal(lockedForBob?.locked, true, 'the visitor sees the same locked door');
  assert.equal(lockedForBob?.revision, 2);

  await city.send(b, { t: 'door', doorId: 'suite-entry:405', action: 'unlock' });
  const denied = lastMessage(b, 'door_error');
  // The shared domain reports a refused action on a locked door as 'locked';
  // either code proves the authority refused it.
  assert.ok(['locked', 'forbidden'].includes(denied?.code), JSON.stringify(denied));
  assert.match(String(denied?.message), /owner|locked/i);
  assert.equal(lastMessage(b, 'door')?.door.locked, true, 'a rejected action changes nothing');

  await city.send(b, { t: 'door', doorId: 'suite-entry:405', action: 'open' });
  const blocked = lastMessage(b, 'door_error');
  assert.equal(blocked?.code, 'locked');
  assert.equal(blocked?.doorId, 'suite-entry:405');

  const staff = await city.connect(admin.token);
  await city.send(staff, { t: 'pose', x: point.x, y: 0, z: point.z, yaw: 0, location: 'hallway' });
  await city.send(staff, { t: 'door', doorId: 'suite-entry:405', action: 'unlock' });
  assert.equal(lastMessage(staff, 'door')?.door.locked, false, 'admin access unlocks');
  assert.equal(lastMessage(alice ? a : a, 'door')?.door.locked, false);
  assert.equal(lastMessage(b, 'door')?.door.locked, false, 'all observers converge');
});

test('door: a locked suite survives a fresh Durable Object instance', async () => {
  const alice = await createAccount('persisticalice');
  const observer = await createAccount('persistobserver');
  db.suites.push({
    owner_id: alice.id,
    number: '409',
    floor: 4,
    name: 'Alice Suite',
    display_name: 'Alice',
  });
  const store = new Map();
  const first = makeDo(store);
  const a = await first.connect(alice.token);
  const point = doorInteractionPoints('suite-entry:409').find((p) => p.location === 'hallway');
  await first.send(a, { t: 'pose', x: point.x, y: 0, z: point.z, yaw: 0, location: 'hallway' });
  await first.send(a, { t: 'door', doorId: 'suite-entry:409', action: 'lock' });
  assert.equal(lastMessage(a, 'door')?.door.locked, true);
  assert.ok(store.get('door-states'), 'door state is written to durable storage');

  // A fresh instance reads the same durable storage, as after eviction.
  const second = makeDo(store);
  const o = await second.connect(observer.token);
  const ready = firstMessage(o, 'ready');
  const persisted = (ready?.doors ?? []).find((door) => door.id === 'suite-entry:409');
  assert.ok(persisted, 'the persisted door is described after re-instantiation');
  assert.equal(persisted.locked, true, 'the door is still locked');

  const a2 = await second.connect(alice.token);
  await second.send(a2, { t: 'pose', x: point.x, y: 0, z: point.z, yaw: 0, location: 'hallway' });
  await second.send(a2, { t: 'door', doorId: 'suite-entry:409', action: 'unlock' });
  assert.equal(lastMessage(a2, 'door')?.door.locked, false);
  assert.equal(lastMessage(o, 'door')?.door.locked, false);
  assert.equal(second.store.get('door-states')['suite-entry:409'].locked, false);
});

test('door: unknown ids and malformed actions are rejected explicitly', async () => {
  const alice = await createAccount('baddoor');
  const city = makeDo();
  const a = await city.connect(alice.token);

  await city.send(a, { t: 'door', doorId: 'suite-entry:999', action: 'lock' });
  assert.equal(lastMessage(a, 'door_error')?.code, 'not_found');

  await city.send(a, { t: 'door', doorId: 'lobby:lounge', action: 'teleport' });
  assert.equal(lastMessage(a, 'door_error')?.code, 'bad_request');

  await city.send(a, { t: 'door', doorId: 'lobby:atrium', action: 'open' });
  assert.equal(lastMessage(a, 'door_error')?.code, 'not_found', 'a lobby id that is not a real door is not addressable');
});
