// Temporary QA harness: renders the Meridian exterior on its own so the
// massing can be inspected without the full city scene. Not shipped.
import * as THREE from 'three';
import { CITY_LAYOUT, uzToWorldX } from '../game/cityLayout';
import { buildMeridianExterior } from '../game/meridianExterior';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb6cf);
scene.fog = new THREE.Fog(0x9fb6cf, 320, 900);

const hemi = new THREE.HemisphereLight(0xd8e6ff, 0x6b6355, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
sun.position.set(-120, 180, -90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -160;
sun.shadow.camera.right = 160;
sun.shadow.camera.top = 160;
sun.shadow.camera.bottom = -160;
sun.shadow.camera.far = 600;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1200, 1200),
  new THREE.MeshStandardMaterial({ color: 0xcfc7b8, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Roads through the precinct, so the bridges read against the street grid.
const roadMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.9 });
for (const z of [CITY_LAYOUT.meridianPrecinct.zMin - 7, CITY_LAYOUT.meridianPrecinct.zMax + 7]) {
  const road = new THREE.Mesh(new THREE.PlaneGeometry(420, 14), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(CITY_LAYOUT.hotelCenter.x, 0.02, z);
  scene.add(road);
}

const built = buildMeridianExterior({ quality: 'high', maxAnisotropy: 8 });
const night = new URLSearchParams(location.search).get('night');
if (night) {
  built.setNightBoost(Number(night));
  scene.background = new THREE.Color(0x1c2236);
  hemi.intensity = 0.35;
  sun.intensity = 0.25;
}
scene.add(built.group);

for (const obstacle of built.obstacles) {
  const box = new THREE.Mesh(
    new THREE.BoxGeometry((obstacle.hw ?? obstacle.r ?? 0.5) * 2, 0.4, (obstacle.hd ?? obstacle.r ?? 0.5) * 2),
    new THREE.MeshStandardMaterial({ color: 0x8d6a4f, roughness: 0.8 })
  );
  box.position.set(obstacle.x, 0.2, obstacle.z);
  scene.add(box);
}

const center = new THREE.Vector3(CITY_LAYOUT.hotelCenter.x, 18, CITY_LAYOUT.hotelCenter.z);
const camParam = new URLSearchParams(location.search).get('cam') ?? 'hero';
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 1600);
const views: Record<string, [number, number, number]> = {
  hero: [-150, 70, -190],
  // Stand 26 m out on the plaza and look at door height: the canopy, sign and
  // lobby glass fill the frame, with no clipped sign and no empty foreground.
  plaza: [2, 8, -150],
  entrance: [2, 8, -150],
  aerial: [-60, 260, -260],
  west: [-230, 50, -20],
  rear: [160, 80, 220],
};
const targets: Record<string, number> = { plaza: 11, entrance: 11, aerial: 10 };
const [dx, dy, dz] = views[camParam] ?? views.hero;
camera.position.set(center.x + dx, dy, center.z + dz);
camera.lookAt(center.x, targets[camParam] ?? center.y, center.z);
scene.add(new THREE.DirectionalLight(0xffe0c0, 0.5).translateX(50));

const start = performance.now();
renderer.render(scene, camera);
const frameMs = performance.now() - start;
let meshes = 0;
built.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes += 1; });
(window as unknown as { __STATS__: unknown }).__STATS__ = {
  exteriorMeshes: meshes,
  drawCalls: renderer.info.render.calls,
  triangles: renderer.info.render.triangles,
  geometries: renderer.info.memory.geometries,
  textures: renderer.info.memory.textures,
  frameMs: Math.round(frameMs * 10) / 10,
  envelope: CITY_LAYOUT.meridianEnvelope,
};
requestAnimationFrame(() => {
  renderer.render(scene, camera);
  (window as unknown as { __PREVIEW_READY__: boolean }).__PREVIEW_READY__ = true;
});
