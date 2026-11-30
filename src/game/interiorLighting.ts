/**
 * Interior light that does not follow the clock.
 *
 * Daylight and moonlight arrive only at window openings. Everything else is a
 * placed or built-in fixture. A room with the lamps off keeps a constant dim
 * ambient so it stays faintly navigable. Phones stay inside the low-tier
 * budget: a couple of real lights, no fixture shadows, no live mirrors.
 */
import * as THREE from 'three';
import { lightBudget, lightZonePath, lightZoneVisible } from '../../shared/light-fixtures.mjs';
import { SUITE_WINDOWS, openingContribution, windowLight } from '../../shared/window-light.mjs';
import { VENUES_BY_ID, type CityVenue } from './venues';
import type { LightingMood, WorldLocation } from './types';

export interface InteriorLightUpdate {
  location: WorldLocation;
  mood: LightingMood;
  /** Nested zone the player is standing in, such as city/hotel/suite/bath. */
  zone: string;
  tier: 'low' | 'medium' | 'high';
  venueId: string | null;
  avatar: { x: number; z: number };
  frame: number;
}

interface FixtureEntry {
  light: THREE.PointLight | THREE.SpotLight;
  importance: number;
  distance: number;
}

function desiredIntensity(light: THREE.Light) {
  const stored = light.userData.baseIntensity;
  return typeof stored === 'number' ? stored : light.intensity;
}

/** Point lights beside emissive bulbs, spread so one chandelier is not ten lights. */
export function seedEmissiveFixtures(
  root: THREE.Object3D,
  zoneId: string,
  maxLights: number,
  softwareGl: boolean,
  intensity = 0.45
) {
  if (softwareGl) return;
  root.updateMatrixWorld(true);
  const found: Array<{ mesh: THREE.Mesh; point: THREE.Vector3 }> = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const glowing = materials.some((material) => {
      const standard = material as THREE.MeshStandardMaterial;
      if (!standard?.emissive || !(standard.emissiveIntensity > 0.45)) return false;
      return standard.emissive.r + standard.emissive.g + standard.emissive.b > 0.5;
    });
    if (!glowing) return;
    found.push({ mesh, point: mesh.getWorldPosition(new THREE.Vector3()) });
  });

  const chosen: typeof found = [];
  for (const entry of found) {
    if (chosen.every((other) => other.point.distanceTo(entry.point) > 2.8)) chosen.push(entry);
    if (chosen.length >= maxLights) break;
  }

  const addLight = (parent: THREE.Object3D, zone: string, intensity: number, distance: number) => {
    const light = new THREE.PointLight(0xffd7a1, intensity, distance, 2);
    light.castShadow = false;
    light.userData.fixtureLight = true;
    light.userData.lightZone = zone;
    light.userData.baseIntensity = intensity;
    parent.add(light);
  };

  if (chosen.length === 0) {
    addLight(root, zoneId, 0.55, 12);
    const only = root.children[root.children.length - 1] as THREE.PointLight;
    if (only?.isLight) only.position.set(0, 2.7, 0);
    return;
  }

  for (const entry of chosen) {
    let zone = zoneId;
    let parent: THREE.Object3D | null = entry.mesh;
    while (parent) {
      if (typeof parent.userData.zoneId === 'string') {
        zone = parent.userData.zoneId;
        break;
      }
      parent = parent.parent;
    }
    addLight(entry.mesh, zone, intensity, 6);
  }
}

export function createInteriorLighting(scene: THREE.Scene) {
  const spots: THREE.SpotLight[] = [];
  for (let i = 0; i < 2; i += 1) {
    const spot = new THREE.SpotLight(0xfff4e4, 0, 9, Math.PI / 5, 0.45, 1);
    spot.castShadow = false;
    spot.shadow.mapSize.set(512, 512);
    spot.shadow.bias = -0.0004;
    scene.add(spot);
    scene.add(spot.target);
    spots.push(spot);
  }

  const venueCans: THREE.PointLight[] = [];
  for (let i = 0; i < 4; i += 1) {
    const light = new THREE.PointLight(0xffd2a0, 0, 8, 2);
    light.castShadow = false;
    light.userData.fixtureLight = true;
    light.userData.baseIntensity = 0.7;
    light.userData.lightZone = 'city/venue';
    scene.add(light);
    venueCans.push(light);
  }

  const suiteOpenings = SUITE_WINDOWS.map((opening) => ({
    position: new THREE.Vector3(opening.x + opening.inward.x * 0.35, opening.y, opening.z + opening.inward.z * 0.35),
    target: new THREE.Vector3(opening.x + opening.inward.x * 4, 1.2, opening.z + opening.inward.z * 4),
    opening,
  }));

  function placeSuiteSpots(light: ReturnType<typeof windowLight>, shadows: boolean) {
    const ranked = suiteOpenings
      .map((entry) => ({ ...entry, contribution: openingContribution(light, entry.opening) }))
      .sort((a, b) => b.contribution.shaft + b.contribution.skyFill - (a.contribution.shaft + a.contribution.skyFill));
    spots.forEach((spot, index) => {
      const entry = ranked[index];
      if (!entry) {
        spot.intensity = 0;
        return;
      }
      spot.position.copy(entry.position);
      spot.target.position.copy(entry.target);
      const power =
        (entry.contribution.shaft + entry.contribution.skyFill * 0.45) * (light.isNight ? 0.25 : 1.8);
      spot.color.setRGB(
        light.directColor[0] * 0.75 + light.skyColor[0] * 0.25,
        light.directColor[1] * 0.75 + light.skyColor[1] * 0.25,
        light.directColor[2] * 0.75 + light.skyColor[2] * 0.25
      );
      spot.userData.baseIntensity = power;
      spot.userData.fixtureLight = true;
      spot.userData.lightZone = 'city/hotel/suite';
      spot.userData.windowLight = true;
      spot.angle = Math.PI / 4.2;
      spot.distance = 8.5;
      spot.castShadow = shadows && index === 0 && power > 0.4;
      spot.intensity = power;
    });
  }

  function placeVenueSpots(venue: CityVenue, light: ReturnType<typeof windowLight>, shadows: boolean) {
    const inside = venue.insidePos;
    const door = venue.doorPos;
    spots[0].position.set(door.x + (inside.x - door.x) * 0.35, 2.1, door.z + (inside.z - door.z) * 0.35);
    spots[0].target.position.set(inside.x, 1.3, inside.z);
    const contribution = openingContribution(light, {
      width: Math.max(2, venue.doorWidth),
      height: 2.4,
      inward: {
        x: Math.sign(inside.x - door.x) || 0,
        y: 0,
        z: Math.sign(inside.z - door.z) || 0,
      },
    });
    const power = contribution.shaft + contribution.skyFill * 0.5;
    spots[0].color.setRGB(light.directColor[0], light.directColor[1], light.directColor[2]);
    spots[0].userData.baseIntensity = power;
    spots[0].userData.fixtureLight = true;
    spots[0].userData.lightZone = `city/venue/${venue.id}`;
    spots[0].userData.windowLight = true;
    spots[0].intensity = power;
    spots[0].castShadow = shadows && power > 0.4;
    spots[1].intensity = 0;
    spots[1].userData.baseIntensity = 0;

    const spread = [
      [2.2, 1.6],
      [-2.2, 1.6],
      [1.4, -2.4],
      [-1.4, -2.4],
    ];
    venueCans.forEach((can, index) => {
      const [dx, dz] = spread[index];
      can.position.set(inside.x + dx, Math.max(2.4, venue.ceiling - 0.45), inside.z + dz);
      can.intensity = 0.7;
      can.userData.baseIntensity = 0.7;
      can.userData.lightZone = `city/venue/${venue.id}`;
    });
  }

  function hideVenueCans() {
    for (const can of venueCans) {
      can.intensity = 0;
      can.userData.baseIntensity = 0;
    }
  }

  function budget(activeZone: string, cap: number, avatar: { x: number; z: number }, night: boolean) {
    const entries: FixtureEntry[] = [];
    scene.traverse((object) => {
      const light = object as THREE.PointLight;
      if (!light.isLight || !light.userData.fixtureLight) return;
      const zone = String(light.userData.lightZone || '');
      const base = desiredIntensity(light);
      if (!lightZoneVisible(zone, activeZone) || base <= 0.001) {
        light.intensity = 0;
        return;
      }
      const world = light.getWorldPosition(_budgetPoint);
      const distance = Math.hypot(world.x - avatar.x, world.z - avatar.z);
      const windowBias = light.userData.windowLight ? (night ? 1 : 5) : night ? 4 : 2;
      entries.push({ light, importance: windowBias, distance });
    });
    entries.sort((a, b) => b.importance - a.importance || a.distance - b.distance);
    entries.forEach((entry, index) => {
      entry.light.intensity = index < cap ? desiredIntensity(entry.light) : 0;
    });
  }

  return {
    update(input: InteriorLightUpdate) {
      const exterior = windowLight(input.mood);
      const budgetSpec = lightBudget(input.tier);
      const indoors =
        input.location !== 'world' || input.venueId !== null;
      if (!indoors) {
        for (const spot of spots) spot.intensity = 0;
        hideVenueCans();
        return exterior;
      }

      const shadows = budgetSpec.shadowCasters > 0;
      if (input.location === 'room' || input.location === 'resident_room') {
        hideVenueCans();
        if (lightZonePath(input.zone).endsWith('/bath')) {
          for (const spot of spots) spot.intensity = 0;
        } else {
          placeSuiteSpots(exterior, shadows);
        }
      } else if (input.venueId && VENUES_BY_ID.has(input.venueId as CityVenue['id'])) {
        placeVenueSpots(VENUES_BY_ID.get(input.venueId as CityVenue['id'])!, exterior, shadows);
      } else {
        hideVenueCans();
        // Lobby, hall, airport and the shop take their daylight at the entrance.
        spots[0].position.set(input.avatar.x, 2.4, input.avatar.z);
        spots[0].target.position.set(input.avatar.x, 0.4, input.avatar.z + 0.2);
        spots[0].color.setRGB(exterior.directColor[0], exterior.directColor[1], exterior.directColor[2]);
        const fill = exterior.isNight ? 0.08 : exterior.directIntensity * 0.22;
        spots[0].userData.baseIntensity = fill;
        spots[0].userData.fixtureLight = true;
        spots[0].userData.lightZone = input.zone;
        spots[0].userData.windowLight = true;
        spots[0].intensity = fill;
        spots[0].castShadow = false;
        spots[1].intensity = 0;
        spots[1].userData.baseIntensity = 0;
      }

      const activeZone =
        input.venueId && input.location === 'world' ? `city/venue/${input.venueId}` : input.zone;
      budget(activeZone, budgetSpec.dynamicLights, input.avatar, exterior.isNight);
      return exterior;
    },
  };
}

const _budgetPoint = new THREE.Vector3();
