import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { assetUrl } from './assets/assetUrl';
import type { CityRenderTier } from './cityRenderTier';
import { trackCityAsset } from './cityPbr';

const HDRI = '/textures/city/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr';

function fallbackRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, pmrem: THREE.PMREMGenerator): void {
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
}

/**
 * Image-based lighting for medium/high (and capture). Low tier keeps the
 * cheap procedural room probe so phones and software GL stay light.
 * Poly Haven CC0 — see public/textures/city/LICENSES.md.
 */
export function applyCityEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  tier: CityRenderTier
): void {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  if (tier === 'low') {
    fallbackRoom(renderer, scene, pmrem);
    return;
  }

  const done = trackCityAsset();
  new RGBELoader().load(
    assetUrl(HDRI),
    (hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = pmrem.fromEquirectangular(hdr).texture;
      if ('environmentRotation' in scene) {
        (scene as THREE.Scene & { environmentRotation: THREE.Euler }).environmentRotation.set(
          0,
          Math.PI * 0.72,
          0
        );
      }
      hdr.dispose();
      pmrem.dispose();
      done();
    },
    undefined,
    () => {
      fallbackRoom(renderer, scene, pmrem);
      done();
    }
  );
}
