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
      vec3 c = texel.rgb;
      vec3 graded = pow(max(c, 0.0), vec3(0.97));
      graded = (graded - 0.5) * 1.06 + 0.5;
      graded *= vec3(1.035, 1.008, 0.97);
      float vig = smoothstep(0.55, 1.15, length(vUv - 0.5));
      graded *= mix(1.0, 0.9, vig);
      graded = clamp(graded, 0.0, 1.0);
      gl_FragColor = vec4(mix(c, graded, clamp(uStrength, 0.0, 1.0)), texel.a);
    }
  `,
};

export function createCityPostFX(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  quality: CityRenderTier,
  options?: { ssao?: boolean }
): CityPostFX | null {
  if (quality === 'low') return null;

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
    quality === 'high' ? 0.22 : 0.16,
    0.42,
    quality === 'high' ? 0.86 : 0.92
  );
  composer.addPass(bloom);

  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  return {
    render: () => composer.render(),
    setSize: (width, height) => composer.setSize(width, height),
    dispose: () => composer.dispose(),
    setGrade: (strength) => {
      grade.uniforms.uStrength.value = strength;
    },
  };
}
