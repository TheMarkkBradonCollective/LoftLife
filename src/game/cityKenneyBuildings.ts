import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CityBlock } from './cityLayout';
import { uzToWorldX } from './cityLayout';
import { assetUrl } from './assets/assetUrl';
import { styleKenneyModel } from './assets/kenneyStyle';

/**
 * Licensed CC0-1.0 Kenney modular-building samples used as city shells.
 * Source: https://github.com/shorepine/kenney (kits: modular-buildings, building).
 */
const KENNEY_CITY_LICENSE = 'CC0-1.0';
const MODULAR_DIR = '/models/kenney/modular-buildings';
const COMMERCIAL_DIR = '/models/kenney/city-commercial';

export type KenneyCityKit = 'modular' | 'commercial';

export type KenneyCityPlacement = {
  model: string;
  kit: KenneyCityKit;
  x: number;
  z: number;
  rotY: number;
  spanU: number;
  spanZ: number;
  height: number;
};

const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<THREE.Group | null>>();

function loadTemplate(model: string, kit: KenneyCityKit): Promise<THREE.Group | null> {
  const cacheKey = `${kit}:${model}`;
  const cached = templateCache.get(cacheKey);
  if (cached) return cached;
  const dir = kit === 'commercial' ? COMMERCIAL_DIR : MODULAR_DIR;
  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      assetUrl(`${dir}/${model}.glb`),
      (gltf) => {
        const root = gltf.scene;
        root.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = true;
          }
        });
        resolve(root);
      },
      undefined,
      () => resolve(null)
    );
  });
  templateCache.set(cacheKey, promise);
  return promise;
}

export function shouldUseKenneyMassing(blk: CityBlock): boolean {
  if (blk.kind !== 'building') return false;
  if (blk.height < 10) return false;
  if (blk.district === 'parks' || blk.district === 'transport') return false;
  const seed = (blk.col * 19 + blk.row * 37) % 100;
  const threshold =
    blk.district === 'downtown' || blk.district === 'luxury'
      ? 12
      : blk.district === 'civic' || blk.district === 'retail'
        ? 22
        : blk.district === 'industrial'
          ? 28
          : 38;
  return seed > threshold;
}

function kenneyKitFor(blk: CityBlock): KenneyCityKit {
  if (blk.district === 'industrial' || blk.height > 34) return 'commercial';
  if (blk.district === 'downtown' || blk.district === 'luxury') return 'commercial';
  return 'modular';
}

export function kenneyModelFor(blk: CityBlock): string {
  const { district, height, col, row } = blk;
  const kit = kenneyKitFor(blk);
  if (kit === 'commercial') {
    if (height > 36 || district === 'luxury' || district === 'downtown') {
      const towers = ['building-skyscraper-a', 'building-skyscraper-b', 'building-skyscraper-c'] as const;
      return towers[(col + row * 3) % towers.length];
    }
    if (district === 'industrial') {
      const sheds = ['low-detail-building-h', 'low-detail-building-i', 'low-detail-building-j'] as const;
      return sheds[(col + row) % sheds.length];
    }
    const mid = ['building-f', 'building-g', 'building-h', 'building-i'] as const;
    return mid[(col * 5 + row) % mid.length];
  }
  if (height > 36 || district === 'luxury' || district === 'downtown') {
    const towers = ['building-sample-tower-a', 'building-sample-tower-b', 'building-sample-tower-c'] as const;
    return towers[(col + row * 3) % towers.length];
  }
  if (district.startsWith('residential') || district === 'arts') {
    const houses = ['building-sample-house-a', 'building-sample-house-b', 'building-sample-house-c'] as const;
    return houses[(col * 7 + row) % houses.length];
  }
  return (col + row) % 2 === 0 ? 'building-sample-house-c' : 'building-sample-tower-b';
}

export function placementFromBlock(
  u0: number,
  u1: number,
  z0: number,
  z1: number,
  blk: CityBlock,
  rotY = 0,
  massHeight = blk.height
): KenneyCityPlacement {
  const cx = (u0 + u1) / 2;
  const cz = (z0 + z1) / 2;
  const sample = { ...blk, height: massHeight };
  return {
    model: kenneyModelFor(sample),
    kit: kenneyKitFor(sample),
    x: uzToWorldX(cx, cz),
    z: cz,
    rotY,
    spanU: Math.max(6, u1 - u0),
    spanZ: Math.max(6, z1 - z0),
    height: massHeight,
  };
}

export function mountKenneyCityBuildings(
  parent: THREE.Group,
  placements: KenneyCityPlacement[],
  maxCount: number
): void {
  const capped = placements.slice(0, maxCount);
  const byModel = new Map<string, KenneyCityPlacement[]>();
  for (const p of capped) {
    const key = `${p.kit}:${p.model}`;
    const list = byModel.get(key) ?? [];
    list.push(p);
    byModel.set(key, list);
  }

  for (const [key, list] of byModel) {
    const [kit, model] = key.split(':') as [KenneyCityKit, string];
    void loadTemplate(model, kit).then((template) => {
      if (!template) return;
      for (const p of list) {
        const shell = template.clone(true);
        shell.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(shell);
        const size = bounds.getSize(new THREE.Vector3());
        const scale = Math.min((p.spanU * 0.92) / Math.max(size.x, 0.1), (p.spanZ * 0.92) / Math.max(size.z, 0.1));
        shell.scale.setScalar(scale);
        shell.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(shell);
        shell.position.set(p.x, p.height > 28 ? 0.02 : 0.14, p.z);
        shell.position.sub(b2.getCenter(new THREE.Vector3()));
        shell.position.y -= b2.min.y - (p.height > 28 ? 0.02 : 0.14);
        shell.rotation.y = p.rotY;
        styleKenneyModel(shell, {
          color: '#cfc3b2',
          styleGroup: 'loftlife-city',
        });
        shell.userData.kenneyLicense = KENNEY_CITY_LICENSE;
        parent.add(shell);
      }
    });
  }
}