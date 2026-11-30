import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from './assets/assetUrl';
import { styleKenneyModel } from './assets/kenneyStyle';
import { createForecourtStoneTexture, createHotelCarpetTexture } from './textures';
import { tuneCitySurfaceMaterial } from './cityMaterial';

export type HotelEntranceQuality = 'high' | 'medium' | 'low';

const loader = new GLTFLoader();
let bushTemplate: Promise<THREE.Group | null> | null = null;
let planterTemplate: Promise<THREE.Group | null> | null = null;

function loadKenney(relative: string): Promise<THREE.Group | null> {
  return new Promise((resolve) => {
    loader.load(
      assetUrl(relative),
      (gltf) => resolve(gltf.scene),
      undefined,
      () => resolve(null)
    );
  });
}

function bush(): Promise<THREE.Group | null> {
  bushTemplate ??= loadKenney('/models/kenney/nature/plant_bushDetailed.glb');
  return bushTemplate;
}

function planter(): Promise<THREE.Group | null> {
  planterTemplate ??= loadKenney('/models/kenney/furniture/pottedPlant.glb');
  return planterTemplate;
}

/** Richer porte-cochère: textured paving, canopy, lobby glow, Kenney planters. */
export function polishHotelPortalExterior(
  loftPortalGroup: THREE.Group,
  maxAnisotropy: number,
  quality: HotelEntranceQuality
): void {
  const forecourtTex = createForecourtStoneTexture(maxAnisotropy);
  const carpetTex = createHotelCarpetTexture(maxAnisotropy);

  for (const child of loftPortalGroup.children) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) continue;

    if (mesh.geometry instanceof THREE.PlaneGeometry && mesh.rotation.x < 0) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (Math.abs(mesh.position.z - 3.35) < 0.5) {
        mat.map = forecourtTex;
        mat.roughness = 0.78;
        mat.metalness = 0.04;
        mat.color.set(0xffffff);
        tuneCitySurfaceMaterial(mat, quality);
        mesh.receiveShadow = true;
      }
      if (Math.abs(mesh.position.z - 0.95) < 0.3 && mesh.position.y < 0.1) {
        mat.map = carpetTex;
        mat.roughness = 0.92;
        mat.metalness = 0.02;
        mat.color.set(0xffffff);
        mesh.position.y = 0.032;
        tuneCitySurfaceMaterial(mat, quality);
      }
    }
  }

  const existingAwning = loftPortalGroup.getObjectByName('hotel-legacy-awning');
  if (existingAwning) loftPortalGroup.remove(existingAwning);

  const canopy = new THREE.Group();
  canopy.name = 'hotel-glass-canopy';
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x2a3038,
    roughness: 0.28,
    metalness: 0.82,
  });
  tuneCitySurfaceMaterial(frameMat, quality);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8f4ff,
    roughness: 0.06,
    metalness: 0.05,
    transmission: quality === 'low' ? 0 : 0.72,
    transparent: true,
    opacity: 0.88,
    thickness: 0.12,
    envMapIntensity: quality === 'high' ? 1.1 : 0.55,
  });

  for (const sx of [-2.05, 2.05]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 1.75), frameMat);
    post.position.set(sx, 2.78, 1.05);
    post.castShadow = true;
    canopy.add(post);
  }
  const glass = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.05, 1.82), glassMat);
  glass.position.set(0, 2.92, 1.02);
  glass.castShadow = true;
  canopy.add(glass);
  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.06, 1.7),
    new THREE.MeshStandardMaterial({
      color: 0xfff0d8,
      emissive: 0xffd8a0,
      emissiveIntensity: quality === 'low' ? 0.25 : 0.65,
      roughness: 0.35,
    })
  );
  soffit.position.set(0, 2.86, 1.0);
  canopy.add(soffit);
  loftPortalGroup.add(canopy);

  const lobbyLight = new THREE.PointLight(0xffe0b8, quality === 'low' ? 0.9 : 2.4, 9, 1.8);
  lobbyLight.position.set(0, 2.1, -0.4);
  loftPortalGroup.add(lobbyLight);

  const marquee = loftPortalGroup.children.find(
    (c) =>
      c instanceof THREE.Mesh &&
      (c as THREE.Mesh).geometry instanceof THREE.BoxGeometry &&
      (c as THREE.Mesh).position.y > 3.4 &&
      (c as THREE.Mesh).position.y < 3.7
  ) as THREE.Mesh | undefined;
  if (marquee?.material) {
    const mat = marquee.material as THREE.MeshStandardMaterial;
    mat.emissive = new THREE.Color(0x39ff14);
    mat.emissiveIntensity = quality === 'low' ? 0.55 : 1.35;
    mat.toneMapped = false;
  }

  if (quality === 'low') return;

  const hedgePositions = [
    { x: -4.6, z: 2.0 },
    { x: 4.6, z: 2.0 },
  ];
  void bush().then((template) => {
    if (!template) return;
    for (const p of hedgePositions) {
      const bushMesh = template.clone(true);
      bushMesh.scale.setScalar(1.35);
      bushMesh.position.set(p.x, 0.12, p.z);
      styleKenneyModel(bushMesh, { color: '#4f7a52', styleGroup: 'loftlife-city' });
      loftPortalGroup.add(bushMesh);
    }
  });

  void planter().then((template) => {
    if (!template) return;
    for (const sx of [-3.2, 3.2]) {
      const pot = template.clone(true);
      pot.scale.setScalar(1.2);
      pot.position.set(sx, 0.08, 3.15);
      styleKenneyModel(pot, { color: '#c9c1b4', styleGroup: 'loftlife-city' });
      loftPortalGroup.add(pot);
    }
  });
}