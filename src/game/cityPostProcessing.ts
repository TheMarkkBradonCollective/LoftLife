import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { CityRenderTier } from './cityRenderTier';

export type CityPostFX = {
  render: () => void;
  setSize: (width: number, height: number) => void;
  dispose: () => void;
  /** 1 outdoors, 0 inside so interior lighting stays independent of the grade. */
  setGrade: (strength: number) => void;
};

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uStrength: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 c = max(texel.rgb, 0.0);
      // Linear HDR. Do not clamp to 1 — ACES in OutputPass is the only
      // display transform, and a clamp here turns sunlit streets white.
      vec3 graded = pow(c, vec3(0.97)) * vec3(1.02, 1.0, 0.97);
      gl_FragColor = vec4(mix(c, graded, clamp(uStrength, 0.0, 1.0)), texel.a);
    }
  `,
};

/**
 * Bloom blurs half-float buffers. When a GPU cannot render or linearly filter
 * those buffers, the samples come back white and the whole frame clips.
 * Fall through to the forward pass so ACES and sRGB still run exactly once.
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
  quality: CityRenderTier,
  options?: { ssao?: boolean }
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

  const useSsao = quality === 'high' && options?.ssao !== false;
  if (useSsao) {
    const ssao = new SSAOPass(scene, camera, bufferWidth, bufferHeight);
    ssao.kernelRadius = 6;
    ssao.minDistance = 0.0015;
    ssao.maxDistance = 0.09;
    composer.addPass(ssao);
  }

  // RenderPass writes linear HDR. Tone mapping has not run yet, so sunlit
  // walls sit near 1.0. A threshold under that selects the whole outdoor
  // frame; the bloom composite then clips it to white.
  const bloom = new UnrealBloomPass(
    size,
    quality === 'high' ? 0.08 : 0.03,
    0.22,
    quality === 'high' ? 1.2 : 1.45
  );
  composer.addPass(bloom);

  const grade = new ShaderPass(GradeShader);
  if (grade.material) grade.material.toneMapped = false;
  composer.addPass(grade);
  const output = new OutputPass();
  // OutputPass is the only ACES + sRGB conversion. Leaving toneMapped on
  // would ask this pass to do it again. UnrealBloomPass must not be last:
  // as the last pass it tone-maps the picture and then additively blends
  // unmapped bloom into the 8-bit canvas, which is the outdoor blowout.
  output.material.toneMapped = false;
  composer.addPass(output);

  return {
    render: () => composer.render(),
    setSize: (width, height) => composer.setSize(width, height),
    dispose: () => composer.dispose(),
    setGrade: (strength) => {
      grade.uniforms.uStrength.value = strength;
    },
  };
}
