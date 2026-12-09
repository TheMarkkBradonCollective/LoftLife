/**
 * LoftLife Meridian — independent room design.
 *
 * Every shell can be redesigned on its own: geometry inside its own rectangle,
 * floor, wall and ceiling finishes, lighting, furniture, features and its
 * script configuration. A change is a pure patch to one shell's design record;
 * it never touches a neighbouring shell, a floor plate or the master plan.
 *
 * The master plan stays authoritative for the room's position and size
 * (`shared/meridian-shells.mjs`). A design may only:
 *
 *   - use a finish from the shared material catalogue,
 *   - place furniture and features inside the shell's own rectangle,
 *   - choose a lighting mood and level,
 *   - tune the scripts the shell already owns.
 *
 * It may not: move a wall outside the rectangle, add a shell, change a shared
 * structural boundary, or take over another shell's scripts. Those are plan
 * changes, and `validateShellRegistry()` plus the architecture gate own them.
 *
 * Overrides live in this module's `SHELL_DESIGN_OVERRIDES` map today. The
 * `applyShellDesign()` result is a plain serialisable record with a revision,
 * so the same function can persist it through the existing account / world
 * store without changing this design.
 */

import {
  SHELLS,
  categoryForSpace,
  hasShell,
  shellById,
  shellSitsOnPlan,
} from './meridian-shells.mjs';
import { shellVolume } from './meridian-coordinates.mjs';
import {
  MAX_FURNITURE_SCALE,
  MAX_PLACEMENTS,
  MIN_FURNITURE_SCALE,
  furnitureById,
  normalizeYaw,
  placementInsideVolumeFor,
} from './meridian-furniture-catalogue.mjs';

export const DESIGN_VERSION = 1;

export const FLOOR_FINISHES = Object.freeze([
  'oak_parquet',
  'pale_ash',
  'travertine',
  'terrazzo',
  'polished_concrete',
  'dark_walnut',
  'veined_marble',
  'wool_carpet',
]);

export const WALL_FINISHES = Object.freeze([
  'warm_chalk',
  'linen',
  'sage',
  'charcoal',
  'bronze',
  'ivory',
  'clay',
  'ink',
  'fluted_timber',
  'glazed_brick',
]);

export const CEILING_FINISHES = Object.freeze([
  'plaster_white',
  'exposed_concrete',
  'timber_slat',
  'coffered',
  'skylit',
]);

export const LIGHTING_MOODS = Object.freeze(['morning', 'day', 'evening', 'night']);

export const DESIGN_FIELDS = Object.freeze([
  'materials',
  'lighting',
  'furniture',
  'placements',
  'features',
  'signage',
  'ambience',
  'scriptOverrides',
  'roomRect',
]);

/** Category palettes. A shell starts from its category, then its override. */
export const SHELL_DESIGN_DEFAULTS = Object.freeze({
  circulation: {
    materials: { floor: 'travertine', wall: 'warm_chalk', ceiling: 'plaster_white' },
    lighting: { mood: 'day', lux: 320, colorTemp: 3800 },
    furniture: ['runner_bench', 'wayfinding_sign', 'planter'],
    features: ['directory_plaque'],
    signage: 'Meridian wayfinding',
    ambience: 'quiet',
  },
  retail: {
    materials: { floor: 'oak_parquet', wall: 'ivory', ceiling: 'plaster_white' },
    lighting: { mood: 'day', lux: 420, colorTemp: 3600 },
    furniture: ['display_table', 'rail', 'mirror', 'till'],
    features: ['fitting_room', 'shopfront_glazing'],
    signage: 'Boutique fascia',
    ambience: 'browse',
  },
  dining: {
    materials: { floor: 'dark_walnut', wall: 'linen', ceiling: 'timber_slat' },
    lighting: { mood: 'evening', lux: 180, colorTemp: 2900 },
    furniture: ['dining_table', 'dining_chair', 'banquette', 'bar_stool'],
    features: ['service_counter', 'open_kitchen'],
    signage: 'Menu board',
    ambience: 'conversation',
  },
  nightlife: {
    materials: { floor: 'polished_concrete', wall: 'ink', ceiling: 'exposed_concrete' },
    lighting: { mood: 'night', lux: 60, colorTemp: 2400 },
    furniture: ['banquette', 'bar_stool', 'high_table'],
    features: ['dj_booth', 'dance_floor', 'lighting_rig'],
    signage: 'Neon marquee',
    ambience: 'loud',
  },
  gaming: {
    materials: { floor: 'wool_carpet', wall: 'charcoal', ceiling: 'coffered' },
    lighting: { mood: 'evening', lux: 140, colorTemp: 2800 },
    furniture: ['gaming_table', 'player_chair', 'chip_tray'],
    features: ['scoreboard', 'rules_plaque'],
    signage: 'Social gaming rules',
    ambience: 'social',
  },
  arcade: {
    materials: { floor: 'polished_concrete', wall: 'charcoal', ceiling: 'exposed_concrete' },
    lighting: { mood: 'evening', lux: 120, colorTemp: 3400 },
    furniture: ['arcade_cabinet', 'bench', 'high_table'],
    features: ['scoreboard', 'tournament_bracket'],
    signage: 'Arcade leaderboard',
    ambience: 'lively',
  },
  event: {
    materials: { floor: 'oak_parquet', wall: 'linen', ceiling: 'coffered' },
    lighting: { mood: 'evening', lux: 240, colorTemp: 3200 },
    furniture: ['banquet_table', 'stacking_chair', 'stage'],
    features: ['stage', 'screen', 'sound_desk'],
    signage: 'Event schedule',
    ambience: 'gathered',
  },
  wellness: {
    materials: { floor: 'pale_ash', wall: 'sage', ceiling: 'timber_slat' },
    lighting: { mood: 'day', lux: 160, colorTemp: 3000 },
    furniture: ['treatment_bed', 'bench', 'locker'],
    features: ['steam_room', 'sauna'],
    signage: 'Treatment list',
    ambience: 'calm',
  },
  pool: {
    materials: { floor: 'travertine', wall: 'warm_chalk', ceiling: 'skylit' },
    lighting: { mood: 'day', lux: 900, colorTemp: 5000 },
    furniture: ['sun_lounger', 'side_table', 'towel_stand'],
    features: ['pool_tile', 'shower', 'cabana_canopy'],
    signage: 'Pool rules',
    ambience: 'open-air',
  },
  outdoor: {
    materials: { floor: 'travertine', wall: 'warm_chalk', ceiling: 'skylit' },
    lighting: { mood: 'day', lux: 800, colorTemp: 5200 },
    furniture: ['sun_lounger', 'bench', 'planter'],
    features: ['pergola', 'planter_wall'],
    signage: 'Terrace rules',
    ambience: 'open-air',
  },
  lounge: {
    materials: { floor: 'wool_carpet', wall: 'sage', ceiling: 'plaster_white' },
    lighting: { mood: 'evening', lux: 140, colorTemp: 2900 },
    furniture: ['sofa', 'armchair', 'coffee_table', 'bookshelf'],
    features: ['fireplace', 'reading_nook'],
    signage: 'Residents lounge',
    ambience: 'quiet',
  },
  service: {
    materials: { floor: 'polished_concrete', wall: 'charcoal', ceiling: 'exposed_concrete' },
    lighting: { mood: 'day', lux: 260, colorTemp: 4000 },
    furniture: ['service_desk', 'locker', 'shelf'],
    features: ['staff_door', 'intercom'],
    signage: 'Staff only',
    ambience: 'utility',
  },
  residential: {
    materials: { floor: 'oak_parquet', wall: 'warm_chalk', ceiling: 'plaster_white' },
    lighting: { mood: 'morning', lux: 220, colorTemp: 3400 },
    furniture: ['king_bed', 'sofa', 'desk', 'wardrobe'],
    features: ['ensuite', 'window_wall'],
    signage: 'Suite number',
    ambience: 'home',
  },
});

/**
 * Per-shell design overrides. This is the independent-room-redesign seam: a
 * change here (or a patch of the same shape from the studio) restyles one
 * shell and nothing else.
 */
export const SHELL_DESIGN_OVERRIDES = Object.freeze({
  'meridian.l2.nightclub': {
    materials: { floor: 'polished_concrete', wall: 'ink', ceiling: 'exposed_concrete' },
    lighting: { mood: 'night', lux: 45, colorTemp: 2200 },
    features: ['dj_booth', 'dance_floor', 'lighting_rig', 'laser_array', 'vip_booth'],
    signage: 'MERIDIAN · Nightclub',
  },
  'meridian.l2.theatre': {
    materials: { floor: 'dark_walnut', wall: 'clay', ceiling: 'coffered' },
    lighting: { mood: 'evening', lux: 120, colorTemp: 2600 },
    features: ['stage', 'lighting_rig', 'balcony', 'orchestra_pit', 'sound_desk'],
    signage: 'MERIDIAN THEATRE',
    ambience: 'performance',
  },
  'meridian.l2.gaming-hall': {
    materials: { floor: 'wool_carpet', wall: 'glazed_brick', ceiling: 'coffered' },
    lighting: { mood: 'evening', lux: 150, colorTemp: 2700 },
    features: ['scoreboard', 'rules_plaque', 'free_chip_table'],
    signage: 'FREE-PLAY SOCIAL GAMING',
  },
  'meridian.l2.high-limit': {
    materials: { floor: 'veined_marble', wall: 'bronze', ceiling: 'coffered' },
    lighting: { mood: 'evening', lux: 110, colorTemp: 2600 },
    features: ['free_chip_table', 'private_host'],
    signage: 'HIGH-LIMIT SOCIAL SALON',
  },
  'meridian.l2.cannabis-lounge': {
    materials: { floor: 'pale_ash', wall: 'sage', ceiling: 'timber_slat' },
    lighting: { mood: 'evening', lux: 90, colorTemp: 2700 },
    features: ['planter_wall', 'vapour_lounge', 'low_seating'],
    signage: 'CANNABIS LOUNGE · 21+',
    ambience: 'mellow',
  },
  'meridian.l2.cannabis-salon': {
    materials: { floor: 'pale_ash', wall: 'sage', ceiling: 'timber_slat' },
    lighting: { mood: 'evening', lux: 70, colorTemp: 2600 },
    features: ['planter_wall', 'gathering_booth'],
    signage: 'CANNABIS SOCIAL LOUNGE',
    ambience: 'mellow',
  },
  'meridian.l2.music-venue': {
    materials: { floor: 'polished_concrete', wall: 'ink', ceiling: 'exposed_concrete' },
    lighting: { mood: 'night', lux: 55, colorTemp: 2300 },
    features: ['stage', 'lighting_rig', 'sound_desk', 'standing_floor'],
    signage: 'LIVE MUSIC · MERIDIAN',
    ambience: 'loud',
  },
  'meridian.l2.arcade-hall': {
    materials: { floor: 'polished_concrete', wall: 'charcoal', ceiling: 'exposed_concrete' },
    lighting: { mood: 'evening', lux: 190, colorTemp: 3600 },
    features: ['scoreboard', 'tournament_bracket', 'arcade_cabinet'],
    signage: 'ARCADE & COMPETITION',
  },
  'meridian.l2.ent-event-space': {
    materials: { floor: 'oak_parquet', wall: 'linen', ceiling: 'coffered' },
    lighting: { mood: 'evening', lux: 240, colorTemp: 3200 },
    features: ['stage', 'screen', 'sound_desk', 'banquet_table'],
    signage: 'EVENT SPACE',
  },
  'meridian.l2.ent-bar': {
    materials: { floor: 'dark_walnut', wall: 'bronze', ceiling: 'timber_slat' },
    lighting: { mood: 'evening', lux: 100, colorTemp: 2700 },
    features: ['bar_counter', 'banquette', 'back_bar'],
    signage: 'SOCIAL BAR',
    ambience: 'conversation',
  },
  'meridian.l2.vip-lounge': {
    materials: { floor: 'veined_marble', wall: 'ink', ceiling: 'coffered' },
    lighting: { mood: 'night', lux: 60, colorTemp: 2400 },
    features: ['vip_booth', 'bottle_service', 'balcony'],
    signage: 'VIP LOUNGE',
  },
  'meridian.l2.club-lounge': {
    materials: { floor: 'dark_walnut', wall: 'ink', ceiling: 'exposed_concrete' },
    lighting: { mood: 'night', lux: 55, colorTemp: 2300 },
    features: ['banquette', 'high_table', 'dj_booth'],
    signage: 'NIGHTCLUB LOUNGE',
  },
  'meridian.r.roof': {
    lighting: { mood: 'evening', lux: 320, colorTemp: 3400 },
    features: ['pool_tile', 'lane_markers', 'pool_ladder', 'bar_back', 'lounge_seating', 'festoon_strings'],
    signage: 'MERIDIAN · Roof',
  },
  'meridian.l1.grand-atrium': {
    materials: { floor: 'veined_marble', wall: 'ivory', ceiling: 'skylit' },
    lighting: { mood: 'day', lux: 520, colorTemp: 4200 },
    furniture: ['reception_sofa', 'planter', 'luggage_cart'],
    signage: 'LOFTLIFE MERIDIAN',
  },
  'meridian.l4.suite-402': {
    materials: { floor: 'oak_parquet', wall: 'linen', ceiling: 'plaster_white' },
    lighting: { mood: 'evening', lux: 180, colorTemp: 3000 },
    features: ['ensuite', 'window_wall', 'signature_suite_plaque'],
  },
});

/** @param {unknown} value */
function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** @param {string} value @param {readonly string[]} allowed */
function inCatalogue(value, allowed) {
  return typeof value === 'string' && allowed.includes(value);
}

/** @param {number} value @param {number} min @param {number} max */
function inRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

/** Deep merge of plain objects; arrays and scalars replace. */
function merge(base, patch) {
  if (!isPlainObject(patch)) return base;
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    out[key] = isPlainObject(value) && isPlainObject(base?.[key]) ? merge(base[key], value) : value;
  }
  return out;
}

/**
 * The full design record for one shell. Pure: same input, same output.
 * @param {string} shellId
 */
export function shellDesign(shellId) {
  const shell = shellById(shellId);
  if (!shell) return null;
  const base = SHELL_DESIGN_DEFAULTS[shell.category] ?? SHELL_DESIGN_DEFAULTS.lounge;
  const override = SHELL_DESIGN_OVERRIDES[shell.id] ?? {};
  const merged = merge(merge(base, override), {});
  return Object.freeze({
    version: DESIGN_VERSION,
    shellId: shell.id,
    category: shell.category,
    revision: 0,
    materials: { ...merged.materials },
    lighting: { ...merged.lighting },
    furniture: [...(merged.furniture ?? [])],
    // Placements are the room's own furniture with a position, rotation and
    // scale. They are empty until the design studio places a piece.
    placements: Array.isArray(merged.placements) ? merged.placements.map((entry) => ({ ...entry })) : [],
    features: [...(merged.features ?? [])],
    signage: String(merged.signage ?? shell.name),
    ambience: String(merged.ambience ?? 'quiet'),
    scriptOverrides: Array.isArray(merged.scriptOverrides) ? [...merged.scriptOverrides] : [],
  });
}

/**
 * All designs, keyed by shell id. Used by the renderer and the tests.
 * @returns {Record<string, ReturnType<typeof shellDesign>>}
 */
export function allShellDesigns() {
  /** @type {Record<string, ReturnType<typeof shellDesign>>} */
  const out = {};
  for (const shell of SHELLS) out[shell.id] = shellDesign(shell.id);
  return out;
}

/**
 * Is a rectangle inside the shell's own plan rectangle? A room may shrink or
 * rearrange its furniture; growing past its rectangle is a master-plan change.
 * @param {string} shellId
 * @param {{x:number,z:number,w:number,d:number}} rect
 */
export function rectInsideShell(shellId, rect) {
  const shell = shellById(shellId);
  if (!shell || !rect) return false;
  if (!inRange(rect.x, -1e6, 1e6) || !inRange(rect.z, -1e6, 1e6)) return false;
  if (!inRange(rect.w, 0.1, shell.rect.w) || !inRange(rect.d, 0.1, shell.rect.d)) return false;
  return (
    rect.x >= shell.rect.x - 0.02 &&
    rect.z >= shell.rect.z - 0.02 &&
    rect.x + rect.w <= shell.rect.x + shell.rect.w + 0.02 &&
    rect.z + rect.d <= shell.rect.z + shell.rect.d + 0.02
  );
}

/**
 * Validate a placements list against the shell's own usable volume.
 *
 * A placement is independent furniture, not a plan change: the piece must be
 * a catalogue id or a stored asset id + version, have a unique short uid, and
 * keep its rotated footprint inside the room volume. Nothing here can touch a
 * neighbour or a wall.
 *
 * `options.resolveAsset(assetId, version)` returns `{w, d, h}` from the asset
 * database. Without it, custom asset placements are rejected — the shared
 * validator never trusts client-supplied dimensions.
 *
 * @param {object} shell
 * @param {unknown} value
 * @param {{ resolveAsset?: (assetId: string, version: number) => ({w:number,d:number,h:number}|null) }} [options]
 * @returns {string[]}
 */
export function validatePlacements(shell, value, options = {}) {
  const errors = [];
  if (!Array.isArray(value)) return ['placements_must_be_an_array'];
  if (value.length > MAX_PLACEMENTS) errors.push('placements_too_many');
  const volume = shell ? shellVolume(shell) : null;
  if (!volume) errors.push('placements_room_has_no_volume');
  const seen = new Set();
  value.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      errors.push(`placement_${index}_must_be_an_object`);
      return;
    }
    const uid = typeof entry.uid === 'string' ? entry.uid.trim() : '';
    if (!uid || uid.length > 32) errors.push(`placement_${index}_bad_uid`);
    else if (seen.has(uid)) errors.push(`placement_${index}_duplicate_uid`);
    else seen.add(uid);

    let piece = null;
    if (entry.assetId !== undefined) {
      if (entry.catalogId !== undefined && entry.catalogId !== '') {
        errors.push(`placement_${index}_asset_conflict`);
      }
      const assetId = typeof entry.assetId === 'string' ? entry.assetId.trim() : '';
      const assetVersion = Number(entry.assetVersion);
      if (!/^ast_[a-z0-9]{6,24}$/.test(assetId)) {
        errors.push(`placement_${index}_bad_asset_id`);
        return;
      }
      if (!Number.isInteger(assetVersion) || assetVersion < 1) {
        errors.push(`placement_${index}_bad_asset_version`);
        return;
      }
      const resolved = options.resolveAsset?.(assetId, assetVersion) ?? null;
      if (!resolved) {
        errors.push(`placement_${index}_unknown_asset`);
        return;
      }
      if (!(Number(resolved.w) > 0 && Number(resolved.d) > 0)) {
        errors.push(`placement_${index}_asset_has_no_size`);
        return;
      }
      piece = { id: assetId, w: Number(resolved.w), d: Number(resolved.d), h: Number(resolved.h) };
    } else {
      const catalogue = furnitureById(entry.catalogId);
      if (!catalogue) {
        errors.push(`placement_${index}_unknown_furniture`);
        return;
      }
      piece = catalogue;
    }

    if (!inRange(entry.x, -1e6, 1e6) || !inRange(entry.z, -1e6, 1e6)) {
      errors.push(`placement_${index}_bad_position`);
    }
    if (entry.yaw !== undefined && !inRange(entry.yaw, -3600, 3600)) {
      errors.push(`placement_${index}_bad_rotation`);
    }
    if (entry.scale !== undefined && !inRange(entry.scale, MIN_FURNITURE_SCALE, MAX_FURNITURE_SCALE)) {
      errors.push(`placement_${index}_bad_scale`);
    }
    if (
      volume &&
      inRange(entry.x, -1e6, 1e6) &&
      inRange(entry.z, -1e6, 1e6) &&
      !placementInsideVolumeFor(volume, piece, {
        x: Number(entry.x),
        z: Number(entry.z),
        yaw: normalizeYaw(entry.yaw ?? 0),
        scale: entry.scale === undefined ? 1 : Number(entry.scale),
      })
    ) {
      errors.push(`placement_${index}_outside_room`);
    }
  });
  return errors;
}

/**
 * Validate a design patch against its shell. Never throws; returns every
 * problem so the studio and the authority can show the same list.
 *
 * @param {string} shellId
 * @param {Record<string, unknown>} patch
 * @returns {{ ok: boolean, errors: string[], design: object|null }}
 */
export function validateShellDesign(shellId, patch, options = {}) {
  const shell = shellById(shellId);
  const errors = [];
  if (!shell) return { ok: false, errors: ['unknown_shell'], design: null };
  if (!isPlainObject(patch)) return { ok: false, errors: ['patch_must_be_an_object'], design: null };
  for (const key of Object.keys(patch)) {
    if (!DESIGN_FIELDS.includes(key)) errors.push(`unknown_field:${key}`);
  }
  const materials = patch.materials;
  if (materials !== undefined) {
    if (!isPlainObject(materials)) errors.push('materials_must_be_an_object');
    else {
      if (materials.floor !== undefined && !inCatalogue(materials.floor, FLOOR_FINISHES)) {
        errors.push('unknown_floor_finish');
      }
      if (materials.wall !== undefined && !inCatalogue(materials.wall, WALL_FINISHES)) {
        errors.push('unknown_wall_finish');
      }
      if (materials.ceiling !== undefined && !inCatalogue(materials.ceiling, CEILING_FINISHES)) {
        errors.push('unknown_ceiling_finish');
      }
    }
  }
  const lighting = patch.lighting;
  if (lighting !== undefined) {
    if (!isPlainObject(lighting)) errors.push('lighting_must_be_an_object');
    else {
      if (lighting.mood !== undefined && !inCatalogue(lighting.mood, LIGHTING_MOODS)) {
        errors.push('unknown_lighting_mood');
      }
      if (lighting.lux !== undefined && !inRange(lighting.lux, 20, 2000)) errors.push('lighting_lux_out_of_range');
      if (lighting.colorTemp !== undefined && !inRange(lighting.colorTemp, 1800, 7000)) {
        errors.push('lighting_color_temp_out_of_range');
      }
    }
  }
  for (const key of ['furniture', 'features', 'scriptOverrides']) {
    const value = patch[key];
    if (value === undefined) continue;
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string' || entry.length > 64)) {
      errors.push(`${key}_must_be_a_string_array`);
      continue;
    }
    if (value.length > 400) errors.push(`${key}_is_too_long`);
  }
  if (Array.isArray(patch.scriptOverrides)) {
    for (const script of patch.scriptOverrides) {
      if (!shell.scripts.includes(script)) errors.push(`script_not_owned:${script}`);
    }
  }
  if (patch.placements !== undefined) {
    errors.push(...validatePlacements(shell, patch.placements, options));
  }
  if (patch.roomRect !== undefined && !rectInsideShell(shell.id, patch.roomRect)) {
    errors.push('room_rect_outside_shell');
  }
  if (patch.signage !== undefined && (typeof patch.signage !== 'string' || patch.signage.length > 120)) {
    errors.push('signage_invalid');
  }
  if (patch.ambience !== undefined && (typeof patch.ambience !== 'string' || patch.ambience.length > 48)) {
    errors.push('ambience_invalid');
  }
  const design = errors.length ? null : applyShellDesign(shell.id, patch).design;
  return { ok: errors.length === 0, errors, design };
}

/**
 * Apply one patch to one shell's design. Pure: the current record is never
 * mutated, and the next revision is returned with the new record.
 *
 * @param {string} shellId
 * @param {Record<string, unknown>} patch
 * @param {{ revision?: number, updatedBy?: string|null, at?: number }} [options]
 * @returns {{ ok: boolean, design: object|null, errors: string[] }}
 */
export function applyShellDesign(shellId, patch, options = {}) {
  const current = shellDesign(shellId);
  if (!current) return { ok: false, design: null, errors: ['unknown_shell'] };
  if (!isPlainObject(patch)) return { ok: false, design: current, errors: ['patch_must_be_an_object'] };
  const errors = [];
  for (const key of Object.keys(patch)) {
    if (!DESIGN_FIELDS.includes(key)) errors.push(`unknown_field:${key}`);
  }
  const base = {
    ...current,
    materials: { ...current.materials },
    lighting: { ...current.lighting },
    furniture: [...current.furniture],
    placements: [...(current.placements ?? [])],
    features: [...current.features],
    scriptOverrides: [...current.scriptOverrides],
  };
  const next = merge(base, patch);
  next.materials = { ...base.materials, ...(isPlainObject(patch.materials) ? patch.materials : {}) };
  next.lighting = { ...base.lighting, ...(isPlainObject(patch.lighting) ? patch.lighting : {}) };
  next.revision = Number.isFinite(options.revision)
    ? Number(options.revision)
    : Number(current.revision ?? 0) + 1;
  next.updatedBy = options.updatedBy ? String(options.updatedBy) : null;
  next.updatedAt = Number.isFinite(options.at) ? Number(options.at) : Date.now();
  return { ok: errors.length === 0, design: errors.length ? null : next, errors };
}

/**
 * The design gate. An empty list means every shell has a valid, independent
 * design that stays inside its own plan rectangle.
 * @returns {string[]}
 */
export function validateShellDesigns() {
  const problems = [];
  for (const shell of SHELLS) {
    const design = shellDesign(shell.id);
    if (!design) {
      problems.push(`${shell.id}: no design`);
      continue;
    }
    if (!inCatalogue(design.materials.floor, FLOOR_FINISHES)) problems.push(`${shell.id}: bad floor finish`);
    if (!inCatalogue(design.materials.wall, WALL_FINISHES)) problems.push(`${shell.id}: bad wall finish`);
    if (!inCatalogue(design.materials.ceiling, CEILING_FINISHES)) problems.push(`${shell.id}: bad ceiling finish`);
    if (!inCatalogue(design.lighting.mood, LIGHTING_MOODS)) problems.push(`${shell.id}: bad lighting mood`);
    if (!inRange(design.lighting.lux, 20, 2000)) problems.push(`${shell.id}: bad lighting level`);
    if (!inRange(design.lighting.colorTemp, 1800, 7000)) problems.push(`${shell.id}: bad colour temperature`);
    if (!Array.isArray(design.furniture) || design.furniture.some((id) => typeof id !== 'string')) {
      problems.push(`${shell.id}: furniture is not a string list`);
    } else {
      // A design may only name pieces the room can actually place. The list is
      // the room's furniture brief; an id with no catalogue entry cannot be
      // drawn or validated as a placement.
      for (const id of design.furniture) {
        if (!furnitureById(id)) problems.push(`${shell.id}: furniture ${id} is not in the catalogue`);
      }
    }
    for (const error of validatePlacements(shell, design.placements ?? [])) {
      problems.push(`${shell.id}: ${error}`);
    }
    if (!rectInsideShell(shell.id, shell.rect)) problems.push(`${shell.id}: plan rect is outside its own shell`);
    if (!shellSitsOnPlan(shell)) problems.push(`${shell.id}: shell leaves the building's real floor`);
  }
  for (const id of Object.keys(SHELL_DESIGN_OVERRIDES)) {
    if (!hasShell(id)) problems.push(`design override names missing shell ${id}`);
  }
  return problems;
}

/**
 * Prove that redesigning one shell cannot change another. The renderer and the
 * studio use this after a patch; the tests assert it for every shell pair that
 * shares a wall.
 * @param {string} shellId
 * @param {Record<string, unknown>} patch
 */
export function designIsIsolated(shellId, patch) {
  const before = new Map(SHELLS.map((shell) => [shell.id, shellDesign(shell.id)]));
  const result = applyShellDesign(shellId, patch);
  if (!result.ok || !result.design) return { ok: false, changed: [] };
  const changed = [];
  for (const shell of SHELLS) {
    if (shell.id === shellId) continue;
    const current = shellDesign(shell.id);
    const previous = before.get(shell.id);
    if (JSON.stringify(current) !== JSON.stringify(previous)) changed.push(shell.id);
  }
  return { ok: changed.length === 0, changed };
}

/** Category of a shell, exported so the studio does not re-derive it. */
export function designCategory(shellId) {
  const shell = shellById(shellId);
  if (!shell) return null;
  return categoryForSpace({ id: shell.spaceId, kind: shell.kind }, shell.level);
}
