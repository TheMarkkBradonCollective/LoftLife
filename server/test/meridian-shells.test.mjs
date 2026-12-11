/**
 * Meridian shell layer acceptance tests.
 *
 * These tests exercise the networked-location contract, not geometry:
 * every enterable space has one shell, every shell has a capacity and an
 * access rule, transitions resolve, presence is fenced, occupancy is accurate,
 * a full shell refuses entry, a disconnect removes the occupant, and a room
 * redesign cannot touch its neighbours or the master floor plan.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MASTER_PLAN,
  SHELLS,
  SHELL_CAPACITY_OVERRIDES,
  arrivalShellForLevel,
  hasShell,
  levelForLocation,
  resolveShellEntry,
  routeBetween,
  shellAt,
  shellById,
  shellCanEnter,
  shellDirectory,
  shellForDoor,
  shellNeighbours,
  shellOccupancy,
  shellOccupants,
  shellSitsOnPlan,
  shellSummary,
  shellsConnected,
  suiteShellForRoom,
  validateShellRegistry,
} from '../../shared/meridian-shells.mjs';
import {
  applyShellDesign,
  designIsIsolated,
  shellDesign,
  validateShellDesign,
  validateShellDesigns,
} from '../../shared/meridian-room-design.mjs';
import { LEVELS, validateArchitecture } from '../../shared/resort-architecture.mjs';
import { isSameScene } from '../../shared/presence.mjs';

const OWNER = { userId: 'u-owner', role: 'player', suiteNumber: '402' };
const RESIDENT = { userId: 'u-resident', role: 'player', suiteNumber: '501' };
const GUEST = { userId: 'g-guest', role: 'guest', isGuest: true, guestRoomNumber: '401' };
const STAFF = { userId: 'u-staff', role: 'staff' };
const VISITOR = { userId: 'u-visitor', role: 'player', suiteNumber: '710', visitingRooms: ['402'] };

test('the shell registry and design layer have no plan problems', () => {
  assert.deepEqual(validateShellRegistry(), []);
  assert.deepEqual(validateShellDesigns(), []);
  assert.deepEqual(validateArchitecture(), [], 'the master plan still validates');
});

test('every independently enterable plan space has exactly one shell', () => {
  for (const level of LEVELS) {
    for (const space of level.spaces ?? []) {
      if (space.kind === 'void' || space.kind === 'core') continue;
      // A zone of the one shared Roof room has no shell of its own by design.
      if (space.subZone) {
        const roofShell = SHELLS.find(
          (shell) => shell.level === level.number && shell.parentSpaceId === 'roof'
        );
        assert.ok(roofShell, `${space.id} sits inside the shared roof shell`);
        continue;
      }
      const matches = SHELLS.filter(
        (shell) => shell.level === level.number && shell.parentSpaceId === space.id
      );
      assert.equal(matches.length, 1, `${space.id} has one shell`);
    }
  }
});

test('every shell id is unique, well formed and has a capacity and an access rule', () => {
  const ids = new Set();
  for (const shell of SHELLS) {
    assert.match(shell.id, /^meridian\.(b1|r|l[1-9]|lift)\.[a-z0-9-]+$/);
    assert.equal(ids.has(shell.id), false, `duplicate ${shell.id}`);
    ids.add(shell.id);
    assert.ok(shell.capacity >= 2 && shell.capacity <= 1209, `${shell.id} capacity`);
    assert.ok(['public', 'residents', 'guest', 'staff', 'owner'].includes(shell.access.mode));
    assert.ok(shell.scripts.length > 0, `${shell.id} has no scripts`);
    assert.ok(shell.interactions.length > 0, `${shell.id} has no interactions`);
    assert.ok(shell.exits.length > 0, `${shell.id} has no exit`);
  }
  // The reduced residential plan has 21 shells per floor plus all public spaces and eight lift cars.
  assert.equal(SHELLS.length, 278);
  assert.equal(shellById('meridian.l3.residential-loop-3').capacity, 969);
  assert.equal(shellById('meridian.l3.suite-301').capacity, 12);
});

test('every lift car is one shared room with ten seats', () => {
  const lifts = SHELLS.filter((shell) => shell.vertical);
  assert.equal(lifts.length, 8, 'four cars per bank, two banks');
  const ids = new Set(lifts.map((shell) => shell.id));
  assert.equal(ids.size, 8, 'each car has its own shell id');
  for (const car of lifts) {
    assert.match(car.id, /^meridian\.lift\.bank-[ab]-[1-4]$/);
    assert.equal(car.category, 'elevator');
    assert.equal(car.role, 'elevator');
    assert.equal(car.capacity, 10, `${car.id} holds ten passengers`);
    assert.equal(car.access.mode, 'public');
    assert.ok(car.levels.length >= 2, `${car.id} serves at least two levels`);
    assert.equal(car.exits.length, car.levels.length, `${car.id} has one exit per served level`);
    for (const level of car.levels) {
      const arrival = arrivalShellForLevel(level);
      assert.ok(arrival, `level ${level} has an arrival shell`);
      assert.ok(
        car.exits.some((exit) => exit.to === arrival.id),
        `${car.id} opens onto level ${level}`
      );
    }
  }
  // Bank A runs from the Lower Level to the Roof; Bank B serves L2-L9 only.
  const bankA = lifts.filter((car) => car.id.includes('bank-a'));
  const bankB = lifts.filter((car) => car.id.includes('bank-b'));
  assert.equal(bankA.length, 4);
  assert.equal(bankB.length, 4);
  for (const car of bankA) {
    assert.ok(car.levels.includes(0), 'Bank A serves the Lower Level');
    assert.ok(car.levels.includes(10), 'Bank A serves the Roof');
  }
  for (const car of bankB) {
    assert.equal(car.levels.includes(0), false, 'Bank B does not serve the Lower Level');
    assert.equal(car.levels.includes(1), false, 'Bank B does not serve L1');
    assert.equal(car.levels.includes(10), false, 'Bank B does not serve the Roof');
  }
  // A lift car is never found by walking: it is entered through its door.
  assert.equal(shellAt(1, 0, 0)?.vertical ?? false, false);
});

test('open plan areas keep their shell but are marked open', () => {
  // The approved plan puts lounges, desks and stages on the hall floor rather
  // than behind walls. They keep their own identity, capacity and occupancy,
  // but the renderer must not isolate them and hide the hall around them.
  const openPlan = SHELLS.filter((shell) => shell.open);
  assert.ok(openPlan.length >= 9, `expected the L1 open plan areas, found ${openPlan.length}`);
  for (const shell of openPlan) {
    assert.equal(shell.level, 1, `${shell.id} is an L1 open plan area`);
    assert.notEqual(shell.category, 'circulation', `${shell.id} keeps its own category`);
  }
  for (const id of [
    'meridian.l1.atrium-lounge',
    'meridian.l1.fashion-lounge',
    'meridian.l1.dining-lounge',
    'meridian.l1.ent-lounge',
    'meridian.l1.life-lounge',
  ]) {
    const shell = shellById(id);
    assert.ok(shell, `${id} exists`);
    assert.equal(shell.open, true, `${id} is an open plan area`);
  }
  // A walled destination is never marked open.
  for (const id of ['meridian.l1.fashion-atelier', 'meridian.l2.theatre', 'meridian.b1.fashion-footwear']) {
    assert.equal(shellById(id)?.open, false, `${id} is an enclosed room`);
  }
});

test('the building inventory matches the brief per level', () => {
  const summary = shellSummary();
  assert.equal(summary.suites, 140, '20 private lofts on each of seven floors');
  assert.equal(summary.byLevel.LL, 52);
  assert.equal(summary.byLevel.L1, 41);
  assert.equal(summary.byLevel.L2, 25);
  assert.equal(summary.byLevel.L9, 21);
  assert.equal(summary.byLevel.R, 5, 'the Roof is one shared shell plus four service rooms');
  for (const floor of [3, 4, 5, 6, 7, 8]) {
    assert.equal(summary.byLevel[`L${floor}`], 21);
  }
  for (const id of [
    'meridian.b1.fashion-footwear',
    'meridian.b1.beauty-salon',
    'meridian.b1.market-food-hall',
    'meridian.b1.market-metro-hall',
    'meridian.l1.grand-atrium',
    'meridian.l1.reception',
    'meridian.l1.concierge',
    'meridian.l1.atrium-bar',
    'meridian.l1.fashion-atelier',
    'meridian.l1.dining-grill',
    'meridian.l1.ent-arcade',
    'meridian.l1.life-home',
    'meridian.l2.gaming-hall',
    'meridian.l2.nightclub',
    'meridian.l2.theatre',
    'meridian.l2.cannabis-lounge',
    'meridian.l2.private-room-1',
    'meridian.l2.private-room-2',
    'meridian.l3.residential-loop-3',
    'meridian.l4.residential-loop-4',
    'meridian.l8.residential-loop-8',
    'meridian.l9.residential-loop-9',
    'meridian.r.roof',
    'meridian.r.roof-changing',
    'meridian.r.roof-restrooms',
    'meridian.r.roof-plant',
  ]) {
    assert.ok(hasShell(id), `${id} is a shell`);
  }
});

test('a room capacity is configurable and enforced', () => {
  const shell = shellById('meridian.l2.nightclub');
  assert.equal(shell.capacity, SHELL_CAPACITY_OVERRIDES['meridian.l2.nightclub']);
  const players = Array.from({ length: shell.capacity }, (_, index) => ({
    connId: `c${index}`,
    userId: `u${index}`,
    shell: shell.id,
  }));
  const full = resolveShellEntry({ shellId: shell.id, actor: RESIDENT, players });
  assert.equal(full.ok, false);
  assert.equal(full.code, 'shell_full');

  const selfInside = resolveShellEntry({
    shellId: shell.id,
    actor: RESIDENT,
    players,
    userId: 'u0',
    connId: 'c0',
  });
  assert.equal(selfInside.ok, true, 'a player already inside is not refused by their own count');

  const room = resolveShellEntry({ shellId: shell.id, actor: RESIDENT, players: players.slice(0, -1) });
  assert.equal(room.ok, true);
  assert.equal(room.count, shell.capacity);
});

test('access rules protect private suites and staff-only rooms', () => {
  const suite = shellById('meridian.l4.suite-402');
  assert.equal(shellCanEnter(suite, OWNER), true);
  assert.equal(shellCanEnter(suite, VISITOR), true, 'an accepted doorbell grants the suite');
  assert.equal(shellCanEnter(suite, RESIDENT), false);
  assert.equal(shellCanEnter(suite, GUEST), false);
  assert.equal(shellCanEnter(suite, null), false);
  assert.equal(shellCanEnter(suite, STAFF), true);

  // The Marketplace support rooms are approved Lower Level destinations, but
  // the backstage rooms stay staff-only.
  const service = shellById('meridian.l2.theatre-backstage');
  assert.equal(shellCanEnter(service, RESIDENT), false);
  assert.equal(shellCanEnter(service, STAFF), true);

  const loop = shellById('meridian.l3.residential-loop-3');
  assert.equal(shellCanEnter(loop, RESIDENT), true);
  assert.equal(shellCanEnter(loop, { ...GUEST, guestRoomNumber: '301' }), true, 'a guest may walk the floor their room is on');
  assert.equal(shellCanEnter(loop, { ...GUEST, guestRoomNumber: '401' }), false, 'a Level 4 guest may not walk Level 3');
  assert.equal(shellCanEnter(shellById('meridian.l4.residential-loop-4'), { ...GUEST, guestRoomNumber: '436' }), true);

  const arrival = shellById('meridian.l1.grand-atrium');
  assert.equal(shellCanEnter(arrival, GUEST), true, 'the public lobby is open to guests');
  assert.equal(shellCanEnter(arrival, null), true, 'public rooms need no account');
});

test('presence is fenced by shell, so rooms never merge', () => {
  const a = { location: 'lobby', floor: 1, shell: 'meridian.l1.dining-grill' };
  const b = { location: 'lobby', floor: 1, shell: 'meridian.l1.dining-wine-room' };
  assert.equal(isSameScene(a, b), false);
  assert.equal(isSameScene(a, { ...a, connId: 'other' }), true);
  const b1 = { location: 'marketplace', floor: 1, shell: 'meridian.b1.market-promenade' };
  assert.equal(isSameScene(a, b1), false, 'B1 and L1 both report floor 1 but are different shells');
  assert.equal(isSameScene({ location: 'world' }, { location: 'world' }), true, 'the city is unchanged');
  assert.equal(isSameScene(a, { location: 'lobby', floor: 1 }), false, 'an unshelled client does not join a shell');
});

test('the same rule applies to Android and desktop presence', () => {
  // Presence carries no platform field: the shell and floor are the only
  // inputs, so two devices seeing the same record resolve the same scene.
  const android = { location: 'hallway', floor: 4, shell: 'meridian.l4.gallery-4-spine' };
  const desktop = { location: 'hallway', floor: 4, shell: 'meridian.l4.gallery-4-spine' };
  assert.equal(isSameScene(android, desktop), true);
  assert.equal(isSameScene(android, { ...desktop, shell: 'meridian.l4.gallery-4-rear' }), false);
});

test('occupancy counts real occupants and drops on disconnect', () => {
  const shellId = 'meridian.l1.grand-atrium';
  const players = [
    { connId: 'a1', userId: 'u1', shell: shellId },
    { connId: 'a2', userId: 'u1', shell: shellId }, // duplicate device
    { connId: 'b1', userId: 'u2', shell: shellId },
    { connId: 'c1', userId: 'u3', shell: 'meridian.l1.dining-grill' },
  ];
  assert.equal(shellOccupants(players, shellId), 2);
  assert.deepEqual(shellOccupancy(players), { [shellId]: 2, 'meridian.l1.dining-grill': 1 });
  const afterDisconnect = players.filter((player) => player.userId !== 'u2');
  assert.equal(shellOccupants(afterDisconnect, shellId), 1, 'a closed socket leaves no ghost occupant');
  assert.deepEqual(shellOccupancy([]), {});
});

test('a shell is resolved from a live pose, with door-threshold hysteresis', () => {
  const roomPoint = { x: 26, z: -13 };
  const inside = shellAt(1, roomPoint.x, roomPoint.z);
  assert.equal(inside.id, 'meridian.l1.dining-grill');
  const kept = shellAt(1, 32.6, -13, { current: 'meridian.l1.dining-grill' });
  assert.equal(kept.id, 'meridian.l1.dining-grill', 'the current shell is kept within the slack band');
  const outside = shellAt(1, 0, 5, { current: 'meridian.l1.dining-grill' });
  assert.equal(outside.id, 'meridian.l1.grand-atrium', 'well away from the destination the atrium wins');
  assert.equal(shellAt(0, -104, -40).id, 'meridian.b1.market-promenade');
  assert.equal(shellAt(10, -2, 2).id, 'meridian.r.roof');
  assert.equal(shellAt(10, 34, -37).id, 'meridian.r.roof', 'the pool deck is the roof shell');
  assert.equal(shellAt(3, 0, 0).id, 'meridian.l3.residential-loop-3');
  assert.equal(shellAt(3, -35, -36).id, 'meridian.l3.suite-301');
});

test('every shell connects to every level arrival and to its neighbours', () => {
  for (const level of LEVELS) {
    const arrival = arrivalShellForLevel(level.number);
    assert.ok(arrival, `level ${level.number} has an arrival shell`);
    assert.equal(arrival.level, level.number);
  }
  const roof = arrivalShellForLevel(10).id;
  for (const shell of SHELLS) {
    assert.ok(routeBetween(shell.id, roof), `${shell.id} reaches the Roof`);
  }
  assert.equal(shellsConnected('meridian.l4.suite-402', 'meridian.l4.residential-loop-4'), true);
  assert.equal(shellsConnected('meridian.l4.suite-402', 'meridian.l4.suite-403'), false);
  assert.ok(shellNeighbours('meridian.l1.grand-atrium').some((shell) => shell.id === 'meridian.l1.reception'));
});

test('doors resolve to the right shell and floor', () => {
  const suite = shellForDoor('suite-entry:402');
  assert.equal(suite.shell.id, 'meridian.l4.suite-402');
  assert.equal(suite.from.id, 'meridian.l4.residential-loop-4');
  const firstSuite = shellForDoor('suite-entry:301');
  assert.equal(firstSuite.from.id, 'meridian.l3.residential-loop-3');
  assert.equal(shellForDoor('lobby:dining').shell.id, 'meridian.l1.dining-wing');
  const grill = shellForDoor('meridian.l1.dining-grill');
  assert.equal(grill.shell.id, 'meridian.l1.dining-grill');
  assert.equal(grill.from.id, 'meridian.l1.dining-wing', 'the entrance returns to the same wing');
  assert.equal(shellForDoor('suite-entry:999'), null);
});

test('level mapping is canonical for B1 and the residential floors', () => {
  assert.equal(levelForLocation('marketplace'), 0);
  assert.equal(levelForLocation('lobby'), 1);
  assert.equal(levelForLocation('casino'), 2);
  assert.equal(levelForLocation('hallway', { hallwayFloor: 6 }), 6);
  assert.equal(levelForLocation('room', { suiteFloor: 8 }), 8);
  assert.equal(suiteShellForRoom('402').id, 'meridian.l4.suite-402');
  assert.equal(suiteShellForRoom('999'), null);
});

test('one room can be redesigned without changing a neighbour', () => {
  const shellId = 'meridian.l4.suite-402';
  const before = shellDesign(shellId);
  const neighbourBefore = shellDesign('meridian.l4.suite-403');
  const result = applyShellDesign(shellId, {
    materials: { floor: 'veined_marble', wall: 'ink' },
    lighting: { mood: 'night', lux: 90 },
    furniture: ['king_bed', 'reading_chair'],
    features: ['ensuite', 'window_wall', 'piano'],
  });
  assert.equal(result.ok, true);
  assert.equal(result.design.materials.floor, 'veined_marble');
  assert.equal(result.design.revision, before.revision + 1);
  assert.deepEqual(shellDesign('meridian.l4.suite-403'), neighbourBefore);
  assert.deepEqual(designIsIsolated(shellId, { lighting: { mood: 'day' } }), { ok: true, changed: [] });
});

test('a redesign cannot leave its shell, invent a finish or steal a script', () => {
  assert.deepEqual(
    validateShellDesign('meridian.l1.dining-grill', { roomRect: { x: -1000, z: 0, w: 5, d: 5 } }).errors,
    ['room_rect_outside_shell']
  );
  assert.ok(validateShellDesign('meridian.l1.dining-grill', { materials: { floor: 'glitter' } }).errors.includes('unknown_floor_finish'));
  assert.ok(
    validateShellDesign('meridian.l1.dining-grill', { scriptOverrides: ['gaming.table'] }).errors.includes(
      'script_not_owned:gaming.table'
    )
  );
  assert.ok(validateShellDesign('meridian.l1.dining-grill', { mystery: true }).errors.includes('unknown_field:mystery'));
  assert.equal(validateShellDesign('meridian.l1.dining-grill', { lighting: { lux: 99999 } }).ok, false);
  assert.equal(validateShellDesign('not-a-shell', {}).ok, false);
});

test('the master plan and the shell rectangles stay in agreement', () => {
  assert.equal(MASTER_PLAN.name, 'FRIENDR Meridian');
  assert.deepEqual(MASTER_PLAN.envelope, { x: -106, z: -72, w: 212, d: 144 });
  for (const level of MASTER_PLAN.levels) {
    // Lift cabs are vertical shells and are counted in their own group.
    const levelShells = SHELLS.filter((shell) => !shell.vertical && shell.level === level.number);
    assert.equal(level.shells, levelShells.length);
    assert.equal(level.arrival, arrivalShellForLevel(level.number).id);
    for (const shell of levelShells) {
      assert.ok(shellSitsOnPlan(shell), `${shell.id} stays on its floor`);
      assert.ok(shell.rect.w > 0 && shell.rect.d > 0);
    }
  }
});

test('the public directory never exposes a suite owner or its interior', () => {
  const view = shellDirectory().find((shell) => shell.id === 'meridian.l4.suite-402');
  assert.equal(view.private, true);
  assert.equal(view.access, 'owner');
  assert.equal(view.roomNumber, '402');
  assert.equal('exits' in view, true);
  assert.equal('ownerId' in view, false);
  assert.equal('rect' in view, false);
  assert.ok(view.capacity > 0);
});
