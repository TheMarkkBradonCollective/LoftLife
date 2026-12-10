/**
 * Visual direction for the world.
 *
 * The district and facade direction belonged to the deleted city map and is
 * archived under `archive/map-data-2026-12-10/`. Only the shared exposure and
 * fill-light values stay, because the interiors and the empty world use them.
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
