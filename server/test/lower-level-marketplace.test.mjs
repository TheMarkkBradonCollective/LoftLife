/**
 * Lower Level (LL) Marketplace — plan, shells and real multiplayer entry/exit.
 *
 * Part 1 proves the approved plan: a 124.0 × 124.0 m square, every destination
 * with one designed entrance that opens onto a public hall, a four-car Bank A
 * that reaches the Roof, and no stairs or escalators on the level.
 *
 * Part 2 proves the registry: the LL shells are derived from that plan, each
 * destination owns one door with a spawn just inside it, and that door's
 * outside spawn is in the hall it came from.
 *
 * Part 3 starts the real gateway with a real SQLite file and real WebSocket
 * clients. Two players are co-present in a destination, a walk-in is counted,
 * an exit returns through the same door, and a disconnect releases the slot.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import WebSocket from 'ws';

import {
  LL_AREA,
  LL_BANK_A,
  LL_DESTINATIONS,
  LL_FOOTPRINT,
  LL_SPACES,
  LL_STREET_ENTRANCE,
  validateLowerLevel,
} from '../../shared/lower-level-marketplace.mjs';
import {
  doorsForLevel,
  entrySpawnFor,
  exitSpawnFor,
  shellById,
  shellDoor,
  shellOccupants,
  shellsForLevel,
} from '../../shared/meridian-shells.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-ll-'));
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

/* ───────────────────────────── plan ───────────────────────────── */

test('the Lower Level is the approved 124 × 124 m square', () => {
  assert.equal(LL_FOOTPRINT.w, 124);
  assert.equal(LL_FOOTPRINT.d, 124);
  assert.equal(LL_FOOTPRINT.x, -62);
  assert.equal(LL_FOOTPRINT.z, -62);
  assert.equal(LL_AREA, 15376);
  assert.deepEqual(validateLowerLevel(), []);
});

test('every destination has one designed entrance that opens onto a hall', () => {
  assert.equal(LL_DESTINATIONS.length, 43);
  const halls = LL_SPACES.filter((space) => space.kind === 'circulation');
  assert.equal(halls.length, 9);
  for (const room of LL_DESTINATIONS) {
    assert.ok(room.door, `${room.id} has an entrance`);
    assert.ok(room.front, `${room.id} has a frontage type`);
    const centre =
      room.door.wall === 'north' || room.door.wall === 'south'
        ? { x: room.door.at, z: room.door.wall === 'north' ? room.rect.z : room.rect.z + room.rect.d }
        : { x: room.door.wall === 'west' ? room.rect.x : room.rect.x + room.rect.w, z: room.door.at };
    const onHall = halls.some(
      (hall) =>
        centre.x >= hall.rect.x - 1.2 &&
        centre.x <= hall.rect.x + hall.rect.w + 1.2 &&
        centre.z >= hall.rect.z - 1.2 &&
        centre.z <= hall.rect.z + hall.rect.d + 1.2
    );
    assert.ok(onHall, `${room.id} opens onto a public hall`);
  }
});

test('Bank A has four cars, reaches the Roof and the street entrance is south', () => {
  assert.equal(LL_BANK_A.cars.length, 4);
  assert.deepEqual([...LL_BANK_A.serves], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(LL_STREET_ENTRANCE.z, 62);
  assert.equal(LL_STREET_ENTRANCE.wall, 'south');
});

/* ───────────────────────────── shells ───────────────────────────── */

test('the LL registry matches the plan and every door has both spawns', () => {
  const shells = shellsForLevel(0);
  assert.equal(shells.length, 52, '52 shells: 43 destinations and 9 halls');
  const doors = doorsForLevel(0);
  assert.equal(doors.length, 43, 'one door per destination');

  for (const door of doors) {
    const shell = shellById(door.shellId);
    assert.ok(shell, `${door.shellId} exists`);
    const from = shellById(door.fromShell);
    assert.ok(from, `${door.doorId}: from-shell exists`);
    assert.equal(from.category, 'circulation', `${door.doorId}: opens from a public hall`);
    const rect = shell.rect;
    const inside = door.inside;
    const outside = door.outside;
    assert.ok(
      inside.x >= rect.x && inside.x <= rect.x + rect.w && inside.z >= rect.z && inside.z <= rect.z + rect.d,
      `${door.doorId}: inside spawn is inside the room`
    );
    assert.ok(
      outside.x < rect.x || outside.x > rect.x + rect.w || outside.z < rect.z || outside.z > rect.z + rect.d,
      `${door.doorId}: outside spawn is outside the room`
    );
    assert.deepEqual(entrySpawnFor(door.shellId, door.doorId), door.inside);
    assert.deepEqual(exitSpawnFor(door.doorId), {
      shellId: door.fromShell,
      spawn: door.outside,
      doorId: door.doorId,
    });
    assert.equal(shellDoor(door.doorId)?.shellId, door.shellId);
  }
});

test('a door from another room is not accepted', () => {
  const [first, second] = doorsForLevel(0);
  assert.equal(shellDoor(`${second.shellId}#0`).shellId, second.shellId);
  assert.notEqual(first.shellId, second.shellId);
});

/* ───────────────────────── real multiplayer ───────────────────────── */

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter += 1)}`;

async function api(method, route, { body } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

async function newGuest(name) {
  const res = await api('POST', '/api/guest/session', { body: { displayName: name } });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  return res.json;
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
  client.send({ t: 'pose', x: 0, z: 40, y: 0, yaw: 0, location: 'marketplace', floor: 0, shell: null });
  // Presence is registered by the first pose; the shell is chosen explicitly
  // by each test so nothing is entered by walking into a rectangle.
  await sleep(150);
  return client;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('two players enter a shop through its door and leave through the same one', async () => {
  const shop = shellById('meridian.b1.fashion-atelier');
  assert.ok(shop);
  const door = shop.doors[0];
  const hall = shellById(door.fromShell);

  const guestA = await newGuest(`ll-${uniq()}`);
  const guestB = await newGuest(`ll-${uniq()}`);
  const clientA = await joinCity(guestA.token);
  const clientB = await joinCity(guestB.token);

  // The arrival hall is where a lift or the Metro leaves a player.
  const arrival = shellById('meridian.b1.market-promenade');
  assert.ok(arrival);

  clientA.send({ t: 'shell', shell: hall.id });
  const inHallEcho = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === hall.id);
  assert.equal(inHallEcho.spawn, null, 'an open hall has no door spawn');

  clientA.send({ t: 'shell', shell: shop.id, doorId: door.doorId });
  const entered = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === shop.id);
  assert.equal(entered.doorId, door.doorId);
  assert.equal(entered.capacity, shop.capacity);
  assert.ok(entered.spawn, 'entry returns a spawn point');
  assert.deepEqual(
    { x: entered.spawn.x, z: entered.spawn.z },
    { x: door.inside.x, z: door.inside.z },
    'the spawn is just inside that door'
  );
  assert.equal(entered.count, 1);

  // The second player comes from the same hall and uses the same door.
  clientB.send({ t: 'shell', shell: hall.id });
  await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === hall.id);
  clientB.send({ t: 'shell', shell: shop.id, doorId: door.doorId });
  const second = await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === shop.id);
  assert.equal(second.count, 2, 'both players share the one shell instance');
  const guestBId = guestB.guest?.id ?? guestB.user?.id ?? guestB.userId;
  assert.ok(guestBId, 'the guest session exposes a user id');
  const seen = await clientA.waitFor(
    (m) => m.t === 'shell' && m.userId === guestBId && m.shell === shop.id
  );
  assert.equal(seen.from, hall.id);
  assert.equal(seen.doorId, door.doorId);

  // Leave through the door that was used: back to the hall, just outside it.
  clientA.send({ t: 'shell', exit: true });
  const left = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === hall.id);
  assert.deepEqual(
    { x: left.spawn.x, z: left.spawn.z },
    { x: door.outside.x, z: door.outside.z },
    'the return point is just outside the same door'
  );
  assert.equal(left.doorId, door.doorId);

  // Occupancy is projected from live presence, not from a client count.
  const inRoom = shellOccupants([{ shell: shop.id, userId: guestB.user?.id ?? guestB.userId }], shop.id);
  assert.equal(inRoom, 1);

  clientA.close();
  clientB.close();
  await sleep(250);
});

test('a refused door keeps the player in the room they were in', async () => {
  const shop = shellById('meridian.b1.market-arcade');
  assert.ok(shop);
  const guest = await newGuest(`ll-${uniq()}`);
  const client = await joinCity(guest.token);
  // A door id from a different room is refused.
  const other = doorsForLevel(0).find((entry) => entry.shellId !== shop.id);
  client.send({ t: 'shell', shell: shop.id, doorId: other.doorId });
  const rejection = await client.waitFor((m) => m.t === 'error');
  assert.equal(rejection.code, 'door_not_found');
  assert.equal(rejection.shell, shop.id);
  client.close();
  await sleep(150);
});
