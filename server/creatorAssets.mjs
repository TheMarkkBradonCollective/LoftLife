/**
 * Creator Asset Library administration (server authority).
 *
 * The shipped catalog stays code-owned; this module layers deliberate staff
 * overrides on top of it (retire/restore, rename, re-categorise, replacement
 * thumbnail) and produces the metadata payload the browser renders. Retiring an
 * asset never invalidates it: existing rooms keep resolving the id, it is only
 * withheld from the browser's "place new" list.
 *
 * Only routes guarded by the admin/staff middleware may call `applyAssetOverride`.
 */
import { audit, db, now } from './db.mjs';
import { EXPANSION_BY_ID } from '../shared/catalog/expansion.mjs';
import { KENNEY_BY_ID } from '../shared/catalog/kenney-library.mjs';
import { badRequest, notFound } from './errors.mjs';
import { FURNITURE_PRICES, FURNITURE_SHOP } from './economy.mjs';
import {
  CREATOR_CATEGORIES,
  CREATOR_CATEGORY_IDS,
  CREATOR_FAMILIES,
  CREATOR_LIBRARY_VERSION,
  CREATOR_THEMES,
  creatorCoverage,
} from '../shared/creator/library.mjs';

const SHOP_BY_ID = new Map(FURNITURE_SHOP.map((entry) => [entry.id, entry]));

/**
 * Legacy starter pieces predate the shared expansion records, so the server
 * carries their room category the same way the client catalog does.
 */
const LEGACY_CATEGORIES = {
  plush_sofa: 'living',
  lounge_chair: 'living',
  bar_stool: 'living',
  cozy_bed: 'bedroom',
  coffee_table: 'living',
  side_desk: 'office',
  record_console: 'living',
  media_tv: 'living',
  fireplace: 'living',
  bookshelf: 'living',
  arc_lamp: 'lighting',
  table_lamp: 'lighting',
  monstera_plant: 'plants_rugs',
  woven_rug: 'plants_rugs',
  wall_art: 'wall',
  wall_shelf: 'wall',
  sectional_sofa: 'living',
  dining_set: 'tables',
  espresso_bar: 'living',
  dual_desk: 'tables',
  olive_tree: 'plants_rugs',
  floor_mirror: 'living',
  neon_sign: 'wall',
  loveseat: 'seating',
  armchair: 'seating',
  chaise_lounge: 'seating',
  ottoman: 'seating',
  dining_chair: 'seating',
  office_chair: 'office',
  patio_loveseat: 'outdoor',
  outdoor_lounge: 'outdoor',
  king_bed: 'bedroom',
  twin_bed: 'bedroom',
  nightstand: 'bedroom',
  dresser: 'bedroom',
  wardrobe: 'bedroom',
  vanity_desk: 'bedroom',
  bedroom_bench: 'bedroom',
  luggage_rack: 'bedroom',
  kitchen_island: 'kitchen',
  kitchen_cabinets: 'kitchen',
  fridge: 'kitchen',
  oven_range: 'kitchen',
  microwave: 'kitchen',
  dining_table: 'kitchen',
  dining_chair_wood: 'kitchen',
  bathroom_vanity: 'bathroom',
  bathtub: 'bathroom',
  shower_stall: 'bathroom',
  bathroom_mirror: 'bathroom',
  linen_cabinet: 'bathroom',
  office_desk: 'office',
  bookshelf_tall: 'living',
  filing_cabinet: 'office',
  computer_desk: 'office',
  patio_table: 'outdoor',
  garden_bench: 'outdoor',
  planter_box: 'outdoor',
  fire_pit: 'outdoor',
  tv_wall: 'living',
  floor_lamp: 'lighting',
  wall_clock: 'decor',
  curtains: 'decor',
  round_rug: 'plants_rugs',
  decorative_vase: 'decor',
  wall_mirror: 'bedroom',
  coffee_table_round: 'living',
  side_table: 'living',
  bar_cabinet: 'living',
  desk_lamp: 'lighting',
  plant_tall: 'plants_rugs',
  plant_small: 'plants_rugs',
  tv_console: 'living',
  speaker_box: 'living',
  speaker_stack: 'living',
  dj_deck: 'nightlife',
  tv_wall_mount: 'living',
  wall_art_set: 'wall',
};

/** Asset ids that exist in the shipped catalog (never client-supplied). */
export function isCatalogAsset(id) {
  return Object.hasOwn(FURNITURE_PRICES, String(id ?? ''));
}

function overrideRow(id) {
  return db.prepare('SELECT * FROM asset_overrides WHERE id = ?').get(String(id));
}

export function listOverrides() {
  return db
    .prepare('SELECT * FROM asset_overrides ORDER BY updated_at DESC')
    .all()
    .map((row) => ({
      id: row.id,
      availability: row.availability,
      name: row.name ?? null,
      category: row.category ?? null,
      thumbnail: row.thumbnail ?? null,
      updatedBy: row.updated_by ?? null,
      updatedAt: row.updated_at,
    }));
}

export function overridesById() {
  return new Map(listOverrides().map((row) => [row.id, row]));
}

export function availabilityFor(id) {
  return overrideRow(id)?.availability ?? 'available';
}

/**
 * The catalog record used for validation and metadata. Returns null for ids the
 * catalog does not ship, so a save can never introduce an unknown asset.
 */
export function furnitureRecord(id, overrides = null) {
  const key = String(id ?? '');
  if (!isCatalogAsset(key)) return null;
  const shop = SHOP_BY_ID.get(key);
  const expansion = EXPANSION_BY_ID[key];
  const kenney = KENNEY_BY_ID[key];
  const legacy = LEGACY_CATEGORIES[key];
  const override = overrides ? overrides.get(key) : overrideRow(key);
  const base = expansion ?? kenney;
  return {
    id: key,
    name: override?.name ?? base?.name ?? shop?.label ?? key,
    category: override?.category ?? base?.category ?? legacy ?? shop?.category ?? 'decor',
    subcategory: base?.subcategory ?? shop?.subcategory,
    layer: base?.layer,
    size: base?.size ?? [1, 1],
    wallHeight: base?.wallHeight,
    placement: base?.placement,
    mount: base?.mount,
    colors: base?.colors ?? [],
    defaultColor: base?.defaultColor,
    price: FURNITURE_PRICES[key],
    availability: override?.availability ?? 'available',
  };
}

/** One registry row for the administration screen. */
export function catalogEntry(id, overrides = null) {
  const record = furnitureRecord(id, overrides);
  if (!record) return null;
  const override = overrides ? overrides.get(id) : overrideRow(id);
  return {
    id: record.id,
    name: record.name,
    category: record.category,
    subcategory: record.subcategory ?? null,
    price: record.price,
    availability: record.availability,
    override: override
      ? {
          availability: override.availability,
          name: override.name ?? null,
          category: override.category ?? null,
          thumbnail: override.thumbnail ?? null,
          updatedBy: override.updated_by ?? null,
          updatedAt: override.updated_at,
        }
      : null,
  };
}

/** Searchable administration listing, optionally filtered by status. */
export function listCatalogAssets({ query = '', status = 'all', limit = 200 } = {}) {
  const needle = String(query).trim().toLowerCase();
  const overrides = overridesById();
  const out = [];
  for (const id of Object.keys(FURNITURE_PRICES)) {
    const record = furnitureRecord(id, overrides);
    if (!record) continue;
    const availability = overrides.get(id)?.availability ?? 'available';
    if (status !== 'all' && availability !== status) continue;
    if (needle && !`${record.name} ${record.id} ${record.category}`.toLowerCase().includes(needle)) {
      continue;
    }
    out.push({
      id: record.id,
      name: record.name,
      category: record.category,
      subcategory: record.subcategory ?? null,
      price: record.price,
      availability,
    });
    if (out.length >= Math.min(500, Math.max(1, Number(limit) || 200))) break;
  }
  return out;
}

/** Retire, restore or re-label one asset. Staff-only at the route layer. */
export function applyAssetOverride(actorId, id, patch = {}) {
  if (!isCatalogAsset(id)) throw notFound('Unknown catalog asset');
  const current = overrideRow(id);
  const reset = patch.reset === true;
  const availability = patch.availability ?? current?.availability ?? 'available';
  if (!['available', 'retired'].includes(availability)) {
    throw badRequest('availability must be "available" or "retired"');
  }
  let name = patch.name === undefined ? current?.name ?? null : patch.name;
  if (name !== null) {
    if (typeof name !== 'string') throw badRequest('name must be a string');
    name = name.trim().slice(0, 80);
    if (!name) name = null;
  }
  let category = patch.category === undefined ? current?.category ?? null : patch.category;
  if (category !== null) {
    if (!CREATOR_CATEGORY_IDS.includes(category)) {
      throw badRequest(`category must be one of: ${CREATOR_CATEGORY_IDS.join(', ')}`);
    }
  }
  let thumbnail = patch.thumbnail === undefined ? current?.thumbnail ?? null : patch.thumbnail;
  if (thumbnail !== null) {
    if (typeof thumbnail !== 'string' || thumbnail.length > 300) {
      throw badRequest('thumbnail must be a path up to 300 characters');
    }
    thumbnail = thumbnail.trim() || null;
    if (thumbnail && !/^(https:\/\/|\/)/.test(thumbnail)) {
      throw badRequest('thumbnail must be an https URL or a site-absolute path');
    }
  }

  const isEmpty = availability === 'available' && !name && !category && !thumbnail;
  if (reset || isEmpty) {
    if (current) {
      db.prepare('DELETE FROM asset_overrides WHERE id = ?').run(id);
      audit(actorId, 'creator.asset.reset', id);
    }
    return catalogEntry(id);
  }

  db.prepare(
    `INSERT INTO asset_overrides (id, availability, name, category, thumbnail, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET availability = excluded.availability, name = excluded.name,
       category = excluded.category, thumbnail = excluded.thumbnail,
       updated_by = excluded.updated_by, updated_at = excluded.updated_at`
  ).run(id, availability, name, category, thumbnail, actorId ?? null, now());
  audit(actorId, 'creator.asset.update', JSON.stringify({ id, availability, name, category, thumbnail }));
  return catalogEntry(id);
}

/**
 * Browser metadata. Metadata only: no prices the server does not already serve,
 * no ownership checks, no player data.
 */
export function creatorLibraryPayload() {
  const overrides = listOverrides();
  const retired = new Set(
    overrides.filter((row) => row.availability === 'retired').map((row) => row.id)
  );
  const overridesMap = new Map(overrides.map((row) => [row.id, row]));
  const assets = Object.keys(FURNITURE_PRICES).filter((id) => !retired.has(id));
  const records = assets.map((id) => {
    const record = furnitureRecord(id, overridesMap);
    return record ? { ...record, availability: 'available' } : null;
  }).filter(Boolean);
  return {
    version: CREATOR_LIBRARY_VERSION,
    categories: CREATOR_CATEGORIES,
    families: CREATOR_FAMILIES,
    themes: CREATOR_THEMES,
    coverage: creatorCoverage(records),
    assets,
    retired: [...retired],
    overrides,
  };
}
