/**
 * In-engine preview: renders characters through the GAME's own avatar adapter
 * (src/game/characterCreatorAvatar.ts), so what you see is exactly what the
 * game loads (creator body, wearables, shape keys, tints, animation clips).
 * Bundled by render-engine.mjs; spec comes in the URL hash.
 */
// render-engine.mjs pins bare 'three' to the repo's three.module.js (same instance as the game code)
import * as THREE from 'three';
import { createCharacterCreatorAvatar } from '../../../src/game/characterCreatorAvatar';
import type { AvatarConfig, EmoteType } from '../../../src/game/types';

interface CharSpec { config: AvatarConfig; x?: number; yaw?: number; emote?: EmoteType; moving?: boolean; speed?: number; t?: number }
const spec = JSON.parse(decodeURIComponent(location.hash.slice(1))) as {
  w?: number; h?: number; cam?: { x?: number; y?: number; z?: number; lx?: number; ly?: number; fov?: number }; chars: CharSpec[]; bg?: string; floor?: boolean;
};
const W = spec.w ?? 1200, H = spec.h ?? 800;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.setClearColor(new THREE.Color(spec.bg ?? '#ffffff'), 1);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0xe8e0f5, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1.5, 3, 3.5); scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(-2.5, 1.5, 2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.9); rim.position.set(0, 2.5, -3); scene.add(rim);
if (spec.floor) {
  const g = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: '#f3eef8', roughness: 1 }));
  g.rotation.x = -Math.PI / 2; scene.add(g);
}
const rigs = spec.chars.map((c) => {
  const rig = createCharacterCreatorAvatar(c.config);
  rig.root.position.x = c.x ?? 0; rig.root.rotation.y = c.yaw ?? 0;
  scene.add(rig.root); return { rig, c };
});
const cam = spec.cam ?? {};
const camera = new THREE.PerspectiveCamera(cam.fov ?? 22, W / H, 0.05, 50);
camera.position.set(cam.x ?? 0, cam.y ?? 1.0, cam.z ?? 6); camera.lookAt(cam.lx ?? 0, cam.ly ?? 0.88, 0);
const countWearables = () => { let n = 0; scene.traverse((o: THREE.Object3D) => { if (o.userData.characterCreatorWearable) n++; }); return n; };
const bodies = () => { let n = 0; scene.traverse((o: THREE.Object3D) => { if (o.name === 'LoftLife_CharacterCreator_Body') n++; }); return n; };
(async () => {
  // wait for every body and for the wearable count to settle
  let last = -1, stable = 0;
  for (let i = 0; i < 300; i++) {
    await new Promise((r) => setTimeout(r, 200));
    const n = countWearables();
    if (bodies() === rigs.length && n === last && n > 0) { if (++stable >= 5) break; } else stable = 0;
    last = n;
  }
  for (const { rig, c } of rigs) {
    const steps = Math.max(1, Math.round((c.t ?? 0.6) / 0.02));
    for (let k = 0; k < steps; k++) rig.updateAnimation(c.emote ?? 'idle', !!c.moving, k * 0.02, 0.02, 0, { speed: c.speed ?? 1.3 });
  }
  renderer.render(scene, camera);
  (window as unknown as { DONE: boolean }).DONE = true;
})();
