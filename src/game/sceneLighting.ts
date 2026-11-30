import * as THREE from 'three';

import { placeFollowsDayNight } from '../../shared/interior-lighting.mjs';
import { CITY_ENVIRONMENT } from './cityArtDirection';
import type { VenueId } from './venues';
import type { LightingMood, WorldLocation } from './types';
import { MINIMUM_INTERIOR_AMBIENT } from '../../shared/window-light.mjs';

export type SceneLightingOptions = {
  onSuiteMoodBackdrop?: (mood: LightingMood) => void;
  /** Player is inside an in-world venue shell (location still `world`). */
  venueInterior?: boolean;
  /** Active venue when `venueInterior` is true — drives per-venue light rigs. */
  venueId?: VenueId | null;
};

export type SceneLightRig = {
  scene: THREE.Scene;
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
};

const FIXED_INTERIOR: WorldLocation[] = ['lobby', 'hallway', 'airport', 'clothing_store'];

function applyMoodPalette(
  rig: SceneLightRig,
  mood: LightingMood,
  fogNear: number,
  fogFar: number
) {
  const { scene, keyLight, hemiLight, fillLight } = rig;
  const fog = scene.fog as THREE.Fog;
  fog.near = fogNear;
  fog.far = fogFar;

  if (mood === 'morning') {
    scene.background = new THREE.Color('#d3e2f0');
    fog.color.set('#d3e2f0');
    keyLight.color.set(0xfff2e0);
    keyLight.intensity = 2.0;
    hemiLight.color.set(CITY_ENVIRONMENT.hemiSky);
    hemiLight.groundColor.set(CITY_ENVIRONMENT.hemiGround);
    hemiLight.intensity = CITY_ENVIRONMENT.hemiIntensity;
    fillLight.intensity = 0.52;
  } else if (mood === 'golden') {
    scene.background = new THREE.Color('#e8d5c8');
    fog.color.set('#e8d5c8');
    keyLight.color.set(0xffb878);
    keyLight.intensity = 2.05;
    hemiLight.color.set(0xffdfc4);
    hemiLight.groundColor.set(0x7c5a46);
    hemiLight.intensity = 0.65;
    fillLight.intensity = 0.45;
  } else {
    scene.background = new THREE.Color('#161b29');
    fog.color.set('#161b29');
    keyLight.color.set(0x8aa8e6);
    keyLight.intensity = 0.65;
    hemiLight.color.set(0x3a4a70);
    hemiLight.groundColor.set(0x1f222d);
    hemiLight.intensity = 0.42;
    fillLight.intensity = 0.25;
  }
}

type InteriorLightPalette = {
  fogNear: number;
  fogFar: number;
  background: string;
  keyColor: number;
  keyIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fillColor: number;
  fillIntensity: number;
};

const DEFAULT_VENUE_INTERIOR: InteriorLightPalette = {
  fogNear: 42,
  fogFar: 130,
  background: '#ebe4d8',
  keyColor: 0xfff0d6,
  keyIntensity: 1.75,
  hemiSky: 0xfff6e8,
  hemiGround: 0x8a7560,
  hemiIntensity: 0.72,
  fillColor: 0xc8daf5,
  fillIntensity: 0.42,
};

const VENUE_INTERIOR_PALETTES: Partial<Record<VenueId, InteriorLightPalette>> = {
  library: {
    fogNear: 38,
    fogFar: 120,
    background: '#f0f2f5',
    keyColor: 0xfff8f0,
    keyIntensity: 1.95,
    hemiSky: 0xf2f5fa,
    hemiGround: 0x9a8d7c,
    hemiIntensity: 0.82,
    fillColor: 0xd8e6f5,
    fillIntensity: 0.48,
  },
  med_deck: {
    fogNear: 36,
    fogFar: 110,
    background: '#eef2f6',
    keyColor: 0xf4f8ff,
    keyIntensity: 2.05,
    hemiSky: 0xe8f0fa,
    hemiGround: 0x788898,
    hemiIntensity: 0.78,
    fillColor: 0xc5d8f0,
    fillIntensity: 0.5,
  },
  cinema: {
    fogNear: 28,
    fogFar: 88,
    background: '#1c1a22',
    keyColor: 0xffb070,
    keyIntensity: 0.55,
    hemiSky: 0x2a2838,
    hemiGround: 0x121018,
    hemiIntensity: 0.28,
    fillColor: 0x4060a8,
    fillIntensity: 0.22,
  },
  event_hall: {
    fogNear: 34,
    fogFar: 100,
    background: '#ded6cc',
    keyColor: 0xfff0e0,
    keyIntensity: 1.55,
    hemiSky: 0xfff4e8,
    hemiGround: 0x7a6c5c,
    hemiIntensity: 0.65,
    fillColor: 0xc8b8e8,
    fillIntensity: 0.35,
  },
  nightclub: {
    fogNear: 26,
    fogFar: 82,
    background: '#14121c',
    keyColor: 0xff88cc,
    keyIntensity: 0.72,
    hemiSky: 0x281830,
    hemiGround: 0x0e0c14,
    hemiIntensity: 0.32,
    fillColor: 0x5070e8,
    fillIntensity: 0.28,
  },
  bar: {
    fogNear: 30,
    fogFar: 90,
    background: '#221c18',
    keyColor: 0xffc888,
    keyIntensity: 0.85,
    hemiSky: 0x3a2c24,
    hemiGround: 0x141010,
    hemiIntensity: 0.36,
    fillColor: 0x6888c0,
    fillIntensity: 0.24,
  },
  toke_lounge: {
    fogNear: 32,
    fogFar: 95,
    background: '#1e2218',
    keyColor: 0xc8e8a0,
    keyIntensity: 0.78,
    hemiSky: 0x283020,
    hemiGround: 0x101408,
    hemiIntensity: 0.34,
    fillColor: 0x88b878,
    fillIntensity: 0.26,
  },
  market: {
    fogNear: 40,
    fogFar: 125,
    background: '#ebe6dc',
    keyColor: 0xfff4e4,
    keyIntensity: 1.85,
    hemiSky: 0xfff8f0,
    hemiGround: 0x907860,
    hemiIntensity: 0.74,
    fillColor: 0xe8d0a8,
    fillIntensity: 0.4,
  },
  restaurant: {
    fogNear: 38,
    fogFar: 115,
    background: '#ebe2d6',
    keyColor: 0xfff0d8,
    keyIntensity: 1.68,
    hemiSky: 0xfff6ec,
    hemiGround: 0x886c58,
    hemiIntensity: 0.7,
    fillColor: 0xd8c0a0,
    fillIntensity: 0.38,
  },
  cafe: {
    fogNear: 36,
    fogFar: 108,
    background: '#efe8de',
    keyColor: 0xfff2e0,
    keyIntensity: 1.72,
    hemiSky: 0xfff6ea,
    hemiGround: 0x8a7560,
    hemiIntensity: 0.71,
    fillColor: 0xc8daf0,
    fillIntensity: 0.4,
  },
  community_center: DEFAULT_VENUE_INTERIOR,
};

function applyInteriorPalette(rig: SceneLightRig, palette: InteriorLightPalette) {
  const { scene, keyLight, hemiLight, fillLight } = rig;
  const fog = scene.fog as THREE.Fog;
  fog.near = palette.fogNear;
  fog.far = palette.fogFar;
  scene.background = new THREE.Color(palette.background);
  fog.color.set(palette.background);
  keyLight.color.set(palette.keyColor);
  keyLight.intensity = palette.keyIntensity;
  hemiLight.color.set(palette.hemiSky);
  hemiLight.groundColor.set(palette.hemiGround);
  hemiLight.intensity = palette.hemiIntensity;
  fillLight.color.set(palette.fillColor);
  fillLight.intensity = palette.fillIntensity;
}

/**
 * Interiors do not take a sun from the clock. Window shafts and placed
 * fixtures are added by the interior lighting pass. This rig only keeps the
 * room faintly navigable, at the same level at noon and at midnight.
 */
function applyPhysicalInterior(rig: SceneLightRig, fogNear: number, fogFar: number) {
  const { scene, keyLight, hemiLight, fillLight } = rig;
  const fog = scene.fog as THREE.Fog;
  fog.near = fogNear;
  fog.far = fogFar;
  const background = new THREE.Color('#161412');
  scene.background = background;
  fog.color.copy(background);
  keyLight.color.set(0xfff2e0);
  keyLight.intensity = 0;
  hemiLight.color.set(0xfff4e4);
  hemiLight.groundColor.set(0x3a342c);
  hemiLight.intensity = MINIMUM_INTERIOR_AMBIENT;
  fillLight.color.set(0xc8b49a);
  fillLight.intensity = 0;
}

/**
 * Applies scene/fog and the main light rig for the active place.
 * The city day/night mood drives only the outdoor world. Suites and every
 * other interior keep the neutral hospitality baseline, including at night.
 */
export function applySceneLighting(
  location: WorldLocation,
  mood: LightingMood,
  rig: SceneLightRig,
  options?: SceneLightingOptions
) {
  const venueInterior = options?.venueInterior === true;
  if (placeFollowsDayNight(location, venueInterior)) {
    const fog = mood === 'night' ? [70, 240] : mood === 'golden' ? [110, 360] : [150, 460];
    applyMoodPalette(rig, mood, fog[0], fog[1]);
    return;
  }
  if (location === 'world' && venueInterior) {
    applyPhysicalInterior(rig, 28, 90);
    return;
  }
  if (location === 'room' || location === 'resident_room') {
    options?.onSuiteMoodBackdrop?.(mood);
    applyPhysicalInterior(rig, 18, 42);
    return;
  }
  if (FIXED_INTERIOR.includes(location)) {
    const fog =
      location === 'airport'
        ? { near: 90, far: 240 }
        : location === 'clothing_store'
          ? { near: 26, far: 74 }
          : location === 'lobby'
            ? { near: 55, far: 140 }
            : { near: 35, far: 90 };
    applyPhysicalInterior(rig, fog.near, fog.far);
  }
}