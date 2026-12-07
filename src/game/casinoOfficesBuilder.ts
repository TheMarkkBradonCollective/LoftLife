import * as THREE from 'three';
import type { AmenityAnchor, AmenityInterior, AmenitySeat } from './amenityInterior';

/**
 * Casino offices — back-of-house administration for the Niagara Loft Casino.
 *
 * A 22 m × 16 m staff floor behind the lobby's east wall: reception and badge
 * checkpoint at the doors, a glass-walled security control room with a monitor
 * wall, six open-plan cubicles, the manager's glass office, a meeting room, a
 * break room with kitchenette, and the filing and time-clock corners.
 *
 * Collision rectangles mirror every desk, table, partition and cabinet, and
 * doorways in the internal walls are real gaps in both geometry and collision,
 * so every anchor and every seat has a walkable approach from the entrance.
 */

const HALF_X = 11;
const HALF_Z = 8;
const WALL_H = 3.6;
const WALL_T = 0.22;
const ENTRY_HALF = 1.2;

function box(w: number, h: number, d: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

function add(
  group: THREE.Group,
  mesh: THREE.Object3D,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
) {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  group.add(mesh);
  return mesh;
}

function cast<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function signTexture(
  label: string,
  sub: string,
  fg: string,
  bg: string,
  accent: string,
  anisotropy: number,
  width = 512
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(5, 5, width - 10, 118);
  ctx.fillStyle = fg;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, width / 2, 58);
  ctx.fillStyle = accent;
  ctx.font = '600 21px sans-serif';
  ctx.fillText(sub, width / 2, 98);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function carpetTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3c4147';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 37) % 128;
    const y = (i * 61) % 128;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 8);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export function buildCasinoOffices(maxAnisotropy: number): AmenityInterior {
  const group = new THREE.Group();
  group.name = 'casino-offices';

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6e3dc, roughness: 0.84 });
  const darkWall = new THREE.MeshStandardMaterial({ color: 0x2f3a3c, roughness: 0.8 });
  const floorMat = new THREE.MeshStandardMaterial({ map: carpetTexture(maxAnisotropy), roughness: 0.92 });
  const deskMat = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.62 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5b4633, roughness: 0.52 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22282b, roughness: 0.46 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c4, roughness: 0.32, metalness: 0.72 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: 0x394b52, roughness: 0.9 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2f6f6a, roughness: 0.68 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e0,
    emissive: 0xffe6b4,
    emissiveIntensity: 1.2,
    roughness: 0.4,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x1b3d4a,
    emissive: 0x1f6d86,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9eaee,
    roughness: 0.06,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
  });

  // ── Floor and raycast plane ─────────────────────────────────────────────
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  add(group, box(HALF_X * 2 + 0.8, 0.4, HALF_Z * 2 + 0.8, new THREE.MeshStandardMaterial({ color: 0x23282b, roughness: 0.9 })), 0, -0.21, 0);

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  group.add(groundRaycastPlane);

  // ── Shell ───────────────────────────────────────────────────────────────
  const cutWalls: Record<'north' | 'south' | 'east' | 'west', THREE.Object3D[]> = {
    north: [],
    south: [],
    east: [],
    west: [],
  };
  const cutAdd = (
    side: 'north' | 'south' | 'east' | 'west',
    mesh: THREE.Object3D,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0
  ) => cutWalls[side].push(add(group, mesh, x, y, z, rx, ry));

  cutAdd('north', cast(box(HALF_X * 2, WALL_H, WALL_T, wallMat)), 0, WALL_H / 2, -HALF_Z);
  cutAdd('north', box(HALF_X * 2 - 0.3, 1.0, 0.05, darkWall), 0, 0.62, -HALF_Z + 0.16);
  cutAdd('west', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), -HALF_X, WALL_H / 2, 0);
  cutAdd('west', box(0.05, 1.0, HALF_Z * 2 - 0.3, darkWall), -HALF_X + 0.16, 0.62, 0);
  cutAdd('east', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), HALF_X, WALL_H / 2, 0);
  cutAdd('east', box(0.05, 1.0, HALF_Z * 2 - 0.3, darkWall), HALF_X - 0.16, 0.62, 0);

  for (const [x0, x1] of [
    [-HALF_X, -ENTRY_HALF],
    [ENTRY_HALF, HALF_X],
  ] as const) {
    cutAdd('south', cast(box(x1 - x0, WALL_H, WALL_T, wallMat)), (x0 + x1) / 2, WALL_H / 2, HALF_Z);
    cutAdd('south', new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.5, 2.4), glassMat), (x0 + x1) / 2, 2.3, HALF_Z - 0.16);
    cutAdd('south', box(x1 - x0 - 0.5, 0.1, 0.1, darkMat), (x0 + x1) / 2, 1.05, HALF_Z - 0.16);
    cutAdd('south', box(x1 - x0 - 0.5, 0.1, 0.1, darkMat), (x0 + x1) / 2, 3.55, HALF_Z - 0.16);
  }
  cutAdd('south', cast(box(ENTRY_HALF * 2 + 0.4, WALL_H - 3.0, WALL_T, wallMat)), 0, 3.0 + (WALL_H - 3.0) / 2, HALF_Z);

  // Entrance doors, two glazed leaves.
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-ENTRY_HALF, 0, HALF_Z - 0.12);
  add(leftDoorPivot, box(ENTRY_HALF, 2.86, 0.06, glassMat), ENTRY_HALF / 2, 1.44, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.1, 0.1, steelMat), ENTRY_HALF / 2, 2.9, 0);
  add(leftDoorPivot, box(0.06, 0.5, 0.09, steelMat), ENTRY_HALF - 0.12, 1.1, 0.09);
  group.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(ENTRY_HALF, 0, HALF_Z - 0.12);
  add(rightDoorPivot, box(ENTRY_HALF, 2.86, 0.06, glassMat), -ENTRY_HALF / 2, 1.44, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.1, 0.1, steelMat), -ENTRY_HALF / 2, 2.9, 0);
  add(rightDoorPivot, box(0.06, 0.5, 0.09, steelMat), -ENTRY_HALF + 0.12, 1.1, 0.09);
  group.add(rightDoorPivot);

  // ── Interior partitions ─────────────────────────────────────────────────
  const blockers: { x: number; z: number; hw: number; hd: number }[] = [];
  const block = (x: number, z: number, hw: number, hd: number) => blockers.push({ x, z, hw, hd });

  const partition = (
    axis: 'x' | 'z',
    fixed: number,
    from: number,
    to: number,
    gap: { at: number; width: number } | null,
    material: THREE.Material,
    height = WALL_H
  ) => {
    const spans: [number, number][] = [];
    if (!gap) spans.push([from, to]);
    else {
      spans.push([from, gap.at - gap.width / 2]);
      spans.push([gap.at + gap.width / 2, to]);
    }
    for (const [a, b] of spans) {
      if (b - a < 0.06) continue;
      const mid = (a + b) / 2;
      if (axis === 'x') {
        add(group, cast(box(b - a, height, 0.2, material)), mid, height / 2, fixed);
        block(mid, fixed, (b - a) / 2, 0.14);
      } else {
        add(group, cast(box(0.2, height, b - a, material)), fixed, height / 2, mid);
        block(fixed, mid, 0.14, (b - a) / 2);
      }
    }
  };

  // A glass partition: a low opaque wall, glazing above it, steel mullions, and
  // one collision rectangle so the glazing really blocks movement.
  const glassFront = (axis: 'x' | 'z', fixed: number, from: number, to: number, low = 1.1) => {
    const mid = (from + to) / 2;
    const span = to - from;
    if (axis === 'x') {
      add(group, cast(box(span, low, 0.2, wallMat)), mid, low / 2, fixed);
      add(group, new THREE.Mesh(new THREE.PlaneGeometry(span - 0.1, WALL_H - low - 0.15), glassMat), mid, low + (WALL_H - low - 0.15) / 2, fixed + 0.02);
      add(group, box(span, 0.1, 0.24, steelMat), mid, low + 0.03, fixed);
      const count = Math.max(2, Math.round(span / 1.6));
      for (let i = 0; i <= count; i += 1) {
        add(group, box(0.07, WALL_H - low, 0.1, steelMat), from + (i / count) * span, low + (WALL_H - low) / 2, fixed + 0.02);
      }
      block(mid, fixed, span / 2, 0.14);
    } else {
      add(group, cast(box(0.2, low, span, wallMat)), fixed, low / 2, mid);
      add(group, new THREE.Mesh(new THREE.PlaneGeometry(span - 0.1, WALL_H - low - 0.15), glassMat), fixed + 0.02, low + (WALL_H - low - 0.15) / 2, mid, 0, Math.PI / 2);
      add(group, box(0.24, 0.1, span, steelMat), fixed, low + 0.03, mid);
      block(fixed, mid, 0.14, span / 2);
    }
  };

  // Security control room, north-west, with a glass front and one door.
  partition('z', -4.8, -HALF_Z, -3.2, { at: -5.0, width: 1.2 }, wallMat);
  glassFront('x', -3.2, -HALF_X + 0.1, -4.8, 1.1);

  // Manager's office, north-east.
  partition('z', 4.6, -HALF_Z, -3.4, { at: -5.0, width: 1.2 }, wallMat);
  glassFront('x', -3.4, 4.6, HALF_X - 0.1, 1.1);

  // Meeting room, north of the entrance corridor.
  partition('z', 5.0, 0.4, 5.2, { at: 2.8, width: 1.2 }, wallMat);
  partition('x', 0.4, 5.0, HALF_X, null, wallMat);
  glassFront('x', 5.2, 5.0, HALF_X - 0.1, 0.55);

  // Break room, south-west.
  partition('z', -3.6, 0.8, HALF_Z, { at: 4.0, width: 1.2 }, wallMat);
  partition('x', 0.8, -HALF_X, -3.6, null, wallMat);

  // ── Reception and checkpoint ────────────────────────────────────────────
  const reception = new THREE.Group();
  reception.position.set(2.9, 0, 6.15);
  add(reception, cast(box(2.6, 0.06, 0.86, deskMat)), 0, 0.92, 0);
  add(reception, box(2.4, 0.88, 0.7, darkWall), 0, 0.46, 0);
  add(reception, box(2.6, 0.06, 0.1, accentMat), 0, 0.95, -0.44);
  add(reception, box(0.5, 0.24, 0.04, screenMat), -0.7, 1.12, -0.1, -0.22);
  add(reception, box(0.34, 0.16, 0.02, darkMat), -0.7, 1.0, -0.05);
  add(reception, box(0.3, 0.24, 0.02, screenMat), 0.6, 1.12, -0.1, -0.22);
  add(reception, box(0.2, 0.08, 0.08, darkMat), 0.2, 1.0, -0.2);
  // Badge printer and a visitor log.
  add(reception, box(0.36, 0.3, 0.36, new THREE.MeshStandardMaterial({ color: 0xdfe3e2, roughness: 0.5 })), 1.0, 1.08, 0.05);
  add(reception, box(0.3, 0.03, 0.24, new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.9 })), -0.15, 0.95, 0.12);
  group.add(reception);
  block(2.9, 6.15, 1.3, 0.45);

  // Turnstile pedestal beside the doors.
  add(group, cast(box(0.3, 1.0, 0.3, steelMat)), 1.55, 0.5, 4.95);
  add(group, box(0.06, 0.55, 0.06, steelMat), 1.55, 1.1, 4.95);
  add(group, box(0.06, 0.06, 0.5, steelMat), 1.55, 1.34, 4.75);
  block(1.55, 4.95, 0.22, 0.22);

  // Time clock on the south wall near the doors.
  add(group, cast(box(0.32, 0.42, 0.16, darkMat)), -1.9, 1.5, HALF_Z - 0.2);
  add(group, box(0.2, 0.14, 0.02, screenMat), -1.9, 1.56, HALF_Z - 0.29);
  add(group, box(0.16, 0.03, 0.03, glowMat), -1.9, 1.44, HALF_Z - 0.29);

  // ── Security room fit-out ───────────────────────────────────────────────
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      add(group, box(1.05, 0.6, 0.05, screenMat), -9.8 + i * 1.25, 2.25 + j * 0.68, -HALF_Z + 0.2);
      add(group, box(1.12, 0.06, 0.1, darkMat), -9.8 + i * 1.25, 1.92 + j * 0.68, -HALF_Z + 0.24);
    }
  }
  add(group, cast(box(2.6, 0.06, 0.8, deskMat)), -7.7, 0.9, -4.9);
  add(group, box(2.4, 0.86, 0.66, darkWall), -7.7, 0.45, -4.9);
  add(group, box(0.46, 0.24, 0.03, screenMat), -8.3, 1.1, -4.65, -0.2);
  add(group, box(0.46, 0.24, 0.03, screenMat), -7.7, 1.1, -4.65, -0.2);
  add(group, box(0.46, 0.24, 0.03, screenMat), -7.1, 1.1, -4.65, -0.2);
  block(-7.7, -4.9, 1.3, 0.42);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), darkMat), -7.7, 0.94, -4.9);

  // ── Manager's office fit-out ────────────────────────────────────────────
  add(group, cast(box(2.2, 0.07, 0.95, woodMat)), 8.1, 0.74, -5.3);
  add(group, box(2.0, 0.68, 0.85, woodMat), 8.1, 0.37, -5.3);
  add(group, box(0.5, 0.3, 0.04, screenMat), 8.1, 0.97, -5.62);
  add(group, box(0.34, 0.03, 0.16, darkMat), 8.1, 0.79, -5.0);
  block(8.1, -5.3, 1.15, 0.5);
  add(group, cast(box(0.6, 2.0, 2.4, woodMat)), HALF_X - 0.5, 1.0, -6.0);
  block(HALF_X - 0.5, -6.0, 0.35, 1.25);
  add(group, box(0.06, 0.05, 2.2, accentMat), HALF_X - 0.82, 0.7, -6.0);
  add(group, box(0.06, 0.05, 2.2, accentMat), HALF_X - 0.82, 1.3, -6.0);

  // ── Meeting room fit-out ────────────────────────────────────────────────
  add(group, cast(box(3.4, 0.07, 1.4, woodMat)), 7.9, 0.74, 2.8);
  for (const [sx, sz] of [
    [-1.5, -0.55],
    [1.5, -0.55],
    [-1.5, 0.55],
    [1.5, 0.55],
  ] as const) {
    add(group, box(0.07, 0.7, 0.07, steelMat), 7.9 + sx, 0.36, 2.8 + sz);
  }
  for (const x of [7.3, 7.9, 8.5]) {
    add(group, box(0.3, 0.02, 0.22, new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9 })), x, 0.78, 2.5);
    add(group, box(0.3, 0.02, 0.22, new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9 })), x, 0.78, 3.1);
  }
  block(7.9, 2.8, 1.75, 0.78);
  add(group, box(0.06, 1.15, 1.9, darkMat), HALF_X - 0.22, 1.85, 2.8);
  add(group, box(0.02, 1.0, 1.7, new THREE.MeshStandardMaterial({ color: 0xf3f4ef, roughness: 0.7 })), HALF_X - 0.26, 1.85, 2.8);

  // ── Break room fit-out ──────────────────────────────────────────────────
  add(group, cast(box(0.62, 0.9, 3.2, deskMat)), -10.1, 0.45, 5.0);
  add(group, box(0.66, 0.06, 3.3, darkMat), -10.1, 0.93, 5.0);
  add(group, box(0.56, 0.7, 3.2, woodMat), -10.14, 2.5, 5.0);
  add(group, cast(box(0.6, 0.9, 0.7, steelMat)), -10.1, 0.45, 2.9);
  add(group, box(0.56, 0.06, 0.66, darkMat), -10.1, 0.92, 2.9);
  add(group, box(0.24, 0.3, 0.04, screenMat), -9.9, 1.12, 4.1, 0, Math.PI / 2, -0.15);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 12), steelMat), -9.85, 1.06, 5.6);
  block(-10.1, 5.0, 0.36, 1.65);
  block(-10.1, 2.9, 0.36, 0.42);

  add(group, cast(box(2.2, 0.07, 1.2, woodMat)), -6.9, 0.74, 4.6);
  for (const [sx, sz] of [
    [-0.95, -0.45],
    [0.95, -0.45],
    [-0.95, 0.45],
    [0.95, 0.45],
  ] as const) {
    add(group, box(0.06, 0.7, 0.06, steelMat), -6.9 + sx, 0.36, 4.6 + sz);
  }
  block(-6.9, 4.6, 1.15, 0.66);
  for (const x of [-7.2, -6.6]) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.8 })), x, 0.82, 4.6);
  }

  // ── Cubicles ────────────────────────────────────────────────────────────
  const cubicleX = [-2.4, -0.2, 2.0];
  const cubicleZ = [-5.9, -2.9];
  for (let row = 0; row < cubicleZ.length; row += 1) {
    for (let col = 0; col < cubicleX.length; col += 1) {
      const x = cubicleX[col];
      const z = cubicleZ[row];
      add(group, cast(box(1.5, 0.06, 0.8, deskMat)), x, 0.74, z);
      add(group, box(0.06, 0.7, 0.06, steelMat), x - 0.7, 0.37, z - 0.34);
      add(group, box(0.06, 0.7, 0.06, steelMat), x + 0.7, 0.37, z - 0.34);
      add(group, box(0.06, 0.7, 0.06, steelMat), x - 0.7, 0.37, z + 0.34);
      add(group, box(0.06, 0.7, 0.06, steelMat), x + 0.7, 0.37, z + 0.34);
      add(group, box(0.48, 0.3, 0.04, screenMat), x, 1.02, z - 0.18, -0.12);
      add(group, box(0.2, 0.04, 0.3, darkMat), x, 0.79, z + 0.08);
      // Low fabric divider on the pod's south edge.
      add(group, cast(box(1.5, 0.95, 0.06, fabricMat)), x, 0.5, z + 0.62);
      block(x, z, 0.78, 0.42);
    }
  }
  // Filing bank against the north wall, east of the security room.
  for (let i = 0; i < 4; i += 1) {
    add(group, cast(box(0.55, 1.15, 0.55, steelMat)), -4.1 + i * 0.62, 0.58, -7.3);
    add(group, box(0.5, 0.03, 0.04, darkMat), -4.1 + i * 0.62, 0.92, -7.02);
    add(group, box(0.5, 0.03, 0.04, darkMat), -4.1 + i * 0.62, 0.72, -7.02);
  }
  block(-3.17, -7.3, 1.28, 0.32);

  // ── Chairs ──────────────────────────────────────────────────────────────
  const seats: AmenitySeat[] = [];
  const officeChair = (x: number, z: number, yaw: number) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = yaw;
    add(chair, box(0.5, 0.08, 0.48, fabricMat), 0, 0.46, 0);
    add(chair, box(0.48, 0.5, 0.07, fabricMat), 0, 0.72, 0.21);
    add(chair, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), steelMat), 0, 0.24, 0);
    add(chair, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 12), darkMat), 0, 0.03, 0);
    group.add(chair);
  };
  const meetingChair = (x: number, z: number, yaw: number) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = yaw;
    add(chair, box(0.48, 0.07, 0.46, fabricMat), 0, 0.45, 0);
    add(chair, box(0.46, 0.5, 0.06, fabricMat), 0, 0.7, 0.2);
    for (const [sx, sz] of [
      [-0.2, -0.2],
      [0.2, -0.2],
      [-0.2, 0.2],
      [0.2, 0.2],
    ] as const) {
      add(chair, box(0.05, 0.44, 0.05, steelMat), sx, 0.22, sz);
    }
    group.add(chair);
  };

  cubicleZ.forEach((z, row) => {
    cubicleX.forEach((x, col) => {
      officeChair(x, z - 0.75, 0);
      seats.push({
        id: `office_desk_${row * 3 + col + 1}`,
        label: 'Office Chair',
        seatPos: { x, y: 0.46, z: z - 0.75 },
        approachPos: { x, z: row === 0 ? -4.4 : -1.5 },
        facingYaw: 0,
      });
    });
  });

  [6.9, 7.9, 8.9].forEach((x, index) => {
    meetingChair(x, 1.85, 0);
    meetingChair(x, 3.75, Math.PI);
    seats.push({
      id: `office_meeting_n${index + 1}`,
      label: 'Meeting Room Chair',
      seatPos: { x, y: 0.45, z: 1.85 },
      approachPos: { x, z: 1.1 },
      facingYaw: 0,
    });
    seats.push({
      id: `office_meeting_s${index + 1}`,
      label: 'Meeting Room Chair',
      seatPos: { x, y: 0.45, z: 3.75 },
      approachPos: { x, z: 4.5 },
      facingYaw: Math.PI,
    });
  });

  (
    [
      [-7.4, 3.65, 0],
      [-6.4, 3.65, 0],
      [-7.4, 5.55, Math.PI],
      [-6.4, 5.55, Math.PI],
    ] as const
  ).forEach(([x, z, yaw], index) => {
    meetingChair(x, z, yaw);
    seats.push({
      id: `office_break_${index + 1}`,
      label: 'Break Room Chair',
      seatPos: { x, y: 0.45, z },
      approachPos: { x, z: z < 4.6 ? 2.95 : 6.2 },
      facingYaw: yaw,
    });
  });

  officeChair(8.1, -6.2, 0);
  seats.push({
    id: 'office_manager',
    label: "Manager's Chair",
    seatPos: { x: 8.1, y: 0.46, z: -6.2 },
    approachPos: { x: 8.1, z: -4.2 },
    facingYaw: 0,
  });
  meetingChair(7.5, -4.3, Math.PI);
  meetingChair(8.7, -4.3, Math.PI);
  officeChair(-7.7, -5.85, Math.PI);

  // ── Signage ─────────────────────────────────────────────────────────────
  const sign = (label: string, sub: string, x: number, y: number, z: number, ry: number, accent: string, width = 512) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width / 215, 0.46),
      new THREE.MeshBasicMaterial({ map: signTexture(label, sub, '#f5f2ea', '#22302f', accent, maxAnisotropy, width), transparent: true })
    );
    add(group, panel, x, y, z, 0, ry);
  };

  sign('CASINO OFFICES', 'STAFF ONLY · BACK OF HOUSE', 0, 3.02, HALF_Z - 0.17, Math.PI, '#2f6f6a');
  sign('SECURITY', 'CONTROL ROOM', -7.8, 2.62, -3.07, 0, '#c9a75a', 384);
  sign('MANAGER', 'PRIVATE OFFICE', 7.6, 2.62, -3.27, 0, '#c9a75a', 384);
  sign('MEETING ROOM', 'BOOK AT RECEPTION', 7.9, 2.5, 5.33, 0, '#4d7f9a', 384);
  sign('BREAK ROOM', 'STAFF KITCHEN', -3.45, 2.5, 4.0, Math.PI / 2, '#8d6aa8', 384);

  // Notice board on the break-room wall, beside its doorway.
  add(group, box(0.06, 1.0, 1.6, woodMat), -3.46, 2.0, 5.55);
  add(group, box(0.02, 0.86, 1.44, new THREE.MeshStandardMaterial({ color: 0xd8d3c4, roughness: 0.95 })), -3.42, 2.0, 5.55);
  for (let i = 0; i < 4; i += 1) {
    add(group, box(0.01, 0.3, 0.26, new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf3efe3 : 0xe6ddc8, roughness: 0.9 })), -3.4, 2.2 - Math.floor(i / 2) * 0.4, 5.85 - (i % 2) * 0.5);
  }

  // ── Ceiling and lighting ────────────────────────────────────────────────
  const ceiling = box(
    HALF_X * 2 - 0.1,
    0.12,
    HALF_Z * 2 - 0.1,
    new THREE.MeshStandardMaterial({ color: 0xeeebe4, roughness: 0.9 })
  );
  ceiling.name = 'ceiling';
  add(group, ceiling, 0, WALL_H - 0.06, 0);
  for (const z of [-6.2, -2.6, 1.0, 4.6]) {
    for (const x of [-7.8, -2.6, 2.6, 7.8]) {
      add(group, box(1.7, 0.05, 0.34, glowMat), x, WALL_H - 0.14, z);
    }
  }

  // ── Collision ───────────────────────────────────────────────────────────
  function isWalkable(x: number, z: number, radius = 0.28) {
    if (Math.abs(x) < ENTRY_HALF + 0.2 && z >= HALF_Z - 0.9 && z <= HALF_Z + 0.35) return true;
    if (
      x < -HALF_X + WALL_T + 0.42 + radius ||
      x > HALF_X - WALL_T - 0.42 - radius ||
      z < -HALF_Z + WALL_T + 0.42 + radius ||
      z > HALF_Z - WALL_T - 0.28 - radius
    ) {
      return false;
    }
    for (const blocker of blockers) {
      if (
        Math.abs(x - blocker.x) < blocker.hw + radius &&
        Math.abs(z - blocker.z) < blocker.hd + radius
      ) {
        return false;
      }
    }
    return true;
  }

  function update(_elapsed: number, delta: number, px: number, pz: number) {
    const near = Math.hypot(px, pz - HALF_Z) < 2.9;
    const angle = near ? 1.15 : 0;
    const k = 1 - Math.exp(-9 * delta);
    leftDoorPivot.rotation.y = THREE.MathUtils.lerp(leftDoorPivot.rotation.y, angle, k);
    rightDoorPivot.rotation.y = THREE.MathUtils.lerp(rightDoorPivot.rotation.y, -angle, k);
  }

  const anchors: AmenityAnchor[] = [
    {
      id: 'security',
      label: 'Check the Security Desk',
      hint: 'Twelve camera feeds on the control-room wall, one duty officer, and a radio log open on the desk.',
      x: -3.75,
      z: -5.0,
      range: 2.6,
    },
    {
      id: 'manager',
      label: 'Knock on the Manager’s Door',
      hint: 'The manager’s office: glass walls, a desk buried in schedules and a view straight down the cubicle floor.',
      x: 3.65,
      z: -5.0,
      range: 2.6,
    },
    {
      id: 'meeting',
      label: 'Look into the Meeting Room',
      hint: 'A projector screen, six chairs and a whiteboard still holding last week’s floor-plan sketch.',
      x: 3.95,
      z: 2.8,
      range: 2.6,
    },
    {
      id: 'breakroom',
      label: 'Visit the Break Room',
      hint: 'The staff kitchen: coffee on, a fridge covered in schedules, and a table that seats four.',
      x: -2.55,
      z: 4.0,
      range: 2.6,
    },
    {
      id: 'timeclock',
      label: 'Clock In',
      hint: 'The time clock by the doors — shift start, shift end, and a badge swipe for the back of house.',
      x: -1.9,
      z: 6.65,
      range: 2.4,
    },
  ];

  return {
    group,
    groundRaycastPlane,
    entrancePos: { x: 0, z: HALF_Z - 0.9 },
    exitTo: 'lobby',
    exitLine: HALF_Z - 0.4,
    exitHalfWidth: 1.45,
    seats,
    anchors,
    update,
    isWalkable,
    setWallCutaway: (cut: { north: boolean; south: boolean; east: boolean; west: boolean }) => {
      for (const side of ['north', 'south', 'east', 'west'] as const) {
        for (const mesh of cutWalls[side]) mesh.visible = !cut[side];
      }
    },
  };
}
