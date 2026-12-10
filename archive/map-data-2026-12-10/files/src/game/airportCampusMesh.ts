import * as THREE from 'three';
import { uzToWorldX } from './cityLayout';
import { createCitySurfaceMaterial } from './cityPbr';
import type { CityRenderTier } from './cityRenderTier';

interface BoxUZ {
  u0: number;
  u1: number;
  z0: number;
  z1: number;
}

interface CampusShape {
  u0: number;
  u1: number;
  z0: number;
  z1: number;
  southCurb: number;
  accessU: number;
  roadHalf: number;
  gateHalf: number;
  terminal: BoxUZ;
  doorU: number;
  doorZ: number;
  runway: { u0: number; u1: number; z: number; half: number };
  taxiway: { u0: number; u1: number; z: number; half: number };
  apron: BoxUZ;
  tower: BoxUZ;
  hangars: BoxUZ[];
  parking: BoxUZ;
}

interface Accumulator {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

function accumulator(): Accumulator {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function pushQuad(
  acc: Accumulator,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number]
) {
  const base = acc.positions.length / 3;
  const ax = p1[0] - p0[0];
  const ay = p1[1] - p0[1];
  const az = p1[2] - p0[2];
  const bx = p2[0] - p0[0];
  const by = p2[1] - p0[1];
  const bz = p2[2] - p0[2];
  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  acc.positions.push(...p0, ...p1, ...p2, ...p3);
  acc.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
  acc.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  acc.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** A block aligned to the street grid, so it follows the diagonal avenues. */
function pushPrism(acc: Accumulator, u0: number, u1: number, z0: number, z1: number, y0: number, y1: number) {
  const x00 = uzToWorldX(u0, z0);
  const x10 = uzToWorldX(u1, z0);
  const x11 = uzToWorldX(u1, z1);
  const x01 = uzToWorldX(u0, z1);
  pushQuad(acc, [x01, y1, z1], [x11, y1, z1], [x10, y1, z0], [x00, y1, z0]);
  pushQuad(acc, [x00, y0, z0], [x10, y0, z0], [x11, y0, z1], [x01, y0, z1]);
  pushQuad(acc, [x00, y0, z0], [x00, y1, z0], [x10, y1, z0], [x10, y0, z0]);
  pushQuad(acc, [x11, y0, z1], [x11, y1, z1], [x01, y1, z1], [x01, y0, z1]);
  pushQuad(acc, [x10, y0, z0], [x10, y1, z0], [x11, y1, z1], [x11, y0, z1]);
  pushQuad(acc, [x01, y0, z1], [x01, y1, z1], [x00, y1, z0], [x00, y0, z0]);
}

function meshFrom(acc: Accumulator, material: THREE.Material): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geo.setIndex(acc.indices);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function terminalSign(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('terminal sign canvas unavailable');
  ctx.fillStyle = '#142028';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.fillStyle = '#d7e6ef';
  ctx.font = '700 78px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('THECITY INTERNATIONAL', 512, 80);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addAircraft(parent: THREE.Object3D, u: number, z: number, facing: 1 | -1) {
  const plane = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.35, metalness: 0.25 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.4, metalness: 0.18 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.32, metalness: 0.62 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 38, 16), bodyMat);
  body.rotation.z = Math.PI / 2;
  body.position.y = 3.2;
  plane.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.7, 5.2, 16), bodyMat);
  nose.rotation.z = -Math.PI / 2;
  nose.position.set(21.4, 3.2, 0);
  plane.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 3.2), bodyMat);
  wing.position.set(-1, 2.7, 0);
  plane.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.4, 8.2), tailMat);
  tail.position.set(-16.5, 5.6, 0);
  plane.add(tail);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 9.4), bodyMat);
  stab.position.set(-15.2, 3.1, 0);
  plane.add(stab);
  for (const side of [-4.2, 4.2]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 4.2, 12), metal);
    engine.rotation.z = Math.PI / 2;
    engine.position.set(1.5, 1.7, side);
    plane.add(engine);
  }
  plane.position.set(uzToWorldX(u, z), 0.2, z);
  plane.rotation.y = facing > 0 ? 0 : Math.PI;
  parent.add(plane);
}

/**
 * Outdoor airfield. The walkable terminal interior is a separate scene; this
 * shell is what the city sees, with the doors on the north face.
 * Surfaces reuse the CC0 asphalt and concrete already in public/textures/city.
 * Markings, the fence, the tower and the airliners are original geometry.
 */
export function buildAirportCampusMesh(
  campus: CampusShape,
  parent: THREE.Object3D,
  tier: CityRenderTier,
  anisotropy: number
): { occluder: { u0: number; u1: number; z0: number; z1: number; y0: number; y1: number } } {
  const asphalt = createCitySurfaceMaterial('asphalt', tier, anisotropy, {
    mode: 'planar',
    tile: [4, 4],
    color: 0x3a3e44,
    roughness: 0.92,
  });
  const concrete = createCitySurfaceMaterial('concrete', tier, anisotropy, {
    mode: 'planar',
    tile: [2.4, 2.4],
    color: 0x8b877f,
    roughness: 0.88,
  });
  const stone = createCitySurfaceMaterial('plaster', tier, anisotropy, {
    mode: 'triplanar',
    tile: [2.2, 2.2],
    color: 0xc8beb0,
    roughness: 0.78,
  });
  const paint = new THREE.MeshStandardMaterial({ color: 0xf2f4f2, roughness: 0.55 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xd6b13a, roughness: 0.5 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x8e9894, roughness: 0.42, metalness: 0.55 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xc5dbe6,
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.55,
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0x5e676c, roughness: 0.4, metalness: 0.48 });

  const field = accumulator();
  const concreteAcc = accumulator();
  const marks = accumulator();
  const amber = accumulator();
  const built = accumulator();
  const steelAcc = accumulator();
  const glaze = accumulator();
  const fence = accumulator();

  const yRoad = 0.03;
  pushPrism(field, campus.u0, campus.u1, campus.z0, campus.z1, 0.01, 0.025);
  pushPrism(
    field,
    campus.accessU - campus.roadHalf,
    campus.accessU + campus.roadHalf,
    campus.southCurb,
    campus.terminal.z0 - 2,
    yRoad,
    yRoad + 0.02
  );
  pushPrism(
    field,
    campus.terminal.u0,
    campus.terminal.u1,
    campus.terminal.z0 - 18,
    campus.terminal.z0 - 1,
    yRoad,
    yRoad + 0.02
  );
  pushPrism(field, campus.runway.u0, campus.runway.u1, campus.runway.z - campus.runway.half, campus.runway.z + campus.runway.half, 0.04, 0.055);
  pushPrism(field, campus.taxiway.u0, campus.taxiway.u1, campus.taxiway.z - campus.taxiway.half, campus.taxiway.z + campus.taxiway.half, 0.035, 0.05);
  pushPrism(concreteAcc, campus.apron.u0, campus.apron.u1, campus.apron.z0, campus.apron.z1, 0.03, 0.045);
  pushPrism(concreteAcc, campus.parking.u0, campus.parking.u1, campus.parking.z0, campus.parking.z1, 0.02, 0.035);

  const edge = 0.45;
  const runway = campus.runway;
  pushPrism(marks, runway.u0, runway.u1, runway.z - runway.half, runway.z - runway.half + edge, 0.06, 0.07);
  pushPrism(marks, runway.u0, runway.u1, runway.z + runway.half - edge, runway.z + runway.half, 0.06, 0.07);
  const dash = 9;
  const gap = 12;
  for (let u = runway.u0 + 16; u < runway.u1 - 16; u += dash + gap) {
    pushPrism(marks, u, Math.min(runway.u1 - 8, u + dash), runway.z - 0.22, runway.z + 0.22, 0.06, 0.075);
  }
  for (const endU of [runway.u0 + 6, runway.u1 - 22]) {
    for (let i = 0; i < 8; i += 1) {
      const u = endU + i * 2.3;
      pushPrism(marks, u, u + 1.3, runway.z - runway.half + 2, runway.z + runway.half - 2, 0.06, 0.08);
    }
  }
  pushPrism(amber, campus.taxiway.u0, campus.taxiway.u1, campus.taxiway.z - 0.18, campus.taxiway.z + 0.18, 0.055, 0.07);

  const terminal = campus.terminal;
  pushPrism(built, terminal.u0, terminal.u1, terminal.z0, terminal.z1, 0.05, 16);
  pushPrism(built, terminal.u0 + 8, terminal.u1 - 8, terminal.z0 + 4, terminal.z1 - 4, 16, 18.5);
  pushPrism(glaze, terminal.u0 + 4, campus.doorU - 3.2, terminal.z0 - 0.15, terminal.z0 + 0.15, 0.4, 8.5);
  pushPrism(glaze, campus.doorU + 3.2, terminal.u1 - 4, terminal.z0 - 0.15, terminal.z0 + 0.15, 0.4, 8.5);
  pushPrism(glaze, campus.doorU - 2.2, campus.doorU + 2.2, terminal.z0 - 0.2, terminal.z0 + 0.05, 0.2, 3.4);
  for (const side of [-48, -16, 16, 48]) {
    const bridgeU = campus.doorU + side;
    pushPrism(built, bridgeU - 2.2, bridgeU + 2.2, terminal.z1, terminal.z1 + 16, 3.2, 6.4);
    pushPrism(glaze, bridgeU - 1.6, bridgeU + 1.6, terminal.z1 + 0.4, terminal.z1 + 15.4, 4.1, 5.8);
  }

  const tower = campus.tower;
  pushPrism(built, tower.u0, tower.u1, tower.z0, tower.z1, 0.05, 34);
  pushPrism(glaze, tower.u0 - 1.2, tower.u1 + 1.2, tower.z0 - 1.2, tower.z1 + 1.2, 34, 39);
  pushPrism(steelAcc, (tower.u0 + tower.u1) / 2 - 0.15, (tower.u0 + tower.u1) / 2 + 0.15, (tower.z0 + tower.z1) / 2 - 0.15, (tower.z0 + tower.z1) / 2 + 0.15, 39, 48);

  for (const hangar of campus.hangars) {
    pushPrism(built, hangar.u0, hangar.u1, hangar.z0, hangar.z1, 0.05, 11);
    pushPrism(glaze, hangar.u0 + 4, hangar.u1 - 4, hangar.z0 - 0.1, hangar.z0 + 0.15, 0.4, 7);
  }

  const fenceH = 3.4;
  const post = 0.18;
  const northGap0 = campus.accessU - campus.gateHalf;
  const northGap1 = campus.accessU + campus.gateHalf;
  pushPrism(fence, campus.u0, northGap0, campus.z0, campus.z0 + post, 0.05, fenceH);
  pushPrism(fence, northGap1, campus.u1, campus.z0, campus.z0 + post, 0.05, fenceH);
  pushPrism(fence, campus.u0, campus.u1, campus.z1 - post, campus.z1, 0.05, fenceH);
  pushPrism(fence, campus.u0, campus.u0 + post, campus.z0, campus.z1, 0.05, fenceH);
  pushPrism(fence, campus.u1 - post, campus.u1, campus.z0, campus.z1, 0.05, fenceH);
  pushPrism(built, northGap0 - 1.6, northGap0, campus.z0 - 2, campus.z0 + 3, 0.05, 3.2);
  pushPrism(built, northGap1, northGap1 + 1.6, campus.z0 - 2, campus.z0 + 3, 0.05, 3.2);

  const park = campus.parking;
  const stall = 2.6;
  for (let u = park.u0 + 1; u < park.u1 - stall; u += stall + 0.4) {
    pushPrism(marks, u, u + 0.08, park.z0, park.z1, 0.05, 0.06);
  }

  parent.add(meshFrom(field, asphalt));
  parent.add(meshFrom(concreteAcc, concrete));
  parent.add(meshFrom(marks, paint));
  parent.add(meshFrom(amber, yellow));
  parent.add(meshFrom(built, stone));
  parent.add(meshFrom(steelAcc, steel));
  parent.add(meshFrom(glaze, glass));
  parent.add(meshFrom(fence, fenceMat));

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(terminal.u1 - terminal.u0 - 16, 3.2),
    new THREE.MeshBasicMaterial({ map: terminalSign() })
  );
  sign.position.set(uzToWorldX(campus.doorU, terminal.z0 - 0.4), 12.4, terminal.z0 - 0.4);
  parent.add(sign);

  addAircraft(parent, campus.apron.u0 + 30, (campus.apron.z0 + campus.apron.z1) / 2, 1);
  addAircraft(parent, campus.doorU - 20, campus.apron.z0 + 18, -1);
  addAircraft(parent, campus.doorU + 24, campus.apron.z0 + 22, 1);
  if (tier !== 'low') {
    addAircraft(parent, campus.apron.u1 - 24, campus.apron.z1 - 16, -1);
  }

  const lightSpacing = tier === 'low' ? 80 : tier === 'medium' ? 40 : 24;
  const lightCount = Math.ceil((runway.u1 - runway.u0) / lightSpacing) * 2 + 2;
  const lights = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 6, 5),
    new THREE.MeshStandardMaterial({
      color: 0xfff4d0,
      emissive: 0xfff1c2,
      emissiveIntensity: tier === 'low' ? 0.35 : 0.9,
    }),
    lightCount
  );
  const dummy = new THREE.Object3D();
  let n = 0;
  for (let u = runway.u0; u <= runway.u1 && n + 1 < lightCount; u += lightSpacing) {
    for (const z of [runway.z - runway.half + 1.2, runway.z + runway.half - 1.2]) {
      dummy.position.set(uzToWorldX(u, z), 0.45, z);
      dummy.updateMatrix();
      lights.setMatrixAt(n, dummy.matrix);
      n += 1;
    }
  }
  lights.count = n;
  lights.instanceMatrix.needsUpdate = true;
  parent.add(lights);

  if (tier !== 'low') {
    const cars = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.8, 1.15, 4.1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.2 }),
      24
    );
    const colors = [0x1d2830, 0x8a3a32, 0xd8d2c6, 0x234056, 0x3d4a38];
    let car = 0;
    for (let i = 0; i < 8 && car < 24; i += 1) {
      for (let row = 0; row < 3; row += 1) {
        const u = park.u0 + 4 + i * 8;
        const z = park.z0 + 3 + row * ((park.z1 - park.z0 - 4) / 3);
        if (u > park.u1 - 2) continue;
        dummy.position.set(uzToWorldX(u, z), 0.7, z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        cars.setMatrixAt(car, dummy.matrix);
        cars.setColorAt(car, new THREE.Color(colors[(i + row) % colors.length]));
        car += 1;
      }
    }
    cars.count = car;
    cars.instanceMatrix.needsUpdate = true;
    if (cars.instanceColor) cars.instanceColor.needsUpdate = true;
    parent.add(cars);
  }

  return {
    occluder: { u0: terminal.u0, u1: terminal.u1, z0: terminal.z0, z1: terminal.z1, y0: 0, y1: 18.5 },
  };
}
