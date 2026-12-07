/**
 * Declarative interaction definitions for placed assets.
 *
 * A furniture asset used to own its interaction implicitly: the renderer
 * special-cased `cozy_bed` to lie down and every other sittable item got one
 * hardcoded seat offset. That made multi-seat furniture impossible and meant
 * the Creator Asset Library could not describe how a new asset is used.
 *
 * This module is the single place a furniture asset declares:
 *
 *   - what kind of interaction it supports (`seat`, `bed`, ...),
 *   - one or more seat points (a sofa has several; a bed has one),
 *   - where the avatar stands before using each point,
 *   - the facing offset and the pose (`sit` or `lie`),
 *   - the interaction range, exclusivity and cooldown,
 *   - the game interface it opens, when it has one.
 *
 * Coordinates are local to the item at rotation 0, exactly like the catalog's
 * `seatOffset` / `seatApproach`, and are rotated by `getSeatWorldInfos` through
 * the same maths walkability and rendering already use. The rules for
 * occupancy, approach sampling and animation live in `shared/interactions.mjs`;
 * this file only says *which* asset is interactive and *where* its points are.
 *
 * Registering an asset is additive: an asset with no entry here still works if
 * the catalog marks it sittable (single seat from `seatOffset`), so imported
 * and Creator Library items keep their existing behaviour and can opt into
 * richer definitions later with `registerAssetInteraction`.
 */
import { interactionAnimation, interactionRange } from './interactions.mjs';

/** @typedef {{ id: string, offset: [number, number, number], approach: [number, number], facingOffset: number, animation: string }} SeatSpec */

const definitions = new Map();

function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Normalise one seat point. Anything without a usable 3D offset is dropped
 * rather than producing NaN world positions later.
 *
 * @param {Record<string, any>} seat
 * @param {number} index
 * @returns {SeatSpec | null}
 */
export function normalizeSeatSpec(seat, index = 0) {
  const offset = seat?.offset ?? seat?.seatOffset ?? null;
  const ox = finiteNumber(offset?.[0]);
  const oy = finiteNumber(offset?.[1]);
  const oz = finiteNumber(offset?.[2]);
  if (ox === null || oy === null || oz === null) return null;
  const approach = seat?.approach ?? seat?.seatApproach ?? null;
  const ax = finiteNumber(approach?.[0]);
  const az = finiteNumber(approach?.[1]);
  return {
    id: String(seat?.id ?? `seat${index + 1}`),
    offset: [ox, oy, oz],
    approach: ax !== null && az !== null ? [ax, az] : [ox, oz + 0.95],
    facingOffset: finiteNumber(seat?.facingOffset) ?? 0,
    animation: seat?.animation === 'lie' ? 'lie' : seat?.animation === 'sit' ? 'sit' : null,
  };
}

function normalizeDefinition(assetId, definition = {}) {
  const kind = definition.kind === 'bed' ? 'bed' : String(definition.kind ?? 'seat');
  let seats = Array.isArray(definition.seats)
    ? definition.seats.map((seat, index) => normalizeSeatSpec(seat, index)).filter(Boolean)
    : [];
  // A definition may describe a single seat inline instead of a `seats` array.
  if (seats.length === 0 && definition.seatOffset) {
    const single = normalizeSeatSpec(definition, 0);
    if (single) seats = [single];
  }
  const animation =
    definition.animation ??
    (kind === 'bed' ? 'lie' : seats[0]?.animation ?? interactionAnimation(kind));
  return {
    assetId: String(assetId),
    kind,
    animation: animation === 'lie' ? 'lie' : animation === 'sit' ? 'sit' : interactionAnimation(kind),
    range: interactionRange(kind, definition.range),
    /** Only one player may hold a seat at a time. */
    exclusive: definition.exclusive ?? (kind === 'seat' || kind === 'bed'),
    cooldownMs: Number.isFinite(definition.cooldownMs)
      ? Math.max(0, Number(definition.cooldownMs))
      : 0,
    interface: definition.interface ?? null,
    permissions: definition.permissions ?? null,
    seats,
  };
}

/**
 * Register (or replace) the interaction supported by one asset.
 *
 * The Creator Asset Library and the catalog both call this. Re-registering an
 * asset is deliberate: it updates the definition everywhere, including rooms
 * that already contain it, because the renderer resolves seats from here.
 *
 * @param {string} assetId
 * @param {Record<string, any>} definition
 */
export function registerAssetInteraction(assetId, definition = {}) {
  const id = String(assetId ?? '').trim();
  if (!id) return null;
  const normalized = normalizeDefinition(id, definition);
  definitions.set(id, normalized);
  return normalized;
}

/**
 * Interaction definition for an asset, or a conservative derivation from the
 * catalog fields when the asset has not registered one.
 *
 * @param {string} assetId
 * @param {{ seatOffset?: number[], seatApproach?: number[], sittable?: boolean, interactive?: boolean } | null} [catalog]
 */
export function assetInteractionFor(assetId, catalog = null) {
  const registered = definitions.get(String(assetId));
  if (registered) return registered;
  if (!catalog?.sittable || !catalog.seatOffset) return null;
  const derived = normalizeDefinition(assetId, {
    // An asset named as a bed lies down even before it registers explicitly.
    kind: /bed/i.test(String(assetId)) ? 'bed' : 'seat',
    seatOffset: catalog.seatOffset,
    seatApproach: catalog.seatApproach,
  });
  return derived.seats.length > 0 ? derived : null;
}

/**
 * Seat points for an asset. Returns an empty array for non-seating assets.
 *
 * @param {string} assetId
 * @param {Record<string, any> | null} [catalog]
 * @returns {SeatSpec[]}
 */
export function seatSpecsForAsset(assetId, catalog = null) {
  return assetInteractionFor(assetId, catalog)?.seats ?? [];
}

/** Asset ids with an explicit definition. Used by diagnostics and tests. */
export function registeredInteractionAssetIds() {
  return [...definitions.keys()].sort();
}

/**
 * Interaction definitions authored against the real furniture models.
 *
 * Offsets match the geometry in `src/game/furniture.ts`: the Cloud Sofa has two
 * seat cushions at x = ±0.43 m, the Bistro Set has one chair either side of the
 * table at x = ±0.72 m, and the L-Sectional has three bench cushions plus a
 * chaise. Sitting on a cushion centre is what stops the avatar hovering over the
 * gap between two cushions or clipping an armrest.
 */

// Cloud Sofa: two cushions, one seat point each, approached from the front.
registerAssetInteraction('plush_sofa', {
  kind: 'seat',
  seats: [
    { id: 'left', offset: [-0.43, 0.44, 0.06], approach: [-0.43, 0.95] },
    { id: 'right', offset: [0.43, 0.44, 0.06], approach: [0.43, 0.95] },
  ],
});

// Platform Bed: one lying point, approached from the foot of the bed.
registerAssetInteraction('cozy_bed', {
  kind: 'bed',
  animation: 'lie',
  seats: [{ id: 'bed', offset: [0, 0.48, 0.25], approach: [0, 1.35], animation: 'lie' }],
});

// Bistro Set: the left/right chairs face each other across the table.
registerAssetInteraction('dining_set', {
  kind: 'seat',
  seats: [
    { id: 'left', offset: [-0.62, 0.46, 0], approach: [-1.35, 0], facingOffset: Math.PI / 2 },
    { id: 'right', offset: [0.62, 0.46, 0], approach: [1.35, 0], facingOffset: -Math.PI / 2 },
  ],
});

// L-Sectional: three bench cushions facing the same way, plus the chaise.
registerAssetInteraction('sectional_sofa', {
  kind: 'seat',
  seats: [
    { id: 'bench-left', offset: [-0.9, 0.44, -0.36], approach: [-0.9, 1.0] },
    { id: 'bench-middle', offset: [0, 0.44, -0.36], approach: [0, 1.0] },
    { id: 'bench-right', offset: [0.9, 0.44, -0.36], approach: [0.9, 1.0] },
    { id: 'chaise', offset: [-0.91, 0.44, 0.43], approach: [-0.91, 1.35] },
  ],
});
