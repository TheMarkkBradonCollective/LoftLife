import type { DistrictId } from './cityLayout';

/**
 * Visual direction aligned with Character Creator avatars: warm skin-adjacent
 * neutrals, believable masonry and glass, restrained saturation (not toy blocks).
 */
export const CITY_ENVIRONMENT = {
  /** ACES exposure outdoors. The sky probe is dimmed so this stays near 1. */
  outdoorExposure: 0.92,
  /** Suites and venues keep the pre-HDRI exposure. */
  indoorExposure: 1.05,
  /** Hemi sky/ground fill tuned to morning civic light. */
  hemiSky: 0xe8eef8,
  hemiGround: 0xa8927a,
  hemiIntensity: 0.82,
} as const;

/** M Street boulevard materials — warmer civic stone and planted median. */
export const M_STREET_BOULEVARD = {
  medianCurb: 0xc8bca8,
  medianGreen: 0x3f6e42,
  boulevardLine: 0xe8ecf4,
} as const;

/** Map each district to a facade texture style (see createBuildingFacadeTextures). */
export function districtFacadeStyle(district: DistrictId | string, seededStyle: number): number {
  const map: Record<string, number> = {
    downtown: 0,
    civic: 2,
    arts: 2,
    entertainment: 3,
    retail: 4,
    medical: 0,
    residential_north: 4,
    residential_west: 4,
    residential_south: 4,
    luxury: 5,
    industrial: 1,
    transport: 1,
    parks: 4,
  };
  const base = map[district] ?? seededStyle % 6;
  if (district === 'transport') return seededStyle % 2 === 0 ? 1 : 5;
  return district === 'downtown' ? base : (base + (seededStyle % 2)) % 6;
}

/** Keep a split-block offset from landing on the pale limestone style beside the hotel. */
export function facadeStyleForBlock(district: DistrictId | string, styleIdx: number): number {
  const style = ((styleIdx % 6) + 6) % 6;
  if (district === 'transport' && (style === 0 || style === 2)) return style === 0 ? 5 : 1;
  return style;
}

export function districtStorefrontTint(district: DistrictId | string): number {
  const tints: Record<string, number> = {
    downtown: 0xe8e2d8,
    civic: 0xddd4c8,
    arts: 0xd9cec0,
    entertainment: 0x2a2430,
    retail: 0xe6ddd0,
    medical: 0xe4e8ec,
    residential_north: 0xe2dcd2,
    residential_west: 0xded8ce,
    residential_south: 0xe0dbd1,
    luxury: 0xddd0c0,
    industrial: 0xb8b4ac,
    transport: 0xd0ccc4,
    parks: 0xdde5d4,
  };
  return tints[district] ?? 0xe6e0d6;
}