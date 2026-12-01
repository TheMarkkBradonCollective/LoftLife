/**
 * LoftLife free character creator: base bodies, sliders, palettes and the
 * starter wardrobe. Shared by the client (src/game/characterCreatorAvatar.ts,
 * src/components/CreatorPanel.tsx) and the server (server/validate.mjs), so a
 * saved look is interpreted identically everywhere.
 *
 * Every base uses ONE body file (models/loftlife-creator/ll_creator_body.glb):
 * the cartoon CharacterCreator CC0 body with the same 53-bone rig and 12 clips.
 * A base is a set of shape-key weights; sliders add to it. Every creator
 * wearable carries the same shape-key names, so one GLB fits every base and
 * every slider position.
 */
import { CREATOR_WEARABLES } from './creator-wearables.mjs';

export { CREATOR_WEARABLES };

export const CREATOR_VERSION = 1;
export const CREATOR_BODY_FILE = 'll_creator_body.glb';

/** Base bodies (all free). `morphs` are CharacterCreator shape-key weights. */
export const CREATOR_BASES = Object.freeze([
  { id: 'masc', label: 'Masculine', hint: 'Classic frame', morphs: { gender_male: 1 } },
  { id: 'masc_broad', label: 'Masculine Broad', hint: 'Big & solid', morphs: { gender_male: 1, weight_max: 0.85, muscle_max: 0.35 } },
  { id: 'masc_slim', label: 'Masculine Slim', hint: 'Lean frame', morphs: { gender_male: 1, weight_min: 0.6 } },
  { id: 'fem', label: 'Feminine', hint: 'Classic frame', morphs: { gender_female: 1 } },
  { id: 'fem_curvy', label: 'Feminine Curvy', hint: 'Fuller curves', morphs: { gender_female: 1, weight_max: 0.75, breast_cup_max: 0.45 } },
  { id: 'fem_athletic', label: 'Feminine Athletic', hint: 'Toned frame', morphs: { gender_female: 1, muscle_max: 0.6, weight_min: 0.25 } },
  { id: 'neutral', label: 'Neutral', hint: 'In-between frame', morphs: { gender_male: 0.35, gender_female: 0.35 } },
]);

/**
 * Sliders. Range -1..1 (0 = the base's own shape). `keys` = [decrease, increase]
 * shape keys; `height` scales the whole character instead.
 */
export const CREATOR_SLIDERS = Object.freeze([
  { id: 'weight', group: 'body', label: 'Weight', keys: ['weight_min', 'weight_max'] },
  { id: 'muscle', group: 'body', label: 'Muscle', keys: ['muscle_min', 'muscle_max'] },
  { id: 'bust', group: 'body', label: 'Chest', keys: ['breast_cup_min', 'breast_cup_max'] },
  { id: 'proportions', group: 'body', label: 'Proportions', keys: ['proportions_uncommon', 'proportions_ideal'] },
  { id: 'height', group: 'body', label: 'Height', keys: null },
  { id: 'noseWidth', group: 'face', label: 'Nose width', keys: ['face_nose_width_decr', 'face_nose_width_incr'] },
  { id: 'noseLength', group: 'face', label: 'Nose length', keys: ['face_nose_length_decr', 'face_nose_length_incr'] },
  { id: 'noseHeight', group: 'face', label: 'Nose height', keys: ['face_nose_height_decr', 'face_nose_height_incr'] },
  { id: 'jaw', group: 'face', label: 'Jaw width', keys: ['face_jaw_width_decr', 'face_jaw_width_incr'] },
  { id: 'chin', group: 'face', label: 'Chin', keys: ['face_chin_decr', 'face_chin_incr'] },
  { id: 'cheekbones', group: 'face', label: 'Cheekbones', keys: ['face_cheekbones_decr', 'face_cheekbones_incr'] },
  { id: 'eyeSize', group: 'face', label: 'Eye size', keys: ['face_eye_size_decr', 'face_eye_size_incr'] },
  { id: 'eyeSpacing', group: 'face', label: 'Eye spacing', keys: ['face_eye_spacing_decr', 'face_eye_spacing_incr'] },
  { id: 'eyeTilt', group: 'face', label: 'Eye tilt', keys: ['face_eye_tilt_decr', 'face_eye_tilt_incr'] },
  { id: 'lips', group: 'face', label: 'Lips', keys: ['face_lips_decr', 'face_lips_incr'] },
  { id: 'mouthWidth', group: 'face', label: 'Mouth width', keys: ['face_mouth_width_decr', 'face_mouth_width_incr'] },
  { id: 'ears', group: 'face', label: 'Ears', keys: ['face_ear_size_decr', 'face_ear_size_incr'] },
  { id: 'forehead', group: 'face', label: 'Forehead', keys: ['face_forehead_decr', 'face_forehead_incr'] },
]);

/** Height slider -1..1 maps to this whole-character scale range. */
export const CREATOR_HEIGHT_RANGE = Object.freeze([0.9, 1.1]);

/** Wide, diverse skin palette (deep to fair, warm / neutral / cool / olive) plus a few fun fantasy tones. */
export const CREATOR_SKIN_TONES = Object.freeze([
  { label: 'Ebony', hex: '#2b1a12' },
  { label: 'Deep Cocoa', hex: '#3b2219' },
  { label: 'Espresso', hex: '#4a2c1d' },
  { label: 'Mahogany', hex: '#5c3424' },
  { label: 'Chestnut', hex: '#6b4127' },
  { label: 'Cocoa', hex: '#7a4a30' },
  { label: 'Sienna', hex: '#8a5638' },
  { label: 'Umber', hex: '#94603f' },
  { label: 'Bronze', hex: '#a86b48' },
  { label: 'Caramel', hex: '#b57a52' },
  { label: 'Amber', hex: '#c58c5c' },
  { label: 'Olive', hex: '#b8905f' },
  { label: 'Golden', hex: '#cf9e6e' },
  { label: 'Honey', hex: '#d8a77b' },
  { label: 'Tan', hex: '#e0ac85' },
  { label: 'Warm Beige', hex: '#e6bb94' },
  { label: 'Sand', hex: '#ebc6a2' },
  { label: 'Light Olive', hex: '#e3c39c' },
  { label: 'Peach', hex: '#f1c9a5' },
  { label: 'Rose', hex: '#f2cdb9' },
  { label: 'Ivory', hex: '#f5d9c3' },
  { label: 'Porcelain', hex: '#f8e3d4' },
  { label: 'Fantasy Pink', hex: '#f6a9cc', fantasy: true },
  { label: 'Fantasy Lavender', hex: '#c4b0e6', fantasy: true },
  { label: 'Fantasy Sky', hex: '#9fd6f6', fantasy: true },
  { label: 'Fantasy Mint', hex: '#a9e2c8', fantasy: true },
]);

export const CREATOR_HAIR_COLORS = Object.freeze([
  { label: 'Jet Black', hex: '#141010' },
  { label: 'Soft Black', hex: '#2a1d17' },
  { label: 'Dark Brown', hex: '#3d2618' },
  { label: 'Chestnut', hex: '#6b3e26' },
  { label: 'Auburn', hex: '#8e3b22' },
  { label: 'Copper', hex: '#b55436' },
  { label: 'Honey Blonde', hex: '#d4a65a' },
  { label: 'Platinum', hex: '#eadfc8' },
  { label: 'Silver', hex: '#cfd4dc' },
  { label: 'LoftLife Pink', hex: '#f26aa8' },
  { label: 'LoftLife Lavender', hex: '#a98bd8' },
  { label: 'LoftLife Blue', hex: '#69c4f4' },
]);

/** Recolour palette for tintable wearables (brand colours first). */
export const CREATOR_CLOTHING_COLORS = Object.freeze([
  { label: 'LoftLife Pink', hex: '#f26aa8' },
  { label: 'LoftLife Lavender', hex: '#a98bd8' },
  { label: 'LoftLife Blue', hex: '#69c4f4' },
  { label: 'Ink', hex: '#2d2d2d' },
  { label: 'Black', hex: '#1c1c20' },
  { label: 'White', hex: '#f7f7f9' },
  { label: 'Heather Grey', hex: '#a9abb0' },
  { label: 'Cream', hex: '#e8e2d7' },
  { label: 'Navy', hex: '#2b3a5a' },
  { label: 'Olive', hex: '#556652' },
  { label: 'Khaki', hex: '#c7b08e' },
  { label: 'Rust', hex: '#9e5440' },
  { label: 'Burgundy', hex: '#7a2632' },
  { label: 'Mint', hex: '#9fdcc0' },
]);

export const CREATOR_EXTRA_SLOTS = Object.freeze(['accessory', 'jewelry']);
export const CREATOR_MAX_EXTRAS = 4;

const BY_ID = new Map(CREATOR_WEARABLES.map((item) => [item.id, item]));
export const creatorWearable = (id) => BY_ID.get(id) ?? null;
export const creatorWearablesFor = (slot) => CREATOR_WEARABLES.filter((item) => item.slot === slot);

/** Starting look for new characters (fully free). */
export const DEFAULT_CREATOR_LOOK = Object.freeze({
  v: CREATOR_VERSION,
  base: 'fem',
  skin: '#a86b48',
  sliders: Object.freeze({}),
  hair: 'hair_long_curls',
  facialHair: 'none',
  top: 'top_tee',
  bottom: 'bottom_cargo',
  shoes: 'shoes_sneaker_pink',
  extras: Object.freeze([]),
  colors: Object.freeze({}),
});

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Accept-or-default sanitizer (never throws): unknown ids fall back, numbers
 * are clamped, unknown keys dropped. Returns null when `input` is not an object.
 */
export function sanitizeCreatorLook(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const pick = (id, slot, fallback, allowNone = false) => {
    if (allowNone && id === 'none') return 'none';
    const item = typeof id === 'string' ? BY_ID.get(id) : null;
    return item && item.slot === slot ? item.id : fallback;
  };
  const sliders = {};
  const rawSliders = input.sliders && typeof input.sliders === 'object' ? input.sliders : {};
  for (const slider of CREATOR_SLIDERS) {
    const v = Number(rawSliders[slider.id]);
    if (Number.isFinite(v) && v !== 0) sliders[slider.id] = Math.round(clamp(v, -1, 1) * 100) / 100;
  }
  const extras = [];
  for (const id of Array.isArray(input.extras) ? input.extras : []) {
    const item = typeof id === 'string' ? BY_ID.get(id) : null;
    if (item && CREATOR_EXTRA_SLOTS.includes(item.slot) && !extras.includes(item.id)) extras.push(item.id);
    if (extras.length >= CREATOR_MAX_EXTRAS) break;
  }
  const colors = {};
  const rawColors = input.colors && typeof input.colors === 'object' ? input.colors : {};
  for (const slot of ['top', 'bottom', 'shoes', 'accessory']) {
    if (typeof rawColors[slot] === 'string' && HEX.test(rawColors[slot])) colors[slot] = rawColors[slot].toLowerCase();
  }
  const D = DEFAULT_CREATOR_LOOK;
  return {
    v: CREATOR_VERSION,
    base: CREATOR_BASES.some((b) => b.id === input.base) ? input.base : D.base,
    skin: typeof input.skin === 'string' && HEX.test(input.skin) ? input.skin.toLowerCase() : D.skin,
    sliders,
    hair: pick(input.hair, 'hair', D.hair, true),
    facialHair: pick(input.facialHair, 'facial_hair', 'none', true),
    top: pick(input.top, 'top', D.top),
    bottom: pick(input.bottom, 'bottom', D.bottom),
    shoes: pick(input.shoes, 'shoes', D.shoes),
    extras,
    colors,
  };
}

/**
 * Shape-key weights for a look: base morphs + sliders (net = increase - decrease,
 * split back into the two keys), then CharacterCreator correctives
 * corr_A__B = w(A) * w(B). Apply the same weights to the body and every wearable.
 * @returns {Record<string, number>}
 */
export function creatorMorphWeights(look) {
  const base = CREATOR_BASES.find((b) => b.id === look?.base) ?? CREATOR_BASES[0];
  const w = { ...base.morphs };
  for (const slider of CREATOR_SLIDERS) {
    if (!slider.keys) continue;
    const [dec, inc] = slider.keys;
    const v = Number(look?.sliders?.[slider.id] ?? 0) || 0;
    const net = clamp((w[inc] ?? 0) - (w[dec] ?? 0) + v, -1, 1);
    delete w[inc]; delete w[dec];
    if (net > 0) w[inc] = net;
    else if (net < 0) w[dec] = -net;
  }
  for (const name of CORRECTIVES) {
    const [a, b] = name.slice(5).split('__');
    const v = (w[a] ?? 0) * (w[b] ?? 0);
    if (v > 0) w[name] = v;
  }
  return w;
}

/** Whole-character scale for the height slider. */
export function creatorHeightScale(look) {
  const v = clamp(Number(look?.sliders?.height ?? 0) || 0, -1, 1);
  const [lo, hi] = CREATOR_HEIGHT_RANGE;
  return v >= 0 ? 1 + v * (hi - 1) : 1 + v * (1 - lo);
}

/** Wearable files (under models/loftlife-creator/) a look loads, hair first. */
export function creatorWearableFiles(look) {
  const ids = [look.hair, look.facialHair, look.top, look.bottom, look.shoes, ...(look.extras ?? [])];
  return ids.filter((id) => id && id !== 'none').map((id) => BY_ID.get(id)?.file).filter(Boolean);
}

/** Corrective shape keys present on the creator body (and on every wearable). */
export const CORRECTIVES = Object.freeze([
  'corr_gender_female__muscle_min', 'corr_gender_female__muscle_max',
  'corr_gender_male__muscle_min', 'corr_gender_male__muscle_max',
  'corr_gender_female__weight_min', 'corr_gender_female__weight_max',
  'corr_gender_male__weight_min', 'corr_gender_male__weight_max',
  'corr_weight_min__muscle_min', 'corr_weight_min__muscle_max',
  'corr_weight_max__muscle_min', 'corr_weight_max__muscle_max',
  'corr_breast_cup_min__breast_firm_min', 'corr_breast_cup_min__breast_firm_max',
  'corr_breast_cup_max__breast_firm_min', 'corr_breast_cup_max__breast_firm_max',
  'corr_breast_cup_min__muscle_min', 'corr_breast_cup_min__muscle_max',
  'corr_breast_cup_max__muscle_min', 'corr_breast_cup_max__muscle_max',
]);
