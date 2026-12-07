import * as THREE from 'three';
import type { AmenityAnchor, AmenityInterior } from './amenityInterior';

/**
 * Public restrooms, lobby level of the Niagara Loft Casino.
 *
 * An 18 m × 14 m facility: a glazed entrance vestibule with a bench and
 * planters, a full women's suite to the west and men's suite to the east (each
 * with five stalls, a three-basin vanity, mirrors and a hand dryer), and a
 * private family / accessible room in the east of the vestibule.
 *
 * Geometry, collision, signage and interaction anchors live here; the renderer
 * owns the camera, lighting, avatar, door both sides of the lobby and the
 * exiting threshold. Every wall that can block the camera is registered for
 * cutaway, and the collision rectangles mirror the visible fixtures exactly so
 * the room cannot ship with an unreachable stall or a walk-through wall.
 */

const HALF_X = 9;
const HALF_Z = 7;
const WALL_H = 3.2;
const WALL_T = 0.22;
const ENTRY_HALF = 1.2;

const COLORS = {
  wall: 0xe9e3d9,
  tile: 0xd9dedb,
  tileWall: 0xe4e8e5,
  ceramic: 0xf8fbfa,
  chrome: 0xc6ced4,
  stall: 0xaab5b9,
  wood: 0x6d5138,
  mirror: 0xaac6cd,
  dark: 0x2c3134,
  accent: 0x2f6f6a,
  brass: 0xc9a75a,
  floor: 0xcfd6d2,
};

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
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, width / 2, 60);
  ctx.fillStyle = accent;
  ctx.font = '600 21px sans-serif';
  ctx.fillText(sub, width / 2, 98);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function floorTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d7ded9';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(96,110,104,0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  // Teal inlay band, one tile wide, to read as a public restroom floor.
  ctx.strokeStyle = 'rgba(47,111,106,0.55)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export function buildPublicRestrooms(maxAnisotropy: number): AmenityInterior {
  const group = new THREE.Group();
  group.name = 'public-restrooms';

  const wallMat = new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.82 });
  const tileMat = new THREE.MeshStandardMaterial({ color: COLORS.tileWall, roughness: 0.4 });
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(maxAnisotropy), roughness: 0.38 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: COLORS.ceramic, roughness: 0.2 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: COLORS.chrome, roughness: 0.18, metalness: 0.86 });
  const stallMat = new THREE.MeshStandardMaterial({ color: COLORS.stall, roughness: 0.55 });
  const woodMat = new THREE.MeshStandardMaterial({ color: COLORS.wood, roughness: 0.52 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: COLORS.mirror, roughness: 0.06, metalness: 0.92 });
  const darkMat = new THREE.MeshStandardMaterial({ color: COLORS.dark, roughness: 0.5 });
  const accentMat = new THREE.MeshStandardMaterial({ color: COLORS.accent, roughness: 0.62 });
  const brassMat = new THREE.MeshStandardMaterial({ color: COLORS.brass, roughness: 0.28, metalness: 0.8 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfff4dc,
    emissive: 0xffe0a8,
    emissiveIntensity: 1.25,
    roughness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdceff2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });

  // ── Floor and walkable raycast plane ────────────────────────────────────
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  add(group, box(HALF_X * 2 + 0.8, 0.4, HALF_Z * 2 + 0.8, new THREE.MeshStandardMaterial({ color: 0x2a2b28, roughness: 0.9 })), 0, -0.21, 0);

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

  // North wall: continuous, with a tiled service band.
  cutAdd('north', cast(box(HALF_X * 2, WALL_H, WALL_T, wallMat)), 0, WALL_H / 2, -HALF_Z);
  cutAdd('north', box(HALF_X * 2 - 0.2, 1.15, 0.05, tileMat), 0, 0.72, -HALF_Z + 0.16);

  // West and east walls.
  cutAdd('west', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), -HALF_X, WALL_H / 2, 0);
  cutAdd('west', box(0.05, 1.15, HALF_Z * 2 - 0.2, tileMat), -HALF_X + 0.16, 0.72, 0);
  cutAdd('east', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), HALF_X, WALL_H / 2, 0);
  cutAdd('east', box(0.05, 1.15, HALF_Z * 2 - 0.2, tileMat), HALF_X - 0.16, 0.72, 0);

  // South wall, split around the glazed entrance.
  for (const [x0, x1] of [
    [-HALF_X, -ENTRY_HALF],
    [ENTRY_HALF, HALF_X],
  ] as const) {
    cutAdd('south', cast(box(x1 - x0, WALL_H, WALL_T, wallMat)), (x0 + x1) / 2, WALL_H / 2, HALF_Z);
    cutAdd('south', new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.5, 2.3), glassMat), (x0 + x1) / 2, 2.15, HALF_Z - 0.16);
    cutAdd('south', box(x1 - x0 - 0.5, 0.1, 0.1, darkMat), (x0 + x1) / 2, 0.95, HALF_Z - 0.16);
    cutAdd('south', box(x1 - x0 - 0.5, 0.1, 0.1, darkMat), (x0 + x1) / 2, 3.3, HALF_Z - 0.16);
  }
  cutAdd('south', cast(box(ENTRY_HALF * 2 + 0.4, WALL_H - 3.0, WALL_T, wallMat)), 0, 3.0 + (WALL_H - 3.0) / 2, HALF_Z);

  // Entrance doors: two glazed leaves hinged at the jambs, clear in the middle.
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-ENTRY_HALF, 0, HALF_Z - 0.12);
  add(leftDoorPivot, box(ENTRY_HALF, 2.86, 0.06, glassMat), ENTRY_HALF / 2, 1.44, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), ENTRY_HALF / 2, 2.9, 0);
  add(leftDoorPivot, box(0.06, 0.5, 0.09, brassMat), ENTRY_HALF - 0.12, 1.1, 0.09);
  group.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(ENTRY_HALF, 0, HALF_Z - 0.12);
  add(rightDoorPivot, box(ENTRY_HALF, 2.86, 0.06, glassMat), -ENTRY_HALF / 2, 1.44, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), -ENTRY_HALF / 2, 2.9, 0);
  add(rightDoorPivot, box(0.06, 0.5, 0.09, brassMat), -ENTRY_HALF + 0.12, 1.1, 0.09);
  group.add(rightDoorPivot);

  // ── Interior partitions ─────────────────────────────────────────────────
  const blockers: { x: number; z: number; hw: number; hd: number }[] = [];
  const block = (x: number, z: number, hw: number, hd: number) => blockers.push({ x, z, hw, hd });

  const WALL_Z = 0.8; // rooms sit north of this line, vestibule south of it
  const central = cast(box(0.24, WALL_H, HALF_Z + WALL_Z, wallMat));
  add(group, central, 0, WALL_H / 2, (WALL_Z - HALF_Z) / 2);
  block(0, (WALL_Z - HALF_Z) / 2, 0.14, (HALF_Z + WALL_Z) / 2);
  add(group, box(0.05, 1.1, HALF_Z + WALL_Z - 0.2, tileMat), -0.16, 0.7, (WALL_Z - HALF_Z) / 2);
  add(group, box(0.05, 1.1, HALF_Z + WALL_Z - 0.2, tileMat), 0.16, 0.7, (WALL_Z - HALF_Z) / 2);

  // Vestibule wall with a doorway to each suite.
  const vestSegments: [number, number][] = [
    [-HALF_X, -5.9],
    [-4.3, -0.12],
    [0.12, 4.3],
    [5.9, HALF_X],
  ];
  for (const [x0, x1] of vestSegments) {
    const seg = cast(box(x1 - x0, WALL_H, 0.24, wallMat));
    add(group, seg, (x0 + x1) / 2, WALL_H / 2, WALL_Z);
    block((x0 + x1) / 2, WALL_Z, (x1 - x0) / 2, 0.16);
    add(group, box(x1 - x0, 1.1, 0.05, tileMat), (x0 + x1) / 2, 0.7, WALL_Z + 0.15);
  }
  // Doorway headers, so the openings read as proper doorways.
  add(group, box(1.6, WALL_H - 2.35, 0.24, wallMat), -5.1, 2.35 + (WALL_H - 2.35) / 2, WALL_Z);
  add(group, box(1.6, WALL_H - 2.35, 0.24, wallMat), 5.1, 2.35 + (WALL_H - 2.35) / 2, WALL_Z);

  // Family / accessible room in the east of the vestibule.
  const FAMILY = { minX: 5.4, maxX: HALF_X, minZ: 1.2, maxZ: HALF_Z };
  const familyWest: [number, number][] = [
    [FAMILY.minZ, 3.6],
    [4.8, FAMILY.maxZ],
  ];
  for (const [z0, z1] of familyWest) {
    const seg = cast(box(0.2, WALL_H, z1 - z0, wallMat));
    add(group, seg, FAMILY.minX, WALL_H / 2, (z0 + z1) / 2);
    block(FAMILY.minX, (z0 + z1) / 2, 0.14, (z1 - z0) / 2);
    add(group, box(0.05, 1.1, z1 - z0, tileMat), FAMILY.minX + 0.13, 0.7, (z0 + z1) / 2);
  }
  const familyNorth = cast(box(FAMILY.maxX - FAMILY.minX, WALL_H, 0.2, wallMat));
  add(group, familyNorth, (FAMILY.minX + FAMILY.maxX) / 2, WALL_H / 2, FAMILY.minZ);
  block((FAMILY.minX + FAMILY.maxX) / 2, FAMILY.minZ, (FAMILY.maxX - FAMILY.minX) / 2, 0.14);
  add(group, box(1.2, WALL_H - 2.3, 0.2, wallMat), FAMILY.minX, 2.3 + (WALL_H - 2.3) / 2, 4.2);

  const familyFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(FAMILY.maxX - FAMILY.minX - 0.3, FAMILY.maxZ - FAMILY.minZ - 0.3),
    new THREE.MeshStandardMaterial({ color: 0xe7ece8, roughness: 0.32 })
  );
  familyFloor.rotation.x = -Math.PI / 2;
  familyFloor.position.set((FAMILY.minX + FAMILY.maxX) / 2, 0.015, (FAMILY.minZ + FAMILY.maxZ) / 2);
  familyFloor.receiveShadow = true;
  group.add(familyFloor);

  // ── Fixtures ────────────────────────────────────────────────────────────
  const toilet = (x: number, z: number) => {
    add(group, cast(box(0.4, 0.36, 0.52, ceramicMat)), x, 0.27, z);
    add(group, cast(box(0.44, 0.08, 0.46, ceramicMat)), x, 0.47, z + 0.02);
    add(group, cast(box(0.38, 0.44, 0.16, ceramicMat)), x, 0.66, z - 0.2);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10), chromeMat), x + 0.14, 0.56, z + 0.22);
    // Cistern button and a sanitary strip.
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12), brassMat), x, 0.89, z - 0.21);
    block(x, z, 0.26, 0.32);
  };

  const vanity = (x: number, z: number, yaw: number, basins: number) => {
    const run = 0.55 + basins * 0.62;
    // The mirror, rail and taps sit on the wall side of the basin run.
    const wallSide = x < 0 ? -1 : 1;
    add(group, cast(box(0.56, 0.78, run, woodMat)), x, 0.4, z, 0, yaw);
    add(group, box(0.62, 0.06, run + 0.08, ceramicMat), x, 0.82, z, 0, yaw);
    add(group, box(0.04, 0.9, run * 0.82, mirrorMat), x + wallSide * 0.33, 1.55, z);
    add(group, box(0.05, 0.05, run * 0.8, chromeMat), x + wallSide * 0.34, 1.15, z);
    for (let i = 0; i < basins; i += 1) {
      const bz = z - run / 2 + 0.5 + i * ((run - 1.0) / Math.max(1, basins - 1));
      add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.08, 16), ceramicMat), x, 0.87, bz);
      add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 8), chromeMat), x + wallSide * 0.22, 1.03, bz);
      add(group, box(0.14, 0.03, 0.03, chromeMat), x + wallSide * 0.14, 1.14, bz);
    }
    block(x, z, 0.34, run / 2);
  };

  const handDryer = (x: number, z: number, facing: 1 | -1) => {
    add(group, cast(box(0.22, 0.34, 0.28, new THREE.MeshStandardMaterial({ color: 0xd7dcda, roughness: 0.32, metalness: 0.3 }))), x, 1.32, z);
    add(group, box(0.24, 0.06, 0.3, chromeMat), x, 1.5, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12), darkMat), x + facing * 0.12, 1.22, z, 0, 0, Math.PI / 2);
    add(group, box(0.02, 0.1, 0.16, glowMat), x + facing * 0.13, 1.32, z);
  };

  const mirrorSign = (label: string, sub: string, x: number, y: number, z: number, ry: number, accent: string, width = 320) => {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(width / 210, 0.42),
      new THREE.MeshBasicMaterial({ map: signTexture(label, sub, '#f6f2e8', '#1b2a26', accent, maxAnisotropy, width), transparent: true })
    );
    add(group, sign, x, y, z, 0, ry);
  };

  // Women's suite (west): accessible stall plus four standard stalls.
  const womenStallX = [-8.6, -6.6, -5.1, -3.6, -2.1, -0.6];
  for (let i = 0; i < womenStallX.length; i += 1) {
    const x = womenStallX[i];
    add(group, cast(box(0.06, 1.95, 1.6, stallMat)), x, 1.0, -6.2);
    block(x, -6.2, 0.06, 0.8);
    if (i < womenStallX.length - 1) {
      const cx = (x + womenStallX[i + 1]) / 2;
      toilet(cx, -6.42);
      // Stall door, ajar so it never seals the stall shut.
      add(group, box(1.35, 1.88, 0.05, stallMat), cx, 0.98, -5.42, 0, 0.5, 0);
      add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8), chromeMat), cx + 0.6, 1.02, -5.38);
      add(group, box(1.45, 0.18, 0.08, stallMat), cx, 1.95, -5.44);
    }
  }
  vanity(-8.4, -2.4, Math.PI / 2, 3);
  handDryer(-0.32, -1.2, -1);
  mirrorSign('WOMEN', 'STALLS · VANITY', -5.1, 2.62, WALL_Z + 0.14, 0, '#8d6aa8');
  add(group, box(1.9, 0.06, 0.4, woodMat), -6.9, 0.44, 5.7);
  block(-6.9, 5.7, 0.95, 0.24);
  add(group, box(1.9, 0.42, 0.08, woodMat), -6.9, 0.62, 5.52);

  // Men's suite (east), mirrored.
  const menStallX = [0.6, 2.1, 3.6, 5.1, 6.6, 8.6];
  for (let i = 0; i < menStallX.length; i += 1) {
    const x = menStallX[i];
    add(group, cast(box(0.06, 1.95, 1.6, stallMat)), x, 1.0, -6.2);
    block(x, -6.2, 0.06, 0.8);
    if (i < menStallX.length - 1) {
      const cx = (x + menStallX[i + 1]) / 2;
      toilet(cx, -6.42);
      add(group, box(1.35, 1.88, 0.05, stallMat), cx, 0.98, -5.42, 0, -0.5, 0);
      add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8), chromeMat), cx - 0.6, 1.02, -5.38);
      add(group, box(1.45, 0.18, 0.08, stallMat), cx, 1.95, -5.44);
    }
  }
  vanity(8.4, -2.4, -Math.PI / 2, 3);
  handDryer(0.32, -1.2, 1);
  mirrorSign('MEN', 'STALLS · VANITY', 5.1, 2.62, WALL_Z + 0.14, 0, '#4d7f9a');

  // Family / accessible room fixtures.
  add(group, cast(box(0.24, 0.1, 1.5, ceramicMat)), 8.7, 0.92, 5.4);
  add(group, box(0.26, 0.5, 0.7, new THREE.MeshStandardMaterial({ color: 0x7d8c8f, roughness: 0.4 })), 8.8, 1.5, 5.4);
  add(group, box(0.2, 0.04, 1.5, new THREE.MeshStandardMaterial({ color: 0x9fb0b2, roughness: 0.3 })), 8.6, 1.98, 5.4);
  block(8.7, 5.4, 0.3, 0.78);
  toilet(6.3, 1.9);
  add(group, box(0.5, 0.8, 1.1, woodMat), 8.55, 0.4, 2.8);
  add(group, box(0.56, 0.06, 1.16, ceramicMat), 8.55, 0.83, 2.8);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.08, 16), ceramicMat), 8.55, 0.88, 2.8);
  add(group, box(0.04, 0.85, 0.95, mirrorMat), 8.72, 1.55, 2.8);
  block(8.55, 2.8, 0.3, 0.6);
  // A fold-down seat and grab rails for the accessible stall.
  add(group, box(0.42, 0.05, 0.42, stallMat), 7.7, 0.62, 1.55);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 10), chromeMat), 7.9, 0.95, 1.9, 0, 0, Math.PI / 2);
  mirrorSign('FAMILY / ACCESSIBLE', 'PRIVATE ROOM', FAMILY.minX - 0.12, 2.55, 4.2, -Math.PI / 2, '#c9a75a', 512);

  // ── Entrance signage, vestibule dressing ────────────────────────────────
  mirrorSign('RESTROOMS', 'LOBBY LEVEL · PUBLIC', 0, 2.7, HALF_Z - 0.16, Math.PI, '#38bdf8', 512);
  add(group, box(1.6, 0.05, 0.05, chromeMat), 0, 3.0, HALF_Z - 0.3);
  add(group, box(0.05, 0.3, 0.05, chromeMat), -0.8, 3.0, HALF_Z - 0.3);
  add(group, box(0.05, 0.3, 0.05, chromeMat), 0.8, 3.0, HALF_Z - 0.3);

  // Floor lane from the doors to the suite doorways.
  add(group, box(2.2, 0.02, 5.9, accentMat), 0, 0.013, 4.0);

  // Planters and bins, clear of the lane.
  for (const [x, z] of [
    [-8.2, 6.5],
    [-8.2, 1.7],
  ] as const) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.55, 14), new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.85 })), x, 0.28, z);
    add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshStandardMaterial({ color: 0x3f6e50, roughness: 0.85 })), x, 0.95, z);
    block(x, z, 0.4, 0.4);
  }
  for (const [x, z] of [
    [-3.5, 6.6],
    [3.1, 6.6],
  ] as const) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.82, 14), new THREE.MeshStandardMaterial({ color: 0x3d4a46, roughness: 0.72 })), x, 0.41, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14), brassMat), x, 0.85, z);
    block(x, z, 0.34, 0.34);
  }

  // Bench in the vestibule, clear of the family room doorway.
  add(group, box(0.5, 0.08, 1.8, woodMat), 4.7, 0.45, 5.9);
  add(group, box(0.08, 0.45, 0.08, chromeMat), 4.7, 0.22, 5.15);
  add(group, box(0.08, 0.45, 0.08, chromeMat), 4.7, 0.22, 6.65);
  block(4.7, 5.9, 0.3, 0.95);

  // ── Ceiling and light coves ─────────────────────────────────────────────
  const ceiling = box(
    HALF_X * 2 - 0.1,
    0.12,
    HALF_Z * 2 - 0.1,
    new THREE.MeshStandardMaterial({ color: 0xf0ece3, roughness: 0.88 })
  );
  ceiling.name = 'ceiling';
  add(group, ceiling, 0, WALL_H - 0.06, 0);
  for (const [x, z] of [
    [-6.0, -4.2],
    [-2.0, -4.2],
    [2.0, -4.2],
    [6.0, -4.2],
    [-4.0, 2.6],
    [0, 2.6],
    [4.0, 2.6],
    [7.2, 3.2],
  ] as const) {
    add(group, box(1.5, 0.05, 0.36, glowMat), x, WALL_H - 0.14, z);
  }
  // Exhaust grilles over the stall runs.
  for (const x of [-7.6, -4.35, 3.1, 7.6]) {
    add(group, box(0.44, 0.03, 0.44, darkMat), x, WALL_H - 0.13, -4.6);
  }

  // ── Collision ───────────────────────────────────────────────────────────
  function isWalkable(x: number, z: number, radius = 0.28) {
    // Doorway strip stays walkable so the player can step out to the lobby.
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
      id: 'dryer',
      label: 'Use the Hand Dryer',
      hint: 'Warm air, twenty seconds — the dryer by the vanity saves a paper towel.',
      x: -1.65,
      z: -1.2,
      range: 2.4,
    },
    {
      id: 'changing',
      label: 'Use the Baby Changing Station',
      hint: 'The changing table folds down over a padded shelf, liners in the dispenser beside it.',
      x: 7.25,
      z: 5.4,
      range: 2.4,
    },
    {
      id: 'family',
      label: 'Check the Family Restroom',
      hint: 'The family restroom is a private room: toilet, sink, grab rails and a changing table behind one door.',
      x: 4.55,
      z: 4.2,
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
    seats: [],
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
