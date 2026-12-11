/**
 * Guest allocation audit.
 *
 * A short hotel stay temporarily borrows an unassigned FRIENDR loft vacancy. The building allows
 * MAX_GUEST_ROOMS (140) concurrent stays; visitors and registered users share
 * the same first-available order from Floor 3 upward, and neither can claim a
 * room currently assigned to the other.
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

test('visitors use the same first-available loft order as users and never collide with residents', async () => {
  const suites = new Set(hotelRoomSlots().map((slot) => slot.number));
  const claimed = new Set();
  const stays = [];

  for (let index = 0; index < MAX_GUEST_ROOMS; index += 1) {
    const res = await api('POST', '/api/guest/session', { displayName: `Audit Guest ${index + 1}` });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    const stay = res.json.guest;
    assert.ok(suites.has(stay.roomNumber), `${stay.roomNumber} is a real suite`);
    assert.equal(isGuestReserveRoom(stay.roomNumber), false, 'no loft is permanently reserved for guests');
    assert.equal(stay.floor, floorForRoom(stay.roomNumber));
    assert.ok(!claimed.has(stay.roomNumber), `guest ${index + 1} has a unique room`);
    assert.equal(stay.roomNumber, hotelRoomSlots()[index].number, 'visitors follow the same L3-up allocation order');
    claimed.add(stay.roomNumber);
    stays.push(res.json);
  }

  const full = await api('POST', '/api/guest/session', { displayName: 'Guest Beyond Capacity' });
  assert.equal(full.status, 429);
  assert.ok(full.json, 'a full hotel explains the limit instead of creating a stay');

  assert.equal(claimed.size, MAX_GUEST_ROOMS);
  assert.equal(claimed.size, suites.size, 'visitors can use every loft when no registered user owns one');
  assert.deepEqual(
    [...new Set(stays.map((stay) => stay.guest.floor))].sort(),
    [3, 4, 5, 6, 7, 8, 9],
    'visitor allocation continues upward through every residential floor'
  );

  // Release the first visitor's temporary room; the next registered user must
  // receive that newly available first slot, not a different allocation order.
  const released = await fetch(`${base}/api/guest/session`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${stays[0].token}` },
  });
  assert.equal(released.status, 204);

  // A resident registered now must skip every room a live guest still holds.
  const handle = `resident${Date.now().toString(36)}`;
  const account = await api('POST', '/api/auth/register', {
    handle,
    email: `${handle}@example.test`,
    password: 'correct-horse-battery',
    displayName: handle,
  });
  assert.equal(account.status, 201, JSON.stringify(account.json));
  assert.equal(account.json.user.roomNumber, stays[0].guest.roomNumber, 'the released first vacancy returns to the shared allocation queue');
  assert.ok(!claimed.has(account.json.user.roomNumber) || account.json.user.roomNumber === stays[0].guest.roomNumber);
  assert.equal(
    isGuestReserveRoom(account.json.user.roomNumber),
    false,
    'no loft is permanently marked as a guest room'
  );
});
