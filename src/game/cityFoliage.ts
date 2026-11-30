import * as THREE from 'three';
import type { CityRenderTier } from './cityRenderTier';

let leafMap: THREE.CanvasTexture | null = null;
let leafMaterial: THREE.MeshStandardMaterial | null = null;

function createLeafMap(): THREE.CanvasTexture {
  if (leafMap) return leafMap;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#3e7d48';
  ctx.beginPath();
  ctx.ellipse(128, 148, 96, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  const greens = ['#2f6a3c', '#4e9454', '#67a85c', '#356e40', '#8fbf6a', '#245833'];
  for (let i = 0; i < 58; i += 1) {
    const ang = i * 2.31;
    const rad = 18 + (i % 9) * 11;
    const x = 128 + Math.cos(ang) * rad * 0.86;
    const y = 168 + Math.sin(ang * 0.83) * rad * 0.62 - (i % 6) * 6;
    ctx.fillStyle = greens[i % greens.length];
    ctx.beginPath();
    ctx.ellipse(x, y, 18 + (i % 5) * 4, 8 + (i % 4) * 2, ang * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(210, 230, 170, 0.18)';
    ctx.beginPath();
    ctx.ellipse(x - 3, y - 2, 6, 2.5, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  leafMap = tex;
  return tex;
}

export function foliageMaterial(): THREE.MeshStandardMaterial {
  if (leafMaterial) return leafMaterial;
  leafMaterial = new THREE.MeshStandardMaterial({
    map: createLeafMap(),
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
  });
  return leafMaterial;
}

/** Crossed leaf cards. Shared material, so clusters stay cheap. */
export function createFoliageCluster(radius: number, tier: CityRenderTier): THREE.Group {
  const group = new THREE.Group();
  const mat = foliageMaterial();
  const planes = tier === 'low' ? 3 : tier === 'medium' ? 5 : 6;
  const geo = new THREE.PlaneGeometry(radius * 2.05, radius * 1.7);
  for (let i = 0; i < planes; i += 1) {
    const card = new THREE.Mesh(geo, mat);
    card.position.y = radius * 0.62;
    card.rotation.y = (i * Math.PI) / planes;
    // Pitch toward a high camera so the leaf face reads, not the card edge.
    card.rotation.x = i % 2 === 0 ? 0.72 : 0.28;
    card.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
    card.castShadow = tier !== 'low';
    card.receiveShadow = true;
    group.add(card);
  }
  return group;
}

/**
 * Instanced median shrubs. Three crossed cards instead of an icosahedron,
 * one draw call per card orientation.
 */
export function mountFoliageShrubs(
  parent: THREE.Object3D,
  coords: { x: number; z: number; scale: number }[],
  tier: CityRenderTier
): void {
  if (coords.length === 0) return;
  const mat = foliageMaterial();
  const orientations = tier === 'low' ? 2 : 3;
  const geo = new THREE.PlaneGeometry(1.55, 1.25);
  const dummy = new THREE.Object3D();
  for (let k = 0; k < orientations; k += 1) {
    const mesh = new THREE.InstancedMesh(geo, mat, coords.length);
    mesh.castShadow = tier === 'high';
    mesh.receiveShadow = true;
    coords.forEach((s, i) => {
      dummy.position.set(s.x, 0.5 * s.scale, s.z);
      dummy.rotation.set(
        k === 0 ? 0.78 : 0.32,
        k * (Math.PI / orientations) + (i % 5) * 0.17,
        k % 2 === 0 ? 0.05 : -0.05
      );
      dummy.scale.setScalar(s.scale * 1.15);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.computeBoundingSphere();
    parent.add(mesh);
  }
}
