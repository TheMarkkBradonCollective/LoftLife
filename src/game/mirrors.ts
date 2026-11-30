/**
 * Real-time mirrors for the bathroom, the dresser and the fitting rooms.
 * Only the nearest one or two that the player can see reflect. Phones keep
 * the static glass material.
 */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { lightBudget } from '../../shared/light-fixtures.mjs';

interface LiveMirror {
  host: THREE.Object3D;
  reflector: InstanceType<typeof Reflector>;
  resolution: number;
}

export function createMirrorBudget() {
  const live: LiveMirror[] = [];

  function ensure(host: THREE.Object3D, resolution: number) {
    const existing = live.find((entry) => entry.host === host);
    if (existing) {
      if (existing.resolution !== resolution) {
        existing.reflector.dispose();
        host.remove(existing.reflector);
        live.splice(live.indexOf(existing), 1);
      } else {
        return existing.reflector;
      }
    }
    const reflector = new Reflector(new THREE.PlaneGeometry(0.72, 1.15), {
      textureWidth: resolution,
      textureHeight: resolution,
      color: 0xd5e2ea,
      clipBias: 0.003,
    });
    reflector.position.z = 0.045;
    host.add(reflector);
    live.push({ host, reflector, resolution });
    return reflector;
  }

  return {
    update(scene: THREE.Scene, camera: THREE.Camera, tier: 'low' | 'medium' | 'high') {
      const budget = lightBudget(tier);
      const hosts: THREE.Object3D[] = [];
      scene.traverse((object) => {
        if (object.userData.mirrorSurface === true && object.visible) hosts.push(object);
      });
      if (budget.mirrors <= 0) {
        for (const entry of live) entry.reflector.visible = false;
        return;
      }
      const cameraPosition = camera.getWorldPosition(_mirrorCamera);
      const ranked = hosts
        .map((host) => ({ host, distance: host.getWorldPosition(_mirrorPoint).distanceTo(cameraPosition) }))
        .filter((entry) => entry.distance < 9)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, budget.mirrors);
      const keep = new Set(ranked.map((entry) => entry.host));
      for (const entry of ranked) {
        const reflector = ensure(entry.host, budget.mirrorResolution);
        reflector.visible = true;
      }
      for (const entry of live) {
        if (!keep.has(entry.host)) entry.reflector.visible = false;
      }
    },
    dispose() {
      for (const entry of live) {
        entry.reflector.dispose();
        entry.host.remove(entry.reflector);
      }
      live.length = 0;
    },
  };
}

const _mirrorCamera = new THREE.Vector3();
const _mirrorPoint = new THREE.Vector3();
