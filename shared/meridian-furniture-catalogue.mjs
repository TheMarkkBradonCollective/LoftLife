/**
 * LoftLife Meridian — the furniture a room design may place.
 *
 * A design can move the room's own furniture, so the catalogue is the shared
 * contract for three consumers:
 *
 *   - the editor, which lists the pieces and edits their placement;
 *   - `shared/meridian-room-design.mjs`, which validates that a placement stays
 *     inside the room's own volume;
 *   - `src/game/resort/resortBuilding.ts`, which draws a real mesh per
 *     placement inside that shell's geometry unit.
 *
 * A placement never changes the master plan. It is a piece sitting on the
 * room's floor, inside the room's own rectangle, and it is validated against
 * `shellVolume()` before the server stores it.
 *
 * Sizes are metres at scale 1: `w` runs east–west, `d` north–south, `h` up.
 *
 * `source` names the authored catalog item (`shared/catalog/expansion.mjs`) whose
 * real size and form this proxy follows, so a design piece is always traceable
 * to the asset it stands for. Pieces without a source have no authored
 * equivalent yet and say so.
 */

export const FURNITURE_KINDS = Object.freeze([
  'seat',
  'table',
  'storage',
  'counter',
  'light',
  'rug',
  'plant',
  'screen',
  'game',
  'stage',
  'bed',
  /** Small props (till, tray, rail, cart): drawn as a solid proxy box. */
  'decor',
]);

/** The catalogue. Every entry is a small, cheap proxy — not a catalogue SKU. */
export const FURNITURE_CATALOGUE = Object.freeze([
  { id: 'armchair', label: 'Armchair', kind: 'seat', w: 0.95, d: 0.9, h: 0.82, color: '#7c6a56' },
  { id: 'sofa', label: 'Sofa', kind: 'seat', w: 2.2, d: 0.95, h: 0.8, color: '#5f6f61' },
  { id: 'dining_chair', label: 'Dining chair', kind: 'seat', w: 0.55, d: 0.55, h: 0.9, color: '#8a6c42' },
  { id: 'bar_stool', label: 'Bar stool', kind: 'seat', w: 0.5, d: 0.5, h: 1.02, color: '#3d3a36' },
  { id: 'bench', label: 'Bench', kind: 'seat', w: 1.9, d: 0.5, h: 0.45, color: '#a98d66' },
  { id: 'sun_lounger', label: 'Sun lounger', kind: 'seat', w: 0.8, d: 2.0, h: 0.52, color: '#d9cdb9' },
  { id: 'coffee_table', label: 'Coffee table', kind: 'table', w: 1.2, d: 0.7, h: 0.42, color: '#6f4a2f' },
  { id: 'dining_table', label: 'Dining table', kind: 'table', w: 1.6, d: 0.9, h: 0.76, color: '#7a583c' },
  { id: 'side_table', label: 'Side table', kind: 'table', w: 0.45, d: 0.45, h: 0.55, color: '#8a6c42' },
  { id: 'display_table', label: 'Display table', kind: 'table', w: 1.8, d: 0.9, h: 0.78, color: '#6f4a2f' },
  { id: 'gaming_table', label: 'Gaming table', kind: 'game', w: 2.1, d: 1.15, h: 0.78, color: '#31473a' },
  { id: 'arcade_cabinet', label: 'Arcade cabinet', kind: 'game', w: 0.8, d: 0.8, h: 1.78, color: '#2f3233' },
  { id: 'shelf', label: 'Shelf', kind: 'storage', w: 1.4, d: 0.38, h: 1.9, color: '#6b4a32' },
  { id: 'wardrobe', label: 'Wardrobe', kind: 'storage', w: 1.6, d: 0.6, h: 2.1, color: '#5c4630' },
  { id: 'bar_counter', label: 'Bar counter', kind: 'counter', w: 3.2, d: 0.7, h: 1.1, color: '#2f3233' },
  { id: 'service_desk', label: 'Service desk', kind: 'counter', w: 2.4, d: 0.8, h: 1.05, color: '#8a6c42' },
  { id: 'stage', label: 'Stage', kind: 'stage', w: 4.0, d: 2.2, h: 0.32, color: '#2c2622' },
  { id: 'bed', label: 'Bed', kind: 'bed', w: 1.8, d: 2.1, h: 0.58, color: '#d9cdb9' },
  { id: 'floor_lamp', label: 'Floor lamp', kind: 'light', w: 0.42, d: 0.42, h: 1.65, color: '#f2dfb8' },
  { id: 'pendant_lamp', label: 'Pendant lamp', kind: 'light', w: 0.5, d: 0.5, h: 1.3, color: '#ffe6b4' },
  { id: 'screen', label: 'Screen', kind: 'screen', w: 2.0, d: 0.16, h: 1.2, color: '#1f2426' },
  { id: 'rug', label: 'Rug', kind: 'rug', w: 2.6, d: 1.8, h: 0.02, color: '#8d9a83' },
  { id: 'plant', label: 'Plant', kind: 'plant', w: 0.6, d: 0.6, h: 1.25, color: '#4f6b45' },
  { id: 'planter', label: 'Planter', kind: 'plant', w: 1.1, d: 1.1, h: 0.9, color: '#6b7a5a' },

  // Event, gaming and nightlife pieces the room designs already asked for.
  { id: 'banquet_table', label: 'Banquet round table', kind: 'table', w: 1.8, d: 1.8, h: 0.76, color: '#f4efe4', source: 'banquet_table' },
  { id: 'stacking_chair', label: 'Stacking event chair', kind: 'seat', w: 0.48, d: 0.52, h: 0.88, color: '#3c4048', source: 'folding_chair' },
  { id: 'banquette', label: 'Banquette', kind: 'seat', w: 2.0, d: 0.9, h: 1.15, color: '#5a3b2e', source: 'restaurant_booth' },
  { id: 'high_table', label: 'High cocktail table', kind: 'table', w: 0.8, d: 0.8, h: 1.05, color: '#3d3a36', source: 'high_top_table' },
  { id: 'player_chair', label: 'Player chair', kind: 'seat', w: 0.62, d: 0.64, h: 0.86, color: '#6e2f3c', source: 'club_lounge_chair' },
  { id: 'chip_tray', label: 'Chip tray', kind: 'decor', w: 0.42, d: 0.32, h: 0.09, color: '#1f5a44' },

  // Service, spa and back-of-house pieces.
  { id: 'locker', label: 'Locker', kind: 'storage', w: 0.5, d: 0.5, h: 1.9, color: '#8e959b' },
  { id: 'treatment_bed', label: 'Treatment bed', kind: 'bed', w: 0.9, d: 2.0, h: 0.68, color: '#e6e2d8', source: 'medical_bed' },
  { id: 'towel_stand', label: 'Towel stand', kind: 'storage', w: 0.5, d: 0.4, h: 1.15, color: '#c9bda6', source: 'world_towel_rail' },
  { id: 'till', label: 'Till', kind: 'decor', w: 0.45, d: 0.4, h: 0.32, color: '#2f3233' },

  // Furniture, office and residential pieces the designs named.
  { id: 'bookshelf', label: 'Bookshelf', kind: 'storage', w: 1.2, d: 0.35, h: 1.9, color: '#6b4a32', source: 'library_shelving' },
  { id: 'king_bed', label: 'King bed', kind: 'bed', w: 1.9, d: 2.1, h: 0.6, color: '#c9ad86', source: 'essentials_bed_oak' },
  { id: 'desk', label: 'Desk', kind: 'table', w: 1.4, d: 0.7, h: 0.75, color: '#e8e4dc', source: 'essentials_desk' },
  { id: 'reception_sofa', label: 'Reception sofa', kind: 'seat', w: 1.9, d: 0.85, h: 0.85, color: '#6d7a6b', source: 'waiting_sofa' },
  { id: 'luggage_cart', label: 'Luggage cart', kind: 'decor', w: 1.0, d: 0.62, h: 1.0, color: '#8a6c42', source: 'luggage_cart' },
  { id: 'runner_bench', label: 'Runner bench', kind: 'seat', w: 1.4, d: 0.45, h: 0.48, color: '#a98d66', source: 'essentials_bench' },

  // Wayfinding and retail fittings.
  { id: 'wayfinding_sign', label: 'Wayfinding sign', kind: 'screen', w: 0.9, d: 0.16, h: 2.1, color: '#2f3233' },
  { id: 'rail', label: 'Clothing rail', kind: 'decor', w: 1.2, d: 0.5, h: 1.5, color: '#8a6c42' },
  { id: 'mirror', label: 'Mirror', kind: 'screen', w: 1.0, d: 0.12, h: 1.8, color: '#cfd8dc', source: 'mirror_full_length' },
]);

const BY_ID = new Map(FURNITURE_CATALOGUE.map((entry) => [entry.id, entry]));

/** @param {unknown} id */
export function furnitureById(id) {
  return BY_ID.get(String(id ?? '')) ?? null;
}

/** Every id the design validator accepts. */
export const FURNITURE_IDS = Object.freeze(FURNITURE_CATALOGUE.map((entry) => entry.id));

/** Maximum placements in one room. A room is a room, not a warehouse. */
export const MAX_PLACEMENTS = 48;

/** Allowed scale range for one piece. */
export const MIN_FURNITURE_SCALE = 0.5;
export const MAX_FURNITURE_SCALE = 2;

/** Allowed yaw is stored in degrees, normalised to (-180, 180]. */
export function normalizeYaw(value) {
  const yaw = Number(value);
  if (!Number.isFinite(yaw)) return 0;
  let out = yaw % 360;
  if (out > 180) out -= 360;
  if (out <= -180) out += 360;
  return Math.round(out * 10) / 10;
}

/** Footprint half-extents of a rotated piece, metres. */
export function placementHalfExtents(entry, yaw, scale = 1) {
  const radians = (Number(yaw) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const w = Number(entry?.w ?? 0) * scale;
  const d = Number(entry?.d ?? 0) * scale;
  return {
    hw: (cos * w + sin * d) / 2,
    hd: (sin * w + cos * d) / 2,
  };
}

/**
 * Does a placement stay inside the room's usable volume?
 *
 * `volume` is the record from `shellVolume()`: the plan rectangle inset by its
 * walls. The piece's rotated footprint must leave a 5 cm clearance from every
 * wall, so a sofa cannot be pushed into a shared wall or a neighbour.
 *
 * @param {{ x:number, z:number, w:number, d:number }} volume
 * @param {{ catalogId:string, x:number, z:number, yaw:number, scale:number }} placement
 */
export function placementInsideVolume(volume, placement) {
  const entry = furnitureById(placement?.catalogId);
  return entry ? placementInsideVolumeFor(volume, entry, placement) : false;
}

/**
 * Boundary check for any piece with `w`, `d` and `h` — a catalogue proxy, a
 * custom GLB asset, or a version of one. Custom asset dimensions come from the
 * uploaded model's own POSITION bounds, never from the client.
 *
 * @param {{ x:number, z:number, w:number, d:number }} volume
 * @param {{ w:number, d:number }} entry
 * @param {{ x:number, z:number, yaw?:number, scale?:number }} placement
 */
export function placementInsideVolumeFor(volume, entry, placement) {
  if (!volume || !entry || !placement) return false;
  if (!(Number(entry.w) > 0 && Number(entry.d) > 0)) return false;
  const scale = Number.isFinite(placement.scale) ? placement.scale : 1;
  const { hw, hd } = placementHalfExtents(entry, placement.yaw ?? 0, scale);
  const clear = 0.05;
  return (
    placement.x - hw >= volume.x + clear &&
    placement.x + hw <= volume.x + volume.w - clear &&
    placement.z - hd >= volume.z + clear &&
    placement.z + hd <= volume.z + volume.d - clear
  );
}

/** Centre of a room volume; the editor's default drop point. */
export function volumeCentre(volume) {
  if (!volume) return { x: 0, z: 0 };
  return { x: volume.x + volume.w / 2, z: volume.z + volume.d / 2 };
}

/**
 * Clamp a free position into the volume for the given piece. Drag input uses
 * this so the piece follows the pointer but never leaves the room.
 */
/** @param {{w:number,d:number,h?:number}|null} [size] */
export function clampPlacementToVolume(volume, placement, size = null) {
  const entry = size ?? furnitureById(placement.catalogId);
  if (!volume || !entry) return { x: placement.x, z: placement.z };
  const { hw, hd } = placementHalfExtents(entry, placement.yaw ?? 0, placement.scale ?? 1);
  const clear = 0.06;
  const minX = volume.x + clear + hw;
  const maxX = volume.x + volume.w - clear - hw;
  const minZ = volume.z + clear + hd;
  const maxZ = volume.z + volume.d - clear - hd;
  return {
    x: Math.round((minX > maxX ? volume.x + volume.w / 2 : Math.min(maxX, Math.max(minX, placement.x))) * 100) / 100,
    z: Math.round((minZ > maxZ ? volume.z + volume.d / 2 : Math.min(maxZ, Math.max(minZ, placement.z))) * 100) / 100,
  };
}
