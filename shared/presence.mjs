/**
 * Scene co-presence rules shared by the client and the realtime runtimes.
 *
 * Hotel suites, residential rooms and hallway coordinates all repeat per floor,
 * so a position alone cannot say whether two players are actually together.
 * A scene is the location, the building floor and (inside a suite) the room
 * number. Movement, visibility, nameplates and proximity voice all use this one
 * rule so the screen, the server and the audio graph cannot disagree.
 */

/**
 * Every scene has a floor; city poses omit it and are on floor 1.
 * The marketplace is B1, so 0 is a real floor, not an invalid value.
 */
export function normalizedFloor(value) {
  const floor = Number(value);
  return Number.isFinite(floor) ? Math.min(9, Math.max(0, Math.floor(floor))) : 1;
}

const SUITE_LOCATIONS = new Set(['room', 'resident_room']);

/**
 * True when two presence records describe the same walkable scene.
 *
 * A Meridian shell (`meridian.l4.suite-402`) is its own networked location. Two
 * players are together only when they report the same shell, so a shop, a
 * corridor, a cabana and the suite next door never merge just because their
 * local coordinates repeat. Records without a shell keep the location / floor /
 * room rule, which is what the city, transit and older clients use.
 *
 * Transit riders sit in TheCity's coordinate space, so they stay in the city
 * scene for visibility (their location is `transit` on the wire).
 */
export function isSameScene(a, b) {
  if (!a || !b) return false;
  const aShell = String(a.shell ?? '');
  const bShell = String(b.shell ?? '');
  if (aShell || bShell) return aShell !== '' && aShell === bShell;
  const aLocation = String(a.location ?? '');
  const bLocation = String(b.location ?? '');
  const aCity = aLocation === 'world' || aLocation === 'transit';
  const bCity = bLocation === 'world' || bLocation === 'transit';
  if (aLocation !== bLocation && !(aCity && bCity)) return false;
  if (normalizedFloor(a.floor) !== normalizedFloor(b.floor)) return false;
  if (SUITE_LOCATIONS.has(aLocation) || SUITE_LOCATIONS.has(bLocation)) {
    return String(a.room ?? '') === String(b.room ?? '') && Boolean(a.room);
  }
  return true;
}

/**
 * Compare players for a location occupancy bucket. Unlike isSameScene this
 * treats two unnumbered foundation-room records as the same room.
 */
export function sameLocationBucket(a, b) {
  if (!a || !b) return false;
  const aShell = String(a.shell ?? '');
  const bShell = String(b.shell ?? '');
  if (aShell || bShell) return aShell !== '' && aShell === bShell;
  const aLocation = String(a.location ?? '');
  const bLocation = String(b.location ?? '');
  if (aLocation !== bLocation) return false;
  if (normalizedFloor(a.floor) !== normalizedFloor(b.floor)) return false;
  if (SUITE_LOCATIONS.has(aLocation)) return String(a.room ?? '') === String(b.room ?? '');
  return true;
}

/** The canonical networked shell of a presence record, or '' in the city. */
export function sceneShell(record) {
  return String(record?.shell ?? '');
}

/** A suite can only be shared when both records name the same numeric room. */
export function isSuiteLocation(location) {
  return SUITE_LOCATIONS.has(String(location ?? ''));
}

/** Distance bands shared by text chat and voice (metres). */
export const LOCAL_CHAT_RANGES = Object.freeze({ whisper: 4, say: 14, shout: 35 });
