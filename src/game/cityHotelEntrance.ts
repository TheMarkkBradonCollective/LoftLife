import * as THREE from 'three';
import { tuneCitySurfaceMaterial } from './cityMaterial';

export type HotelEntranceQuality = 'high' | 'medium' | 'low';

/**
 * Glass porte-cochère over the dressed forecourt. Props, carpet and paving
 * are built with the portal so this only adds the canopy, soffit light and
 * marquee glow.
 */
export function polishHotelPortalExterior(
  loftPortalGroup: THREE.Group,
  _maxAnisotropy: number,
  quality: HotelEntranceQuality
): void {
  const existingAwning = loftPortalGroup.getObjectByName('hotel-legacy-awning');
  if (existingAwning) loftPortalGroup.remove(existingAwning);
  const existingCanopy = loftPortalGroup.getObjectByName('hotel-glass-canopy');
  if (existingCanopy) loftPortalGroup.remove(existingCanopy);

  const canopy = new THREE.Group();
  canopy.name = 'hotel-glass-canopy';
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x2a3038,
    roughness: 0.28,
    metalness: 0.82,
  });
  tuneCitySurfaceMaterial(frameMat, quality);
  frameMat.envMapIntensity = quality === 'high' ? 1.05 : 0.5;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8f4ff,
    roughness: 0.06,
    metalness: 0.05,
    transmission: quality === 'low' ? 0 : 0.72,
    transparent: true,
    opacity: 0.88,
    thickness: 0.12,
    envMapIntensity: quality === 'high' ? 1.15 : 0.55,
  });

  for (const sx of [-2.15, 2.15]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.55, 0.08), frameMat);
    post.position.set(sx, 1.45, 1.85);
    post.castShadow = true;
    canopy.add(post);
  }
  for (const sz of [0.35, 1.15, 1.9]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.06, 0.05), frameMat);
    rib.position.set(0, 2.78, sz);
    canopy.add(rib);
  }
  const glass = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, 1.9), glassMat);
  glass.position.set(0, 2.9, 1.1);
  glass.castShadow = true;
  canopy.add(glass);
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.16, 0.08), frameMat);
  fascia.position.set(0, 2.78, 2.02);
  fascia.castShadow = true;
  canopy.add(fascia);
  const soffit = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.05, 1.65),
    new THREE.MeshStandardMaterial({
      color: 0xfff0d8,
      emissive: 0xffd8a0,
      emissiveIntensity: quality === 'low' ? 0.25 : 0.55,
      roughness: 0.35,
    })
  );
  soffit.position.set(0, 2.82, 1.0);
  canopy.add(soffit);
  loftPortalGroup.add(canopy);

  const lobbyLight = new THREE.PointLight(0xffe0b8, quality === 'low' ? 0.9 : 2.2, 9, 1.8);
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
    mat.emissiveIntensity = quality === 'low' ? 0.55 : 1.2;
    mat.toneMapped = false;
  }
}
