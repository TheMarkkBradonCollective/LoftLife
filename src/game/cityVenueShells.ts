import * as THREE from 'three';
import type { CityVenue, VenueId } from './venues';
import { buildVenueFacade } from './cityAssets';

/**
 * Venue frontages.
 *
 * Each venue is skinned with the LoftLife shopfront kit — glazing, mullions,
 * sign band, awning, cornice and parapet — instead of a blocky commercial GLB.
 * Interiors stay procedural.
 */

const VENUE_SEED: Record<VenueId, number> = {
  community_center: 2,
  cafe: 6,
  library: 3,
  cinema: 7,
  event_hall: 0,
  nightclub: 9,
  bar: 1,
  toke_lounge: 5,
  market: 8,
  restaurant: 4,
  med_deck: 2,
};

export function mountKenneyVenueShell(venueGroup: THREE.Group, venue: CityVenue): void {
  const facade = buildVenueFacade(venue, VENUE_SEED[venue.id] ?? 0);
  facade.name = `venue-facade-${venue.id}`;
  facade.userData.venueShell = venue.id;
  venueGroup.add(facade);
}
