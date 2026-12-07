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
import { KENNEY_BY_ID } from '../../shared/catalog/kenney-library.mjs';
import { listCatalogAssets, catalogEntry } from '../creatorAssets.mjs';

const catalog = listCatalogAssets({ limit: 500 });
const catalogIds = new Set(catalog.map((asset) => asset.id));
const expansionIds = new Set(EXPANSION_ITEMS.map((item) => item.id));
const knownIds = new Set([...catalogIds, ...expansionIds, ...Object.keys(KENNEY_BY_ID)]);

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
  assert.ok(library.CREATOR_FAMILIES.length >= 25, 'expected a substantial variation library');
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
    id: 'woven_rug',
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
    id: 'arc_lamp',
    name: 'Arc Lamp',
    category: 'lighting',
    layer: 'floor',
    size: [1, 1],
    colors: [],
  });
  assert.ok(lamp.finishes.some((finish) => finish.role === 'light'));
  assert.ok(!lamp.finishes.some((finish) => finish.role === 'upholstery'));

  const desk = library.creatorMetadataFor({
    id: 'office_desk',
    name: 'Office Desk',
    category: 'office',
    layer: 'floor',
    size: [2, 1],
    colors: [],
  });
  assert.equal(desk.category, 'workspace');
});

test('unsupported finishes are rejected and supported ones are accepted', () => {
  const rugItem = catalogEntry('woven_rug');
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
  assert.equal(library.interactionFor({ id: 'media_tv', category: 'living' }).kind, 'media');
  assert.equal(library.interactionFor({ id: 'plush_sofa', sittable: true }).kind, 'seating');
  assert.equal(library.interactionFor({ id: 'king_bed', sittable: true }).kind, 'sleeping');
  assert.equal(library.interactionFor({ id: 'arc_lamp', category: 'lighting' }).kind, 'lighting');
  assert.equal(library.interactionFor({ id: 'wall_art', category: 'wall' }).kind, 'decorative');
  assert.equal(library.interactionFor({ id: 'decorative_vase', category: 'decor' }).kind, 'decorative');

  const vase = library.creatorMetadataFor({
    id: 'decorative_vase',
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
    { id: 'plush_sofa', name: 'Cloud Sofa', category: 'seating', layer: 'floor', size: [2, 1], colors: [], sittable: true },
    { id: 'media_tv', name: 'Cinema Stand', category: 'living', layer: 'floor', size: [2, 1], colors: [], interactive: true },
    { id: 'decorative_vase', name: 'Ceramic Vase', category: 'decor', layer: 'floor', size: [1, 1], colors: [] },
    { id: 'arc_lamp', name: 'Brass Arc Lamp', category: 'lighting', layer: 'floor', size: [1, 1], colors: [], interactive: true },
  ];
  assert.deepEqual(
    library.filterCreatorAssets(items, { query: 'sofa' }).map((item) => item.id),
    ['plush_sofa']
  );
  assert.deepEqual(
    library.filterCreatorAssets(items, { filter: 'seating' }).map((item) => item.id),
    ['plush_sofa']
  );
  assert.deepEqual(
    library.filterCreatorAssets(items, { filter: 'decorative' }).map((item) => item.id),
    ['decorative_vase']
  );
  assert.deepEqual(
    library.filterCreatorAssets(items, { category: 'lighting' }).map((item) => item.id),
    ['arc_lamp']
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
  const fullCatalog = [...EXPANSION_ITEMS, ...Object.values(KENNEY_BY_ID)];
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
  assert.ok(coverage.total > 1500, `coverage only saw ${coverage.total} assets`);
  assert.ok(coverage.families >= 25);
  const empty = Object.entries(coverage.byCategory).filter(([, count]) => count === 0);
  assert.equal(empty.length, 0, `shelves with no assets: ${empty.map(([id]) => id).join(', ')}`);
});

test('sample assets resolve to full metadata without throwing', () => {
  for (const id of ['plush_sofa', 'media_tv', 'woven_rug', 'arc_lamp']) {
    const meta = library.creatorMetadataFor(sample(id));
    assert.equal(meta.id, id);
    assert.ok(meta.categoryLabel.length > 0);
    assert.ok(meta.placement.rules.length > 0);
    assert.ok(Array.isArray(meta.finishes));
    assert.ok(meta.version >= 1);
  }
});
