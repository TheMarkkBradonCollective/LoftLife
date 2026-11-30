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

test('the default guest room is a hotel room with a clear bathroom and doors', () => {
  const issues = check.validateRoomLayout(guestRoom.GUEST_ROOM_ITEMS);
  assert.deepEqual(issues, [], issues.map((issue) => issue.message).join('; '));
  const ids = guestRoom.GUEST_ROOM_ITEMS.map((item) => item.catalogId);
  for (const id of ['king_bed', 'nightstand', 'dresser', 'tv_console', 'office_desk', 'office_chair', 'armchair', 'luggage_rack']) {
    assert.ok(ids.includes(id), `missing ${id}`);
  }
  const tv = guestRoom.GUEST_ROOM_ITEMS.find((item) => item.uid === 'g-tv');
  assert.equal(tv.rot, 3);
  const dresser = guestRoom.GUEST_ROOM_ITEMS.find((item) => item.uid === 'g-dresser');
  assert.equal(dresser.rot, 2);
});

test('furniture inside the bathroom or floating in the floor fails the check', () => {
  const blocked = check.validateRoomLayout([
    { uid: 'bath', catalogId: 'dresser', gx: 12, gz: 1, rot: 0, color: '#684730' },
  ]);
  assert.ok(blocked.some((issue) => issue.code === 'bathroom'));

  const floating = check.validateRoomLayout([
    { uid: 'mid', catalogId: 'dresser', gx: 6, gz: 6, rot: 0, color: '#684730' },
  ]);
  assert.ok(floating.some((issue) => issue.code === 'flush' || issue.code === 'unreachable'));
});
