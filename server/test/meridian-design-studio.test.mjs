/**
 * Phase 3 — design studio contract.
 *
 * These tests cover the editor's data path without a GPU: placement validation,
 * independent furniture, publishing, revision history, rollback, reset,
 * permissions and the room list the studio is allowed to show.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.LOFTLIFE_DATA_DIR = mkdtempSync(path.join(os.tmpdir(), 'loftlife-meridian-studio-'));

const { db } = await import('../../server/db.mjs');
const {
  editableShellsFor,
  getShellDesign,
  publishShellDesign,
  resetShellDesign,
  revertShellDesign,
  shellDesignHistory,
} = await import('../../server/meridianDesigns.mjs');
const {
  designIsIsolated,
  shellDesign,
  validatePlacements,
  validateShellDesign,
  validateShellDesigns,
} = await import('../../shared/meridian-room-design.mjs');
const {
  FURNITURE_CATALOGUE,
  MAX_PLACEMENTS,
  clampPlacementToVolume,
  furnitureById,
  placementHalfExtents,
  placementInsideVolume,
} = await import('../../shared/meridian-furniture-catalogue.mjs');
const { shellVolume } = await import('../../shared/meridian-coordinates.mjs');
const { SHELLS, shellById } = await import('../../shared/meridian-shells.mjs');

const NIGHTCLUB = 'meridian.l2.nightclub';
const NEIGHBOUR = 'meridian.l2.club-lounge';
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

const staff = { id: 'u_staff', role: 'staff' };
const player = { id: 'u_player', role: 'player' };

function insideRoom(shellId, overrides = {}) {
  const volume = shellVolume(shellById(shellId));
  return {
    uid: 'p1',
    catalogId: 'sofa',
    x: volume.x + volume.w / 2,
    z: volume.z + volume.d / 2,
    yaw: 0,
    scale: 1,
    ...overrides,
  };
}

/* ───────────────────────── furniture boundary rules ───────────────────────── */

test('studio: a placement inside the room volume is valid and one outside is not', () => {
  const volume = shellVolume(shellById(NIGHTCLUB));
  const centre = insideRoom(NIGHTCLUB);
  assert.deepEqual(validatePlacements(shellById(NIGHTCLUB), [centre]), []);
  assert.equal(placementInsideVolume(volume, centre), true);

  const outside = { ...centre, x: volume.x - 0.5 };
  assert.equal(placementInsideVolume(volume, outside), false);
  assert.deepEqual(validatePlacements(shellById(NIGHTCLUB), [outside]), ['placement_0_outside_room']);

  const onWall = { ...centre, x: volume.x + 0.04 };
  assert.equal(placementInsideVolume(volume, onWall), false, 'a sofa cannot sit in the shared wall');
});

test('studio: rotated footprints are measured, not guessed', () => {
  const sofa = furnitureById('sofa');
  const straight = placementHalfExtents(sofa, 0, 1);
  const turned = placementHalfExtents(sofa, 90, 1);
  assert.ok(Math.abs(straight.hw - sofa.w / 2) < 1e-9);
  assert.ok(Math.abs(turned.hw - sofa.d / 2) < 1e-9);
  assert.ok(Math.abs(turned.hd - sofa.w / 2) < 1e-9);
});

test('studio: unknown furniture, bad uid, bad scale and duplicates are rejected', () => {
  const shell = shellById(NIGHTCLUB);
  const good = insideRoom(NIGHTCLUB);
  assert.ok(validatePlacements(shell, [{ ...good, catalogId: 'not_a_piece' }]).includes('placement_0_unknown_furniture'));
  assert.ok(validatePlacements(shell, [{ ...good, uid: '' }]).includes('placement_0_bad_uid'));
  assert.ok(validatePlacements(shell, [{ ...good, scale: 9 }]).includes('placement_0_bad_scale'));
  assert.ok(validatePlacements(shell, [{ ...good, yaw: 1e9 }]).includes('placement_0_bad_rotation'));
  assert.ok(validatePlacements(shell, [good, { ...good }]).includes('placement_1_duplicate_uid'));
  assert.ok(
    validatePlacements(shell, new Array(MAX_PLACEMENTS + 1).fill(good)).includes('placements_too_many')
  );
  assert.ok(validatePlacements(shell, 'nope').includes('placements_must_be_an_array'));
  assert.equal(FURNITURE_CATALOGUE.length >= 20, true, 'the catalogue is real, not one token piece');
});

test('studio: dragging clamps a piece to its own room and never to a neighbour', () => {
  const volume = shellVolume(shellById(NIGHTCLUB));
  const clamped = clampPlacementToVolume(volume, {
    catalogId: 'sofa',
    x: volume.x - 50,
    z: volume.z + volume.d + 50,
    yaw: 0,
    scale: 1,
  });
  const shell = shellById(NIGHTCLUB);
  assert.equal(
    placementInsideVolume(volume, { catalogId: 'sofa', ...clamped, yaw: 0, scale: 1 }),
    true,
    'the clamped position is inside this room'
  );
  for (const other of SHELLS) {
    if (other.id === shell.id || other.level !== shell.level) continue;
    const otherVolume = shellVolume(other);
    if (!otherVolume) continue;
    const insideOther =
      clamped.x > otherVolume.x &&
      clamped.x < otherVolume.x + otherVolume.w &&
      clamped.z > otherVolume.z &&
      clamped.z < otherVolume.z + otherVolume.d;
    if (insideOther) {
      // Sharing a wall is fine; being *inside* a neighbour is not, except for
      // the cabanas, which share one plan block.
      assert.ok(
        other.id.includes('roof-cabanas') || shell.roomNumber,
        `${NIGHTCLUB} clamp must not land inside ${other.id}`
      );
    }
  }
});

/* ───────────────────────── publish, history, rollback, reset ───────────────────────── */

test('studio: furniture placements publish, persist and stay independent', () => {
  const neighbourBefore = JSON.stringify(shellDesign(NEIGHBOUR));
  const design = publishShellDesign(
    NIGHTCLUB,
    { placements: [insideRoom(NIGHTCLUB)], materials: { floor: 'terrazzo' } },
    staff,
    { expectedRevision: 0 }
  );
  assert.equal(design.revision, 1);
  assert.equal(design.placements.length, 1);
  assert.equal(design.placements[0].catalogId, 'sofa');
  assert.deepEqual(validateShellDesigns(), []);
  assert.equal(JSON.stringify(shellDesign(NEIGHBOUR)), neighbourBefore, 'the neighbour is untouched');
  assert.equal(
    validateShellDesign(NEIGHBOUR, { placements: [insideRoom(NEIGHBOUR)] }).ok,
    true,
    'the neighbour accepts its own placements independently'
  );
});

test('studio: moving one piece creates a revision and rollback restores its position', () => {
  const volume = shellVolume(shellById(NIGHTCLUB));
  const moved = publishShellDesign(
    NIGHTCLUB,
    { placements: [insideRoom(NIGHTCLUB, { x: volume.x + volume.w * 0.3 })] },
    staff,
    { expectedRevision: 1 }
  );
  assert.equal(moved.revision, 2);
  assert.ok(Math.abs(moved.placements[0].x - (volume.x + volume.w * 0.3)) < 1e-9);

  const history = shellDesignHistory(NIGHTCLUB, staff);
  assert.equal(history[0].revision, 2);
  assert.equal(history[1].design.placements[0].x === moved.placements[0].x, false);

  const restored = revertShellDesign(NIGHTCLUB, 1, staff, { expectedRevision: 2 });
  assert.equal(restored.revision, 3);
  assert.equal(restored.placements[0].catalogId, 'sofa');
  assert.equal(restored.materials.floor, 'terrazzo');
  assert.equal(shellDesignHistory(NIGHTCLUB, staff).length, 3, 'rollback is a new revision');
});

test('studio: invalid furniture never reaches storage', () => {
  const before = getShellDesign(NIGHTCLUB).revision;
  assert.throws(
    () => publishShellDesign(NIGHTCLUB, { placements: [insideRoom(NIGHTCLUB, { catalogId: 'hologram' })] }, staff),
    (error) => error.status === 422
  );
  assert.equal(getShellDesign(NIGHTCLUB).revision, before, 'a rejected publish changes nothing');
});

test('studio: reset returns the room to its original design and keeps history', () => {
  const before = shellDesignHistory(NIGHTCLUB, staff).length;
  const reset = resetShellDesign(NIGHTCLUB, staff, { expectedRevision: 3 });
  assert.equal(reset.revision, 4);
  assert.deepEqual(reset.placements, [], 'the original room has no studio furniture');
  assert.equal(reset.materials.floor, shellDesign(NIGHTCLUB).materials.floor);
  assert.equal(shellDesignHistory(NIGHTCLUB, staff).length, before + 1);
});

test('studio: an owner may edit their suite, a different player may not', () => {
  const owned = publishShellDesign(SUITE, { placements: [] }, player, { expectedRevision: 0 });
  assert.equal(owned.revision, 1);
  assert.throws(
    () => publishShellDesign(SUITE, { placements: [] }, { id: 'u_other', role: 'player' }),
    (error) => error.status === 403
  );
  assert.throws(
    () => publishShellDesign(NEIGHBOUR, { placements: [] }, { id: 'u_guest', role: 'guest' }),
    (error) => error.status === 403
  );
});

test('studio: the room list is permission-scoped and flags non-geometry suites', () => {
  const staffList = editableShellsFor(staff);
  assert.equal(staffList.length, SHELLS.length);
  assert.equal(staffList.every((entry) => typeof entry.revision === 'number'), true);
  assert.equal(staffList.find((entry) => entry.id === SUITE).previewable, false);
  assert.equal(staffList.find((entry) => entry.id === NIGHTCLUB).previewable, true);

  const playerList = editableShellsFor(player);
  assert.deepEqual(playerList.map((entry) => entry.id), [SUITE]);
  assert.deepEqual(editableShellsFor({ id: 'nobody', role: 'guest' }), []);
});

test('studio: a room change is isolated from every neighbour', () => {
  const patch = {
    materials: { wall: 'sage' },
    placements: [insideRoom(NIGHTCLUB, { catalogId: 'bar_counter', scale: 1.2 })],
  };
  const isolation = designIsIsolated(NIGHTCLUB, patch);
  assert.equal(isolation.ok, true);
  assert.deepEqual(isolation.changed, []);
});
