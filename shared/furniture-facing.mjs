/**
 * Which way a floor piece faces.
 *
 * Every catalog model keeps its front on local +Z: television glass, drawer
 * fronts, the open side of a sofa or bed (headboard and backrest sit on -Z).
 * Wall-mounted pieces already use this in `WALL_ROT_STEPS`. Floor pieces use
 * the same steps. Against a wall, +Z points into the room and away from the
 * wall the piece is snapped to.
 *
 *   north → 0 (+Z)   east → 3 (−X)   south → 2 (−Z)   west → 1 (+X)
 *
 * The YouTube overlay reads the screen mesh's local +Z normal, so turning the
 * whole piece keeps the player on the glass.
 */
import { WALL_ROT_STEPS } from './room-walls.mjs';

/** @typedef {0|1|2|3} RotStep */
/** @typedef {'north'|'east'|'south'|'west'} WallSide */

/** Rotation step whose local +Z looks into the room from that wall. */
export const INTO_ROOM_ROT = WALL_ROT_STEPS;

/**
 * @param {[number, number]} size
 * @param {number} rot
 * @returns {[number, number]}
 */
export function effectiveSize(size, rot) {
  const step = normalizeRot(rot);
  const w = Number(size?.[0]) || 1;
  const d = Number(size?.[1]) || 1;
  return step % 2 === 0 ? [w, d] : [d, w];
}

/**
 * World direction of local +Z after `rot` quarter-turns.
 * @param {number} rot
 * @returns {{ x: number, z: number }}
 */
export function frontVector(rot) {
  return [
    { x: 0, z: 1 },
    { x: 1, z: 0 },
    { x: 0, z: -1 },
    { x: -1, z: 0 },
  ][normalizeRot(rot)];
}

const WALL_OUTWARD = {
  north: { x: 0, z: -1 },
  south: { x: 0, z: 1 },
  east: { x: 1, z: 0 },
  west: { x: -1, z: 0 },
};

/**
 * @param {number} gx
 * @param {number} gz
 * @param {[number, number]} size
 * @param {number} rot
 * @param {number} [gridSize]
 * @param {number} [slack]
 * @returns {WallSide | null}
 */
export function closestFlushWall(gx, gz, size, rot, gridSize = 14, slack = 0.05) {
  const [ew, ed] = effectiveSize(size, rot);
  /** @type {[WallSide, number][]} */
  const gaps = [
    ['north', gz],
    ['south', gridSize - (gz + ed)],
    ['west', gx],
    ['east', gridSize - (gx + ew)],
  ];
  /** @type {WallSide | null} */
  let wall = null;
  let best = Infinity;
  for (const [name, gap] of gaps) {
    if (gap <= slack && gap < best) {
      wall = name;
      best = gap;
    }
  }
  return wall;
}

/**
 * Stored rotation, turned 180° when the front points at a wall the piece is
 * already flush with. The footprint does not move.
 * @param {number} gx
 * @param {number} gz
 * @param {[number, number]} size
 * @param {number} rot
 * @param {number} [gridSize]
 * @returns {RotStep}
 */
export function displayRotation(gx, gz, size, rot, gridSize = 14) {
  const step = normalizeRot(rot);
  const wall = closestFlushWall(gx, gz, size, step, gridSize);
  if (!wall) return step;
  const front = frontVector(step);
  const outward = WALL_OUTWARD[wall];
  if (front.x === outward.x && front.z === outward.z) {
    return /** @type {RotStep} */ ((step + 2) % 4);
  }
  return step;
}

/**
 * When a floor piece is dropped flush to a wall, face +Z into the room and
 * keep that edge against the wall.
 * @param {number} gx
 * @param {number} gz
 * @param {[number, number]} size
 * @param {number} rot
 * @param {number} [gridSize]
 * @returns {{ gx: number, gz: number, rot: RotStep }}
 */
export function orientFloorItemAgainstWall(gx, gz, size, rot, gridSize = 14) {
  const step = normalizeRot(rot);
  const wall = closestFlushWall(gx, gz, size, step, gridSize);
  if (!wall) return { gx, gz, rot: step };
  const next = /** @type {RotStep} */ (INTO_ROOM_ROT[wall] ?? 0);
  const [ew, ed] = effectiveSize(size, step);
  const [nw, nd] = effectiveSize(size, next);
  let ngx = gx;
  let ngz = gz;
  if (next % 2 !== step % 2) {
    ngx = Math.round(gx + ew / 2 - nw / 2);
    ngz = Math.round(gz + ed / 2 - nd / 2);
  }
  ngx = Math.max(0, Math.min(gridSize - nw, ngx));
  ngz = Math.max(0, Math.min(gridSize - nd, ngz));
  if (wall === 'north') ngz = 0;
  if (wall === 'south') ngz = gridSize - nd;
  if (wall === 'west') ngx = 0;
  if (wall === 'east') ngx = gridSize - nw;
  return { gx: ngx, gz: ngz, rot: next };
}

/**
 * Yaw for a venue screen, speaker or deck so local +Z points into the room
 * from the wall it is mounted on. East and west used to be a half-turn off,
 * which put the glass on the wall.
 * @param {WallSide | string} doorSide
 * @returns {number}
 */
export function venueScreenYaw(doorSide) {
  switch (doorSide) {
    case 'south':
      return 0;
    case 'west':
      return -Math.PI / 2;
    case 'east':
      return Math.PI / 2;
    case 'north':
    default:
      return Math.PI;
  }
}

/** Lobby feature screen and the airport lounge screen face +X, into the room. */
export const FEATURE_SCREEN_YAW = Math.PI / 2;

/** @param {number} rot @returns {RotStep} */
function normalizeRot(rot) {
  const step = ((Math.round(Number(rot)) % 4) + 4) % 4;
  return /** @type {RotStep} */ (step);
}
