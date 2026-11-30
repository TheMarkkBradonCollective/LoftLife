import * as THREE from 'three';

/** Shared PBR tuning so outdoor meshes pick up the RoomEnvironment reflections. */
export function tuneCitySurfaceMaterial(
  material: THREE.MeshStandardMaterial,
  tier: 'high' | 'medium' | 'low' = 'high'
): void {
  material.envMapIntensity = tier === 'low' ? 0.22 : tier === 'medium' ? 0.38 : 0.52;
  if ('metalness' in material && material.metalness > 0.2) {
    material.envMapIntensity += 0.12;
  }
}