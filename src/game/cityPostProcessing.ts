import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export type CityVisualQuality = 'low' | 'medium' | 'high';

export type CityPostFX = {
  render: () => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
};

export function createCityPostFX(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  quality: CityVisualQuality
): CityPostFX | null {
  if (quality === 'low') return null;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  if (quality === 'high') {
    const ssao = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight);
    ssao.kernelRadius = 8;
    ssao.minDistance = 0.002;
    ssao.maxDistance = 0.12;
    composer.addPass(ssao);
  }

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    quality === 'high' ? 0.32 : 0.22,
    0.45,
    quality === 'high' ? 0.82 : 0.9
  );
  composer.addPass(bloom);

  return {
    render: () => composer.render(),
    setSize: (width, height) => composer.setSize(width, height),
    dispose: () => composer.dispose(),
  };
}