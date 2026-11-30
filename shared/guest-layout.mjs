/**
 * Ephemeral guest-room layouts.
 *
 * A guest may rearrange furniture while they are online. The gateway keeps the
 * result in memory and broadcasts it. Nothing here is written to SQLite or
 * Neon. `reset` drops the layout (logout / session end). A socket reconnect
 * does not call `reset`, so the same guest session comes back to the same room.
 */

export const MAX_GUEST_ITEMS = 80;

const WALLS = new Set(['north', 'south', 'east', 'west']);

function cleanItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const catalogId = String(raw.catalogId ?? '').slice(0, 80);
  const uid = String(raw.uid ?? '').slice(0, 80);
  const gx = Number(raw.gx);
  const gz = Number(raw.gz);
  const rot = Number(raw.rot);
  if (!catalogId || !uid) return null;
  if (!Number.isInteger(gx) || gx < 0 || gx > 13) return null;
  if (!Number.isInteger(gz) || gz < 0 || gz > 13) return null;
  if (rot !== 0 && rot !== 1 && rot !== 2 && rot !== 3) return null;
  const color = typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color) ? raw.color : '#c8b8a2';
  const item = { uid, catalogId, gx, gz, rot, color, level: 0 };
  if (WALLS.has(raw.wall)) item.wall = raw.wall;
  if (raw.active === true || raw.active === false) item.active = raw.active;
  if (raw.brightness !== undefined && raw.brightness !== null && raw.brightness !== '') {
    const brightness = Number(raw.brightness);
    if (Number.isFinite(brightness)) item.brightness = Math.min(1, Math.max(0.15, brightness));
  }
  if (raw.colorTemp === 'warm' || raw.colorTemp === 'neutral' || raw.colorTemp === 'cool') {
    item.colorTemp = raw.colorTemp;
  }
  if (typeof raw.mediaUrl === 'string' && raw.mediaUrl.length > 0 && raw.mediaUrl.length <= 200) {
    item.mediaUrl = raw.mediaUrl;
  }
  return item;
}

/**
 * @param {unknown} message
 * @returns {{ reset: true } | { reset: false, items: object[], surfaces: { floor: string, wall: string }, mood: string } | null}
 */
export function sanitizeGuestLayout(message) {
  if (!message || typeof message !== 'object') return null;
  if (message.reset === true) return { reset: true };
  if (!Array.isArray(message.items)) return null;
  const items = [];
  for (const raw of message.items.slice(0, MAX_GUEST_ITEMS)) {
    const item = cleanItem(raw);
    if (item) items.push(item);
  }
  const surfacesIn = message.surfaces && typeof message.surfaces === 'object' ? message.surfaces : {};
  const surfaces = {
    floor: String(surfacesIn.floor ?? 'walnut_herringbone').slice(0, 40),
    wall: String(surfacesIn.wall ?? 'warm_chalk').slice(0, 40),
  };
  const mood = String(message.mood ?? 'evening').slice(0, 24);
  return { reset: false, items, surfaces, mood };
}

/** In-memory store. Disconnects do not delete; logout sends `reset: true`. */
export function createGuestLayoutStore() {
  const layouts = new Map();
  return {
    apply(userId, roomNumber, message) {
      const parsed = sanitizeGuestLayout(message);
      if (!parsed || !userId) return null;
      if (parsed.reset) {
        layouts.delete(userId);
        return { reset: true, userId, roomNumber: String(roomNumber ?? '') };
      }
      const stored = {
        userId,
        roomNumber: String(roomNumber ?? ''),
        items: parsed.items,
        surfaces: parsed.surfaces,
        mood: parsed.mood,
      };
      layouts.set(userId, stored);
      return stored;
    },
    list() {
      return [...layouts.values()];
    },
    get(userId) {
      return layouts.get(userId) ?? null;
    },
  };
}
