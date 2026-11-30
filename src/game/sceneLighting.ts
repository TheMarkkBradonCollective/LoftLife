import * as THREE from 'three';

import type { LightingMood, WorldLocation } from './types';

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
    scene.background = new THREE.Color('#dfe8f2');
    fog.color.set('#dfe8f2');
    keyLight.color.set(0xfff4e0);
    keyLight.intensity = 1.9;
    hemiLight.color.set(0xdceeff);
    hemiLight.groundColor.set(0x9c826b);
    hemiLight.intensity = 0.78;
    fillLight.intensity = 0.55;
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

/** Warm, stable hospitality lighting — unaffected by TheCity day/night cycle. */
function applyFixedInteriorLighting(rig: SceneLightRig, fogNear: number, fogFar: number) {
  const { scene, keyLight, hemiLight, fillLight } = rig;
  const fog = scene.fog as THREE.Fog;
  fog.near = fogNear;
  fog.far = fogFar;
  scene.background = new THREE.Color('#ebe4d8');
  fog.color.set('#ebe4d8');
  keyLight.color.set(0xfff0d6);
  keyLight.intensity = 1.75;
  hemiLight.color.set(0xfff6e8);
  hemiLight.groundColor.set(0x8a7560);
  hemiLight.intensity = 0.72;
  fillLight.color.set(0xc8daf5);
  fillLight.intensity = 0.42;
}

/**
 * Applies scene/fog and the main light rig for the active place.
 * City mood drives only the outdoor `world` view and player suite moods.
 */
export function applySceneLighting(
  location: WorldLocation,
  mood: LightingMood,
  rig: SceneLightRig,
  onSuiteMoodBackdrop?: (mood: LightingMood) => void
) {
  if (location === 'world') {
    applyMoodPalette(rig, mood, 90, 300);
    return;
  }
  if (location === 'room' || location === 'resident_room') {
    onSuiteMoodBackdrop?.(mood);
    applyMoodPalette(rig, mood, 32, 72);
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
    applyFixedInteriorLighting(rig, fog.near, fog.far);
  }
}