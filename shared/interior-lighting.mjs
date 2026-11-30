/**
 * Day/night is an outdoor city mood. Suites, hallways, lobbies, venues and
 * the other interiors keep a fixed baseline so a night cycle cannot black out
 * the room or flatten the character.
 *
 * @param {string} location
 * @param {boolean} [venueInterior]
 * @returns {boolean}
 */
export function placeFollowsDayNight(location, venueInterior = false) {
  return location === 'world' && venueInterior !== true;
}
