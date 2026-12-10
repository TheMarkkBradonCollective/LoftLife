/**
 * Walk-in lift cars — the live gateway side.
 *
 * A cab is a shared room: a player walks in through its door onto the car's own
 * shell, rides with everyone else in that car, and steps out at the floor the
 * car stops at. These tests use the real gateway, real accounts and real
 * WebSocket clients. They drive the 250 ms authority loop with real timers.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import WebSocket from 'ws';

import { arrivalShellForLevel } from '../../shared/meridian-shells.mjs';
import { createMeridianElevators } from '../../scripts/elevators/shells/meridian.mjs';
import { createElevatorSystem } from '../../scripts/elevators/multiplayer/index.mjs';

const BANK_A = 'lift-bank-a';
const L1 = 1;
const L2 = 2;

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-elevator-'));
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
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
  const handle = `l${uniq()}`;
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
    waitFor(pred, timeoutMs = 20_000) {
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
  client.ready = await client.waitFor((m) => m.t === 'ready');
  return client;
}

async function shellCounts() {
  return (await api('GET', '/api/presence')).json.shells ?? {};
}

/** Wait for one car's broadcast state to satisfy a predicate. */
async function waitCar(client, elevatorId, pred, timeoutMs = 20_000) {
  const msg = await client.waitFor(
    (m) =>
      m.t === 'elevator_state' &&
      Array.isArray(m.cars) &&
      m.cars.some((car) => car.elevatorId === elevatorId && pred(car)),
    timeoutMs
  );
  return msg.cars.find((car) => car.elevatorId === elevatorId);
}

/** Call a Bank A car at a floor and wait until it is standing there, doors open. */
async function openCarAt(client, floor) {
  client.send({ t: 'elevator', action: 'call', bankId: BANK_A, floor, direction: 'up' });
  const result = await client.waitFor((m) => m.t === 'elevator_result' && m.action === 'call');
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.ok(result.elevatorId, 'the call names the car that answers');
  const car = await waitCar(client, result.elevatorId, (entry) => entry.floor === floor && entry.door === 'open');
  return car;
}

function assertCabShell(shellId) {
  assert.match(shellId, /^meridian\.lift\.bank-[ab]-[1-4]$/);
}

test('a car is called, entered, ridden to the next floor and left through its doors', async () => {
  const client = await joinCity(await newAccount());
  try {
    const car = await openCarAt(client, L1);
    assertCabShell(car.shellId);
    assert.equal(car.occupancy, 0);
    assert.equal(car.capacity, 10);

    client.send({ t: 'elevator', action: 'enter', elevatorId: car.elevatorId });
    const entered = await client.waitFor((m) => m.t === 'shell_state' && m.shell === car.shellId);
    assert.equal(entered.capacity, 10);
    assert.equal(entered.count, 1);
    assert.ok(entered.spawn && Number.isFinite(entered.spawn.x), 'entry has a real inside point');
    const boardResult = await client.waitFor(
      (m) => m.t === 'elevator_result' && m.action === 'enter' && m.elevatorId === car.elevatorId
    );
    assert.equal(boardResult.ok, true, JSON.stringify(boardResult));
    assert.equal((await shellCounts())[car.shellId], 1);

    client.send({ t: 'elevator', action: 'press', elevatorId: car.elevatorId, floor: L2 });
    const pressed = await client.waitFor((m) => m.t === 'elevator_result' && m.action === 'press');
    assert.equal(pressed.ok, true, JSON.stringify(pressed));
    const queued = await waitCar(client, car.elevatorId, (entry) => entry.carCalls.includes(L2));
    assert.ok(queued.carCalls.includes(L2), 'the shared panel shows the requested floor');

    client.send({ t: 'elevator', action: 'door', elevatorId: car.elevatorId, door: 'close' });
    await client.waitFor((m) => m.t === 'elevator_result' && m.action === 'door');
    const arrived = await waitCar(
      client,
      car.elevatorId,
      (entry) => entry.floor === L2 && entry.door === 'open',
      25_000
    );
    assert.equal(arrived.floor, L2);
    assert.equal(arrived.occupancy, 1);
    assert.equal(arrived.displayFloorLabel, 'L2');

    const arrival = arrivalShellForLevel(L2);
    client.send({ t: 'elevator', action: 'exit', elevatorId: car.elevatorId });
    const landing = await client.waitFor((m) => m.t === 'shell_state' && m.shell === arrival.id);
    assert.equal(landing.capacity, arrival.capacity);
    const exitResult = await client.waitFor((m) => m.t === 'elevator_result' && m.action === 'exit');
    assert.equal(exitResult.ok, true, JSON.stringify(exitResult));
    assert.equal(exitResult.floor, L2);
    await sleep(100);
    assert.equal((await shellCounts())[car.shellId], undefined, 'the cab slot is released');
  } finally {
    client.close();
  }
});

test('two accounts share one cab, one occupancy count and one door', async () => {
  const a = await joinCity(await newAccount());
  const b = await joinCity(await newAccount());
  try {
    const car = await openCarAt(a, L1);
    a.send({ t: 'elevator', action: 'enter', elevatorId: car.elevatorId });
    await a.waitFor((m) => m.t === 'elevator_result' && m.action === 'enter' && m.ok);

    b.send({ t: 'elevator', action: 'enter', elevatorId: car.elevatorId });
    const second = await b.waitFor((m) => m.t === 'shell_state' && m.shell === car.shellId);
    assert.equal(second.count, 2, 'the same cab now holds two passengers');
    assert.equal(second.shell, car.shellId);
    // The first passenger is told about the second one through the room.
    const mirror = await a.waitFor((m) => m.t === 'shell' && m.shell === car.shellId && m.count === 2);
    assert.equal(mirror.connId !== undefined, true);
    const cab = await waitCar(a, car.elevatorId, (entry) => entry.occupancy === 2);
    assert.equal(cab.passengers.length, 2, 'both accounts are listed in the same car');
    assert.equal(new Set(cab.passengers.map((passenger) => passenger.userId)).size, 2);
    const counts = await shellCounts();
    assert.equal(counts[car.shellId], 2);
  } finally {
    a.close();
    b.close();
  }
});

test('a car that is not at the landing refuses entry and does not move the player', async () => {
  const client = await joinCity(await newAccount());
  try {
    // Stand on the Lower Level while the car waits at the lobby: the car is
    // real and open, but it is not at this landing.
    client.send({ t: 'pose', location: 'marketplace', floor: 0, x: 0, y: 0, z: 0, yaw: 0 });
    await sleep(150);
    const elsewhere = await openCarAt(client, L1);
    client.send({ t: 'elevator', action: 'enter', elevatorId: elsewhere.elevatorId });
    const refusal = await client.waitFor((m) => m.t === 'elevator_result' && m.action === 'enter');
    assert.equal(refusal.ok, false);
    assert.equal(refusal.code, 'elevator_absent');
    const states = await Promise.race([
      client.waitFor((m) => m.t === 'shell_state', 600).catch(() => null),
      sleep(700).then(() => null),
    ]);
    assert.equal(states, null, 'a refused entry never sends a shell landing');
  } finally {
    client.close();
  }
});

test('closing the socket takes the passenger out of the cab', async () => {
  const client = await joinCity(await newAccount());
  const car = await openCarAt(client, L1);
  client.send({ t: 'elevator', action: 'enter', elevatorId: car.elevatorId });
  await client.waitFor((m) => m.t === 'elevator_result' && m.action === 'enter' && m.ok);
  assert.equal((await shellCounts())[car.shellId], 1);
  client.close();
  await sleep(400);
  assert.equal((await shellCounts())[car.shellId], undefined, 'no ghost passenger');
});

test('the car refuses an eleventh passenger', async () => {
  const built = createMeridianElevators();
  const car = built.cars.find((entry) => entry.bankId === BANK_A);
  assert.ok(car);
  const system = createElevatorSystem({ cars: [car] });
  const called = system.call({ bankId: BANK_A, floor: car.floor, direction: 'up' });
  assert.equal(called.ok, true, JSON.stringify(called));
  system.step(1_000);
  system.step(1_000);
  const opened = system.snapshot(car.id);
  assert.equal(opened.door, 'open', 'the car opened at its landing');
  for (let index = 0; index < 10; index += 1) {
    const boarded = system.enter({
      elevatorId: car.id,
      userId: `passenger-${index}`,
      name: `P${index}`,
      floor: car.floor,
    });
    assert.equal(boarded.ok, true, JSON.stringify(boarded));
  }
  const eleventh = system.enter({ elevatorId: car.id, userId: 'passenger-10', name: 'P10', floor: car.floor });
  assert.equal(eleventh.ok, false);
  assert.equal(eleventh.code, 'elevator_full');
  assert.equal(system.snapshot(car.id).occupancy, 10);
});
