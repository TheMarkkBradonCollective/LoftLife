/**
 * Creator Asset Library — shared metadata acceptance checks.
 *
 * These prove the creator layer is internally consistent before any UI or
 * save path trusts it: every family variant and theme item is a real catalog
 * id, every asset resolves to exactly one shelf, finishes are only offered for
 * the materials a shelf supports, interactions are honest, and search/filter
 * behaviour matches what the browser shows.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as library from '../../shared/creator/library.mjs';
import { EXPANSION_ITEMS } from '../../shared/catalog/expansion.mjs';
import { listCatalogAssets, catalogEntry } from '../creatorAssets.mjs';

const catalog = listCatalogAssets({ limit: 500 });
const catalogIds = new Set(catalog.map((asset) => asset.id));
const expansionIds = new Set(EXPANSION_ITEMS.map((item) => item.id));
const knownIds = new Set([...catalogIds, ...expansionIds]);

const sample = (id) => ({
  id,
  name: id,
  category: 'living',
  subcategory: 'seating',
  size: [2, 1],
  layer: 'floor',
});

test('the creator library exposes every shelf and a stable version', () => {
  assert.ok(library.CREATOR_LIBRARY_VERSION >= 1);
  const ids = new Set(library.CREATOR_CATEGORIES.map((category) => category.id));
  for (const expected of [
    'living',
    'bedroom',
    'kitchen',
    'bathroom',
    'entertainment',
    'lighting',
    'decor',
    'retail',
    'structural',
    'outdoor',
  ]) {
    assert.ok(ids.has(expected), `missing creator shelf: ${expected}`);
  }
  for (const category of library.CREATOR_CATEGORIES) {
    assert.ok(category.subcategories.length > 0, `${category.id} has no subcategories`);
  }
});

test('every variation and theme item is a real catalog asset', () => {
  assert.ok(library.CREATOR_FAMILIES.length >= 20, 'expected a substantial variation library');
  for (const family of library.CREATOR_FAMILIES) {
    assert.ok(family.variants.length >= 2, `${family.id} is not a variation family`);
    for (const variant of family.variants) {
      assert.ok(knownIds.has(variant.catalogId), `${family.id}: unknown variant ${variant.catalogId}`);
      assert.ok(variant.label.length > 0, `${family.id}/${variant.catalogId} has no label`);
    }
  }
  for (const theme of library.CREATOR_THEMES) {
    assert.ok(theme.items.length >= 4, `${theme.id} is not a usable starting room`);
    for (const item of theme.items) {
      assert.ok(knownIds.has(item.catalogId), `${theme.id}: unknown item ${item.catalogId}`);
      if (item.finish) {
        assert.ok(library.FINISH_BY_ID.has(item.finish), `${theme.id}: unknown finish ${item.finish}`);
      }
    }
  }
});

test('a variant resolves back to its family and keeps a stable report', () => {
  for (const family of library.CREATOR_FAMILIES) {
    for (const variant of family.variants) {
      const owner = library.familyForCatalogId(variant.catalogId);
      assert.ok(owner, `${variant.catalogId} resolves to no family`);
      assert.ok(
        owner.variants.some((entry) => entry.catalogId === variant.catalogId),
        `${variant.catalogId} resolves to the wrong family`
      );
    }
  }
});

test('finishes are restricted to the materials a shelf supports', () => {
  const rug = library.creatorMetadataFor({
    id: 'world_rug_lattice',
    name: 'Woven Rug',
    category: 'plants_rugs',
    layer: 'rug',
    size: [3, 2],
    colors: [],
  });
  assert.equal(rug.category, 'living', 'legacy rugs belong on the living shelf');
  assert.equal(rug.subcategory, 'rugs');
  assert.deepEqual(
    [...new Set(rug.finishes.map((finish) => finish.role))],
    ['upholstery'],
    'a rug must not offer stone or metal finishes'
  );

  const lamp = library.creatorMetadataFor({
    id: 'world_light_arc',
    name: 'Arc Lamp',
    category: 'lighting',
    layer: 'floor',
    size: [1, 1],
    colors: [],
  });
  assert.ok(lamp.finishes.some((finish) => finish.role === 'light'));
  assert.ok(!lamp.finishes.some((finish) => finish.role === 'upholstery'));

  const desk = library.creatorMetadataFor({
    id: 'essentials_desk',
    name: 'Office Desk',
    category: 'office',
    layer: 'floor',
    size: [2, 1],
    colors: [],
  });
  assert.equal(desk.category, 'workspace');
});

test('unsupported finishes are rejected and supported ones are accepted', () => {
  const rugItem = catalogEntry('world_rug_lattice');
  assert.ok(rugItem, 'woven_rug must resolve through the server catalog');
  const accepted = library.sanitizeCreatorCustomization(rugItem, { finish: 'uph_boucle', scale: 1.35 });
  assert.equal(accepted.finish, 'uph_boucle');
  assert.equal(accepted.scale, library.SCALE_MAX, 'scale is clamped, never rejected');

  assert.throws(
    () => library.sanitizeCreatorCustomization(rugItem, { finish: 'stone_carrara' }),
    (error) => error.code === 'creator_error' && error.reason === 'finish_not_supported'
  );
  assert.throws(
    () => library.sanitizeCreatorCustomization(rugItem, { yaw: 400 }),
    (error) => error.code === 'creator_error' && error.reason === 'yaw_invalid'
  );
  assert.throws(
    () => library.sanitizeCreatorCustomization(rugItem, { groupId: 'not a group!' }),
    (error) => error.code === 'creator_error' && error.reason === 'group_invalid'
  );
});

test('interactions are honest: decorative pieces are never labelled interactive', () => {
  assert.equal(library.interactionFor({ id: 'world_tv_flat', category: 'living' }).kind, 'media');
  assert.equal(library.interactionFor({ id: 'world_sofa_charcoal', sittable: true }).kind, 'seating');
  assert.equal(library.interactionFor({ id: 'essentials_bed_black', sittable: true }).kind, 'sleeping');
  assert.equal(library.interactionFor({ id: 'world_light_arc', category: 'lighting' }).kind, 'lighting');
  assert.equal(library.interactionFor({ id: 'world_print_pink', category: 'wall' }).kind, 'decorative');
  assert.equal(library.interactionFor({ id: 'vase_set_ceramic', category: 'decor' }).kind, 'decorative');

  const vase = library.creatorMetadataFor({
    id: 'vase_set_ceramic',
    name: 'Vase',
    category: 'decor',
    layer: 'floor',
    size: [1, 1],
    colors: [],
  });
  assert.equal(vase.interaction.supported, false, 'a vase must not advertise an interaction');
});

test('search and filters match the browser contract', () => {
  const items = [
    { id: 'world_sofa_charcoal', name: 'Cloud Sofa', category: 'seating', layer: 'floor', size: [2, 1], colors: [], sittable: true },
    { id: 'world_tv_flat', name: 'Cinema Stand', category: 'living', layer: 'floor', size: [2, 1], colors: [], interactive: true },
    { id: 'vase_set_ceramic', name: 'Ceramic Vase', category: 'decor', layer: 'floor', size: [1, 1], colors: [] },
    { id: 'world_light_arc', name: 'Brass Arc Lamp', category: 'lighting', layer: 'floor', size: [1, 1], colors: [], interactive: true },
  ];
  assert.deepEqual(
    library.filterCreatorAssets(items, { query: 'sofa' }).map((item) => item.id),
    ['world_sofa_charcoal']
  );
  assert.deepEqual(
    library.filterCreatorAssets(items, { filter: 'seating' }).map((item) => item.id),
    ['world_sofa_charcoal']
  );
  assert.deepEqual(
    library.filterCreatorAssets(items, { filter: 'decorative' }).map((item) => item.id),
    ['vase_set_ceramic']
  );
  assert.deepEqual(
    library.filterCreatorAssets(items, { category: 'lighting' }).map((item) => item.id),
    ['world_light_arc']
  );
  assert.deepEqual(
    library.filterCreatorAssets(items, { filter: 'signature' }).map((item) => item.id),
    items.map((item) => item.id),
    'procedural LoftLife pieces are signature assets'
  );
});

test('precision snapping stays inside the room and on the quarter tile', () => {
  assert.equal(library.snapPosition(3.4, 14, { snapping: true }), 3);
  assert.equal(library.snapPosition(3.4, 14, { snapping: false, step: library.PRECISION_STEP }), 3.5);
  assert.equal(library.snapPosition(99, 14, { snapping: false, step: library.PRECISION_STEP }), 14);
  assert.equal(library.snapPosition(-4, 14, { snapping: false, step: library.PRECISION_STEP }), 0);
});

test('coverage covers every shelf with real assets', () => {
  const fullCatalog = [...EXPANSION_ITEMS];
  const coverage = library.creatorCoverage(
    fullCatalog.map((asset) => ({
      id: asset.id,
      name: asset.name,
      category: asset.category,
      subcategory: asset.subcategory,
      layer: 'floor',
      size: [1, 1],
      colors: [],
    }))
  );
  assert.ok(coverage.total > 400, `coverage only saw ${coverage.total} assets`);
  assert.ok(coverage.families >= 20);
  const empty = Object.entries(coverage.byCategory).filter(([, count]) => count === 0);
  assert.equal(empty.length, 0, `shelves with no assets: ${empty.map(([id]) => id).join(', ')}`);
});

test('sample assets resolve to full metadata without throwing', () => {
  for (const id of ['world_sofa_charcoal', 'world_tv_flat', 'world_rug_lattice', 'world_light_arc']) {
    const meta = library.creatorMetadataFor(sample(id));
    assert.equal(meta.id, id);
    assert.ok(meta.categoryLabel.length > 0);
    assert.ok(meta.placement.rules.length > 0);
    assert.ok(Array.isArray(meta.finishes));
    assert.ok(meta.version >= 1);
  }
});
