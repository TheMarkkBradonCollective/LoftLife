import { worldToU } from './cityLayout';
import { CITY_VENUES } from './venues';

/** True when the player is inside a walkable city-venue interior footprint. */
export function isInsideCityVenue(x: number, z: number): boolean {
  const u = worldToU(x, z);
  for (const venue of CITY_VENUES) {
    if (
      u > venue.iu0 - 0.45 &&
      u < venue.iu1 + 0.45 &&
      z > venue.iz0 - 0.45 &&
      z < venue.iz1 + 0.45
    ) {
      return true;
    }
  }
  return false;
}