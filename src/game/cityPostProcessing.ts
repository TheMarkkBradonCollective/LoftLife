import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export type CityVisualQuality = 'low' | 'medium' | 'high';

export type CityPostFX = {
  render: () => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
};

/**
 * Bloom blurs half-float buffers. When a GPU cannot render or linearly filter
 * those buffers, the samples come back white and the whole frame clips.
 */
export function rendererSupportsCityPost(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext();
  const color =
    Boolean(gl.getExtension('EXT_color_buffer_float')) ||
    Boolean(gl.getExtension('EXT_color_buffer_half_float'));
  const linear =
    Boolean(gl.getExtension('OES_texture_float_linear')) ||
    Boolean(gl.getExtension('OES_texture_half_float_linear'));
  return color && linear;
}

export function createCityPostFX(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  quality: CityVisualQuality
): CityPostFX | null {
  // Low is the direct renderer path: one ACES pass, no bloom, no SSAO.
  if (quality === 'low') return null;
  if (!rendererSupportsCityPost(renderer)) return null;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const size = renderer.getSize(new THREE.Vector2());
  const pixelRatio = renderer.getPixelRatio();
  const bufferWidth = Math.max(1, Math.floor(size.x * pixelRatio));
  const bufferHeight = Math.max(1, Math.floor(size.y * pixelRatio));

  if (quality === 'high') {
    const ssao = new SSAOPass(scene, camera, bufferWidth, bufferHeight);
    ssao.kernelRadius = 8;
    ssao.minDistance = 0.002;
    ssao.maxDistance = 0.12;
    composer.addPass(ssao);
  }

  // RenderPass writes linear HDR. Tone mapping has not run yet, so sunlit
  // walls sit near 1.0. A threshold under that selects the whole outdoor
  // frame; the bloom composite then clips it to white.
  const bloom = new UnrealBloomPass(
    size,
    quality === 'high' ? 0.06 : 0.04,
    0.28,
    quality === 'high' ? 1.85 : 2.05
  );
  composer.addPass(bloom);

  // OutputPass is the only ACES + sRGB conversion. UnrealBloomPass must not
  // be last: as the last pass it tone-maps the picture and then additively
  // blends unmapped bloom into the 8-bit canvas, which is the outdoor blowout.
  composer.addPass(new OutputPass());

  return {
    render: () => composer.render(),
    setSize: (width, height) => composer.setSize(width, height),
    dispose: () => composer.dispose(),
  };
}
