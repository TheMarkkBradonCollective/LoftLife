/**
 * The Meridian's city parcel (G1, approved 7 December 2026).
 *
 * The approved building is a 212 × 144 m envelope (BUILDING_BOUNDS). The city
 * is a sheared grid of lettered avenues (A–Z, slope 0.42) and numbered streets
 * (1st–30th), with the airport south of 30th Street. No single city block can
 * hold the building, so G1 re-sites it onto a superblock: a run of blocks near
 * the airport whose internal streets are retired and paved as one precinct.
 *
 * This module is the only place the site is computed. The city layout, the
 * exterior massing, the city map, the arrival points and the checks all read
 * `meridianSite()`, so the plan and the exterior are the same object.
 *
 * Frames:
 *   building-local  the plan's own metres (+X east, +Z south, porch at +Z),
 *                   shared/resort-architecture.mjs
 *   street space    (u, z) with u = x − 0.42 z, the city's sheared grid
 *   world           three.js metres used by the city scene
 *
 * The building is axis-aligned in world space and turned half a revolution, so
 * its arrival porch (+Z local) faces north (−Z world) onto the forecourt and
 * its garden wing backs onto 30th Street and the airport beyond.
 */

import { CITY_U_LINES as U, CITY_Z_LINES as Z } from './city-street-lines.mjs';
import { halfWidthU, halfWidthZ } from './transit-curb.mjs';
import { buildAirportCampus } from './airport-campus.mjs';
import { BUILDING_BOUNDS, BUILDING_HEIGHT, MERIDIAN_PARCEL_ID } from './resort-architecture.mjs';

export const CITY_SLOPE = 0.42;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LETTER_AVENUES = new Set([0, 4, 8, 16, 20, 25]);
const NUMBER_AVENUES = new Set([0, 4, 9, 14, 19, 24, 29]);
const M_STREET = 12;

/** Lettered streets: index → name. */
export function letterStreetName(index) {
  return `${LETTERS[index]} St`;
}

/** Numbered streets: index → name (index 0 is 1st Street). */
export function numberStreetName(index) {
  const n = index + 1;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th St`;
  const suffix = n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix} St`;
}

/**
 * Candidate superblocks. Each is bounded by four retained streets: lettered
 * `west`/`east` and numbered `north`/`south`. Every street strictly inside is
 * retired and becomes precinct paving.
 */
export const PARCEL_CANDIDATES = Object.freeze([
  { id: 'precinct-N-U-26-30', west: 13, east: 20, north: 25, south: 29 },
  { id: 'precinct-O-V-26-30', west: 14, east: 21, north: 25, south: 29 },
  { id: 'precinct-Q-X-26-30', west: 16, east: 23, north: 25, south: 29 },
  { id: 'precinct-R-Y-26-30', west: 17, east: 24, north: 25, south: 29 },
  { id: 'precinct-S-Z-26-30', west: 18, east: 25, north: 25, south: 29 },
  { id: 'precinct-S-Z-25-29', west: 18, east: 25, north: 24, south: 28 },
  { id: 'precinct-T-Z-24-30', west: 19, east: 25, north: 23, south: 29 },
]);

/** Kerb-line extents of a candidate in street space. */
export function precinctBounds(candidate) {
  return {
    uMin: U[candidate.west] + halfWidthU(candidate.west),
    uMax: U[candidate.east] - halfWidthU(candidate.east),
    zMin: Z[candidate.north] + halfWidthZ(candidate.north),
    zMax: Z[candidate.south] - halfWidthZ(candidate.south),
  };
}

/**
 * Place the envelope on a candidate: the garden (south) edge sits on the
 * southern kerb, and the envelope is centred between the lettered kerbs in
 * street space. Returns null when the envelope does not fit.
 */
export function placeOnCandidate(candidate) {
  const p = precinctBounds(candidate);
  const halfW = BUILDING_BOUNDS.w / 2;
  const halfD = BUILDING_BOUNDS.d / 2;
  const cz = p.zMax - halfD;
  if (cz - halfD < p.zMin - 0.01) return null;
  const uMid = (p.uMin + p.uMax) / 2;
  const cx = uMid + CITY_SLOPE * cz;
  // Envelope corners in street space.
  const uLo = cx - halfW - CITY_SLOPE * (cz + halfD);
  const uHi = cx + halfW - CITY_SLOPE * (cz - halfD);
  if (uLo < p.uMin - 0.01 || uHi > p.uMax + 0.01) return null;
  return { center: { x: cx, z: cz }, precinct: p, margins: { u: Math.min(uLo - p.uMin, p.uMax - uHi), z: cz - halfD - p.zMin } };
}

function campus() {
  return buildAirportCampus(
    U,
    Z,
    U.map((_, i) => halfWidthU(i)),
    Z.map((_, i) => halfWidthZ(i))
  );
}

/**
 * The parcel-fit study (RECOVERY-PLAN G1, MASTER-ROADMAP M1.1). Every
 * candidate is scored on:
 *   fit       the full 212 × 144 m envelope fits between retained kerbs (hard)
 *   airport   no airport land is taken (hard); distance from the porch to the
 *             terminal doors (shorter is better)
 *   boulevard M Street is never retired (hard)
 *   transit   avenues kept on the perimeter for taxi and bus access
 *   streets   fewer retired street segments is better
 *   transport the parcel sits in or beside the transport district (cols 21+)
 *   slack     spare kerb-to-envelope margin for the forecourt
 */
export function parcelStudy() {
  const air = campus();
  const airportDoor = air.door;
  return PARCEL_CANDIDATES.map((candidate) => {
    const placed = placeOnCandidate(candidate);
    const reasons = [];
    let ok = true;
    if (!placed) {
      ok = false;
      reasons.push('envelope does not fit between the kerbs');
    }
    if (candidate.west < M_STREET && candidate.east > M_STREET) {
      ok = false;
      reasons.push('would retire M Street');
    }
    const p = precinctBounds(candidate);
    if (p.zMax > air.z0) {
      ok = false;
      reasons.push('takes airport land');
    }
    const retiredLetters = candidate.east - candidate.west - 1;
    const retiredNumbers = candidate.south - candidate.north - 1;
    const retiredSegments = retiredLetters * (candidate.south - candidate.north) + retiredNumbers * (candidate.east - candidate.west);
    const retiredAvenues = [];
    for (let i = candidate.west + 1; i < candidate.east; i += 1) if (LETTER_AVENUES.has(i)) retiredAvenues.push(letterStreetName(i));
    for (let j = candidate.north + 1; j < candidate.south; j += 1) if (NUMBER_AVENUES.has(j)) retiredAvenues.push(numberStreetName(j));
    const perimeterAvenues = [
      LETTER_AVENUES.has(candidate.west),
      LETTER_AVENUES.has(candidate.east),
      NUMBER_AVENUES.has(candidate.north),
      NUMBER_AVENUES.has(candidate.south),
    ].filter(Boolean).length;
    let porch = null;
    let airportDistance = Infinity;
    if (placed) {
      porch = { x: placed.center.x, z: placed.center.z - (BUILDING_BOUNDS.d / 2 - 18) };
      airportDistance = Math.hypot(airportDoor.x - porch.x, airportDoor.z - porch.z);
    }
    const inTransport = candidate.east >= 21;
    const score = ok
      ? 100 -
        airportDistance / 10 +
        perimeterAvenues * 6 -
        retiredSegments * 0.8 -
        retiredAvenues.length * 4 +
        (inTransport ? 15 : 0) +
        Math.min(10, placed.margins.u) * 0.5
      : -Infinity;
    return {
      id: candidate.id,
      candidate,
      ok,
      reasons,
      center: placed?.center ?? null,
      precinct: p,
      airportDistance,
      perimeterAvenues,
      retiredSegments,
      retiredAvenues,
      inTransport,
      score,
    };
  }).sort((a, b) => b.score - a.score);
}

/** The approved parcel, placed. */
export function meridianSite() {
  const candidate = PARCEL_CANDIDATES.find((entry) => entry.id === MERIDIAN_PARCEL_ID);
  if (!candidate) throw new Error(`unknown Meridian parcel ${MERIDIAN_PARCEL_ID}`);
  const placed = placeOnCandidate(candidate);
  if (!placed) throw new Error(`Meridian parcel ${MERIDIAN_PARCEL_ID} cannot hold the envelope`);
  const { center, precinct } = placed;
  return Object.freeze({
    id: candidate.id,
    candidate,
    name: 'Meridian Precinct',
    streets: {
      west: letterStreetName(candidate.west),
      east: letterStreetName(candidate.east),
      north: numberStreetName(candidate.north),
      south: numberStreetName(candidate.south),
    },
    center: Object.freeze({ x: center.x, z: center.z }),
    /** Half a turn: plan +Z (the porch) faces world −Z (north). */
    rotationY: Math.PI,
    precinct: Object.freeze(precinct),
    /** World-space envelope (axis aligned). */
    envelope: Object.freeze({
      x: center.x - BUILDING_BOUNDS.w / 2,
      z: center.z - BUILDING_BOUNDS.d / 2,
      w: BUILDING_BOUNDS.w,
      d: BUILDING_BOUNDS.d,
    }),
    height: BUILDING_HEIGHT,
  });
}

const SITE = meridianSite();
export const MERIDIAN_SITE = SITE;

/** Plan point → world point. */
export function buildingToWorld(x, z) {
  return { x: SITE.center.x - x, z: SITE.center.z - z };
}

/** World point → plan point. */
export function worldToBuilding(x, z) {
  return { x: SITE.center.x - x, z: SITE.center.z - z };
}

/** Plan rectangle → world rectangle (the half turn keeps rectangles axis aligned). */
export function buildingRectToWorld(rect) {
  return { x: SITE.center.x - (rect.x + rect.w), z: SITE.center.z - (rect.z + rect.d), w: rect.w, d: rect.d };
}

/** True when a world point is inside the retired-street precinct. */
export function inMeridianPrecinct(x, z, pad = 0) {
  const u = x - CITY_SLOPE * z;
  const p = SITE.precinct;
  return u > p.uMin - pad && u < p.uMax + pad && z > p.zMin - pad && z < p.zMax + pad;
}

/** True when a lettered/numbered street segment lies inside the precinct (retired). */
export function isRetiredStreetSegment(axis, index, spanIndex) {
  const c = SITE.candidate;
  if (axis === 'u') {
    // Lettered street `index` between numbered streets spanIndex and spanIndex+1.
    return index > c.west && index < c.east && spanIndex >= c.north && spanIndex < c.south;
  }
  return index > c.north && index < c.south && spanIndex >= c.west && spanIndex < c.east;
}

/** True when a block (between letter col/col+1 and number row/row+1) belongs to the precinct. */
export function isPrecinctBlock(col, row) {
  const c = SITE.candidate;
  return col >= c.west && col < c.east && row >= c.north && row < c.south;
}

/** True when an intersection is inside the precinct (both streets retired there). */
export function isRetiredIntersection(letterIndex, numberIndex) {
  const c = SITE.candidate;
  return letterIndex > c.west && letterIndex < c.east && numberIndex > c.north && numberIndex < c.south;
}
