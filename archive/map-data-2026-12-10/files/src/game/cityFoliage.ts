import * as THREE from 'three';
import type { CityRenderTier } from './cityRenderTier';
import type { KitOptions } from './models/helpers';
import { buildPlantingShrub, buildFlowerShrub } from './models/landscape';
import { mergeStatic } from './cityAssets';

/**
 * Shrubs and beds.
 *
 * These used to be crossed alpha cards, which read as flat billboards from any
 * angle. They are now built from the LoftLife shrub models: layered leaf
 * volumes with a real silhouette, merged per material before mounting.
 */

const KIT: KitOptions = { color: '#5b8a4e', active: false };

/** Shared foliage material kept for callers that tint vegetation manually. */
export function foliageMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0 });
}

/** A single shrub/bush cluster, sized by radius. */
export function createFoliageCluster(radius: number, tier: CityRenderTier): THREE.Group {
  const variant = tier === 'low' ? 'low' : 'round';
  const shrub = buildPlantingShrub({ variant, width: Math.max(0.5, radius * 2.2) }, KIT);
  return mergeStatic(shrub);
}

/** Instanced medians and planters, now built from real shrub geometry. */
export function mountFoliageShrubs(
  parent: THREE.Object3D,
  coords: { x: number; z: number; scale: number }[],
  tier: CityRenderTier
): void {
  if (coords.length === 0) return;
  const cap = tier === 'low' ? 60 : tier === 'medium' ? 120 : 220;
  const stride = Math.max(tier === 'low' ? 3 : tier === 'medium' ? 2 : 1, Math.ceil(coords.length / cap));
  const group = new THREE.Group();
  group.name = 'city-shrubs';
  let index = 0;
  for (let i = 0; i < coords.length; i += stride) {
    const p = coords[i];
    const flowering = index % 9 === 0;
    const model = flowering
      ? buildFlowerShrub({ variant: index % 27 === 0 ? 'lavender' : 'pink' }, KIT)
      : buildPlantingShrub({ variant: index % 5 === 0 ? 'low' : 'round' }, KIT);
    model.position.set(p.x, 0, p.z);
    model.rotation.y = (index * 1.37) % (Math.PI * 2);
    model.scale.setScalar(p.scale);
    group.add(model);
    index += 1;
  }
  parent.add(mergeStatic(group));
}
