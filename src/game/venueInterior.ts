import type { VenueId } from './venues';

/**
 * City venue lookup.
 *
 * The city map and its destinations have been deleted and archived under
 * `archive/map-data-2026-12-10/`. No venue interior exists outdoors, so these
 * lookups always miss until the map is rebuilt.
 */

export function findCityVenueAt(_x: number, _z: number): VenueId | null {
  return null;
}

export function isInsideCityVenue(_x: number, _z: number): boolean {
  return false;
}
