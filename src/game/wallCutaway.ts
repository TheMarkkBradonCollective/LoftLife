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
  group.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  const origin = new THREE.Vector3();
  group.getWorldPosition(origin);
  const wallEps = 0.75;
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (exclude.has(obj)) return;
    const geom = obj.geometry as THREE.BoxGeometry;
    if (!geom?.parameters) return;
    const { width, height, depth } = geom.parameters;
    if (height < 2.2) return;
    obj.getWorldPosition(pos);
    const x = pos.x - origin.x;
    const z = pos.z - origin.z;
    const thinX = width < 0.55;
    const thinZ = depth < 0.55;
    if (thinZ && Math.abs(z + halfZ) < wallEps) cut.register('north', obj);
    else if (thinZ && Math.abs(z - halfZ) < wallEps) cut.register('south', obj);
    else if (thinX && Math.abs(x + halfX) < wallEps) cut.register('west', obj);
    else if (thinX && Math.abs(x - halfX) < wallEps) cut.register('east', obj);
  });
}

/**
 * Register tall local pieces (partitions, columns, sofa backs, desks) on the
 * side of the room they occupy. The suite cutaway then hides that side when
 * the camera is between the piece and the player. Long merged runs and the
 * perimeter walls stay out of these buckets.
 */
export function registerLocalOccluders(
  cut: WallCutawayController,
  group: THREE.Object3D,
  halfX: number,
  halfZ: number
) {
  group.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  const wallEps = 0.75;
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geom = obj.geometry as THREE.BoxGeometry | THREE.CylinderGeometry;
    const params = geom?.parameters as { width?: number; height?: number; depth?: number } | undefined;
    if (!params) return;
    const width = params.width ?? 0;
    const height = params.height ?? 0;
    const depth = params.depth ?? width;
    if (height < 0.85) return;
    if (Math.max(width, depth) > 8) return;
    obj.getWorldPosition(pos);
    const origin = new THREE.Vector3();
    group.getWorldPosition(origin);
    const x = pos.x - origin.x;
    const z = pos.z - origin.z;
    const thinX = width > 0 && width < 0.55;
    const thinZ = depth > 0 && depth < 0.55;
    if (thinZ && (Math.abs(z + halfZ) < wallEps || Math.abs(z - halfZ) < wallEps)) return;
    if (thinX && (Math.abs(x + halfX) < wallEps || Math.abs(x - halfX) < wallEps)) return;
    const side: keyof WallCutState =
      Math.abs(x) >= Math.abs(z) ? (x >= 0 ? 'east' : 'west') : z >= 0 ? 'south' : 'north';
    cut.register(side, obj);
  });
}