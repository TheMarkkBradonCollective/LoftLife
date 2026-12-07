import test from 'node:test';
import assert from 'node:assert/strict';

import {
  APPROACH_RING,
  SEAT_OCCUPANCY_RADIUS,
  createInteractionRegistry,
  interactionAllowed,
  interactionAnimation,
  interactionRange,
  interactionReasonText,
  normalizeInteraction,
  occupiedSeatKeys,
  planSeatInteraction,
  resolveApproach,
  seatKey,
} from '../../shared/interactions.mjs';

/**
 * Universal interaction contract.
 *
 * These tests drive the shared rules the renderer uses for every click, tap and
 * E press. Nothing here re-implements collision or occupancy: a failure means a
 * player really could sit inside furniture, share one seat, or be sent through
 * a different space.
 */

const seat = (id, x, z, extra = {}) => ({
  id,
  label: `Seat ${id}`,
  seatPos: { x, y: 0.44, z },
  approachPos: { x: x + 1, z },
  facingYaw: Math.PI,
  ...extra,
});

const player = (id, x, z, extra = {}) => ({
  connId: id,
  x,
  z,
  location: 'lobby',
  ...extra,
});

test('registry normalises targets and finds the nearest usable one', () => {
  const registry = createInteractionRegistry([
    { id: 'a', kind: 'seat', label: 'Sofa', position: { x: 0, z: 0 } },
    { id: 'b', kind: 'door', label: 'Door', position: { x: 3, z: 0 } },
    { id: '', kind: 'seat', position: { x: 1, z: 1 } },
  ]);
  assert.equal(registry.size, 2);
  assert.equal(registry.get('a').range, 2.0);
  assert.equal(registry.get('b').range, 3.0);
  assert.equal(registry.get('missing'), null);

  const near = registry.nearest({ x: 0.4, z: 0 });
  assert.equal(near.target.id, 'a');
  assert.ok(Math.abs(near.distance - 0.4) < 1e-9);

  const doorOnly = registry.nearest({ x: 0.4, z: 0 }, { kind: 'door', maxDistance: 5 });
  assert.equal(doorOnly.target.id, 'b');

  assert.equal(registry.nearest({ x: 0.4, z: 0 }, { maxDistance: 0.1 }), null);
  assert.equal(registry.remove('a'), true);
  assert.equal(registry.size, 1);
});

test('an object with no coordinates is unusable rather than NaN', () => {
  const target = normalizeInteraction({ id: 'x', kind: 'seat', position: { x: 'nope' } });
  assert.equal(target.position, null);
  const registry = createInteractionRegistry([target]);
  assert.equal(registry.nearest({ x: 0, z: 0 }), null);
});

test('kind defaults cover every class of interactable', () => {
  assert.equal(interactionRange('door'), 3.0);
  assert.equal(interactionRange('seat'), 2.0);
  assert.equal(interactionRange('seat', 3.4), 3.4);
  assert.equal(interactionAnimation('seat'), 'sit');
  assert.equal(interactionAnimation('bed'), 'lie');
  assert.equal(interactionRange('unknown-kind'), 2.6);
});

test('approach prefers the builder standing point, then samples collision', () => {
  const center = { x: 0, z: 0 };
  const at = { x: 6, z: 0 };
  const open = resolveApproach({
    center,
    player: at,
    preferred: { x: 1, z: 0 },
    isWalkable: () => true,
  });
  assert.deepEqual({ x: open.x, z: open.z }, { x: 1, z: 0 });

  // The preferred point is inside furniture, so the ring must supply a
  // reachable point at the same distance from the object.
  const blocked = (x, z) => Math.hypot(x - 1, z) > 0.4;
  const ring = resolveApproach({
    center,
    player: at,
    preferred: { x: 1, z: 0 },
    isWalkable: blocked,
  });
  assert.ok(ring);
  assert.ok(Math.hypot(ring.x, ring.z) >= APPROACH_RING.min);
  assert.ok(ring.x !== 1);

  // No walkable point at all is reported as unreachable, never a straight-line
  // fallback that would push the body through a wall.
  assert.equal(resolveApproach({ center, player: at, isWalkable: () => false }), null);
});

test('approach never selects a point beyond the object range', () => {
  const result = resolveApproach({
    center: { x: 0, z: 0 },
    player: { x: 9, z: 0 },
    range: 1.4,
    isWalkable: () => true,
  });
  assert.ok(result);
  assert.ok(Math.hypot(result.x, result.z) <= 1.4);
});

test('individual seats are keyed per space, so suites do not share seats', () => {
  assert.notEqual(seatKey('suite:402', 'cozy_bed'), seatKey('suite:305', 'cozy_bed'));
});

test('occupancy follows authoritative positions and ignores players standing by', () => {
  const seats = [seat('a', 0, 0), seat('b', 2, 0)];
  const players = [
    player('p1', 0, 0), // sitting on seat A
    player('p2', 0, 0.9), // standing beside seat A, not on it
  ];
  const occupied = occupiedSeatKeys(seats, players, {
    spaceId: 'lobby',
    location: 'lobby',
    radius: SEAT_OCCUPANCY_RADIUS,
  });
  assert.equal(occupied.get(seatKey('lobby', 'a')).name, 'Another player');
  assert.equal(occupied.has(seatKey('lobby', 'b')), false);

  // The local player is excluded: leaving your own seat must be possible.
  const withoutSelf = occupiedSeatKeys(seats, players, {
    spaceId: 'lobby',
    location: 'lobby',
    selfId: 'p1',
  });
  assert.equal(withoutSelf.has(seatKey('lobby', 'a')), false);
});

test('occupancy does not leak between hotel suites or interiors', () => {
  const seats = [seat('bed', 0, 0)];
  const otherSuite = [player('p1', 0, 0, { location: 'room', room: '305' })];
  const occupied = occupiedSeatKeys(seats, otherSuite, {
    spaceId: 'suite:402',
    location: 'room',
    room: '402',
  });
  assert.equal(occupied.size, 0);

  const sameSuite = [player('p2', 0, 0, { location: 'resident_room', room: '402' })];
  const mine = occupiedSeatKeys(seats, sameSuite, {
    spaceId: 'suite:402',
    location: 'room',
    room: '402',
  });
  assert.equal(mine.has(seatKey('suite:402', 'bed')), true);

  // Different interiors never share occupancy even at identical coordinates.
  assert.equal(
    occupiedSeatKeys(seats, [player('p3', 0, 0, { location: 'casino' })], {
      spaceId: 'lobby',
      location: 'lobby',
    }).size,
    0
  );
});

test('two players can never claim the same individual seat', () => {
  const seats = [seat('left', 0, 0), seat('right', 2.4, 0)];
  const players = [player('p1', 0, 0, { location: 'food_court' })];
  const space = { spaceId: 'food_court', location: 'food_court', players };
  const walkable = () => true;

  const taken = planSeatInteraction({ seat: seats[0], player: { x: 0.5, z: 0.5 }, ...space, isWalkable: walkable });
  assert.equal(taken.status, 'occupied');

  const free = planSeatInteraction({ seat: seats[1], player: { x: 0.5, z: 0.5 }, ...space, isWalkable: walkable });
  assert.equal(free.status, 'available');
  assert.ok(free.approach);
});

test('seat planning reports in-range for E while still planning the walk', () => {
  const target = seat('sofa', 0, 0);
  const walkable = () => true;
  const far = planSeatInteraction({
    seat: target,
    player: { x: 8, z: 0 },
    spaceId: 'lobby',
    location: 'lobby',
    isWalkable: walkable,
  });
  assert.equal(far.status, 'available');
  assert.equal(far.inRange, false);

  const near = planSeatInteraction({
    seat: target,
    player: { x: 1.2, z: 0 },
    spaceId: 'lobby',
    location: 'lobby',
    isWalkable: walkable,
  });
  assert.equal(near.inRange, true);
  assert.equal(near.facingYaw, Math.PI);
});

test('unreachable and invalid seats fail without a fallback position', () => {
  const blocked = planSeatInteraction({
    seat: seat('blocked', 0, 0),
    player: { x: 4, z: 0 },
    spaceId: 'lobby',
    location: 'lobby',
    isWalkable: () => false,
  });
  assert.equal(blocked.status, 'unreachable');
  assert.equal(blocked.approach, null);

  const invalid = planSeatInteraction({
    seat: { id: 'ghost', kind: 'seat' },
    player: { x: 0, z: 0 },
    spaceId: 'lobby',
    location: 'lobby',
    isWalkable: () => true,
  });
  assert.equal(invalid.status, 'invalid');
});

test('beds use the lie pose and seats the sit pose', () => {
  const bed = normalizeInteraction({ id: 'bed', kind: 'bed', seat: { seatPos: { x: 0, y: 0.5, z: 0 } } });
  assert.equal(bed.animation, 'lie');
  const chair = normalizeInteraction({ id: 'chair', kind: 'seat', seat: { seatPos: { x: 0, y: 0.4, z: 0 } } });
  assert.equal(chair.animation, 'sit');
});

test('repeat interactions are debounced and failures read the same everywhere', () => {
  assert.equal(interactionAllowed(0, 100), true);
  assert.equal(interactionAllowed(1000, 1100), false);
  assert.equal(interactionAllowed(1000, 1600), true);
  assert.match(interactionReasonText('occupied', 'Atrium Sofa'), /Atrium Sofa is occupied/);
  assert.match(interactionReasonText('unreachable', 'the counter'), /Can’t reach the counter/);
  assert.equal(interactionReasonText('available'), '');
});
