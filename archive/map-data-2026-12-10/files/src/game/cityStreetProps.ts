import * as THREE from 'three';
import { buildStreetFurnitureLayer } from './cityAssets';

/**
 * Sidewalk furniture.
 *
 * Lamps, benches, bins, hydrants, post boxes, signs, cycle hoops and bollards
 * are the LoftLife models now — the same ones sold in the catalog — merged into
 * a handful of draw calls per layer.
 */

export type StreetPropPlacement = { x: number; z: number; rotY: number };

export function mountKenneyStreetProps(
  parent: THREE.Group,
  lamps: StreetPropPlacement[],
  benches: StreetPropPlacement[],
  maxLamps: number,
  maxBenches: number
): void {
  if (maxLamps <= 0 && maxBenches <= 0) return;
  const lampStride = Math.max(1, Math.ceil(lamps.length / Math.max(1, maxLamps)));
  const benchStride = Math.max(1, Math.ceil(benches.length / Math.max(1, maxBenches)));
  const lampPick = lamps.filter((_, i) => i % lampStride === 0).slice(0, Math.max(0, maxLamps));
  const benchPick = benches.filter((_, i) => i % benchStride === 0).slice(0, Math.max(0, maxBenches));
  if (lampPick.length === 0 && benchPick.length === 0) return;
  const layer = buildStreetFurnitureLayer({ lamps: lampPick, benches: benchPick }, 'high');
  parent.add(layer);
}
