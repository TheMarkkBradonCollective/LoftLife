import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from './assets/assetUrl';
import { styleKenneyModel } from './assets/kenneyStyle';

/** CC0-1.0 Kenney furniture samples used as sidewalk furniture. */
const KENNEY_STREET_LICENSE = 'CC0-1.0';

export type StreetPropPlacement = { x: number; z: number; rotY: number };

const STREET_MODELS = {
  lamp: 'lampSquareFloor',
  bench: 'benchCushionLow',
} as const;

const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<THREE.Group | null>>();

function loadStreetProp(model: string): Promise<THREE.Group | null> {
  const cached = templateCache.get(model);
  if (cached) return cached;
  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      assetUrl(`/models/kenney/furniture/${model}.glb`),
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
  templateCache.set(model, promise);
  return promise;
}

function mountBatch(
  parent: THREE.Group,
  model: string,
  placements: StreetPropPlacement[],
  groundLift: number,
  uniformScale: number
) {
  if (placements.length === 0) return;
  void loadStreetProp(model).then((template) => {
    if (!template) return;
    const layer = new THREE.Group();
    layer.name = `kenney-street-${model}`;
    for (const p of placements) {
      const prop = template.clone(true);
      prop.scale.setScalar(uniformScale);
      prop.rotation.y = p.rotY;
      prop.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(prop);
      prop.position.set(p.x, groundLift - bounds.min.y, p.z);
      styleKenneyModel(prop, { color: '#d8d2c8', styleGroup: 'loftlife-city' });
      prop.userData.kenneyLicense = KENNEY_STREET_LICENSE;
      layer.add(prop);
    }
    parent.add(layer);
  });
}

/** Replace primitive street lamps and benches with instanced Kenney GLBs (capped for mobile). */
export function mountKenneyStreetProps(
  parent: THREE.Group,
  lamps: StreetPropPlacement[],
  benches: StreetPropPlacement[],
  maxLamps: number,
  maxBenches: number
): void {
  const lampStride = Math.max(1, Math.ceil(lamps.length / Math.max(1, maxLamps)));
  const benchStride = Math.max(1, Math.ceil(benches.length / Math.max(1, maxBenches)));
  const lampPick = lamps.filter((_, i) => i % lampStride === 0).slice(0, maxLamps);
  const benchPick = benches.filter((_, i) => i % benchStride === 0).slice(0, maxBenches);
  mountBatch(parent, STREET_MODELS.lamp, lampPick, 0.02, 2.1);
  mountBatch(parent, STREET_MODELS.bench, benchPick, 0.02, 1.15);
}