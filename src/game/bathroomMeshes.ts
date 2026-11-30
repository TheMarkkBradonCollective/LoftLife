import * as THREE from 'three';
import type { BathMat, BathPart, BathroomPlan } from './bathroomLayout';

const COLORS: Record<BathMat, { color: number; roughness: number; metalness?: number; emissive?: number; opacity?: number }> = {
  floor: { color: 0xd7ddd8, roughness: 0.35 },
  wall: { color: 0xe7eee9, roughness: 0.45 },
  ceramic: { color: 0xf4f7f5, roughness: 0.22 },
  chrome: { color: 0xc5ced6, roughness: 0.18, metalness: 0.85 },
  wood: { color: 0x7a5436, roughness: 0.5 },
  glass: { color: 0xd5e7ea, roughness: 0.08, metalness: 0.05, opacity: 0.35 },
  mirror: { color: 0xb9d2d5, roughness: 0.08, metalness: 0.82 },
  light: { color: 0xfff4d2, roughness: 0.4, emissive: 0xffd9a0 },
  towel: { color: 0xf3f0ea, roughness: 0.85 },
  door: { color: 0x6d4c34, roughness: 0.48 },
  stall: { color: 0xf7f4ee, roughness: 0.4 },
};

/** A Group of the bathroom fixtures. Shared materials, one mesh per part. */
export function bathroomGroup(plan: BathroomPlan): THREE.Group {
  const group = new THREE.Group();
  group.name = 'bathroom';
  const materials = new Map<BathMat, THREE.Material>();
  const materialFor = (mat: BathMat) => {
    let material = materials.get(mat);
    if (material) return material;
    const spec = COLORS[mat];
    material = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: spec.roughness,
      metalness: spec.metalness ?? 0,
      emissive: spec.emissive ?? 0x000000,
      emissiveIntensity: spec.emissive ? 0.7 : 0,
      transparent: spec.opacity !== undefined,
      opacity: spec.opacity ?? 1,
    });
    materials.set(mat, material);
    return material;
  };
  for (const part of plan.parts) {
    const mesh = meshFor(part, materialFor(part.mat));
    const side = wallSide(part, plan.bounds);
    if (side) {
      mesh.userData.cutSide = side;
    }
    group.add(mesh);
  }
  const width = plan.bounds.maxX - plan.bounds.minX;
  const depth = plan.bounds.maxZ - plan.bounds.minZ;
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.06, depth),
    materialFor('wall')
  );
  ceiling.position.set(
    (plan.bounds.minX + plan.bounds.maxX) / 2,
    plan.ceiling + 0.03,
    (plan.bounds.minZ + plan.bounds.maxZ) / 2
  );
  ceiling.userData.cutSide = 'ceiling';
  group.add(ceiling);
  return group;
}

function wallSide(
  part: BathPart,
  bounds: BathroomPlan['bounds']
): 'north' | 'south' | 'east' | 'west' | null {
  if (part.kind !== 'box' || part.mat !== 'wall' || part.h < 1) return null;
  if (part.d < 0.2 && Math.abs(part.z - bounds.minZ) < 0.2) return 'north';
  if (part.d < 0.2 && Math.abs(part.z - bounds.maxZ) < 0.2) return 'south';
  if (part.w < 0.2 && Math.abs(part.x - bounds.minX) < 0.2) return 'west';
  if (part.w < 0.2 && Math.abs(part.x - bounds.maxX) < 0.2) return 'east';
  return null;
}

/** Hide the ceiling and whichever walls the camera has crossed. */
export function applyBathroomCutaway(
  group: THREE.Object3D,
  cut: { north: boolean; south: boolean; east: boolean; west: boolean },
  showCeiling: boolean
) {
  group.traverse((object) => {
    const side = object.userData.cutSide as string | undefined;
    if (!side) return;
    if (side === 'ceiling') object.visible = showCeiling;
    else object.visible = !cut[side as 'north' | 'south' | 'east' | 'west'];
  });
}

function meshFor(part: BathPart, material: THREE.Material): THREE.Mesh {
  const geometry =
    part.kind === 'box'
      ? new THREE.BoxGeometry(part.w, part.h, part.d)
      : new THREE.CylinderGeometry(part.r, part.r, part.h, 12);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(part.x, part.y, part.z);
  mesh.castShadow = part.mat !== 'light' && part.mat !== 'glass';
  mesh.receiveShadow = part.mat === 'floor' || part.mat === 'wall';
  if (part.mat === 'mirror') mesh.userData.mirrorSurface = true;
  return mesh;
}

/** Emit the same plan into a merged box/cylinder builder (airport, venues). */
export function emitBathroom(
  plan: BathroomPlan,
  emit: {
    box: (mat: BathMat, w: number, h: number, d: number, x: number, y: number, z: number) => void;
    cylinder: (mat: BathMat, r: number, h: number, x: number, y: number, z: number) => void;
  }
) {
  for (const part of plan.parts) {
    if (part.kind === 'box') emit.box(part.mat, part.w, part.h, part.d, part.x, part.y, part.z);
    else emit.cylinder(part.mat, part.r, part.h, part.x, part.y, part.z);
  }
}
