import * as THREE from 'three';
import { createCitySurfaceMaterial } from './cityPbr';
import { createFoliageCluster } from './cityFoliage';
import { tuneCitySurfaceMaterial } from './cityMaterial';
import type { CityRenderTier } from './cityRenderTier';

function brassMaterial(tier: CityRenderTier): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xd2ae58,
    roughness: 0.26,
    metalness: 0.86,
  });
  tuneCitySurfaceMaterial(mat, tier);
  mat.envMapIntensity = tier === 'low' ? 0.45 : 1.15;
  return mat;
}

function stanchionGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.12, 0.0),
    new THREE.Vector2(0.12, 0.035),
    new THREE.Vector2(0.055, 0.07),
    new THREE.Vector2(0.04, 0.16),
    new THREE.Vector2(0.034, 0.72),
    new THREE.Vector2(0.05, 0.8),
    new THREE.Vector2(0.078, 0.86),
    new THREE.Vector2(0.078, 0.91),
    new THREE.Vector2(0.03, 0.95),
    new THREE.Vector2(0.0, 0.99),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

function buildBench(wood: THREE.Material, iron: THREE.Material): THREE.Group {
  const bench = new THREE.Group();
  for (let i = 0; i < 6; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.028, 1.72), wood);
    slat.position.set(-0.16 + i * 0.064, 0.46, 0);
    slat.castShadow = true;
    bench.add(slat);
  }
  for (let i = 0; i < 5; i += 1) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.055, 1.66), wood);
    slat.position.set(-0.3, 0.58 + i * 0.07, 0);
    slat.rotation.z = -0.18;
    slat.castShadow = true;
    bench.add(slat);
  }
  for (const z of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.05), iron);
    leg.position.set(-0.02, 0.22, z);
    bench.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.06), iron);
    foot.position.set(-0.02, 0.05, z);
    bench.add(foot);
    for (const x of [-0.2, 0.16]) {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.4, 0.035), iron);
      upright.position.set(x, 0.24, z);
      bench.add(upright);
    }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.05), iron);
    arm.position.set(-0.02, 0.58, z);
    bench.add(arm);
  }
  return bench;
}

function buildPlanter(tier: CityRenderTier, anisotropy: number, stone: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.46, 0.58, 10), stone);
  pot.position.y = 0.3;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 6, 14), stone);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.58;
  g.add(lip);
  const soil = new THREE.Mesh(
    new THREE.CircleGeometry(0.48, 10),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 })
  );
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.56;
  g.add(soil);
  const foliage = createFoliageCluster(tier === 'low' ? 0.55 : 0.68, tier);
  foliage.position.y = 0.42;
  g.add(foliage);
  void anisotropy;
  return g;
}

function buildLuggageCart(tier: CityRenderTier, anisotropy: number, brass: THREE.Material): THREE.Group {
  const cart = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c222a, roughness: 0.4, metalness: 0.55 });
  tuneCitySurfaceMaterial(dark, tier);
  const leather = createCitySurfaceMaterial('wood', tier, anisotropy, {
    mode: 'uv',
    repeat: [1.4, 1.1],
    color: 0x6a4328,
    roughness: 0.62,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.045, 0.58), dark);
  deck.position.y = 0.28;
  cart.add(deck);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.03, 0.5), dark);
  shelf.position.y = 0.62;
  cart.add(shelf);
  for (const x of [-0.42, 0.42]) {
    const upright = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 8), brass);
    upright.position.set(x, 0.78, -0.26);
    cart.add(upright);
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 8), brass);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 1.32, -0.26);
  cart.add(handle);
  const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.88, 6), brass);
  brace.rotation.z = Math.PI / 2;
  brace.position.set(0, 0.28, -0.26);
  cart.add(brace);
  for (const x of [-0.36, 0.36]) {
    for (const z of [-0.2, 0.2]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.045, 14), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.09, z);
      cart.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8), brass);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(x, 0.09, z);
      cart.add(hub);
    }
  }
  const suitcase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.38), leather);
  suitcase.position.set(0, 0.48, 0.02);
  suitcase.castShadow = true;
  cart.add(suitcase);
  const piping = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.4), brass);
  piping.position.set(0, 0.66, 0.02);
  cart.add(piping);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), brass);
  grip.position.set(0, 0.7, 0.18);
  cart.add(grip);
  return cart;
}

/** Hotel porte-cochère dressing: stanchions, rope, slat benches, planters, bell cart. */
export function addHotelForecourtProps(
  parent: THREE.Group,
  tier: CityRenderTier,
  anisotropy: number
): void {
  const brass = brassMaterial(tier);
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.38, metalness: 0.72 });
  tuneCitySurfaceMaterial(iron, tier);
  const wood = createCitySurfaceMaterial('wood', tier, anisotropy, {
    mode: 'uv',
    repeat: [2.4, 1.2],
    color: 0xc49a62,
    roughness: 0.55,
  });
  const stone = createCitySurfaceMaterial('plaster', tier, anisotropy, {
    mode: 'triplanar',
    tile: [0.7, 0.7],
    color: 0xe7e0d4,
    roughness: 0.78,
  });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x6e1830, roughness: 0.78, metalness: 0.02 });
  const postGeo = stanchionGeometry();

  for (const sx of [-2.65, 2.65]) {
    const points: THREE.Vector3[] = [];
    for (const pz of [1.15, 2.45, 3.75]) {
      const post = new THREE.Mesh(postGeo, brass);
      post.position.set(sx, 0, pz);
      post.castShadow = true;
      parent.add(post);
      points.push(new THREE.Vector3(sx, 0.78, pz));
    }
    const curve = new THREE.CatmullRomCurve3([
      points[0],
      new THREE.Vector3(sx, 0.62, 1.8),
      points[1],
      new THREE.Vector3(sx, 0.62, 3.1),
      points[2],
    ]);
    const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.016, 6, false), ropeMat);
    rope.castShadow = true;
    parent.add(rope);
  }

  for (const sx of [-4.6, 4.6]) {
    const planter = buildPlanter(tier, anisotropy, stone);
    planter.position.set(sx, 0, 2.0);
    parent.add(planter);
  }

  for (const sx of [-5.7, 5.7]) {
    const bench = buildBench(wood, iron);
    bench.position.set(sx, 0, 3.55);
    bench.rotation.y = sx > 0 ? Math.PI : 0;
    parent.add(bench);
  }

  const cart = buildLuggageCart(tier, anisotropy, brass);
  cart.position.set(4.05, 0, 3.55);
  parent.add(cart);
}

/** Recessed bays, sills and a stone base so the ground floor is not a flat slab. */
export function addHotelEntranceDepth(
  parent: THREE.Group,
  stone: THREE.Material,
  trim: THREE.Material
): void {
  const recessMat = new THREE.MeshStandardMaterial({ color: 0x14181e, roughness: 0.85, metalness: 0.08 });
  for (const px of [-3.35, 3.35]) {
    const recess = new THREE.Mesh(new THREE.BoxGeometry(3.05, 2.35, 0.22), recessMat);
    recess.position.set(px, 1.7, 0.08);
    parent.add(recess);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.1, 0.28), stone);
    sill.position.set(px, 0.42, 0.32);
    sill.castShadow = true;
    parent.add(sill);
    const header = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.14, 0.26), stone);
    header.position.set(px, 3.02, 0.32);
    parent.add(header);
    for (const x of [px - 1.62, px + 1.62]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.7, 0.22), trim);
      jamb.position.set(x, 1.7, 0.3);
      parent.add(jamb);
    }
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.5, 0.16), trim);
    mullion.position.set(px, 1.7, 0.3);
    parent.add(mullion);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.06, 0.14), trim);
    rail.position.set(px, 1.72, 0.3);
    parent.add(rail);
  }

  for (const [x0, x1] of [
    [-5.7, -1.2],
    [1.2, 5.7],
  ] as const) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.36, 0.34), stone);
    plinth.position.set((x0 + x1) / 2, 0.18, 0.34);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    parent.add(plinth);
  }

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(12.05, 0.28, 0.62), stone);
  cornice.position.set(0, 4.22, 0.28);
  cornice.castShadow = true;
  parent.add(cornice);

  for (const x of [-5.55, -1.15, 1.15, 5.55]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.85, 0.28), stone);
    pilaster.position.set(x, 2.05, 0.36);
    pilaster.castShadow = true;
    parent.add(pilaster);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.36), trim);
    cap.position.set(x, 3.95, 0.38);
    parent.add(cap);
  }
}
