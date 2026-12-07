export type GraphicsTier = 'low' | 'medium' | 'high';
export type GraphicsQuality = 'auto' | GraphicsTier;
export type ResolutionScale = 'auto' | '0.5' | '0.75' | '1' | '1.25' | '1.5' | '2';
export type ShadowMode = 'auto' | 'off' | 'on';
export type LightingMode = 'auto' | 'simple' | 'full';
export type TextureMode = 'auto' | 'low' | 'high';
export type RenderDistanceMode = 'auto' | 'near' | 'standard' | 'far';
export type EffectMode = 'auto' | 'off' | 'on';
export type FrameRateMode = 'auto' | '30' | '60' | '120';

export interface GraphicsPreferences {
  quality?: GraphicsQuality;
  resolution?: ResolutionScale;
  shadows?: ShadowMode;
  lighting?: LightingMode;
  textures?: TextureMode;
  renderDistance?: RenderDistanceMode;
  effects?: EffectMode;
  frameRate?: FrameRateMode;
}

export interface GraphicsDevice {
  deviceClass?: 'desktop' | 'mobile' | 'tablet' | 'unknown';
  lowPower?: boolean;
  softwareGl?: boolean;
  cores?: number | null;
  memory?: number | null;
  devicePixelRatio?: number;
}

export interface GraphicsProfile {
  requestedQuality: GraphicsQuality;
  tier: GraphicsTier;
  deviceCeiling: GraphicsTier;
  antialias: boolean;
  pixelRatioCap: number;
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  effects: 'off' | 'bloom' | 'full';
  effectsSupported: boolean;
  lighting: 'simple' | 'full';
  textureQuality: 'low' | 'high';
  anisotropy: number;
  renderDistance: 'near' | 'standard' | 'far';
  fogNear: number;
  fogFar: number;
  cameraFar: number;
  frameCap: number;
  frameRate: FrameRateMode;
  reduced: boolean;
}

export interface GraphicsSupport {
  ceiling: GraphicsTier;
  quality: GraphicsQuality[];
  maxPixelRatio: number;
  resolutionScales: ResolutionScale[];
  shadows: boolean;
  effects: boolean;
  frameRates: FrameRateMode[];
  renderDistances: RenderDistanceMode[];
}

export const GRAPHICS_QUALITIES: readonly GraphicsQuality[];
export const RESOLUTION_SCALES: readonly ResolutionScale[];
export const SHADOW_MODES: readonly ShadowMode[];
export const LIGHTING_MODES: readonly LightingMode[];
export const TEXTURE_MODES: readonly TextureMode[];
export const RENDER_DISTANCES: readonly RenderDistanceMode[];
export const EFFECT_MODES: readonly EffectMode[];
export const FRAME_RATE_MODES: readonly FrameRateMode[];
export const TIERS: readonly GraphicsTier[];
export function deviceGraphicsCeiling(device?: GraphicsDevice): GraphicsTier;
export function graphicsSupportFor(device?: GraphicsDevice): GraphicsSupport;
export function resolveGraphicsProfile(
  graphics: GraphicsPreferences | Record<string, unknown> | null | undefined,
  device?: GraphicsDevice
): GraphicsProfile;
export function applyGraphicsRuntimeLimits(
  profile: GraphicsProfile,
  runtime?: { softwareGl?: boolean }
): GraphicsProfile;
export function describeGraphicsProfile(profile: Partial<GraphicsProfile> | null | undefined): string;
