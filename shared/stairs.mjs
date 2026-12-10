/**
 * Functional stairwells.
 *
 * The approved plan has no stairs and no escalators anywhere: every level
 * change in the Meridian is a lift ride on Bank A or Bank B. The module keeps
 * its public shape (`STAIR_POINTS`, `stairPointsAt`, `stairDestination`) so
 * existing consumers do not break, but every landing list is empty and every
 * flight returns null. The retired stair geometry stays in the building for
 * the exterior massing only.
 */

/** @typedef {'up'|'down'} StairDirection */
/** @typedef {'stairs'|'escalator'} StairKind  (absent means stairs) */

export const STAIR_POINTS = Object.freeze({
  marketplace: Object.freeze([]),
  lobby: Object.freeze([]),
  casino: Object.freeze([]),
  hallway: Object.freeze([]),
  rooftop: Object.freeze([]),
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
  // Every flight is retired: the lifts are the only vertical transport.
  void location;
  void floor;
  void direction;
  return null;
}
