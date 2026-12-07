import { CITY_LANDMARKS } from './city-landmarks.mjs';

/** @param {string} id @param {string} label @param {keyof typeof CITY_LANDMARKS} key */
function taxi(id, label, key) {
  const lm = CITY_LANDMARKS[key];
  const arrival = lm.arrival ?? { x: lm.x, z: lm.z };
  return { id, label, x: lm.x, z: lm.z, arrival: { ...arrival } };
}

/**
 * Taxi grid aligned with CITY_LAYOUT + venue arrivals (see npm run sync:landmarks).
 */
export const TAXI_DESTINATIONS = [
  taxi('plaza', 'LoftLife Plaza', 'plaza'),
  taxi('hotel', 'LoftLife Meridian', 'hotel'),
  taxi('airport', 'TheCity Airport', 'airport'),
  taxi('clothing-store', 'LoftLife Threads', 'clothingStore'),
  taxi('community-center', 'LoftLife Community Center', 'communityCenter'),
  taxi('cafe', 'Bean & Loft Café', 'cafe'),
  taxi('library', 'LoftLife Public Library', 'library'),
  taxi('cinema', 'LoftLife Cinema', 'cinema'),
  taxi('event-hall', 'The Loft Hall', 'eventHall'),
  taxi('nightclub', 'Neon Loft Nightclub', 'nightclub'),
  taxi('bar', 'The Brass Tap', 'bar'),
  taxi('toke-lounge', 'Cloud Nine Toke Lounge', 'tokeLounge'),
  taxi('market', 'Market Hall', 'market'),
  taxi('restaurant', 'The Copper Fork', 'restaurant'),
  taxi('med-deck', 'The Med Deck', 'medDeck'),
];