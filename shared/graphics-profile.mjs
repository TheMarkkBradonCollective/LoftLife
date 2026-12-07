/**
 * Graphics capability profile — one pure rules module shared by the settings
 * UI, the account settings sanitiser, the Windows shell and the renderer.
 *
 * The player chooses an overall quality and a small set of supported options.
 * The device decides the ceiling: a phone, a tablet, a software WebGL
 * renderer or a low-core desktop can never be promised a tier it cannot hold
 * at playable frame rates. Explicit low is never raised, and no option is
 * offered by the UI that this module would clamp away.
 *
 * All values are plain data so the renderer can apply them without importing
 * Three.js, and node tests can exercise every combination.
 */

export const GRAPHICS_QUALITIES = Object.freeze(['auto', 'low', 'medium', 'high']);
export const RESOLUTION_SCALES = Object.freeze(['auto', '0.5', '0.75', '1', '1.25', '1.5', '2']);
export const SHADOW_MODES = Object.freeze(['auto', 'off', 'on']);
export const LIGHTING_MODES = Object.freeze(['auto', 'simple', 'full']);
export const TEXTURE_MODES = Object.freeze(['auto', 'low', 'high']);
export const RENDER_DISTANCES = Object.freeze(['auto', 'near', 'standard', 'far']);
export const EFFECT_MODES = Object.freeze(['auto', 'off', 'on']);
export const FRAME_RATE_MODES = Object.freeze(['auto', '30', '60', '120']);

export const TIERS = Object.freeze(['low', 'medium', 'high']);

const TIER_RANK = { low: 0, medium: 1, high: 2 };
const RANK_TIER = ['low', 'medium', 'high'];

/** Pixel-ratio ceiling per tier. Also the highest resolution scale offered. */
const TIER_PIXEL_RATIO = { low: 1, medium: 1.5, high: 2 };

/** Shadow map edge in pixels per tier. Smaller maps stay sharp enough to read. */
const TIER_SHADOW_MAP = { low: 512, medium: 1024, high: 2048 };

/** Distance bands keep fog, the far plane and streaming work in step. */
const DISTANCE_BANDS = {
  near: { fogNear: 24, fogFar: 52, cameraFar: 600, label: 'Near' },
  standard: { fogNear: 32, fogFar: 72, cameraFar: 900, label: 'Standard' },
  far: { fogNear: 40, fogFar: 98, cameraFar: 1400, label: 'Far' },
};

/** Texture filtering (anisotropy) per texture quality. */
const TEXTURE_ANISOTROPY = { low: 1, high: 8 };

const isTier = (value) => value === 'low' || value === 'medium' || value === 'high';

/**
 * The highest tier this runtime can hold. This is the automatic default and
 * the hard ceiling for explicit choices.
 *
 * @param {{
 *   deviceClass?: 'desktop'|'mobile'|'tablet'|'unknown',
 *   lowPower?: boolean,
 *   softwareGl?: boolean,
 *   cores?: number|null,
 *   memory?: number|null,
 * }} [device]
 * @returns {'low'|'medium'|'high'}
 */
export function deviceGraphicsCeiling(device = {}) {
  if (device.softwareGl === true) return 'low';
  const mobile = device.deviceClass === 'mobile' || device.deviceClass === 'tablet';
  if (device.lowPower === true || mobile) return 'low';
  const cores = Number(device.cores);
  const memory = Number(device.memory);
  if (Number.isFinite(cores) && cores > 0 && cores <= 2) return 'medium';
  if (Number.isFinite(memory) && memory > 0 && memory <= 2) return 'medium';
  return 'high';
}

/**
 * What the settings screen is allowed to offer for this device.
 * `quality` lists only tiers at or below the ceiling; `effects` is false when
 * the post-processing chain cannot run at all on this runtime.
 *
 * @param {Parameters<typeof deviceGraphicsCeiling>[0]} [device]
 */
export function graphicsSupportFor(device = {}) {
  const ceiling = deviceGraphicsCeiling(device);
  const rank = TIER_RANK[ceiling];
  return {
    ceiling,
    quality: ['auto', ...RANK_TIER.slice(0, rank + 1)],
    maxPixelRatio: TIER_PIXEL_RATIO[ceiling],
    resolutionScales: RESOLUTION_SCALES.filter(
      (scale) => scale === 'auto' || Number(scale) <= TIER_PIXEL_RATIO[ceiling]
    ),
    shadows: true,
    effects: rank >= 1,
    frameRates: FRAME_RATE_MODES,
    renderDistances: RENDER_DISTANCES,
  };
}

const pick = (value, allowed, fallback) =>
  typeof value === 'string' && allowed.includes(value) ? value : fallback;

/**
 * Resolve the player's stored graphics preferences into concrete renderer
 * numbers. Missing or legacy input (e.g. `{quality: 'high'}`) is valid and
 * resolves to the automatic defaults.
 *
 * @param {Record<string, unknown>|null|undefined} graphics
 * @param {Parameters<typeof deviceGraphicsCeiling>[0] & { devicePixelRatio?: number }} [device]
 */
export function resolveGraphicsProfile(graphics, device = {}) {
  const input = graphics && typeof graphics === 'object' ? graphics : {};
  const ceiling = deviceGraphicsCeiling(device);
  const ceilingRank = TIER_RANK[ceiling];

  const requestedQuality = pick(input.quality, GRAPHICS_QUALITIES, 'auto');
  const requestedTier = requestedQuality === 'auto' ? ceiling : requestedQuality;
  // Never above the device ceiling. Explicit low on a strong device stays low.
  const tier = RANK_TIER[Math.min(TIER_RANK[requestedTier] ?? 0, ceilingRank)];
  const tierRank = TIER_RANK[tier];

  // Resolution: a multiplier on the CSS pixel size, capped by the tier.
  const requestedResolution = pick(input.resolution, RESOLUTION_SCALES, 'auto');
  const explicitScale = requestedResolution === 'auto' ? null : Number(requestedResolution);
  const pixelRatioCap = Math.min(
    explicitScale ?? TIER_PIXEL_RATIO[tier],
    TIER_PIXEL_RATIO[tier]
  );

  const shadowMode = pick(input.shadows, SHADOW_MODES, 'auto');
  const shadows = shadowMode === 'auto' ? tierRank > 0 : shadowMode === 'on';
  const shadowMapSize = shadows ? TIER_SHADOW_MAP[tier] : 0;

  const effectMode = pick(input.effects, EFFECT_MODES, 'auto');
  const effectsSupported = tierRank > 0;
  /** @type {'off'|'bloom'|'full'} */
  let effects = tierRank === 0 ? 'off' : tierRank === 1 ? 'bloom' : 'full';
  if (effectMode === 'off') effects = 'off';
  else if (effectMode === 'on') effects = effectsSupported ? (tierRank === 2 ? 'full' : 'bloom') : 'off';

  const lightingMode = pick(input.lighting, LIGHTING_MODES, 'auto');
  const lighting =
    lightingMode === 'auto' ? (tierRank === 0 ? 'simple' : 'full') : lightingMode;

  const textureMode = pick(input.textures, TEXTURE_MODES, 'auto');
  const textureQuality =
    textureMode === 'auto' ? (tierRank === 2 ? 'high' : 'low') : textureMode;
  const anisotropy = TEXTURE_ANISOTROPY[textureQuality];

  const distanceMode = pick(input.renderDistance, RENDER_DISTANCES, 'auto');
  const distanceKey =
    distanceMode === 'auto' ? (tierRank === 2 ? 'far' : 'standard') : distanceMode;
  const distance = DISTANCE_BANDS[distanceKey];

  const frameRateMode = pick(input.frameRate, FRAME_RATE_MODES, 'auto');
  const frameCap = frameRateMode === 'auto' ? 0 : Number(frameRateMode);

  return {
    requestedQuality,
    tier,
    deviceCeiling: ceiling,
    antialias: tierRank > 0 && device.softwareGl !== true,
    pixelRatioCap,
    /** Final cap, including the device's own devicePixelRatio. */
    pixelRatio: device.softwareGl === true
      ? 1
      : Math.min(Number(device.devicePixelRatio) > 0 ? Number(device.devicePixelRatio) : 1, pixelRatioCap),
    shadows,
    shadowMapSize,
    effects,
    effectsSupported,
    lighting,
    textureQuality,
    anisotropy,
    renderDistance: distanceKey,
    fogNear: distance.fogNear,
    fogFar: distance.fogFar,
    cameraFar: distance.cameraFar,
    frameCap,
    frameRate: frameRateMode,
    /** True when the runtime meets the minimum for full-quality city rendering. */
    reduced: tierRank === 0,
  };
}

/**
 * Last line of defence at renderer creation: a software WebGL renderer or a
 * lost GPU cannot hold any tier above low, no matter what was saved on the
 * account. Idempotent, so the renderer may call it on an already-resolved
 * profile.
 *
 * @param {ReturnType<typeof resolveGraphicsProfile>} profile
 * @param {{ softwareGl?: boolean }} [runtime]
 */
export function applyGraphicsRuntimeLimits(profile, runtime = {}) {
  if (runtime.softwareGl !== true || profile.tier === 'low') {
    if (runtime.softwareGl !== true) return profile;
    return { ...profile, antialias: false, pixelRatio: 1, pixelRatioCap: 1 };
  }
  const nearest = DISTANCE_BANDS.near;
  return {
    ...profile,
    tier: 'low',
    deviceCeiling: 'low',
    antialias: false,
    pixelRatio: 1,
    pixelRatioCap: 1,
    shadows: false,
    shadowMapSize: 0,
    effects: 'off',
    effectsSupported: false,
    lighting: 'simple',
    textureQuality: 'low',
    anisotropy: 1,
    renderDistance: 'near',
    fogNear: nearest.fogNear,
    fogFar: nearest.fogFar,
    cameraFar: nearest.cameraFar,
    reduced: true,
  };
}

/** Short, player-facing summary used by Settings and the platform notice. */
export function describeGraphicsProfile(profile) {
  if (!profile) return '';
  const parts = [`${profile.tier[0].toUpperCase()}${profile.tier.slice(1)} quality`];
  if (profile.frameCap > 0) parts.push(`${profile.frameCap} fps cap`);
  parts.push(`${profile.shadows ? `${profile.shadowMapSize}px shadows` : 'no shadows'}`);
  parts.push(profile.effects === 'off' ? 'no post effects' : `${profile.effects} effects`);
  return parts.join(' · ');
}
