import * as THREE from 'three';
import { buildPlantingLayer } from './cityAssets';

/**
 * Boulevard planting.
 *
 * Trees are the real LoftLife landscape models (broadleaf, upright, young and
 * palm) rather than Kenney low-poly trees or sphere stand-ins. The layer is
 * merged per material, so a full street of detailed canopies stays cheap.
 */

export type StreetTreePlacement = { x: number; z: number; scale: number };

export function mountKenneyStreetTrees(
  parent: THREE.Group,
  placements: StreetTreePlacement[],
  maxCount: number,
  _detailed = true
): void {
  if (placements.length === 0 || maxCount <= 0) return;
  const stride = Math.max(1, Math.ceil(placements.length / Math.max(1, maxCount)));
  const pick = placements.filter((_, i) => i % stride === 0).slice(0, maxCount);
  if (pick.length === 0) return;
  const layer = buildPlantingLayer(pick, [], [], 'high');
  layer.name = 'city-street-trees';
  parent.add(layer);
}
