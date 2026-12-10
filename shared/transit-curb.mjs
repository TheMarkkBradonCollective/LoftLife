/**
 * Transit stop placement.
 *
 * The city map has been deleted and archived under
 * `archive/map-data-2026-12-10/`. There are no streets or sidewalks, so these
 * helpers return neutral values until the map is rebuilt.
 */

export const TRANSIT_SLOPE = 0.42;

export function halfWidthU(_index) {
  return 0;
}

export function halfWidthZ(_index) {
  return 0;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

export function worldFromUZ(u, z) {
  return { x: round2(u + TRANSIT_SLOPE * z), z: round2(z) };
}

export function curbStop(id, name, _letterIndex, _numberIndex, axis, _side, _past) {
  return {
    id,
    name,
    x: 0,
    z: 0,
    laneX: 0,
    laneZ: 0,
    laneU: 0,
    laneRoadZ: 0,
    axis,
    yaw: 0,
  };
}

export function railStop(id, name, _letterIndex, _side) {
  return {
    id,
    name,
    x: 0,
    z: 0,
    laneX: 0,
    laneZ: 0,
    laneU: 0,
    laneRoadZ: 0,
    axis: 'z',
    yaw: 0,
  };
}
