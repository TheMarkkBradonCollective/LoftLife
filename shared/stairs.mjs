/**
 * Functional stairwells.
 *
 * The building's architectural cores are real vertical circulation, not just
 * drawn stair blocks. Each interior exposes one or two landing points: an
 * "up" point at the foot of the up flight and a "down" point at the top of the
 * down flight. Standing on one and using it moves the player to the adjoining
 * level, so the stairwell is an alternative to the lift and every level can be
 * reached without it.
 *
 * The chain is:
 *   Marketplace (B1) <-> Lobby (1)  |  Gallery 3 ... 8  <->  Rooftop (9)
 *
 * Floor 2 has no stairwell: the approved Floor 2 plan connects it by lift
 * only, so neither the lobby nor gallery 3 has a stair flight to L2.
 *
 * Points sit inside the walkable core so a player can always step onto them;
 * the renderer offers the action only by proximity, which means there is no
 * doorway to get stuck in and no auto-trigger.
 */

import { roomRangeLabel } from './hotel-layout.mjs';

/** @typedef {'up'|'down'} StairDirection */
/** @typedef {'stairs'|'escalator'} StairKind  (absent means stairs) */

export const STAIR_POINTS = Object.freeze({
  // B1 <-> L1 is served by the two marketplace escalators (ESCALATORS in
  // resort-architecture.mjs); the rest of the chain is stairwells.
  // Landings stand at the open foot or head of each flight, clear of the
  // escalator body (x ±18..22, z 14..24), so a player can always reach them.
  marketplace: Object.freeze([
    { x: -20, z: 25.4, direction: 'up', kind: 'escalator' },
    { x: 20, z: 25.4, direction: 'up', kind: 'escalator' },
  ]),
  lobby: Object.freeze([
    { x: -17.6, z: 22.0, direction: 'down', kind: 'escalator' },
    { x: 17.6, z: 22.0, direction: 'down', kind: 'escalator' },
  ]),
  // L2 is lift-only; there is no stair landing on the entertainment floor.
  casino: Object.freeze([]),
  hallway: Object.freeze([
    { x: 11.2, z: 1.2, direction: 'up' },
    { x: 11.2, z: 4.0, direction: 'down' },
  ]),
  rooftop: Object.freeze([{ x: -12.6, z: -10.2, direction: 'down' }]),
});

/**
 * Landing points in the current interior.
 * @param {string} location
 * @returns {{x:number,z:number,direction:StairDirection,kind?:StairKind}[]}
 */
export function stairPointsAt(location) {
  return STAIR_POINTS[location] ?? [];
}

/**
 * Where a stair flight leads from an interior and level.
 * @param {string} location
 * @param {number} floor
 * @param {StairDirection} direction
 * @returns {{location:string, floor:number, label:string} | null}
 */
export function stairDestination(location, floor, direction) {
  const current = Number(floor);
  if (location === 'lobby' && direction === 'down') {
    return { location: 'marketplace', floor: 0, label: 'The Marketplace (B1)' };
  }
  if (location === 'marketplace' && direction === 'up') {
    return { location: 'lobby', floor: 1, label: 'Grand Lobby' };
  }
  // No stair reaches L2 from the lobby or from gallery 3. Use the lifts.
  if (location === 'casino') return null;
  if (location === 'hallway' && Number.isInteger(current)) {
    if (direction === 'up') {
      return current >= 8
        ? { location: 'rooftop', floor: 9, label: 'Rooftop Pool' }
        : { location: 'hallway', floor: current + 1, label: `Suites ${roomRangeLabel(current + 1)}` };
    }
    if (direction === 'down') {
      // Gallery 3 is the lowest gallery with a stair; L2 is lift-only.
      return current <= 3
        ? null
        : { location: 'hallway', floor: current - 1, label: `Suites ${roomRangeLabel(current - 1)}` };
    }
  }
  if (location === 'rooftop' && direction === 'down') {
    return { location: 'hallway', floor: 8, label: `Suites ${roomRangeLabel(8)}` };
  }
  return null;
}
