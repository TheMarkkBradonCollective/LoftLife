/**
 * Place a transit stop on the sidewalk, with the vehicle dwell in the outer lane.
 *
 * Street widths match `STREET_HIERARCHY` in src/game/cityLayout.ts. A stop that
 * uses the street centreline sits in the roadway; these helpers keep the
 * boarding pad on the pavement and the bus or train in the lane.
 */
import { CITY_U_LINES as U, CITY_Z_LINES as Z, METRO_LINE_Z } from './city-street-lines.mjs';

export const TRANSIT_SLOPE = 0.42;

const LETTER_AVENUES = new Set([0, 4, 8, 16, 20, 25]);
const NUMBER_AVENUES = new Set([0, 4, 9, 14, 19, 24, 29]);

/** Metres past the curb, still on the sidewalk of even the narrowest street. */
const SIDEWALK_INSET = 1.45;
/** Outer travel lane, measured inward from the curb. */
const LANE_INSET = 1.65;
/** How far past the cross-street curb the pad sits, so it clears the crossing. */
const CLEAR_OF_CROSSING = 7.5;

export function halfWidthU(index) {
  if (index === 12) return 14.4;
  if (LETTER_AVENUES.has(index)) return 7;
  return 5.6;
}

export function halfWidthZ(index) {
  if (NUMBER_AVENUES.has(index)) return 7;
  if (index % 4 === 2) return 4.6;
  return 5.6;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

export function worldFromUZ(u, z) {
  return { x: round2(u + TRANSIT_SLOPE * z), z: round2(z) };
}

/**
 * @param {'u' | 'z'} axis Street the vehicle travels. `u` is a lettered avenue, `z` a numbered street.
 * @param {1 | -1} side Which sidewalk. +1 is the higher-u or higher-z side.
 * @param {1 | -1} past Which side of the intersection, along the route.
 */
export function curbStop(id, name, letterIndex, numberIndex, axis, side, past) {
  const u0 = U[letterIndex];
  const z0 = Z[numberIndex];
  const hu = halfWidthU(letterIndex);
  const hz = halfWidthZ(numberIndex);
  const along = past * (axis === 'u' ? hz + CLEAR_OF_CROSSING : hu + CLEAR_OF_CROSSING);

  let boardU;
  let boardZ;
  let laneU;
  let laneRoadZ;
  let yaw;
  if (axis === 'u') {
    boardU = u0 + side * (hu + SIDEWALK_INSET);
    laneU = u0 + side * (hu - LANE_INSET);
    boardZ = z0 + along;
    laneRoadZ = boardZ;
    // Shelter faces the carriageway.
    yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  } else {
    boardZ = z0 + side * (hz + SIDEWALK_INSET);
    laneRoadZ = z0 + side * (hz - LANE_INSET);
    boardU = u0 + along;
    laneU = boardU;
    yaw = side > 0 ? Math.PI : 0;
  }

  const board = worldFromUZ(boardU, boardZ);
  const lane = worldFromUZ(laneU, laneRoadZ);
  return {
    id,
    name,
    x: board.x,
    z: board.z,
    laneX: lane.x,
    laneZ: lane.z,
    laneU,
    laneRoadZ,
    axis,
    yaw,
  };
}

/**
 * Light-rail platform on the 16th Street sidewalk, past the crossing avenue.
 * The train dwells on the viaduct beside that platform, not in the intersection.
 */
export function railStop(id, name, letterIndex, side) {
  const u0 = U[letterIndex];
  const hz = halfWidthZ(15);
  const along = halfWidthU(letterIndex) + CLEAR_OF_CROSSING;
  const boardU = u0 + along;
  const boardZ = METRO_LINE_Z + side * (hz + SIDEWALK_INSET);
  const board = worldFromUZ(boardU, boardZ);
  const lane = worldFromUZ(boardU, METRO_LINE_Z);
  return {
    id,
    name,
    x: board.x,
    z: board.z,
    laneX: lane.x,
    laneZ: lane.z,
    laneU: boardU,
    laneRoadZ: METRO_LINE_Z,
    axis: 'z',
    yaw: side > 0 ? Math.PI : 0,
  };
}
