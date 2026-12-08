/**
 * Character appearance rules shared by the Node authority, the Cloudflare edge
 * and the client-facing validation scripts.
 *
 * This module deliberately contains no database or framework code: it is the
 * single list of supported looks, foundational (paid) fields, starter wardrobe
 * and the server-owned clothing price list. Keeping it shared means a character
 * saved on one platform is interpreted identically on every other.
 *
 * Every price below is quoted in Yuanzi (paper money). Clothing is sold once
 * per account: owning a piece unlocks it in the home closet on every device,
 * and the piece can never be bought twice.
 */
import { YUANZI, priceCurrency } from './finance.mjs';
import { DEFAULT_CREATOR_LOOK, sanitizeCreatorLook } from './creator-bases.mjs';

export const HAIR_STYLES = [
  'bob', 'afro', 'ponytail', 'sidepart', 'buns', 'spiky', 'long_waves', 'buzz',
  'curls', 'locs', 'pixie', 'middle_part', 'top_knot', 'shoulder_waves',
  'braids', 'undercut', 'fade', 'curtain',
];

export const TOP_STYLES = [
  'hoodie', 'blazer', 'tee', 'turtleneck', 'button_shirt', 'sweater', 'jacket',
  'tank', 'varsity', 'raincoat', 'suit', 'dress', 'crop_hoodie', 'cardigan',
  'polo', 'denim_jacket', 'flannel', 'linen_shirt', 'vest', 'windbreaker',
];

export const BOTTOM_STYLES = [
  'jeans', 'chinos', 'shorts', 'skirt', 'joggers', 'dress_pants', 'cargo', 'bermuda_shorts',
];

export const SHOE_STYLES = [
  'sneakers', 'hightops', 'chelsea_boots', 'loafers', 'heels', 'sandals',
];

export const ACCESSORIES = [
  'none', 'glasses', 'headphones', 'beanie', 'cap', 'bucket_hat', 'sunglasses', 'scarf',
  'fedora', 'visor',
];

export const JEWELRY = ['none', 'chain', 'watch', 'earrings', 'hoops', 'bracelet', 'pendant', 'ring'];
export const CARRY = ['none', 'backpack', 'purse', 'tote', 'crossbody', 'messenger', 'satchel'];
export const FACIAL_HAIR = ['none', 'stubble', 'beard', 'goatee', 'mustache'];
export const EYEBROWS = ['natural', 'bold', 'thin', 'arched'];
export const EYE_STYLES = ['warm_brown', 'deep_brown', 'hazel', 'green', 'blue', 'gray'];
export const MAKEUP_STYLES = ['none', 'natural', 'soft', 'bold'];

/* ------------------------- foundational appearance ------------------------ */

export const BODY_PRESETS = ['balanced', 'soft', 'athletic', 'broad'];
export const HEIGHTS = ['petite', 'average', 'tall'];
export const BUILDS = ['slim', 'average', 'athletic', 'curvy'];
export const FACE_SHAPES = ['oval', 'square', 'heart', 'round'];
export const EYE_SHAPES = ['almond', 'round', 'hooded', 'upturned'];
export const FACIAL_DETAILS = ['none', 'freckles', 'beauty_mark', 'scar', 'blush'];

/**
 * Changing any of these after the character was created requires the paid
 * Character Makeover service. Hair, makeup, shoes and clothing are
 * intentionally not in this list.
 */
export const FOUNDATIONAL_FIELDS = [
  'skinTone',
  'bodyPreset',
  'height',
  'build',
  'faceShape',
  'eyeShape',
  'eyeStyle',
  'eyebrows',
  'facialHair',
  'facialDetail',
];

/** Server-owned price for a one-off foundational makeover, in Yuanzi. */
export const CHARACTER_MAKEOVER = Object.freeze({
  price: 250,
  currency: YUANZI,
  label: 'Character Makeover',
});

/** Neutral starting look for registration and new edge accounts. */
export const DEFAULT_AVATAR = Object.freeze({
  name: 'Newcomer',
  skinTone: '#e8b48f',
  bodyPreset: 'balanced',
  height: 'average',
  build: 'average',
  faceShape: 'oval',
  eyeShape: 'almond',
  facialDetail: 'none',
  hairStyle: 'bob',
  hairColor: '#2f2119',
  topStyle: 'tee',
  topColor: '#e6dfd3',
  bottomStyle: 'jeans',
  bottomColor: '#2b3a2a',
  shoeStyle: 'sneakers',
  shoeColor: '#1b1b1b',
  accessory: 'none',
  jewelry: 'none',
  carry: 'none',
  facialHair: 'none',
  eyebrows: 'natural',
  eyeStyle: 'warm_brown',
  makeupStyle: 'none',
});

/**
 * Free starter pieces. Every account may wear these without a purchase, which
 * keeps legacy characters (who already wore jeans and a tee) valid.
 */
export const STARTER_CLOTHING = Object.freeze(['tee', 'jeans', 'sneakers', 'none']);

/** Everything a saved outfit may contain. Foundations are deliberately excluded. */
export const OUTFIT_FIELDS = Object.freeze([
  'topStyle',
  'topColor',
  'bottomStyle',
  'bottomColor',
  'shoeStyle',
  'shoeColor',
  'accessory',
  'jewelry',
  'carry',
]);

/**
 * Wardrobe parts of an authored character that may travel in a saved outfit.
 * The base body, skin, sliders and facial hair are foundational and never saved.
 */
export const OUTFIT_CREATOR_FIELDS = Object.freeze([
  'hair',
  'top',
  'bottom',
  'shoes',
  'extras',
  'colors',
]);

/**
 * Wardrobe-only slice of a creator look, validated against the wearable
 * catalogue. Returns null when the input is not a creator look.
 */
export function creatorOutfitSlice(look) {
  if (!look || typeof look !== 'object' || Array.isArray(look)) return null;
  const merged = sanitizeCreatorLook({ ...DEFAULT_CREATOR_LOOK, ...look });
  if (!merged) return null;
  const slice = {};
  for (const key of OUTFIT_CREATOR_FIELDS) {
    const value = merged[key];
    slice[key] = Array.isArray(value)
      ? [...value]
      : value && typeof value === 'object'
        ? { ...value }
        : value;
  }
  return slice;
}

/**
 * Wardrobe catalogue authored by hand. Every piece is rigged for every body
 * preset, so compatibility is uniform; `variations` records whether the piece
 * accepts a colour change (colour-tintable) or ships in its own finish.
 *
 * `slot` drives ownership checks, the shop category and the closet listing.
 * `asset` is the reference the character renderer loads the piece with, so a
 * purchased item always resolves to the exact same model the preview used.
 */
const CLOTHING_SOURCE = {
  /* --------------------------------- tops -------------------------------- */
  hoodie: {
    label: 'Everyday Hoodie',
    slot: 'top',
    price: 80,
    description: 'Heavyweight fleece with a relaxed hood and a jersey-lined kangaroo pocket.',
    variations: 'color',
  },
  blazer: {
    label: 'Tailored Blazer',
    slot: 'top',
    price: 240,
    description: 'A sharp single-breasted blazer with structured shoulders and a soft roll lapel.',
    variations: 'color',
  },
  turtleneck: {
    label: 'Merino Turtleneck',
    slot: 'top',
    price: 120,
    description: 'Fine-gauge merino with a folded neck that sits close without pinching.',
    variations: 'color',
  },
  button_shirt: {
    label: 'Oxford Button-Down',
    slot: 'top',
    price: 95,
    description: 'Crisp oxford cotton, a clean point collar and a gently tapered body.',
    variations: 'color',
  },
  sweater: {
    label: 'Knit Crew Sweater',
    slot: 'top',
    price: 110,
    description: 'A soft lambswool crew with ribbed cuffs and a straight hem.',
    variations: 'color',
  },
  jacket: {
    label: 'Utility Jacket',
    slot: 'top',
    price: 160,
    description: 'A four-pocket field jacket with a stand collar and cinched waist.',
    variations: 'color',
  },
  tank: {
    label: 'Ribbed Tank',
    slot: 'top',
    price: 40,
    description: 'A close-fit ribbed tank with a scooped neck and bound armholes.',
    variations: 'color',
  },
  varsity: {
    label: 'Varsity Jacket',
    slot: 'top',
    price: 190,
    description: 'Wool body, contrast sleeves and a snap front straight off the campus.',
    variations: 'color',
  },
  raincoat: {
    label: 'Technical Raincoat',
    slot: 'top',
    price: 180,
    description: 'A taped-seam shell with a storm hood and a hem you can cinch.',
    variations: 'color',
  },
  suit: {
    label: 'Two-Piece Suit',
    slot: 'top',
    price: 340,
    description: 'A full evening suit cut clean through the waist with a satin-lined lapel.',
    variations: 'color',
  },
  dress: {
    label: 'Slip Dress',
    slot: 'top',
    price: 150,
    description: 'A bias-cut slip dress with fine straps and a fluid drape through the hem.',
    variations: 'color',
  },
  crop_hoodie: {
    label: 'Cropped Hoodie',
    slot: 'top',
    price: 90,
    description: 'A cropped fleece hoodie with a raw hem and dropped shoulders.',
    variations: 'color',
  },
  cardigan: {
    label: 'Longline Cardigan',
    slot: 'top',
    price: 130,
    description: 'An open longline knit with deep patch pockets and a soft shoulder.',
    variations: 'color',
  },
  polo: {
    label: 'Piqué Polo',
    slot: 'top',
    price: 85,
    description: 'Classic piqué cotton with a two-button placket and ribbed collar.',
    variations: 'color',
  },
  denim_jacket: {
    label: 'Denim Trucker',
    slot: 'top',
    price: 140,
    description: 'Rigid indigo denim with chest flap pockets and a boxy trucker cut.',
    variations: 'color',
  },
  flannel: {
    label: 'Brushed Flannel',
    slot: 'top',
    price: 95,
    description: 'Brushed cotton flannel with a soft collar and a straight button front.',
    variations: 'color',
  },
  linen_shirt: {
    label: 'Linen Resort Shirt',
    slot: 'top',
    price: 92,
    description: 'A breathable washed-linen shirt with an open camp collar.',
    variations: 'color',
  },
  vest: {
    label: 'Quilted Vest',
    slot: 'top',
    price: 78,
    description: 'A diamond-quilted gilet layered over anything, with a snap stand collar.',
    variations: 'color',
  },
  windbreaker: {
    label: 'Trail Windbreaker',
    slot: 'top',
    price: 125,
    description: 'A packable ripstop shell with reflective trim and elastic cuffs.',
    variations: 'color',
  },

  /* -------------------------------- bottoms ------------------------------- */
  chinos: {
    label: 'Pleated Chinos',
    slot: 'bottom',
    price: 70,
    description: 'Mid-rise cotton twill with a single forward pleat and a clean break.',
    variations: 'color',
  },
  shorts: {
    label: 'Linen Shorts',
    slot: 'bottom',
    price: 45,
    description: 'A relaxed linen short with a drawcord waist and a mid-thigh cut.',
    variations: 'color',
  },
  skirt: {
    label: 'Wrap Skirt',
    slot: 'bottom',
    price: 65,
    description: 'A true wrap skirt with a tie waist that moves with every step.',
    variations: 'color',
  },
  joggers: {
    label: 'Everyday Joggers',
    slot: 'bottom',
    price: 55,
    description: 'Tapered fleece joggers with cuffed ankles and zip pockets.',
    variations: 'color',
  },
  dress_pants: {
    label: 'Tailored Trousers',
    slot: 'bottom',
    price: 90,
    description: 'Pressed wool-blend trousers with a defined crease and a clean waistband.',
    variations: 'color',
  },
  cargo: {
    label: 'Cargo Pants',
    slot: 'bottom',
    price: 75,
    description: 'Utility cargos with bellowed side pockets and an adjustable hem.',
    variations: 'color',
  },
  bermuda_shorts: {
    label: 'Bermuda Shorts',
    slot: 'bottom',
    price: 52,
    description: 'A longer tailored short that keeps its shape through the knee.',
    variations: 'color',
  },

  /* --------------------------------- shoes -------------------------------- */
  hightops: {
    label: 'Canvas High-Tops',
    slot: 'shoes',
    price: 95,
    description: 'High-top canvas sneakers with a rubber toe cap and ankle padding.',
    variations: 'color',
  },
  chelsea_boots: {
    label: 'Chelsea Boots',
    slot: 'shoes',
    price: 180,
    description: 'Suede Chelsea boots with elastic side panels and a stacked leather heel.',
    variations: 'color',
  },
  loafers: {
    label: 'Leather Loafers',
    slot: 'shoes',
    price: 130,
    description: 'Polished leather loafers with a penny strap and a low, quiet heel.',
    variations: 'color',
  },
  heels: {
    label: 'Court Heels',
    slot: 'shoes',
    price: 155,
    description: 'A pointed court heel with a slim stiletto and a padded footbed.',
    variations: 'color',
  },
  sandals: {
    label: 'Leather Sandals',
    slot: 'shoes',
    price: 60,
    description: 'Two-strap leather sandals with a moulded cork footbed.',
    variations: 'color',
  },

  /* ------------------------------ accessories ----------------------------- */
  glasses: {
    label: 'Wire Glasses',
    slot: 'accessory',
    price: 60,
    description: 'Thin metal frames with a rounded lens and adjustable nose pads.',
    variations: 'fixed',
  },
  headphones: {
    label: 'Studio Headphones',
    slot: 'accessory',
    price: 120,
    description: 'Over-ear studio headphones with memory-foam cups and a coiled lead.',
    variations: 'fixed',
  },
  beanie: {
    label: 'Ribbed Beanie',
    slot: 'accessory',
    price: 45,
    description: 'A close-knit ribbed beanie with a folded cuff.',
    variations: 'color',
  },
  cap: {
    label: 'Ball Cap',
    slot: 'accessory',
    price: 35,
    description: 'A six-panel cotton cap with a curved brim and a metal buckle.',
    variations: 'color',
  },
  bucket_hat: {
    label: 'Bucket Hat',
    slot: 'accessory',
    price: 40,
    description: 'A soft canvas bucket hat with a stitched brim.',
    variations: 'color',
  },
  sunglasses: {
    label: 'Designer Sunglasses',
    slot: 'accessory',
    price: 70,
    description: 'Angular acetate frames with a smoked lens.',
    variations: 'fixed',
  },
  scarf: {
    label: 'Wool Scarf',
    slot: 'accessory',
    price: 55,
    description: 'A long brushed-wool scarf that wraps twice.',
    variations: 'color',
  },
  fedora: {
    label: 'Wool Fedora',
    slot: 'accessory',
    price: 75,
    description: 'A blocked wool fedora with a pinch crown and a grosgrain band.',
    variations: 'color',
  },
  visor: {
    label: 'Sport Visor',
    slot: 'accessory',
    price: 38,
    description: 'An open-top sport visor with a moisture-wicking band.',
    variations: 'color',
  },

  /* -------------------------------- jewelry ------------------------------- */
  chain: {
    label: 'Fine Chain',
    slot: 'jewelry',
    price: 90,
    description: 'A slim curb-link chain that sits at the collarbone.',
    variations: 'fixed',
  },
  watch: {
    label: 'Steel Watch',
    slot: 'jewelry',
    price: 110,
    description: 'A brushed steel case on a three-link bracelet.',
    variations: 'fixed',
  },
  earrings: {
    label: 'Gold Earrings',
    slot: 'jewelry',
    price: 75,
    description: 'Small polished gold studs for every day.',
    variations: 'fixed',
  },
  hoops: {
    label: 'Bold Hoop Earrings',
    slot: 'jewelry',
    price: 36,
    description: 'Slim statement hoops that catch the light.',
    variations: 'fixed',
  },
  bracelet: {
    label: 'Beaded Bracelet',
    slot: 'jewelry',
    price: 35,
    description: 'A strung beaded bracelet on an elastic core.',
    variations: 'fixed',
  },
  pendant: {
    label: 'Layered Pendant',
    slot: 'jewelry',
    price: 48,
    description: 'Two fine chains with a small centred pendant.',
    variations: 'fixed',
  },
  ring: {
    label: 'Signet Ring',
    slot: 'jewelry',
    price: 42,
    description: 'A flat-faced signet ring with a softened edge.',
    variations: 'fixed',
  },

  /* --------------------------------- carry -------------------------------- */
  backpack: {
    label: 'Canvas Backpack',
    slot: 'carry',
    price: 85,
    description: 'A waxed canvas backpack with a padded sleeve and leather pulls.',
    variations: 'color',
  },
  purse: {
    label: 'Structured Purse',
    slot: 'carry',
    price: 110,
    description: 'A boxy top-handle purse with a magnetic closure.',
    variations: 'color',
  },
  tote: {
    label: 'Everyday Tote',
    slot: 'carry',
    price: 60,
    description: 'A wide canvas tote with reinforced handles.',
    variations: 'color',
  },
  crossbody: {
    label: 'Leather Crossbody',
    slot: 'carry',
    price: 98,
    description: 'A compact leather crossbody on an adjustable strap.',
    variations: 'color',
  },
  messenger: {
    label: 'Canvas Messenger',
    slot: 'carry',
    price: 72,
    description: 'A flap-front messenger with a wide webbing strap.',
    variations: 'color',
  },
  satchel: {
    label: 'Heritage Satchel',
    slot: 'carry',
    price: 105,
    description: 'A buckled leather satchel built to age well.',
    variations: 'color',
  },
};

/** A piece is rigged for every body preset, so compatibility is uniform. */
export const CLOTHING_COMPATIBILITY = Object.freeze(['all']);

/** Display order and labels for the shop and the closet. */
export const CLOTHING_CATEGORIES = Object.freeze([
  { id: 'top', label: 'Tops', slot: 'top' },
  { id: 'bottom', label: 'Bottoms', slot: 'bottom' },
  { id: 'shoes', label: 'Shoes', slot: 'shoes' },
  { id: 'accessory', label: 'Accessories', slot: 'accessory' },
  { id: 'jewelry', label: 'Jewelry', slot: 'jewelry' },
  { id: 'carry', label: 'Bags', slot: 'carry' },
]);

/**
 * The wardrobe catalogue. Each record carries the stable id, display name,
 * category, description, the renderer asset reference, price in Yuanzi or
 * Tongbao, the supported variations and character compatibility — everything
 * the shop, the inventory and the closet need from one record.
 */
export const CLOTHING_CATALOG = Object.freeze(
  Object.fromEntries(
    Object.entries(CLOTHING_SOURCE).map(([id, item]) => [
      id,
      Object.freeze({
        id,
        compatibility: 'all',
        ...item,
        currency: priceCurrency(item),
        asset: Object.freeze({ kind: 'avatar-style', ref: `avatar:${item.slot}:${id}` }),
      }),
    ])
  )
);

/** A stable, display-friendly catalogue array for the shop API. */
export const CLOTHING_SHOP = Object.freeze(
  Object.entries(CLOTHING_CATALOG).map(([id, item]) => ({
    id,
    kind: 'clothing',
    ...item,
  }))
);

export function clothingSlot(id) {
  return CLOTHING_CATALOG[id]?.slot ?? null;
}

/** Catalog record for an inventory row, or null when the id is unknown. */
export function clothingItem(id) {
  return CLOTHING_CATALOG[id] ?? null;
}

/** Foundational fields that differ between two stored avatars. */
export function foundationalChanges(current, next) {
  return FOUNDATIONAL_FIELDS.filter(
    (field) => (current?.[field] ?? DEFAULT_AVATAR[field]) !== (next?.[field] ?? DEFAULT_AVATAR[field])
  );
}

/**
 * Founder-only parts of a creator look: the base body, skin tone, body and face
 * sliders and facial hair. Hair, clothes, shoes and colours stay free.
 *
 * Adopting an authored character for the first time is creation, not a
 * makeover; dropping one removes the body and face the account created, so it
 * is foundational like any other paid edit.
 */
export function creatorFoundationalChanges(current, next) {
  const before = current?.creator;
  const after = next?.creator;
  if (before && !after) return ['creator'];
  if (!before || !after) return [];
  const changed = [];
  for (const key of ['base', 'skin', 'facialHair']) {
    if ((before[key] ?? null) !== (after[key] ?? null)) changed.push(`creator.${key}`);
  }
  const keys = new Set([...Object.keys(before.sliders ?? {}), ...Object.keys(after.sliders ?? {})]);
  for (const id of keys) {
    if (Number(before.sliders?.[id] ?? 0) !== Number(after.sliders?.[id] ?? 0)) {
      changed.push(`creator.${id}`);
    }
  }
  return changed;
}

/** Every change that needs the paid makeover, legacy fields and creator alike. */
export function makeoverChanges(current, next) {
  return [...foundationalChanges(current, next), ...creatorFoundationalChanges(current, next)];
}

/** The wardrobe-only slice of an avatar, used for saved outfits. */
export function outfitFromAvatar(avatar) {
  const outfit = Object.fromEntries(
    OUTFIT_FIELDS.map((field) => [field, avatar?.[field] ?? DEFAULT_AVATAR[field]])
  );
  const creator = creatorOutfitSlice(avatar?.creator);
  // An authored character's clothes live on its creator look, so an outfit has
  // to carry that wardrobe slice or wearing it would change nothing.
  return creator ? { ...outfit, creator } : outfit;
}

/**
 * Wear a saved outfit without touching foundational features. A creator
 * wardrobe only applies to an account that already has an authored character.
 */
export function applyOutfit(avatar, config) {
  if (!config || typeof config !== 'object') return avatar;
  const next = { ...avatar };
  for (const field of OUTFIT_FIELDS) {
    if (config[field] !== undefined) next[field] = config[field];
  }
  if (config.creator && avatar?.creator) {
    next.creator = sanitizeCreatorLook({ ...avatar.creator, ...config.creator });
  }
  return next;
}
