/**
 * LoftLife expanded asset catalog — the single source of truth.
 *
 * Plain ESM so it can be read by the browser bundle, the Node API (prices,
 * ownership validation), the preview renderer and the tests. Every
 * entry names a real model kind from src/game/models plus its parameters, so
 * the 3D model, its rendered preview and its shop record all come from one
 * record. Ids are permanent; changing geometry bumps `version` and marks the
 * preview for regeneration.
 */

import { priceCurrency } from '../finance.mjs';

export const PREVIEW_SIZE = 512;
export const PREVIEW_DIR = 'catalog-previews';

export const CATALOG_CATEGORIES = [
  {
    id: 'structure',
    label: 'Construction',
    subcategories: [
      { id: 'walls', label: 'Walls & Columns' },
      { id: 'floors', label: 'Floors' },
      { id: 'ceilings', label: 'Ceilings & Fixtures' },
      { id: 'stairs', label: 'Stairs & Elevation' },
      { id: 'doors', label: 'Doors & Windows' },
      { id: 'roofs', label: 'Roofs & Exterior' },
      { id: 'grounds', label: 'Grounds & Street' },
      { id: 'exterior', label: 'Exterior Modules' },
      { id: 'industrial', label: 'Industrial Modules' },
    ],
  },
  {
    id: 'living',
    label: 'Living',
    subcategories: [
      { id: 'living', label: 'Living Rooms' },
      { id: 'seating', label: 'Seating' },
      { id: 'tables', label: 'Tables' },
      { id: 'electronics', label: 'Electronics' },
      { id: 'laundry', label: 'Laundry & Storage' },
      { id: 'dining', label: 'Dining Room' },
    ],
  },
  {
    id: 'seating',
    label: 'Seating',
    subcategories: [{ id: 'seating', label: 'Seating' }],
  },
  {
    id: 'tables',
    label: 'Tables',
    subcategories: [{ id: 'tables', label: 'Tables' }],
  },
  {
    id: 'bedroom',
    label: 'Bedroom',
    subcategories: [{ id: 'bedroom', label: 'Bedroom' }],
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    subcategories: [{ id: 'kitchen', label: 'Kitchen & Dining' }],
  },
  {
    id: 'bathroom',
    label: 'Bathroom',
    subcategories: [{ id: 'bathroom', label: 'Bathroom' }],
  },
  {
    id: 'office',
    label: 'Office',
    subcategories: [
      { id: 'office', label: 'Home Office' },
      { id: 'electronics', label: 'Electronics' },
      { id: 'workspace', label: 'Workspace' },
      { id: 'study', label: 'Home Office & Study' },
    ],
  },
  {
    id: 'commercial',
    label: 'Business',
    subcategories: [
      { id: 'restaurant', label: 'Restaurant' },
      { id: 'cafe', label: 'Café' },
      { id: 'bar', label: 'Bar' },
      { id: 'retail', label: 'Retail' },
      { id: 'salon', label: 'Salon & Beauty' },
      { id: 'hotel', label: 'Hotel' },
      { id: 'workspace', label: 'Office & Studio' },
      { id: 'gym', label: 'Gym' },
      { id: 'library', label: 'Library & Gallery' },
      { id: 'medical', label: 'Medical' },
      { id: 'warehouse', label: 'Warehouse' },
      { id: 'food', label: 'Food & Table Props' },
      { id: 'industrial', label: 'Industrial' },
      { id: 'retail', label: 'Retail' },
    ],
  },
  {
    id: 'nightlife',
    label: 'Nightlife',
    subcategories: [
      { id: 'dj', label: 'DJ & Audio' },
      { id: 'lighting', label: 'Lighting & Stage' },
      { id: 'stage', label: 'Stage & Screens' },
      { id: 'club_seating', label: 'Club Seating' },
      { id: 'entry', label: 'Entry & Service' },
      { id: 'arcade', label: 'Arcade & Games' },
    ],
  },
  {
    id: 'specialty',
    label: 'Specialty Lounges',
    subcategories: [
      { id: 'hookah', label: 'Hookah Lounge' },
      { id: 'cannabis', label: 'Cannabis Lounge' },
    ],
  },
  {
    id: 'events',
    label: 'Events & Weddings',
    subcategories: [
      { id: 'wedding', label: 'Wedding' },
      { id: 'banquet', label: 'Banquet & Conference' },
      { id: 'ticketing', label: 'Ticketing & Entrance' },
      { id: 'holiday', label: 'Holiday & Seasonal' },
    ],
  },
  {
    id: 'outdoor',
    label: 'Outdoor',
    subcategories: [
      { id: 'landscaping', label: 'Landscaping' },
      { id: 'water', label: 'Pools & Water' },
      { id: 'structures', label: 'Outdoor Structures' },
      { id: 'street', label: 'Street & Public Space' },
      { id: 'water', label: 'Waterfront' },
      { id: 'props', label: 'Outdoor Props' },
      { id: 'skatepark', label: 'Skate Park' },
    ],
  },
  {
    id: 'vehicles',
    label: 'Vehicles',
    subcategories: [
      { id: 'cars', label: 'Cars' },
      { id: 'two_wheelers', label: 'Motorcycles & Bikes' },
      { id: 'commercial_vehicles', label: 'Vans & Buses' },
      { id: 'water', label: 'Boats & Watercraft' },
      { id: 'rail', label: 'Rail' },
      { id: 'parts', label: 'Parts & Debris' },
    ],
  },
  {
    id: 'decor',
    label: 'Decor',
    subcategories: [
      { id: 'rugs', label: 'Rugs' },
      { id: 'art', label: 'Art & Mirrors' },
      { id: 'lighting', label: 'Lighting' },
      { id: 'electronics', label: 'Electronics' },
      { id: 'vases', label: 'Vases & Books' },
      { id: 'curtains', label: 'Curtains' },
    ],
  },
  {
    id: 'lighting',
    label: 'Lighting',
    subcategories: [{ id: 'lighting', label: 'Indoor & Outdoor Lighting' }],
  },
  {
    id: 'plants_rugs',
    label: 'Plants & Rugs',
    subcategories: [
      { id: 'plants', label: 'Plants' },
      { id: 'rugs', label: 'Rugs' },
    ],
  },
  {
    id: 'wall',
    label: 'Wall Decor',
    subcategories: [
      { id: 'wall', label: 'Wall Pieces' },
      { id: 'art', label: 'Art & Mirrors' },
      { id: 'lighting', label: 'Neon & Lighting' },
      { id: 'electronics', label: 'Electronics' },
    ],
  },
  {
    id: 'buildings',
    label: 'Buildings',
    subcategories: [
      { id: 'residential', label: 'Homes & Apartments' },
      { id: 'commercial', label: 'Shops & Storefronts' },
      { id: 'industrial', label: 'Industrial' },
      { id: 'skyscrapers', label: 'Towers' },
      { id: 'storefronts', label: 'Storefronts' },
    ],
  },
  {
    id: 'roads',
    label: 'Roads & Streets',
    subcategories: [
      { id: 'roads', label: 'Road Tiles' },
      { id: 'street_furniture', label: 'Street Furniture' },
      { id: 'lighting', label: 'Street Lighting' },
      { id: 'bridges', label: 'Bridges' },
      { id: 'construction', label: 'Construction' },
      { id: 'rail', label: 'Rail & Transit' },
      { id: 'sidewalks', label: 'Sidewalks' },
    ],
  },
  {
    id: 'characters',
    label: 'Characters',
    subcategories: [
      { id: 'static_characters', label: 'Static Character Props' },
      { id: 'accessibility', label: 'Accessibility Props' },
    ],
  },
];

export const COLLECTIONS = [
  { id: 'modern_home', label: 'Modern Home' },
  { id: 'luxury_home', label: 'Luxury Home' },
  { id: 'industrial_loft', label: 'Industrial Loft' },
  { id: 'contemporary_apartment', label: 'Contemporary Apartment' },
  { id: 'traditional_home', label: 'Traditional Home' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'coffee_shop', label: 'Coffee Shop' },
  { id: 'sports_bar', label: 'Sports Bar' },
  { id: 'nightclub', label: 'Nightclub' },
  { id: 'hookah_lounge', label: 'Hookah Lounge' },
  { id: 'cannabis_lounge', label: 'Cannabis Lounge' },
  { id: 'concert_venue', label: 'Concert Venue' },
  { id: 'wedding_venue', label: 'Wedding Venue' },
  { id: 'corporate_office', label: 'Corporate Office' },
  { id: 'retail_store', label: 'Retail Store' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'outdoor_entertainment', label: 'Outdoor Entertainment' },
  { id: 'garden_patio', label: 'Garden & Patio' },
];

const FINISH = [
  { label: 'Chalk White', hex: '#efeae1' },
  { label: 'Warm Greige', hex: '#cfc3b2' },
  { label: 'Charcoal', hex: '#3a3d44' },
  { label: 'Clay', hex: '#b9705a' },
];
const MASONRY = [
  { label: 'Terracotta Red', hex: '#a65a44' },
  { label: 'Limewash White', hex: '#e3ddd1' },
  { label: 'Slate Grey', hex: '#6b7079' },
  { label: 'Sandstone', hex: '#c9b294' },
];
const WOOD = [
  { label: 'Natural Oak', hex: '#c89e6d' },
  { label: 'Smoked Walnut', hex: '#684730' },
  { label: 'Ash Blonde', hex: '#dfd0b8' },
  { label: 'Ebony', hex: '#2f2b28' },
];
const PAINT = [
  { label: 'Chalk White', hex: '#efeae1' },
  { label: 'Sage', hex: '#7c9a82' },
  { label: 'Terracotta', hex: '#c86b51' },
  { label: 'Midnight', hex: '#39465c' },
  { label: 'Ochre', hex: '#d49a45' },
];
const FABRIC = [
  { label: 'Oat Bouclé', hex: '#e8e1d4' },
  { label: 'Forest Velvet', hex: '#3f6b56' },
  { label: 'Cognac Leather', hex: '#a66238' },
  { label: 'Slate Weave', hex: '#4a5b6e' },
  { label: 'Blush Linen', hex: '#d7a8a6' },
];
const STONE = [
  { label: 'Carrara', hex: '#ece8e0' },
  { label: 'Basalt', hex: '#3a3d45' },
  { label: 'Travertine', hex: '#cbbba4' },
  { label: 'Terrazzo Rose', hex: '#d8b9ad' },
];
const METAL = [
  { label: 'Brushed Brass', hex: '#d4af5a' },
  { label: 'Matte Black', hex: '#262930' },
  { label: 'Brushed Steel', hex: '#b8bec7' },
  { label: 'Copper', hex: '#c77852' },
];
const NEON = [
  { label: 'Electric Green', hex: '#39ff14' },
  { label: 'Hot Pink', hex: '#ff3ea5' },
  { label: 'Cyan Pulse', hex: '#22d3ee' },
  { label: 'Amber Gold', hex: '#fbbf24' },
  { label: 'Violet Haze', hex: '#a855f7' },
];
const NATURE = [
  { label: 'Forest Green', hex: '#3f6b46' },
  { label: 'Olive', hex: '#7b8a4e' },
  { label: 'Sage', hex: '#8fae91' },
  { label: 'Autumn Amber', hex: '#b5762f' },
];
const CAR = [
  { label: 'Pearl White', hex: '#e9e7e2' },
  { label: 'Obsidian', hex: '#1d2026' },
  { label: 'Midnight Blue', hex: '#243a5e' },
  { label: 'Racing Red', hex: '#9d2f2f' },
  { label: 'Silver', hex: '#b6bcc4' },
];
const TILE = [
  { label: 'Carrara Tile', hex: '#e8e5de' },
  { label: 'Graphite Tile', hex: '#3b3f46' },
  { label: 'Sandstone Tile', hex: '#cabfa9' },
  { label: 'Blush Terrazzo', hex: '#dcc0b4' },
];
const CARPET = [
  { label: 'Warm Grey', hex: '#a9a49a' },
  { label: 'Deep Navy', hex: '#2f3c50' },
  { label: 'Oat', hex: '#d8cfbe' },
  { label: 'Forest', hex: '#455c48' },
];

const BASE = {
  availability: 'available',
  ownership: 'purchase',
  version: 1,
  placement: 'both',
  layer: 'floor',
};

let counter = 0;
function mk(entry) {
  counter += 1;
  const colors = entry.colors && entry.colors.length ? entry.colors : PAINT;
  return {
    ...BASE,
    ...entry,
    id: entry.id,
    slug: entry.id,
    colors,
    defaultColor: entry.defaultColor ?? colors[0].hex,
    price: entry.price ?? 100,
    // Authored records name the real currency; anything untagged follows the
    // shared denomination policy so no catalogue row can quote a retired unit.
    currency: entry.currency ?? priceCurrency({ price: entry.price ?? 100 }),
    previewBase: `${PREVIEW_DIR}/${entry.id}`,
    sizes: entry.sizes ?? null,
    order: counter,
  };
}

const items = [];
const add = (entry) => {
  items.push(mk(entry));
  return entry.id;
};
// Each family mapper calls add() itself, so addAll only drives the loop.
const addAll = (list, mapper) => {
  for (const entry of list) mapper(entry);
};

/* ─────────────────────────── Construction: walls ─────────────────────────── */

const WALL_FINISHES = [
  ['wall_plaster', 'Chalk Plaster Wall', 'plaster', PAINT, 120, ['modern_home', 'contemporary_apartment']],
  ['wall_brick', 'Exposed Brick Wall', 'brick', MASONRY, 140, ['industrial_loft', 'sports_bar']],
  ['wall_concrete', 'Board-Form Concrete Wall', 'concrete', FINISH, 150, ['industrial_loft', 'concert_venue']],
  ['wall_stone', 'Cut Stone Wall', 'stone', MASONRY, 190, ['traditional_home', 'luxury_home']],
  ['wall_wood_panel', 'Oak Panel Wall', 'wood', WOOD, 165, ['luxury_home', 'traditional_home']],
  ['wall_metal_clad', 'Ribbed Metal Cladding', 'metal', METAL, 155, ['industrial_loft', 'nightclub']],
  ['wall_glass', 'Glass Partition Wall', 'glass', METAL, 210, ['corporate_office', 'contemporary_apartment']],
  ['wall_decorative', 'Decorative Panel Wall', 'decorative', FINISH, 175, ['luxury_home', 'hotel']],
];
addAll(WALL_FINISHES, ([id, name, variant, colors, price, themes]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'walls',
    layer: 'floor',
    size: [3, 0.35],
    description: `Modular 3 m ${name.toLowerCase().replace(' wall', '')} section with baseboard, built to align with floors and ceilings.`,
    model: { kind: 'wall', params: { variant, width: 3, height: 2.9, thickness: 0.18 } },
    colors,
    price,
    themes,
    styles: ['modern', 'industrial', 'traditional'],
  })
);

add({
  id: 'wall_curved',
  name: 'Curved Feature Wall',
  category: 'structure',
  subcategory: 'walls',
  size: [3, 2.2],
  description: 'Curved plaster wall segment for rounded rooms, reception curves and nightclub shells.',
  model: { kind: 'curved_wall', params: { radius: 2.4, arc: 1.2, height: 2.9 } },
  colors: PAINT,
  price: 260,
  themes: ['nightclub', 'luxury_home', 'hotel'],
  styles: ['contemporary'],
});
add({
  id: 'wall_corner_outer',
  name: 'Outer Corner Wall Module',
  category: 'structure',
  subcategory: 'walls',
  size: [1.2, 1.2],
  description: 'Right-angle outer corner that joins two 3 m wall runs without a seam.',
  model: { kind: 'corner_wall', params: { arm: 1.2, height: 2.9, outer: true } },
  colors: PAINT,
  price: 145,
});
add({
  id: 'wall_corner_inner',
  name: 'Inner Corner Wall Module',
  category: 'structure',
  subcategory: 'walls',
  size: [1.2, 1.2],
  description: 'Right-angle inner corner for L-shaped rooms and alcoves.',
  model: { kind: 'corner_wall', params: { arm: 1.2, height: 2.9, outer: false } },
  colors: PAINT,
  price: 145,
});
add({
  id: 'wall_half',
  name: 'Half-Height Divider',
  category: 'structure',
  subcategory: 'walls',
  size: [2.4, 0.3],
  description: 'Waist-high wall with a stone cap: divides open-plan kitchens, lounges and offices.',
  model: { kind: 'half_wall', params: { width: 2.4, height: 1.1 } },
  colors: PAINT,
  price: 110,
});
add({
  id: 'wall_half_glass',
  name: 'Half Wall with Glass Top',
  category: 'structure',
  subcategory: 'walls',
  size: [2.4, 0.3],
  description: 'Half wall topped with a glass screen so light still travels between spaces.',
  model: { kind: 'half_wall', params: { width: 2.4, height: 1.1, glassTop: true } },
  colors: FINISH,
  price: 190,
});
add({
  id: 'partition_slatted',
  name: 'Slatted Timber Partition',
  category: 'structure',
  subcategory: 'walls',
  size: [2, 0.3],
  description: 'Open slatted screen that zones a lounge without blocking the view.',
  model: { kind: 'partition', params: { variant: 'slatted', width: 2, height: 2.2 } },
  colors: WOOD,
  price: 135,
  themes: ['restaurant', 'hookah_lounge'],
});
add({
  id: 'partition_fabric',
  name: 'Acoustic Fabric Partition',
  category: 'structure',
  subcategory: 'walls',
  size: [2, 0.3],
  description: 'Upholstered acoustic divider for studios, offices and event suites.',
  model: { kind: 'partition', params: { variant: 'panel', width: 2, height: 2.2, fabric: true } },
  colors: FABRIC,
  price: 160,
  themes: ['corporate_office'],
});
add({
  id: 'storefront_glass',
  name: 'Glass Storefront Wall',
  category: 'structure',
  subcategory: 'walls',
  size: [3.6, 0.35],
  description: 'Aluminium-mullion storefront with bulkhead and transom — the frontage of a shop or café.',
  model: { kind: 'storefront', params: { width: 3.6, height: 3 } },
  colors: METAL,
  price: 380,
  themes: ['retail_store', 'coffee_shop'],
});

const COLUMNS = [
  ['column_round', 'Round Plaster Column', 'round', PAINT, 150],
  ['column_square', 'Square Structural Column', 'square', FINISH, 150],
  ['column_fluted', 'Fluted Classical Column', 'fluted', STONE, 220],
  ['column_steel', 'Exposed Steel Column', 'steel', METAL, 180],
];
addAll(COLUMNS, ([id, name, variant, colors, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'walls',
    size: [1, 1],
    description: 'Load-bearing column that meets floors and beams at standard 3.1 m height.',
    model: { kind: 'column', params: { variant, height: 3.1 } },
    colors,
    price,
    themes: ['luxury_home', 'industrial_loft'],
  })
);

add({
  id: 'beam_steel',
  name: 'Steel I-Beam',
  category: 'structure',
  subcategory: 'walls',
  size: [3, 0.4],
  description: 'Exposed steel beam for industrial ceilings and mezzanine edges.',
  model: { kind: 'beam', params: { variant: 'steel', length: 3 } },
  colors: METAL,
  price: 130,
  themes: ['industrial_loft'],
});
add({
  id: 'beam_wood',
  name: 'Timber Ceiling Beam',
  category: 'structure',
  subcategory: 'walls',
  size: [3, 0.4],
  description: 'Solid timber beam with end caps, sized to match vaulted and rustic ceilings.',
  model: { kind: 'beam', params: { variant: 'wood', length: 3 } },
  colors: WOOD,
  price: 120,
  themes: ['traditional_home', 'garden_patio'],
});
add({
  id: 'archway',
  name: 'Arched Doorway',
  category: 'structure',
  subcategory: 'walls',
  size: [2.4, 0.4],
  description: 'Arched opening that frames a transition between rooms or a wedding aisle.',
  model: { kind: 'archway', params: { width: 2.4, height: 2.8 } },
  colors: FINISH,
  price: 240,
  themes: ['traditional_home', 'wedding_venue'],
  styles: ['traditional', 'mediterranean'],
});
add({
  id: 'trim_baseboard',
  name: 'Baseboard Run',
  category: 'structure',
  subcategory: 'walls',
  size: [2.4, 0.15],
  layer: 'wall',
  wallHeight: 0.08,
  description: 'Paintable baseboard that closes the wall-to-floor joint.',
  model: { kind: 'trim', params: { variant: 'baseboard', width: 2.4 } },
  colors: FINISH,
  price: 35,
});
add({
  id: 'trim_crown',
  name: 'Crown Molding Run',
  category: 'structure',
  subcategory: 'walls',
  size: [2.4, 0.15],
  layer: 'wall',
  wallHeight: 3.0,
  description: 'Crown molding that meets the ceiling line.',
  model: { kind: 'trim', params: { variant: 'crown', width: 2.4 } },
  colors: FINISH,
  price: 40,
  themes: ['luxury_home', 'traditional_home'],
});
add({
  id: 'trim_wainscot',
  name: 'Wainscot Panel Run',
  category: 'structure',
  subcategory: 'walls',
  size: [2.4, 0.15],
  layer: 'wall',
  wallHeight: 0.55,
  description: 'Panelled wainscot with chair rail for dining rooms, bars and libraries.',
  model: { kind: 'trim', params: { variant: 'wainscot', width: 2.4 } },
  colors: WOOD,
  price: 95,
  themes: ['sports_bar', 'traditional_home'],
});
add({
  id: 'built_in_shelving',
  name: 'Recessed Built-In Shelving',
  category: 'structure',
  subcategory: 'walls',
  size: [1.8, 0.4],
  layer: 'wall',
  wallHeight: 0.65,
  description: 'Recessed shelving bay with three shelves and dressed books.',
  model: { kind: 'built_in_shelf', params: { width: 1.8, height: 1.4 } },
  colors: WOOD,
  price: 210,
  themes: ['luxury_home', 'library'],
});

/* ─────────────────────────── Construction: floors ────────────────────────── */

const FLOORS = [
  ['floor_oak_planks', 'Oak Plank Flooring', 'hardwood', WOOD, 90],
  ['floor_walnut_planks', 'Walnut Plank Flooring', 'hardwood', WOOD, 110],
  ['floor_laminate', 'Wide-Plank Laminate', 'laminate', WOOD, 70],
  ['floor_porcelain_tile', 'Porcelain Tile Flooring', 'tile', TILE, 95],
  ['floor_marble', 'Honed Marble Flooring', 'marble', STONE, 180],
  ['floor_stone', 'Limestone Flagstone', 'stone', STONE, 140],
  ['floor_polished_concrete', 'Polished Concrete Floor', 'concrete', FINISH, 120],
  ['floor_carpet', 'Wool Carpet Flooring', 'carpet', CARPET, 85],
  ['floor_vinyl', 'Commercial Vinyl Flooring', 'vinyl', FINISH, 65],
  ['floor_patterned', 'Patterned Encaustic Tile', 'patterned', TILE, 130],
  ['floor_commercial', 'Retail Grade Flooring', 'commercial', FINISH, 100],
  ['floor_dance_led', 'LED Dance Floor', 'dance', NEON, 420],
  ['floor_deck', 'Outdoor Decking', 'hardwood', WOOD, 90],
  ['floor_paver', 'Stone Paver Patio', 'paver', STONE, 95],
  ['floor_grass', 'Lawn Grass Panel', 'grass', NATURE, 45],
];
addAll(FLOORS, ([id, name, variant, colors, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'floors',
    layer: 'rug',
    walkable: true,
    size: [4, 4],
    description: `${name} in a 4×4 m lay-in panel; edges align with adjacent panels.`,
    model: { kind: 'floor_slab', params: { variant, width: 4, depth: 4 } },
    colors,
    price,
    placement: variant === 'grass' || variant === 'paver' || variant === 'hardwood' ? 'both' : 'indoor',
    themes: [variant === 'dance' ? 'nightclub' : 'modern_home'],
    interactive: variant === 'dance',
  })
);

/* ────────────────────────── Construction: ceilings ───────────────────────── */

const CEILINGS = [
  ['ceiling_flat', 'Flat Plaster Ceiling', 'flat', FINISH, 160],
  ['ceiling_suspended', 'Suspended Acoustic Ceiling', 'suspended', FINISH, 220],
  ['ceiling_beams', 'Exposed Beam Ceiling', 'beams', WOOD, 260],
  ['ceiling_industrial', 'Industrial Service Ceiling', 'industrial', METAL, 240],
  ['ceiling_vaulted', 'Vaulted Ceiling', 'vaulted', FINISH, 320],
  ['ceiling_coffer', 'Coffered Decorative Ceiling', 'coffer', FINISH, 340],
];
addAll(CEILINGS, ([id, name, variant, colors, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'ceilings',
    size: [4, 4],
    walkable: true,
    description: `${name} panel at 3.35 m, sized to meet wall tops.`,
    model: { kind: 'ceiling', params: { variant, width: 4, depth: 4 } },
    colors,
    price,
    themes: [variant === 'beams' || variant === 'industrial' ? 'industrial_loft' : 'modern_home'],
  })
);

const CEILING_FIXTURES = [
  ['recessed_light', 'Recessed Downlight', 'downlight', 45],
  ['ceiling_panel_light', 'LED Ceiling Panel', 'panel', 90],
  ['ceiling_vent', 'HVAC Ceiling Vent', 'vent', 40],
  ['smoke_detector', 'Smoke Detector', 'detector', 25],
];
addAll(CEILING_FIXTURES, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'ceilings',
    size: [1, 1],
    walkable: true,
    mount: 'ceiling',
    interactive: variant === 'downlight' || variant === 'panel',
    description: `${name} that mounts to the ceiling grid at 3.3 m.`,
    model: { kind: 'ceiling_fixture', params: { variant } },
    colors: [{ label: 'Warm White', hex: '#fff4dc' }, { label: 'Cool White', hex: '#e8f2ff' }, { label: 'Amber', hex: '#ffd79a' }],
    price,
    themes: ['modern_home'],
  })
);

/* ────────────────────── Construction: stairs & elevation ─────────────────── */

const STAIRS = [
  ['stairs_straight', 'Straight Staircase', 'straight', WOOD, 480],
  ['stairs_spiral', 'Spiral Staircase', 'spiral', METAL, 620],
  ['stairs_curved', 'Curved Staircase', 'curved', WOOD, 580],
  ['stairs_floating', 'Floating Staircase', 'floating', WOOD, 540],
  ['stairs_modular', 'Modular Staircase', 'modular', METAL, 500],
];
addAll(STAIRS, ([id, name, variant, colors, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'stairs',
    size: [2, 4],
    description: `${name} with 12 risers at a 0.2 m step, connecting floors at 2.4 m.`,
    model: { kind: 'stairs', params: { variant, steps: 12 } },
    colors,
    price,
    themes: ['luxury_home', 'industrial_loft'],
  })
);

const RAILINGS = [
  ['railing_metal', 'Metal Balustrade', 'metal', METAL, 120],
  ['railing_glass', 'Frameless Glass Railing', 'glass', METAL, 220],
  ['railing_wood', 'Timber Railing', 'wood', WOOD, 140],
];
addAll(RAILINGS, ([id, name, variant, colors, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'stairs',
    size: [2, 0.25],
    description: `${name} at 1.05 m guarding balconies, stairs and mezzanine edges.`,
    model: { kind: 'railing', params: { variant, length: 2, height: 1.05 } },
    colors,
    price,
  })
);

add({
  id: 'platform_landing',
  name: 'Stair Landing Platform',
  category: 'structure',
  subcategory: 'stairs',
  size: [2, 2],
  description: 'Landing deck that ties a stair run to the next floor level.',
  model: { kind: 'platform', params: { variant: 'landing', width: 2, depth: 2, height: 0.45 } },
  colors: WOOD,
  price: 180,
});
add({
  id: 'balcony_deck',
  name: 'Balcony Deck',
  category: 'structure',
  subcategory: 'stairs',
  size: [3, 1.6],
  description: 'Cantilevered balcony deck with steel edge and a railing post line.',
  model: { kind: 'platform', params: { variant: 'balcony', width: 3, depth: 1.6, height: 0.35 } },
  colors: WOOD,
  price: 320,
  themes: ['luxury_home'],
});
add({
  id: 'mezzanine_deck',
  name: 'Mezzanine Deck',
  category: 'structure',
  subcategory: 'stairs',
  size: [4, 3],
  description: 'Upper mezzanine floor with guard rail — the second level of a loft or club.',
  model: { kind: 'platform', params: { variant: 'mezzanine', width: 4, depth: 3, height: 2.6 } },
  colors: WOOD,
  price: 560,
  themes: ['industrial_loft', 'nightclub'],
});
add({
  id: 'elevator_cab',
  name: 'Elevator Cab',
  category: 'structure',
  subcategory: 'stairs',
  size: [1.6, 1.6],
  description: 'Brushed-metal elevator cab with sliding doors and a call plate.',
  model: { kind: 'elevator', params: { width: 1.5, depth: 1.4 } },
  colors: METAL,
  price: 720,
  themes: ['hotel', 'corporate_office'],
});
add({
  id: 'escalator_run',
  name: 'Escalator Run',
  category: 'structure',
  subcategory: 'stairs',
  size: [2, 5],
  description: 'Inclined escalator with glass balustrades, serving two commercial levels.',
  model: { kind: 'escalator', params: { run: 4.4 } },
  colors: METAL,
  price: 950,
  themes: ['retail_store', 'hotel'],
});

/* ───────────────────── Construction: doors & windows ─────────────────────── */

const DOORS = [
  ['door_single', 'Interior Single Door', 'single', PAINT, 160, 1],
  ['door_double', 'Double Entry Doors', 'double', PAINT, 260, 1.8],
  ['door_sliding', 'Sliding Door', 'sliding', WOOD, 240, 1.6],
  ['door_glass', 'Glass Door', 'glass', METAL, 220, 1],
  ['door_automatic', 'Automatic Commercial Door', 'automatic', METAL, 420, 1.8],
  ['door_garage', 'Sectional Garage Door', 'garage', FINISH, 380, 3],
];
addAll(DOORS, ([id, name, variant, colors, price, width]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'doors',
    layer: 'wall',
    wallHeight: 1.2,
    size: [width, 0.5],
    description: `${name} with frame, sized to fit a standard wall opening.`,
    model: { kind: 'door', params: { variant, width } },
    colors,
    price,
    placement: variant === 'garage' ? 'outdoor' : 'both',
    themes: ['modern_home', variant === 'automatic' ? 'retail_store' : 'contemporary_apartment'],
    styles: ['modern', 'traditional'],
  })
);

const WINDOWS = [
  ['window_standard', 'Standard Window', 'standard', 1.5, 1.3, 150],
  ['window_bay', 'Bay Window', 'bay', 2.2, 1.5, 320],
  ['window_arched', 'Arched Window', 'arched', 1.5, 1.5, 280],
  ['window_floor_ceiling', 'Floor-to-Ceiling Window', 'floor_to_ceiling', 2.4, 2.6, 380],
  ['window_storefront', 'Storefront Display Window', 'storefront', 3, 1.8, 420],
];
addAll(WINDOWS, ([id, name, variant, width, height, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'doors',
    layer: 'wall',
    wallHeight: 1.4,
    size: [width, 0.4],
    description: `${name} with glazing, frame and sill; fits its wall section.`,
    model: { kind: 'window', params: { variant, width, height } },
    colors: METAL,
    price,
    themes: ['modern_home', 'contemporary_apartment'],
  })
);

add({
  id: 'blinds_venetian',
  name: 'Venetian Blinds',
  category: 'structure',
  subcategory: 'doors',
  layer: 'wall',
  wallHeight: 2.1,
  size: [1.8, 0.2],
  description: 'Aluminium venetian blinds with tiltable slats and a headrail.',
  model: { kind: 'blinds', params: { variant: 'blinds', width: 1.8, height: 1.6 } },
  colors: FINISH,
  price: 90,
});
add({
  id: 'blinds_blackout',
  name: 'Blackout Roller Blind',
  category: 'structure',
  subcategory: 'doors',
  layer: 'wall',
  wallHeight: 2.1,
  size: [1.8, 0.2],
  description: 'Dense roller blind for bedrooms, home cinemas and hotel rooms.',
  model: { kind: 'blinds', params: { variant: 'roller', width: 1.8, height: 1.8 } },
  colors: FABRIC,
  price: 80,
});

/* ───────────────────── Construction: roofs & exterior ────────────────────── */

add({
  id: 'roof_flat',
  name: 'Flat Roof with Parapet',
  category: 'structure',
  subcategory: 'roofs',
  size: [4, 4],
  description: 'Flat roof slab with parapet wall and rooftop units.',
  model: { kind: 'roof', params: { variant: 'flat', width: 4, depth: 4 } },
  colors: FINISH,
  price: 480,
  placement: 'outdoor',
});
add({
  id: 'roof_pitched',
  name: 'Pitched Shingle Roof',
  category: 'structure',
  subcategory: 'roofs',
  size: [4, 4],
  description: 'Two-slope pitched roof with ridge cap and gable ends.',
  model: { kind: 'roof', params: { variant: 'pitched', width: 4, depth: 4 } },
  colors: MASONRY,
  price: 520,
  placement: 'outdoor',
});
add({
  id: 'rooftop_deck',
  name: 'Rooftop Terrace Deck',
  category: 'structure',
  subcategory: 'roofs',
  size: [4, 4],
  description: 'Rooftop deck boards with a steel guard rail and planter shelf.',
  model: { kind: 'roof', params: { variant: 'deck', width: 4, depth: 4 } },
  colors: WOOD,
  price: 420,
  placement: 'outdoor',
  themes: ['outdoor_entertainment'],
});

const FENCES = [
  ['fence_wood', 'Timber Picket Fence', 'wood', WOOD, 110],
  ['fence_metal', 'Metal Garden Fence', 'metal', METAL, 150],
  ['fence_hedge', 'Clipped Hedge Screen', 'hedge', NATURE, 120],
];
addAll(FENCES, ([id, name, variant, colors, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'roofs',
    size: [2.4, 0.4],
    description: `${name} section, 1.2 m tall with posts and rails.`,
    model: { kind: 'fence', params: { variant, length: 2.4, height: 1.2 } },
    colors,
    price,
    placement: 'outdoor',
    themes: ['garden_patio'],
  })
);

add({
  id: 'gate_garden',
  name: 'Garden Gate',
  category: 'structure',
  subcategory: 'roofs',
  size: [1.6, 0.2],
  description: 'Double-leaf garden gate with hinges, latch and posts.',
  model: { kind: 'gate', params: { width: 1.6 } },
  colors: WOOD,
  price: 160,
  placement: 'outdoor',
});
add({
  id: 'porch_sheltered',
  name: 'Sheltered Front Porch',
  category: 'structure',
  subcategory: 'roofs',
  size: [3, 2],
  description: 'Timber porch with deck boards, columns and a protective canopy.',
  model: { kind: 'porch', params: { variant: 'porch', width: 3, depth: 2 } },
  colors: WOOD,
  price: 380,
  placement: 'outdoor',
  themes: ['traditional_home', 'garden_patio'],
});
add({
  id: 'patio_stone',
  name: 'Stone Patio',
  category: 'structure',
  subcategory: 'roofs',
  size: [3, 2],
  layer: 'rug',
  walkable: true,
  description: 'Stone-flag patio surface for gardens and restaurant terraces.',
  model: { kind: 'porch', params: { variant: 'patio', width: 3, depth: 2 } },
  colors: STONE,
  price: 150,
  placement: 'outdoor',
  themes: ['garden_patio', 'outdoor_entertainment'],
});
add({
  id: 'deck_elevated',
  name: 'Elevated Timber Deck',
  category: 'structure',
  subcategory: 'roofs',
  size: [3, 2],
  apiOnly: false,
  description: 'Raised deck with fascia boards and a toe rail.',
  model: { kind: 'porch', params: { variant: 'deck', width: 3, depth: 2 } },
  colors: WOOD,
  price: 280,
  placement: 'outdoor',
});

/* ─────────────────────────── Grounds & street ───────────────────────────── */

const GROUNDS = [
  ['driveway_concrete', 'Concrete Driveway', 'driveway', FINISH, 90, 4, 4],
  ['sidewalk_pavers', 'Paved Sidewalk', 'sidewalk', STONE, 70, 4, 2],
  ['road_asphalt', 'Two-Lane Road', 'road', FINISH, 110, 4, 4],
  ['curb_stone', 'Stone Curb', 'curb', STONE, 45, 4, 0.5],
  ['parking_bays', 'Marked Parking Bays', 'parking', FINISH, 100, 4, 4],
];
addAll(GROUNDS, ([id, name, variant, colors, price, width, depth]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'grounds',
    layer: 'rug',
    walkable: true,
    size: [width, depth],
    description: `${name} lay-in section for streets, lots and public space.`,
    model: { kind: 'ground', params: { variant, width, depth } },
    colors,
    price,
    placement: 'outdoor',
    themes: ['outdoor_entertainment'],
  })
);

const STREET = [
  ['streetlight_lamp', 'City Streetlight', 'streetlight', 180],
  ['traffic_light', 'Traffic Signal', 'traffic_light', 260],
  ['street_sign', 'Street Name Sign', 'street_sign', 90],
  ['bus_stop_shelter', 'Bus Stop Shelter', 'bus_stop', 420],
];
addAll(STREET, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'structure',
    subcategory: 'grounds',
    size: variant === 'bus_stop' ? [3.4, 1.8] : [1, 1],
    description: `${name} for public streets and venue entrances.`,
    model: { kind: 'street_furniture', params: { variant } },
    colors: METAL,
    price,
    placement: 'outdoor',
    interactive: variant === 'streetlight',
    themes: ['outdoor_entertainment'],
  })
);

/* ───────────────────────── Residential additions ───────────────────────── */

add({
  id: 'kitchen_sink',
  name: 'Undermount Kitchen Sink',
  category: 'kitchen',
  subcategory: 'kitchen',
  size: [1, 1],
  description: 'Stainless undermount sink with gooseneck tap and cabinet base.',
  model: { kind: 'kitchen_detail', params: { variant: 'sink' } },
  colors: STONE,
  price: 180,
  interactive: true,
});
add({
  id: 'range_hood',
  name: 'Canopy Range Hood',
  category: 'kitchen',
  subcategory: 'kitchen',
  size: [1, 1],
  description: 'Stainless canopy hood with baffle filters and task light.',
  model: { kind: 'kitchen_detail', params: { variant: 'hood' } },
  colors: METAL,
  price: 260,
  interactive: true,
});
add({
  id: 'dishwasher',
  name: 'Integrated Dishwasher',
  category: 'kitchen',
  subcategory: 'kitchen',
  size: [1, 1],
  description: 'Panel-ready dishwasher with a status light.',
  model: { kind: 'kitchen_detail', params: { variant: 'dishwasher' } },
  colors: METAL,
  price: 300,
  interactive: true,
});
add({
  id: 'espresso_machine',
  name: 'Espresso Machine',
  category: 'commercial',
  subcategory: 'cafe',
  size: [1, 1],
  description: 'Two-group espresso machine with portafilter and cup rail.',
  model: { kind: 'kitchen_detail', params: { variant: 'coffee_machine' } },
  colors: METAL,
  price: 340,
  interactive: true,
  themes: ['coffee_shop'],
});
add({
  id: 'toilet_modern',
  name: 'Modern Toilet',
  category: 'bathroom',
  subcategory: 'bathroom',
  size: [1, 1],
  description: 'Wall-hung toilet with soft-close seat and flush plate.',
  model: { kind: 'bathroom_fixture', params: { variant: 'toilet' } },
  colors: STONE,
  price: 220,
});
add({
  id: 'pedestal_sink',
  name: 'Pedestal Bathroom Sink',
  category: 'bathroom',
  subcategory: 'bathroom',
  size: [1, 1],
  description: 'Pedestal basin with mixer tap for bathrooms and powder rooms.',
  model: { kind: 'bathroom_fixture', params: { variant: 'sink' } },
  colors: STONE,
  price: 150,
});
add({
  id: 'towel_rack',
  name: 'Heated Towel Rack',
  category: 'bathroom',
  subcategory: 'bathroom',
  layer: 'wall',
  wallHeight: 1.3,
  size: [1, 0.2],
  description: 'Wall-mounted towel rack with folded towels.',
  model: { kind: 'bathroom_fixture', params: { variant: 'towel_rack' } },
  colors: METAL,
  price: 90,
});
add({
  id: 'walk_in_closet',
  name: 'Walk-In Closet System',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [2, 1],
  description: 'Open closet with hanging rail, folded stacks and shoe shelves.',
  model: { kind: 'closet', params: { width: 2.2 } },
  colors: WOOD,
  price: 420,
  interactive: true,
  themes: ['luxury_home'],
});
add({
  id: 'washer',
  name: 'Front-Load Washer',
  category: 'living',
  subcategory: 'laundry',
  size: [1, 1],
  description: 'Front-load washing machine with a chrome door and control panel.',
  model: { kind: 'laundry', params: { variant: 'washer' } },
  colors: METAL,
  price: 280,
  interactive: true,
});
add({
  id: 'dryer',
  name: 'Front-Load Dryer',
  category: 'living',
  subcategory: 'laundry',
  size: [1, 1],
  description: 'Matching front-load dryer for laundry rooms.',
  model: { kind: 'laundry', params: { variant: 'dryer' } },
  colors: FINISH,
  price: 270,
  interactive: true,
});
add({
  id: 'printer_office',
  name: 'Office Laser Printer',
  category: 'office',
  subcategory: 'workspace',
  size: [1, 1],
  description: 'Floor-standing laser printer with output tray and status screen.',
  model: { kind: 'office_machine', params: { variant: 'printer' } },
  colors: FINISH,
  price: 240,
  interactive: true,
  themes: ['corporate_office'],
});
add({
  id: 'gaming_pc',
  name: 'Gaming PC Tower',
  category: 'office',
  subcategory: 'workspace',
  size: [1, 1],
  description: 'Glass-panel gaming tower with lit fans and a display strip.',
  model: { kind: 'office_machine', params: { variant: 'pc' } },
  colors: NEON,
  price: 320,
  interactive: true,
});
add({
  id: 'games_console',
  name: 'Game Console Set',
  category: 'living',
  subcategory: 'living',
  size: [1, 1],
  description: 'Console with two controllers and a charging dock.',
  model: { kind: 'office_machine', params: { variant: 'console' } },
  colors: [{ label: 'Chalk', hex: '#efeae1' }, { label: 'Graphite', hex: '#2d3036' }, { label: 'Electric Green', hex: '#39ff14' }],
  price: 220,
  interactive: true,
});

/* ─────────────────────────── Commercial: restaurant ─────────────────────── */

add({
  id: 'restaurant_table',
  name: 'Restaurant Dining Table',
  category: 'commercial',
  subcategory: 'restaurant',
  size: [2, 1],
  description: 'Two-top restaurant table with stone top and sturdy legs.',
  model: { kind: 'dining_table', params: { variant: 'restaurant', width: 1.4, depth: 0.9 } },
  colors: WOOD,
  price: 240,
  sittable: true,
  seatOffset: [0, 0.46, 0.55],
  seatApproach: [0, 1.2],
  themes: ['restaurant'],
});
add({
  id: 'restaurant_booth',
  name: 'Restaurant Booth',
  category: 'commercial',
  subcategory: 'restaurant',
  size: [2, 1],
  description: 'Padded booth bench with a high back and stitched cushions.',
  model: { kind: 'booth_seating', params: { variant: 'restaurant', width: 2.2, depth: 0.8 } },
  colors: FABRIC,
  price: 380,
  sittable: true,
  seatOffset: [0, 0.46, 0],
  seatApproach: [0, 1.1],
  themes: ['restaurant', 'sports_bar'],
});
add({
  id: 'host_station',
  name: 'Host Station',
  category: 'commercial',
  subcategory: 'restaurant',
  size: [1, 1],
  description: 'Compact host stand with a menu ledge and reservation tablet.',
  model: { kind: 'counter', params: { variant: 'host', width: 1, depth: 0.55 } },
  colors: WOOD,
  price: 260,
});
add({
  id: 'prep_counter',
  name: 'Stainless Prep Counter',
  category: 'commercial',
  subcategory: 'restaurant',
  size: [2, 1],
  description: 'Commercial prep counter with a raised shelf and cutting board.',
  model: { kind: 'counter', params: { variant: 'prep', width: 2, depth: 0.7 } },
  colors: METAL,
  price: 320,
});
const FRIDGES = [
  ['fridge_display', 'Refrigerated Display Case', 'display', 1.4, 420],
  ['fridge_reach_in', 'Reach-In Commercial Fridge', 'reach_in', 1.8, 520],
  ['freezer_chest', 'Commercial Chest Freezer', 'freezer', 1.2, 460],
];
addAll(FRIDGES, ([id, name, variant, width, price]) =>
  add({
    id,
    name,
    category: 'commercial',
    subcategory: 'restaurant',
    size: [width, 0.8],
    description: `${name} with lit shelves and stainless body.`,
    model: { kind: 'commercial_fridge', params: { variant, width } },
    colors: METAL,
    price,
    interactive: true,
  })
);
const COOKING = [
  ['grill_station', 'Commercial Grill Station', 'grill', 620],
  ['pizza_oven', 'Stone Pizza Oven', 'pizza', 720],
  ['commercial_oven', 'Commercial Range Oven', 'oven', 580],
  ['commercial_hood', 'Commercial Extraction Hood', 'hood', 460],
];
addAll(COOKING, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'commercial',
    subcategory: 'restaurant',
    size: [2, 1],
    description: `${name} built for restaurant kitchens.`,
    model: { kind: 'cooking_line', params: { variant } },
    colors: METAL,
    price,
    interactive: true,
    themes: ['restaurant'],
  })
);
add({
  id: 'menu_board',
  name: 'Menu Display Stand',
  category: 'commercial',
  subcategory: 'restaurant',
  size: [1, 1],
  description: 'Table menu stand with a printed card and weighted base.',
  model: { kind: 'dining_table', params: { variant: 'menu', width: 0.8, depth: 0.5 } },
  colors: WOOD,
  price: 70,
});
add({
  id: 'buffet_table',
  name: 'Buffet Service Table',
  category: 'events',
  subcategory: 'banquet',
  size: [3, 1],
  description: 'Long buffet table with chafing dishes and a stone top.',
  model: { kind: 'counter', params: { variant: 'buffet', width: 2.8, depth: 0.8 } },
  colors: WOOD,
  price: 520,
  themes: ['wedding_venue', 'hotel'],
});
add({
  id: 'pastry_display',
  name: 'Pastry Display Case',
  category: 'commercial',
  subcategory: 'cafe',
  size: [1, 1],
  description: 'Glass pastry case on a timber plinth with warm lighting.',
  model: { kind: 'display_case', params: { variant: 'pastry', width: 1.2 } },
  colors: WOOD,
  price: 380,
  themes: ['coffee_shop'],
});

/* ───────────────────────────── Commercial: bar ──────────────────────────── */

add({
  id: 'bar_counter',
  name: 'Modular Bar Counter',
  category: 'commercial',
  subcategory: 'bar',
  size: [3, 1],
  description: 'Bar counter with stone top, panelled front, foot rail and beer taps.',
  model: { kind: 'counter', params: { variant: 'bar', width: 3, depth: 0.65 } },
  colors: WOOD,
  price: 620,
  themes: ['sports_bar', 'nightclub'],
});
add({
  id: 'back_bar_shelving',
  name: 'Back-Bar Bottle Shelving',
  category: 'commercial',
  subcategory: 'bar',
  size: [2, 1],
  description: 'Back-bar unit with four lit shelves of bottles and glassware.',
  model: { kind: 'shelving_unit', params: { variant: 'back_bar', width: 1.8, height: 2.1 } },
  colors: WOOD,
  price: 460,
  interactive: true,
  themes: ['sports_bar', 'nightclub'],
});
add({
  id: 'bottle_display',
  name: 'Bottle Display Cabinet',
  category: 'commercial',
  subcategory: 'bar',
  size: [1, 1],
  description: 'Locked display cabinet for premium bottles, lit from below.',
  model: { kind: 'display_case', params: { variant: 'bottle', width: 1.4 } },
  colors: WOOD,
  price: 420,
  interactive: true,
});
add({
  id: 'high_top_table',
  name: 'High-Top Cocktail Table',
  category: 'commercial',
  subcategory: 'bar',
  size: [1, 1],
  description: 'Bar-height cocktail table with a stone top and weighted base.',
  model: { kind: 'dining_table', params: { variant: 'cocktail', width: 0.8, depth: 0.8 } },
  colors: STONE,
  price: 190,
});
add({
  id: 'glassware_set',
  name: 'Glassware & Bottle Set',
  category: 'commercial',
  subcategory: 'bar',
  size: [1, 1],
  description: 'Tray of bar glasses and a bottle for table service.',
  model: { kind: 'bar_glassware', params: {} },
  colors: [{ label: 'Clear Glass', hex: '#dfeef3' }, { label: 'Smoked Glass', hex: '#8fa0a8' }, { label: 'Amber Glass', hex: '#c98b45' }],
  price: 80,
});
add({
  id: 'bottle_service_table',
  name: 'Bottle Service Table',
  category: 'commercial',
  subcategory: 'bar',
  size: [1, 1],
  description: 'VIP bottle-service table with ice bucket, bottle and sparkler.',
  model: { kind: 'dining_table', params: { variant: 'bottle', width: 0.8, depth: 0.8 } },
  colors: STONE,
  price: 320,
  interactive: true,
  themes: ['nightclub'],
});
add({
  id: 'bar_menu_stand',
  name: 'Bar Menu Stand',
  category: 'commercial',
  subcategory: 'bar',
  size: [1, 1],
  description: 'Freestanding drinks menu for bar tops and host stands.',
  model: { kind: 'dining_table', params: { variant: 'menu', width: 0.7, depth: 0.45 } },
  colors: PAINT,
  price: 65,
});

/* ──────────────────────────── Commercial: retail ────────────────────────── */

add({
  id: 'clothing_rack',
  name: 'Clothing Display Rack',
  category: 'commercial',
  subcategory: 'retail',
  size: [2, 1],
  description: 'Retail clothing rack with hanging garments and a shoe shelf.',
  model: { kind: 'shelving_unit', params: { variant: 'retail', width: 1.8, height: 1.9 } },
  colors: METAL,
  price: 320,
  themes: ['retail_store'],
});
add({
  id: 'retail_display_shelf',
  name: 'Retail Display Shelf',
  category: 'commercial',
  subcategory: 'retail',
  size: [1, 1],
  description: 'Stepped display shelf stocked with packaged goods.',
  model: { kind: 'shelving_unit', params: { variant: 'display', width: 1.4, height: 1.8 } },
  colors: WOOD,
  price: 280,
  themes: ['retail_store'],
});
add({
  id: 'checkout_counter',
  name: 'Checkout Counter',
  category: 'commercial',
  subcategory: 'retail',
  size: [2, 1],
  description: 'Point-of-sale counter with card terminal and receipt stand.',
  model: { kind: 'counter', params: { variant: 'checkout', width: 1.8, depth: 0.7 } },
  colors: WOOD,
  price: 380,
  interactive: true,
  themes: ['retail_store'],
});
add({
  id: 'mannequin_display',
  name: 'Full-Body Mannequin',
  category: 'commercial',
  subcategory: 'retail',
  size: [1, 1],
  description: 'Dressable mannequin on a weighted stand for window displays.',
  model: { kind: 'mannequin', params: {} },
  colors: [{ label: 'Ivory', hex: '#f0ebe1' }, { label: 'Matte Black', hex: '#2c2f35' }, { label: 'Blush', hex: '#dcb9b2' }],
  price: 240,
  themes: ['retail_store'],
});
add({
  id: 'shoe_display',
  name: 'Shoe Display Stand',
  category: 'commercial',
  subcategory: 'retail',
  size: [1, 1],
  description: 'Three-tier shoe stand with paired trainers.',
  model: { kind: 'shoe_display', params: {} },
  colors: WOOD,
  price: 220,
  themes: ['retail_store'],
});
add({
  id: 'fitting_room',
  name: 'Fitting Room',
  category: 'commercial',
  subcategory: 'retail',
  size: [1.4, 1.4],
  description: 'Fitting cubicle with curtain rail, drape and hooks.',
  model: { kind: 'fitting_room', params: { width: 1.4, depth: 1.4 } },
  colors: FABRIC,
  price: 360,
  themes: ['retail_store'],
});
add({
  id: 'store_sign',
  name: 'Storefront Neon Sign',
  category: 'commercial',
  subcategory: 'retail',
  size: [1.6, 0.4],
  layer: 'wall',
  wallHeight: 2.3,
  description: 'Illuminated shop sign with a shaped neon wordmark.',
  model: { kind: 'neon_sign', params: { shape: 'word', width: 1.4 } },
  colors: NEON,
  price: 260,
  interactive: true,
  themes: ['retail_store', 'coffee_shop'],
});

/* ───────────────────────── Commercial: salon & hotel ────────────────────── */

add({
  id: 'salon_station',
  name: 'Salon Styling Station',
  category: 'commercial',
  subcategory: 'salon',
  size: [2, 1],
  description: 'Styling station with mirror, bulb lighting, tools and dryer.',
  model: { kind: 'salon_station', params: {} },
  colors: WOOD,
  price: 460,
  interactive: true,
});
add({
  id: 'salon_chair',
  name: 'Salon Styling Chair',
  category: 'commercial',
  subcategory: 'salon',
  size: [1, 1],
  description: 'Hydraulic styling chair with a padded back and footrest.',
  model: { kind: 'salon_chair', params: {} },
  colors: FABRIC,
  price: 260,
  sittable: true,
  seatOffset: [0, 0.6, 0],
  seatApproach: [0, 1],
});
add({
  id: 'reception_counter',
  name: 'Reception Counter',
  category: 'commercial',
  subcategory: 'hotel',
  size: [2, 1],
  description: 'Guest reception counter with a lit logo panel and terminal.',
  model: { kind: 'counter', params: { variant: 'reception', width: 2, depth: 0.65 } },
  colors: WOOD,
  price: 520,
  interactive: true,
  themes: ['hotel', 'corporate_office', 'salon'],
});
add({
  id: 'hotel_reception',
  name: 'Hotel Front Desk',
  category: 'commercial',
  subcategory: 'hotel',
  size: [3, 1],
  description: 'Long hotel front desk with key-card terminal and bell.',
  model: { kind: 'counter', params: { variant: 'hotel', width: 2.8, depth: 0.7 } },
  colors: STONE,
  price: 720,
  interactive: true,
  themes: ['hotel'],
});
add({
  id: 'luggage_cart',
  name: 'Hotel Luggage Cart',
  category: 'commercial',
  subcategory: 'hotel',
  size: [1, 1],
  description: 'Brass luggage trolley stacked with cases.',
  model: { kind: 'luggage_cart', params: {} },
  colors: [{ label: 'Brass', hex: '#c9a65a' }, { label: 'Steel', hex: '#b8bec7' }, { label: 'Black', hex: '#262930' }],
  price: 280,
  themes: ['hotel'],
});
add({
  id: 'waiting_sofa',
  name: 'Waiting Area Sofa',
  category: 'commercial',
  subcategory: 'hotel',
  size: [2, 1],
  description: 'Compact waiting sofa with a side ledge for forms.',
  model: { kind: 'wait_area', params: { width: 1.8 } },
  colors: FABRIC,
  price: 300,
  sittable: true,
  seatOffset: [0, 0.48, 0],
  seatApproach: [0, 1.2],
});

/* ──────────────────── Commercial: office, gym, library ──────────────────── */

add({
  id: 'conference_table',
  name: 'Conference Table',
  category: 'commercial',
  subcategory: 'workspace',
  size: [3, 1],
  description: 'Boardroom table with laptops, screens and cable ports.',
  model: { kind: 'dining_table', params: { variant: 'conference', width: 2.8, depth: 1.1 } },
  colors: WOOD,
  price: 640,
  themes: ['corporate_office'],
});
add({
  id: 'presentation_podium',
  name: 'Presentation Podium',
  category: 'events',
  subcategory: 'banquet',
  size: [1, 1],
  description: 'Curved podium with microphone and presentation light.',
  model: { kind: 'podium', params: {} },
  colors: WOOD,
  price: 300,
  interactive: true,
  themes: ['corporate_office', 'wedding_venue'],
});
add({
  id: 'gym_rack',
  name: 'Power Rack',
  category: 'commercial',
  subcategory: 'gym',
  size: [1, 1],
  description: 'Steel power rack with barbell, plates and pull-up bar.',
  model: { kind: 'gym_equipment', params: { variant: 'rack' } },
  colors: METAL,
  price: 560,
});
add({
  id: 'gym_treadmill',
  name: 'Commercial Treadmill',
  category: 'commercial',
  subcategory: 'gym',
  size: [1, 1],
  description: 'Treadmill with running belt, console and handrails.',
  model: { kind: 'gym_equipment', params: { variant: 'treadmill' } },
  colors: METAL,
  price: 720,
  interactive: true,
});
add({
  id: 'gym_bench',
  name: 'Weight Bench',
  category: 'commercial',
  subcategory: 'gym',
  size: [1, 1],
  description: 'Flat weight bench with barbell and plate pair.',
  model: { kind: 'gym_equipment', params: { variant: 'bench' } },
  colors: FABRIC,
  price: 300,
});
add({
  id: 'library_shelving',
  name: 'Library Shelving',
  category: 'commercial',
  subcategory: 'library',
  size: [2, 1],
  description: 'Tall bookcase packed with colour-coded books.',
  model: { kind: 'shelving_unit', params: { variant: 'library', width: 1.8, height: 2.4 } },
  colors: WOOD,
  price: 380,
  themes: ['library'],
});
add({
  id: 'art_plinth',
  name: 'Gallery Art Plinth',
  category: 'commercial',
  subcategory: 'library',
  size: [1, 1],
  description: 'Museum plinth with a bronze abstract on top.',
  model: { kind: 'art_plinth', params: { variant: 'sculpture' } },
  colors: STONE,
  price: 200,
  themes: ['library'],
});
add({
  id: 'medical_bed',
  name: 'Examination Bed',
  category: 'commercial',
  subcategory: 'medical',
  size: [1, 2],
  description: 'Adjustable examination bed with paper roll and steel frame.',
  model: { kind: 'medical_bed', params: {} },
  colors: STONE,
  price: 520,
  themes: ['medical'],
});
add({
  id: 'warehouse_shelving',
  name: 'Warehouse Pallet Shelving',
  category: 'commercial',
  subcategory: 'warehouse',
  size: [2, 1],
  description: 'Heavy-duty pallet racking loaded with cartons.',
  model: { kind: 'shelving_unit', params: { variant: 'warehouse', width: 2.4, height: 2.6 } },
  colors: METAL,
  price: 420,
  themes: ['warehouse'],
});

/* ────────────────────────────── Nightlife: DJ ───────────────────────────── */

add({
  id: 'dj_booth',
  name: 'Club DJ Booth',
  category: 'nightlife',
  subcategory: 'dj',
  size: [3, 1],
  description: 'Lit DJ booth with LED front, monitor screen and cable tidy.',
  model: { kind: 'dj_booth', params: { variant: 'booth', width: 2.6 } },
  colors: NEON,
  price: 760,
  interactive: true,
  themes: ['nightclub', 'concert_venue'],
});
add({
  id: 'dj_deck',
  name: 'DJ Deck & Mixer',
  category: 'nightlife',
  subcategory: 'dj',
  size: [2, 1],
  description: 'Two turntables, a four-channel mixer and headphone hooks on a road case.',
  model: { kind: 'dj_booth', params: { variant: 'deck', width: 1.8 } },
  colors: NEON,
  price: 620,
  interactive: true,
  themes: ['nightclub'],
});
add({
  id: 'speaker_stack',
  name: 'Line Array Speaker Stack',
  category: 'nightlife',
  subcategory: 'dj',
  size: [1, 1],
  description: 'Stacked PA cabinets with drivers and a top box.',
  model: { kind: 'speaker', params: { variant: 'stack' } },
  colors: METAL,
  price: 480,
  interactive: true,
  themes: ['concert_venue', 'nightclub'],
});
add({
  id: 'subwoofer',
  name: 'Club Subwoofer',
  category: 'nightlife',
  subcategory: 'dj',
  size: [1, 1],
  description: 'Floor sub with a large driver and steel grille.',
  model: { kind: 'speaker', params: { variant: 'sub' } },
  colors: METAL,
  price: 380,
  interactive: true,
});
add({
  id: 'monitor_speaker',
  name: 'Stage Monitor Wedge',
  category: 'nightlife',
  subcategory: 'dj',
  size: [1, 1],
  description: 'Angled stage monitor for performers.',
  model: { kind: 'speaker', params: { variant: 'monitor' } },
  colors: METAL,
  price: 260,
});
add({
  id: 'microphone_stand',
  name: 'Microphone & Stand',
  category: 'nightlife',
  subcategory: 'dj',
  size: [1, 1],
  description: 'Tripod boom stand with a dynamic microphone.',
  model: { kind: 'mic_stand', params: { height: 1.55 } },
  colors: METAL,
  price: 110,
  themes: ['concert_venue'],
});
add({
  id: 'dance_floor_led',
  name: 'LED Club Dance Floor',
  category: 'nightlife',
  subcategory: 'dj',
  size: [4, 4],
  layer: 'rug',
  walkable: true,
  description: 'Twelve-tile illuminated dance floor in a 4×4 m section.',
  model: { kind: 'floor_slab', params: { variant: 'dance', width: 4, depth: 4 } },
  colors: NEON,
  price: 880,
  interactive: true,
  themes: ['nightclub', 'concert_venue'],
});

/* ────────────────────────── Nightlife: lighting & stage ─────────────────── */

const STAGE_LIGHTS = [
  ['moving_head_light', 'Moving-Head Light', 'moving_head', 320],
  ['stage_spotlight', 'Stage Spotlight', 'spotlight', 240],
  ['led_light_bar', 'LED Light Bar', 'led_bar', 220],
  ['laser_fixture', 'Laser Effect Fixture', 'laser', 380],
];
addAll(STAGE_LIGHTS, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'nightlife',
    subcategory: 'lighting',
    size: [1, 1],
    description: `${name} with a real yoke/fixture body and a lit lens.`,
    model: { kind: 'stage_light', params: { variant } },
    colors: NEON,
    price,
    interactive: true,
    themes: ['nightclub', 'concert_venue'],
  })
);
add({
  id: 'lighting_truss',
  name: 'Lighting Truss',
  category: 'nightlife',
  subcategory: 'lighting',
  size: [4, 1],
  description: 'Ground-supported 4 m truss with four mounted fixtures.',
  model: { kind: 'light_truss', params: { length: 4, tall: 1 } },
  colors: METAL,
  price: 640,
  interactive: true,
  themes: ['concert_venue'],
});
add({
  id: 'stage_platform',
  name: 'Performance Stage',
  category: 'nightlife',
  subcategory: 'stage',
  size: [4, 3],
  description: 'Raised performance stage with LED edge lighting and skirt.',
  model: { kind: 'platform', params: { variant: 'stage', width: 4, depth: 3, height: 0.5 } },
  colors: FINISH,
  price: 720,
  interactive: true,
  themes: ['concert_venue', 'wedding_venue'],
});
add({
  id: 'led_video_wall',
  name: 'LED Video Wall',
  category: 'nightlife',
  subcategory: 'stage',
  size: [3, 1],
  description: 'Tiled LED wall with animated colour blocks and steel frame.',
  model: { kind: 'screen_fixture', params: { variant: 'led_wall', width: 3.2, height: 1.9 } },
  colors: NEON,
  price: 940,
  interactive: true,
  themes: ['nightclub', 'concert_venue'],
});
add({
  id: 'projection_screen',
  name: 'Projection Screen',
  category: 'nightlife',
  subcategory: 'stage',
  size: [3, 1],
  description: 'Pull-down projection screen with tension frame.',
  model: { kind: 'screen_fixture', params: { variant: 'projection', width: 2.6, height: 1.5 } },
  colors: FINISH,
  price: 420,
  interactive: true,
  themes: ['concert_venue', 'sports_bar'],
});
add({
  id: 'backstage_vanity',
  name: 'Backstage Vanity',
  category: 'nightlife',
  subcategory: 'stage',
  size: [2, 1],
  description: 'Backstage mirror station with bulbs, towels and makeup trays.',
  model: { kind: 'salon_station', params: {} },
  colors: WOOD,
  price: 380,
  themes: ['concert_venue'],
});

/* ───────────────────────── Nightlife: club seating & entry ──────────────── */

add({
  id: 'vip_booth',
  name: 'VIP Booth',
  category: 'nightlife',
  subcategory: 'club_seating',
  size: [2, 1],
  description: 'Padded VIP banquette with lit plinth and side table.',
  model: { kind: 'booth_seating', params: { variant: 'vip', width: 2.2, depth: 0.9 } },
  colors: FABRIC,
  price: 560,
  sittable: true,
  seatOffset: [0, 0.5, 0],
  seatApproach: [0, 1.1],
  themes: ['nightclub'],
});
add({
  id: 'club_lounge_chair',
  name: 'Club Lounge Chair',
  category: 'nightlife',
  subcategory: 'club_seating',
  size: [1, 1],
  description: 'Tub lounge chair on a swivel base.',
  model: { kind: 'booth_seating', params: { variant: 'club' } },
  colors: FABRIC,
  price: 240,
  sittable: true,
  seatOffset: [0, 0.55, 0],
  seatApproach: [0, 1],
});
add({
  id: 'club_cocktail_table',
  name: 'Club Cocktail Table',
  category: 'nightlife',
  subcategory: 'club_seating',
  size: [1, 1],
  description: 'Small high table with a chrome stem for standing drinks.',
  model: { kind: 'dining_table', params: { variant: 'cocktail', width: 0.75, depth: 0.75 } },
  colors: STONE,
  price: 180,
});
add({
  id: 'coat_check',
  name: 'Coat Check Counter',
  category: 'nightlife',
  subcategory: 'entry',
  size: [2, 1],
  description: 'Coat check with numbered rail, hangers and jackets.',
  model: { kind: 'coat_check', params: { width: 1.6 } },
  colors: WOOD,
  price: 320,
  themes: ['nightclub', 'concert_venue'],
});
add({
  id: 'security_desk',
  name: 'Security & Entry Desk',
  category: 'nightlife',
  subcategory: 'entry',
  size: [2, 1],
  description: 'Compact security desk with monitor, scanner and phone.',
  model: { kind: 'counter', params: { variant: 'checkout', width: 1.6, depth: 0.6 } },
  colors: FINISH,
  price: 340,
  interactive: true,
  themes: ['nightclub'],
});
add({
  id: 'entry_ticket_counter',
  name: 'Ticket Counter',
  category: 'events',
  subcategory: 'ticketing',
  size: [2, 1],
  description: 'Ticket window with glass screen and queue ledge.',
  model: { kind: 'counter', params: { variant: 'ticket', width: 1.8, depth: 0.6 } },
  colors: WOOD,
  price: 360,
  interactive: true,
  themes: ['concert_venue'],
});

/* ──────────────────────────── Specialty: hookah ─────────────────────────── */

add({
  id: 'hookah_deluxe',
  name: 'Deluxe Hookah',
  category: 'specialty',
  subcategory: 'hookah',
  size: [1, 1],
  description: 'Full hookah with glass vase, brass stem, clay bowl, tray and three hoses.',
  model: { kind: 'hookah', params: {} },
  colors: [
    { label: 'Brass & Teal', hex: '#4f9aa3' },
    { label: 'Brass & Rose', hex: '#b9768a' },
    { label: 'Brass & Amber', hex: '#c58a45' },
    { label: 'Gunmetal & Smoke', hex: '#4c545e' },
  ],
  price: 240,
  interactive: true,
  themes: ['hookah_lounge'],
  styles: ['contemporary', 'traditional'],
});
add({
  id: 'hookah_lounge_sofa',
  name: 'Hookah Lounge Sofa',
  category: 'specialty',
  subcategory: 'hookah',
  size: [2, 1],
  description: 'Low deep sofa with bolster cushions for lounge floor seating.',
  model: { kind: 'booth_seating', params: { variant: 'hookah', width: 2.2, depth: 0.9 } },
  colors: FABRIC,
  price: 440,
  sittable: true,
  seatOffset: [0, 0.48, 0],
  seatApproach: [0, 1.15],
  themes: ['hookah_lounge'],
});
add({
  id: 'hookah_table',
  name: 'Hookah Lounge Table',
  category: 'specialty',
  subcategory: 'hookah',
  size: [1, 1],
  description: 'Low table with a hookah ring, tray recess and cup holders.',
  model: { kind: 'dining_table', params: { variant: 'hookah', width: 0.9, depth: 0.9 } },
  colors: WOOD,
  price: 220,
  themes: ['hookah_lounge'],
});
add({
  id: 'privacy_partition',
  name: 'Lounge Privacy Partition',
  category: 'specialty',
  subcategory: 'hookah',
  size: [1.8, 0.2],
  description: 'Freestanding woven privacy screen for booths and cabanas.',
  model: { kind: 'portable_partition', params: { width: 1.8 } },
  colors: FABRIC,
  price: 190,
  themes: ['hookah_lounge', 'wedding_venue'],
});
add({
  id: 'hookah_display',
  name: 'Hookah Display Stand',
  category: 'specialty',
  subcategory: 'hookah',
  size: [2, 1],
  description: 'Illuminated display of hookahs, bowls and flavours.',
  model: { kind: 'shelving_unit', params: { variant: 'display', width: 1.6, height: 1.8 } },
  colors: WOOD,
  price: 420,
  interactive: true,
  themes: ['hookah_lounge'],
});
add({
  id: 'lounge_reception',
  name: 'Lounge Reception Desk',
  category: 'specialty',
  subcategory: 'hookah',
  size: [2, 1],
  description: 'Reception counter with lit brand panel for lounge entry.',
  model: { kind: 'counter', params: { variant: 'reception', width: 1.8, depth: 0.6 } },
  colors: WOOD,
  price: 440,
  themes: ['hookah_lounge', 'cannabis_lounge'],
});

/* ─────────────────────────── Specialty: cannabis ────────────────────────── */

add({
  id: 'cannabis_display_case',
  name: 'Cannabis Display Case',
  category: 'specialty',
  subcategory: 'cannabis',
  size: [2, 1],
  description: 'Locked glass display case with lit shelves of labelled jars.',
  model: { kind: 'display_case', params: { variant: 'cannabis', width: 1.4 } },
  colors: WOOD,
  price: 480,
  interactive: true,
  themes: ['cannabis_lounge'],
});
add({
  id: 'product_jar_display',
  name: 'Product Jar Display',
  category: 'specialty',
  subcategory: 'cannabis',
  size: [2, 1],
  description: 'Stepped retail display holding sealed product jars.',
  model: { kind: 'shelving_unit', params: { variant: 'display', width: 1.4, height: 1.7 } },
  colors: WOOD,
  price: 320,
  interactive: true,
  themes: ['cannabis_lounge'],
});
add({
  id: 'cannabis_lounge_chair',
  name: 'Cannabis Lounge Chair',
  category: 'specialty',
  subcategory: 'cannabis',
  size: [1, 1],
  description: 'Deep lounge chair with a curved back for dispensary waiting areas.',
  model: { kind: 'booth_seating', params: { variant: 'club' } },
  colors: FABRIC,
  price: 260,
  sittable: true,
  seatOffset: [0, 0.55, 0],
  seatApproach: [0, 1],
  themes: ['cannabis_lounge'],
});
add({
  id: 'cannabis_storage_cabinet',
  name: 'Secure Storage Cabinet',
  category: 'specialty',
  subcategory: 'cannabis',
  size: [1, 1],
  description: 'Lockable storage cabinet with shelving and bundled inventory.',
  model: { kind: 'closet', params: { width: 1.2 } },
  colors: METAL,
  price: 340,
  themes: ['cannabis_lounge'],
});
add({
  id: 'cannabis_wall_art',
  name: 'Botanical Wall Art',
  category: 'specialty',
  subcategory: 'cannabis',
  size: [1.4, 0.2],
  layer: 'wall',
  wallHeight: 1.7,
  description: 'Triptych botanical print set for a calm lounge interior.',
  model: { kind: 'framed_art', params: { variant: 'triptych', width: 1.4, height: 0.6 } },
  colors: NATURE,
  price: 140,
  themes: ['cannabis_lounge', 'hookah_lounge'],
});
add({
  id: 'lounge_led_lighting',
  name: 'Mood LED Wall Strip',
  category: 'specialty',
  subcategory: 'cannabis',
  size: [2, 0.2],
  layer: 'wall',
  wallHeight: 2.2,
  description: 'Three-ribbon LED strip that washes a lounge wall in colour.',
  model: { kind: 'lighting_fixture', params: { variant: 'led_strip', length: 2 } },
  colors: NEON,
  price: 180,
  interactive: true,
  themes: ['cannabis_lounge', 'nightclub'],
});

/* ──────────────────────────────── Events ───────────────────────────────── */

add({
  id: 'banquet_table',
  name: 'Banquet Round Table',
  category: 'events',
  subcategory: 'banquet',
  size: [2, 2],
  description: 'Eight-seat banquet table dressed with linen, plates and candles.',
  model: { kind: 'dining_table', params: { variant: 'banquet', width: 1.8, depth: 1.8 } },
  colors: FABRIC,
  price: 380,
  themes: ['wedding_venue'],
});
add({
  id: 'folding_chair',
  name: 'Folding Event Chair',
  category: 'events',
  subcategory: 'banquet',
  size: [1, 1],
  description: 'Stackable folding chair for ceremonies and conferences.',
  model: { kind: 'event_seating', params: { variant: 'folding' } },
  colors: FINISH,
  price: 45,
  sittable: true,
  seatOffset: [0, 0.45, 0],
  seatApproach: [0, 0.8],
  themes: ['wedding_venue'],
});
add({
  id: 'wedding_arch',
  name: 'Floral Wedding Arch',
  category: 'events',
  subcategory: 'wedding',
  size: [2.4, 1],
  description: 'Timber arch dressed with flowers, foliage and an aisle runner.',
  model: { kind: 'wedding_arch', params: { width: 2.2 } },
  colors: [{ label: 'Blush Bloom', hex: '#e8c9c2' }, { label: 'Ivory Bloom', hex: '#f0e7d8' }, { label: 'Sage Bloom', hex: '#c5d3bd' }],
  price: 420,
  themes: ['wedding_venue'],
});
add({
  id: 'photo_backdrop',
  name: 'Photo Backdrop',
  category: 'events',
  subcategory: 'wedding',
  size: [2.6, 1],
  description: 'Three-panel fabric backdrop on a pipe frame for photos.',
  model: { kind: 'photo_backdrop', params: { width: 2.6, neon: true } },
  colors: NEON,
  price: 320,
  interactive: true,
  themes: ['wedding_venue', 'nightclub'],
});
add({
  id: 'portable_partition_event',
  name: 'Portable Event Partition',
  category: 'events',
  subcategory: 'banquet',
  size: [1.8, 0.2],
  description: 'Freestanding slatted partition to divide event spaces.',
  model: { kind: 'portable_partition', params: { width: 1.8 } },
  colors: FABRIC,
  price: 210,
});

/* ─────────────────────────────── Outdoor ───────────────────────────────── */

const TREES = [
  ['tree_oak', 'Oak Tree', 'oak', 260],
  ['tree_pine', 'Pine Tree', 'pine', 240],
  ['tree_palm', 'Palm Tree', 'palm', 300],
  ['tree_birch', 'Birch Tree', 'birch', 250],
  ['tree_cherry', 'Cherry Blossom Tree', 'cherry', 320],
];
addAll(TREES, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'outdoor',
    subcategory: 'landscaping',
    size: [2, 2],
    description: `${name} modelled with trunk, branching and layered canopy.`,
    model: { kind: 'tree', params: { variant, scale: 1 } },
    colors: NATURE,
    price,
    placement: 'outdoor',
    themes: ['garden_patio'],
  })
);
add({
  id: 'bush_shrub',
  name: 'Garden Shrub',
  category: 'outdoor',
  subcategory: 'landscaping',
  size: [1, 1],
  description: 'Rounded shrub cluster in a low planter ring.',
  model: { kind: 'bush', params: { variant: 'bush' } },
  colors: NATURE,
  price: 60,
  placement: 'outdoor',
});
add({
  id: 'flower_bed',
  name: 'Flower Bed',
  category: 'outdoor',
  subcategory: 'landscaping',
  size: [1, 1],
  description: 'Stone-edged flower bed with stems and mixed blooms.',
  model: { kind: 'bush', params: { variant: 'flower_bed' } },
  colors: [{ label: 'Mixed Bloom', hex: '#d85b6b' }, { label: 'White Bloom', hex: '#e8ece9' }, { label: 'Lavender', hex: '#9d86c4' }],
  price: 80,
  placement: 'outdoor',
  themes: ['garden_patio', 'wedding_venue'],
});
const PLANTERS = [
  ['planter_ceramic', 'Ceramic Planter', 'ceramic', 90],
  ['planter_long', 'Long Planter Box', 'long', 140],
  ['planter_raised', 'Raised Garden Bed', 'raised', 200],
];
addAll(PLANTERS, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'outdoor',
    subcategory: 'landscaping',
    size: [1, 1],
    description: `${name} with soil and mature planting.`,
    model: { kind: 'planter', params: { variant, height: 0.6 } },
    colors: [
      { label: 'Terracotta', hex: '#c46c4e' },
      { label: 'Chalk Ceramic', hex: '#ece7de' },
      { label: 'Slate', hex: '#4a525e' },
      { label: 'Cedar', hex: '#b5854f' },
    ],
    price,
    placement: 'both',
  })
);
add({
  id: 'garden_fountain',
  name: 'Tiered Garden Fountain',
  category: 'outdoor',
  subcategory: 'water',
  size: [2, 2],
  description: 'Stone fountain with three tiers and moving water surfaces.',
  model: { kind: 'water_feature', params: { variant: 'fountain' } },
  colors: STONE,
  price: 520,
  placement: 'outdoor',
  interactive: true,
  themes: ['garden_patio'],
});
add({
  id: 'swimming_pool',
  name: 'Swimming Pool',
  category: 'outdoor',
  subcategory: 'water',
  size: [4, 3],
  description: 'Rectangular pool with stone coping, water and return jets.',
  model: { kind: 'water_feature', params: { variant: 'pool', width: 4, depth: 2.6 } },
  colors: [{ label: 'Aqua', hex: '#64b6d2' }, { label: 'Lagoon', hex: '#4a9aa8' }, { label: 'Midnight', hex: '#2f5f74' }],
  price: 1200,
  placement: 'outdoor',
  themes: ['luxury_home', 'outdoor_entertainment'],
});
add({
  id: 'hot_tub',
  name: 'Cedar Hot Tub',
  category: 'outdoor',
  subcategory: 'water',
  size: [2, 2],
  description: 'Round cedar hot tub with water surface and steamy bubbles.',
  model: { kind: 'water_feature', params: { variant: 'hot_tub' } },
  colors: WOOD,
  price: 780,
  placement: 'outdoor',
  interactive: true,
  themes: ['luxury_home', 'outdoor_entertainment'],
});
add({
  id: 'gazebo_canopy',
  name: 'Garden Gazebo',
  category: 'outdoor',
  subcategory: 'structures',
  size: [3, 3],
  description: 'Octagonal gazebo with posts, railings and a shingled roof.',
  model: { kind: 'gazebo', params: { variant: 'gazebo', width: 3.2 } },
  colors: WOOD,
  price: 620,
  placement: 'outdoor',
  themes: ['garden_patio', 'wedding_venue'],
});
add({
  id: 'pergola_shade',
  name: 'Timber Pergola',
  category: 'outdoor',
  subcategory: 'structures',
  size: [3, 3],
  description: 'Open pergola with rafters, posts and climbing greenery.',
  model: { kind: 'gazebo', params: { variant: 'pergola', width: 3.2 } },
  colors: WOOD,
  price: 540,
  placement: 'outdoor',
  themes: ['garden_patio', 'outdoor_entertainment'],
});
add({
  id: 'patio_umbrella',
  name: 'Patio Umbrella',
  category: 'outdoor',
  subcategory: 'structures',
  size: [1, 1],
  description: 'Cantilever-free patio umbrella with eight ribs and weighted base.',
  model: { kind: 'umbrella', params: {} },
  colors: [
    { label: 'Cream Canvas', hex: '#e8ddc9' },
    { label: 'Forest Canvas', hex: '#3f6b56' },
    { label: 'Terracotta', hex: '#c0705a' },
  ],
  price: 190,
  placement: 'outdoor',
  themes: ['garden_patio'],
});
add({
  id: 'outdoor_kitchen',
  name: 'Outdoor Kitchen',
  category: 'outdoor',
  subcategory: 'structures',
  size: [2, 1],
  description: 'Stone outdoor kitchen with sink, grill recess and prep shelf.',
  model: { kind: 'outdoor_kitchen', params: { variant: 'kitchen' } },
  colors: STONE,
  price: 720,
  placement: 'outdoor',
  themes: ['outdoor_entertainment'],
});
add({
  id: 'bbq_grill',
  name: 'Backyard BBQ Grill',
  category: 'outdoor',
  subcategory: 'structures',
  size: [1, 1],
  description: 'Lidded charcoal grill with side shelf and wheels.',
  model: { kind: 'outdoor_kitchen', params: { variant: 'grill' } },
  colors: METAL,
  price: 280,
  placement: 'outdoor',
  interactive: true,
});
add({
  id: 'playground_set',
  name: 'Playground Set',
  category: 'outdoor',
  subcategory: 'structures',
  size: [3, 3],
  description: 'Play structure with slide, climbing wall and swing.',
  model: { kind: 'playground', params: {} },
  colors: [{ label: 'Primary', hex: '#d85b5b' }, { label: 'Sunshine', hex: '#e0b23c' }, { label: 'Ocean', hex: '#4b86c7' }],
  price: 640,
  placement: 'outdoor',
});
add({
  id: 'park_bench',
  name: 'Park Bench',
  category: 'outdoor',
  subcategory: 'street',
  size: [2, 1],
  description: 'Slatted park bench with steel frame and armrests.',
  model: { kind: 'public_bench', params: { variant: 'park' } },
  colors: WOOD,
  price: 170,
  placement: 'outdoor',
  sittable: true,
  seatOffset: [0, 0.46, 0],
  seatApproach: [0, 0.9],
});
add({
  id: 'garden_sculpture',
  name: 'Garden Sculpture',
  category: 'outdoor',
  subcategory: 'street',
  size: [1, 1],
  description: 'Abstract bronze sculpture on a stone plinth.',
  model: { kind: 'sculpture', params: { variant: 'abstract' } },
  colors: [{ label: 'Bronze', hex: '#8a6c46' }, { label: 'Blackened Steel', hex: '#3a3d42' }, { label: 'Patina', hex: '#5f8a76' }],
  price: 380,
  placement: 'outdoor',
  themes: ['garden_patio'],
});
add({
  id: 'stone_obelisk',
  name: 'Stone Obelisk',
  category: 'outdoor',
  subcategory: 'street',
  size: [1, 1],
  description: 'Tapered stone obelisk with a metal finial for plazas.',
  model: { kind: 'sculpture', params: { variant: 'obelisk' } },
  colors: STONE,
  price: 320,
  placement: 'outdoor',
  themes: ['outdoor_entertainment'],
});

/* ─────────────────────────────── Vehicles ──────────────────────────────── */

const CARS = [
  ['car_sedan', 'Sedan', 'sedan', 900, 'cars'],
  ['car_suv', 'SUV', 'suv', 1250, 'cars'],
  ['car_sports', 'Sports Car', 'sports', 1900, 'cars'],
  ['car_luxury', 'Luxury Saloon', 'luxury', 2100, 'cars'],
  ['car_taxi', 'City Taxi', 'taxi', 1100, 'cars'],
];
addAll(CARS, ([id, name, variant, price, subcategory]) =>
  add({
    id,
    name,
    category: 'vehicles',
    subcategory,
    size: variant === 'suv' ? [2, 5] : [2, 5],
    description: `${name} with body panels, glazing, wheels, lights and trim.`,
    model: { kind: 'car', params: { variant } },
    colors: CAR,
    price,
    placement: 'outdoor',
    interactive: true,
    themes: ['outdoor_entertainment'],
    styles: ['modern'],
  })
);
add({
  id: 'limousine',
  name: 'Stretch Limousine',
  category: 'vehicles',
  subcategory: 'cars',
  size: [2, 7],
  description: 'Extended luxury limousine for events and venue transfers.',
  model: { kind: 'car', params: { variant: 'limo' } },
  colors: CAR,
  price: 3200,
  placement: 'outdoor',
  interactive: true,
  themes: ['wedding_venue', 'hotel'],
});
const UTILITY = [
  ['van_cargo', 'Cargo Van', 'van', 1400, 5],
  ['delivery_van', 'Delivery Van', 'delivery', 1500, 5],
  ['city_bus', 'City Bus', 'bus', 4200, 7],
  ['service_truck', 'Service Truck', 'truck', 2800, 6],
];
addAll(UTILITY, ([id, name, variant, price, length]) =>
  add({
    id,
    name,
    category: 'vehicles',
    subcategory: 'commercial_vehicles',
    size: [2, length],
    description: `${name} with cab, cargo body, wheels and work lights.`,
    model: { kind: 'car', params: { variant } },
    colors: CAR,
    price,
    placement: 'outdoor',
    interactive: true,
    themes: ['outdoor_entertainment'],
  })
);
add({
  id: 'motorcycle_cruiser',
  name: 'Cruiser Motorcycle',
  category: 'vehicles',
  subcategory: 'two_wheelers',
  size: [1, 2],
  description: 'Motorcycle with tank, seat, forks, exhaust and spoked wheels.',
  model: { kind: 'two_wheeler', params: { variant: 'motorcycle' } },
  colors: CAR,
  price: 780,
  placement: 'outdoor',
  interactive: true,
});
add({
  id: 'bicycle_city',
  name: 'City Bicycle',
  category: 'vehicles',
  subcategory: 'two_wheelers',
  size: [1, 2],
  description: 'Step-through city bike with spoked wheels, basket and bell.',
  model: { kind: 'two_wheeler', params: { variant: 'bicycle' } },
  colors: [{ label: 'Cream', hex: '#e8e0d0' }, { label: 'Forest', hex: '#3f6b56' }, { label: 'Navy', hex: '#2f4560' }],
  price: 320,
  placement: 'outdoor',
});
add({
  id: 'scooter_urban',
  name: 'Urban Scooter',
  category: 'vehicles',
  subcategory: 'two_wheelers',
  size: [1, 1],
  description: 'Kick scooter with deck, stem, grips and wheels.',
  model: { kind: 'two_wheeler', params: { variant: 'scooter' } },
  colors: CAR,
  price: 260,
  placement: 'outdoor',
});

/* ───────────────────────────── Decor & lighting ─────────────────────────── */

const RUGS = [
  ['rug_woven', 'Woven Wool Rug', 'woven', 2.4, 1.8, 95],
  ['rug_round', 'Round Wool Rug', 'round', 2.2, 2.2, 110],
  ['rug_patterned', 'Patterned Kilim Rug', 'patterned', 2.6, 1.8, 130],
];
addAll(RUGS, ([id, name, variant, width, depth, price]) =>
  add({
    id,
    name,
    category: 'plants_rugs',
    subcategory: 'rugs',
    layer: 'rug',
    walkable: true,
    size: [width, depth],
    description: `${name} with woven border and fringed edges.`,
    model: { kind: 'rug', params: { variant, width, depth } },
    colors: [
      { label: 'Ivory Berber', hex: '#e7dfd1' },
      { label: 'Terracotta', hex: '#c47158' },
      { label: 'Sage', hex: '#88a18e' },
      { label: 'Indigo', hex: '#4b5f7e' },
    ],
    price,
    themes: ['modern_home', 'traditional_home'],
  })
);
const VASES = [
  ['vase_set_ceramic', 'Ceramic Vase Set', 'ceramic', 60],
  ['vase_set_glass', 'Glass Vase Set', 'glass', 75],
  ['vase_sculptural', 'Sculptural Vase', 'sculptural', 110],
  ['vase_single', 'Tall Stemmed Vase', 'single', 55],
];
addAll(VASES, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'decor',
    subcategory: 'vases',
    size: [1, 1],
    description: `${name} modelled with real thickness and stems where shown.`,
    model: { kind: variant === 'single' ? 'deco_vase' : 'vase_set', params: { variant } },
    colors: PAINT,
    price,
  })
);
add({
  id: 'book_stack',
  name: 'Stacked Coffee Table Books',
  category: 'decor',
  subcategory: 'vases',
  size: [1, 1],
  description: 'Seven hardback books with page blocks stacked on a table.',
  model: { kind: 'book_stack', params: { count: 7 } },
  colors: [{ label: 'Mixed Volumes', hex: '#8c3f35' }, { label: 'Neutral Set', hex: '#d6c7ad' }],
  price: 45,
});
const ART = [
  ['art_single', 'Framed Canvas', 'single', 1, 0.8, 0.6, 120],
  ['art_triptych', 'Triptych Wall Art', 'triptych', 3, 1.4, 0.6, 180],
];
addAll(ART, ([id, name, variant, frames, width, height, price]) =>
  add({
    id,
    name,
    category: 'wall',
    subcategory: 'art',
    layer: 'wall',
    wallHeight: 1.6,
    size: [width, 0.2],
    description: `${name} with a ${frames === 3 ? 'three-panel' : 'single'} frame and painted composition.`,
    model: { kind: 'framed_art', params: { variant, width, height } },
    colors: [
      { label: 'Sunset Abstract', hex: '#d87a56' },
      { label: 'Botanical Study', hex: '#6c8f77' },
      { label: 'Nordic Cobalt', hex: '#4e6f9c' },
      { label: 'Golden Ochre', hex: '#d4a34c' },
    ],
    price,
  })
);
const MIRRORS = [
  ['mirror_rect', 'Framed Wall Mirror', 'rect', 90],
  ['mirror_round', 'Round Wall Mirror', 'round', 100],
  ['mirror_arched', 'Arched Wall Mirror', 'arched', 140],
  ['mirror_full_length', 'Full-Length Mirror', 'full_length', 180],
];
addAll(MIRRORS, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'wall',
    subcategory: 'art',
    layer: 'wall',
    wallHeight: variant === 'full_length' ? 1.1 : 1.6,
    size: variant === 'full_length' ? [1, 0.2] : [1.2, 0.2],
    description: `${name} with a metal frame and reflective glass.`,
    model: { kind: 'mirror', params: { variant } },
    colors: METAL,
    price,
  })
);
add({
  id: 'wall_clock_round',
  name: 'Round Wall Clock',
  category: 'wall',
  subcategory: 'art',
  layer: 'wall',
  wallHeight: 2.1,
  size: [1, 0.15],
  description: 'Oversized round clock with hour markers and hands.',
  model: { kind: 'clock', params: { variant: 'round' } },
  colors: WOOD,
  price: 70,
});
add({
  id: 'digital_clock',
  name: 'Digital Wall Clock',
  category: 'wall',
  subcategory: 'electronics',
  layer: 'wall',
  wallHeight: 1.9,
  size: [1, 0.15],
  description: 'Slim digital clock with a lit display.',
  model: { kind: 'clock', params: { variant: 'digital' } },
  colors: NEON,
  price: 85,
  interactive: true,
});
add({
  id: 'plant_trio_set',
  name: 'Tabletop Plant Trio',
  category: 'plants_rugs',
  subcategory: 'plants',
  size: [1, 1],
  description: 'Three potted plants at staggered heights for shelves and tables.',
  model: { kind: 'plant_trio', params: {} },
  colors: [
    { label: 'Terracotta Set', hex: '#c46c4e' },
    { label: 'Chalk Set', hex: '#ece7de' },
    { label: 'Sage Set', hex: '#7b9984' },
  ],
  price: 60,
});
add({
  id: 'flat_screen_tv',
  name: 'Flat-Screen Television',
  category: 'living',
  subcategory: 'electronics',
  size: [2, 1],
  description: 'Media stand with a large flat-screen television and soundbar.',
  model: { kind: 'television', params: { variant: 'console', width: 1.6 } },
  colors: METAL,
  price: 420,
  interactive: true,
});
add({
  id: 'wall_mounted_tv',
  name: 'Wall-Mounted Television',
  category: 'living',
  subcategory: 'electronics',
  layer: 'wall',
  wallHeight: 1.7,
  size: [2, 0.2],
  description: 'Slim wall-mounted TV with a narrow bezel.',
  model: { kind: 'television', params: { variant: 'wall', width: 1.5 } },
  colors: METAL,
  price: 460,
  interactive: true,
});
add({
  id: 'desk_monitor',
  name: 'Desk Monitor on Arm',
  category: 'office',
  subcategory: 'electronics',
  size: [1, 1],
  description: 'Monitor on a gas-spring arm with a desk clamp.',
  model: { kind: 'television', params: { variant: 'monitor', width: 0.8 } },
  colors: METAL,
  price: 260,
  interactive: true,
});
add({
  id: 'bookshelf_speaker',
  name: 'Bookshelf Speaker',
  category: 'living',
  subcategory: 'electronics',
  size: [1, 1],
  description: 'Two-way bookshelf speaker with a fabric grille.',
  model: { kind: 'speaker_shelf', params: {} },
  colors: WOOD,
  price: 160,
  interactive: true,
});
const NEONS = [
  ['neon_word_sign', 'Neon Word Sign', 'word', 1.4, 220],
  ['neon_heart', 'Neon Heart Sign', 'heart', 0.7, 180],
  ['neon_house_number', 'Neon House Number', 'house_number', 0.5, 150],
];
addAll(NEONS, ([id, name, shape, width, price]) =>
  add({
    id,
    name,
    category: 'wall',
    subcategory: 'lighting',
    layer: 'wall',
    wallHeight: 2.0,
    size: [width, 0.2],
    description: `${name} with a lit gas-tube silhouette on a dark backing.`,
    model: { kind: 'neon_sign', params: { shape, width } },
    colors: NEON,
    price,
    interactive: true,
    themes: ['nightclub', 'retail_store'],
  })
);
add({
  id: 'smart_home_panel',
  name: 'Smart Home Panel',
  category: 'wall',
  subcategory: 'electronics',
  layer: 'wall',
  wallHeight: 1.4,
  size: [1, 0.15],
  description: 'Wall control panel with a lit screen and touch rows.',
  model: { kind: 'smart_panel', params: {} },
  colors: NEON,
  price: 120,
  interactive: true,
});
add({
  id: 'curtain_panels',
  name: 'Floor-Length Curtains',
  category: 'decor',
  subcategory: 'curtains',
  layer: 'wall',
  wallHeight: 2.55,
  size: [2.2, 0.3],
  description: 'Two gathered curtain panels on a metal rod with rings.',
  model: { kind: 'curtain_set', params: { width: 2.2, height: 2.4 } },
  colors: FABRIC,
  price: 120,
});
add({
  id: 'candle_set',
  name: 'Candle Centerpiece',
  category: 'decor',
  subcategory: 'vases',
  size: [1, 1],
  description: 'Three pillar candles on a stone tray with a small vase.',
  model: { kind: 'candle_set', params: {} },
  colors: [{ label: 'Ivory', hex: '#efe6d6' }, { label: 'Blush', hex: '#e3c7c2' }, { label: 'Sage', hex: '#cbd8c7' }],
  price: 55,
  interactive: true,
});
add({
  id: 'small_bronze',
  name: 'Bronze Table Sculpture',
  category: 'decor',
  subcategory: 'art',
  size: [1, 1],
  description: 'Small abstract bronze on a stone base.',
  model: { kind: 'small_sculpture', params: {} },
  colors: [{ label: 'Bronze', hex: '#8a6c46' }, { label: 'Blackened Steel', hex: '#3a3d42' }],
  price: 130,
});
const LAMPS = [
  ['lamp_globe', 'Globe Table Lamp', 'globe', 90],
  ['lamp_tripod', 'Tripod Table Lamp', 'tripod', 85],
  ['lamp_floor_tripod', 'Tripod Floor Lamp', 'floor_tripod', 150],
];
addAll(LAMPS, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'lighting',
    subcategory: 'lighting',
    size: [1, 1],
    description: `${name} with a lit shade and metal or wood base.`,
    model: { kind: 'desk_lamp_set', params: { variant } },
    colors: METAL,
    price,
    interactive: true,
  })
);
add({
  id: 'desk_accessories',
  name: 'Desk Accessory Set',
  category: 'office',
  subcategory: 'office',
  size: [1, 1],
  description: 'Desk tray with notebook, pens and a small plant pot.',
  model: { kind: 'desk_accessories', params: {} },
  colors: WOOD,
  price: 45,
});
const PENDANTS = [
  ['chandelier_brass', 'Brass Chandelier', 'chandelier', 420],
  ['pendant_dome', 'Dome Pendant Light', 'pendant', 160],
  ['wall_sconce', 'Wall Sconce', 'sconce', 110],
];
addAll(PENDANTS, ([id, name, variant, price]) =>
  add({
    id,
    name,
    category: 'lighting',
    subcategory: 'lighting',
    layer: variant === 'sconce' ? 'wall' : 'floor',
    wallHeight: variant === 'sconce' ? 1.8 : undefined,
    size: [1, 1],
    description: `${name} with real fixture geometry and warm bulbs.`,
    model: { kind: 'lighting_fixture', params: { variant } },
    colors: METAL,
    price,
    interactive: true,
    themes: ['luxury_home', 'hotel'],
  })
);
add({
  id: 'string_lights',
  name: 'Festoon String Lights',
  category: 'lighting',
  subcategory: 'lighting',
  layer: 'wall',
  wallHeight: 2.4,
  size: [2, 0.2],
  description: 'Nine warm bulbs on a draped cable for patios and courtyards.',
  model: { kind: 'lighting_fixture', params: { variant: 'led_strip', length: 2 } },
  colors: [{ label: 'Warm White', hex: '#ffcf8f' }, { label: 'Amber', hex: '#ffb15c' }, { label: 'Cool White', hex: '#dbe9ff' }],
  price: 130,
  interactive: true,
  placement: 'both',
  themes: ['garden_patio', 'outdoor_entertainment'],
});
add({
  id: 'recording_console',
  name: 'Recording Console',
  category: 'commercial',
  subcategory: 'workspace',
  size: [3, 1],
  description: 'Mixing console with fader banks, screen and seated producer desk.',
  model: { kind: 'recording_console', params: { width: 2.4 } },
  colors: WOOD,
  price: 980,
  interactive: true,
  themes: ['concert_venue'],
});
add({
  id: 'studio_mic',
  name: 'Studio Condenser Mic',
  category: 'commercial',
  subcategory: 'workspace',
  size: [1, 1],
  description: 'Condenser microphone on a shock mount and boom stand.',
  model: { kind: 'mic_stand', params: { height: 1.7 } },
  colors: METAL,
  price: 180,
  interactive: true,
  themes: ['concert_venue'],
});
add({
  id: 'camera_rig',
  name: 'Cinema Camera Rig',
  category: 'commercial',
  subcategory: 'workspace',
  size: [1, 1],
  description: 'Camera body with lens, top handle and monitor.',
  model: { kind: 'office_machine', params: { variant: 'camera' } },
  colors: METAL,
  price: 420,
  interactive: true,
});
add({
  id: 'studio_monitor_pair',
  name: 'Studio Monitor Pair',
  category: 'nightlife',
  subcategory: 'dj',
  size: [1, 1],
  description: 'Nearfield studio monitor on a foam isolation pad.',
  model: { kind: 'speaker', params: { variant: 'monitor' } },
  colors: METAL,
  price: 320,
  interactive: true,
});
add({
  id: 'hotel_bell_stand',
  name: 'Concierge Bell Stand',
  category: 'commercial',
  subcategory: 'hotel',
  size: [1, 1],
  description: 'Brass luggage stand with a service bell.',
  model: { kind: 'luggage_cart', params: {} },
  colors: [{ label: 'Brass', hex: '#c9a65a' }, { label: 'Steel', hex: '#b8bec7' }],
  price: 180,
});
add({
  id: 'backstage_mirror',
  name: 'Backstage Mirror Station',
  category: 'commercial',
  subcategory: 'salon',
  size: [2, 1],
  description: 'Bulb-lit mirror station with tools and a dryer.',
  model: { kind: 'salon_station', params: {} },
  colors: WOOD,
  price: 420,
  interactive: true,
});
add({
  id: 'gallery_spotlight',
  name: 'Gallery Spot Light',
  category: 'nightlife',
  subcategory: 'lighting',
  size: [1, 1],
  description: 'Track spotlight for highlighting artwork and displays.',
  model: { kind: 'stage_light', params: { variant: 'spotlight' } },
  colors: NEON,
  price: 190,
  interactive: true,
  themes: ['library', 'retail_store'],
});
add({
  id: 'waiting_bench',
  name: 'Clinic Waiting Bench',
  category: 'commercial',
  subcategory: 'medical',
  size: [2, 1],
  description: 'Padded waiting bench with a side ledge for forms.',
  model: { kind: 'wait_area', params: { width: 1.8 } },
  colors: FABRIC,
  price: 280,
  sittable: true,
  seatOffset: [0, 0.46, 0],
  seatApproach: [0, 1.1],
  themes: ['medical'],
});

/* ─────────────────────── Essentials bedroom set ─────────────────────── */

const ESSENTIALS_CHARCOAL = [
  { label: 'Charcoal', hex: '#3b3d42' },
  { label: 'Slate', hex: '#565b63' },
  { label: 'Oat', hex: '#cfc3b2' },
];
const ESSENTIALS_OAK = [
  { label: 'Natural Oak', hex: '#c69060' },
  { label: 'Smoked Walnut', hex: '#7a5638' },
  { label: 'Ash Blonde', hex: '#dcc9ab' },
];
const ESSENTIALS_WHITE = [
  { label: 'Chalk White', hex: '#f4f2ee' },
  { label: 'Warm Greige', hex: '#d8d0c4' },
];
const ESSENTIALS_BLACK = [
  { label: 'Matte Black', hex: '#24262b' },
  { label: 'Graphite', hex: '#3b3f45' },
];
const ESSENTIALS_BLUSH = [
  { label: 'Blush Linen', hex: '#e2a9b3' },
  { label: 'Dusty Rose', hex: '#cf8b98' },
  { label: 'Ivory', hex: '#f1e9df' },
];
const ESSENTIALS_BLUE = [
  { label: 'Sky Linen', hex: '#a3c1d6' },
  { label: 'Powder Blue', hex: '#8fb0c6' },
  { label: 'Ivory', hex: '#f1e9df' },
];
const ESSENTIALS_GREY = [
  { label: 'Warm Grey', hex: '#8f9194' },
  { label: 'Oat', hex: '#c6bdae' },
  { label: 'Slate', hex: '#5f6873' },
];
const ESSENTIALS_SEAGRASS = [
  { label: 'Natural Seagrass', hex: '#b69872' },
  { label: 'Bleached', hex: '#cdbb9e' },
];

add({
  id: 'essentials_bed_black',
  name: 'Upholstered Platform Bed',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [2, 2],
  description: 'Low charcoal upholstered platform bed with a padded headboard, white duvet and two plump pillows.',
  model: { kind: 'bed_upholstered_platform', params: {} },
  colors: ESSENTIALS_CHARCOAL,
  price: 780,
});
add({
  id: 'essentials_bed_oak',
  name: 'Oak Platform Bed',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [2, 2],
  description: 'Light oak platform bed with a solid headboard, grey duvet and two white pillows.',
  model: { kind: 'bed_oak_platform', params: {} },
  colors: ESSENTIALS_OAK,
  price: 690,
});
add({
  id: 'essentials_dresser',
  name: 'Three-Drawer Oak Dresser',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Wide light oak chest of three handleless drawers on a recessed plinth.',
  model: { kind: 'dresser_three_drawer', params: {} },
  colors: ESSENTIALS_OAK,
  price: 320,
});
add({
  id: 'essentials_wardrobe',
  name: 'Two-Door Wardrobe',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Tall white wardrobe with two full-height doors, slim vertical handles and a plinth base.',
  model: { kind: 'wardrobe_two_door', params: {} },
  colors: ESSENTIALS_WHITE,
  price: 540,
});
add({
  id: 'essentials_nightstand_black',
  name: 'Black Open Nightstand',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Black nightstand with a single drawer over an open cubby shelf.',
  model: { kind: 'nightstand_open', params: { handle: 1 } },
  colors: ESSENTIALS_BLACK,
  price: 130,
});
add({
  id: 'essentials_nightstand_oak',
  name: 'Oak Open Nightstand',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Light oak nightstand with a finger-pull drawer over an open cubby shelf.',
  model: { kind: 'nightstand_open', params: { handle: 0 } },
  colors: ESSENTIALS_OAK,
  price: 140,
});
add({
  id: 'essentials_floor_mirror',
  name: 'Arched Floor Mirror',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Tall arched mirror in a thin black frame on an A-frame stand.',
  model: { kind: 'floor_mirror_arched', params: {} },
  colors: ESSENTIALS_BLACK,
  price: 190,
});
add({
  id: 'essentials_wall_mirror',
  name: 'Rectangular Wall Mirror',
  category: 'bedroom',
  subcategory: 'bedroom',
  layer: 'wall',
  wallHeight: 1.5,
  size: [1, 0.2],
  description: 'Rectangular wall mirror with a thick black frame and a hanging cleat.',
  model: { kind: 'wall_mirror_rectangular', params: {} },
  colors: ESSENTIALS_BLACK,
  price: 120,
});
add({
  id: 'essentials_desk',
  name: 'White Panel-Leg Desk',
  category: 'office',
  subcategory: 'office',
  size: [2, 1],
  description: 'Clean white writing desk with a rounded top and two slab end panels.',
  model: { kind: 'desk_panel_legs', params: {} },
  colors: ESSENTIALS_WHITE,
  price: 260,
});
add({
  id: 'essentials_chair',
  name: 'Black Shell Dining Chair',
  category: 'seating',
  subcategory: 'seating',
  size: [1, 1],
  description: 'Black upholstered dining chair with a gently wrapped shell back and slim splayed legs.',
  model: { kind: 'chair_shell_dining', params: {} },
  colors: ESSENTIALS_BLACK,
  price: 150,
  sittable: true,
  seatOffset: [0, 0.5, 0],
  seatApproach: [0, 1.1],
});
add({
  id: 'essentials_laundry_basket',
  name: 'Woven Laundry Basket',
  category: 'living',
  subcategory: 'laundry',
  size: [1, 1],
  description: 'Tapered seagrass basket with a rope rim, white canvas liner and two rope handles.',
  model: { kind: 'laundry_basket_woven', params: {} },
  colors: ESSENTIALS_SEAGRASS,
  price: 70,
});
add({
  id: 'essentials_bench',
  name: 'Upholstered Bed Bench',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [2, 1],
  description: 'Two-tier grey upholstered bench on tapered black metal legs.',
  model: { kind: 'bench_upholstered', params: {} },
  colors: ESSENTIALS_GREY,
  price: 280,
  sittable: true,
  seatOffset: [0, 0.54, 0],
  seatApproach: [0, 1.1],
});
add({
  id: 'essentials_pillow_pink',
  name: 'Blush Linen Throw Pillow',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Soft square linen throw pillow with piped seams.',
  model: { kind: 'throw_pillow', params: { size: 0.52 } },
  colors: ESSENTIALS_BLUSH,
  price: 45,
});
add({
  id: 'essentials_pillow_blue',
  name: 'Sky Linen Throw Pillow',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Soft square linen throw pillow with piped seams.',
  model: { kind: 'throw_pillow', params: { size: 0.52 } },
  colors: ESSENTIALS_BLUE,
  price: 45,
});
add({
  id: 'essentials_blanket',
  name: 'Folded Grey Blanket',
  category: 'bedroom',
  subcategory: 'bedroom',
  size: [1, 1],
  description: 'Neatly folded grey blankets stacked with a lavender band across the top fold.',
  model: { kind: 'folded_blanket_stack', params: {} },
  colors: ESSENTIALS_GREY,
  price: 55,
});

/* ──────────────────────── World sets: patio, club, landscape, city, decor ──────────────────────── */

const WORLD_TIMBER = [
  { label: 'Teak', hex: '#b8864f' },
  { label: 'Weathered Oak', hex: '#8f8b80' },
  { label: 'Smoked Oak', hex: '#7a5a3c' },
  { label: 'Pale Ash', hex: '#d5c5ab' },
];
const WORLD_FABRIC = [
  { label: 'Oat Canvas', hex: '#ded5c4' },
  { label: 'Slate Weave', hex: '#6a7683' },
  { label: 'Blush Linen', hex: '#dfa7b4' },
  { label: 'Sky Blue', hex: '#8fb6d6' },
  { label: 'Charcoal', hex: '#33363c' },
];
const WORLD_STEEL = [
  { label: 'Matte Black', hex: '#23262b' },
  { label: 'Graphite', hex: '#3a3e45' },
  { label: 'Brushed Steel', hex: '#b3b8c0' },
  { label: 'Chalk', hex: '#e8e4da' },
];
const WORLD_CONCRETE = [
  { label: 'Chalk Concrete', hex: '#e2ddd2' },
  { label: 'Warm Greige', hex: '#c8c1b3' },
  { label: 'Slate Render', hex: '#8d949b' },
  { label: 'Sandstone', hex: '#cdbb9e' },
];
const WORLD_BRICK = [
  { label: 'Terracotta Red', hex: '#a0573c' },
  { label: 'Burnt Clay', hex: '#8a4a33' },
  { label: 'Limewash', hex: '#ded6c8' },
  { label: 'Sand Brick', hex: '#c9a987' },
];
const WORLD_GREENERY = [
  { label: 'Forest', hex: '#3f6b46' },
  { label: 'Olive', hex: '#74824b' },
  { label: 'Sage', hex: '#8caa86' },
  { label: 'Autumn Amber', hex: '#a9702f' },
];
const WORLD_STONE = [
  { label: 'Carrara', hex: '#e9e5dc' },
  { label: 'Basalt', hex: '#44474d' },
  { label: 'Travertine', hex: '#c9b89f' },
  { label: 'Grey Granite', hex: '#8b8a84' },
];
const WORLD_CLUB = [
  { label: 'Hot Pink', hex: '#ff2f9a' },
  { label: 'Violet', hex: '#a855f7' },
  { label: 'Cyan Pulse', hex: '#22c8e6' },
  { label: 'Amber', hex: '#f0a13c' },
  { label: 'Chalk', hex: '#ece7dd' },
];
const WORLD_PAINT = [
  { label: 'Chalk White', hex: '#ece7dd' },
  { label: 'Matte Black', hex: '#24262b' },
  { label: 'Greige', hex: '#c6bfb2' },
  { label: 'Sage', hex: '#7c9a82' },
];
const WORLD_FLOOR = [
  { label: 'Natural Oak', hex: '#c79a63' },
  { label: 'Smoked Walnut', hex: '#684730' },
  { label: 'Pale Concrete', hex: '#bdb8ad' },
  { label: 'Graphite Tile', hex: '#4a4d54' },
];
const WORLD_TECH = [
  { label: 'Graphite', hex: '#2a2d33' },
  { label: 'Silver', hex: '#b5bac1' },
  { label: 'Chalk', hex: '#e6e2d8' },
];
const WORLD_SIGNAL = [
  { label: 'Signal Red', hex: '#c23f3a' },
  { label: 'Taxi Yellow', hex: '#d8b23c' },
  { label: 'Ocean Blue', hex: '#1f5c9e' },
  { label: 'Chalk', hex: '#e8e4da' },
];
const WORLD_BLUE = [
  { label: 'Sky Blue', hex: '#7fb3d5' },
  { label: 'Cobalt', hex: '#3d6fa8' },
  { label: 'Ivory', hex: '#ece7dd' },
];
const WORLD_TILE = [
  { label: 'Carrara', hex: '#e8e5de' },
  { label: 'Sandstone', hex: '#cabfa9' },
  { label: 'Slate', hex: '#5f666f' },
  { label: 'Blush Terrazzo', hex: '#d8c3b4' },
];
const WORLD_PALETTES = {
  timber: WORLD_TIMBER,
  fabric: WORLD_FABRIC,
  steel: WORLD_STEEL,
  concrete: WORLD_CONCRETE,
  brick: WORLD_BRICK,
  greenery: WORLD_GREENERY,
  stone: WORLD_STONE,
  club: WORLD_CLUB,
  paint: WORLD_PAINT,
  floor: WORLD_FLOOR,
  tech: WORLD_TECH,
  signal: WORLD_SIGNAL,
  blue: WORLD_BLUE,
  tile: WORLD_TILE,
};


/* World Asset Pack sheets 02 (living room) and 04 (kitchen & bath): the first swatch is the sheet colour. */
const WP = (...pairs) => pairs.map(([label, hex]) => ({ label, hex }));
const HOME_CHARCOAL = ['Charcoal', '#3e4046'];
const HOME_LIGHT_GREY = ['Light Grey', '#a9aaad'];
const HOME_OAT = ['Oat', '#d8cfc1'];
const HOME_LAVENDER = ['Lavender', '#a892cc'];
const HOME_OAK = ['Natural Oak', '#c48f58'];
const HOME_WALNUT = ['Smoked Walnut', '#7a5638'];
const HOME_CHALK = ['Chalk White', '#ecebe8'];
const HOME_BLACK = ['Matte Black', '#1f2024'];
const HOME_BRASS = ['Brushed Brass', '#b59a63'];
const HOME_CHROME = ['Chrome', '#c9ccd1'];
const HOME_STEEL = ['Brushed Steel', '#b9bcc1'];
const WORLD_HOME_PALETTES = {
  sofa_charcoal: WP(HOME_CHARCOAL, HOME_LIGHT_GREY, HOME_OAT, HOME_LAVENDER),
  sofa_grey: WP(HOME_LIGHT_GREY, HOME_CHARCOAL, HOME_OAT, HOME_LAVENDER),
  leather_black: WP(['Black Leather', '#222327'], ['Cognac', '#8a5532'], ['Chalk', '#e4ded3']),
  fabric_lavender: WP(HOME_LAVENDER, ['Blush', '#dfa7b4'], ['Sky Blue', '#8fb6d6'], HOME_CHARCOAL),
  frame_black: WP(HOME_BLACK, HOME_BRASS, HOME_CHROME),
  home_oak: WP(HOME_OAK, HOME_WALNUT, ['Pale Ash', '#dcc9ab'], HOME_CHALK),
  console_black: WP(HOME_BLACK, HOME_OAK, HOME_CHALK),
  tv_black: WP(['Black', '#18191c'], ['Silver', '#b5bac1']),
  table_white: WP(['Chalk', '#ebe8e3'], HOME_OAK, HOME_BLACK),
  rug_graphite: WP(['Graphite', '#7b7b80'], ['Oat', '#cfc4b4'], ['Blush', '#d9a9b7']),
  rug_sand: WP(['Sand', '#bba68f'], ['Dove Grey', '#9a9a9d'], ['Lavender', '#b6a7d6']),
  console_white: WP(HOME_CHALK, HOME_OAK, HOME_BLACK),
  pouf_charcoal: WP(['Charcoal', '#3b3c41'], HOME_LAVENDER, ['Blush', '#dfa7b4'], HOME_OAT),
  kitchen_white: WP(['Soft White', '#d5d2cb'], ['Sage', '#8ea08a'], ['Navy', '#2f3d55'], ['Matte Black', '#2a2b2f']),
  appliance_steel: WP(HOME_STEEL, ['Matte Black', '#2a2b2f'], HOME_CHALK),
  stool_teak: WP(['Teak', '#9a5a2e'], HOME_OAK, HOME_WALNUT),
  china_white: WP(['Gloss White', '#e9e8e4'], ['Matte Black', '#2a2b2f'], ['Stone Grey', '#bdbab3']),
  tile_white: WP(['White Tray', '#f2f2f0'], ['Stone Tray', '#c9c4bb'], ['Black Tray', '#2a2b2f']),
  mirror_black: WP(HOME_BLACK, HOME_BRASS, HOME_CHROME),
  metal_chrome: WP(HOME_CHROME, ['Brass', '#c2a26a'], HOME_BLACK),
  towel_grey: WP(['Dove Grey', '#86888c'], HOME_CHALK, ['Blush', '#dfa7b4'], ['Sky Blue', '#8fb6d6']),
  shelf_white: WP(HOME_CHALK, HOME_OAK, HOME_BLACK),
  // Nature sheet 10.
  foliage: WP(['Leaf Green', '#3d6b25'], ['Deep Forest', '#2f5a2a'], ['Olive', '#74824b'], ['Autumn Amber', '#a9702f']),
  foliage_light: WP(['Fresh Green', '#4f8228'], ['Leaf Green', '#3d6b25'], ['Olive', '#74824b'], ['Autumn Amber', '#a9702f']),
  foliage_palm: WP(['Palm Green', '#457a26'], ['Deep Green', '#33642a'], ['Olive', '#74824b']),
  rock: WP(['Weathered Grey', '#706b64'], ['Sandstone', '#b3a183'], ['Basalt', '#55575b']),
  planter_timber: WP(['Cedar', '#8a5a34'], ['Weathered Teak', '#a07a52'], ['Charred Black', '#2f2a26']),
  // Street props sheet 08.
  hydrant_pink: WP(['Candy Pink', '#e8789f'], ['Signal Red', '#c23f3a'], ['Safety Yellow', '#e3b23c']),
  postbox_blue: WP(['Post Blue', '#2b62c4'], ['Royal Red', '#b8312f'], ['Forest Green', '#2f5a3a']),
  // Building exteriors sheet 09.
  render_chalk: WP(['Pale Render', '#e3ddd5'], ['Warm Greige', '#c8c1b3'], ['Sandstone', '#cdbb9e']),
  render_white: WP(['White Render', '#ecebe7'], ['Pale Render', '#e3ddd5'], ['Warm Greige', '#c8c1b3']),
  render_taupe: WP(['Taupe Render', '#b8aea4'], ['Pale Render', '#e3ddd5'], ['Slate Render', '#8d949b']),
  render_charcoal: WP(['Charcoal', '#2f3034'], ['Graphite', '#4a4c51'], ['Taupe Render', '#b8aea4']),
  awning_lilac: WP(['Lilac', '#b59ae0'], ['Candy Pink', '#ee8fb0'], ['Sky Blue', '#8fb6d6']),
  awning_black: WP(['Matte Black', '#1d1e21'], ['Charcoal', '#3e4046'], ['Forest Green', '#2f5a3a']),
  // Wave 0 polish.
  cushion_grey: WP(['Stone Grey', '#9d9b97'], ['Charcoal', '#4a4c51'], ['Oat', '#d8cfc1'], ['Blush', '#e6b7c4']),
  rug_taupe: WP(['Taupe', '#8f877b'], ['Stone', '#c9c2b6'], ['Charcoal', '#4a4c51']),
  clock_black: WP(['Matte Black', '#1f2024'], ['Natural Oak', '#c48f58'], ['Chalk White', '#ecebe8']),
  // Lighting sheet 05.
  light_white: WP(['Warm White', '#e9e7e2'], ['Matte Black', '#2a2b2f'], ['Brushed Brass', '#b59a63']),
  light_black: WP(['Matte Black', '#1f2024'], ['Brushed Brass', '#b59a63'], ['Chalk White', '#ecebe8']),
  light_ceramic: WP(['Pale Ceramic', '#e4e0d8'], ['Sage', '#9fb09a'], ['Terracotta', '#c0663f']),
  light_warm: WP(['Warm White', '#ffcf8a'], ['Amber', '#ffb15c'], ['Cool White', '#dbe9ff']),
  neon_pink: WP(['Neon Pink', '#ff5fae'], ['Neon Blue', '#5a8dff'], ['Neon Violet', '#a46bff']),
  neon_blue: WP(['Neon Blue', '#4f86ff'], ['Neon Pink', '#ff5fae'], ['Neon Violet', '#a46bff']),
  light_steel: WP(['Brushed Steel', '#a9adb2'], ['Matte Black', '#1f2024'], ['Brushed Brass', '#b59a63']),
  // Plants & decor sheet 06.
  foliage_house: WP(['Leaf Green', '#3c6b2b'], ['Deep Forest', '#2c5228'], ['Olive', '#6b7a3a']),
  foliage_succulent: WP(['Jade', '#4f7f38'], ['Blue Agave', '#6f9a8a'], ['Blush', '#a07a6a']),
  foliage_snake: WP(['Snake Green', '#2e5a2a'], ['Deep Forest', '#24452a'], ['Olive', '#5a6a32']),
  foliage_fern: WP(['Fern Green', '#4d8a30'], ['Leaf Green', '#3c6b2b'], ['Olive', '#6b7a3a']),
  speaker_black: WP(['Matte Black', '#232427'], ['Graphite', '#4a4c51'], ['Chalk White', '#ecebe8']),
  walnut_top: WP(['Walnut', '#8a5634'], ['Natural Oak', '#c48f58'], ['Matte Black', '#2a2b2f']),
  // Interior structure sheet 01.
  door_black: WP(['Matte Black', '#232427'], ['Charcoal', '#3e4046'], ['Chalk White', '#ecebe8']),
  oak_tread: WP(['Natural Oak', '#c48f58'], ['Smoked Walnut', '#7a5638'], ['Pale Ash', '#d9bf98']),
  // Rooftop & patio sheet 12.
  trough_concrete: WP(['Pale Concrete', '#cfcac2'], ['Warm Greige', '#c8c1b3'], ['Charcoal', '#4a4c51']),
  terracotta: WP(['Terracotta', '#c0663f'], ['Chalk White', '#ecebe8'], ['Matte Black', '#1f2024']),
  firepit_black: WP(['Matte Black', '#2a2b2f'], ['Corten', '#8a4a2a'], ['Graphite', '#4a4c51']),
  grill_black: WP(['Matte Black', '#232427'], ['Brushed Steel', '#9fa3a8'], ['Navy', '#26344a']),
  umbrella_blue: WP(['Cornflower Blue', '#5f8bc8'], ['Ecru', '#e4dccb'], ['Sage', '#97ab8a'], ['Candy Pink', '#ee8fb0']),
  // Lounge sheet 11 stools.
  stool_grey: WP(['Charcoal Weave', '#56585d'], ['Slate Weave', '#6a7683'], ['Oat Canvas', '#ded5c4'], ['Blush Linen', '#dfa7b4']),
  stool_cognac: WP(['Cognac Leather', '#7b4a2b'], ['Black Leather', '#222327'], ['Oxblood', '#5a2326']),
  stool_black: WP(['Matte Black', '#1f2024'], ['Charcoal', '#3e4046'], ['Cognac', '#7b4a2b']),
};

// [id, name, category, subcategory, [w, d], price, kind, params, palette, description, layer?, extra?]
const WORLD_SET = [
  // Patio and outdoor living (16)
  ['patio_table_dining', 'Teak Slat Dining Table', 'outdoor', 'props', [2, 1], 320, 'patio_table', { variant: 'dining' }, 'timber', 'Slatted teak dining table on a black powder-coated steel frame.'],
  ['patio_chair_slat', 'Slatted Garden Armchair', 'outdoor', 'props', [1, 1], 150, 'patio_armchair', { variant: 'slat' }, 'timber', 'Open-frame garden armchair with timber slats and a steel frame.'],
  ['patio_chair_lounge', 'Cushion Lounge Armchair', 'outdoor', 'props', [1, 1], 210, 'patio_armchair', { variant: 'lounge' }, 'cushion_grey', 'Deep lounge chair with a thick upholstered seat and back.'],
  ['patio_sofa', 'Two-Tone Outdoor Sofa', 'outdoor', 'props', [2, 1], 420, 'patio_sofa', {}, 'fabric', 'Black steel garden sofa with blue, pink and violet cushions.'],
  ['patio_coffee_table', 'Slat Coffee Table', 'outdoor', 'props', [1, 1], 190, 'patio_table', { variant: 'coffee' }, 'timber', 'Low slatted timber coffee table with a welded steel base.'],
  ['patio_umbrella', 'Blue Patio Umbrella', 'outdoor', 'props', [2, 2], 180, 'rooftop_umbrella', {}, 'umbrella_blue', 'Eight-panel market umbrella on a timber pole and square cast base.'],
  ['sun_lounger', 'Sun Lounger', 'outdoor', 'props', [2, 1], 260, 'sun_lounger', {}, 'cushion_grey', 'Reclining sun lounger with a raised backrest and steel runners.'],
  ['trough_planter', 'Concrete Trough Planter', 'outdoor', 'props', [1, 1], 170, 'rooftop_agave_trough', {}, 'trough_concrete', 'Open cast concrete trough planted with a full spiked agave rosette.'],
  ['potted_ficus', 'Terracotta Potted Ficus', 'outdoor', 'props', [1, 1], 90, 'rooftop_ficus', {}, 'terracotta', 'Bushy small-leaved ficus standard in a terracotta pot.'],
  ['fire_pit', 'Round Fire Pit', 'outdoor', 'props', [1, 1], 340, 'rooftop_fire_pit', {}, 'firepit_black', 'Black steel drum fire pit on a recessed plinth, with lava rocks and a live flame.'],
  ['patio_grill', 'Outdoor Grill', 'outdoor', 'props', [1, 1], 380, 'rooftop_grill', {}, 'grill_black', 'Black cart gas grill with a rounded hood, two-door cabinet and side shelf.'],
  ['patio_bench', 'Slat Garden Bench', 'outdoor', 'props', [2, 1], 240, 'park_bench', { variant: 'timber', back: false }, 'timber', 'Backless slatted bench on a slim steel frame.'],
  ['patio_balustrade', 'Glass Balustrade Panel', 'outdoor', 'structures', [2, 1], 290, 'glass_balustrade', {}, 'concrete', 'Frameless glass balustrade on a cast concrete plinth.'],
  ['patio_string_lights', 'String Light Pole', 'outdoor', 'props', [3, 1], 120, 'rooftop_festoon_pole', {}, 'firepit_black', 'Black festoon pole carrying a scalloped run of seven warm bulbs.'],
  ['patio_side_table', 'Drinks Side Table', 'outdoor', 'props', [1, 1], 110, 'patio_table', { variant: 'side' }, 'timber', 'Small slat side table set with a pitcher and two glasses.'],
  ['patio_rug', 'Outdoor Rug', 'outdoor', 'props', [3, 2], 150, 'rug', { variant: 'flat', width: 2.8, depth: 1.9 }, 'rug_taupe', 'Flat-weave outdoor rug with a simple contrast border.', 'rug'],

  // Nightclub, bar and stage (23)
  ['bar_counter_pink', 'LED Bar Counter (Pink)', 'nightlife', 'entry', [3, 1], 680, 'bar_counter', { led: '#ff2f9a', width: 3 }, 'club', 'Dark timber bar counter with a recessed pink LED channel.'],
  ['bar_counter_violet', 'LED Bar Counter (Violet)', 'nightlife', 'entry', [3, 1], 680, 'bar_counter', { led: '#a855f7', width: 3 }, 'club', 'Dark timber bar counter with a violet LED wash.'],
  ['bottle_shelf', 'Back-Bar Bottle Shelf', 'nightlife', 'entry', [1, 1], 320, 'bottle_shelf', {}, 'club', 'Open bottle display with lit blue and pink bottles.'],
  ['bar_stool_fabric', 'Fabric Bar Stool', 'nightlife', 'club_seating', [1, 1], 180, 'bar_stool', { variant: 'fabric' }, 'stool_grey', 'Padded dark grey bar stool with a low back, gas lift, footring and black disc base.'],
  ['bar_stool_leather', 'Leather Bar Stool', 'nightlife', 'club_seating', [1, 1], 210, 'bar_stool', { variant: 'leather' }, 'stool_cognac', 'Brown leather bar stool with a low back on a chrome gas-lift column and footring.'],
  ['bar_stool_black', 'Black Bar Stool', 'nightlife', 'club_seating', [1, 1], 190, 'bar_stool', { variant: 'black' }, 'stool_black', 'All-black padded bar stool with a low back, footring and disc base.'],
  ['dj_booth', 'DJ Booth Console', 'nightlife', 'dj', [3, 1], 720, 'club_dj_booth', {}, 'club', 'Black DJ booth with a steel trim band, a recessed controller deck and a booth monitor.'],
  ['dj_controller', 'DJ Controller', 'nightlife', 'dj', [2, 1], 380, 'dj_deck', { variant: 'controller' }, 'steel', 'Two-channel controller with jog wheels and channel faders.'],
  ['dj_turntable', 'Turntable Deck', 'nightlife', 'dj', [1, 1], 240, 'dj_deck', { variant: 'turntable' }, 'steel', 'Single direct-drive turntable with a chrome tonearm.'],
  ['dj_mixer', 'Mixer Deck', 'nightlife', 'dj', [1, 1], 220, 'dj_deck', { variant: 'mixer' }, 'steel', 'Compact single-deck controller with one jog platter and a strip of effect knobs.'],
  ['stage_low', 'Low Stage Platform', 'nightlife', 'stage', [4, 2], 420, 'stage_platform', { width: 4, depth: 2, height: 0.3 }, 'steel', 'Low black stage deck for dance floors and DJ risers.'],
  ['stage_step', 'Stage with Step', 'nightlife', 'stage', [4, 2], 480, 'stage_platform', { variant: 'step', width: 4, depth: 2, height: 0.35 }, 'steel', 'Stage deck with an integrated front step.'],
  ['stage_main', 'Main Stage Platform', 'nightlife', 'stage', [5, 3], 560, 'stage_platform', { width: 5, depth: 3, height: 0.45 }, 'steel', 'Full-height performance stage for bands and events.'],
  ['stage_cube_small', 'Small Stage Cube', 'nightlife', 'stage', [1, 1], 120, 'stage_platform', { variant: 'cube', width: 0.8, depth: 0.8, height: 0.4 }, 'steel', 'Small black riser cube for monitors and props.'],
  ['stage_cube', 'Stage Cube', 'nightlife', 'stage', [1, 1], 140, 'stage_platform', { variant: 'cube', width: 1, depth: 1, height: 0.45 }, 'steel', 'Square black podium for dancers and displays.'],
  ['stage_block', 'Stage Block', 'nightlife', 'stage', [2, 1], 180, 'stage_platform', { variant: 'cube', width: 1.6, depth: 1.1, height: 0.45 }, 'steel', 'Wide low block used to build tiered stage runs.'],
  ['club_stairs', 'Club Step Unit', 'nightlife', 'stage', [2, 1], 260, 'club_stairs', {}, 'steel', 'Three-step black access stair for stage platforms.'],
  ['stanchion_violet', 'Violet Rope Stanchions', 'nightlife', 'entry', [2, 1], 130, 'stanchion_pair', { rope: '#8b3fd6' }, 'club', 'Pair of brass stanchions with a violet rope.'],
  ['stanchion_pink', 'Pink Rope Stanchions', 'nightlife', 'entry', [2, 1], 130, 'stanchion_pair', { rope: '#e0418f' }, 'club', 'Pair of brass stanchions with a pink rope.'],
  ['club_sofa', 'Curved Leather Sofa', 'nightlife', 'club_seating', [3, 2], 890, 'club_sofa', {}, 'leather_black', 'Half-round black leather banquette with a channel-tufted back, for VIP booths.'],
  ['cocktail_table', 'Cocktail Table', 'nightlife', 'club_seating', [1, 1], 180, 'cocktail_table', {}, 'steel', 'Round bar-height table on a weighted column base.'],
  ['pa_speaker', 'PA Speaker', 'nightlife', 'dj', [1, 1], 320, 'pa_speaker', {}, 'steel', 'Two-way PA cabinet with a horn tweeter over a big woofer.'],
  ['stage_spot', 'Stage Spotlight', 'nightlife', 'lighting', [1, 1], 160, 'stage_spot', {}, 'steel', 'Stage spotlight in a yoke on a short pole and disc base, with a warm glowing lens.'],

  // Landscaping (16)
  ['tree_broadleaf', 'Broadleaf Street Tree', 'plants_rugs', 'plants', [3, 3], 260, 'nature_tree', { variant: 'broadleaf' }, 'foliage', 'Full-crown shade tree for boulevards and courtyards.'],
  ['tree_oval', 'Upright Shade Tree', 'plants_rugs', 'plants', [2, 2], 240, 'nature_tree', { variant: 'oval' }, 'foliage', 'Narrow upright tree for tight streets and planters.'],
  ['tree_young', 'Young Ornamental Tree', 'plants_rugs', 'plants', [2, 2], 160, 'nature_tree', { variant: 'young' }, 'foliage_light', 'Slender young tree with a light open canopy.'],
  ['palm_tree', 'Palm Tree', 'plants_rugs', 'plants', [2, 2], 280, 'nature_tree', { variant: 'palm' }, 'foliage_palm', 'Ringed palm trunk with a crown of arching fronds.'],
  ['cycad', 'Dwarf Cycad', 'plants_rugs', 'plants', [1, 1], 110, 'nature_tree', { variant: 'cycad' }, 'foliage_palm', 'Low spiky cycad for beds and planter edges.'],
  ['shrub_round', 'Rounded Shrub', 'plants_rugs', 'plants', [1, 1], 70, 'nature_shrub', { variant: 'round' }, 'foliage', 'Clipped rounded shrub with layered foliage.'],
  ['shrub_low', 'Low Spreading Shrub', 'plants_rugs', 'plants', [1, 1], 65, 'nature_shrub', { variant: 'low' }, 'foliage', 'Low spreading ground shrub for borders.'],
  ['hedge_block', 'Clipped Hedge Block', 'plants_rugs', 'plants', [2, 1], 120, 'nature_shrub', { variant: 'hedge', width: 1.8, height: 0.95 }, 'foliage', 'Square-clipped hedge run with a soft top.'],
  ['flower_pink', 'Pink Flowering Shrub', 'plants_rugs', 'plants', [1, 1], 85, 'nature_flowers', { variant: 'pink' }, 'foliage', 'Mound of green with dense pink blossom.'],
  ['lavender', 'Lavender Clump', 'plants_rugs', 'plants', [1, 1], 55, 'nature_flowers', { variant: 'lavender' }, 'foliage', 'Upright lavender with violet flower spikes.'],
  ['wildflower_bed', 'Wildflower Patch', 'plants_rugs', 'plants', [1, 1], 60, 'nature_flowers', { variant: 'wildflower' }, 'foliage', 'Mixed low wildflowers for informal planting.'],
  ['boulder_large', 'Landscape Boulder', 'plants_rugs', 'plants', [1, 1], 140, 'nature_boulder', {}, 'rock', 'Single weathered boulder for beds and verges.'],
  ['rock_cluster', 'Rock Cluster', 'plants_rugs', 'plants', [1, 1], 120, 'nature_boulder', { variant: 'cluster' }, 'rock', 'Grouped stones for a natural landscape break.'],
  ['stepping_stone', 'Stepping Stone', 'plants_rugs', 'plants', [1, 1], 40, 'nature_stepping_stone', {}, 'rock', 'Flat cut stone slab for garden paths.'],
  ['herb_planter', 'Timber Herb Planter', 'plants_rugs', 'plants', [1, 1], 95, 'nature_herb_planter', {}, 'planter_timber', 'Slatted timber planter box filled with herbs.'],
  ['grass_tuft', 'Ornamental Grass Tuft', 'plants_rugs', 'plants', [1, 1], 45, 'nature_grass', {}, 'foliage', 'Fountain of fine grass blades for planting edges.'],

  // Shopfronts and building kit (18)
  ['shop_modern_grey', 'Modern Glass Shopfront', 'buildings', 'storefronts', [4, 2], 1800, 'ext_shop_block', { variant: 'modern_grey' }, 'render_chalk', 'Deep single-storey shop block in pale render with a dark glazed bay, glass door, grey plinth and coping.'],
  ['shop_brick_awning', 'Brick Shop with Awning', 'buildings', 'storefronts', [4, 2], 1800, 'ext_shop_block', { variant: 'brick_awning' }, 'brick', 'Brick shop block with a stone plinth, dark glazing and a pink box awning.'],
  ['shop_grey_door', 'Grey Shopfront with Door', 'buildings', 'storefronts', [4, 2], 1700, 'ext_shop_block', { variant: 'grey_door' }, 'render_white', 'White render shop block with a dark grey band and plinth, a wide window and a glazed door.'],
  ['shop_brick_two_storey', 'Two-Storey Brick Shopfront', 'buildings', 'storefronts', [4, 2], 3400, 'ext_shop_block', { variant: 'brick_two_storey' }, 'brick', 'Tall brick shop block with a gridded transom window, centre door and stone plinth.'],
  ['shop_wide_window', 'Wide Window Shopfront', 'buildings', 'storefronts', [4, 2], 1600, 'ext_shop_block', { variant: 'wide_window' }, 'render_taupe', 'Low taupe frontage block opened up with a deep four-pane window.'],
  ['shop_concrete_door', 'Concrete Frontage with Recessed Door', 'buildings', 'storefronts', [4, 2], 1700, 'ext_shop_block', { variant: 'concrete_door' }, 'render_taupe', 'Taupe frontage block with a black recessed door beside a dark slatted panel.'],
  ['shop_narrow', 'Narrow Shopfront', 'buildings', 'storefronts', [3, 2], 1500, 'ext_shop_block', { variant: 'narrow_shop', width: 3 }, 'render_taupe', 'Compact panelled shop block with two tall windows and a solid door.'],
  ['shop_glass_front', 'Full Glass Frontage', 'buildings', 'storefronts', [4, 2], 1900, 'ext_shop_block', { variant: 'glass_front' }, 'render_taupe', 'Taupe frontage block with a wide window and a glazed door bay either side of a pilaster.'],
  ['roof_parapet', 'Parapet Roof', 'buildings', 'commercial', [4, 3], 420, 'ext_roof', {}, 'render_chalk', 'Flat roof with a capped parapet wall and a rooftop plant box.'],
  ['roof_flat_slab', 'Flat Roof Slab', 'buildings', 'commercial', [4, 3], 320, 'ext_roof', { variant: 'slab' }, 'render_chalk', 'Plain flat roof slab with a dark capping.'],
  ['awning_purple', 'Purple Angled Awning', 'buildings', 'storefronts', [3, 1], 260, 'ext_awning', {}, 'awning_lilac', 'Lilac box awning with closed sides and a deep front valance.'],
  ['awning_black', 'Black Angled Awning', 'buildings', 'storefronts', [3, 1], 240, 'ext_awning', {}, 'awning_black', 'Matte black box awning with closed sides and a deep front valance.'],
  ['shutter_grey', 'Grey Roller Shutter', 'buildings', 'storefronts', [3, 1], 380, 'ext_shutter_bay', { tone: 'grey' }, 'render_taupe', 'Garage bay in a taupe surround with a grey sectional shutter.'],
  ['shutter_black', 'Black Roller Shutter', 'buildings', 'storefronts', [3, 1], 380, 'ext_shutter_bay', { tone: 'black' }, 'render_charcoal', 'Garage bay in a charcoal surround with a black sectional shutter.'],
  ['entry_door_black', 'Black Entry Door', 'buildings', 'storefronts', [1, 1], 260, 'ext_door_bay', {}, 'render_charcoal', 'Tall charcoal door bay with a black door, chrome pull and transom light.'],
  ['rooftop_rail', 'Rooftop Terrace Rail', 'buildings', 'commercial', [3, 1], 240, 'ext_rail_upstand', {}, 'render_taupe', 'Capped concrete upstand carrying a black terrace railing.'],
  ['water_tank', 'Rooftop Water Tank', 'buildings', 'commercial', [2, 2], 300, 'ext_tank_pedestal', {}, 'render_chalk', 'Black rooftop water tank with a domed lid on a rendered pedestal.'],
  ['window_panel', 'Large Framed Window', 'buildings', 'storefronts', [2, 1], 300, 'ext_window_bay', { width: 2.2, height: 2.0 }, 'render_taupe', 'Rendered window bay with a black three-pane window and stone sill.', 'wall'],

  // Street furniture (16)
  ['lamp_modern', 'Modern Street Lamp', 'roads', 'lighting', [1, 1], 380, 'street_lamp', { variant: 'modern' }, 'steel', 'Tall street lamp with a curved arm and flat LED head.'],
  ['lamp_lantern', 'Lantern Lamp Post', 'roads', 'lighting', [1, 1], 340, 'street_lamp', { variant: 'lantern', height: 3.8 }, 'steel', 'Traditional lantern head on a slim cast post.'],
  ['traffic_light', 'Traffic Signal', 'roads', 'street_furniture', [1, 1], 520, 'traffic_light', {}, 'signal', 'Three-aspect signal head on a galvanised post.'],
  ['bench_timber', 'Timber Park Bench', 'roads', 'street_furniture', [2, 1], 280, 'park_bench', { variant: 'timber' }, 'timber', 'Slatted timber bench with a steel frame and armrests.'],
  ['bench_metal', 'Metal Park Bench', 'roads', 'street_furniture', [2, 1], 250, 'park_bench', { variant: 'metal' }, 'steel', 'All-metal bench for plazas and transit stops.'],
  ['bin_round', 'Round Litter Bin', 'roads', 'street_furniture', [1, 1], 90, 'litter_bin', { variant: 'round' }, 'steel', 'Round street bin with an open top and side aperture.'],
  ['bin_square', 'Square Litter Bin', 'roads', 'street_furniture', [1, 1], 90, 'litter_bin', { variant: 'square' }, 'steel', 'Square litter bin with a hooded opening.'],
  ['hydrant', 'Fire Hydrant', 'roads', 'street_furniture', [1, 1], 140, 'fire_hydrant', {}, 'hydrant_pink', 'Street fire hydrant with twin side outlets.'],
  ['bus_shelter', 'Bus Shelter', 'roads', 'street_furniture', [4, 2], 1600, 'bus_shelter', {}, 'steel', 'Glazed bus shelter with a timber bench and route panel.'],
  ['mailbox', 'Post Box', 'roads', 'street_furniture', [1, 1], 160, 'mailbox', {}, 'postbox_blue', 'Blue collection post box with an arched top and chute door, on four short legs.'],
  ['street_sign', 'Street Sign Post', 'roads', 'street_furniture', [1, 1], 180, 'street_sign', { variant: 'plates' }, 'signal', 'Twin street name plates on a slim post.'],
  ['road_sign', 'Round Road Sign', 'roads', 'street_furniture', [1, 1], 90, 'street_sign', { variant: 'round' }, 'signal', 'Round sign on a galvanised post.'],
  ['fence_metal', 'Metal Fence Section', 'roads', 'street_furniture', [2, 1], 220, 'fence_section', { variant: 'metal' }, 'steel', 'Vertical bar railing section with a top and bottom rail.'],
  ['fence_timber', 'Post-and-Rail Fence', 'roads', 'street_furniture', [2, 1], 200, 'fence_section', { variant: 'timber' }, 'timber', 'Timber post-and-rail fence for parks and verges.'],
  ['bike_rack', 'Bike Rack', 'roads', 'street_furniture', [1, 1], 120, 'bike_rack', {}, 'steel', 'Inverted-U cycle hoop with floor plates.'],
  ['bollard', 'Steel Bollard', 'roads', 'street_furniture', [1, 1], 60, 'bollard', {}, 'steel', 'Stainless bollard with a domed cap.'],

  // Roads and ground tiles (16)
  ['ground_road_dashed', 'Road Tile (Lane Line)', 'roads', 'roads', [4, 4], 60, 'ground_tile', { variant: 'road_dashed' }, 'steel', 'Four-metre asphalt tile with a broken white lane line.'],
  ['ground_road_double', 'Road Tile (Double Yellow)', 'roads', 'roads', [4, 4], 60, 'ground_tile', { variant: 'road_double' }, 'steel', 'Asphalt tile with double yellow centre lines.'],
  ['ground_road_corner', 'Road Tile (Turn Markings)', 'roads', 'roads', [4, 4], 60, 'ground_tile', { variant: 'road_corner' }, 'steel', 'Asphalt tile with corner guide markings.'],
  ['ground_intersection', 'Road Tile (Intersection)', 'roads', 'roads', [4, 4], 80, 'ground_tile', { variant: 'intersection' }, 'steel', 'Four-way junction tile with zebra approaches.'],
  ['ground_crosswalk', 'Road Tile (Crossing)', 'roads', 'roads', [4, 4], 60, 'ground_tile', { variant: 'crosswalk' }, 'steel', 'Zebra crossing tile on asphalt.'],
  ['ground_paving', 'Paving Tile', 'roads', 'sidewalks', [4, 4], 45, 'ground_tile', { variant: 'paving' }, 'concrete', 'Large concrete paving slabs with tight joints.'],
  ['ground_paving_kerb', 'Paving Tile with Kerb', 'roads', 'sidewalks', [4, 4], 55, 'ground_tile', { variant: 'paving_kerb' }, 'concrete', 'Paving tile finished with a raised kerb edge.'],
  ['ground_kerb', 'Kerb Strip', 'roads', 'sidewalks', [4, 4], 35, 'ground_tile', { variant: 'kerb' }, 'concrete', 'Straight kerb unit for road edges.'],
  ['ground_grass', 'Grass Tile', 'roads', 'roads', [4, 4], 30, 'ground_tile', { variant: 'grass' }, 'greenery', 'Even grass tile for verges and lawns.'],
  ['ground_dirt', 'Soil Tile', 'roads', 'roads', [4, 4], 25, 'ground_tile', { variant: 'dirt' }, 'stone', 'Bare soil tile for beds and building plots.'],
  ['ground_slab', 'Concrete Slab Tile', 'roads', 'sidewalks', [4, 4], 45, 'ground_tile', { variant: 'slab' }, 'concrete', 'Large poured concrete slab with an expansion joint.'],
  ['ground_herringbone', 'Herringbone Paver Tile', 'roads', 'sidewalks', [4, 4], 55, 'ground_tile', { variant: 'herringbone' }, 'timber', 'Herringbone brick pavers for plazas.'],
  ['ground_brick', 'Brick Paver Tile', 'roads', 'sidewalks', [4, 4], 55, 'ground_tile', { variant: 'brick_paving' }, 'brick', 'Running-bond red brick paving.'],
  ['ground_manhole', 'Manhole Tile', 'roads', 'roads', [4, 4], 50, 'ground_tile', { variant: 'manhole' }, 'steel', 'Asphalt tile with a cast iron manhole cover.'],
  ['ground_grass_edge', 'Grass and Paving Tile', 'roads', 'roads', [4, 4], 40, 'ground_tile', { variant: 'grass_edge' }, 'greenery', 'Half grass, half paving tile for soft edges.'],
  ['ground_road_lane', 'Road Tile (Bus Lane)', 'roads', 'roads', [4, 4], 65, 'ground_tile', { variant: 'road_lane' }, 'steel', 'Asphalt tile with a painted blue lane.'],

  // Indoor plants, prints and electronics (18)
  ['fig_plant', 'Fiddle-Leaf Fig', 'plants_rugs', 'plants', [1, 1], 130, 'decor_plant', { variant: 'fig' }, 'foliage_house', 'Tall, full fiddle-leaf fig in a pale ceramic pot.'],
  ['monstera', 'Monstera in Terracotta', 'plants_rugs', 'plants', [1, 1], 120, 'decor_plant', { variant: 'monstera' }, 'foliage_house', 'Bushy split-leaf monstera in a warm terracotta pot.'],
  ['succulent', 'Succulent Pot', 'plants_rugs', 'plants', [1, 1], 45, 'decor_plant', { variant: 'succulent' }, 'foliage_succulent', 'Small rosette succulent in a grey pot.'],
  ['hanging_pothos', 'Hanging Pothos', 'plants_rugs', 'plants', [1, 1], 95, 'decor_hanging_plant', {}, 'foliage_house', 'Pothos in a hanging bowl on black cords, with trailing vines.'],
  ['snake_plant', 'Snake Plant', 'plants_rugs', 'plants', [1, 1], 85, 'decor_plant', { variant: 'snake' }, 'foliage_snake', 'Upright banded snake plant with yellow edges in a matte black pot.'],
  ['print_pink', 'Pink Abstract Print', 'decor', 'art', [1, 1], 120, 'art_print', { variant: 'pink' }, 'club', 'Framed abstract with pink, blue and violet forms.', 'wall'],
  ['print_mono', 'Monochrome Abstract Print', 'decor', 'art', [1, 1], 120, 'art_print', { variant: 'mono' }, 'paint', 'Framed black-and-cream geometric composition.', 'wall'],
  ['print_landscape', 'Minimal Landscape Print', 'decor', 'art', [1, 1], 120, 'art_print', { variant: 'landscape' }, 'paint', 'Framed minimal landscape in soft grey tones.', 'wall'],
  ['wall_clock', 'Wall Clock', 'decor', 'art', [1, 1], 90, 'decor_wall_clock', {}, 'clock_black', 'Round wall clock with a thick black rim, white face and black ticks.', 'wall'],
  ['speaker_small', 'Bookshelf Speaker', 'decor', 'electronics', [1, 1], 180, 'decor_speaker', { height: 0.42 }, 'speaker_black', 'Compact bookshelf speaker with a soft-cornered cabinet and cloth grille.'],
  ['speaker_floor', 'Floor Speaker', 'decor', 'electronics', [1, 1], 260, 'decor_speaker', { height: 0.95, width: 0.3, depth: 0.32 }, 'speaker_black', 'Tall floorstanding speaker with a full-height cloth grille.'],
  ['desktop_pc', 'Desktop Computer', 'decor', 'electronics', [1, 1], 320, 'desktop_pc', {}, 'tech', 'Monitor, keyboard and mouse on a slim stand.'],
  ['potted_plant', 'Small Potted Plant', 'plants_rugs', 'plants', [1, 1], 55, 'decor_plant', { variant: 'potted' }, 'foliage_house', 'Full, leafy plant in a white pot.'],
  ['game_controller', 'Game Controller', 'decor', 'electronics', [1, 1], 45, 'game_controller', {}, 'tech', 'Twin-grip controller with thumbsticks and triggers.'],
  ['fern_plant', 'Fern in Black Pot', 'plants_rugs', 'plants', [1, 1], 60, 'decor_plant', { variant: 'fern' }, 'foliage_fern', 'Arching fern fronds in a matte black pot.'],
  ['side_stool', 'Low Side Table', 'living', 'tables', [1, 1], 85, 'decor_low_table', {}, 'walnut_top', 'Low black slab-frame side table with a walnut top.'],
  ['wooden_bowl', 'Wooden Bowl', 'decor', 'vases', [1, 1], 35, 'wooden_bowl', {}, 'timber', 'Turned wooden bowl for fruit and keys.'],
  ['squiggle', 'Abstract Squiggle Sculpture', 'decor', 'vases', [1, 1], 75, 'squiggle_sculpture', {}, 'paint', 'Small looping sculpture in matte stone finish.'],

  // Architectural modules (20)
  ['wall_panel_white', 'Painted Wall Panel', 'structure', 'walls', [1, 2], 110, 'wall_panel', { variant: 'paint' }, 'paint', 'Flat painted wall panel with a base and cornice.', 'wall'],
  ['wall_panel_brick', 'Brick Wall Panel', 'structure', 'walls', [1, 2], 120, 'wall_panel', { variant: 'brick' }, 'brick', 'Exposed brick panel with mortar courses.', 'wall'],
  ['wall_panel_wood', 'Oak Plank Wall Panel', 'structure', 'walls', [1, 2], 130, 'wall_panel', { variant: 'wood' }, 'timber', 'Vertical oak plank panel with shadow gaps.', 'wall'],
  ['wall_panel_tile', 'White Tile Wall Panel', 'structure', 'walls', [1, 2], 125, 'wall_panel', { variant: 'tile' }, 'tile', 'Glazed white tile panel for kitchens and bathrooms.', 'wall'],
  ['floor_panel_oak', 'Oak Plank Floor', 'structure', 'floors', [2, 2], 90, 'floor_panel', { variant: 'oak' }, 'floor', 'Oak floor panel laid in wide boards.'],
  ['floor_panel_concrete', 'Concrete Floor Slab', 'structure', 'floors', [2, 2], 80, 'floor_panel', { variant: 'concrete' }, 'concrete', 'Polished concrete floor slab with a control joint.'],
  ['floor_panel_checker', 'Checkerboard Tile Floor', 'structure', 'floors', [2, 2], 85, 'floor_panel', { variant: 'checker' }, 'tile', 'Classic checkerboard floor in grey and cream.'],
  ['floor_panel_stone', 'Stone Floor Slab', 'structure', 'floors', [2, 2], 95, 'floor_panel', { variant: 'stone' }, 'stone', 'Large stone slab floor with a fine joint.'],
  ['floor_panel_slate', 'Slate Floor Slab', 'structure', 'floors', [2, 2], 100, 'floor_panel', { variant: 'slate' }, 'stone', 'Dark slate floor slab with a fine joint.'],
  ['door_white', 'White Interior Door', 'structure', 'doors', [1, 1], 240, 'interior_door', {}, 'paint', 'White panelled interior door with a matching casing and black lever.', 'wall'],
  ['door_black', 'Black Interior Door', 'structure', 'doors', [1, 1], 240, 'interior_door', {}, 'door_black', 'Matte black panelled interior door with a matching casing and steel lever.', 'wall'],
  ['door_frame', 'Door Frame Opening', 'structure', 'doors', [1, 1], 140, 'door_frame', {}, 'paint', 'Painted door surround for an open doorway.', 'wall'],
  ['window_large', 'Large Two-Pane Window', 'structure', 'doors', [2, 1], 280, 'window', { width: 1.8, height: 1.6, variant: 'standard' }, 'paint', 'Square two-pane window in a black frame.', 'wall'],
  ['window_wide', 'Wide Horizontal Window', 'structure', 'doors', [2, 1], 300, 'window', { width: 1.9, height: 0.8, variant: 'standard' }, 'paint', 'Wide horizontal window for workrooms and shops.', 'wall'],
  ['stair_timber', 'Timber Stair with Handrail', 'structure', 'stairs', [2, 2], 420, 'open_stair', { steps: 4 }, 'oak_tread', 'Open stair of thick oak treads on pale stringers with a single black handrail.'],
  ['stair_deck', 'Timber Deck Steps', 'structure', 'stairs', [2, 1], 380, 'timber_base_rail', {}, 'oak_tread', 'Black bar railing standing on a stepped oak deck base.'],
  ['rail_glass_panel', 'Glass Railing Panel', 'structure', 'exterior', [2, 1], 260, 'glass_rail', {}, 'steel', 'Framed glass railing panel on a steel channel.'],
  ['rail_glass_long', 'Long Glass Balustrade', 'structure', 'exterior', [4, 1], 460, 'bar_rail', { width: 3.8 }, 'light_black', 'Long black railing with a top rail and three horizontal bars.'],
  ['plinth', 'Stone Plinth', 'structure', 'grounds', [2, 1], 180, 'plinth', {}, 'stone', 'Cast stone plinth for displays and steps.'],
  ['plinth_long', 'Long Stone Plinth', 'structure', 'grounds', [4, 1], 260, 'plinth', { width: 3.6 }, 'stone', 'Long cast stone plinth for planters and seating.'],
  ['floor_grate', 'Metal Floor Grate', 'structure', 'floors', [1, 1], 60, 'floor_grate', {}, 'steel', 'Recessed metal drainage grate.'],

  // Lighting, World Asset Pack sheet 05 (15)
  ['light_ceiling_round', 'Round Flush Ceiling Light', 'lighting', 'lighting', [1, 1], 120, 'world_light', { variant: 'ceiling_round' }, 'light_white', 'White flush drum ceiling light with a soft glowing diffuser.', 'floor', { mount: 'ceiling', walkable: true, interactive: true }],
  ['light_ceiling_panel', 'Square LED Ceiling Panel', 'lighting', 'lighting', [1, 1], 110, 'world_light', { variant: 'ceiling_panel' }, 'light_white', 'Slim white LED ceiling panel with an even glow.', 'floor', { mount: 'ceiling', walkable: true, interactive: true }],
  ['light_pendant_dome', 'Black Dome Pendant', 'lighting', 'lighting', [1, 1], 150, 'world_light', { variant: 'pendant_dome' }, 'light_black', 'Matte black dome pendant on a slim drop cord.', 'floor', { interactive: true }],
  ['light_pendant_cluster', 'Three-Pendant Cluster', 'lighting', 'lighting', [1, 1], 260, 'world_light', { variant: 'pendant_cluster' }, 'light_black', 'Three black dome pendants at staggered drops from one round canopy.', 'floor', { interactive: true }],
  ['light_floor_shade', 'Floor Lamp with White Shade', 'lighting', 'lighting', [1, 1], 140, 'world_light', { variant: 'floor_shade' }, 'light_black', 'Slim black floor lamp with a white drum shade.', 'floor', { interactive: true }],
  ['light_arc', 'Black Arc Lamp', 'lighting', 'lighting', [1, 1], 220, 'world_light', { variant: 'arc' }, 'light_black', 'Black arc floor lamp with a dome head on a round marble base.', 'floor', { interactive: true }],
  ['light_table_ceramic', 'Ceramic Table Lamp', 'lighting', 'lighting', [1, 1], 95, 'world_light', { variant: 'table_ceramic' }, 'light_ceramic', 'Pale ceramic bottle lamp with a linen drum shade.', 'floor', { interactive: true }],
  ['light_wall_sconce', 'Black Wall Sconce', 'lighting', 'lighting', [1, 1], 90, 'world_light', { variant: 'wall_sconce' }, 'light_black', 'Black box wall sconce washing light up and down.', 'wall', { interactive: true, wallHeight: 1.7 }],
  ['light_festoon', 'Festoon String Lights', 'lighting', 'lighting', [2, 1], 110, 'world_light', { variant: 'festoon' }, 'light_warm', 'Two scalloped strands of warm festoon bulbs on black cable.', 'wall', { interactive: true, wallHeight: 2.3 }],
  ['light_neon_rings', 'Neon Rings', 'lighting', 'lighting', [2, 1], 240, 'world_light', { variant: 'neon_rings' }, 'neon_pink', 'Overlapping pink and blue neon rings with soft tinted fills.', 'wall', { interactive: true, wallHeight: 1.8 }],
  ['light_neon_chevron_pink', 'Pink Neon Chevron', 'lighting', 'lighting', [1, 1], 160, 'world_light', { variant: 'neon_chevron' }, 'neon_pink', 'Pink neon chevron outline with a soft glowing fill.', 'wall', { interactive: true, wallHeight: 1.8 }],
  ['light_neon_chevron_blue', 'Blue Neon Chevron', 'lighting', 'lighting', [1, 1], 160, 'world_light', { variant: 'neon_chevron' }, 'neon_blue', 'Blue neon chevron outline with a soft glowing fill.', 'wall', { interactive: true, wallHeight: 1.8 }],
  ['light_led_bar', 'Black LED Bar Light', 'lighting', 'lighting', [2, 1], 120, 'world_light', { variant: 'led_bar' }, 'light_black', 'Matte black linear LED bar with a downward glow.', 'wall', { interactive: true, wallHeight: 2.1 }],
  ['light_desk_black', 'Black Desk Lamp', 'lighting', 'lighting', [1, 1], 80, 'world_light', { variant: 'desk_black' }, 'light_black', 'Black LED desk lamp with a curved stem and flat head.', 'floor', { interactive: true }],
  ['light_floor_reading', 'Steel Reading Floor Lamp', 'lighting', 'lighting', [1, 1], 150, 'world_light', { variant: 'floor_reading' }, 'light_steel', 'Brushed-steel reading floor lamp with a slim horizontal LED head.', 'floor', { interactive: true }],

  // Living room, World Asset Pack sheet 02 (14)
  ['sofa_charcoal', 'Charcoal Track-Arm Sofa', 'living', 'seating', [3, 1], 720, 'home_sofa', { seats: 3 }, 'sofa_charcoal', 'Three-seat charcoal sofa with soft track arms, loose cushions and small black feet.', undefined, { sittable: true, seatOffset: [0, 0.5, 0.07], seatApproach: [0, 1.1] }],
  ['sofa_grey', 'Light Grey Two-Seat Sofa', 'living', 'seating', [2, 1], 560, 'home_sofa', { seats: 2 }, 'sofa_grey', 'Two-seat light grey sofa with track arms and loose seat and back cushions.', undefined, { sittable: true, seatOffset: [0, 0.5, 0.07], seatApproach: [0, 1.1] }],
  ['armchair_leather', 'Black Leather Armchair', 'living', 'seating', [1, 1], 340, 'home_armchair', { variant: 'leather' }, 'leather_black', 'Boxy black leather armchair on slim chrome legs.', undefined, { sittable: true, seatOffset: [0, 0.48, 0.07], seatApproach: [0, 1.0] }],
  ['armchair_lavender', 'Lavender Club Chair', 'living', 'seating', [1, 1], 310, 'home_armchair', { variant: 'club' }, 'fabric_lavender', 'Rounded lavender club chair with flared arms on splayed black legs.', undefined, { sittable: true, seatOffset: [0, 0.5, 0.07], seatApproach: [0, 1.0] }],
  ['coffee_table_glass', 'Glass Box Coffee Table', 'living', 'tables', [1, 1], 240, 'home_coffee_table', { variant: 'glass' }, 'frame_black', 'Clear glass top on a slim black box frame.'],
  ['coffee_table_oak', 'Oak Waterfall Coffee Table', 'living', 'tables', [1, 1], 220, 'home_coffee_table', { variant: 'oak', width: 1.0, depth: 0.56 }, 'home_oak', 'Solid oak coffee table with a thick top folding into two slab legs.'],
  ['tv_console_black', 'Black Media Console', 'living', 'electronics', [2, 1], 280, 'home_media_console', { variant: 'black' }, 'console_black', 'Long black TV console with a closed cupboard and an open shelf bay.'],
  ['tv_flat', 'Flat-Screen TV', 'living', 'electronics', [1, 1], 650, 'home_tv', {}, 'tv_black', '55-inch flat-screen TV on two splayed feet.'],
  ['bookcase_oak', 'Oak Open Bookcase', 'living', 'living', [1, 1], 260, 'home_bookcase', {}, 'home_oak', 'Oak bookcase with four open bays and pink, blue and lavender books.'],
  ['side_table_round', 'Round Side Table', 'living', 'tables', [1, 1], 110, 'home_side_table', {}, 'table_white', 'Round white side table with a thick top on four splayed legs.'],
  ['rug_lattice', 'Grey Lattice Rug', 'plants_rugs', 'rugs', [2, 2], 180, 'home_rug', { variant: 'lattice' }, 'rug_graphite', 'Low-pile graphite rug with a pale diamond lattice.', 'rug'],
  ['rug_round_sand', 'Round Sand Rug', 'plants_rugs', 'rugs', [2, 2], 150, 'home_rug', { variant: 'round' }, 'rug_sand', 'Plain round rug in soft sand felt.', 'rug'],
  ['media_console_white', 'White Low Media Unit', 'living', 'electronics', [2, 1], 260, 'home_media_console', { variant: 'white' }, 'console_white', 'Low white media unit with two open cubbies and a flush door.'],
  ['pouf_charcoal', 'Charcoal Pouf', 'living', 'seating', [1, 1], 90, 'home_pouf', {}, 'pouf_charcoal', 'Soft square pouf in charcoal felt with a little pink LoftLife tag.', undefined, { sittable: true, seatOffset: [0, 0.4, 0], seatApproach: [0, 0.9] }],

  // Kitchen and bath, World Asset Pack sheet 04 (17)
  ['kitchen_island_doors', 'White Kitchen Island', 'kitchen', 'kitchen', [2, 1], 820, 'kitchen_island_unit', { variant: 'doors' }, 'kitchen_white', 'White three-door kitchen island with a pale stone top.'],
  ['kitchen_breakfast_bar', 'White Breakfast Counter', 'kitchen', 'kitchen', [2, 1], 700, 'kitchen_island_unit', { variant: 'bar', width: 1.6 }, 'kitchen_white', 'Breakfast counter with end panels, a plain front and a stone top.'],
  ['fridge_steel', 'Stainless Bottom-Freezer Fridge', 'kitchen', 'kitchen', [1, 1], 1400, 'kitchen_fridge_steel', {}, 'appliance_steel', 'Stainless fridge with a tall door, bottom freezer drawer and chrome bar handles.'],
  ['range_steel', 'Stainless Gas Range', 'kitchen', 'kitchen', [1, 1], 1100, 'kitchen_range_steel', {}, 'appliance_steel', 'Freestanding gas range with cast-iron grates, five knobs and a glass oven door.'],
  ['sink_cabinet', 'White Sink Cabinet', 'kitchen', 'kitchen', [1, 1], 540, 'kitchen_sink_cabinet', {}, 'kitchen_white', 'Two-door white sink base with a stone top, steel basin and gooseneck tap.'],
  ['counter_stool', 'Teak Counter Stool', 'kitchen', 'kitchen', [1, 1], 140, 'kitchen_counter_stool', {}, 'stool_teak', 'Square teak-topped counter stool on a splayed black steel frame with a footrest ring.', undefined, { sittable: true, seatOffset: [0, 0.76, 0], seatApproach: [0, 0.8] }],
  ['toilet', 'One-Piece Toilet', 'bathroom', 'bathroom', [1, 1], 380, 'bath_toilet', {}, 'china_white', 'Modern one-piece gloss white toilet with a soft-close lid.', undefined, { sittable: true, seatOffset: [0, 0.43, 0.05], seatApproach: [0, 0.8] }],
  ['shower_cubicle', 'Glass Shower Cubicle', 'bathroom', 'bathroom', [1, 1], 1200, 'bath_shower_cubicle', {}, 'tile_white', 'Square shower cubicle glazed on all four sides, with a chrome frame, white tray and rain head.'],
  ['bath_vanity', 'White Bathroom Vanity', 'bathroom', 'bathroom', [1, 1], 520, 'bath_vanity_unit', {}, 'kitchen_white', 'Two-door white vanity with an integrated basin top and gooseneck tap.'],
  ['mirror_square_black', 'Square Black Wall Mirror', 'bathroom', 'bathroom', [1, 0.2], 140, 'bath_wall_mirror', {}, 'mirror_black', 'Square wall mirror in a softly rounded black frame.', 'wall', { wallHeight: 1.15 }],
  ['range_hood_steel', 'Stainless Chimney Hood', 'kitchen', 'kitchen', [1, 0.2], 460, 'kitchen_chimney_hood', {}, 'appliance_steel', 'Wall chimney range hood in brushed stainless steel.', 'wall', { wallHeight: 1.6 }],
  ['dishwasher_steel', 'Stainless Dishwasher', 'kitchen', 'kitchen', [1, 1], 720, 'kitchen_dishwasher_steel', {}, 'appliance_steel', 'Stainless dishwasher with a dark control strip and bar handle.'],
  ['vanity_mirror_round', 'Round Vanity Mirror', 'bathroom', 'bathroom', [1, 1], 60, 'bath_vanity_mirror', {}, 'metal_chrome', 'Tabletop round mirror in a chrome yoke on a weighted base.'],
  ['bathtub_oval', 'Oval Freestanding Bathtub', 'bathroom', 'bathroom', [2, 1], 1500, 'bath_tub_freestanding', {}, 'china_white', 'Deep gloss white oval slipper tub with a rolled rim and a floor-mounted gooseneck filler.'],
  ['towel_rail', 'Towel Rail', 'bathroom', 'bathroom', [1, 0.2], 70, 'bath_towel_rail', {}, 'towel_grey', 'Chrome wall rail with a folded grey towel.', 'wall', { wallHeight: 0.7 }],
  ['towel_rail_short', 'Short Towel Rail', 'bathroom', 'bathroom', [1, 0.2], 65, 'bath_towel_rail', { width: 0.52, towel: 0.26, offset: 0.04 }, 'towel_grey', 'Short chrome wall rail with a hand towel.', 'wall', { wallHeight: 0.7 }],
  ['bath_shelf', 'Bath Shelf with Bottles', 'bathroom', 'bathroom', [1, 0.2], 55, 'bath_shelf_bottles', {}, 'shelf_white', 'Floating white shelf with pink, lavender and blue pump bottles.', 'wall', { wallHeight: 1.1 }],
];

/*
 * World Asset Pack expansion: new categories built in the same look as the
 * sheets (see src/game/models/kit.ts). Same row format as WORLD_SET; the
 * optional `extra.themes` overrides the default theme.
 */
const SIT = (y = 0.46, approach = 0.9, z = 0) => ({ sittable: true, seatOffset: [0, y, z], seatApproach: [0, approach] });
const HOME = ['modern_home', 'contemporary_apartment'];
const XP = WP; // expansion palettes reuse the World palette helper
const XPAL = {
  dine_oak: XP(['Natural Oak', '#c48f58'], ['Smoked Walnut', '#7a5638'], ['Matte Black', '#2a2b2f']),
  dine_white: XP(['Chalk White', '#ecebe8'], ['Natural Oak', '#c48f58'], ['Matte Black', '#2a2b2f']),
  dine_marble: XP(['Carrara', '#e8e6e2'], ['Nero', '#3a3a3d'], ['Travertine', '#d9c9ad']),
  dine_oat: XP(['Oat', '#d8cfc1'], ['Blush', '#e6b7c4'], ['Sage', '#9fb09a'], ['Charcoal', '#4a4c51']),
  dine_black: XP(['Matte Black', '#1f2024'], ['Natural Oak', '#c48f58'], ['Chalk White', '#ecebe8']),
  dine_brass: XP(['Brushed Brass', '#b59a63'], ['Matte Black', '#1f2024'], ['Chrome', '#c9ccd1']),
  dine_jute: XP(['Jute', '#c9b48e'], ['Oat', '#d8cfc1'], ['Charcoal', '#4a4c51']),
  office_oak: XP(['Natural Oak', '#c48f58'], ['Smoked Walnut', '#7a5638'], ['Chalk White', '#ecebe8']),
  office_white: XP(['Chalk White', '#ecebe8'], ['Natural Oak', '#c48f58'], ['Matte Black', '#2a2b2f']),
  office_walnut: XP(['Smoked Walnut', '#7a5638'], ['Natural Oak', '#c48f58'], ['Matte Black', '#2a2b2f']),
  office_mesh: XP(['Charcoal', '#3e4046'], ['Light Grey', '#a9aaad'], ['Lavender', '#a892cc']),
  office_blush: XP(['Blush', '#e6b7c4'], ['Sky', '#a9c6e6'], ['Oat', '#d8cfc1'], ['Charcoal', '#4a4c51']),
  office_black: XP(['Matte Black', '#1f2024'], ['Chalk White', '#ecebe8'], ['Sage', '#8ea08a']),
  office_sage: XP(['Sage Velvet', '#8ea08a'], ['Blush', '#e6b7c4'], ['Charcoal', '#4a4c51'], ['Oat', '#d8cfc1']),
};
const XPALS = (key) => XPAL[key] ?? WORLD_HOME_PALETTES[key] ?? WORLD_PALETTES[key];
const WORLD_EXPANSION = [
  // 01 Dining room (17)
  ['dining_table_oak', 'Oak Dining Table', 'living', 'dining', [2, 1], 640, 'dining_kit', { variant: 'table_oak' }, 'dine_oak', 'Six-seat oak dining table with a soft-edged top, apron and tapered square legs.', undefined, { themes: HOME }],
  ['dining_table_round', 'Round Pedestal Dining Table', 'living', 'dining', [1, 1], 480, 'dining_kit', { variant: 'table_round' }, 'dine_white', 'Round white dining table on a black tulip pedestal.', undefined, { themes: HOME }],
  ['dining_table_marble', 'Oval Marble Dining Table', 'living', 'dining', [2, 1], 980, 'dining_kit', { variant: 'table_marble' }, 'dine_marble', 'Oval veined marble top on twin black flared pedestals.', undefined, { themes: HOME }],
  ['dining_chair_upholstered', 'Upholstered Dining Chair', 'living', 'dining', [1, 1], 180, 'dining_kit', { variant: 'chair_upholstered' }, 'dine_oat', 'Plump oat-upholstered dining chair on splayed oak legs.', undefined, { themes: HOME, ...SIT(0.5, 0.9) }],
  ['dining_chair_spindle', 'Spindle-Back Oak Chair', 'living', 'dining', [1, 1], 150, 'dining_kit', { variant: 'chair_spindle' }, 'dine_oak', 'Windsor-style oak chair with a bow back and seven spindles.', undefined, { themes: HOME, ...SIT(0.47, 0.9) }],
  ['dining_chair_cane', 'Cane-Back Dining Chair', 'living', 'dining', [1, 1], 170, 'dining_kit', { variant: 'chair_cane' }, 'dine_black', 'Black-frame dining chair with a woven cane back and oat seat pad.', undefined, { themes: HOME, ...SIT(0.5, 0.9) }],
  ['dining_bench', 'Upholstered Dining Bench', 'living', 'dining', [2, 1], 260, 'dining_kit', { variant: 'bench' }, 'dine_oat', 'Long padded dining bench on oak legs with stretchers.', undefined, { themes: HOME, ...SIT(0.5, 0.9) }],
  ['dining_sideboard', 'Fluted Oak Sideboard', 'living', 'dining', [2, 1], 720, 'dining_kit', { variant: 'sideboard' }, 'dine_oak', 'Low oak sideboard with fluted doors, brass knobs and a styled top.', undefined, { themes: HOME }],
  ['dining_hutch', 'Glass Display Hutch', 'living', 'dining', [1, 1], 690, 'dining_kit', { variant: 'hutch' }, 'dine_black', 'Black display hutch with glass shelves of plates and glasses over a closed cabinet.', undefined, { themes: HOME }],
  ['dining_bar_cart', 'Brass Bar Cart', 'living', 'dining', [1, 1], 260, 'dining_kit', { variant: 'bar_cart' }, 'dine_brass', 'Two-tier brass bar cart with glass shelves, bottles and glassware.', undefined, { themes: HOME }],
  ['dining_centrepiece', 'Table Centrepiece Set', 'living', 'dining', [1, 1], 85, 'dining_kit', { variant: 'centrepiece' }, 'dine_oat', 'Linen runner with brass candlesticks and a blush vase of flowers.', undefined, { themes: HOME }],
  ['dining_wine_rack', 'Black Wine Rack', 'living', 'dining', [1, 1], 240, 'dining_kit', { variant: 'wine_rack' }, 'dine_black', 'Freestanding black metal wine rack with an oak top and twenty bottles.', undefined, { themes: HOME }],
  ['dining_pendant_linear', 'Linear Dining Pendant', 'living', 'dining', [2, 1], 260, 'dining_kit', { variant: 'pendant_linear' }, 'dine_black', 'Long black LED pendant to hang over a dining table.', undefined, { themes: HOME, interactive: true }],
  ['dining_chandelier_globe', 'Globe Chandelier', 'living', 'dining', [1, 1], 420, 'dining_kit', { variant: 'chandelier_globe' }, 'dine_brass', 'Brass chandelier with six opal glass globes.', undefined, { themes: HOME, interactive: true }],
  ['dining_rug_round', 'Round Jute Rug', 'living', 'dining', [3, 3], 210, 'dining_kit', { variant: 'rug_round' }, 'dine_jute', 'Round braided jute rug for under a dining table.', 'rug', { themes: HOME }],
  ['dining_place_setting', 'Dinner Place Setting', 'living', 'dining', [1, 1], 45, 'dining_kit', { variant: 'place_setting' }, 'dine_oat', 'Placemat with charger, dinner and side plates, cutlery, napkin and wine glass.', undefined, { themes: HOME }],
  ['dining_plate_shelf', 'Wall Plate Shelf', 'living', 'dining', [1, 1], 140, 'dining_kit', { variant: 'wall_plate_shelf' }, 'dine_oak', 'Two-tier oak wall shelf with brass rails, leaning plates and bowls.', 'wall', { themes: HOME, wallHeight: 1.6 }],
  // 02 Home office & study (16)
  ['office_desk_l', 'L-Shaped Corner Desk', 'office', 'study', [2, 2], 560, 'office_kit', { variant: 'desk_l' }, 'office_oak', 'Oak L-shaped corner desk on black steel legs with a modesty panel.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_desk_standing', 'Sit-Stand Desk', 'office', 'study', [2, 1], 620, 'office_kit', { variant: 'desk_standing' }, 'office_white', 'White sit-stand desk on a black twin-motor frame with an LED control pad.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_desk_executive', 'Walnut Executive Desk', 'office', 'study', [2, 1], 940, 'office_kit', { variant: 'desk_executive' }, 'office_walnut', 'Walnut desk with a three-drawer pedestal, brass pulls, leather pad and banker lamp.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_chair_mesh', 'Ergonomic Mesh Chair', 'office', 'study', [1, 1], 380, 'office_kit', { variant: 'chair_mesh' }, 'office_mesh', 'Mesh-back ergonomic chair with headrest, armrests and a five-star base.', undefined, { themes: ['modern_home', 'corporate_office'], sittable: true, seatOffset: [0, 0.52, 0], seatApproach: [0, 0.9] }],
  ['office_chair_task', 'Upholstered Task Chair', 'office', 'study', [1, 1], 220, 'office_kit', { variant: 'chair_task' }, 'office_blush', 'Plump upholstered swivel chair on a chrome five-star base.', undefined, { themes: ['modern_home', 'corporate_office'], sittable: true, seatOffset: [0, 0.54, 0], seatApproach: [0, 0.9] }],
  ['office_ladder_shelf', 'Leaning Ladder Shelf', 'office', 'study', [1, 1], 190, 'office_kit', { variant: 'ladder_shelf' }, 'office_oak', 'Five-tier leaning oak ladder shelf styled with books, a plant and a vase.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_library_bookcase', 'Library Bookcase with Ladder', 'office', 'study', [2, 1], 880, 'office_kit', { variant: 'library_bookcase' }, 'office_walnut', 'Tall walnut library bookcase full of books, with a brass rail and rolling oak ladder.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_filing_cabinet', 'Three-Drawer Filing Cabinet', 'office', 'study', [1, 1], 180, 'office_kit', { variant: 'filing_cabinet' }, 'office_black', 'Black steel three-drawer filing cabinet with chrome pulls and label slots.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_pedestal', 'Mobile Drawer Pedestal', 'office', 'study', [1, 1], 140, 'office_kit', { variant: 'pedestal' }, 'office_white', 'Under-desk drawer pedestal on castors with black bar pulls.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_laptop_stand', 'Laptop on Stand', 'office', 'study', [1, 1], 160, 'office_kit', { variant: 'laptop_stand' }, 'office_white', 'Open laptop on an aluminium riser with a keyboard and mouse.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_pinboard', 'Cork Pinboard', 'office', 'study', [1, 1], 60, 'office_kit', { variant: 'pinboard' }, 'office_oak', 'Oak-framed cork board pinned with pastel notes and a photo.', 'wall', { themes: ['modern_home', 'corporate_office'], wallHeight: 1.5 }],
  ['office_whiteboard', 'Wall Whiteboard', 'office', 'study', [2, 1], 110, 'office_kit', { variant: 'whiteboard' }, 'office_white', 'Aluminium-framed whiteboard with a marker tray, chart and notes.', 'wall', { themes: ['modern_home', 'corporate_office'], wallHeight: 1.5 }],
  ['office_floor_globe', 'Floor Globe', 'office', 'study', [1, 1], 210, 'office_kit', { variant: 'floor_globe' }, 'office_walnut', 'Pastel world globe on a walnut tripod stand with a brass meridian.', undefined, { themes: ['modern_home', 'corporate_office'] }],
  ['office_pegboard', 'Wall Pegboard Organiser', 'office', 'study', [1, 1], 90, 'office_kit', { variant: 'pegboard' }, 'office_white', 'Pegboard with an oak shelf, plant, pen pot, cards and a hanging tray.', 'wall', { themes: ['modern_home', 'corporate_office'], wallHeight: 1.4 }],
  ['office_wingback', 'Wingback Reading Chair', 'office', 'study', [1, 1], 520, 'office_kit', { variant: 'wingback' }, 'office_sage', 'Deep sage velvet wingback chair on walnut legs.', undefined, { themes: ['modern_home', 'corporate_office'], sittable: true, seatOffset: [0, 0.5, 0], seatApproach: [0, 0.9] }],
  ['office_desk_hutch', 'Desk Hutch Organiser', 'office', 'study', [1, 1], 75, 'office_kit', { variant: 'desk_hutch' }, 'office_oak', 'Oak cubby organiser with books, storage boxes and a pen pot.', undefined, { themes: ['modern_home', 'corporate_office'] }],
];

for (const row of [...WORLD_SET, ...WORLD_EXPANSION]) {
  const [suffix, name, category, subcategory, size, price, kind, params, paletteKey, description, layer, extra] = row;
  add({
    ...(extra ?? {}),
    id: `world_${suffix}`,
    name,
    category,
    subcategory,
    size,
    description,
    model: { kind, params: params ?? {} },
    colors: WORLD_PALETTES[paletteKey] ?? WORLD_HOME_PALETTES[paletteKey] ?? XPALS(paletteKey) ?? WORLD_PAINT,
    price,
    layer: layer ?? 'floor',
    themes: extra?.themes ?? (/^(home|kitchen|bath)_/.test(kind) ? ['modern_home', 'contemporary_apartment'] : ['outdoor_entertainment']),
    styles: ['LoftLife World'],
  });
}

export const EXPANSION_ITEMS = items;

/** Server-owned price table derived from the catalog, never hand-maintained. */
export const EXPANSION_PRICES = Object.freeze(
  Object.fromEntries(items.map((item) => [item.id, { price: item.price, currency: item.currency }]))
);

export const EXPANSION_BY_ID = Object.freeze(
  Object.fromEntries(items.map((item) => [item.id, item]))
);

export const CATALOG_CATEGORY_IDS = CATALOG_CATEGORIES.map((category) => category.id);

export function getExpansionItem(id) {
  return EXPANSION_BY_ID[id] ?? null;
}

export function itemsInCategory(categoryId) {
  return items.filter((item) => item.category === categoryId);
}

export function itemsInCollection(collectionId) {
  return items.filter((item) => Array.isArray(item.themes) && item.themes.includes(collectionId));
}

/** Validation used by tests and the preview pipeline. */
export function validateCatalogEntries() {
  const problems = [];
  const seen = new Set();
  const categoryIds = new Set(CATALOG_CATEGORY_IDS);
  for (const item of items) {
    const at = `item ${item.id}`;
    if (!item.id || typeof item.id !== 'string') problems.push('item with missing id');
    if (seen.has(item.id)) problems.push(`${at}: duplicate id`);
    seen.add(item.id);
    if (!item.name) problems.push(`${at}: missing name`);
    if (!item.description) problems.push(`${at}: missing description`);
    if (!categoryIds.has(item.category)) problems.push(`${at}: unknown category ${item.category}`);
    const declared = CATALOG_CATEGORIES.find((category) => category.id === item.category);
    if (declared && !declared.subcategories.some((sub) => sub.id === item.subcategory)) {
      problems.push(`${at}: unknown subcategory ${item.subcategory} for ${item.category}`);
    }
    if (!item.model || !item.model.kind) problems.push(`${at}: missing model kind`);
    if (!Array.isArray(item.size) || item.size.length !== 2 || item.size.some((n) => !(n > 0))) {
      problems.push(`${at}: invalid size`);
    }
    if (!Number.isInteger(item.price) || item.price <= 0) problems.push(`${at}: invalid price`);
    if (!['yuanzi', 'tongbao'].includes(item.currency)) problems.push(`${at}: invalid currency`);
    if (!Array.isArray(item.colors) || item.colors.length === 0) problems.push(`${at}: no colour variants`);
    if (!item.defaultColor) problems.push(`${at}: no default colour`);
    if (!['floor', 'rug', 'wall'].includes(item.layer)) problems.push(`${at}: invalid layer`);
    if (!['available', 'incomplete', 'retired'].includes(item.availability)) {
      problems.push(`${at}: invalid availability`);
    }
  }
  return problems;
}
