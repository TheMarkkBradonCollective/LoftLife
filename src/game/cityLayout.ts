/**
 * World coordinates.
 *
 * The city map data — streets, blocks, districts, landmarks and destinations —
 * has been deleted and archived under `archive/map-data-2026-12-10/`. Only the
 * coordinate helpers and neutral world bounds stay, so the game keeps running
 * while the map is rebuilt.
 */

export const CITY_SLOPE = 0.42;

export interface CityLayout {
  bounds: { uMin: number; uMax: number; zMin: number; zMax: number };
  loftCenter: { x: number; z: number };
  loftDoorPos: { x: number; z: number };
  airportDoorPos: { x: number; z: number };
  clothingStoreDoorPos: { x: number; z: number };
  salonPos: { x: number; z: number };
}

/** Far away, so a deleted destination can never trigger a proximity action. */
const FAR = 1_000_000;

export const CITY_LAYOUT: CityLayout = {
  bounds: { uMin: -400, uMax: 400, zMin: -400, zMax: 400 },
  loftCenter: { x: 0, z: 0 },
  loftDoorPos: { x: 0, z: 0 },
  airportDoorPos: { x: FAR, z: FAR },
  clothingStoreDoorPos: { x: FAR, z: FAR },
  salonPos: { x: FAR, z: FAR },
};

/** Convert diagonal coordinate u and world z -> world x. */
export function uzToWorldX(u: number, z: number): number {
  return u + CITY_SLOPE * z;
}

/** Convert world (x, z) -> diagonal coordinate u. */
export function worldToU(x: number, z: number): number {
  return x - CITY_SLOPE * z;
}

/** The map is empty, so there is no street or district to report. */
export function getCityLocationLabel(_x: number, _z: number): string {
  return 'TheCity';
}

/** Short place name plus one line of context, so the phone HUD never clips the name. */
export function presentCityLabel(label: string): { title: string; detail: string } {
  const parts = label.split(' · ').map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2) return { title: parts[0], detail: parts[1] };
  return { title: label || 'TheCity', detail: 'TheCity' };
}
