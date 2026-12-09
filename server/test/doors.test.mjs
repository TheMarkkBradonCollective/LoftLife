import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

// The gateway owns a SQLite file. Point it at a throwaway directory before the
// db module is imported, so tests never read or write the real data dir.
process.env.LOFTLIFE_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), 'loftlife-doors-'));

const { db } = await import('../../server/db.mjs');
await import('../../server/guests.mjs');
const {
  applyDoorActionForPlayer,
  doorBroadcast,
  isKnownDoorId,
  listDoorStates,
} = await import('../../server/doors.mjs');
const {
  doorInteractionPoints,
  sanitizeDoorRequest,
  suiteDoorId,
  bathroomDoorId,
  housekeepingDoorId,
} = await import('../../shared/doors.mjs');
const { HOTEL_TOTAL_ROOMS } = await import('../../shared/hotel-layout.mjs');

const CREATED = Date.now();

function seedUser(id, handle, role = 'player') {
  db.prepare(
    `INSERT INTO users (id, handle, email, password_hash, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, handle, `${handle}@example.test`, 'x', role, CREATED);
  db.prepare(
    `INSERT INTO profiles (user_id, display_name, avatar_json, bio, updated_at)
     VALUES (?, ?, '{}', '', ?)`
  ).run(id, handle, CREATED);
}

function seedSuite(id, ownerId, number, floor) {
  db.prepare(
    `INSERT INTO suites (id, owner_id, number, floor, name, items_json, surfaces_json, mood, is_public, updated_at)
     VALUES (?, ?, ?, ?, 'Suite', '[]', '{}', 'morning', 0, ?)`
  ).run(id, ownerId, number, floor, CREATED);
}

seedUser('u_owner', 'Dre');
seedUser('u_other', 'Mya');
seedUser('u_admin', 'Mod', 'admin');
seedSuite('s_402', 'u_owner', '402', 4);
db.prepare(
  `INSERT INTO guest_sessions (token_hash, guest_id, display_name, created_at, expires_at, guest_room_number)
   VALUES ('hash', 'g_1', 'Guest User - Sam', ?, ?, '801')`
).run(CREATED, CREATED + 60 * 60 * 1000);

const owner = { userId: 'u_owner', isGuest: false, name: 'Dre' };
const other = { userId: 'u_other', isGuest: false, name: 'Mya' };
const admin = { userId: 'u_admin', isGuest: false, name: 'Mod', role: 'admin' };
const guest = { userId: 'g_1', isGuest: true, name: 'Guest User - Sam', guestRoom: '801' };

const ENTRY = suiteDoorId('402');
const BATH = bathroomDoorId('402');

// Each test starts from the persisted defaults, so ordering can never make a
// later test pass or fail because an earlier one left a door open.
test.beforeEach(() => {
  db.exec('DELETE FROM door_states');
});

function stateOf(player, doorId) {
  return listDoorStates(player).find((door) => door.id === doorId) ?? null;
}

test('the catalog covers every suite, both doors, the lobby and housekeeping', () => {
  const doors = listDoorStates(owner);
  // Every suite has an entry and an ensuite door, Floor 1 has four wing
  // openings, the atrium restroom and 24 destinations, and Level 7 has the one
  // housekeeping store.
  // 269 booked room slots x 2, 29 Floor 1 doors, one housekeeping store.
  assert.equal(doors.length, 568);
  assert.ok(isKnownDoorId(ENTRY));
  assert.ok(isKnownDoorId(BATH));
  for (const id of [
    'lobby:fashion',
    'lobby:dining',
    'lobby:entertainment',
    'lobby:lifestyle',
    'lobby:restrooms',
    'meridian.l1.fashion-atelier',
    'meridian.l1.life-home',
  ]) {
    assert.ok(isKnownDoorId(id), id);
  }
  assert.equal(isKnownDoorId('lobby:lounge'), false, 'the old lounge door id is retired');
  assert.equal(isKnownDoorId('lobby:restaurant'), false, 'the old restaurant door id is retired');
  assert.ok(isKnownDoorId(housekeepingDoorId(7)));
  assert.equal(isKnownDoorId(housekeepingDoorId(4)), false);
  assert.equal(isKnownDoorId('suite-entry:999'), false);
});

test('ownership is resolved from the suite record, not the client', () => {
  const entry = stateOf(owner, ENTRY);
  assert.equal(entry.ownerId, 'u_owner');
  assert.equal(entry.ownerName, 'Dre');
  assert.equal(stateOf(other, ENTRY).ownerId, 'u_owner');
  // A vacant suite has no owner and can only be managed by staff.
  assert.equal(stateOf(owner, suiteDoorId('403')).ownerId, null);
});

test('the owner can lock and unlock their suite and bathroom; lock closes it', () => {
  const opened = applyDoorActionForPlayer(owner, ENTRY, 'open');
  assert.equal(opened.ok, true);
  assert.equal(opened.state.open, true);

  const locked = applyDoorActionForPlayer(owner, ENTRY, 'lock');
  assert.equal(locked.ok, true);
  assert.equal(locked.state.locked, true);
  assert.equal(locked.state.open, false, 'locking closes the leaf');
  assert.ok(locked.state.revision > opened.state.revision);

  const unlocked = applyDoorActionForPlayer(owner, ENTRY, 'unlock');
  assert.equal(unlocked.ok, true);
  assert.equal(unlocked.state.locked, false);
  assert.ok(unlocked.state.revision > locked.state.revision);

  const bathLocked = applyDoorActionForPlayer(owner, BATH, 'lock');
  assert.equal(bathLocked.ok, true);
  assert.equal(stateOf(owner, BATH).locked, true);
  assert.equal(applyDoorActionForPlayer(owner, BATH, 'unlock').ok, true);
});

test('a stranger cannot open, enter, unlock or override a locked suite door', () => {
  assert.equal(applyDoorActionForPlayer(owner, ENTRY, 'lock').ok, true);
  const attempts = ['open', 'enter', 'unlock'];
  for (const action of attempts) {
    const result = applyDoorActionForPlayer(other, ENTRY, action);
    assert.equal(result.ok, false, `${action} must be refused`);
    assert.equal(result.error, 'locked');
  }
  assert.equal(applyDoorActionForPlayer(other, ENTRY, 'lock').ok, false);
  const state = stateOf(other, ENTRY);
  assert.equal(state.locked, true);
  assert.equal(state.open, false);
});

test('staff have administrative access to any door', () => {
  assert.equal(applyDoorActionForPlayer(owner, ENTRY, 'lock').ok, true);
  assert.equal(stateOf(owner, ENTRY).locked, true);
  const unlocked = applyDoorActionForPlayer(admin, ENTRY, 'unlock');
  assert.equal(unlocked.ok, true);
  assert.equal(unlocked.state.locked, false);
  assert.equal(applyDoorActionForPlayer(admin, ENTRY, 'open').ok, true);
  assert.equal(applyDoorActionForPlayer(owner, ENTRY, 'close').ok, true);
});

test('locking closes an open door for everyone in the instance', () => {
  assert.equal(applyDoorActionForPlayer(owner, ENTRY, 'open').ok, true);
  assert.equal(stateOf(other, ENTRY).open, true);
  const locked = applyDoorActionForPlayer(owner, ENTRY, 'lock');
  assert.equal(locked.ok, true);
  assert.equal(stateOf(other, ENTRY).open, false);
  assert.equal(doorBroadcast(locked.state).locked, true);
});

test('housekeeping starts locked and needs staff or a key to enter', () => {
  const id = housekeepingDoorId(7);
  const state = stateOf(other, id);
  assert.equal(state.locked, true);
  assert.equal(applyDoorActionForPlayer(other, id, 'enter').ok, false);
  assert.equal(applyDoorActionForPlayer(admin, id, 'unlock').ok, true);
  assert.equal(applyDoorActionForPlayer(other, id, 'enter').ok, true);
});

test('public lobby doors are open to everyone and lockable only by staff', () => {
  const id = 'lobby:restrooms';
  assert.equal(stateOf(other, id).public, true);
  assert.equal(applyDoorActionForPlayer(other, id, 'open').ok, true);
  assert.equal(applyDoorActionForPlayer(other, id, 'lock').ok, false, 'no owner to manage it');
  assert.equal(applyDoorActionForPlayer(other, id, 'close').ok, true);
  assert.equal(applyDoorActionForPlayer(admin, id, 'lock').ok, true);
  assert.equal(applyDoorActionForPlayer(other, id, 'open').ok, false);
  assert.equal(applyDoorActionForPlayer(admin, id, 'unlock').ok, true);
  assert.equal(applyDoorActionForPlayer(other, id, 'open').ok, true);
});

test('a guest owns their live guest room and can lock it', () => {
  const id = suiteDoorId('801');
  assert.equal(stateOf(other, id).ownerId, 'g_1');
  assert.equal(applyDoorActionForPlayer(guest, id, 'lock').ok, true);
  const refused = applyDoorActionForPlayer(other, id, 'open');
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'locked');
  assert.equal(applyDoorActionForPlayer(guest, id, 'unlock').ok, true);
  assert.equal(applyDoorActionForPlayer(other, id, 'open').ok, true);
});

test('locked state persists across reads (leaving and returning keeps the door locked)', () => {
  assert.equal(applyDoorActionForPlayer(owner, ENTRY, 'lock').ok, true);
  const afterReturn = stateOf(owner, ENTRY);
  assert.equal(afterReturn.locked, true);
  assert.equal(afterReturn.open, false);
  const row = db.prepare('SELECT locked, open FROM door_states WHERE door_id = ?').get(ENTRY);
  assert.equal(row.locked, 1);
  assert.equal(row.open, 0);
  assert.equal(applyDoorActionForPlayer(owner, ENTRY, 'unlock').ok, true);
});

test('unknown or malformed door ids never reach the table', () => {
  assert.equal(applyDoorActionForPlayer(owner, 'suite-entry:999', 'open').ok, false);
  assert.equal(applyDoorActionForPlayer(owner, 'suite-entry:abc', 'open').ok, false);
  assert.equal(applyDoorActionForPlayer(owner, 'lobby:nowhere', 'open').ok, false);
  assert.equal(applyDoorActionForPlayer(owner, 'window:1', 'open').ok, false);
  assert.equal(applyDoorActionForPlayer(owner, 'suite-entry:402', 'explode').ok, false);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM door_states WHERE door_id IN ('suite-entry:999','window:1')").get().n,
    0
  );
});

/* ------------------------------------------------------------------ */
/* End-to-end: two real clients on the real gateway                     */
/* ------------------------------------------------------------------ */

let startServer;
let closeDb;
let server;
let port;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb } = await import('../db.mjs'));
  const started = await startServer({ port: 0 });
  server = started.server;
  port = started.port;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb?.();
});

let counter = 0;

async function register(prefix) {
  const handle = `${prefix}${Date.now().toString(36)}${(counter += 1)}`;
  const response = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      handle,
      email: `${handle}@example.test`,
      password: 'correct-horse-battery',
      displayName: handle,
    }),
  });
  const text = await response.text();
  assert.equal(response.status, 201, text);
  return JSON.parse(text);
}

function connect(token) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws?instance=city`);
  const inbox = [];
  const waiters = [];
  const ready = new Promise((resolve) => {
    socket.on('message', (raw) => {
      const message = JSON.parse(String(raw));
      inbox.push(message);
      for (let index = waiters.length - 1; index >= 0; index -= 1) {
        if (waiters[index].match(message)) {
          waiters[index].resolve(message);
          waiters.splice(index, 1);
        }
      }
      if (message.t === 'ready') resolve(message);
    });
  });
  const opened = new Promise((resolve) => socket.on('open', resolve));
  return {
    socket,
    ready,
    async hello() {
      await opened;
      socket.send(JSON.stringify({ t: 'hello', token, place: { kind: 'city' } }));
      return ready;
    },
    send(message) {
      socket.send(JSON.stringify(message));
    },
    waitFor(match, timeout = 2500) {
      const existing = inbox.find(match);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timed out waiting for a door message')), timeout);
        waiters.push({
          match,
          resolve: (message) => {
            clearTimeout(timer);
            resolve(message);
          },
        });
      });
    },
    close() {
      socket.close();
    },
  };
}

test('two clients share one authoritative door state', async () => {
  const a = await register('doora');
  const b = await register('doorb');
  const clientA = connect(a.token);
  const clientB = connect(b.token);
  try {
    const readyA = await clientA.hello();
    const readyB = await clientB.hello();
    assert.ok(Array.isArray(readyA.doors) && readyA.doors.length > 0, 'ready carries the door catalog');
    const suiteA = readyA.doors.find(
      (door) => door.kind === 'suite' && door.ownerId === a.user.id
    );
    assert.ok(suiteA, 'the owner sees their own suite door');
    const seenByB = readyB.doors.find((door) => door.id === suiteA.id);
    assert.equal(seenByB.ownerId, a.user.id, 'the other client sees the same ownership');

    // Both players are in the floor 4 hallway, within the suite door's range.
    const point = doorInteractionPoints(suiteA.id).find((p) => p.location === 'hallway');
    assert.ok(point, 'a suite door has a hallway interaction point');
    for (const client of [clientA, clientB]) {
      client.send({ t: 'pose', x: point.x, z: point.z, location: 'hallway', zone: 'city/hotel/hallway' });
    }
    await new Promise((resolve) => setTimeout(resolve, 150));

    clientA.send({ t: 'door', doorId: suiteA.id, action: 'lock' });
    const lockedForA = await clientA.waitFor((m) => m.t === 'door' && m.door.id === suiteA.id);
    const lockedForB = await clientB.waitFor((m) => m.t === 'door' && m.door.id === suiteA.id);
    assert.equal(lockedForA.door.locked, true);
    assert.equal(lockedForB.door.locked, true, 'both clients see the lock');

    clientB.send({ t: 'door', doorId: suiteA.id, action: 'open' });
    const refused = await clientB.waitFor((m) => m.t === 'door_error' && m.doorId === suiteA.id);
    assert.equal(refused.code, 'locked');
    assert.equal(
      clientA.socket.readyState,
      WebSocket.OPEN,
      'the refused client is not disconnected'
    );

    clientA.send({ t: 'door', doorId: suiteA.id, action: 'unlock' });
    const unlockedForB = await clientB.waitFor(
      (m) => m.t === 'door' && m.door.id === suiteA.id && m.door.locked === false
    );
    assert.equal(unlockedForB.door.locked, false);

    clientB.send({ t: 'door', doorId: suiteA.id, action: 'open' });
    const opened = await clientB.waitFor(
      (m) => m.t === 'door' && m.door.id === suiteA.id && m.door.open === true
    );
    assert.equal(opened.door.open, true);
  } finally {
    clientA.close();
    clientB.close();
  }
});

test('the authority rejects an action from outside the door range', () => {
  // Standing in the lobby, metres away from suite 402's hallway door.
  const far = { ...owner, x: 0, z: -9.6, location: 'lobby' };
  const refused = applyDoorActionForPlayer(far, ENTRY, 'lock');
  assert.equal(refused.ok, false);
  assert.equal(refused.error, 'out_of_range');

  // Suite 402 is the second north door of the central gallery: leaf (-4.6,-4.2),
  // corridor-side stand point (-4.6,-3).
  const near = { ...owner, x: -4.6, z: -2.6, location: 'hallway' };
  const allowed = applyDoorActionForPlayer(near, ENTRY, 'open');
  assert.equal(allowed.ok, true);
  assert.equal(allowed.state.open, true);
});

test('door request sanitisation rejects bad actions and ids', () => {
  assert.deepEqual(sanitizeDoorRequest({ doorId: ENTRY, action: 'open' }), {
    doorId: ENTRY,
    action: 'open',
  });
  assert.equal(sanitizeDoorRequest({ doorId: ENTRY, action: 'teleport' }), null);
  assert.equal(sanitizeDoorRequest({ doorId: 'hax', action: 'open' }), null);
  assert.equal(sanitizeDoorRequest({ doorId: `suite-entry:${'9'.repeat(80)}`, action: 'open' }), null);
  assert.equal(sanitizeDoorRequest({ action: 'open' }), null);
  assert.equal(sanitizeDoorRequest(null), null);
});
