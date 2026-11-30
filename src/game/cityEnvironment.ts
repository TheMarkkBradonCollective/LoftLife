import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { assetUrl } from './assets/assetUrl';
import type { CityRenderTier } from './cityRenderTier';
import { trackCityAsset } from './cityPbr';

const HDRI = '/textures/city/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr';

export type CityEnvironment = {
  /** Sky probe outdoors; the neutral room probe indoors so suites stay independent. */
  setOutdoor: (outdoor: boolean) => void;
  dispose: () => void;
};

/**
 * Image-based lighting for medium/high (and capture). Low tier keeps the
 * cheap procedural room probe so phones and software GL stay light.
 * The sky HDRI is applied only while the player is outdoors — interiors keep
 * the room probe. Poly Haven CC0 — see public/textures/city/LICENSES.md.
 */
export function applyCityEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  tier: CityRenderTier
): CityEnvironment {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  let sky: THREE.Texture | null = null;
  let outdoor = false;

  const apply = () => {
    if (outdoor && sky) {
      scene.environment = sky;
      scene.environmentIntensity = 0.42;
      if ('environmentRotation' in scene) {
        (scene as THREE.Scene & { environmentRotation: THREE.Euler }).environmentRotation.set(
          0,
          Math.PI * 0.72,
          0
        );
      }
    } else {
      scene.environment = room;
      scene.environmentIntensity = 1;
    }
  };
  apply();

  if (tier !== 'low') {
    const done = trackCityAsset();
    new RGBELoader().load(
      assetUrl(HDRI),
      (hdr) => {
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        sky = pmrem.fromEquirectangular(hdr).texture;
        hdr.dispose();
        apply();
        done();
      },
      undefined,
      () => done()
    );
  }

  return {
    setOutdoor(next) {
      outdoor = next;
      apply();
    },
    dispose() {
      room.dispose();
      sky?.dispose();
      pmrem.dispose();
    },
  };
}
