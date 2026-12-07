/**
 * Guest allocation audit.
 *
 * A short hotel stay borrows one room from the designated Garden Row reserve
 * (Levels 4 and 3, rooms 336-347 and 436-447). The building allows
 * MAX_GUEST_ROOMS (24) concurrent stays; this test proves the cap, that no two
 * stays share a room, that every borrowed room is a real residential suite in
 * the reserve, and that account registration never hands a resident a room a
 * guest is standing in.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { MAX_GUEST_ROOMS, hotelRoomSlots, floorForRoom, isGuestReserveRoom } from '../../shared/hotel-layout.mjs';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loftlife-guest-cap-'));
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

async function api(method, route, body) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

test('guest stays are capped at 24, use unique reserve suites, and never collide with residents', async () => {
  const suites = new Set(hotelRoomSlots().map((slot) => slot.number));
  const claimed = new Set();
  const stays = [];

  for (let index = 0; index < MAX_GUEST_ROOMS; index += 1) {
    const res = await api('POST', '/api/guest/session', { displayName: `Audit Guest ${index + 1}` });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    const stay = res.json.guest;
    assert.ok(suites.has(stay.roomNumber), `${stay.roomNumber} is a real suite`);
    assert.ok(isGuestReserveRoom(stay.roomNumber), `${stay.roomNumber} is in the guest reserve`);
    assert.equal(stay.floor, floorForRoom(stay.roomNumber));
    assert.ok(!claimed.has(stay.roomNumber), `guest ${index + 1} has a unique room`);
    claimed.add(stay.roomNumber);
    stays.push(stay);
  }

  const full = await api('POST', '/api/guest/session', { displayName: 'Guest Beyond Capacity' });
  assert.equal(full.status, 429);
  assert.ok(full.json, 'a full hotel explains the limit instead of creating a stay');

  assert.equal(claimed.size, MAX_GUEST_ROOMS);
  assert.ok(claimed.size < suites.size, 'the cap is a policy limit, not a lack of suites');
  assert.deepEqual(
    [...new Set(stays.map((stay) => stay.floor))].sort(),
    [3, 4],
    'the reserve fills the Level 4 Garden Row before spilling into Level 3'
  );

  // A resident registered now must skip every room a live guest holds.
  const handle = `resident${Date.now().toString(36)}`;
  const account = await api('POST', '/api/auth/register', {
    handle,
    email: `${handle}@example.test`,
    password: 'correct-horse-battery',
    displayName: handle,
  });
  assert.equal(account.status, 201, JSON.stringify(account.json));
  assert.ok(
    !claimed.has(account.json.user.roomNumber),
    `resident room ${account.json.user.roomNumber} is not a guest room`
  );
  assert.equal(
    isGuestReserveRoom(account.json.user.roomNumber),
    false,
    'a resident is never allocated a designated guest room'
  );
});
