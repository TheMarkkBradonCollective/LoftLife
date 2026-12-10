import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-guest-room-'));
let guestRoom;
let check;
try {
  const roomOut = join(dir, 'guest-room.mjs');
  const checkOut = join(dir, 'check.mjs');
  execFileSync(
    'npx',
    ['esbuild', 'src/game/guestRoom.ts', '--bundle', '--format=esm', '--platform=node', `--outfile=${roomOut}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  execFileSync(
    'npx',
    ['esbuild', 'src/game/roomLayoutCheck.ts', '--bundle', '--format=esm', '--platform=node', `--outfile=${checkOut}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  guestRoom = await import(roomOut);
  check = await import(checkOut);
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

test('the default guest room is an empty foundation room', () => {
  assert.deepEqual(guestRoom.GUEST_ROOM_ITEMS, []);
  assert.deepEqual(check.validateRoomLayout(guestRoom.GUEST_ROOM_ITEMS), []);
  assert.equal(guestRoom.guestRoomSnapshot().roomName, 'Loft Room');
});

test('room validation rejects overlapping furniture without assuming a bathroom or closet', () => {
  const blocked = check.validateRoomLayout([
    { uid: 'a', catalogId: 'essentials_dresser', gx: 2, gz: 2, rot: 0, color: '#684730' },
    { uid: 'b', catalogId: 'essentials_dresser', gx: 2, gz: 2, rot: 0, color: '#684730' },
  ]);
  assert.ok(blocked.some((issue) => issue.code === 'overlap'));

  const empty = check.validateRoomLayout([]);
  assert.deepEqual(empty, []);
});


test('furniture inside the bathroom or floating in the floor fails the check', () => {
  const blocked = check.validateRoomLayout([
    { uid: 'bath', catalogId: 'essentials_dresser', gx: 12, gz: 1, rot: 0, color: '#684730' },
  ]);
  assert.ok(blocked.some((issue) => issue.code === 'bathroom'));

  const floating = check.validateRoomLayout([
    { uid: 'mid', catalogId: 'essentials_dresser', gx: 6, gz: 6, rot: 0, color: '#684730' },
  ]);
  assert.ok(floating.some((issue) => issue.code === 'flush' || issue.code === 'unreachable'));
});
