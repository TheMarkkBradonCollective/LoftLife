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

function canRenderHalfFloat(renderer: THREE.WebGLRenderer): boolean {
  const gl = renderer.getContext();
  if (renderer.capabilities.isWebGL2) {
    return gl.getExtension('EXT_color_buffer_float') != null;
  }
  return gl.getExtension('EXT_color_buffer_half_float') != null;
}

export function createCityPostFX(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  quality: CityRenderTier,
  options?: { ssao?: boolean }
): CityPostFX | null {
  if (quality === 'low') return null;
  // A half-float buffer that the GPU cannot render reads back as white.
  // Fall through to the forward pass so ACES and sRGB run exactly once.
  if (!canRenderHalfFloat(renderer)) return null;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const useSsao = quality === 'high' && options?.ssao !== false;
  if (useSsao) {
    const ssao = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight);
    ssao.kernelRadius = 6;
    ssao.minDistance = 0.0015;
    ssao.maxDistance = 0.09;
    composer.addPass(ssao);
  }

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    quality === 'high' ? 0.08 : 0.03,
    0.22,
    quality === 'high' ? 1.2 : 1.45
  );
  composer.addPass(bloom);

  const grade = new ShaderPass(GradeShader);
  if (grade.material) grade.material.toneMapped = false;
  composer.addPass(grade);
  const output = new OutputPass();
  // OutputPass applies ACES and the sRGB transfer itself. Leaving toneMapped
  // on would ask the forward shader to do it again when this draws to the screen.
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
