/**
 * LoftLife Creator Asset Library — the versioned creator-layer metadata.
 *
 * The model catalog already answers "what can be placed" (`src/game/catalog.ts`,
 * `shared/catalog/expansion.mjs`, `shared/catalog/kenney-library.mjs`). This
 * module answers the creator questions layered on top of it, in one shared
 * place so the browser, the Node authority and the tests agree:
 *
 *   - which creator category an asset belongs to (13 curated shelves),
 *   - which asset family it belongs to, so a sofa can be swapped for another
 *     sofa without losing its position (variations),
 *   - which materials/finishes the asset actually supports (never all of them),
 *   - what the asset genuinely does when clicked (no invented interactions),
 *   - how it may be placed (floor, rug, wall, ceiling, indoor/outdoor),
 *   - which dense preset rooms a player can start from and then edit.
 *
 * Plain ESM with no imports. Ids here are stable: variants are real catalog
 * ids, and a missing id is filtered out by the consumer rather than crashing.
 * `CREATOR_LIBRARY_VERSION` is bumped whenever the creator metadata changes.
 */

export const CREATOR_LIBRARY_VERSION = 1;

/* -------------------------------------------------------------------------- */
/* Categories                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Curated creator shelves. `match` is evaluated against the catalog record's
 * category, subcategory, id and style tags, in order; the first match wins.
 */
export const CREATOR_CATEGORIES = [
  {
    id: 'living',
    label: 'Living Room',
    blurb: 'Sofas, coffee tables, media walls and the pieces that anchor a room.',
    subcategories: [
      { id: 'sofas', label: 'Sofas & Loveseats' },
      { id: 'chairs', label: 'Chairs & Ottomans' },
      { id: 'tables', label: 'Coffee & Side Tables' },
      { id: 'media', label: 'TV & Entertainment' },
      { id: 'storage', label: 'Shelving & Storage' },
      { id: 'rugs', label: 'Rugs' },
    ],
    match: { categories: ['seating', 'tables', 'living'] },
  },
  {
    id: 'bedroom',
    label: 'Bedroom',
    blurb: 'Beds, frames, dressers, wardrobes and bedroom lighting.',
    subcategories: [
      { id: 'beds', label: 'Beds & Frames' },
      { id: 'nightstands', label: 'Nightstands' },
      { id: 'dressers', label: 'Dressers & Wardrobes' },
      { id: 'vanities', label: 'Vanities & Mirrors' },
      { id: 'bedding', label: 'Bedding & Benches' },
    ],
    match: { categories: ['bedroom'] },
  },
  {
    id: 'kitchen',
    label: 'Kitchen & Dining',
    blurb: 'Cabinets, islands, appliances, dining tables and chairs.',
    subcategories: [
      { id: 'cabinets', label: 'Cabinets & Islands' },
      { id: 'appliances', label: 'Appliances' },
      { id: 'dining', label: 'Dining Tables & Chairs' },
      { id: 'sinks', label: 'Sinks & Preparation' },
      { id: 'kitchen_decor', label: 'Kitchen Decor' },
    ],
    match: { categories: ['kitchen'] },
  },
  {
    id: 'bathroom',
    label: 'Bathroom',
    blurb: 'Vanities, tubs, showers, mirrors and bath accessories.',
    subcategories: [
      { id: 'vanity', label: 'Vanities & Sinks' },
      { id: 'bathing', label: 'Tubs & Showers' },
      { id: 'bath_storage', label: 'Bath Storage' },
    ],
    match: { categories: ['bathroom'] },
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    blurb: 'Televisions, speakers, gaming, arcade and music equipment.',
    subcategories: [
      { id: 'screens', label: 'Screens' },
      { id: 'audio', label: 'Speakers & Audio' },
      { id: 'gaming', label: 'Gaming & Arcade' },
      { id: 'music', label: 'Music & DJ' },
    ],
    match: { ids: ['arcade', 'gaming', 'dj', 'karaoke', 'theatre'], subcategories: ['arcade', 'dj', 'stage'] },
  },
  {
    id: 'lighting',
    label: 'Lighting',
    blurb: 'Ceiling lights, floor and table lamps, wall lights and LEDs.',
    subcategories: [
      { id: 'ceiling', label: 'Ceiling' },
      { id: 'floor', label: 'Floor Lamps' },
      { id: 'table', label: 'Table Lamps' },
      { id: 'wall_lights', label: 'Wall Lights' },
      { id: 'ambient', label: 'Ambient & LED' },
    ],
    match: { categories: ['lighting'] },
  },
  {
    id: 'decor',
    label: 'Decorations',
    blurb: 'Plants, art, sculpture, vases, books and wall decoration.',
    subcategories: [
      { id: 'plants', label: 'Plants & Planters' },
      { id: 'art', label: 'Paintings & Wall Art' },
      { id: 'sculpture', label: 'Sculpture' },
      { id: 'objects', label: 'Vases, Books & Clocks' },
    ],
    match: { categories: ['decor', 'plants_rugs', 'wall'] },
  },
  {
    id: 'retail',
    label: 'Retail & Commercial',
    blurb: 'Counters, display cases, reception desks and store fixtures.',
    subcategories: [
      { id: 'counters', label: 'Counters & Checkouts' },
      { id: 'display', label: 'Display Cases' },
      { id: 'reception', label: 'Reception & Service' },
      { id: 'fixtures', label: 'Store Fixtures' },
    ],
    match: { categories: ['commercial'] },
  },
  {
    id: 'structural',
    label: 'Structural',
    blurb: 'Interior walls, partitions, doors, windows, floors and stairs.',
    subcategories: [
      { id: 'walls', label: 'Walls & Partitions' },
      { id: 'doors', label: 'Doors & Windows' },
      { id: 'floors', label: 'Floors & Ceilings' },
      { id: 'stairs', label: 'Stairs & Columns' },
    ],
    match: { categories: ['structure'] },
  },
  {
    id: 'outdoor',
    label: 'Outdoor & Lifestyle',
    blurb: 'Patio seating, garden pieces, planters, benches and outdoor light.',
    subcategories: [
      { id: 'patio_seating', label: 'Patio Seating' },
      { id: 'garden', label: 'Garden & Planters' },
      { id: 'outdoor_light', label: 'Outdoor Lighting' },
      { id: 'lounging', label: 'Lounging' },
    ],
    match: { categories: ['outdoor'] },
  },
  {
    id: 'workspace',
    label: 'Office & Studio',
    blurb: 'Desks, task chairs, monitors and studio equipment.',
    subcategories: [
      { id: 'desks', label: 'Desks' },
      { id: 'office_chairs', label: 'Chairs' },
      { id: 'technology', label: 'Technology' },
      { id: 'filing', label: 'Storage & Filing' },
    ],
    match: { categories: ['office'] },
  },
  {
    id: 'nightlife',
    label: 'Nightlife & Events',
    blurb: 'Bars, clubs, stages, specialty lounges and event pieces.',
    subcategories: [
      { id: 'bar', label: 'Bars & Lounges' },
      { id: 'stage', label: 'Stage & Club' },
      { id: 'events', label: 'Events' },
      { id: 'specialty', label: 'Specialty Lounges' },
    ],
    match: { categories: ['nightlife', 'events', 'specialty'] },
  },
  {
    id: 'city',
    label: 'City & Vehicles',
    blurb: 'Buildings, roads, street furniture and vehicles for shared worlds.',
    subcategories: [
      { id: 'buildings', label: 'Buildings' },
      { id: 'roads', label: 'Roads & Streets' },
      { id: 'vehicles', label: 'Vehicles' },
      { id: 'props', label: 'Street Props' },
    ],
    match: { categories: ['buildings', 'roads', 'vehicles', 'characters'] },
  },
];

export const CREATOR_CATEGORY_IDS = CREATOR_CATEGORIES.map((entry) => entry.id);

/* -------------------------------------------------------------------------- */
/* Materials and finishes                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Finish roles. A role is a material family; `finishes` are concrete,
 * server-validated choices inside it. `sheen` drives the real material change
 * applied in the renderer (roughness/metalness), not just a tint.
 */
export const FINISH_ROLES = [
  { id: 'upholstery', label: 'Upholstery' },
  { id: 'wood', label: 'Wood' },
  { id: 'metal', label: 'Metal' },
  { id: 'stone', label: 'Stone' },
  { id: 'paint', label: 'Paint & Lacquer' },
  { id: 'glass', label: 'Glass' },
  { id: 'light', label: 'Light' },
];

export const CREATOR_FINISHES = [
  // Upholstery
  { id: 'uph_boucle', label: 'Oat Bouclé', role: 'upholstery', hex: '#e8e1d4', sheen: 'matte', roughness: 0.96 },
  { id: 'uph_velvet_forest', label: 'Forest Velvet', role: 'upholstery', hex: '#3f6b56', sheen: 'velvet', roughness: 0.82 },
  { id: 'uph_velvet_plum', label: 'Plum Velvet', role: 'upholstery', hex: '#6d4a67', sheen: 'velvet', roughness: 0.82 },
  { id: 'uph_leather_cognac', label: 'Cognac Leather', role: 'upholstery', hex: '#a66238', sheen: 'satin', roughness: 0.55 },
  { id: 'uph_leather_black', label: 'Black Leather', role: 'upholstery', hex: '#2b2d33', sheen: 'satin', roughness: 0.5 },
  { id: 'uph_linen_blush', label: 'Blush Linen', role: 'upholstery', hex: '#d7a8a6', sheen: 'matte', roughness: 0.94 },
  { id: 'uph_weave_slate', label: 'Slate Weave', role: 'upholstery', hex: '#4a5b6e', sheen: 'matte', roughness: 0.9 },
  { id: 'uph_canvas_cream', label: 'Cream Canvas', role: 'upholstery', hex: '#ede7dc', sheen: 'matte', roughness: 0.92 },

  // Wood
  { id: 'wood_oak', label: 'Natural Oak', role: 'wood', hex: '#c89e6d', sheen: 'satin', roughness: 0.58 },
  { id: 'wood_walnut', label: 'Smoked Walnut', role: 'wood', hex: '#684730', sheen: 'satin', roughness: 0.52 },
  { id: 'wood_ash', label: 'Ash Blonde', role: 'wood', hex: '#dfd0b8', sheen: 'matte', roughness: 0.66 },
  { id: 'wood_ebony', label: 'Matte Ebony', role: 'wood', hex: '#2e2d30', sheen: 'matte', roughness: 0.48 },
  { id: 'wood_teak', label: 'Teak', role: 'wood', hex: '#9e6238', sheen: 'satin', roughness: 0.55 },

  // Metal
  { id: 'metal_brass', label: 'Brushed Brass', role: 'metal', hex: '#d4af5a', sheen: 'metal', roughness: 0.28, metalness: 0.9 },
  { id: 'metal_steel', label: 'Brushed Steel', role: 'metal', hex: '#b8bec7', sheen: 'metal', roughness: 0.3, metalness: 0.92 },
  { id: 'metal_black', label: 'Matte Black Metal', role: 'metal', hex: '#262930', sheen: 'metal', roughness: 0.42, metalness: 0.6 },
  { id: 'metal_copper', label: 'Copper', role: 'metal', hex: '#c77852', sheen: 'metal', roughness: 0.34, metalness: 0.88 },
  { id: 'metal_chrome', label: 'Chrome', role: 'metal', hex: '#d9e2ea', sheen: 'metal', roughness: 0.16, metalness: 0.98 },

  // Stone
  { id: 'stone_carrara', label: 'Carrara', role: 'stone', hex: '#ece8e0', sheen: 'polished', roughness: 0.22 },
  { id: 'stone_basalt', label: 'Basalt', role: 'stone', hex: '#3a3d45', sheen: 'satin', roughness: 0.45 },
  { id: 'stone_travertine', label: 'Travertine', role: 'stone', hex: '#cbbba4', sheen: 'matte', roughness: 0.62 },
  { id: 'stone_terrazzo', label: 'Terrazzo Rose', role: 'stone', hex: '#d8b9ad', sheen: 'polished', roughness: 0.3 },

  // Paint & lacquer
  { id: 'paint_chalk', label: 'Chalk White', role: 'paint', hex: '#efeae1', sheen: 'matte', roughness: 0.78 },
  { id: 'paint_sage', label: 'Sage', role: 'paint', hex: '#7c9a82', sheen: 'matte', roughness: 0.76 },
  { id: 'paint_terracotta', label: 'Terracotta', role: 'paint', hex: '#c86b51', sheen: 'matte', roughness: 0.74 },
  { id: 'paint_midnight', label: 'Midnight', role: 'paint', hex: '#39465c', sheen: 'matte', roughness: 0.72 },
  { id: 'paint_ochre', label: 'Ochre', role: 'paint', hex: '#d49a45', sheen: 'satin', roughness: 0.6 },
  { id: 'paint_sage_lacquer', label: 'Sage Lacquer', role: 'paint', hex: '#738b7c', sheen: 'gloss', roughness: 0.24 },

  // Glass
  { id: 'glass_clear', label: 'Clear Glass', role: 'glass', hex: '#cfe6f0', sheen: 'glass', roughness: 0.06 },
  { id: 'glass_smoked', label: 'Smoked Glass', role: 'glass', hex: '#6f7c88', sheen: 'glass', roughness: 0.1 },
  { id: 'glass_ribbed', label: 'Ribbed Glass', role: 'glass', hex: '#dfeef2', sheen: 'glass', roughness: 0.24 },

  // Light colour temperature (lamps, LEDs, signage)
  { id: 'light_warm', label: 'Warm 2700K', role: 'light', hex: '#ffcf8f', sheen: 'light', roughness: 0.3 },
  { id: 'light_neutral', label: 'Neutral 3500K', role: 'light', hex: '#ffe9cf', sheen: 'light', roughness: 0.3 },
  { id: 'light_cool', label: 'Cool 5000K', role: 'light', hex: '#dfeaff', sheen: 'light', roughness: 0.3 },
  { id: 'light_amber', label: 'Amber Glow', role: 'light', hex: '#ffb347', sheen: 'light', roughness: 0.3 },
  { id: 'light_cyan', label: 'Cyan Pulse', role: 'light', hex: '#22d3ee', sheen: 'light', roughness: 0.3 },
  { id: 'light_magenta', label: 'Magenta Neon', role: 'light', hex: '#f472b6', sheen: 'light', roughness: 0.3 },
];

export const FINISH_BY_ID = new Map(CREATOR_FINISHES.map((finish) => [finish.id, finish]));

/** Finish roles each creator category supports. */
const FINISH_ROLES_BY_CATEGORY = {
  living: ['upholstery', 'wood', 'metal', 'stone', 'paint'],
  bedroom: ['upholstery', 'wood', 'metal', 'paint'],
  kitchen: ['wood', 'stone', 'metal', 'paint'],
  bathroom: ['stone', 'metal', 'paint', 'glass'],
  entertainment: ['metal', 'paint', 'wood', 'light'],
  lighting: ['metal', 'paint', 'glass', 'light'],
  decor: ['wood', 'metal', 'stone', 'paint', 'light'],
  retail: ['wood', 'metal', 'stone', 'paint', 'glass'],
  structural: ['wood', 'stone', 'metal', 'paint', 'glass'],
  outdoor: ['upholstery', 'wood', 'metal', 'stone', 'paint'],
  workspace: ['wood', 'metal', 'paint', 'upholstery'],
  nightlife: ['upholstery', 'metal', 'paint', 'light', 'glass'],
  city: ['metal', 'paint', 'stone', 'light'],
};

/** Subcategories that are decorative only and should not offer paint/metal. */
const NARROW_ROLES = {
  rugs: ['upholstery'],
  plants: ['paint', 'stone'],
  art: ['wood', 'metal', 'paint'],
  bedding: ['upholstery'],
  screens: ['metal', 'paint'],
  audio: ['metal', 'paint', 'wood'],
};

export function finishRolesFor(categoryId, subcategoryId) {
  if (subcategoryId && NARROW_ROLES[subcategoryId]) return NARROW_ROLES[subcategoryId];
  return FINISH_ROLES_BY_CATEGORY[categoryId] ?? ['paint'];
}

export function finishesFor(categoryId, subcategoryId) {
  const roles = finishRolesFor(categoryId, subcategoryId);
  return CREATOR_FINISHES.filter((finish) => roles.includes(finish.role));
}

/* -------------------------------------------------------------------------- */
/* Asset families (variations)                                                 */
/* -------------------------------------------------------------------------- */

/**
 * A family is a set of catalog ids a player can swap between in place. Every
 * variant keeps its own footprint; the creator reports the size delta so the
 * UI can warn when a swap grows past the tile the piece occupied.
 */
export const CREATOR_FAMILIES = [
  { id: 'family_sofa', name: 'Sofas', category: 'living', subcategory: 'sofas', variants: [
      { catalogId: 'world_sofa_charcoal', label: 'Charcoal Sofa' },
      { catalogId: 'world_sofa_grey', label: 'Grey Sofa' },
      { catalogId: 'world_patio_sofa', label: 'Patio Sofa' },
  ] },
  { id: 'family_armchair', name: 'Armchairs', category: 'living', subcategory: 'chairs', variants: [
      { catalogId: 'world_armchair_leather', label: 'Leather Armchair' },
      { catalogId: 'world_armchair_lavender', label: 'Lavender Chair' },
      { catalogId: 'world_patio_chair_lounge', label: 'Lounge Chair' },
      { catalogId: 'world_patio_chair_slat', label: 'Slat Chair' },
  ] },
  { id: 'family_stool', name: 'Stools', category: 'living', subcategory: 'chairs', variants: [
      { catalogId: 'world_bar_stool_fabric', label: 'Fabric Stool' },
      { catalogId: 'world_bar_stool_leather', label: 'Leather Stool' },
      { catalogId: 'world_bar_stool_black', label: 'Black Stool' },
      { catalogId: 'world_counter_stool', label: 'Counter Stool' },
  ] },
  { id: 'family_coffee_table', name: 'Coffee Tables', category: 'living', subcategory: 'tables', variants: [
      { catalogId: 'world_coffee_table_glass', label: 'Glass Table' },
      { catalogId: 'world_coffee_table_oak', label: 'Oak Table' },
      { catalogId: 'world_patio_coffee_table', label: 'Patio Table' },
  ] },
  { id: 'family_media', name: 'Media Units', category: 'living', subcategory: 'media', variants: [
      { catalogId: 'world_tv_flat', label: 'Flat TV' },
      { catalogId: 'world_tv_console_black', label: 'Black Console' },
      { catalogId: 'world_media_console_white', label: 'White Unit' },
  ] },
  { id: 'family_rug', name: 'Rugs', category: 'living', subcategory: 'rugs', variants: [
      { catalogId: 'world_rug_lattice', label: 'Lattice Rug' },
      { catalogId: 'world_rug_round_sand', label: 'Round Rug' },
      { catalogId: 'world_patio_rug', label: 'Outdoor Rug' },
  ] },
  { id: 'family_shelving', name: 'Shelving', category: 'living', subcategory: 'storage', variants: [
      { catalogId: 'world_bookcase_oak', label: 'Oak Bookcase' },
      { catalogId: 'world_bottle_shelf', label: 'Bottle Shelf' },
  ] },
  { id: 'family_bed', name: 'Beds', category: 'bedroom', subcategory: 'beds', variants: [
      { catalogId: 'essentials_bed_black', label: 'Black Bed' },
      { catalogId: 'essentials_bed_oak', label: 'Oak Bed' },
  ] },
  { id: 'family_nightstand', name: 'Nightstands', category: 'bedroom', subcategory: 'nightstands', variants: [
      { catalogId: 'essentials_nightstand_black', label: 'Black Nightstand' },
      { catalogId: 'essentials_nightstand_oak', label: 'Oak Nightstand' },
  ] },
  { id: 'family_dresser', name: 'Dressers', category: 'bedroom', subcategory: 'dressers', variants: [
      { catalogId: 'essentials_dresser', label: 'Oak Dresser' },
      { catalogId: 'essentials_wardrobe', label: 'Wardrobe' },
  ] },
  { id: 'family_bedroom_mirror', name: 'Mirrors', category: 'bedroom', subcategory: 'vanities', variants: [
      { catalogId: 'essentials_floor_mirror', label: 'Floor Mirror' },
      { catalogId: 'essentials_wall_mirror', label: 'Wall Mirror' },
      { catalogId: 'world_mirror_square_black', label: 'Black Mirror' },
      { catalogId: 'world_vanity_mirror_round', label: 'Round Mirror' },
  ] },
  { id: 'family_kitchen_cabinets', name: 'Kitchen Runs', category: 'kitchen', subcategory: 'cabinets', variants: [
      { catalogId: 'world_kitchen_island_doors', label: 'Kitchen Island' },
      { catalogId: 'world_kitchen_breakfast_bar', label: 'Breakfast Bar' },
      { catalogId: 'world_sink_cabinet', label: 'Sink Cabinet' },
  ] },
  { id: 'family_appliance', name: 'Appliances', category: 'kitchen', subcategory: 'appliances', variants: [
      { catalogId: 'world_fridge_steel', label: 'Fridge' },
      { catalogId: 'world_range_steel', label: 'Range' },
      { catalogId: 'world_dishwasher_steel', label: 'Dishwasher' },
  ] },
  { id: 'family_dining', name: 'Dining Tables', category: 'kitchen', subcategory: 'dining', variants: [
      { catalogId: 'world_patio_table_dining', label: 'Teak Table' },
      { catalogId: 'world_patio_side_table', label: 'Side Table' },
  ] },
  { id: 'family_dining_chair', name: 'Dining Chairs', category: 'kitchen', subcategory: 'dining', variants: [
      { catalogId: 'essentials_chair', label: 'Shell Chair' },
      { catalogId: 'world_bar_stool_black', label: 'Bar Stool' },
  ] },
  { id: 'family_vanity', name: 'Vanities', category: 'bathroom', subcategory: 'vanity', variants: [
      { catalogId: 'world_bath_vanity', label: 'Bath Vanity' },
      { catalogId: 'world_sink_cabinet', label: 'Sink Cabinet' },
  ] },
  { id: 'family_bathing', name: 'Bathing', category: 'bathroom', subcategory: 'bathing', variants: [
      { catalogId: 'world_bathtub_oval', label: 'Oval Tub' },
      { catalogId: 'world_shower_cubicle', label: 'Shower' },
  ] },
  { id: 'family_lamp', name: 'Lamps', category: 'lighting', subcategory: 'table', variants: [
      { catalogId: 'world_light_table_ceramic', label: 'Ceramic Lamp' },
      { catalogId: 'world_light_desk_black', label: 'Desk Lamp' },
      { catalogId: 'world_light_arc', label: 'Arc Lamp' },
      { catalogId: 'world_light_floor_shade', label: 'Floor Lamp' },
  ] },
  { id: 'family_ceiling_light', name: 'Ceiling Lights', category: 'lighting', subcategory: 'ceiling', variants: [
      { catalogId: 'world_light_ceiling_round', label: 'Round Flush' },
      { catalogId: 'world_light_ceiling_panel', label: 'LED Panel' },
      { catalogId: 'world_light_pendant_dome', label: 'Dome Pendant' },
      { catalogId: 'world_light_pendant_cluster', label: 'Pendant Cluster' },
  ] },
  { id: 'family_audio', name: 'Speakers', category: 'entertainment', subcategory: 'audio', variants: [
      { catalogId: 'world_speaker_small', label: 'Bookshelf Speaker' },
      { catalogId: 'world_speaker_floor', label: 'Floor Speaker' },
      { catalogId: 'world_pa_speaker', label: 'PA Speaker' },
  ] },
  { id: 'family_dj', name: 'DJ Gear', category: 'nightlife', subcategory: 'dj', variants: [
      { catalogId: 'world_dj_booth', label: 'DJ Booth' },
      { catalogId: 'world_dj_controller', label: 'Controller' },
      { catalogId: 'world_dj_turntable', label: 'Turntable' },
      { catalogId: 'world_dj_mixer', label: 'Mixer' },
  ] },
  { id: 'family_plant', name: 'Plants', category: 'decor', subcategory: 'plants', variants: [
      { catalogId: 'world_fig_plant', label: 'Fig' },
      { catalogId: 'world_monstera', label: 'Monstera' },
      { catalogId: 'world_snake_plant', label: 'Snake Plant' },
      { catalogId: 'world_potted_plant', label: 'Pot Plant' },
      { catalogId: 'world_fern_plant', label: 'Fern' },
  ] },
  { id: 'family_vase', name: 'Vases', category: 'decor', subcategory: 'objects', variants: [
      { catalogId: 'vase_set_ceramic', label: 'Ceramic Vases' },
      { catalogId: 'vase_set_glass', label: 'Glass Vases' },
      { catalogId: 'vase_sculptural', label: 'Sculptural Vase' },
      { catalogId: 'vase_single', label: 'Stemmed Vase' },
  ] },
  { id: 'family_wall_art', name: 'Wall Art', category: 'decor', subcategory: 'art', variants: [
      { catalogId: 'world_print_pink', label: 'Pink Print' },
      { catalogId: 'world_print_mono', label: 'Mono Print' },
      { catalogId: 'world_print_landscape', label: 'Landscape Print' },
  ] },
  { id: 'family_counter', name: 'Bar Counters', category: 'nightlife', subcategory: 'bar', variants: [
      { catalogId: 'world_bar_counter_pink', label: 'Pink Bar' },
      { catalogId: 'world_bar_counter_violet', label: 'Violet Bar' },
  ] },
  { id: 'family_outdoor_seat', name: 'Outdoor Seating', category: 'outdoor', subcategory: 'patio_seating', variants: [
      { catalogId: 'world_patio_chair_slat', label: 'Slat Chair' },
      { catalogId: 'world_patio_chair_lounge', label: 'Lounge Chair' },
      { catalogId: 'world_patio_sofa', label: 'Patio Sofa' },
      { catalogId: 'world_patio_bench', label: 'Garden Bench' },
  ] },
  { id: 'family_planter', name: 'Planters', category: 'outdoor', subcategory: 'garden', variants: [
      { catalogId: 'world_trough_planter', label: 'Trough Planter' },
      { catalogId: 'world_herb_planter', label: 'Herb Planter' },
      { catalogId: 'planter_ceramic', label: 'Ceramic Planter' },
  ] },
  { id: 'family_desk', name: 'Desks', category: 'workspace', subcategory: 'desks', variants: [
      { catalogId: 'essentials_desk', label: 'Panel-Leg Desk' },
      { catalogId: 'world_patio_table_dining', label: 'Teak Table' },
  ] },
  { id: 'family_partition', name: 'Partitions', category: 'structural', subcategory: 'walls', variants: [
      { catalogId: 'wall_half', label: 'Half Wall' },
      { catalogId: 'partition_slatted', label: 'Slatted Partition' },
      { catalogId: 'partition_fabric', label: 'Fabric Partition' },
  ] },
  { id: 'family_screen', name: 'Screens', category: 'entertainment', subcategory: 'screens', variants: [
      { catalogId: 'world_tv_flat', label: 'Flat TV' },
      { catalogId: 'flat_screen_tv', label: 'Screen TV' },
      { catalogId: 'wall_mounted_tv', label: 'Wall TV' },
  ] },
  { id: 'family_floor', name: 'Floor Panels', category: 'structural', subcategory: 'floors', variants: [
      { catalogId: 'world_floor_panel_oak', label: 'Oak Floor' },
      { catalogId: 'world_floor_panel_concrete', label: 'Concrete Slab' },
      { catalogId: 'world_floor_panel_stone', label: 'Stone Slab' },
      { catalogId: 'world_floor_panel_checker', label: 'Checker Tile' },
      { catalogId: 'world_floor_panel_slate', label: 'Slate Slab' },
  ] },
];

/** catalogId → family (built once). */
const FAMILY_BY_CATALOG_ID = new Map();
for (const family of CREATOR_FAMILIES) {
  for (const variant of family.variants) {
    if (!FAMILY_BY_CATALOG_ID.has(variant.catalogId)) {
      FAMILY_BY_CATALOG_ID.set(variant.catalogId, family);
    }
  }
}

export function familyForCatalogId(catalogId) {
  return FAMILY_BY_CATALOG_ID.get(String(catalogId)) ?? null;
}

export function variantInFamily(family, catalogId) {
  return family?.variants.find((variant) => variant.catalogId === catalogId) ?? null;
}

/* -------------------------------------------------------------------------- */
/* Interactions                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Interaction metadata. `kind` is what the click-to-interact framework actually
 * does today; `hooks` lists systems the asset is designed to connect to later
 * and is reported honestly as "not connected yet" in the UI.
 */
export const INTERACTION_KINDS = [
  { id: 'decorative', label: 'Decorative', verb: 'Inspect' },
  { id: 'seating', label: 'Sit', verb: 'Sit' },
  { id: 'sleeping', label: 'Lie down', verb: 'Lie down' },
  { id: 'lighting', label: 'Light', verb: 'Toggle' },
  { id: 'media', label: 'Media', verb: 'Use' },
  { id: 'structural', label: 'Structural', verb: 'Open' },
];

const SLEEP_IDS = new Set([
  'essentials_bed_oak',
  'essentials_bed_black',
]);

const MEDIA_PATTERN = /(^|_)(tv|television|screen|projector)($|_)/;
const MUSIC_PATTERN = /(dj|speaker|turntable|record_console|radio|amp)/;
const LIGHT_PATTERN = /(lamp|sconce|pendant|light|lighting|neon|led|chandelier)/;
const MIRROR_PATTERN = /mirror/;
const STORAGE_PATTERN = /(wardrobe|dresser|cabinet|bookcase|bookshelf|shelf|filing|chest|drawer)/;

/**
 * Resolve the real interaction for a catalog record. Only behaviour the game
 * already implements is reported as interactive; everything else is decorative
 * with optional future `hooks`.
 */
export function interactionFor(item) {
  const id = String(item?.id ?? '');
  const category = String(item?.category ?? '');
  const subcategory = String(item?.subcategory ?? '');

  if (category === 'structure') {
    return { kind: 'structural', label: 'Structural', verb: 'Edit', hooks: [] };
  }
  if (SLEEP_IDS.has(id) || (item?.sittable && /bed/.test(id))) {
    return { kind: 'sleeping', label: 'Bed', verb: 'Lie down', hooks: ['comfort'] };
  }
  if (item?.sittable) {
    return { kind: 'seating', label: 'Seating', verb: 'Sit', hooks: [] };
  }
  if (LIGHT_PATTERN.test(id) || subcategory === 'lighting' || subcategory === 'ceiling') {
    return { kind: 'lighting', label: 'Light', verb: 'Toggle', hooks: ['scene-light'] };
  }
  if (MEDIA_PATTERN.test(id) || (subcategory === 'media' && /screen|tv/.test(id))) {
    return { kind: 'media', label: 'Screen', verb: 'Use', hooks: ['media', 'audio'] };
  }
  if (MUSIC_PATTERN.test(id)) {
    return { kind: 'media', label: 'Audio', verb: 'Use', hooks: ['audio'] };
  }
  if (MIRROR_PATTERN.test(id)) {
    return { kind: 'decorative', label: 'Mirror', verb: 'Inspect', hooks: ['appearance'] };
  }
  if (STORAGE_PATTERN.test(id)) {
    return { kind: 'decorative', label: 'Storage', verb: 'Inspect', hooks: ['inventory'] };
  }
  return { kind: 'decorative', label: 'Decorative', verb: 'Inspect', hooks: [] };
}

/* -------------------------------------------------------------------------- */
/* Category resolution                                                         */
/* -------------------------------------------------------------------------- */

function matches(rule, item) {
  if (!rule) return false;
  const id = String(item?.id ?? '');
  const category = String(item?.category ?? '');
  const subcategory = String(item?.subcategory ?? '');
  if (rule.categories?.includes(category)) return true;
  if (rule.subcategories?.includes(subcategory)) return true;
  if (rule.ids?.some((token) => id.includes(token))) return true;
  return false;
}

/**
 * Explicit shelf for the original suite and expanded-collection ids.
 *
 * Those records predate the shared catalog categories (a rug is stored as
 * `plants_rugs`, a bed as `seating`), so without a hint their finish set would
 * be the generic one. The hint is the authoritative creator shelf for them.
 */
export const ASSET_CATEGORY_HINTS = {
  world_sofa_charcoal: 'living', world_sofa_grey: 'living', world_patio_sofa: 'living',
  world_armchair_leather: 'living', world_armchair_lavender: 'living', world_patio_chair_lounge: 'living',
  world_patio_chair_slat: 'living', world_bar_stool_fabric: 'living', world_bar_stool_leather: 'living',
  world_bar_stool_black: 'living', world_counter_stool: 'living', world_coffee_table_glass: 'living',
  world_coffee_table_oak: 'living', world_patio_coffee_table: 'living', world_tv_flat: 'living',
  world_tv_console_black: 'living', world_media_console_white: 'living', world_rug_lattice: 'living',
  world_rug_round_sand: 'living', world_patio_rug: 'living', world_bookcase_oak: 'living',
  world_bottle_shelf: 'living', essentials_bed_black: 'bedroom', essentials_bed_oak: 'bedroom',
  essentials_nightstand_black: 'bedroom', essentials_nightstand_oak: 'bedroom', essentials_dresser: 'bedroom',
  essentials_wardrobe: 'bedroom', essentials_floor_mirror: 'bedroom', essentials_wall_mirror: 'bedroom',
  world_mirror_square_black: 'bedroom', world_vanity_mirror_round: 'bedroom', world_kitchen_island_doors: 'kitchen',
  world_kitchen_breakfast_bar: 'kitchen', world_sink_cabinet: 'kitchen', world_fridge_steel: 'kitchen',
  world_range_steel: 'kitchen', world_dishwasher_steel: 'kitchen', world_patio_table_dining: 'kitchen',
  world_patio_side_table: 'kitchen', essentials_chair: 'kitchen', world_bath_vanity: 'bathroom',
  world_bathtub_oval: 'bathroom', world_shower_cubicle: 'bathroom', world_light_table_ceramic: 'lighting',
  world_light_desk_black: 'lighting', world_light_arc: 'lighting', world_light_floor_shade: 'lighting',
  world_light_ceiling_round: 'lighting', world_light_ceiling_panel: 'lighting', world_light_pendant_dome: 'lighting',
  world_light_pendant_cluster: 'lighting', world_speaker_small: 'entertainment', world_speaker_floor: 'entertainment',
  world_pa_speaker: 'entertainment', world_dj_booth: 'nightlife', world_dj_controller: 'nightlife',
  world_dj_turntable: 'nightlife', world_dj_mixer: 'nightlife', world_fig_plant: 'decor',
  world_monstera: 'decor', world_snake_plant: 'decor', world_potted_plant: 'decor',
  world_fern_plant: 'decor', vase_set_ceramic: 'decor', vase_set_glass: 'decor',
  vase_sculptural: 'decor', vase_single: 'decor', world_print_pink: 'decor',
  world_print_mono: 'decor', world_print_landscape: 'decor', world_bar_counter_pink: 'nightlife',
  world_bar_counter_violet: 'nightlife', world_patio_bench: 'outdoor', world_trough_planter: 'outdoor',
  world_herb_planter: 'outdoor', planter_ceramic: 'outdoor', essentials_desk: 'workspace',
  wall_half: 'structural', partition_slatted: 'structural', partition_fabric: 'structural',
  flat_screen_tv: 'entertainment', wall_mounted_tv: 'entertainment', world_floor_panel_oak: 'structural',
  world_floor_panel_concrete: 'structural', world_floor_panel_stone: 'structural', world_floor_panel_checker: 'structural',
  world_floor_panel_slate: 'structural', world_light_neon_rings: 'decor', world_wall_clock: 'decor',
};

/** The creator shelf for a catalog record. Unknown records land in decor. */
export function creatorCategoryFor(item) {
  const id = String(item?.id ?? '');
  const hint = ASSET_CATEGORY_HINTS[id];
  if (hint) return hint;
  // Object-type rules beat the broad catalog category. Imported kits store a
  // bed as `seating` and a rug as `plants_rugs`; a player browsing Bedroom
  // expects to find the bed there.
  if (/rug|runner|doormat/.test(id)) return 'living';
  if (/(^|_)bed($|_)|bedframe|headboard/.test(id)) return 'bedroom';
  if (/lamp|sconce|pendant|chandelier|light_strip|led_/.test(id)) return 'lighting';
  if (/mirror|wardrobe|dresser|nightstand/.test(id)) return 'bedroom';
  if (/toilet|shower|bathtub|bath_|vanity/.test(id)) return 'bathroom';
  // Lighting and specific entertainment subcategories win over a broad room
  // category, so a pendant in the bedroom shelf is still a light.
  if (item?.category === 'lighting') return 'lighting';
  const subcategory = String(item?.subcategory ?? '');
  if (['dj', 'arcade', 'stage'].includes(subcategory)) return 'entertainment';
  for (const category of CREATOR_CATEGORIES) {
    if (matches(category.match, item)) return category.id;
  }
  return 'decor';
}

export function creatorSubcategoryFor(item, categoryId) {
  const id = String(item?.id ?? '');
  const subcategory = String(item?.subcategory ?? '');
  switch (categoryId) {
    case 'living':
      if (/rug/.test(id)) return 'rugs';
      if (/sofa|loveseat|sectional|chaise/.test(id)) return 'sofas';
      if (/chair|stool|ottoman/.test(id)) return 'chairs';
      if (/tv|screen|console|media/.test(id)) return 'media';
      if (/table|desk/.test(id)) return 'tables';
      if (/shelf|cabinet|bookcase|dresser|wardrobe/.test(id)) return 'storage';
      return 'sofas';
    case 'bedroom':
      if (/bed/.test(id)) return 'beds';
      if (/nightstand|bedside/.test(id)) return 'nightstands';
      if (/dresser|wardrobe|cabinet/.test(id)) return 'dressers';
      if (/vanity|mirror|desk/.test(id)) return 'vanities';
      return 'bedding';
    case 'kitchen':
      if (/fridge|oven|microwave|range|washer|dryer/.test(id)) return 'appliances';
      if (/sink|prep/.test(id)) return 'sinks';
      if (/cabinet|island|counter/.test(id)) return 'cabinets';
      if (/dining|table|chair|bistro/.test(id)) return 'dining';
      return 'kitchen_decor';
    case 'bathroom':
      if (/tub|bath|shower/.test(id)) return 'bathing';
      if (/vanity|sink|mirror/.test(id)) return 'vanity';
      return 'bath_storage';
    case 'entertainment':
      if (/arcade|gaming|game/.test(id)) return 'gaming';
      if (/dj|turntable|music|mic|record/.test(id)) return 'music';
      if (/speaker|audio|amp/.test(id)) return 'audio';
      return 'screens';
    case 'lighting':
      if (/pendant|ceiling|chandelier|dome/.test(id)) return 'ceiling';
      if (/sconce|wall/.test(id)) return 'wall_lights';
      if (/table|desk/.test(id)) return 'table';
      if (/neon|led|string|candle|strip/.test(id)) return 'ambient';
      return 'floor';
    case 'decor':
      if (/plant|tree|planter|foliage|fern|monstera|olive/.test(id)) return 'plants';
      if (/art|frame|painting|print|neon/.test(id)) return 'art';
      if (/sculpt/.test(id)) return 'sculpture';
      return 'objects';
    case 'retail':
      if (/display|case|vitrine/.test(id)) return 'display';
      if (/reception|desk|service|ticket/.test(id)) return 'reception';
      if (/counter|checkout|bar/.test(id)) return 'counters';
      return 'fixtures';
    case 'structural':
      if (/door|window|gate/.test(id)) return 'doors';
      if (/floor|ceiling|slab|rug/.test(id)) return 'floors';
      if (/stair|column|beam|arch/.test(id)) return 'stairs';
      return 'walls';
    case 'outdoor':
      if (/lamp|light|lantern/.test(id)) return 'outdoor_light';
      if (/plant|garden|tree|bush|planter|flower/.test(id)) return 'garden';
      if (/lounge|sun|hammock/.test(id)) return 'lounging';
      return 'patio_seating';
    case 'workspace':
      if (/desk/.test(id)) return 'desks';
      if (/chair/.test(id)) return 'office_chairs';
      if (/monitor|computer|pc|printer|machine/.test(id)) return 'technology';
      return 'filing';
    case 'nightlife':
      if (/bar|cocktail/.test(id)) return 'bar';
      if (/stage|club|dj|speaker|light/.test(id)) return 'stage';
      if (subcategory === 'specialty' || /hookah|cannabis/.test(id)) return 'specialty';
      return 'events';
    default:
      if (/road|street|sidewalk/.test(id)) return 'roads';
      if (/vehicle|car|bus|truck|bike|boat/.test(id) || subcategory === 'vehicles') return 'vehicles';
      if (/building|tower|house/.test(id)) return 'buildings';
      return 'props';
  }
}

/* -------------------------------------------------------------------------- */
/* Placement rules                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Placement rules for an asset. These mirror what the builder enforces, so the
 * catalog can state them instead of leaving players to discover them.
 */
export function placementRulesFor(item) {
  const layer = item?.layer === 'wall' ? 'wall' : item?.layer === 'rug' ? 'rug' : 'floor';
  const rules = [];
  rules.push(
    layer === 'wall'
      ? 'Hangs on an interior wall'
      : layer === 'rug'
        ? 'Lies flat on the floor; walkable'
        : item?.mount === 'ceiling'
          ? 'Mounts at ceiling height'
          : 'Stands on the floor'
  );
  if (item?.placement === 'outdoor') rules.push('Outdoor spaces only');
  else if (item?.placement === 'indoor') rules.push('Indoor spaces only');
  if (item?.category === 'structure') rules.push('Changes the room shell; edit permission required');
  rules.push('Must stay inside the room boundary');
  return rules;
}

/* -------------------------------------------------------------------------- */
/* Room themes                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Optional, fully editable starter arrangements. Applying a theme replaces the
 * floor contents exactly like applying a preset; nothing is locked afterwards.
 */
export const CREATOR_THEMES = [
  {
    id: 'theme_loftlife_signature',
    name: 'LoftLife Signature',
    blurb: 'The house look: oatmeal bouclé, oak, brass and one very good rug.',
    category: 'living',
    surfaces: { floor: 'oak_parquet', wall: 'warm_chalk' },
    mood: 'morning',
    items: [
      { catalogId: 'world_rug_lattice', gx: 4, gz: 5, rot: 0, finish: 'uph_linen_blush' },
      { catalogId: 'world_sofa_charcoal', gx: 5, gz: 3, rot: 0, finish: 'uph_boucle' },
      { catalogId: 'world_coffee_table_oak', gx: 5, gz: 5, rot: 0, finish: 'wood_oak' },
      { catalogId: 'world_armchair_lavender', gx: 3, gz: 5, rot: 1, finish: 'uph_leather_cognac' },
      { catalogId: 'world_light_arc', gx: 7, gz: 3, rot: 0, finish: 'metal_brass', active: true },
      { catalogId: 'world_bookcase_oak', gx: 12, gz: 0, rot: 0, finish: 'wood_oak' },
      { catalogId: 'world_print_pink', gx: 5, gz: 0, rot: 0, wall: 'north', finish: 'paint_terracotta' },
      { catalogId: 'world_monstera', gx: 1, gz: 1, rot: 0, finish: 'paint_terracotta' },
    ],
  },
  {
    id: 'theme_quiet_luxury',
    name: 'Quiet Luxury',
    blurb: 'Walnut, travertine and cream bouclé. Low contrast, high cost.',
    category: 'living',
    surfaces: { floor: 'walnut_herringbone', wall: 'warm_chalk' },
    mood: 'golden',
    items: [
      { catalogId: 'world_rug_lattice', gx: 4, gz: 5, rot: 0, finish: 'uph_canvas_cream' },
      { catalogId: 'world_sofa_charcoal', gx: 5, gz: 3, rot: 0, finish: 'uph_boucle' },
      { catalogId: 'world_side_table_round', gx: 5, gz: 6, rot: 0, finish: 'stone_travertine' },
      { catalogId: 'world_armchair_leather', gx: 2, gz: 4, rot: 1, finish: 'uph_velvet_forest' },
      { catalogId: 'world_light_floor_shade', gx: 8, gz: 5, rot: 0, finish: 'metal_black', active: true },
      { catalogId: 'world_print_mono', gx: 5, gz: 0, rot: 0, wall: 'north', finish: 'paint_ochre' },
      { catalogId: 'world_tree_oval', gx: 1, gz: 1, rot: 0, finish: 'stone_travertine' },
    ],
  },
  {
    id: 'theme_night_owl',
    name: 'Night Owl',
    blurb: 'Charcoal loft, plum velvet and screens that stay on.',
    category: 'entertainment',
    surfaces: { floor: 'concrete', wall: 'charcoal_loft' },
    mood: 'night',
    items: [
      { catalogId: 'rug_patterned', gx: 4, gz: 5, rot: 0, finish: 'uph_weave_slate' },
      { catalogId: 'world_tv_flat', gx: 5, gz: 0, rot: 0, finish: 'metal_black', active: true },
      { catalogId: 'world_sofa_charcoal', gx: 5, gz: 5, rot: 2, finish: 'uph_velvet_plum' },
      { catalogId: 'world_coffee_table_oak', gx: 5, gz: 3, rot: 0, finish: 'wood_ebony' },
      { catalogId: 'world_speaker_floor', gx: 8, gz: 0, rot: 0, finish: 'metal_black', active: true },
      { catalogId: 'world_light_neon_rings', gx: 2, gz: 0, rot: 0, wall: 'north', finish: 'light_magenta', active: true },
      { catalogId: 'lamp_globe', gx: 11, gz: 5, rot: 0, finish: 'light_warm', active: true },
    ],
  },
  {
    id: 'theme_kitchen_social',
    name: 'Kitchen Social',
    blurb: 'An island built for company, with brass and marble to match.',
    category: 'kitchen',
    surfaces: { floor: 'terrazzo', wall: 'sage_plaster' },
    mood: 'morning',
    items: [
      { catalogId: 'world_kitchen_island_doors', gx: 5, gz: 6, rot: 0, finish: 'stone_carrara' },
      { catalogId: 'world_kitchen_breakfast_bar', gx: 2, gz: 0, rot: 0, finish: 'paint_sage' },
      { catalogId: 'world_fridge_steel', gx: 11, gz: 0, rot: 0, finish: 'metal_steel' },
      { catalogId: 'world_range_steel', gx: 9, gz: 0, rot: 0, finish: 'metal_black' },
      { catalogId: 'world_bar_stool_black', gx: 4, gz: 8, rot: 2, finish: 'uph_leather_cognac' },
      { catalogId: 'world_bar_stool_black', gx: 6, gz: 8, rot: 2, finish: 'uph_leather_cognac' },
      { catalogId: 'pendant_dome', gx: 5, gz: 6, rot: 0, finish: 'metal_brass', active: true },
      { catalogId: 'vase_set_ceramic', gx: 7, gz: 6, rot: 0, finish: 'paint_chalk' },
    ],
  },
  {
    id: 'theme_primary_suite',
    name: 'Primary Suite',
    blurb: 'A big bed, soft bedding and a mirror you can actually use.',
    category: 'bedroom',
    surfaces: { floor: 'boucle_carpet', wall: 'soft_blush' },
    mood: 'morning',
    items: [
      { catalogId: 'essentials_bed_black', gx: 8, gz: 8, rot: 3, finish: 'uph_canvas_cream' },
      { catalogId: 'essentials_nightstand_oak', gx: 11, gz: 8, rot: 3, finish: 'wood_oak' },
      { catalogId: 'essentials_dresser', gx: 12, gz: 3, rot: 3, finish: 'wood_walnut' },
      { catalogId: 'essentials_floor_mirror', gx: 2, gz: 2, rot: 1, finish: 'metal_brass' },
      { catalogId: 'world_rug_round_sand', gx: 5, gz: 6, rot: 0, finish: 'uph_linen_blush' },
      { catalogId: 'essentials_bench', gx: 8, gz: 11, rot: 0, finish: 'uph_velvet_forest' },
      { catalogId: 'world_print_pink', gx: 8, gz: 0, rot: 0, wall: 'north', finish: 'paint_terracotta' },
    ],
  },
  {
    id: 'theme_patio_evening',
    name: 'Patio Evening',
    blurb: 'Teak, rope and low amber light for the rooftop deck.',
    category: 'outdoor',
    surfaces: { floor: 'terrazzo', wall: 'slate_blue' },
    mood: 'golden',
    items: [
      { catalogId: 'world_patio_sofa', gx: 4, gz: 5, rot: 0, finish: 'uph_canvas_cream' },
      { catalogId: 'world_patio_coffee_table', gx: 4, gz: 7, rot: 0, finish: 'wood_teak' },
      { catalogId: 'world_patio_chair_lounge', gx: 2, gz: 6, rot: 1, finish: 'uph_linen_blush' },
      { catalogId: 'planter_long', gx: 8, gz: 2, rot: 0, finish: 'stone_travertine' },
      { catalogId: 'world_lamp_lantern', gx: 7, gz: 6, rot: 0, finish: 'light_warm', active: true },
      { catalogId: 'world_patio_rug', gx: 4, gz: 6, rot: 0, finish: 'uph_weave_slate' },
    ],
  },
];

export const THEME_BY_ID = new Map(CREATOR_THEMES.map((theme) => [theme.id, theme]));

/* -------------------------------------------------------------------------- */
/* Customization                                                               */
/* -------------------------------------------------------------------------- */

export const SCALE_MIN = 0.8;
export const SCALE_MAX = 1.2;
export const MAX_GROUP_ITEMS = 8;
/**
 * Property-wide and per-storey object caps. The property cap matches the limit
 * already enforced before the creator library existed, so a saved four-storey
 * room keeps saving; the per-storey cap keeps one floor renderable on a phone.
 */
export const MAX_ITEMS_PER_ROOM = 320;
export const MAX_ITEMS_PER_STOREY = 200;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Allowed finish ids for an asset. The catalog's own colour swatches remain the
 * quick palette; finishes are the material layer.
 */
export function finishOptionsFor(item) {
  if (!item) return [];
  const category = creatorCategoryFor(item);
  const subcategory = creatorSubcategoryFor(item, category);
  return finishesFor(category, subcategory);
}

export function finishIsAllowed(item, finishId) {
  if (!finishId) return false;
  return finishOptionsFor(item).some((finish) => finish.id === finishId);
}

/**
 * Sanitise creator customization for persistence. Returns a patch containing
 * only fields that were supplied and valid, or throws a `creator_error` with a
 * stable reason code the API can surface.
 *
 * The authority calls this with the catalog record so a crafted request cannot
 * store a finish the asset does not support.
 */
export function sanitizeCreatorCustomization(item, input = {}) {
  const patch = {};
  if (input.finish !== undefined && input.finish !== null && input.finish !== '') {
    const finishId = String(input.finish);
    if (!finishIsAllowed(item, finishId)) {
      const error = new Error(`finish "${finishId}" is not available for ${item?.id ?? 'this asset'}`);
      error.code = 'creator_error';
      error.reason = 'finish_not_supported';
      throw error;
    }
    patch.finish = finishId;
  }
  if (input.scale !== undefined && input.scale !== null && input.scale !== '') {
    const scale = Number(input.scale);
    if (!Number.isFinite(scale)) {
      const error = new Error('scale must be a number');
      error.code = 'creator_error';
      error.reason = 'scale_invalid';
      throw error;
    }
    patch.scale = Math.round(clamp(scale, SCALE_MIN, SCALE_MAX) * 100) / 100;
  }
  if (input.yaw !== undefined && input.yaw !== null && input.yaw !== '') {
    const yaw = Number(input.yaw);
    if (!Number.isFinite(yaw) || yaw < 0 || yaw >= 360) {
      const error = new Error('yaw must be between 0 and 359 degrees');
      error.code = 'creator_error';
      error.reason = 'yaw_invalid';
      throw error;
    }
    patch.yaw = Math.round(yaw * 10) / 10;
  }
  if (input.groupId !== undefined && input.groupId !== null && input.groupId !== '') {
    const groupId = String(input.groupId).slice(0, 40);
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(groupId)) {
      const error = new Error('groupId must be letters, numbers, dash or underscore');
      error.code = 'creator_error';
      error.reason = 'group_invalid';
      throw error;
    }
    patch.groupId = groupId;
  }
  return patch;
}

/** Grid step for the precision (snapping off) mode. */
export const PRECISION_STEP = 0.25;

/** Round a position to the active snapping step and keep it inside the room. */
export function snapPosition(value, gridSize, { snapping = true, step = 1 } = {}) {
  const size = Number.isFinite(gridSize) ? gridSize : 14;
  const activeStep = snapping ? 1 : step;
  const snapped = Math.round(value / activeStep) * activeStep;
  return clamp(snapped, 0, size);
}

/* -------------------------------------------------------------------------- */
/* Asset metadata                                                              */
/* -------------------------------------------------------------------------- */

/** Tile size is derived from the catalog footprint (1 tile = 1 m on screen). */
export function dimensionsFor(item) {
  const [w, d] = item?.size ?? [1, 1];
  const height = item?.wallHeight ?? item?.asset?.bounds?.[1] ?? null;
  return { width: w, depth: d, height };
}

/** Everything a player is told about one asset. */
export function creatorMetadataFor(item) {
  if (!item) return null;
  const category = creatorCategoryFor(item);
  const subcategory = creatorSubcategoryFor(item, category);
  const family = familyForCatalogId(item.id);
  const categoryMeta = CREATOR_CATEGORIES.find((entry) => entry.id === category);
  const subcategoryMeta = categoryMeta?.subcategories.find((entry) => entry.id === subcategory);
  const interaction = interactionFor(item);
  const dimensions = dimensionsFor(item);
  return {
    id: String(item.id),
    name: String(item.name ?? item.id),
    category,
    categoryLabel: categoryMeta?.label ?? 'Decorations',
    subcategory,
    subcategoryLabel: subcategoryMeta?.label ?? 'Objects',
    description: item.description ?? '',
    styleTags: item.styleTags ?? [],
    size: item.size ?? [1, 1],
    dimensions,
    version: item.assetVersion ?? 1,
    availability: item.availability ?? 'available',
    interaction: {
      kind: interaction.kind,
      label: interaction.label,
      verb: interaction.verb,
      supported: interaction.kind !== 'decorative' || interaction.hooks.length > 0,
      hooks: interaction.hooks,
    },
    placement: {
      layer: item.layer ?? 'floor',
      wallHeight: item.wallHeight ?? null,
      mount: item.mount ?? null,
      scope: item.placement ?? 'both',
      rules: placementRulesFor(item),
    },
    family: family
      ? {
          id: family.id,
          name: family.name,
          variants: family.variants.map((variant) => ({
            catalogId: variant.catalogId,
            label: variant.label,
            active: variant.catalogId === item.id,
          })),
        }
      : null,
    finishes: finishOptionsFor(item).map((finish) => ({
      id: finish.id,
      label: finish.label,
      hex: finish.hex,
      role: finish.role,
      sheen: finish.sheen,
    })),
    colors: item.colors ?? [],
    price: item.price ?? null,
    asset: item.asset
      ? { kit: item.asset.kit, styleGroup: item.asset.styleGroup, triangles: item.asset.triangles }
      : null,
  };
}

/* -------------------------------------------------------------------------- */
/* Search / filter                                                             */
/* -------------------------------------------------------------------------- */

export const ASSET_FILTERS = [
  { id: 'all', label: 'All assets' },
  { id: 'seating', label: 'Sittable' },
  { id: 'interactive', label: 'Interactive' },
  { id: 'decorative', label: 'Decorative' },
  { id: 'structural', label: 'Structural' },
  { id: 'signature', label: 'LoftLife Signature' },
  { id: 'imported', label: 'Imported kits' },
];

/** Normalised token list for one asset (name, tags, subcategory, family). */
export function assetTokens(item) {
  const family = familyForCatalogId(item.id);
  return [
    item.name,
    item.description,
    item.category,
    item.subcategory,
    ...(item.styleTags ?? []),
    ...(item.tags ?? []),
    ...(item.themes ?? []),
    family?.name,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

/**
 * Filter catalog records for the creator browser. Pure and shared so the
 * acceptance tests can assert the same behaviour the UI shows.
 */
export function filterCreatorAssets(
  items,
  { query = '', category = 'all', filter = 'all', collection = 'all', limit = Infinity } = {}
) {
  const needle = String(query).trim().toLowerCase();
  const out = [];
  for (const item of items) {
    if (!item) continue;
    if (item.availability === 'retired') continue;
    if (category !== 'all' && creatorCategoryFor(item) !== category) continue;
    const interaction = interactionFor(item);
    if (filter === 'seating' && interaction.kind !== 'seating' && interaction.kind !== 'sleeping') continue;
    if (filter === 'interactive' && interaction.kind === 'decorative') continue;
    if (filter === 'decorative' && interaction.kind !== 'decorative') continue;
    if (filter === 'structural' && interaction.kind !== 'structural') continue;
    if (filter === 'signature' && item.asset) continue;
    if (filter === 'imported' && !item.asset) continue;
    if (collection !== 'all' && !(item.themes ?? []).includes(collection)) continue;
    if (needle && !assetTokens(item).includes(needle)) continue;
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/** Coverage report used by the catalog screen and the acceptance test. */
export function creatorCoverage(items) {
  const byCategory = Object.fromEntries(CREATOR_CATEGORY_IDS.map((id) => [id, 0]));
  let families = 0;
  const familyIds = new Set();
  let themed = 0;
  for (const item of items) {
    if (!item || item.availability === 'retired') continue;
    byCategory[creatorCategoryFor(item)] += 1;
    const family = familyForCatalogId(item.id);
    if (family) familyIds.add(family.id);
    if ((item.themes ?? []).length) themed += 1;
  }
  families = familyIds.size;
  return { total: items.length, byCategory, families, themed };
}
