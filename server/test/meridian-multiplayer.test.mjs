/**
 * Phase 3 — real multiplayer for Meridian shells.
 *
 * A real Node gateway, a real SQLite file and real WebSocket clients. These
 * tests do not look at a renderer: they prove the network-location transition,
 * room occupancy, capacity refusal, permission refusal, leave and disconnect
 * cleanup that the 3D co-presence filter depends on.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import WebSocket from 'ws';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-meridian-mp-'));
process.env.LOFTLIFE_DATA_DIR = dataDir;
process.env.LOFTLIFE_AUTH_RATE_MAX = '500';

let startServer;
let closeDb;
let db;
let server;
let port;
let base;

before(async () => {
  ({ startServer } = await import('../index.mjs'));
  ({ closeDb, db } = await import('../db.mjs'));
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

async function newAccount(role = 'player') {
  const handle = `m${uniq()}`;
  const res = await api('POST', '/api/auth/register', {
    body: { handle, email: `${handle}@example.test`, password: 'correct-horse-battery', displayName: handle },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  // shellActorFor reads the role from the database; seed it before any entry.
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, res.json.user.id);
  return { handle, token: res.json.token, user: res.json.user };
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
  let closeInfo = null;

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
  const closed = new Promise((resolve) => {
    ws.once('close', (code, reason) => {
      closeInfo = { code, reason: String(reason) };
      resolve(closeInfo);
    });
  });

  return {
    ws,
    opened,
    closed,
    get closeInfo() {
      return closeInfo;
    },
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

async function joinCity(token) {
  const client = makeClient();
  await client.opened;
  client.send({ t: 'hello', token, place: { kind: 'city' } });
  const ready = await client.waitFor((m) => m.t === 'ready');
  return { client, ready };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shellOccupancy = async () => (await api('GET', '/api/presence')).json.shells ?? {};

const ARRIVAL = 'meridian.l1.grand-atrium';
// Two ordinary Floor 1 destinations, away from the shared arrival shell, so an
// occupancy count cannot include players who joined the lobby by default.
const ATRIUM = 'meridian.l1.fashion-atelier';
const SECOND_ROOM = 'meridian.l1.dining-roastery';

/* ───────────────────────── real room co-presence ───────────────────────── */

test('shells: two players entering one room become occupants of that room', async () => {
  const a = await newAccount('staff');
  const b = await newAccount('staff');
  const { client: clientA } = await joinCity(a.token);
  const { client: clientB } = await joinCity(b.token);

  clientA.send({ t: 'shell', shell: ARRIVAL });
  const first = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === ARRIVAL);
  assert.equal(first.count, 1, 'the first enterer is the only occupant');
  assert.ok(first.capacity >= 2);
  assert.ok(first.exits.length > 0, 'the room publishes its exits');

  clientB.send({ t: 'shell', shell: ARRIVAL });
  const second = await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === ARRIVAL);
  assert.equal(second.count, 2, 'the server counts both occupants');

  const noticed = await clientA.waitFor(
    (m) => m.t === 'shell' && m.shell === ARRIVAL && m.count === 2
  );
  assert.equal(noticed.userId, b.user.id, 'the room is told who joined');

  const occupancy = await shellOccupancy();
  assert.equal(occupancy[ARRIVAL], 2, 'presence reports the real occupancy');

  clientA.close();
  clientB.close();
});

test('shells: separate rooms never share a scene and keep separate counts', async () => {
  const { isSameScene } = await import('../../shared/presence.mjs');
  const a = await newAccount('staff');
  const b = await newAccount('staff');
  const { client: clientA } = await joinCity(a.token);
  const { client: clientB } = await joinCity(b.token);

  clientA.send({ t: 'shell', shell: ARRIVAL });
  clientB.send({ t: 'shell', shell: ATRIUM });
  const stateA = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === ARRIVAL);
  const stateB = await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === ATRIUM);
  assert.equal(stateA.count, 1);
  assert.equal(stateB.count, 1);

  assert.equal(isSameScene({ shell: ARRIVAL }, { shell: ARRIVAL }), true);
  assert.equal(isSameScene({ shell: ARRIVAL }, { shell: ATRIUM }), false);
  assert.equal(isSameScene({ shell: ARRIVAL }, { shell: null, location: 'lobby' }), false);

  const occupancy = await shellOccupancy();
  assert.equal(occupancy[ARRIVAL], 1);
  assert.equal(occupancy[ATRIUM], 1);

  // Moving A into B's room makes them co-present.
  clientA.send({ t: 'shell', shell: ATRIUM });
  await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === ATRIUM && m.count === 2);
  assert.equal(isSameScene({ shell: ATRIUM }, { shell: ATRIUM }), true);
  assert.equal((await shellOccupancy())[ARRIVAL], undefined, 'leaving removes the old occupancy');

  clientA.close();
  clientB.close();
});

test('shells: leaving and disconnecting clean occupancy with no ghost', async () => {
  const a = await newAccount('staff');
  const b = await newAccount('staff');
  const { client: clientA, ready: readyA } = await joinCity(a.token);
  const { client: clientB } = await joinCity(b.token);

  clientA.send({ t: 'shell', shell: SECOND_ROOM });
  await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === SECOND_ROOM);
  clientB.send({ t: 'shell', shell: SECOND_ROOM });
  await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === SECOND_ROOM && m.count === 2);

  // Explicit exit: the other occupant is told, and the count drops.
  clientA.send({ t: 'shell', shell: null });
  const left = await clientB.waitFor((m) => m.t === 'shell' && m.shell === null);
  assert.equal(left.connId, readyA.you.connId);
  await sleep(120);
  assert.equal((await shellOccupancy())[SECOND_ROOM], 1, 'an explicit exit frees the slot');

  // Re-enter: the room accepts the returning player with the right count.
  clientA.send({ t: 'shell', shell: SECOND_ROOM });
  const back = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === SECOND_ROOM);
  assert.equal(back.count, 2, 're-entering restores the correct state');

  // Disconnect: the socket close removes the occupant.
  const connA = readyA.you.connId;
  clientA.close();
  await clientB.waitFor((m) => m.t === 'leave' && m.connId === connA);
  await sleep(120);
  assert.equal((await shellOccupancy())[SECOND_ROOM], 1, 'a disconnect leaves no ghost occupant');

  clientB.close();
  await sleep(120);
  assert.equal((await shellOccupancy())[SECOND_ROOM], undefined, 'the last occupant is gone');
});

/* ───────────────────────── capacity and permissions ───────────────────────── */

test('shells: a full room refuses the next player and keeps them in their old room', async () => {
  const staffA = await newAccount('staff');
  const staffB = await newAccount('staff');
  const staffC = await newAccount('staff');
  const { client: clientA } = await joinCity(staffA.token);
  const { client: clientB } = await joinCity(staffB.token);
  const { client: clientC } = await joinCity(staffC.token);

  // This service room is staff-only and holds exactly two.
  const FULL = 'meridian.l3.ice-vending-3';
  // B waits in another room, so a refused transition has a previous room to keep.
  clientB.send({ t: 'shell', shell: SECOND_ROOM });
  await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === SECOND_ROOM);

  clientA.send({ t: 'shell', shell: FULL });
  const one = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === FULL);
  assert.equal(one.count, 1);
  assert.equal(one.capacity, 2);

  clientC.send({ t: 'shell', shell: FULL });
  const two = await clientC.waitFor((m) => m.t === 'shell_state' && m.shell === FULL);
  assert.equal(two.count, 2);

  clientB.send({ t: 'shell', shell: FULL });
  const refusal = await clientB.waitFor((m) => m.t === 'error' && m.shell === FULL);
  assert.equal(refusal.code, 'shell_full');
  assert.equal((await shellOccupancy())[FULL], 2, 'a refused entry never counts');
  await assert.rejects(
    clientB.waitFor((m) => m.t === 'shell_state' && m.shell === FULL, 500),
    /Timed out/,
    'a refused player is never placed in the room'
  );

  // The previous valid room is kept on refusal.
  clientB.send({ t: 'pose', x: 26, z: -13, y: 0, yaw: 0, location: 'lobby', floor: 1, shell: SECOND_ROOM });
  await sleep(200);
  assert.equal((await shellOccupancy())[SECOND_ROOM], 1, 'a failed transition leaves the player where they were');
  assert.equal((await shellOccupancy())[FULL], 2);

  clientA.close();
  clientB.close();
  clientC.close();
});

test('shells: unknown and private room transitions are refused honestly', async () => {
  const guest = await newGuest('Room Guest');
  const { client } = await joinCity(guest.token);

  client.send({ t: 'shell', shell: 'meridian.l1.no-such-room' });
  const missing = await client.waitFor((m) => m.t === 'error' && m.shell === 'meridian.l1.no-such-room');
  assert.equal(missing.code, 'shell_not_found');

  client.send({ t: 'shell', shell: 'meridian.l4.suite-402' });
  const forbidden = await client.waitFor((m) => m.t === 'error' && m.shell === 'meridian.l4.suite-402');
  assert.equal(forbidden.code, 'shell_forbidden');

  // A staff-only room is refused to a guest too.
  client.send({ t: 'shell', shell: 'meridian.l3.ice-vending-3' });
  const staffOnly = await client.waitFor((m) => m.t === 'error' && m.shell === 'meridian.l3.ice-vending-3');
  assert.equal(staffOnly.code, 'shell_forbidden');
  assert.equal((await shellOccupancy())['meridian.l4.suite-402'], undefined);

  client.close();
});

/* ───────────────────────── canonical transitions ───────────────────────── */

test('transitions: plan, arrivals, galleries, lifts and rooftop routes resolve', async () => {
  const {
    arrivalShellForLevel,
    routeBetween,
    shellAt,
    shellById,
    suiteShellForRoom,
  } = await import('../../shared/meridian-shells.mjs');

  assert.ok(shellById(ARRIVAL));
  assert.equal(shellAt(1, 0, -8)?.id, ARRIVAL, 'an open atrium position resolves to the atrium shell');

  assert.equal(arrivalShellForLevel(4).id, 'meridian.l4.residential-loop-4');
  assert.equal(suiteShellForRoom('402')?.id, 'meridian.l4.suite-402');
  assert.equal(suiteShellForRoom('9999'), null);

  const rooftop = routeBetween(ARRIVAL, 'meridian.l10.roof-pool');
  assert.ok(rooftop && rooftop.length > 1, 'the lift route reaches the Roof');
  const cabana = routeBetween(ARRIVAL, 'meridian.l10.roof-cabanas-2');
  assert.ok(cabana && cabana.length > 1, 'the roof gallery reaches a cabana');

  const nightclub = shellById('meridian.l2.nightclub');
  assert.ok(nightclub.exits.length > 0);
  for (const exit of nightclub.exits) assert.ok(shellById(exit.to), `${exit.to} is a real shell`);
});

test('floor 2 QA: all 25 shells accept occupancy and publish their exits', async () => {
  const { shellsForLevel, shellById } = await import('../../shared/meridian-shells.mjs');
  const a = await newAccount('staff');
  const b = await newAccount('staff');
  const { client: clientA } = await joinCity(a.token);
  const { client: clientB } = await joinCity(b.token);

  const shells = shellsForLevel(2);
  assert.equal(shells.length, 25);
  for (const shell of shells) {
    clientA.send({ t: 'shell', shell: shell.id });
    const first = await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === shell.id);
    assert.equal(first.count, 1, `${shell.id} accepts the first occupant`);
    assert.equal(first.capacity, shell.capacity, `${shell.id} publishes its capacity`);
    assert.ok(first.exits.length > 0, `${shell.id} publishes an exit`);
    for (const exitId of first.exits) {
      assert.ok(shellById(exitId), `${shell.id} exit ${exitId} is a real shell`);
    }

    clientB.send({ t: 'shell', shell: shell.id });
    const second = await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === shell.id);
    assert.equal(second.count, 2, `${shell.id} counts both occupants`);
    const noticed = await clientA.waitFor((m) => m.t === 'shell' && m.shell === shell.id && m.count === 2);
    assert.equal(noticed.userId, b.user.id, `${shell.id} tells the room who joined`);

    clientB.send({ t: 'shell', shell: ARRIVAL });
    await clientB.waitFor((m) => m.t === 'shell_state' && m.shell === ARRIVAL);
    clientA.send({ t: 'shell', shell: ARRIVAL });
    await clientA.waitFor((m) => m.t === 'shell_state' && m.shell === ARRIVAL);
  }

  clientA.close();
  clientB.close();
});
