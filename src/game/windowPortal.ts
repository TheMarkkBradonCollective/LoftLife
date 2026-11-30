/**
 * Suite glass shows the real outdoor city, and the hotel storefront shows the
 * lit room. The two renders never sample each other, so a window cannot look
 * into itself.
 */
import * as THREE from 'three';
import { lightBudget } from '../../shared/light-fixtures.mjs';
import type { WorldLocation } from './types';

interface PortalHandles {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  room: THREE.Object3D;
  lobby: THREE.Object3D;
  hallway: THREE.Object3D;
  airport: THREE.Object3D;
  store: THREE.Object3D;
  world: THREE.Object3D;
  avatar: THREE.Object3D;
  loftDoor: { x: number; z: number };
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fillLight: THREE.DirectionalLight;
}

const standIn = new THREE.MeshStandardMaterial({
  color: 0xffe4b2,
  emissive: 0xffc875,
  emissiveIntensity: 0.42,
  roughness: 0.2,
});

function windowMeshes(root: THREE.Object3D, role: 'out' | 'in') {
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh && mesh.userData.loftWindow === role) meshes.push(mesh);
  });
  return meshes;
}

function applyView(meshes: THREE.Mesh[], texture: THREE.Texture) {
  for (const mesh of meshes) {
    const material = mesh.material as THREE.MeshPhysicalMaterial;
    if (!material?.isMaterial) continue;
    if (!mesh.userData.portalMaterial) mesh.userData.portalMaterial = material;
    material.map = texture;
    material.color.set(0xffffff);
    material.roughness = 0.08;
    material.metalness = 0.22;
    material.transparent = false;
    material.opacity = 1;
    material.depthWrite = true;
    material.side = THREE.DoubleSide;
    if ('emissive' in material && material.emissive) {
      material.emissive.set(0x000000);
      material.emissiveIntensity = 0;
    }
    material.needsUpdate = true;
  }
}

export function createWindowPortals(handles: PortalHandles) {
  const outwardTarget = new THREE.WebGLRenderTarget(256, 256);
  const inwardTarget = new THREE.WebGLRenderTarget(256, 256);
  const outwardCamera = new THREE.PerspectiveCamera(58, 1, 0.2, 800);
  const inwardCamera = new THREE.PerspectiveCamera(48, 1, 0.08, 40);
  let frame = 0;

  const resize = (target: THREE.WebGLRenderTarget, size: number) => {
    if (target.width === size) return;
    target.setSize(size, size);
  };

  return {
    render(
      location: WorldLocation,
      tier: 'low' | 'medium' | 'high',
      avatar: { x: number; z: number },
      mood: 'morning' | 'golden' | 'night' = 'morning'
    ) {
      const budget = lightBudget(tier);
      frame += 1;
      if (budget.portalStride > 1 && frame % budget.portalStride !== 0) return;
      resize(outwardTarget, budget.portalResolution);
      resize(inwardTarget, budget.portalResolution);

      const indoors = location === 'room' || location === 'resident_room';
      const nearHotel =
        location === 'world' &&
        Math.hypot(avatar.x - handles.loftDoor.x, avatar.z - handles.loftDoor.z) < 26;
      if (!indoors && !nearHotel) return;

      const renderer = handles.renderer;
      const previousTarget = renderer.getRenderTarget();
      const previousShadow = renderer.shadowMap.enabled;
      const xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      renderer.shadowMap.enabled = false;

      const interiors = [handles.room, handles.lobby, handles.hallway, handles.airport, handles.store];
      const interiorVisible = interiors.map((group) => group.visible);
      const worldVisible = handles.world.visible;
      const avatarVisible = handles.avatar.visible;
      const inwardGlass = windowMeshes(handles.world, 'in');
      const swapped = inwardGlass.map((mesh) => mesh.material);

      const fog = handles.scene.fog as THREE.Fog;
      const savedLight = {
        key: handles.keyLight.intensity,
        hemi: handles.hemiLight.intensity,
        fill: handles.fillLight.intensity,
        background: handles.scene.background,
        fog: fog.color.clone(),
        near: fog.near,
        far: fog.far,
        exposure: renderer.toneMappingExposure,
      };
      const showOutdoor = () => {
        const sky = mood === 'night' ? '#070b14' : mood === 'golden' ? '#e7b98a' : '#c5d9ee';
        handles.scene.background = new THREE.Color(sky);
        fog.color.set(sky);
        fog.near = mood === 'night' ? 28 : 90;
        fog.far = mood === 'night' ? 140 : 420;
        handles.keyLight.intensity = mood === 'night' ? 0.12 : mood === 'golden' ? 1.35 : 1.7;
        handles.keyLight.color.set(mood === 'night' ? 0x8aa4d4 : mood === 'golden' ? 0xffb15a : 0xfff2e0);
        handles.hemiLight.intensity = mood === 'night' ? 0.07 : 0.62;
        handles.fillLight.intensity = mood === 'night' ? 0.02 : 0.32;
        renderer.toneMappingExposure = mood === 'night' ? 0.55 : 0.92;
      };
      const restoreLight = () => {
        handles.keyLight.intensity = savedLight.key;
        handles.hemiLight.intensity = savedLight.hemi;
        handles.fillLight.intensity = savedLight.fill;
        handles.scene.background = savedLight.background;
        fog.color.copy(savedLight.fog);
        fog.near = savedLight.near;
        fog.far = savedLight.far;
        renderer.toneMappingExposure = savedLight.exposure;
      };

      if (indoors) {
        for (const group of interiors) group.visible = false;
        handles.world.visible = true;
        handles.avatar.visible = false;
        inwardGlass.forEach((mesh) => {
          mesh.material = standIn;
        });
        showOutdoor();
        const door = handles.loftDoor;
        outwardCamera.aspect = 1;
        outwardCamera.position.set(door.x + 6, 6.5, door.z + 14);
        outwardCamera.lookAt(door.x - 20, 8, door.z + 46);
        outwardCamera.updateProjectionMatrix();
        renderer.setRenderTarget(outwardTarget);
        renderer.render(handles.scene, outwardCamera);
        restoreLight();
        applyView(windowMeshes(handles.room, 'out'), outwardTarget.texture);
      }

      if (nearHotel) {
        for (const group of interiors) group.visible = false;
        handles.room.visible = true;
        handles.world.visible = false;
        handles.avatar.visible = true;
        const backdrop: THREE.Object3D[] = [];
        handles.room.traverse((object) => {
          if (object.userData.loftBackdrop) backdrop.push(object);
        });
        const backdropVisible = backdrop.map((object) => object.visible);
        for (const object of backdrop) object.visible = false;
        inwardCamera.aspect = 1;
        inwardCamera.fov = 52;
        inwardCamera.position.set(1.6, 1.65, 2.8);
        inwardCamera.lookAt(-2.4, 1.05, -0.6);
        inwardCamera.updateProjectionMatrix();
        renderer.setRenderTarget(inwardTarget);
        renderer.render(handles.scene, inwardCamera);
        backdrop.forEach((object, index) => {
          object.visible = backdropVisible[index];
        });
        inwardGlass.forEach((mesh, index) => {
          mesh.material = swapped[index];
        });
        applyView(inwardGlass, inwardTarget.texture);
      } else {
        inwardGlass.forEach((mesh, index) => {
          mesh.material = swapped[index];
        });
      }

      interiors.forEach((group, index) => {
        group.visible = interiorVisible[index];
      });
      handles.world.visible = worldVisible;
      handles.avatar.visible = avatarVisible;
      renderer.setRenderTarget(previousTarget);
      renderer.shadowMap.enabled = previousShadow;
      renderer.xr.enabled = xr;
    },
    dispose() {
      outwardTarget.dispose();
      inwardTarget.dispose();
      standIn.dispose();
    },
  };
}
