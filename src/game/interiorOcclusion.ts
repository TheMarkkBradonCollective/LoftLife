import * as THREE from 'three';

/**
 * Reusable interior occlusion for the isometric camera.
 *
 * Interiors are real, enclosed buildings, so their ceilings and upper
 * architectural elements exist all the time. In ISO mode an elevated camera
 * looks down through them, which is what used to fill the screen with slabs.
 * Instead of deleting geometry, this manager fades the exact elements that sit
 * between the camera and the playable floor and restores them as soon as the
 * camera drops back below them.
 *
 * The check is analytic (camera height against a registered ceiling height and
 * the interior footprint) rather than a per-frame raycast, so adding more
 * interiors costs a handful of comparisons per frame, not a physics query.
 */

export interface InteriorBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface OcclusionTarget {
  object: THREE.Object3D;
  /** Ceilings fade when the camera is above them; upper geometry behaves the same. */
  kind: 'ceiling' | 'upper';
  /** World-space underside height of the element. */
  height: number;
  /** Footprint the element covers. Defaults to the whole interior. */
  bounds?: InteriorBounds;
}

interface RegisteredTarget extends OcclusionTarget {
  opacity: number;
  materials: THREE.Material[];
  base: { opacity: number; transparent: boolean; depthWrite: boolean }[];
}

export interface InteriorOcclusion {
  register: (target: OcclusionTarget | null | undefined) => void;
  registerAll: (targets: (OcclusionTarget | null | undefined)[]) => void;
  update: (input: {
    camera: { x: number; y: number; z: number };
    player: { x: number; z: number };
    bounds: InteriorBounds;
    delta: number;
  }) => void;
  /** Reveal everything (leaving an interior). */
  clear: () => void;
  dispose: () => void;
}

function within(bounds: InteriorBounds | undefined, x: number, z: number, slack = 0.6) {
  if (!bounds) return true;
  return (
    x >= bounds.minX - slack &&
    x <= bounds.maxX + slack &&
    z >= bounds.minZ - slack &&
    z <= bounds.maxZ + slack
  );
}

function materialsFor(object: THREE.Object3D): THREE.Material[] {
  const found: THREE.Material[] = [];
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (material && !found.includes(material)) found.push(material);
    }
  });
  return found;
}

export function createInteriorOcclusion(): InteriorOcclusion {
  const targets: RegisteredTarget[] = [];

  function register(target: OcclusionTarget | null | undefined) {
    if (!target || !target.object) return;
    if (targets.some((entry) => entry.object === target.object)) return;
    const materials = materialsFor(target.object);
    const base = materials.map((material) => ({
      opacity: material.opacity,
      transparent: material.transparent,
      depthWrite: material.depthWrite,
    }));
    targets.push({ ...target, opacity: 1, materials, base });
  }

  function applyOpacity(entry: RegisteredTarget, opacity: number) {
    if (Math.abs(entry.opacity - opacity) < 0.004) return;
    entry.opacity = opacity;
    const structural = opacity < 0.995;
    for (let i = 0; i < entry.materials.length; i += 1) {
      const material = entry.materials[i];
      const base = entry.base[i];
      material.transparent = structural || base.transparent;
      material.opacity = base.opacity * opacity;
      material.depthWrite = structural ? false : base.depthWrite;
      material.needsUpdate = false;
    }
    entry.object.visible = opacity > 0.015;
  }

  function update(input: {
    camera: { x: number; y: number; z: number };
    player: { x: number; z: number };
    bounds: InteriorBounds;
    delta: number;
  }) {
    const { camera, player, bounds, delta } = input;
    for (const entry of targets) {
      const footprint = entry.bounds ?? bounds;
      const insideWithPlayer = within(footprint, player.x, player.z);
      const cameraAbove = camera.y > entry.height - 0.25;
      const obstructing = insideWithPlayer && cameraAbove;
      const target = obstructing ? 0 : 1;
      const rate = target < entry.opacity ? 16 : 6;
      const next = entry.opacity + (target - entry.opacity) * (1 - Math.exp(-rate * Math.max(0, delta)));
      applyOpacity(entry, Math.abs(next - target) < 0.004 ? target : next);
    }
  }

  function clear() {
    for (const entry of targets) {
      if (entry.opacity === 1) continue;
      applyOpacity(entry, 1);
    }
  }

  function dispose() {
    targets.length = 0;
  }

  return {
    register,
    registerAll(list) {
      for (const entry of list) register(entry);
    },
    update,
    clear,
    dispose,
  };
}

/**
 * Build a finished interior ceiling: a slab plus a shallow coffer and a few
 * recessed lights. It is real geometry (so the exterior reads correctly), and
 * the occlusion manager fades it for the ISO camera.
 */
export function buildInteriorCeiling(options: {
  width: number;
  depth: number;
  height: number;
  centerX?: number;
  centerZ?: number;
  color?: number;
  lights?: number;
}): THREE.Group {
  const group = new THREE.Group();
  group.name = 'interior-ceiling';
  group.position.set(options.centerX ?? 0, options.height, options.centerZ ?? 0);

  const slabMat = new THREE.MeshStandardMaterial({
    color: options.color ?? 0xe8e3d9,
    roughness: 0.92,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  // A big ceiling needs segments: with one quad the baked lighting is read at
  // four corners and the middle of a large hall goes black.
  const segX = Math.max(1, Math.min(32, Math.round(options.width / 6)));
  const segY = Math.max(1, Math.min(32, Math.round(options.depth / 6)));
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(options.width, options.depth, segX, segY), slabMat);
  slab.rotation.x = Math.PI / 2;
  slab.receiveShadow = true;
  group.add(slab);

  // A small perimeter coffer gives the ceiling depth without another texture.
  const cofferMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c6, roughness: 0.9 });
  const trim = new THREE.Mesh(
    new THREE.BoxGeometry(options.width - 0.3, 0.08, options.depth - 0.3),
    cofferMat
  );
  trim.position.y = -0.02;
  trim.visible = false; // keeps the underside clean; slab carries the surface
  group.add(trim);

  const lightCount = Math.max(0, options.lights ?? 0);
  if (lightCount > 0) {
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: 0xffcf7a,
      emissiveIntensity: 1.15,
      roughness: 0.35,
    });
    const along = options.width > options.depth ? 'x' : 'z';
    const span = (along === 'x' ? options.width : options.depth) * 0.7;
    for (let i = 0; i < lightCount; i += 1) {
      const t = lightCount === 1 ? 0 : -span / 2 + (span * i) / (lightCount - 1);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.035, 12), bulbMat);
      bulb.position.set(along === 'x' ? t : 0, -0.05, along === 'x' ? 0 : t);
      group.add(bulb);
    }
  }
  return group;
}
