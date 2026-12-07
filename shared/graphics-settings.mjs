/**
 * Cross-platform graphics settings.
 *
 * One renderer runs on every runtime (desktop browser, Windows app, Android
 * browser/PWA, tablets). Players choose an overall preset plus optional
 * per-feature overrides, and this module turns those preferences plus the
 * runtime's capability into the concrete renderer budget the viewport applies.
 *
 * Pure and dependency-free so the server can validate the same shape and the
 * node test suite can exercise every combination without a browser.
 */

export const GRAPHICS_PRESETS = Object.freeze(['auto', 'low', 'medium', 'high']);
export const RESOLUTION_OPTIONS = Object.freeze(['auto', '75', '100', '125']);
export const SHADOW_OPTIONS = Object.freeze(['auto', 'off', 'on']);
export const LIGHTING_OPTIONS = Object.freeze(['auto', 'basic', 'standard', 'enhanced']);
export const TEXTURE_OPTIONS = Object.freeze(['auto', 'low', 'medium', 'high']);
export const DISTANCE_OPTIONS = Object.freeze(['auto', 'near', 'standard', 'far']);
export const EFFECTS_OPTIONS = Object.freeze(['auto', 'off', 'on']);
export const FRAME_RATE_OPTIONS = Object.freeze(['auto', '30', '60', '120']);

/** `auto` everywhere: the runtime decides, and the player can override. */
export const GRAPHICS_DEFAULTS = Object.freeze({
  quality: 'auto',
  resolution: 'auto',
  shadows: 'auto',
  lighting: 'auto',
  textures: 'auto',
  renderDistance: 'auto',
  effects: 'auto',
  frameRate: 'auto',
});

const pick = (value, allowed, fallback) =>
  typeof value === 'string' && allowed.includes(value) ? value : fallback;

/**
 * Preset baselines. Every one keeps character models, clothing, animation and
 * collision identical — only resolution, lighting cost and effects change.
 */
const PRESET_BUDGETS = Object.freeze({
  low: {
    resolution: 100,
    maxPixelRatio: 1,
    shadows: false,
    shadowMapSize: 1024,
    lighting: 'basic',
    anisotropy: 2,
    effects: false,
    fogFar: 60,
    frameRate: 60,
  },
  medium: {
    resolution: 100,
    maxPixelRatio: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    lighting: 'standard',
    anisotropy: 4,
    effects: true,
    fogFar: 90,
    frameRate: 60,
  },
  high: {
    resolution: 100,
    maxPixelRatio: 2,
    shadows: true,
    shadowMapSize: 2048,
    lighting: 'enhanced',
    anisotropy: 8,
    effects: true,
    fogFar: 130,
    frameRate: 120,
  },
});

const LIGHTING_TO_TIER = Object.freeze({
  basic: 'low',
  standard: 'medium',
  enhanced: 'high',
});

/**
 * Normalise arbitrary input (account copy, localStorage, old schema) into the
 * full graphics shape. Unknown values fall back to `auto`, never to an error.
 */
export function normalizeGraphicsSettings(input) {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return {
    quality: pick(raw.quality, GRAPHICS_PRESETS, GRAPHICS_DEFAULTS.quality),
    resolution: pick(raw.resolution, RESOLUTION_OPTIONS, GRAPHICS_DEFAULTS.resolution),
    shadows: pick(raw.shadows, SHADOW_OPTIONS, GRAPHICS_DEFAULTS.shadows),
    lighting: pick(raw.lighting, LIGHTING_OPTIONS, GRAPHICS_DEFAULTS.lighting),
    textures: pick(raw.textures, TEXTURE_OPTIONS, GRAPHICS_DEFAULTS.textures),
    renderDistance: pick(raw.renderDistance, DISTANCE_OPTIONS, GRAPHICS_DEFAULTS.renderDistance),
    effects: pick(raw.effects, EFFECTS_OPTIONS, GRAPHICS_DEFAULTS.effects),
    frameRate: pick(raw.frameRate, FRAME_RATE_OPTIONS, GRAPHICS_DEFAULTS.frameRate),
  };
}

/**
 * Automatic preset from measurable capability. Mobile and tablet runtimes
 * default to the low budget (the documented safe tier for phone GPUs); a
 * player may still choose medium or high explicitly. Desktop defaults to high
 * unless the GPU is software-rendered or the machine is clearly small.
 *
 * @param {{
 *   deviceClass?: 'desktop'|'mobile'|'tablet'|'unknown',
 *   softwareGl?: boolean,
 *   deviceMemory?: number,
 *   hardwareConcurrency?: number,
 *   saveData?: boolean,
 * }} [capability]
 * @returns {'low'|'medium'|'high'}
 */
export function detectGraphicsCapability(capability = {}) {
  const deviceClass = capability.deviceClass ?? 'desktop';
  if (capability.softwareGl === true || capability.saveData === true) return 'low';
  if (deviceClass === 'mobile' || deviceClass === 'tablet') return 'low';

  const memory = Number(capability.deviceMemory);
  const cores = Number(capability.hardwareConcurrency);
  if (Number.isFinite(memory) && memory > 0 && memory <= 4) return 'medium';
  if (Number.isFinite(cores) && cores > 0 && cores <= 4) return 'medium';
  return 'high';
}

/**
 * Resolve the concrete budget for this runtime and the player's preferences.
 *
 * @param {{
 *   graphics?: object,
 *   deviceClass?: 'desktop'|'mobile'|'tablet'|'unknown',
 *   softwareGl?: boolean,
 *   devicePixelRatio?: number,
 *   deviceMemory?: number,
 *   hardwareConcurrency?: number,
 *   saveData?: boolean,
 * }} [options]
 */
export function resolveGraphicsProfile(options = {}) {
  const graphics = normalizeGraphicsSettings(options.graphics);
  const deviceClass = options.deviceClass ?? 'desktop';
  const capability = detectGraphicsCapability({
    deviceClass,
    softwareGl: options.softwareGl,
    deviceMemory: options.deviceMemory,
    hardwareConcurrency: options.hardwareConcurrency,
    saveData: options.saveData,
  });

  // The player's explicit preset wins, except: software rendering is always
  // low, and phone/tablet hardware is capped at medium so a high preset cannot
  // ask for bloom/SSAO the device was never validated for.
  let quality = graphics.quality === 'auto' ? capability : graphics.quality;
  if (options.softwareGl === true) quality = 'low';
  else if ((deviceClass === 'mobile' || deviceClass === 'tablet') && quality === 'high') {
    quality = 'medium';
  }

  const base = PRESET_BUDGETS[quality];
  const resolution = graphics.resolution === 'auto' ? base.resolution : Number(graphics.resolution);
  const shadows =
    graphics.shadows === 'auto'
      ? base.shadows
      : graphics.shadows === 'on';
  const lighting = graphics.lighting === 'auto' ? base.lighting : graphics.lighting;
  const anisotropy =
    graphics.textures === 'auto'
      ? base.anisotropy
      : graphics.textures === 'low'
        ? 2
        : graphics.textures === 'medium'
          ? 4
          : 8;
  // Texture quality below the preset's own tier must not also remove shadows or
  // effects; it only changes sampler filtering/anisotropy.
  const effects = graphics.effects === 'auto' ? base.effects : graphics.effects === 'on';
  const distanceScale =
    graphics.renderDistance === 'auto'
      ? 1
      : graphics.renderDistance === 'near'
        ? 0.72
        : graphics.renderDistance === 'standard'
          ? 1
          : 1.35;
  const frameRate = graphics.frameRate === 'auto' ? 0 : Number(graphics.frameRate);

  const devicePixelRatio = Math.max(0.5, Number(options.devicePixelRatio) || 1);
  const maxPixelRatio = quality === 'low' ? 1 : base.maxPixelRatio;
  const pixelRatio = Math.max(
    0.5,
    Math.min(devicePixelRatio, maxPixelRatio) * (resolution / 100)
  );

  // Bloom needs a preset that supports it; SSAO only on the enhanced lighting
  // path. Turning effects off never turns lighting below basic.
  const ssao = effects && quality === 'high' && lighting === 'enhanced';

  return {
    /** Effective preset after capability caps. */
    quality,
    /** What the runtime would choose on its own, for the UI to explain. */
    capability,
    resolution,
    pixelRatio,
    shadows,
    shadowMapSize: shadows ? base.shadowMapSize : 0,
    lighting,
    lightingTier: LIGHTING_TO_TIER[lighting] ?? 'medium',
    anisotropy,
    effects,
    ssao,
    fogScale: distanceScale,
    /** 0 means "follow the display refresh rate". */
    maxFps: frameRate,
  };
}

/** Short human description of the effective profile, used in settings. */
export function describeGraphicsProfile(profile) {
  const parts = [
    `${profile.quality[0].toUpperCase()}${profile.quality.slice(1)} preset`,
    `${profile.resolution}% resolution`,
    profile.shadows ? 'shadows on' : 'shadows off',
    profile.effects ? 'post effects on' : 'post effects off',
  ];
  return parts.join(' · ');
}
