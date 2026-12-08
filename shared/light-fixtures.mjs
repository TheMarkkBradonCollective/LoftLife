/**
 * Placeable lights.
 *
 * Visuals use the Kenney CC0 furniture kit already in
 * public/models/kenney/furniture (lamp round/square floor, table, ceiling and
 * wall). See public/models/kenney/LICENSE.txt (CC0 1.0) and
 * docs/KENNEY-ASSET-LIBRARY.md. Procedural fallbacks follow the same warm
 * brass / linen / ceramic palette as the Character Creator interiors.
 * Quaternius and Poly Haven models used elsewhere in LoftLife are also CC0;
 * this lighting pass does not add a new download.
 *
 * A lamp belongs to an interior zone (`shared/interior-zones.mjs`). The room
 * number is appended so two suites do not share a toggle.
 */

import { zoneForLocation } from './interior-zones.mjs';

/** Hosts a table or desk lamp may sit on, and the height of that top. */
export const SURFACE_HOSTS = Object.freeze({
  coffee_table: 0.42,
  coffee_table_round: 0.46,
  side_table: 0.55,
  side_desk: 0.74,
  office_desk: 0.74,
  computer_desk: 0.74,
  dual_desk: 0.74,
  vanity_desk: 0.74,
  dining_table: 0.75,
  dining_set: 0.75,
  patio_table: 0.74,
  nightstand: 0.62,
  dresser: 0.9,
});

export const SURFACE_LAMPS = Object.freeze(['table_lamp', 'desk_lamp', 'lamp_globe', 'lamp_tripod', 'world_light_table_ceramic', 'world_light_desk_black']);
export const FLOOR_LAMPS = Object.freeze(['arc_lamp', 'floor_lamp', 'lamp_floor_tripod', 'world_light_floor_shade', 'world_light_arc', 'world_light_floor_reading']);
export const WALL_LIGHTS = Object.freeze([
  'wall_sconce',
  'string_lights',
  'lounge_led_lighting',
  'world_light_wall_sconce',
  'world_light_festoon',
  'world_light_neon_rings',
  'world_light_neon_chevron_pink',
  'world_light_neon_chevron_blue',
  'world_light_led_bar',
]);
export const CEILING_LIGHTS = Object.freeze([
  'pendant_dome',
  'chandelier_brass',
  'ceiling_light',
  'world_light_ceiling_round',
  'world_light_ceiling_panel',
  'world_light_pendant_dome',
  'world_light_pendant_cluster',
]);

const SURFACE_SET = new Set(SURFACE_LAMPS);
const FLOOR_SET = new Set(FLOOR_LAMPS);
const WALL_SET = new Set(WALL_LIGHTS);
const CEILING_SET = new Set(CEILING_LIGHTS);

export function fixtureRole(catalogId) {
  if (SURFACE_SET.has(catalogId)) return 'surface';
  if (FLOOR_SET.has(catalogId)) return 'floor';
  if (WALL_SET.has(catalogId)) return 'wall';
  if (CEILING_SET.has(catalogId)) return 'ceiling';
  return null;
}

export function isLightFixture(catalogId) {
  return fixtureRole(catalogId) !== null;
}

export function isSurfaceHost(catalogId) {
  return Object.hasOwn(SURFACE_HOSTS, catalogId);
}

export function surfaceTop(catalogId) {
  return SURFACE_HOSTS[catalogId] ?? 0;
}

/** [width, depth] after 90° rotation steps. */
export function rotatedFootprint(size, rot) {
  const w = Number(size?.[0]) || 1;
  const d = Number(size?.[1]) || 1;
  return rot % 2 === 0 ? [w, d] : [d, w];
}

export function footprintRect(gx, gz, size, rot) {
  const [w, d] = rotatedFootprint(size, rot || 0);
  return { gx, gz, w, d, x1: gx + w, z1: gz + d };
}

/**
 * The lamp's footprint must sit inside the host and the host must be at
 * least as large in both directions. A 1×1 lamp fits a nightstand. A wider
 * lamp does not.
 */
export function surfaceCanHold(host, lamp) {
  if (!host || !lamp) return false;
  const inside =
    lamp.gx >= host.gx - 0.001 &&
    lamp.gz >= host.gz - 0.001 &&
    lamp.x1 <= host.x1 + 0.001 &&
    lamp.z1 <= host.z1 + 0.001;
  const bigEnough = host.w + 0.001 >= lamp.w && host.d + 0.001 >= lamp.d;
  return inside && bigEnough;
}

/**
 * @param {{ catalogId: string, gx: number, gz: number, rot?: number }} lamp
 * @param {Array<{ uid?: string, catalogId: string, gx: number, gz: number, rot?: number }>} items
 * @param {(id: string) => { size?: [number, number] } | null | undefined} sizeOf
 */
export function findSurfaceHost(lamp, items, sizeOf) {
  if (fixtureRole(lamp.catalogId) !== 'surface') return null;
  const lampCat = sizeOf(lamp.catalogId);
  const lampRect = footprintRect(lamp.gx, lamp.gz, lampCat?.size ?? [1, 1], lamp.rot || 0);
  let best = null;
  for (const item of items) {
    if (item.uid && item.uid === lamp.uid) continue;
    if (!isSurfaceHost(item.catalogId)) continue;
    const hostCat = sizeOf(item.catalogId);
    const hostRect = footprintRect(item.gx, item.gz, hostCat?.size ?? [1, 1], item.rot || 0);
    if (!surfaceCanHold(hostRect, lampRect)) continue;
    const area = hostRect.w * hostRect.d;
    if (!best || area < best.area) best = { item, rect: hostRect, area, top: surfaceTop(item.catalogId) };
  }
  return best;
}

/**
 * Why a surface lamp cannot be placed, or null when it can.
 * Floor, wall and ceiling fixtures return null here; their own rules apply.
 */
export function surfacePlacementError(lamp, items, sizeOf) {
  if (fixtureRole(lamp.catalogId) !== 'surface') return null;
  const host = findSurfaceHost(lamp, items, sizeOf);
  if (!host) {
    return 'Table and desk lamps sit on a table, desk, nightstand or dresser large enough for the lamp.';
  }
  return null;
}

export function isLampOnHost(lampId, hostId, lampRect, hostRect) {
  return fixtureRole(lampId) === 'surface' && isSurfaceHost(hostId) && surfaceCanHold(hostRect, lampRect);
}

const TEMPERATURES = {
  warm: { kelvin: 2700, rgb: [1, 0.72, 0.42], hex: '#ffb86b' },
  neutral: { kelvin: 3500, rgb: [1, 0.9, 0.74], hex: '#ffe6bd' },
  cool: { kelvin: 5000, rgb: [0.82, 0.9, 1], hex: '#d1e6ff' },
};

export function colorTemperature(name) {
  if (name === 'cool' || name === 'neutral' || name === 'warm') return TEMPERATURES[name];
  return TEMPERATURES.warm;
}

export function clampBrightness(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(1, Math.max(0.15, n));
}

/** Fields persisted on a placed lamp. Unknown input is dropped. */
export function fixtureFields(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  if (raw.brightness !== undefined && raw.brightness !== null && raw.brightness !== '') {
    out.brightness = clampBrightness(raw.brightness);
  }
  if (raw.colorTemp === 'warm' || raw.colorTemp === 'neutral' || raw.colorTemp === 'cool') {
    out.colorTemp = raw.colorTemp;
  }
  return out;
}

export function fixtureOutput(item) {
  const role = fixtureRole(item?.catalogId);
  const on = item?.active !== false;
  const brightness = clampBrightness(item?.brightness ?? 1);
  const temp = colorTemperature(item?.colorTemp);
  const base = role === 'ceiling' ? 0.62 : role === 'floor' ? 0.7 : role === 'wall' ? 0.38 : 0.48;
  const distance = role === 'ceiling' ? 8 : role === 'floor' ? 7 : role === 'span' ? 6 : 4.5;
  return {
    on,
    brightness,
    color: temp.rgb,
    hex: temp.hex,
    intensity: on ? base * brightness : 0,
    distance,
  };
}

/**
 * Dynamic-light caps. Phones stay on the low tier (no fixture shadows, no
 * live mirrors). Distant fixtures keep their shade emissive and lose the
 * real light.
 */
export function lightBudget(tier) {
  if (tier === 'high') {
    return { dynamicLights: 8, shadowCasters: 2, mirrors: 2, mirrorResolution: 512, portalResolution: 512, portalStride: 1 };
  }
  if (tier === 'medium') {
    return { dynamicLights: 4, shadowCasters: 1, mirrors: 1, mirrorResolution: 256, portalResolution: 384, portalStride: 2 };
  }
  return { dynamicLights: 2, shadowCasters: 0, mirrors: 0, mirrorResolution: 128, portalResolution: 256, portalStride: 3 };
}

/**
 * @param {Array<{ id: string, distance: number, importance?: number }>} entries
 * @param {number} cap
 */
export function selectActiveLights(entries, cap) {
  const ranked = [...entries].sort((a, b) => {
    const importance = (b.importance || 0) - (a.importance || 0);
    if (importance !== 0) return importance;
    return a.distance - b.distance;
  });
  const limit = Math.max(0, cap);
  return {
    active: ranked.slice(0, limit).map((entry) => entry.id),
    emissiveOnly: ranked.slice(limit).map((entry) => entry.id),
  };
}

/**
 * Zone a placed light belongs to. Nested bathrooms keep their path; the room
 * number stops one suite's lamp from toggling another.
 */
export function lightZoneId(location, roomNumber, nested) {
  const path = zoneForLocation(location, nested);
  if ((location === 'room' || location === 'resident_room') && roomNumber) {
    return `${path}#${roomNumber}`;
  }
  return path;
}

export function lightZonePath(zoneId) {
  return String(zoneId || '').split('#')[0];
}

/** A light renders while the player is standing in its zone. */
export function lightZoneVisible(lightZone, activeZone) {
  return lightZonePath(lightZone) === lightZonePath(activeZone);
}

/** A live toggle applies only to the same room, not every suite on the floor. */
export function fixtureApplies(messageZone, viewedZone) {
  return String(messageZone || '') === String(viewedZone || '');
}

export function sanitizeFixtureMessage(message) {
  if (!message || typeof message !== 'object') return null;
  const zoneId = String(message.zoneId || '').slice(0, 96);
  const uid = String(message.uid || '').slice(0, 64);
  if (!zoneId || !uid) return null;
  const fields = fixtureFields(message);
  return {
    t: 'fixture',
    zoneId,
    uid,
    active: message.active !== false,
    brightness: fields.brightness ?? 1,
    colorTemp: fields.colorTemp ?? 'warm',
  };
}
