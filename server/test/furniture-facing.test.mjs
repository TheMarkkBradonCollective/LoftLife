import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  displayRotation,
  frontVector,
  INTO_ROOM_ROT,
  orientFloorItemAgainstWall,
  venueScreenYaw,
  FEATURE_SCREEN_YAW,
} from '../../shared/furniture-facing.mjs';
import { WALL_ROT_STEPS } from '../../shared/room-walls.mjs';

test('floor pieces use the same into-the-room steps as wall mounts', () => {
  assert.deepEqual(INTO_ROOM_ROT, WALL_ROT_STEPS);
  assert.deepEqual(frontVector(0), { x: 0, z: 1 });
  assert.deepEqual(frontVector(1), { x: 1, z: 0 });
  assert.deepEqual(frontVector(2), { x: 0, z: -1 });
  assert.deepEqual(frontVector(3), { x: -1, z: 0 });
});

test('an east-wall television that faces the wall is turned into the room', () => {
  // Guest tv_console [2, 1] at gx 13, gz 10. rot 1 points +Z at the east wall.
  const turned = orientFloorItemAgainstWall(13, 10, [2, 1], 1, 14);
  assert.deepEqual(turned, { gx: 13, gz: 10, rot: 3 });
  assert.equal(displayRotation(13, 10, [2, 1], 1, 14), 3);
  assert.equal(displayRotation(13, 10, [2, 1], 3, 14), 3);
});

test('pieces that already face the room, and pieces in the middle, stay put', () => {
  assert.equal(displayRotation(1, 13, [2, 1], 2, 14), 2);
  assert.equal(displayRotation(9, 0, [2, 1], 0, 14), 0);
  assert.equal(displayRotation(9, 0, [2, 1], 2, 14), 0);
  const free = orientFloorItemAgainstWall(5, 5, [1, 1], 1, 14);
  assert.deepEqual(free, { gx: 5, gz: 5, rot: 1 });
});

test('dropping a sofa on the north wall faces it into the room', () => {
  const turned = orientFloorItemAgainstWall(5, 0, [2, 1], 2, 14);
  assert.equal(turned.rot, 0);
  assert.equal(turned.gz, 0);
  assert.equal(turned.gx, 5);
});

test('venue, lobby and lounge screens yaw so the glass points into the room', () => {
  assert.equal(venueScreenYaw('south'), 0);
  assert.equal(venueScreenYaw('north'), Math.PI);
  assert.equal(venueScreenYaw('west'), -Math.PI / 2);
  assert.equal(venueScreenYaw('east'), Math.PI / 2);
  assert.equal(FEATURE_SCREEN_YAW, Math.PI / 2);
});

test('furnished rooms do not leave a flush piece facing its wall', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'loftlife-facing-'));
  const repo = join(dirname(fileURLToPath(import.meta.url)), '../..');
  try {
    const source = join(dir, 'audit.ts');
    const out = join(dir, 'layouts.mjs');
    writeFileSync(
      source,
      `
        import { HOTEL_RESIDENTS, ROOM_PRESETS, getCatalogItem } from ${JSON.stringify(join(repo, 'src/game/catalog.ts'))};
        import { GUEST_ROOM_ITEMS } from ${JSON.stringify(join(repo, 'src/game/guestRoom.ts'))};
        export const layouts = [
          ...ROOM_PRESETS.map((preset) => ({ name: preset.name, items: preset.items })),
          ...HOTEL_RESIDENTS.map((resident) => ({ name: resident.name, items: resident.items })),
          { name: 'Guest Room', items: GUEST_ROOM_ITEMS },
        ];
        export { getCatalogItem };
      `
    );
    execFileSync(
      'npx',
      ['esbuild', source, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
      { cwd: repo, stdio: 'pipe' }
    );
    const loaded = await import(out);
    const bad = [];
    for (const layout of loaded.layouts) {
      for (const item of layout.items) {
        const cat = loaded.getCatalogItem(item.catalogId);
        if (!cat || cat.layer !== 'floor' || item.wall) continue;
        const shown = displayRotation(item.gx, item.gz, cat.size, item.rot, 14);
        if (shown !== item.rot) bad.push(`${layout.name} ${item.uid} ${item.catalogId} rot ${item.rot} → ${shown}`);
      }
    }
    assert.deepEqual(bad, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
