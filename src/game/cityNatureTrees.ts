import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from './assets/assetUrl';
import { styleKenneyModel } from './assets/kenneyStyle';

const MODELS = ['tree_oak', 'tree_default', 'tree_pineRoundB'] as const;
const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group | null>>();

function loadTree(model: string): Promise<THREE.Group | null> {
  const hit = cache.get(model);
  if (hit) return hit;
  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      assetUrl(`/models/kenney/nature/${model}.glb`),
      (gltf) => resolve(gltf.scene),
      undefined,
      () => resolve(null)
    );
  });
  cache.set(model, promise);
  return promise;
}

export type StreetTreePlacement = { x: number; z: number; scale: number };

/** Kenney nature trees for boulevards (replaces primitive spheres on medium/high). */
export function mountKenneyStreetTrees(
  parent: THREE.Group,
  placements: StreetTreePlacement[],
  maxCount: number,
  detailed: boolean
): void {
  if (!detailed || placements.length === 0) return;
  const stride = Math.max(1, Math.ceil(placements.length / Math.max(1, maxCount)));
  const pick = placements.filter((_, i) => i % stride === 0).slice(0, maxCount);
  if (pick.length === 0) return;

  const layer = new THREE.Group();
  layer.name = 'kenney-street-trees';
  parent.add(layer);

  for (let i = 0; i < pick.length; i++) {
    const p = pick[i];
    const model = MODELS[i % MODELS.length];
    void loadTree(model).then((template) => {
      if (!template) return;
      const tree = template.clone(true);
      const scale = p.scale * (model.includes('pine') ? 1.35 : 1.05);
      tree.scale.setScalar(scale);
      tree.position.set(p.x, 0, p.z);
      tree.rotation.y = (i * 0.91) % (Math.PI * 2);
      tree.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(tree);
      tree.position.y -= bounds.min.y;
      styleKenneyModel(tree, { color: '#5f8c5a', styleGroup: 'loftlife-city' });
      tree.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });
      layer.add(tree);
    });
  }
}