import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { KitOptions } from './models/helpers';
import { buildStreetLamp, buildParkBench, buildLitterBin, buildFireHydrant, buildMailbox, buildStreetSign, buildBikeRack, buildBollard, buildBusShelter, buildCityBuilding } from './models/cityKit';
import { buildPlantingTree, buildPlantingShrub, buildFlowerShrub } from './models/landscape';
import { buildTroughPlanter } from './models/patio';

/**
 * Procedural city dressing.
 *
 * The world no longer leans on blocky stand-in GLBs or untextured boxes: every
 * lamp, bench, tree, shrub, planter and building here comes from the same real
 * models the catalog sells. Because those models are made of many small parts,
 * each layer is merged into one mesh per material before it is mounted, so a
 * street of detailed furniture still costs a handful of draw calls.
 */

export type CityTier = 'low' | 'medium' | 'high';

const KIT: KitOptions = { color: '#c8bda8', active: false };

const MATERIAL_ATTRS = ['position', 'normal', 'uv'];

function materialKey(material: THREE.Material): string {
  if (material instanceof THREE.MeshStandardMaterial) {
    return [
      'standard',
      material.color.getHexString(),
      material.roughness.toFixed(2),
      material.metalness.toFixed(2),
      material.opacity.toFixed(2),
      material.transparent ? 't' : 'o',
      material.emissive.getHexString(),
      (material.emissiveIntensity ?? 0).toFixed(2),
      material.side,
    ].join(':');
  }
  return `custom:${material.uuid}`;
}

/**
 * Flatten a model group into one mesh per material. All transforms are baked,
 * so the result can be dropped anywhere and still batched by the renderer.
 */
export function mergeStatic(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[] }>();
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
    if (!material) return;
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const name of Object.keys(geometry.attributes)) {
      if (!MATERIAL_ATTRS.includes(name)) geometry.deleteAttribute(name);
    }
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    if (!geometry.attributes.uv) {
      const count = geometry.attributes.position.count;
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    geometry.applyMatrix4(mesh.matrixWorld);
    const key = materialKey(material);
    const bucket = buckets.get(key);
    if (bucket) bucket.geometries.push(geometry);
    else buckets.set(key, { material, geometries: [geometry] });
  });

  const merged = new THREE.Group();
  for (const { material, geometries } of buckets.values()) {
    if (geometries.length === 0) continue;
    const geometry = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (!geometry) continue;
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    merged.add(mesh);
  }
  merged.userData.parts = [...buckets.values()].reduce((n, b) => n + b.geometries.length, 0);
  return merged;
}

function addAt(group: THREE.Group, model: THREE.Group, x: number, z: number, rotY = 0, y = 0, scale = 1) {
  model.position.set(x, y, z);
  model.rotation.y = rotY;
  if (scale !== 1) model.scale.setScalar(scale);
  group.add(model);
}

export type StreetCoords = { lamps: { x: number; z: number; rotY: number }[]; benches: { x: number; z: number; rotY: number }[] };

/**
 * Street furniture layer: our own lamps, benches, bins, hydrants, signs,
 * cycle hoops and the occasional shelter instead of Kenney placeholders.
 */
export function buildStreetFurnitureLayer(coords: StreetCoords, tier: CityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'city-street-furniture';
  const lampPick = coords.lamps;
  lampPick.forEach((p, i) => {
    const lantern = i % 4 === 1;
    const model = buildStreetLamp({ variant: lantern ? 'lantern' : 'modern', height: lantern ? 3.8 : 4.4 }, { ...KIT, active: false });
    addAt(group, model, p.x, p.z, p.rotY);
    // Companion props keep the sidewalk believable without doubling the lamp count.
    if (i % 5 === 0) addAt(group, buildLitterBin({ variant: i % 10 === 0 ? 'square' : 'round' }, KIT), p.x + Math.cos(p.rotY) * 0.6, p.z + Math.sin(p.rotY) * 0.6, p.rotY + 0.4);
    if (i % 11 === 0) addAt(group, buildFireHydrant({}, { ...KIT, color: '#c23f3a' }), p.x - Math.cos(p.rotY) * 0.5, p.z - Math.sin(p.rotY) * 0.5, p.rotY);
    if (i % 17 === 3) addAt(group, buildMailbox({}, { ...KIT, color: '#1f5c9e' }), p.x + Math.cos(p.rotY + 1.4) * 0.55, p.z + Math.sin(p.rotY + 1.4) * 0.55, p.rotY + Math.PI / 2);
    if (i % 7 === 2) addAt(group, buildStreetSign({ variant: i % 14 === 2 ? 'round' : 'plates' }, { ...KIT, color: '#c23f3a' }), p.x - Math.cos(p.rotY + 1.2) * 0.5, p.z - Math.sin(p.rotY + 1.2) * 0.5, p.rotY);
    if (i % 23 === 5 && tier !== 'low') addAt(group, buildBikeRack({}, KIT), p.x + Math.cos(p.rotY + 0.8) * 0.9, p.z + Math.sin(p.rotY + 0.8) * 0.9, p.rotY + Math.PI / 2);
    if (i % 13 === 7) addAt(group, buildBollard({}, KIT), p.x - Math.cos(p.rotY) * 1.1, p.z - Math.sin(p.rotY) * 1.1, p.rotY);
    if (i % 37 === 12 && tier === 'high') addAt(group, buildBusShelter({}, KIT), p.x + Math.cos(p.rotY + 1.57) * 1.6, p.z + Math.sin(p.rotY + 1.57) * 1.6, p.rotY + Math.PI / 2);
  });
  coords.benches.forEach((p, i) => {
    const model = buildParkBench({ variant: i % 3 === 2 ? 'metal' : 'timber' }, { ...KIT, color: '#b07a44' });
    addAt(group, model, p.x, p.z, p.rotY);
  });
  return mergeStatic(group);
}

/** Boulevard trees, verge shrubs and flowering beds built from the real models. */
export function buildPlantingLayer(
  trees: { x: number; z: number; scale: number }[],
  shrubs: { x: number; z: number; scale: number }[],
  planters: { x: number; z: number; scale: number }[],
  tier: CityTier
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'city-planting';
  const variants = ['broadleaf', 'oval', 'broadleaf', 'young', 'broadleaf', 'palm'] as const;
  trees.forEach((p, i) => {
    const variant = variants[i % variants.length];
    const model = buildPlantingTree({ variant, scale: p.scale, lod: 'city' }, { ...KIT, color: '#3f6b46' });
    addAt(group, model, p.x, p.z, (i * 0.91) % (Math.PI * 2));
  });
  shrubs.forEach((p, i) => {
    const kind = i % 11 === 0 ? 'flower' : 'shrub';
    const model =
      kind === 'flower'
        ? buildFlowerShrub({ variant: i % 33 === 0 ? 'lavender' : i % 22 === 0 ? 'wildflower' : 'pink', lod: 'city' }, KIT)
        : buildPlantingShrub({ variant: i % 7 === 0 ? 'low' : 'round', lod: 'city' }, KIT);
    addAt(group, model, p.x, p.z, (i * 1.37) % (Math.PI * 2), 0, p.scale);
  });
  planters.forEach((p, i) => {
    const model = buildPlantingShrub({ variant: 'hedge', width: 1.4, height: 0.85, lod: 'city' }, KIT);
    addAt(group, model, p.x, p.z, (i * 0.7) % (Math.PI * 2), 0.1, p.scale * 0.9);
  });
  if (tier === 'low') return group;
  return mergeStatic(group);
}

/** Concrete trough planters for medians and plazas. */
export function buildPlanterLayer(planters: { x: number; z: number; scale: number }[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'city-planters';
  planters.forEach((p, i) => {
    const model = buildTroughPlanter({ width: 1.5, depth: 0.7, height: 0.55 }, { ...KIT, color: '#c8c1b3' });
    addAt(group, model, p.x, p.z, (i * 0.7) % (Math.PI * 2), 0, p.scale);
  });
  return mergeStatic(group);
}

export type CityBuildingPlacement = {
  x: number;
  z: number;
  rotY: number;
  spanU: number;
  spanZ: number;
  height: number;
  seed?: number;
};

const BUILDING_STYLES = [
  'modern_grey',
  'brick_awning',
  'grey_door',
  'brick_two_storey',
  'wide_window',
  'concrete_door',
  'narrow_shop',
  'glass_front',
  'yellow_awning',
  'black_awning',
] as const;

const BUILDING_WALLS = [0xd3cec4, 0xb9b2a5, 0xc27a58, 0x9aa0a6, 0xcdc4b4, 0x8f9298, 0xd8cfc0];

/**
 * City massing built from our storefront kit rather than the blocky Kenney
 * shells: a glazed shopfront base with lit upper-floor windows, banded cornice,
 * parapet and rooftop plant.
 */
export function buildCityBuildingsLayer(placements: CityBuildingPlacement[], maxCount: number, tier: CityTier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'city-buildings';
  const cap = Math.min(maxCount, placements.length);
  for (let i = 0; i < cap; i++) {
    const p = placements[i];
    const seed = p.seed ?? i;
    const style = BUILDING_STYLES[seed % BUILDING_STYLES.length];
    const width = Math.max(6, Math.min(18, p.spanU - 0.6));
    const depth = Math.max(6, Math.min(18, p.spanZ - 0.6));
    const floors = Math.max(1, Math.round(p.height / 3.3));
    const model = buildCityBuilding(
      {
        style,
        width,
        depth,
        floors,
        height: p.height,
        wallColour: BUILDING_WALLS[seed % BUILDING_WALLS.length],
        rooftop: tier !== 'low',
        awning: seed % 3 === 0,
        awningColour: seed % 2 === 0 ? 0xe79ab5 : 0xe4c46a,
      },
      KIT
    );
    addAt(group, model, p.x, p.z, p.rotY);
  }
  return mergeStatic(group);
}

/** A single venue frontage built from the shopfront kit. */
export function buildVenueFacade(venue: {
  u0: number;
  u1: number;
  z0: number;
  z1: number;
  height: number;
  doorSide: string;
  palette: { trim: string };
}, seed = 0): THREE.Group {
  const width = Math.max(6, venue.u1 - venue.u0);
  const depth = Math.max(6, venue.z1 - venue.z0);
  const style = BUILDING_STYLES[seed % BUILDING_STYLES.length];
  const floors = Math.max(1, Math.round(venue.height / 3.3));
  const model = buildCityBuilding(
    {
      style,
      width,
      depth,
      floors,
      height: venue.height,
      wallColour: parseInt(venue.palette.trim.replace('#', ''), 16) || 0xc9c4b8,
      rooftop: true,
      awning: true,
    },
    KIT
  );
  const yaw =
    venue.doorSide === 'north' ? Math.PI : venue.doorSide === 'south' ? 0 : venue.doorSide === 'west' ? Math.PI / 2 : -Math.PI / 2;
  model.rotation.y = yaw;
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const centre = bounds.getCenter(new THREE.Vector3());
  // The kit is built around its own origin; re-centre on the venue footprint.
  model.position.set((venue.u0 + venue.u1) / 2 - centre.x, 0.1 - bounds.min.y, (venue.z0 + venue.z1) / 2 - centre.z);
  model.updateMatrixWorld(true);
  return mergeStatic(model);
}
