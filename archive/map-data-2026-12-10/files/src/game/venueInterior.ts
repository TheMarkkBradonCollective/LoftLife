import { worldToU } from './cityLayout';
import { CITY_VENUES, type VenueId } from './venues';

/** City venue under the avatar, if any. */
export function findCityVenueAt(x: number, z: number): VenueId | null {
  const u = worldToU(x, z);
  for (const venue of CITY_VENUES) {
    if (
      u > venue.iu0 - 0.45 &&
      u < venue.iu1 + 0.45 &&
      z > venue.iz0 - 0.45 &&
      z < venue.iz1 + 0.45
    ) {
      return venue.id;
    }
  }
  return null;
}

/** True when the player is inside a walkable city-venue interior footprint. */
export function isInsideCityVenue(x: number, z: number): boolean {
  return findCityVenueAt(x, z) !== null;
}