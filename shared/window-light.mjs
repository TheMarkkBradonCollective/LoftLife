/**
 * Daylight that reaches an interior only through a window opening.
 *
 * The outdoor clock (morning / golden hour / night, or a 0–1 day phase)
 * changes the shaft and the sky fill at the glass. It does not change the
 * room's minimum ambient. A room with the lamps off stays faintly navigable
 * and is never a clock-driven wash of light.
 */

/** Constant interior ambient. Identical at noon and at midnight. */
export const MINIMUM_INTERIOR_AMBIENT = 0.16;

const DAY_WHITE = [1, 0.97, 0.92];
const DAY_COOL = [0.86, 0.93, 1];
const GOLD = [1, 0.62, 0.28];
const GOLD_SOFT = [1, 0.84, 0.58];
const MOON = [0.62, 0.74, 0.96];
const NIGHT_SKY = [0.28, 0.36, 0.58];
const DAY_SKY = [0.55, 0.72, 0.95];
const GOLD_SKY = [0.95, 0.68, 0.42];

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mix(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/** 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk, 1 midnight. */
export function phaseFromMood(mood) {
  if (mood === 'golden' || mood === 'evening') return 0.72;
  if (mood === 'night') return 0.08;
  return 0.46;
}

export function resolvePhase(phaseOrMood) {
  if (typeof phaseOrMood === 'string') return phaseFromMood(phaseOrMood);
  return clamp01(phaseOrMood);
}

/** Radians above the horizon. Negative after dusk. */
export function sunElevation(phaseOrMood) {
  const phase = resolvePhase(phaseOrMood);
  return Math.sin((phase - 0.25) * Math.PI * 2) * 1.25;
}

/**
 * 0 at dawn (east), 0.5 at noon (south), 1 at dusk (west).
 * The suite's west glass faces west, so golden hour shines through it.
 */
export function sunAzimuth(phaseOrMood) {
  const phase = resolvePhase(phaseOrMood);
  const dayT = clamp01((phase - 0.25) / 0.5);
  return dayT * Math.PI;
}

/** Unit vector pointing toward the sun (or the moon after dusk). */
export function sunDirection(phaseOrMood) {
  const elevation = sunElevation(phaseOrMood);
  const azimuth = sunAzimuth(phaseOrMood);
  const horizontal = Math.cos(Math.max(elevation, -0.2));
  const x = Math.cos(azimuth);
  const z = Math.sin(azimuth);
  return [x * horizontal, Math.sin(elevation), z * horizontal];
}

/**
 * Exterior light available at a window. `ambient` is the interior floor and
 * does not vary with the phase.
 */
export function windowLight(phaseOrMood) {
  const phase = resolvePhase(phaseOrMood);
  const elevation = sunElevation(phase);
  const direction = sunDirection(phase);
  const day = elevation >= 0.55;
  const golden = elevation > 0.04 && elevation < 0.55;
  const night = elevation <= 0.04;

  let directColor = DAY_WHITE;
  let directIntensity = 0;
  let skyColor = DAY_SKY;
  let skyIntensity = 0.05;

  if (day) {
    const noon = clamp01((elevation - 0.55) / 0.7);
    directColor = mix(DAY_COOL, DAY_WHITE, 0.35 + noon * 0.4);
    directIntensity = 0.85 + noon * 0.35;
    skyColor = mix([0.72, 0.84, 0.98], DAY_SKY, noon);
    skyIntensity = 0.34 + noon * 0.16;
  } else if (golden) {
    const low = 1 - elevation / 0.55;
    directColor = mix(GOLD_SOFT, GOLD, low);
    directIntensity = 0.7 + (1 - low) * 0.55;
    skyColor = mix(GOLD_SKY, [0.72, 0.55, 0.62], low * 0.35);
    skyIntensity = 0.18 + (1 - low) * 0.08;
  } else {
    directColor = MOON;
    directIntensity = 0.05 + Math.max(0, -elevation) * 0.03;
    skyColor = NIGHT_SKY;
    skyIntensity = 0.03;
  }

  return {
    phase,
    elevation,
    sunDirection: direction,
    directColor,
    directIntensity,
    skyColor,
    skyIntensity,
    ambient: MINIMUM_INTERIOR_AMBIENT,
    isDay: day,
    isGolden: golden,
    isNight: night,
  };
}

/**
 * Light that actually comes through one opening.
 * `inward` points into the room. Sunlight enters only when the sun is
 * outside that glass; sky fill falls off with the opening but does not
 * require a head-on sun.
 */
export function openingContribution(light, opening) {
  const width = Math.max(0, Number(opening?.width) || 0);
  const height = Math.max(0, Number(opening?.height) || 0);
  const area = width * height;
  if (area <= 0) return { shaft: 0, skyFill: 0, incidence: 0 };
  const areaScale = Math.min(1.35, area / 10);
  const inward = opening.inward ?? { x: 0, y: 0, z: 1 };
  const sun = light.sunDirection;
  const raw = -(sun[0] * inward.x + sun[1] * (inward.y || 0) + sun[2] * inward.z);
  const incidence = raw > 0.02 ? raw : 0;
  const shaft = light.isNight
    ? light.directIntensity * areaScale
    : light.directIntensity * incidence * areaScale;
  const skyFill = light.skyIntensity * (0.4 + 0.6 * Math.max(incidence, light.isNight ? 0.25 : 0)) * areaScale;
  return { shaft, skyFill, incidence };
}

/** Suite glazing, in room-local metres. Inward normals point into the room. */
export const SUITE_WINDOWS = Object.freeze([
  {
    id: 'west',
    x: -6.85,
    y: 1.78,
    z: -0.5,
    width: 7,
    height: 2.1,
    inward: { x: 1, y: 0, z: 0 },
  },
  {
    id: 'south',
    x: -0.5,
    y: 1.78,
    z: 6.85,
    width: 7,
    height: 2.1,
    inward: { x: 0, y: 0, z: -1 },
  },
]);
