import * as THREE from 'three';
import { assetUrl } from './assets/assetUrl';
import { tuneCitySurfaceMaterial } from './cityMaterial';
import type { CityRenderTier } from './cityRenderTier';

export type CityPbrId = 'asphalt' | 'concrete' | 'grass' | 'carpet' | 'plaster' | 'wood';
export type CityMapMode = 'planar' | 'triplanar' | 'uv';

type SurfaceOptions = {
  /** World metres covered by one tile. Used by planar and triplanar mapping. */
  tile?: [number, number];
  /** UV repeat for mode `uv` (box and plane faces authored in 0–1). */
  repeat?: [number, number];
  mode?: CityMapMode;
  color?: number;
  roughness?: number;
  metalness?: number;
};

/** Shown until the photo loads, and if the photo is missing. Never pure white. */
const FALLBACK: Record<CityPbrId, number> = {
  asphalt: 0x3a3e44,
  concrete: 0x8b877f,
  grass: 0x3e6a3c,
  carpet: 0x92202a,
  plaster: 0xb7ab9a,
  wood: 0x7a5a3a,
};

const TILE: Record<CityPbrId, [number, number]> = {
  asphalt: [3.4, 3.4],
  concrete: [2.4, 1.2],
  grass: [2.2, 2.2],
  carpet: [0.45, 0.45],
  plaster: [1.8, 1.8],
  wood: [1.2, 1.2],
};

const loader = new THREE.TextureLoader();
let pendingAssets = 0;
const idleWaiters = new Set<() => void>();
const textureCache = new Map<string, Promise<THREE.Texture>>();

/** Counts an async city asset (PBR map or HDRI) toward the capture idle gate. */
export function trackCityAsset(): () => void {
  pendingAssets += 1;
  let settled = false;
  return () => {
    if (settled) return;
    settled = true;
    pendingAssets = Math.max(0, pendingAssets - 1);
    if (pendingAssets === 0) {
      for (const waiter of idleWaiters) waiter();
      idleWaiters.clear();
    }
  };
}

/** True once every city PBR / HDRI request has resolved or failed. */
export function cityAssetsPending(): number {
  return pendingAssets;
}

export function onCityAssetsIdle(cb: () => void): void {
  if (pendingAssets === 0) cb();
  else idleWaiters.add(cb);
}

function loadTexture(
  url: string,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  repeat: [number, number],
  onReady: (tex: THREE.Texture) => void
): void {
  const key = `${url}|${colorSpace}|${anisotropy}|${repeat[0]}|${repeat[1]}`;
  let pending = textureCache.get(key);
  if (!pending) {
    const done = trackCityAsset();
    pending = new Promise((resolve, reject) => {
      loader.load(
        assetUrl(url),
        (tex) => {
          tex.colorSpace = colorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          tex.repeat.set(repeat[0], repeat[1]);
          tex.anisotropy = anisotropy;
          tex.needsUpdate = true;
          resolve(tex);
          done();
        },
        undefined,
        (err) => {
          done();
          reject(err);
        }
      );
    });
    textureCache.set(key, pending);
  }
  pending.then(
    (tex) => {
      const copy = tex.clone();
      copy.colorSpace = tex.colorSpace;
      copy.wrapS = tex.wrapS;
      copy.wrapT = tex.wrapT;
      copy.repeat.copy(tex.repeat);
      copy.anisotropy = tex.anisotropy;
      copy.needsUpdate = true;
      onReady(copy);
    },
    () => undefined
  );
}

const PLANAR_VERTEX = /* glsl */ `
#include <uv_vertex>
vCityWorld = (modelMatrix * vec4(position, 1.0)).xyz;
vCityNormal = normalize(mat3(modelMatrix) * normal);
vec2 cityUv = vCityWorld.xz * uCityTile;
#ifdef USE_MAP
  vMapUv = cityUv;
#endif
#ifdef USE_NORMALMAP
  vNormalMapUv = cityUv;
#endif
#ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv = cityUv;
#endif
`;

const PLANAR_MAP = /* glsl */ `
#ifdef USE_MAP
  vec2 uvA = vMapUv;
  vec2 uvB = mat2(0.82, -0.57, 0.57, 0.82) * vMapUv + vec2(0.37, 0.19);
  vec4 sa = texture2D(map, uvA);
  vec4 sb = texture2D(map, uvB);
  float cell = fract(sin(dot(floor(uvA * 0.33), vec2(127.1, 311.7))) * 43758.5453);
  vec4 sampledDiffuseColor = mix(sa, sb, smoothstep(0.12, 0.88, cell) * 0.58);
  float macro = fract(sin(dot(floor(uvA * 0.18), vec2(269.5, 183.3))) * 43758.5453);
  sampledDiffuseColor.rgb *= mix(0.9, 1.08, macro);
  diffuseColor *= sampledDiffuseColor;
#endif
`;

const TRIPLANAR_MAP = /* glsl */ `
#ifdef USE_MAP
  vec3 bn = abs(normalize(vCityNormal));
  bn = pow(bn, vec3(4.0));
  bn /= max(bn.x + bn.y + bn.z, 0.0001);
  vec2 uvX = vCityWorld.zy * uCityTile;
  vec2 uvY = vCityWorld.xz * uCityTile;
  vec2 uvZ = vCityWorld.xy * uCityTile;
  vec4 sampledDiffuseColor =
    texture2D(map, uvX) * bn.x +
    texture2D(map, uvY) * bn.y +
    texture2D(map, uvZ) * bn.z;
  diffuseColor *= sampledDiffuseColor;
#endif
`;

function installMapping(material: THREE.MeshStandardMaterial, mode: 'planar' | 'triplanar', tile: [number, number]): void {
  material.customProgramCacheKey = () => `city-${mode}-${tile[0]}-${tile[1]}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCityTile = { value: new THREE.Vector2(1 / tile[0], 1 / tile[1]) };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCityWorld;\nvarying vec3 vCityNormal;\nuniform vec2 uCityTile;'
      )
      .replace('#include <uv_vertex>', PLANAR_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCityWorld;\nvarying vec3 vCityNormal;\nuniform vec2 uCityTile;'
      )
      .replace('#include <map_fragment>', mode === 'triplanar' ? TRIPLANAR_MAP : PLANAR_MAP);
  };
}

/**
 * Photo-based city surface. Mapping is in metres (planar ground or triplanar
 * walls) so tiled canvas lane-marks cannot reappear when a mesh's UVs span
 * the whole city.
 */
export function createCitySurfaceMaterial(
  id: CityPbrId,
  tier: CityRenderTier,
  anisotropy: number,
  options: SurfaceOptions = {}
): THREE.MeshStandardMaterial {
  const tile = options.tile ?? TILE[id];
  const mode = options.mode ?? (id === 'carpet' || id === 'wood' ? 'uv' : 'planar');
  const repeat = options.repeat ?? [1, 1];
  const material = new THREE.MeshStandardMaterial({
    color: options.color ?? FALLBACK[id],
    roughness: options.roughness ?? (id === 'asphalt' ? 0.92 : id === 'wood' ? 0.58 : 0.84),
    metalness: options.metalness ?? (id === 'wood' ? 0.04 : 0.02),
  });
  tuneCitySurfaceMaterial(material, tier);
  if (mode !== 'uv') installMapping(material, mode, tile);

  const base = `/textures/city/pbr/${id}`;
  const uvRepeat: [number, number] = mode === 'uv' ? repeat : [1, 1];
  loadTexture(`${base}/color.jpg`, THREE.SRGBColorSpace, anisotropy, uvRepeat, (tex) => {
    material.map = tex;
    material.needsUpdate = true;
  });
  if (tier !== 'low' && mode !== 'triplanar') {
    loadTexture(`${base}/roughness.jpg`, THREE.NoColorSpace, anisotropy, uvRepeat, (tex) => {
      material.roughnessMap = tex;
      material.needsUpdate = true;
    });
  }
  if (tier === 'high' && mode !== 'triplanar') {
    loadTexture(`${base}/normal.jpg`, THREE.NoColorSpace, anisotropy, uvRepeat, (tex) => {
      material.normalMap = tex;
      const scale = id === 'carpet' ? 0.45 : id === 'wood' ? 0.4 : id === 'concrete' ? 0.28 : 0.7;
      material.normalScale = new THREE.Vector2(scale, scale);
      material.needsUpdate = true;
    });
  }
  return material;
}
