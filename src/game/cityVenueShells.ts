import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CityVenue, VenueId } from './venues';
import { assetUrl } from './assets/assetUrl';
import { styleKenneyModel } from './assets/kenneyStyle';
import { tuneCitySurfaceMaterial } from './cityMaterial';

const KENNEY_VENUE_LICENSE = 'CC0-1.0';
const MODEL_DIR = '/models/kenney/city-commercial';

const VENUE_SHELL: Record<VenueId, string> = {
  community_center: 'building-l',
  cafe: 'low-detail-building-a',
  library: 'building-skyscraper-b',
  cinema: 'building-skyscraper-d',
  event_hall: 'building-skyscraper-e',
  nightclub: 'building-skyscraper-a',
  bar: 'building-g',
  toke_lounge: 'low-detail-building-c',
  market: 'building-skyscraper-c',
  restaurant: 'building-h',
  med_deck: 'building-m',
};

const loader = new GLTFLoader();
const templateCache = new Map<string, Promise<THREE.Group | null>>();

function loadCommercialShell(model: string): Promise<THREE.Group | null> {
  const cached = templateCache.get(model);
  if (cached) return cached;
  const promise = new Promise<THREE.Group | null>((resolve) => {
    loader.load(
      assetUrl(`${MODEL_DIR}/${model}.glb`),
      (gltf) => {
        const root = gltf.scene;
        root.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = true;
            mesh.receiveShadow = true;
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

function doorYaw(venue: CityVenue): number {
  switch (venue.doorSide) {
    case 'north':
      return Math.PI;
    case 'south':
      return 0;
    case 'west':
      return Math.PI / 2;
    case 'east':
    default:
      return -Math.PI / 2;
  }
}

/** Mount a CC0 Kenney commercial façade shell on the venue block (interiors stay procedural). */
export function mountKenneyVenueShell(venueGroup: THREE.Group, venue: CityVenue): void {
  const model = VENUE_SHELL[venue.id];
  void loadCommercialShell(model).then((template) => {
    if (!template) return;
    const shell = template.clone(true);
    const spanU = venue.u1 - venue.u0;
    const spanZ = venue.z1 - venue.z0;
    shell.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(shell);
    const size = bounds.getSize(new THREE.Vector3());
    const targetH = Math.min(venue.height + 2.4, 48);
    const scale = Math.min(
      (spanU * 0.94) / Math.max(size.x, 0.1),
      (spanZ * 0.94) / Math.max(size.z, 0.1),
      targetH / Math.max(size.y, 0.1)
    );
    shell.scale.setScalar(scale);
    shell.rotation.y = doorYaw(venue);
    shell.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(shell);
    const cu = (venue.u0 + venue.u1) / 2;
    const cz = (venue.z0 + venue.z1) / 2;
    shell.position.set(cu, 0.12, cz);
    shell.position.sub(b2.getCenter(new THREE.Vector3()));
    shell.position.y -= b2.min.y - 0.12;
    styleKenneyModel(shell, {
      color: venue.palette.trim,
      styleGroup: 'loftlife-city',
    });
    shell.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial) tuneCitySurfaceMaterial(mat, 'high');
        }
      }
    });
    shell.name = `kenney-venue-shell-${venue.id}`;
    shell.userData.kenneyLicense = KENNEY_VENUE_LICENSE;
    shell.userData.venueShell = venue.id;
    venueGroup.add(shell);
  });
}