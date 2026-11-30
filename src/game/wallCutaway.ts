import * as THREE from 'three';

export type WallCutState = {
  north: boolean;
  south: boolean;
  east: boolean;
  west: boolean;
};

export type WallCutawayController = {
  register: (side: keyof WallCutState, ...objects: THREE.Object3D[]) => void;
  setWallCutaway: (hidden: WallCutState) => void;
};

/** Per-side buckets toggled during a 360° interior orbit. */
export function createWallCutaway(): WallCutawayController {
  const cutaway: WallCutState = { north: false, south: false, east: false, west: false };
  const buckets: Record<keyof WallCutState, THREE.Object3D[]> = {
    north: [],
    south: [],
    east: [],
    west: [],
  };

  return {
    register(side, ...objects) {
      buckets[side].push(...objects);
    },
    setWallCutaway(hidden) {
      for (const side of Object.keys(cutaway) as (keyof WallCutState)[]) {
        const hide = hidden[side] === true;
        if (hide === cutaway[side]) continue;
        cutaway[side] = hide;
        for (const object of buckets[side]) object.visible = !hide;
      }
    },
  };
}

/**
 * Register perimeter wall meshes in a rectangular interior by geometry heuristics.
 * Tall, thin boxes hugging ±halfX/±halfZ are assigned to the matching cutaway side.
 */
export function registerBoxWallCutaway(
  cut: WallCutawayController,
  group: THREE.Object3D,
  halfX: number,
  halfZ: number,
  exclude: Set<THREE.Object3D>
) {
  const wallEps = 0.75;
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (exclude.has(obj)) return;
    const geom = obj.geometry as THREE.BoxGeometry;
    if (!geom?.parameters) return;
    const { width, height, depth } = geom.parameters;
    if (height < 2.2) return;
    const { x, z } = obj.position;
    const thinX = width < 0.55;
    const thinZ = depth < 0.55;
    if (thinZ && Math.abs(z + halfZ) < wallEps) cut.register('north', obj);
    else if (thinZ && Math.abs(z - halfZ) < wallEps) cut.register('south', obj);
    else if (thinX && Math.abs(x + halfX) < wallEps) cut.register('west', obj);
    else if (thinX && Math.abs(x - halfX) < wallEps) cut.register('east', obj);
  });
}