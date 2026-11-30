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
    group.add(meshFor(part, materialFor(part.mat)));
  }
  return group;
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
