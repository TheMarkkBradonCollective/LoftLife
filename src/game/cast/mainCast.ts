import type { AvatarConfig, CastAvatarConfig, CastLook } from '../types';

/**
 * LoftLife's two main characters, Dre and Myah.
 *
 * Both use the shared CharacterCreator rig (same skeleton, same idle/walk/run
 * clips as every other avatar), on LoftLife's own cartoon cast body
 * (`ll_cast_body_cartoon.glb`: bigger head, big eyes, simplified face, flat
 * toon skin). Regular players are not affected; they keep the stock body. Their clothes, hair and jewelry are LoftLife's
 * own wearables in public/models/loftlife-cast/: each one is skinned to that
 * rig by bone name and carries the body's shape keys, so the same `bodyMorphs`
 * keep every piece fitted. Any top + any bottom + any shoes + any extras can be
 * combined; pieces marked `owner: 'both'` fit either character.
 *
 * Usage:
 *   import { castAvatar } from './cast/mainCast';
 *   const rig = createCharacterCreatorAvatar(castAvatar('dre'));            // default fit
 *   const rig2 = createCharacterCreatorAvatar(castAvatar('myah', 'street')); // named outfit
 *   rig.rebuildAppearance(castAvatar('dre', 'varsity'));                     // change clothes live
 */

export type CastId = 'dre' | 'myah';
export type CastSlot = 'top' | 'bottom' | 'shoes' | 'hair' | 'facial_hair' | 'jewelry' | 'accessory';

export interface CastWearable {
  id: string;
  file: string;
  slot: CastSlot;
  owner: CastId | 'both';
  label: string;
}

const w = (id: string, slot: CastSlot, owner: CastWearable['owner'], label: string): CastWearable => ({
  id, slot, owner, label, file: `ll_${id}.glb`,
});

export const CAST_WARDROBE: readonly CastWearable[] = [
  // Dre — tops
  w('tee_white_logo', 'top', 'dre', 'White LoftLife Tee'),
  w('tee_black_logo', 'top', 'dre', 'Black LoftLife Tee'),
  w('hoodie_black', 'top', 'dre', 'Black Hoodie'),
  w('hoodie_grey', 'top', 'dre', 'Grey Hoodie'),
  w('tank_black', 'top', 'dre', 'Black Tank'),
  w('varsity_lavender', 'top', 'dre', 'Lavender Varsity Jacket'),
  w('puffer_black', 'top', 'dre', 'Black Puffer Jacket'),
  // Dre — bottoms
  w('cargo_black', 'bottom', 'dre', 'Black Cargo Pants'),
  w('cargo_lavender', 'bottom', 'dre', 'Lavender Cargo Pants'),
  w('sweats_grey', 'bottom', 'dre', 'Grey Sweatpants'),
  w('plaid_pants', 'bottom', 'dre', 'Plaid Pants'),
  // Shared bottoms
  w('jeans_ripped_lightblue', 'bottom', 'both', 'Light Blue Ripped Jeans'),
  w('shorts_black_denim', 'bottom', 'both', 'Black Denim Shorts'),
  // Shoes
  w('sneaker_pink', 'shoes', 'both', 'Pink/White Sneakers'),
  w('sneaker_white', 'shoes', 'both', 'All-White Sneakers'),
  w('sneaker_bwp', 'shoes', 'dre', 'Black/White/Pink Sneakers'),
  w('sneaker_black', 'shoes', 'dre', 'All-Black Sneakers'),
  w('hightop_blue', 'shoes', 'dre', 'Blue High-Tops'),
  w('boots_tan', 'shoes', 'dre', 'Tan Work Boots'),
  // Dre — hair & extras
  w('hair_dre_coils', 'hair', 'dre', 'Curly Top + Fade'),
  w('facialhair_dre_goatee', 'facial_hair', 'dre', 'Goatee'),
  w('chain_silver', 'jewelry', 'dre', 'Silver Cuban Chain'),
  w('studs_silver', 'jewelry', 'dre', 'Stud Earrings'),
  w('watch_silver', 'jewelry', 'both', 'Silver Watch'),
  w('bracelet_silver', 'jewelry', 'both', 'Silver Chain Bracelet'),
  w('sunglasses_black', 'accessory', 'both', 'Black Sunglasses'),
  w('snapback_black', 'accessory', 'dre', 'Black LoftLife Snapback'),
  w('beanie_black', 'accessory', 'dre', 'Black Beanie'),
  // Myah — tops
  w('crop_tank_black', 'top', 'myah', 'Black Crop Tank'),
  w('crop_tank_white', 'top', 'myah', 'White Crop Tank'),
  w('crop_tee_black_logo', 'top', 'myah', 'Black LoftLife Crop Tee'),
  w('crop_hoodie_grey', 'top', 'myah', 'Grey Cropped Hoodie'),
  w('tube_top_black', 'top', 'myah', 'Black Tube Top'),
  w('sports_top_pink', 'top', 'myah', 'Pink Sports Crop Top'),
  // Myah — bottoms
  w('cargo_black_chain', 'bottom', 'myah', 'Black Cargo Pants + Chain'),
  w('cargo_charcoal', 'bottom', 'myah', 'Charcoal Cargo Pants'),
  w('cargo_camo', 'bottom', 'myah', 'Camo Cargo Pants'),
  w('leggings_black', 'bottom', 'myah', 'Black Leggings'),
  w('skirt_pleated_black', 'bottom', 'myah', 'Black Pleated Mini Skirt'),
  // Myah — shoes, hair & extras
  w('sneaker_black_white', 'shoes', 'myah', 'Black/White Sneakers'),
  w('sneaker_lavender', 'shoes', 'myah', 'Lavender Sneakers'),
  w('boots_combat_black', 'shoes', 'myah', 'Black Combat Boots'),
  w('hair_myah_curls', 'hair', 'myah', 'Long Curls'),
  w('hoops_silver', 'jewelry', 'myah', 'Silver Hoop Earrings'),
  w('necklace_logo', 'jewelry', 'myah', 'LoftLife Logo Necklace'),
  w('wristbands_black', 'jewelry', 'myah', 'Black Wristbands'),
];

const byId = new Map(CAST_WARDROBE.map((item) => [item.id, item]));

/** Named outfits (wearable ids). The first one is each character's signature look. */
export const CAST_OUTFITS: Record<CastId, Record<string, string[]>> = {
  dre: {
    signature: ['tee_white_logo', 'cargo_black', 'sneaker_pink', 'chain_silver', 'watch_silver', 'bracelet_silver', 'hair_dre_coils', 'facialhair_dre_goatee'],
    black_tee: ['tee_black_logo', 'cargo_lavender', 'sneaker_bwp', 'snapback_black', 'chain_silver', 'facialhair_dre_goatee'],
    cozy: ['hoodie_black', 'sweats_grey', 'sneaker_white', 'beanie_black', 'facialhair_dre_goatee'],
    varsity: ['varsity_lavender', 'jeans_ripped_lightblue', 'hightop_blue', 'sunglasses_black', 'studs_silver', 'hair_dre_coils', 'facialhair_dre_goatee'],
    winter: ['puffer_black', 'plaid_pants', 'boots_tan', 'hair_dre_coils', 'facialhair_dre_goatee'],
    summer: ['tank_black', 'shorts_black_denim', 'sneaker_black', 'watch_silver', 'chain_silver', 'hair_dre_coils', 'facialhair_dre_goatee'],
    grey_hoodie: ['hoodie_grey', 'cargo_black', 'sneaker_bwp', 'hair_dre_coils', 'facialhair_dre_goatee'],
  },
  myah: {
    signature: ['crop_tank_black', 'cargo_black_chain', 'sneaker_pink', 'hoops_silver', 'wristbands_black', 'hair_myah_curls'],
    street: ['crop_tee_black_logo', 'jeans_ripped_lightblue', 'sneaker_white', 'necklace_logo', 'sunglasses_black', 'hair_myah_curls'],
    cozy: ['crop_hoodie_grey', 'leggings_black', 'sneaker_lavender', 'hoops_silver', 'hair_myah_curls'],
    night_out: ['tube_top_black', 'skirt_pleated_black', 'boots_combat_black', 'hoops_silver', 'necklace_logo', 'hair_myah_curls'],
    gym: ['sports_top_pink', 'cargo_camo', 'sneaker_black_white', 'watch_silver', 'bracelet_silver', 'hair_myah_curls'],
    white_tank: ['crop_tank_white', 'cargo_charcoal', 'sneaker_pink', 'hoops_silver', 'wristbands_black', 'hair_myah_curls'],
    shorts: ['crop_tank_black', 'shorts_black_denim', 'boots_combat_black', 'hoops_silver', 'hair_myah_curls'],
  },
};

/** Stylized cast base body (same 53-bone rig, clips and shape keys as base_body_anim.glb). */
export const CAST_BODY_FILE = 'll_cast_body_cartoon.glb';

/** Fixed body shapes (CharacterCreator shape keys). */
export const CAST_BODY: Record<CastId, Record<string, number>> = {
  dre: { gender_male: 0.85 },
  myah: { gender_female: 0.9 },
};

const BASE: Record<CastId, AvatarConfig> = {
  dre: {
    name: 'Dre',
    skinTone: '#6b4127',
    bodyPreset: 'athletic',
    height: 'tall',
    build: 'athletic',
    faceShape: 'square',
    eyeShape: 'almond',
    facialDetail: 'none',
    hairStyle: 'curls',
    hairColor: '#141010',
    topStyle: 'tee',
    topColor: '#f7f7f9',
    bottomStyle: 'cargo',
    bottomColor: '#2a2a2e',
    shoeColor: '#f26aa8',
    accessory: 'none',
    jewelry: 'chain',
    carry: 'none',
    facialHair: 'goatee',
    eyebrows: 'bold',
    eyeStyle: 'warm_brown',
    makeupStyle: 'none',
  },
  myah: {
    name: 'Myah',
    skinTone: '#8a5638',
    bodyPreset: 'balanced',
    height: 'average',
    build: 'curvy',
    faceShape: 'heart',
    eyeShape: 'almond',
    facialDetail: 'none',
    hairStyle: 'long_waves',
    hairColor: '#141010',
    topStyle: 'tank',
    topColor: '#232326',
    bottomStyle: 'cargo',
    bottomColor: '#2a2a2e',
    shoeColor: '#f26aa8',
    accessory: 'none',
    jewelry: 'hoops',
    carry: 'none',
    facialHair: 'none',
    eyebrows: 'arched',
    eyeStyle: 'warm_brown',
    makeupStyle: 'soft',
  },
};

/** Wearable ids -> files, dropping unknown ids and keeping one item per exclusive slot. */
export function castWearableFiles(ids: string[]): string[] {
  const exclusive: CastSlot[] = ['top', 'bottom', 'shoes', 'hair', 'facial_hair'];
  const taken = new Set<CastSlot>();
  const files: string[] = [];
  for (const id of ids) {
    const item = byId.get(id);
    if (!item) continue;
    if (exclusive.includes(item.slot)) {
      if (taken.has(item.slot)) continue;
      taken.add(item.slot);
    }
    files.push(item.file);
  }
  return files;
}

/** Full avatar config for Dre or Myah wearing a named outfit or an explicit list of wearable ids. */
export function castAvatar(id: CastId, outfit: string | string[] = 'signature'): CastAvatarConfig {
  const ids = Array.isArray(outfit) ? outfit : CAST_OUTFITS[id][outfit] ?? CAST_OUTFITS[id].signature;
  const cast: CastLook = { body: CAST_BODY_FILE, bodyMorphs: { ...CAST_BODY[id] }, wearables: castWearableFiles(ids) };
  return { ...BASE[id], cast };
}

/**
 * Image-to-3D "scan" models of Dre and Myah (TRELLIS output, decimated, re-textured
 * and auto-rigged onto the same 53-bone CharacterCreator skeleton with the same
 * 12 clips). Clothes, hair and face are baked into one textured mesh, so these
 * bodies take no wearables. See docs/LOFTLIFE-MAIN-CAST.md.
 */
export type CastScanStyle = 'scan' | 'cartoon' | 'lineup';

/**
 * `scan`: first pass (semi-realistic). `cartoon`: second pass generated from the more cartoony
 * hair/clothing-pack style art (TRELLIS v1 output, cartoon face re-projected from the art).
 */
export const CAST_SCAN_BODY: Record<CastScanStyle, Record<CastId, string>> = {
  scan: { dre: 'll_cast_dre_scan.glb', myah: 'll_cast_myah_scan.glb' },
  cartoon: { dre: 'll_cast_dre_scan_cartoon.glb', myah: 'll_cast_myah_scan_cartoon.glb' },
  /** v2: rebuilt from the 2D preview lineup (multiview shape + projection bake, same 53-bone rig and 12 clips). See tools/char-pipeline. */
  lineup: { dre: 'll_cast_dre_lineup.glb', myah: 'll_cast_myah_lineup.glb' },
};

/** Dre or Myah as a single textured scan model (signature look only, not changeable). Defaults to the cartoon pass; pass 'scan' for the first, semi-realistic one. */
export function castScanAvatar(id: CastId, style: CastScanStyle = 'cartoon'): CastAvatarConfig {
  const cast: CastLook = { body: CAST_SCAN_BODY[style][id], complete: true, wearables: [] };
  return { ...BASE[id], cast };
}

/** The look the game uses wherever Dre or Myah appear (the v2 lineup model; 'cartoon' stays available as a fallback). */
export function mainCastAvatar(id: CastId): CastAvatarConfig {
  return castScanAvatar(id, 'lineup');
}

export function castWardrobeFor(id: CastId): CastWearable[] {
  return CAST_WARDROBE.filter((item) => item.owner === id || item.owner === 'both');
}
