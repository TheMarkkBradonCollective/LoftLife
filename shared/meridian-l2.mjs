/**
 * LoftLife Meridian — Floor 2 destination inventory and audio zones.
 *
 * Floor 2 is one plus-shaped level. The centre is the Entertainment Lobby
 * (arrival and shared circulation). Four destination wings open off it:
 *
 *   north  Theatre          meridian.l2.theatre
 *   south  Nightclub        meridian.l2.nightclub
 *   west   Casino           meridian.l2.gaming-hall
 *   east   Cannabis Lounge  meridian.l2.cannabis-lounge
 *
 * The centre also holds the arcade, the live music venue, the event space and
 * the social bar. Each destination is its own networked shell in
 * `shared/meridian-shells.mjs`; this module adds the design-facing inventory
 * (wing, audio zone, lighting) that the doc, the map and the tests share.
 *
 * The Casino is free-chip virtual entertainment only: no wagering, no cash in
 * or out, and no chip purchase with real money.
 */

/** The shell a lift or the L1 casino door arrives in. */
export const L2_ARRIVAL_SHELL = 'meridian.l2.casino-entry';

/** @typedef {'centre'|'north'|'south'|'west'|'east'} L2Wing */

/**
 * @type {ReadonlyArray<{
 *   id: string, shellId: string, name: string, wing: L2Wing,
 *   zone: string, mood: 'morning'|'day'|'evening'|'night', lux: number,
 *   freeChipsOnly?: boolean
 * }>}
 */
export const L2_DESTINATIONS = Object.freeze([
  { id: 'theatre', shellId: 'meridian.l2.theatre', name: 'Meridian Theatre', wing: 'north', zone: 'city/hotel/l2/theatre', mood: 'evening', lux: 120 },
  { id: 'theatre-foyer', shellId: 'meridian.l2.theatre-foyer', name: 'Theatre Foyer', wing: 'north', zone: 'city/hotel/l2/theatre-foyer', mood: 'evening', lux: 160 },
  { id: 'nightclub', shellId: 'meridian.l2.nightclub', name: 'Meridian Nightclub', wing: 'south', zone: 'city/hotel/l2/nightclub', mood: 'night', lux: 45 },
  { id: 'club-lounge', shellId: 'meridian.l2.club-lounge', name: 'Nightclub Lounge', wing: 'south', zone: 'city/hotel/l2/club-lounge', mood: 'night', lux: 55 },
  { id: 'vip-lounge', shellId: 'meridian.l2.vip-lounge', name: 'VIP Lounge', wing: 'south', zone: 'city/hotel/l2/vip-lounge', mood: 'night', lux: 60 },
  { id: 'gaming-hall', shellId: 'meridian.l2.gaming-hall', name: 'Gaming Hall', wing: 'west', zone: 'city/hotel/l2/casino', mood: 'evening', lux: 150, freeChipsOnly: true },
  { id: 'high-limit', shellId: 'meridian.l2.high-limit', name: 'High-Limit Salon', wing: 'west', zone: 'city/hotel/l2/high-limit', mood: 'evening', lux: 110, freeChipsOnly: true },
  { id: 'private-room-1', shellId: 'meridian.l2.private-room-1', name: 'Private Gaming Salon 1', wing: 'west', zone: 'city/hotel/l2/private-gaming', mood: 'evening', lux: 110, freeChipsOnly: true },
  { id: 'private-room-2', shellId: 'meridian.l2.private-room-2', name: 'Private Gaming Salon 2', wing: 'west', zone: 'city/hotel/l2/private-gaming', mood: 'evening', lux: 110, freeChipsOnly: true },
  { id: 'cannabis-lounge', shellId: 'meridian.l2.cannabis-lounge', name: 'Cannabis Lounge', wing: 'east', zone: 'city/hotel/l2/cannabis-lounge', mood: 'evening', lux: 90 },
  { id: 'cannabis-salon', shellId: 'meridian.l2.cannabis-salon', name: 'Cannabis Social Lounge', wing: 'east', zone: 'city/hotel/l2/cannabis-salon', mood: 'evening', lux: 70 },
  { id: 'arcade-hall', shellId: 'meridian.l2.arcade-hall', name: 'Arcade & Competition Hall', wing: 'centre', zone: 'city/hotel/l2/arcade', mood: 'evening', lux: 190 },
  { id: 'music-venue', shellId: 'meridian.l2.music-venue', name: 'Live Music Venue', wing: 'centre', zone: 'city/hotel/l2/live-music', mood: 'night', lux: 55 },
  { id: 'ent-event-space', shellId: 'meridian.l2.ent-event-space', name: 'Event Space', wing: 'centre', zone: 'city/hotel/l2/event-space', mood: 'evening', lux: 240 },
  { id: 'ent-bar', shellId: 'meridian.l2.ent-bar', name: 'Social Bar', wing: 'centre', zone: 'city/hotel/l2/social-bar', mood: 'evening', lux: 100 },
  { id: 'casino-entry', shellId: L2_ARRIVAL_SHELL, name: 'Entertainment Lobby', wing: 'centre', zone: 'city/hotel/l2/lobby', mood: 'evening', lux: 220 },
]);

/** Destination record for a shell id, or null. */
export function l2DestinationForShell(shellId) {
  const id = String(shellId ?? '');
  return L2_DESTINATIONS.find((entry) => entry.shellId === id) ?? null;
}

/**
 * Audio zone for a point on L2. Zones follow the destination rectangles, so a
 * DJ set in the nightclub does not leak into the theatre or the casino.
 *
 * @param {number} x
 * @param {number} z
 * @returns {{ id: string, parentId: string, destination: string }}
 */
export function l2AudioZoneAt(x, z) {
  const px = Number(x);
  const pz = Number(z);
  // Centre venues first: they sit inside the lobby rectangle.
  const zones = [
    { x: -36, z: -36, w: 14, d: 24, id: 'city/hotel/l2/arcade', destination: 'arcade-hall' },
    { x: 22, z: -36, w: 14, d: 24, id: 'city/hotel/l2/live-music', destination: 'music-venue' },
    { x: -36, z: 12, w: 14, d: 24, id: 'city/hotel/l2/event-space', destination: 'ent-event-space' },
    { x: 22, z: 12, w: 14, d: 24, id: 'city/hotel/l2/social-bar', destination: 'ent-bar' },
    { x: -62, z: -36, w: 27, d: 72, id: 'city/hotel/l2/casino', destination: 'gaming-hall' },
    { x: 35, z: -36, w: 27, d: 72, id: 'city/hotel/l2/cannabis-lounge', destination: 'cannabis-lounge' },
    { x: -36, z: -62, w: 72, d: 27, id: 'city/hotel/l2/theatre', destination: 'theatre' },
    { x: -36, z: 35, w: 72, d: 27, id: 'city/hotel/l2/nightclub', destination: 'nightclub' },
  ];
  for (const zone of zones) {
    if (px >= zone.x && px <= zone.x + zone.w && pz >= zone.z && pz <= zone.z + zone.d) {
      return { id: zone.id, parentId: 'city/hotel/l2', destination: zone.destination };
    }
  }
  return { id: 'city/hotel/l2/lobby', parentId: 'city/hotel/l2', destination: 'casino-entry' };
}

/** The distinct audio zones of the floor, for the delivery report and tests. */
export function l2AudioZones() {
  const zones = new Map();
  for (const destination of L2_DESTINATIONS) {
    zones.set(destination.zone, { id: destination.zone, parentId: 'city/hotel/l2', destination: destination.id });
  }
  return [...zones.values()];
}
