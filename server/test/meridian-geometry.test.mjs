import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Own SQLite file before the persistence modules import the db singleton.
process.env.LOFTLIFE_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), 'loftlife-meridian-geometry-'));

const { db } = await import('../../server/db.mjs');
const {
  getShellDesign,
  listShellDesigns,
  publishShellDesign,
  revertShellDesign,
  shellDesignHistory,
} = await import('../../server/meridianDesigns.mjs');
const {
  ALIGNMENT_TOLERANCE,
  DOOR_HEIGHT,
  WALL_THICKNESS,
  circulationOpeningForShell,
  corridorForShell,
  createShellAssetLedger,
  doorOnSharedWall,
  geometryIdForShell,
  levelElevation,
  planShellLoading,
  sharedWallSegments,
  shellCentre,
  shellFitsBuilding,
  shellVolume,
  validateGeometryContract,
} = await import('../../shared/meridian-coordinates.mjs');
const {
  SHELLS,
  geometryIdForShell: registryGeometryId,
  shellById,
  shellsForLevel,
} = await import('../../shared/meridian-shells.mjs');
const {
  designIsIsolated,
  shellDesign,
  validateShellDesigns,
} = await import('../../shared/meridian-room-design.mjs');

const NIGHTCLUB = 'meridian.l2.nightclub';
const SUITE = 'meridian.l4.suite-402';

function seedActor(id, role) {
  db.prepare(
    `INSERT INTO users (id, handle, email, password_hash, role, created_at)
     VALUES (?, ?, ?, 'x', ?, ?)`
  ).run(id, id, `${id}@example.test`, role, Date.now());
}

function seedSuite(id, ownerId, number, floor) {
  db.prepare(
    `INSERT INTO suites (id, owner_id, number, floor, name, items_json, surfaces_json, mood, is_public, updated_at)
     VALUES (?, ?, ?, ?, 'Suite', '[]', '{}', 'morning', 0, ?)`
  ).run(id, ownerId, number, floor, Date.now());
}

seedActor('u_staff', 'staff');
seedActor('u_player', 'player');
seedSuite('suite_402', 'u_player', '402', 4);

/* ─────────────────────────── coordinate contract ─────────────────────────── */

test('geometry contract: elevations, wall thickness and every shell volume agree with the plan', () => {
  assert.deepEqual(validateGeometryContract(), []);
  assert.equal(WALL_THICKNESS, 0.22);
  assert.equal(DOOR_HEIGHT, 2.3);
  assert.equal(levelElevation(0), 0);
  assert.ok(levelElevation(1) > levelElevation(0));
  for (const shell of SHELLS) {
    const volume = shellVolume(shell);
    assert.ok(volume, `${shell.id} has a volume`);
    assert.equal(volume.floorY, levelElevation(shell.level), `${shell.id} floor elevation`);
    assert.ok(shellFitsBuilding(shell), `${shell.id} stays inside the building`);
  }
});

test('geometry contract: a room volume is inset by its own walls, never the neighbour’s', () => {
  const hall = shellById('meridian.l2.gaming-hall');
  const volume = shellVolume(hall);
  assert.equal(volume.w, hall.rect.w - WALL_THICKNESS);
  assert.equal(volume.d, hall.rect.d - WALL_THICKNESS);
  assert.equal(volume.x, hall.rect.x + WALL_THICKNESS / 2);
});

test('geometry contract: shared walls meet on one line with one thickness', () => {
  const a = { id: 'a', level: 1, rect: { x: 0, z: 0, w: 10, d: 8 } };
  const b = { id: 'b', level: 1, rect: { x: 10, z: 0, w: 6, d: 8 } };
  const walls = sharedWallSegments(a, b);
  assert.equal(walls.length, 1);
  assert.equal(walls[0].axis, 'z');
  assert.equal(walls[0].at, 10);
  assert.equal(walls[0].length, 8);
  assert.equal(walls[0].thickness, WALL_THICKNESS);
  assert.deepEqual(sharedWallSegments(a, { ...b, level: 2 }), []);
});

test('geometry contract: a door is on the shared wall and stays inside the room span', () => {
  const a = { id: 'a', level: 1, rect: { x: 0, z: 0, w: 10, d: 8 } };
  const b = { id: 'b', level: 1, rect: { x: 10, z: 0, w: 6, d: 8 } };
  const walls = sharedWallSegments(a, b);
  assert.equal(
    doorOnSharedWall(walls, { side: 'east', at: 4, width: 2 }, a),
    true,
    'an east door on x = 10 is on the shared wall'
  );
  assert.equal(doorOnSharedWall(walls, { side: 'west', at: 4, width: 2 }, a), false);
  assert.equal(
    doorOnSharedWall(walls, { side: 'east', at: 9.5, width: 2 }, a),
    false,
    'a door that misses the shared span is not on the shared wall'
  );
});

test('geometry contract: real room openings land on their corridor and inside their own wall', () => {
  const rooms = shellsForLevel(2).filter((shell) => shell.category !== 'circulation');
  let checked = 0;
  for (const room of rooms) {
    const opening = circulationOpeningForShell(room);
    if (!opening) continue;
    const corridor = corridorForShell(room);
    assert.ok(corridor, `${room.id} has a corridor`);
    assert.equal(corridor.category, 'circulation');
    assert.ok(opening.width > 0, `${room.id} opening has width`);
    const alongX = opening.side === 'north' || opening.side === 'south';
    const min = alongX ? room.rect.x : room.rect.z;
    const max = alongX ? room.rect.x + room.rect.w : room.rect.z + room.rect.d;
    assert.ok(
      opening.at >= min - ALIGNMENT_TOLERANCE && opening.at <= max + ALIGNMENT_TOLERANCE,
      `${room.id} opening sits on its own wall`
    );
    checked += 1;
  }
  assert.ok(checked >= 3, 'the plan gives several L2 rooms a real corridor opening');
});

test('geometry contract: cabanas share one geometry unit; the registry owns the mapping', () => {
  assert.equal(geometryIdForShell('meridian.l10.roof-cabanas-3'), 'meridian.l10.roof-cabanas');
  assert.equal(registryGeometryId('meridian.l10.roof-cabanas-3'), 'meridian.l10.roof-cabanas');
  assert.equal(geometryIdForShell('meridian.l2.gaming-hall'), 'meridian.l2.gaming-hall');
});

/* ─────────────────────────── load / unload ─────────────────────────── */

test('shell loading: loads near rooms and unloads far rooms without duplicates', () => {
  const level = 2;
  const units = new Set(shellsForLevel(level).map((shell) => geometryIdForShell(shell.id)));
  assert.ok(units.size > 4);
  const focus = shellCentre(shellById('meridian.l2.gaming-hall'));
  const plan = planShellLoading({
    level,
    focus,
    loaded: [...units],
    radius: 14,
    unloadRadius: 18,
  });
  assert.ok(plan.unload.length > 0, 'far rooms unload');
  assert.equal(plan.load.length, 0, 'already loaded rooms are not loaded twice');
  assert.equal(new Set(plan.keep).size, plan.keep.length, 'keep has no duplicates');
  for (const id of plan.unload) assert.ok(!plan.keep.includes(id), `${id} cannot unload and stay`);

  const fresh = planShellLoading({ level, focus, loaded: [], radius: 14, unloadRadius: 18 });
  assert.ok(fresh.load.length > 0, 'a fresh interior loads its near rooms');
  assert.ok(fresh.load.length < units.size, 'it does not load the whole level');
  assert.equal(new Set(fresh.load).size, fresh.load.length, 'load has no duplicates');
});

test('shell loading: circulation and the focused room are never unloaded', () => {
  const level = 1;
  const corridor = shellsForLevel(level).find((shell) => shell.category === 'circulation');
  const unit = geometryIdForShell(corridor.id);
  const plan = planShellLoading({
    level,
    focus: { x: 0, z: 80 },
    loaded: [unit, ...shellsForLevel(level).map((shell) => geometryIdForShell(shell.id))],
    radius: 6,
    unloadRadius: 8,
    always: [unit],
  });
  assert.ok(plan.keep.includes(unit));
  assert.ok(!plan.unload.includes(unit));
});

test('shell loading: a phone keeps fewer rooms resident than a desktop', () => {
  const level = 2;
  const focus = shellCentre(shellById('meridian.l2.gaming-hall'));
  const desktop = planShellLoading({ level, focus, loaded: [], radius: 44, unloadRadius: 56 });
  const phone = planShellLoading({ level, focus, loaded: [], radius: 26, unloadRadius: 34 });
  assert.ok(phone.load.length < desktop.load.length);
});

/* ─────────────────────────── shared assets ─────────────────────────── */

test('asset ledger: one instance is shared, and it is released only by its last user', () => {
  let created = 0;
  let disposed = 0;
  const ledger = createShellAssetLedger({
    create: () => {
      created += 1;
      return { id: created };
    },
    dispose: () => {
      disposed += 1;
    },
  });
  const first = ledger.acquire('shell-a', 'floor:oak_parquet');
  const second = ledger.acquire('shell-b', 'floor:oak_parquet');
  assert.equal(first, second, 'both rooms get the same finish asset');
  assert.equal(created, 1);
  assert.equal(ledger.refCount('floor:oak_parquet'), 2);
  ledger.releaseUnit('shell-a');
  assert.equal(disposed, 0, 'the neighbour still uses it');
  assert.equal(ledger.refCount('floor:oak_parquet'), 1);
  ledger.releaseUnit('shell-b');
  assert.equal(disposed, 1);
  assert.equal(ledger.refCount('floor:oak_parquet'), 0);
  assert.deepEqual(ledger.stats(), { assets: 0, units: 0, hits: 1, misses: 1, shared: 1 });
});

/* ─────────────────────────── design isolation ─────────────────────────── */

test('room design: a patch changes one shell and no neighbour, and stays valid', () => {
  assert.deepEqual(validateShellDesigns(), []);
  const before = shellDesign('meridian.l2.player-club');
  const isolation = designIsIsolated(NIGHTCLUB, {
    materials: { floor: 'veined_marble' },
    lighting: { mood: 'night', lux: 70 },
  });
  assert.equal(isolation.ok, true);
  assert.deepEqual(isolation.changed, []);
  assert.equal(shellDesign('meridian.l2.player-club').materials.floor, before.materials.floor);
});

/* ─────────────────────────── persistence, versions, rollback ─────────────────────────── */

test('design storage: publish, revision history, rollback and neighbour isolation', () => {
  const actor = { id: 'u_staff', role: 'staff' };
  const first = publishShellDesign(
    NIGHTCLUB,
    { materials: { floor: 'oak_parquet' }, lighting: { mood: 'evening', lux: 210 } },
    actor,
    { expectedRevision: 0 }
  );
  assert.equal(first.revision, 1);
  assert.equal(first.materials.floor, 'oak_parquet');

  const second = publishShellDesign(
    NIGHTCLUB,
    { materials: { floor: 'terrazzo' } },
    actor,
    { expectedRevision: 1 }
  );
  assert.equal(second.revision, 2);
  assert.equal(second.materials.floor, 'terrazzo');
  assert.equal(second.lighting.mood, 'evening', 'a partial patch keeps the rest of the room');
  assert.equal(second.lighting.lux, 210);

  const history = shellDesignHistory(NIGHTCLUB, actor);
  assert.equal(history.length, 2);
  assert.equal(history[0].revision, 2);

  const restored = revertShellDesign(NIGHTCLUB, 1, actor, { expectedRevision: 2 });
  assert.equal(restored.revision, 3);
  assert.equal(restored.materials.floor, 'oak_parquet', 'rollback restores the old finish');
  assert.equal(shellDesignHistory(NIGHTCLUB, actor).length, 3, 'rollback is a new revision');

  assert.equal(
    getShellDesign('meridian.l2.player-club').revision,
    0,
    'the neighbouring room has its own record'
  );

  const level = listShellDesigns(2);
  assert.equal(level.level, 2);
  assert.equal(level.designs[NIGHTCLUB].revision, 3);
  assert.equal(level.designs['meridian.l2.player-club'], undefined);
});

test('design storage: only the suite owner or staff may publish; visitors cannot', () => {
  assert.throws(
    () => publishShellDesign(NIGHTCLUB, { materials: { floor: 'oak_parquet' } }, { id: 'u_player', role: 'player' }),
    (error) => error.status === 403
  );
  const owned = publishShellDesign(
    SUITE,
    { materials: { wall: 'sage' } },
    { id: 'u_player', role: 'player' },
    { expectedRevision: 0 }
  );
  assert.equal(owned.revision, 1);
  assert.equal(owned.materials.wall, 'sage');
  assert.throws(
    () => publishShellDesign(SUITE, { materials: { wall: 'sage' } }, { id: 'u_staff', role: 'player' }, { expectedRevision: 1 }),
    (error) => error.status === 403
  );
});

test('design storage: rejects an invalid design and a stale revision', () => {
  assert.throws(
    () =>
      publishShellDesign(
        NIGHTCLUB,
        { materials: { floor: 'not_a_finish' } },
        { id: 'u_staff', role: 'staff' }
      ),
    (error) => error.status === 422 && error.detail.errors.includes('unknown_floor_finish')
  );
  assert.throws(
    () =>
      publishShellDesign(
        NIGHTCLUB,
        { materials: { floor: 'terrazzo' } },
        { id: 'u_staff', role: 'staff' },
        { expectedRevision: 1 }
      ),
    (error) => error.status === 409
  );
});

test('design storage: survives a reload in a new process', () => {
  const moduleUrl = new URL('../meridianDesigns.mjs', import.meta.url).href;
  const code = `import(${JSON.stringify(moduleUrl)}).then((m) => {
    const design = m.getShellDesign(${JSON.stringify(NIGHTCLUB)});
    console.log(JSON.stringify({ revision: design.revision, floor: design.materials.floor }));
  }).catch((error) => { console.error(error); process.exit(1); });`;
  const child = spawnSync(process.execPath, ['-e', code], {
    env: { ...process.env, LOFTLIFE_DATA_DIR: process.env.LOFTLIFE_DATA_DIR },
    encoding: 'utf8',
    timeout: 30000,
  });
  assert.equal(child.status, 0, child.stderr);
  const read = JSON.parse(child.stdout.trim().split('\n').at(-1));
  assert.equal(read.revision, 3);
  assert.equal(read.floor, 'oak_parquet');
});
