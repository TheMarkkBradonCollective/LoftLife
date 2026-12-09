/**
 * Floor 1 acceptance tests — the approved plus-shaped floor.
 *
 * These tests check the floor itself, not the rest of the building: the plus
 * footprint, the four equal 44 × 36 m wings, the Grand Central Atrium, every
 * wall-fronted destination, the lift banks, the multiplayer shell contract and
 * the transitions between the atrium, a wing and a destination.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ATRIUM_SIZE,
  FLOOR1_BOUNDS,
  FLOOR1_DESTINATIONS,
  FLOOR1_LIFTS,
  FLOOR1_LIFT_BANKS,
  FLOOR1_PLATES,
  FLOOR1_PRIMARY_SHELLS,
  FLOOR1_SPACES,
  FLOOR1_WINGS,
  WING_CIRCULATION_WIDTH,
  WING_LENGTH,
  WING_WIDTH,
  floor1DestinationInventory,
  floor1ZoneAt,
  validateFloor1,
} from '../../shared/meridian-floor1.mjs';
import {
  SHELLS,
  arrivalShellForLevel,
  resolveShellEntry,
  shellAt,
  shellById,
  shellForDoor,
  shellOccupancy,
  shellSummary,
  shellsConnected,
  shellsForLevel,
} from '../../shared/meridian-shells.mjs';
import { isSameScene } from '../../shared/presence.mjs';
import { createMeridianElevators, validateMeridianElevators } from '../../scripts/elevators/shells/meridian.mjs';

const LEVEL = 1;

test('Floor 1 is the approved plus footprint', () => {
  assert.deepEqual(validateFloor1(), []);
  assert.deepEqual(FLOOR1_BOUNDS, { x: -62, z: -62, w: 124, d: 124 });
  assert.equal(FLOOR1_PLATES.length, 5, 'the atrium and four wings are five plates');
  assert.equal(ATRIUM_SIZE, 36);
  assert.equal(WING_LENGTH, 44);
  assert.equal(WING_WIDTH, 36);
  assert.equal(WING_CIRCULATION_WIDTH, 18, 'clear circulation either side of the lounge');
  for (const plate of FLOOR1_PLATES) {
    assert.ok(plate.x >= FLOOR1_BOUNDS.x && plate.z >= FLOOR1_BOUNDS.z);
    assert.ok(plate.x + plate.w <= FLOOR1_BOUNDS.x + FLOOR1_BOUNDS.w);
    assert.ok(plate.z + plate.d <= FLOOR1_BOUNDS.z + FLOOR1_BOUNDS.d);
  }
});

test('the Grand Atrium is an independent destination', () => {
  const atrium = FLOOR1_SPACES.find((space) => space.id === 'grand-atrium');
  assert.ok(atrium);
  assert.equal(atrium.name, 'Grand Central Atrium');
  assert.equal(atrium.kind, 'circulation');
  assert.deepEqual(atrium.rect, { x: -18, z: -18, w: 36, d: 36 });
  for (const id of ['atrium-lounge', 'atrium-bar', 'atrium-stage', 'reception', 'concierge']) {
    const space = FLOOR1_SPACES.find((entry) => entry.id === id);
    assert.ok(space, `the atrium has ${id}`);
    assert.ok(space.rect.x >= atrium.rect.x && space.rect.x + space.rect.w <= atrium.rect.x + atrium.rect.w);
    assert.ok(space.rect.z >= atrium.rect.z && space.rect.z + space.rect.d <= atrium.rect.z + atrium.rect.d);
  }
  assert.equal(floor1ZoneAt(0, 0), 'grand-atrium');
});

test('four equal wings, each with a central lounge and destinations on both sides', () => {
  assert.equal(FLOOR1_WINGS.length, 4);
  for (const wing of FLOOR1_WINGS) {
    const area = wing.rect.w * wing.rect.d;
    assert.equal(area, WING_LENGTH * WING_WIDTH, `${wing.id} is 44 × 36 m`);
      assert.ok(wing.rect.w === WING_LENGTH || wing.rect.d === WING_LENGTH);
    const lounge = wing.spaces.find((space) => space.id === wing.lounge);
    assert.ok(lounge, `${wing.id} has its central lounge`);
    const destinations = wing.spaces.filter((space) => space.wing === wing.id);
    assert.equal(destinations.length, 6, `${wing.id} has six destinations`);
    assert.ok(destinations.some((space) => space.row === 'north'));
    assert.ok(destinations.some((space) => space.row === 'south'));
    for (const destination of destinations) {
      assert.ok(destination.door, `${destination.id} has a door`);
      assert.ok(destination.entrance?.style, `${destination.id} has a designed entrance`);
      assert.ok(destination.door.width >= 4.4, `${destination.id} frontage is not a plain door`);
      assert.ok(destination.activity, `${destination.id} has an activity`);
    }
    assert.equal(floor1ZoneAt(wing.rect.x + wing.rect.w / 2, wing.rect.z + wing.rect.d / 2), wing.id);
  }
});

test('the destination inventory lists every room with its entrance and activity', () => {
  const inventory = floor1DestinationInventory();
  assert.equal(inventory.length, FLOOR1_SPACES.length - 1, 'every space except the atrium hall itself');
  assert.equal(FLOOR1_DESTINATIONS.length, 24, 'four wings × six destinations');
  for (const entry of inventory) {
    assert.ok(entry.id && entry.name && entry.size && entry.entrance);
  }
  const ids = new Set(inventory.map((entry) => entry.id));
  assert.equal(ids.size, inventory.length, 'no duplicate destination ids');
});

test('every Floor 1 space is one shell in the existing registry', () => {
  const shells = shellsForLevel(LEVEL);
  assert.equal(shells.length, FLOOR1_SPACES.length);
  assert.equal(shellSummary().byLevel.L1, FLOOR1_SPACES.length);
  for (const space of FLOOR1_SPACES) {
    const shell = shells.find((entry) => entry.spaceId === space.id);
    assert.ok(shell, `${space.id} is a shell`);
    assert.equal(shell.access.mode, 'public', `${space.id} is part of the public floor`);
    assert.ok(shell.capacity >= 2 && shell.capacity <= 160);
  }
  assert.equal(arrivalShellForLevel(LEVEL).id, 'meridian.l1.grand-atrium');
  assert.equal(shellById('meridian.l1.grand-atrium').capacity, 131, 'the floor is sized for 131 people');
  for (const primary of FLOOR1_PRIMARY_SHELLS) {
    assert.ok(shellById(`meridian.l1.${primary}`), `${primary} is a primary shell`);
  }
});

test('two banks of four lifts, ten people per car, no stairs', () => {
  assert.equal(FLOOR1_LIFT_BANKS.length, 2);
  assert.equal(FLOOR1_LIFTS.length, 8);
  assert.ok(FLOOR1_LIFTS.every((lift) => lift.capacity === 10));
  const bankA = FLOOR1_LIFT_BANKS.find((bank) => bank.bank === 'a');
  const bankB = FLOOR1_LIFT_BANKS.find((bank) => bank.bank === 'b');
  assert.deepEqual(bankA.levels, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(bankB.levels, [2, 3, 4, 5, 6, 7, 8, 9]);
  const built = createMeridianElevators();
  assert.deepEqual(validateMeridianElevators(built), []);
  for (const bank of FLOOR1_LIFT_BANKS) {
    const model = built.banks.find((entry) => entry.id === bank.id);
    assert.ok(model, `${bank.id} is integrated with the lift module`);
    assert.equal(model.capacity, 10);
    assert.equal(model.units.length, 4);
  }
  const stair = SHELLS.filter((shell) => shell.level === LEVEL && /stair/.test(shell.id));
  assert.equal(stair.length, 0, 'Floor 1 has no stair shell');
});

test('the multiplayer shells fence the atrium, each wing and each destination', () => {
  const atrium = { location: 'lobby', floor: LEVEL, shell: 'meridian.l1.grand-atrium' };
  const wing = { location: 'lobby', floor: LEVEL, shell: 'meridian.l1.fashion-wing' };
  const shop = { location: 'lobby', floor: LEVEL, shell: 'meridian.l1.fashion-atelier' };

  assert.equal(isSameScene(atrium, { ...atrium, connId: 'other' }), true);
  assert.equal(isSameScene(atrium, wing), false, 'the atrium and a wing are separate rooms');
  assert.equal(isSameScene(wing, shop), false, 'a destination is its own room');
  assert.equal(isSameScene(shop, { location: 'lobby', floor: LEVEL }), false, 'an unshelled client joins no room');

  const occupancy = shellOccupancy([
    { connId: 'c1', userId: 'u1', shell: atrium.shell },
    { connId: 'c2', userId: 'u1', shell: atrium.shell },
    { connId: 'c3', userId: 'u2', shell: wing.shell },
    { connId: 'c4', userId: 'u3', shell: shop.shell },
  ]);
  assert.deepEqual(occupancy, {
    'meridian.l1.grand-atrium': 1,
    'meridian.l1.fashion-wing': 1,
    'meridian.l1.fashion-atelier': 1,
  });
});

test('a destination is resolved from the pose, and its entrance returns to the wing', () => {
  const destination = FLOOR1_DESTINATIONS.find((entry) => entry.id === 'fashion-atelier');
  const c = {
    x: destination.rect.x + destination.rect.w / 2,
    z: destination.rect.z + destination.rect.d / 2,
  };
  assert.equal(shellAt(LEVEL, c.x, c.z)?.id, 'meridian.l1.fashion-atelier');
  assert.equal(shellAt(LEVEL, 0, -8)?.id, 'meridian.l1.grand-atrium', 'open atrium floor');

  const door = shellForDoor('meridian.l1.fashion-atelier');
  assert.ok(door, 'the designed entrance resolves');
  assert.equal(door.shell.id, 'meridian.l1.fashion-atelier');
  assert.equal(door.from.id, 'meridian.l1.fashion-wing', 'exit returns to the same wing entrance');

  assert.equal(shellsConnected('meridian.l1.fashion-atelier', 'meridian.l1.fashion-wing'), true);
  assert.equal(shellsConnected('meridian.l1.fashion-atelier', 'meridian.l1.lifestyle-wing'), false);
  assert.equal(shellsConnected('meridian.l1.grand-atrium', 'meridian.l1.fashion-wing'), true);
  assert.equal(shellsConnected('meridian.l1.grand-atrium', 'meridian.l1.dining-wing'), true);
});

test('the floor refuses a full destination and keeps the player outside', () => {
  const shell = shellById('meridian.l1.ent-arcade');
  assert.ok(shell.capacity >= 2);
  const players = Array.from({ length: shell.capacity }, (_, index) => ({
    connId: `c${index}`,
    userId: `u${index}`,
    shell: shell.id,
  }));
  const refused = resolveShellEntry({ shellId: shell.id, actor: { userId: 'u-x', role: 'player' }, players });
  assert.equal(refused.ok, false);
  assert.equal(refused.code, 'shell_full');
  assert.equal(refused.shell?.id ?? shell.id, shell.id);
});
