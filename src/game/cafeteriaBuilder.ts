import * as THREE from 'three';

/**
 * The Copper Room Cafeteria — the Grand Hotel's all-day dining room.
 *
 * One contained interior (24 m × 18 m) with a working service counter, a
 * kitchen pass behind it, and a proper dining floor: round and rectangular
 * tables, a banquette bench along the west wall, and a glazed double entrance
 * on the south wall that swings open as the player reaches it.
 *
 * The module only supplies geometry, seats and walkability. Ordering, the shop
 * UI and the door back to the lobby are owned by the caller, exactly like the
 * airport and the city clothing store.
 */

export interface CafeteriaSeat {
  id: string;
  label: string;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
}

export interface CafeteriaHandles {
  cafeGroup: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  /** Just inside the south entrance doors (≈ x 0, z 7.8). */
  entrancePos: { x: number; z: number };
  /** Approach point standing at the service counter. */
  counterPos: { x: number; z: number };
  /** Approach point at the kitchen pass window. */
  kitchenPos: { x: number; z: number };
  seats: CafeteriaSeat[];
  updateCafe: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (cut: { north: boolean; south: boolean; east: boolean; west: boolean }) => void;
}

const HALF_X = 12;
const HALF_Z = 9;
const WALL_H = 4.2;
const WALL_T = 0.24;
const ENTRY_HALF = 1.45;

const WALNUT = 0x4b3120;
const BRASS = 0xd4af5a;
const CREAM = 0xefe8dc;
const GREEN = 0x2f5d4d;
const STEEL = 0xb8bcc0;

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

function cast(mesh: THREE.Mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function canvasSign(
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
  ctx.fillText(label, width / 2, 60);
  ctx.fillStyle = accent;
  ctx.font = '600 22px sans-serif';
  ctx.fillText(sub, width / 2, 98);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function menuBoard(
  title: string,
  rows: { name: string; price: string }[],
  anisotropy: number
) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#16211d';
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = '#d4af5a';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 304);
  ctx.fillStyle = '#f3ecd9';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 52);
  ctx.strokeStyle = 'rgba(212,175,90,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(38, 72);
  ctx.lineTo(474, 72);
  ctx.stroke();
  ctx.font = '600 21px sans-serif';
  rows.forEach((row, index) => {
    const y = 108 + index * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#efe8dc';
    ctx.fillText(row.name, 40, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#d4af5a';
    ctx.fillText(row.price, 472, y);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function terrazzoTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e7e0d2';
  ctx.fillRect(0, 0, 256, 256);
  // Warm terrazzo chips in the hotel palette.
  const chips = ['#c9bda6', '#b6a488', '#8f9c8a', '#d9c7a4', '#a98f74', '#cfd6cd'];
  for (let i = 0; i < 190; i += 1) {
    const x = (i * 71) % 256;
    const y = (i * 137) % 256;
    const r = 2 + (i % 4);
    ctx.fillStyle = chips[i % chips.length];
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(120,104,84,0.22)';
  ctx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 128) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(256, g);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function tileTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f2eee4';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(130,120,104,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

interface CafeSeatSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  facingYaw: number;
  approach: { x: number; z: number };
}

interface CafeTableSpec {
  kind: 'round' | 'rect';
  x: number;
  z: number;
  /** prefix for the seat ids, e.g. `cafe_t1` */
  id: string;
}

/** Tables and the seats around them, laid out around a clear central aisle. */
const TABLES: CafeTableSpec[] = [
  { kind: 'rect', x: -6.2, z: -2.4, id: 'cafe_t1' },
  { kind: 'rect', x: 6.2, z: -2.4, id: 'cafe_t2' },
  { kind: 'rect', x: -6.2, z: 3.2, id: 'cafe_t3' },
  { kind: 'rect', x: 6.2, z: 3.2, id: 'cafe_t4' },
  { kind: 'round', x: -3.3, z: 6.2, id: 'cafe_r1' },
  { kind: 'round', x: 3.3, z: 6.2, id: 'cafe_r2' },
];

const BANQUETTE_Z = [-1.6, 0.9, 3.4];

export function buildHotelCafeteria(maxAnisotropy: number): CafeteriaHandles {
  const cafeGroup = new THREE.Group();
  cafeGroup.name = 'the-copper-room';

  const wallMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.76 });
  const accentWall = new THREE.MeshStandardMaterial({ color: GREEN, roughness: 0.68 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: WALNUT, roughness: 0.46 });
  const brassMat = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.24, metalness: 0.86 });
  const steelMat = new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.32, metalness: 0.72 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.22, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.42 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9eef5,
    roughness: 0.06,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff2d2,
    emissive: 0xffcf82,
    emissiveIntensity: 1.25,
    roughness: 0.4,
  });
  const tileMat = new THREE.MeshStandardMaterial({ map: tileTexture(maxAnisotropy), roughness: 0.36 });
  const fabricGreen = new THREE.MeshStandardMaterial({ color: 0x35604f, roughness: 0.86 });
  const fabricTan = new THREE.MeshStandardMaterial({ color: 0xa98a63, roughness: 0.88 });

  // ── Floor, slab, ground raycast ──────────────────────────────────────────
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshStandardMaterial({ map: terrazzoTexture(maxAnisotropy), roughness: 0.34, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  cafeGroup.add(floor);

  add(
    cafeGroup,
    box(HALF_X * 2 + 0.8, 0.4, HALF_Z * 2 + 0.8, new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.82 })),
    0,
    -0.21,
    0
  );

  // Inlaid runner from the doors to the counter.
  add(
    cafeGroup,
    box(2.6, 0.02, 14.6, new THREE.MeshStandardMaterial({ color: 0x7a262c, roughness: 0.9 })),
    0,
    0.012,
    1.6
  );

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  cafeGroup.add(groundRaycastPlane);

  // ── Shell ────────────────────────────────────────────────────────────────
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
  ) => cutWalls[side].push(add(cafeGroup, mesh, x, y, z, rx, ry));

  // North wall: split around the kitchen pass window (x 6.4..10.6).
  for (const [x0, x1] of [
    [-HALF_X, 6.4],
    [10.6, HALF_X],
  ] as const) {
    cutAdd('north', cast(box(x1 - x0, WALL_H, WALL_T, wallMat)), (x0 + x1) / 2, WALL_H / 2, -HALF_Z);
  }
  cutAdd('north', cast(box(4.2, 0.95, WALL_T, wallMat)), 8.5, 0.475, -HALF_Z);
  cutAdd('north', cast(box(4.2, WALL_H - 2.35, WALL_T, wallMat)), 8.5, 2.35 + (WALL_H - 2.35) / 2, -HALF_Z);
  // Kitchen tag wall behind the pass.
  cutAdd('north', box(5.0, 2.4, 0.06, tileMat), 8.5, 1.5, -HALF_Z + 0.16);

  // West wall with a banquette alcove accent.
  cutAdd('west', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), -HALF_X, WALL_H / 2, 0);
  cutAdd('west', box(0.05, 2.1, 10.4, accentWall), -HALF_X + 0.17, 1.5, 0.9);

  // East wall with tall windows.
  cutAdd('east', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), HALF_X, WALL_H / 2, 0);
  for (const z of [-5.2, -1.2, 2.8, 6.4]) {
    cutAdd('east', new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.2), glassMat), HALF_X - 0.16, 2.3, z, 0, -Math.PI / 2);
    cutAdd('east', box(2.6, 0.1, 0.08, darkMat), HALF_X - 0.2, 1.18, z);
    cutAdd('east', box(2.6, 0.1, 0.08, darkMat), HALF_X - 0.2, 3.42, z);
    cutAdd('east', box(0.06, 2.3, 0.1, darkMat), HALF_X - 0.2, 2.3, z - 1.2);
    cutAdd('east', box(0.06, 2.3, 0.1, darkMat), HALF_X - 0.2, 2.3, z + 1.2);
  }

  // South wall around the glazed entrance.
  for (const [x0, x1] of [
    [-HALF_X, -ENTRY_HALF],
    [ENTRY_HALF, HALF_X],
  ] as const) {
    cutAdd('south', cast(box(x1 - x0, WALL_H, WALL_T, wallMat)), (x0 + x1) / 2, WALL_H / 2, HALF_Z);
    // Storefront glazing either side of the doors.
    cutAdd('south', new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.6, 2.4), glassMat), (x0 + x1) / 2, 2.25, HALF_Z - 0.15);
    cutAdd('south', box(x1 - x0 - 0.6, 0.12, 0.1, darkMat), (x0 + x1) / 2, 1.0, HALF_Z - 0.15);
  }
  cutAdd('south', cast(box(ENTRY_HALF * 2 + 0.5, WALL_H - 3.05, WALL_T, wallMat)), 0, 3.05 + (WALL_H - 3.05) / 2, HALF_Z);
  // Deep entry jamb.
  for (const sx of [-1, 1]) {
    cutAdd('south', cast(box(0.16, 3.05, 0.5, walnutMat)), sx * (ENTRY_HALF + 0.08), 1.525, HALF_Z - 0.12);
  }

  // Entrance doors, two glass leaves hinged at the jambs.
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-ENTRY_HALF, 0, HALF_Z - 0.12);
  add(leftDoorPivot, box(ENTRY_HALF, 2.92, 0.06, glassMat), ENTRY_HALF / 2, 1.47, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), ENTRY_HALF / 2, 2.95, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), ENTRY_HALF / 2, 0.06, 0);
  add(leftDoorPivot, box(0.05, 0.55, 0.09, brassMat), ENTRY_HALF - 0.12, 1.1, 0.09);
  cafeGroup.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(ENTRY_HALF, 0, HALF_Z - 0.12);
  add(rightDoorPivot, box(ENTRY_HALF, 2.92, 0.06, glassMat), -ENTRY_HALF / 2, 1.47, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), -ENTRY_HALF / 2, 2.95, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), -ENTRY_HALF / 2, 0.06, 0);
  add(rightDoorPivot, box(0.05, 0.55, 0.09, brassMat), -ENTRY_HALF + 0.12, 1.1, 0.09);
  cafeGroup.add(rightDoorPivot);

  // Entrance signage, inside and over the doors.
  const entranceSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.0),
    new THREE.MeshBasicMaterial({
      map: canvasSign('THE COPPER ROOM', 'CAFETERIA · ALL-DAY DINING', '#f7f3ea', '#16211d', '#d4af5a', maxAnisotropy),
      transparent: true,
    })
  );
  add(cafeGroup, entranceSign, 0, 3.5, HALF_Z - 0.42, 0, Math.PI);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.36),
    new THREE.MeshBasicMaterial({
      map: canvasSign('HOTEL LOBBY', 'EXIT', '#0e1512', '#f2ece0', '#2f5d4d', maxAnisotropy, 256),
      transparent: true,
    })
  );
  add(cafeGroup, exitSign, -2.6, 2.55, HALF_Z - 0.2, 0, Math.PI);

  // ── Ceiling ──────────────────────────────────────────────────────────────
  const cafeCeiling = box(
    HALF_X * 2 - 0.1,
    0.16,
    HALF_Z * 2 - 0.1,
    new THREE.MeshStandardMaterial({ color: 0xf2ebdd, roughness: 0.86 })
  );
  cafeCeiling.name = 'ceiling';
  add(cafeGroup, cafeCeiling, 0, WALL_H - 0.08, 0);
  // Recessed light strips.
  for (const z of [-4.4, -0.4, 3.6]) {
    add(cafeGroup, box(20.4, 0.05, 0.34, bulbMat), 0, WALL_H - 0.18, z);
  }
  // Crown moulding.
  for (const [w, d, x, z] of [
    [HALF_X * 2 - 0.1, 0.18, 0, -HALF_Z + 0.12],
    [HALF_X * 2 - 0.1, 0.18, 0, HALF_Z - 0.12],
    [0.18, HALF_Z * 2 - 0.1, -HALF_X + 0.12, 0],
    [0.18, HALF_Z * 2 - 0.1, HALF_X - 0.12, 0],
  ] as const) {
    add(cafeGroup, box(w, 0.22, d, brassMat), x, WALL_H - 0.3, z);
  }

  // ── Service counter (north) ──────────────────────────────────────────────
  const counter = new THREE.Group();
  counter.position.set(-0.5, 0, -6.2);
  // Cabinet base across the service line.
  add(counter, cast(box(15.6, 0.98, 0.92, walnutMat)), 0, 0.49, 0);
  add(counter, box(15.75, 0.09, 1.16, stoneMat), 0, 1.02, -0.06);
  // Brass kick and rail.
  add(counter, box(15.6, 0.1, 0.06, brassMat), 0, 0.06, 0.5);
  add(counter, box(15.4, 0.05, 0.05, brassMat), 0, 1.22, 0.52);
  // Tray rail on the customer side.
  add(counter, box(14.6, 0.04, 0.05, steelMat), 0, 0.72, 0.62);
  for (const x of [-6.9, -3.45, 0, 3.45, 6.9]) {
    add(counter, box(0.05, 0.24, 0.05, steelMat), x, 0.6, 0.62);
  }
  // Register and card terminal.
  add(counter, box(0.44, 0.16, 0.34, darkMat), 6.2, 1.14, 0.05);
  add(counter, box(0.36, 0.24, 0.04, new THREE.MeshStandardMaterial({ color: 0x2a6f9e, emissive: 0x1d5c86, emissiveIntensity: 0.7 })), 6.2, 1.34, 0.05);
  add(counter, box(0.14, 0.06, 0.22, darkMat), 6.8, 1.1, 0.1);
  // Pastry case and salad case.
  add(counter, box(2.5, 0.72, 0.78, glassMat), -4.4, 1.44, -0.02);
  add(counter, box(2.5, 0.06, 0.82, brassMat), -4.4, 1.82, -0.02);
  for (let i = 0; i < 8; i += 1) {
    add(
      counter,
      box(0.22, 0.1, 0.22, new THREE.MeshStandardMaterial({ color: i % 2 ? 0xd9b071 : 0xc98f54, roughness: 0.8 })),
      -5.5 + (i % 4) * 0.62,
      1.44 + Math.floor(i / 4) * 0.2,
      0.06
    );
  }
  add(counter, box(2.5, 0.72, 0.78, glassMat), 1.4, 1.44, -0.02);
  add(counter, box(2.5, 0.06, 0.82, brassMat), 1.4, 1.82, -0.02);
  for (let i = 0; i < 6; i += 1) {
    add(
      counter,
      box(0.42, 0.14, 0.32, new THREE.MeshStandardMaterial({ color: i % 2 ? 0x4d7a4a : 0x8fae5a, roughness: 0.82 })),
      0.55 + (i % 3) * 0.62,
      1.46,
      -0.02 + Math.floor(i / 3) * 0.24
    );
  }
  // Sneeze guard over the pass-through section.
  add(counter, box(8.2, 0.5, 0.03, glassMat), -0.7, 1.72, 0.5);
  for (const x of [-4.6, -1.2, 2.2, 5.6]) {
    add(counter, box(0.04, 0.5, 0.05, steelMat), x, 1.72, 0.5);
  }
  // Espresso machine.
  const espresso = new THREE.Group();
  espresso.position.set(-7.0, 0, 0);
  add(espresso, box(1.1, 0.62, 0.72, steelMat), 0, 1.38, 0);
  add(espresso, box(1.16, 0.1, 0.78, brassMat), 0, 1.72, 0);
  for (const gx of [-0.3, 0.3]) {
    add(espresso, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), darkMat), gx, 1.28, 0.32);
  }
  add(espresso, box(0.5, 0.06, 0.02, new THREE.MeshStandardMaterial({ color: 0x39ff14, emissive: 0x39ff14, emissiveIntensity: 0.7 })), 0, 1.5, 0.37);
  counter.add(espresso);
  // Back counter with warming lamps and stacked plates.
  add(counter, cast(box(15.2, 0.9, 0.7, walnutMat)), 0, 0.45, -1.35);
  add(counter, box(15.3, 0.07, 0.8, stoneMat), 0, 0.93, -1.35);
  for (const x of [-5.4, -1.8, 1.8, 5.4]) {
    add(counter, box(0.9, 0.06, 0.34, steelMat), x, 2.0, -1.35);
    for (const lx of [-0.35, 0.35]) {
      add(counter, box(0.04, 0.34, 0.04, steelMat), x + lx, 2.2, -1.35);
      add(counter, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10), bulbMat), x + lx, 1.87, -1.35);
    }
    for (let p = 0; p < 4; p += 1) {
      add(counter, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.035, 14), stoneMat), x, 1.0 + p * 0.05, -1.35);
    }
  }
  cafeGroup.add(counter);

  // Kitchen pass opening: sill, hood, warm light, ticket rail.
  const passSill = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 0.42), stoneMat);
  add(cafeGroup, passSill, 8.5, 1.0, -HALF_Z + 0.22);
  add(cafeGroup, box(4.5, 0.5, 0.7, steelMat), 8.5, WALL_H - 0.55, -HALF_Z + 0.4);
  add(cafeGroup, box(4.2, 0.22, 0.5, new THREE.MeshStandardMaterial({ color: 0x8f9498, roughness: 0.3, metalness: 0.8 })), 8.5, WALL_H - 0.86, -HALF_Z + 0.38);
  add(cafeGroup, box(3.4, 0.06, 0.1, bulbMat), 8.5, 2.16, -HALF_Z + 0.34);
  add(cafeGroup, box(4.0, 0.04, 0.04, steelMat), 8.5, 2.34, -HALF_Z + 0.42);
  for (let t = 0; t < 3; t += 1) {
    add(cafeGroup, box(0.12, 0.18, 0.01, new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.9 })), 7.4 + t * 0.5, 2.2, -HALF_Z + 0.42);
  }
  // Kitchen back shelving and a prep bench, seen through the pass.
  add(cafeGroup, box(4.4, 2.0, 0.5, steelMat), 8.5, 1.1, -HALF_Z + 0.5);
  for (let i = 0; i < 3; i += 1) {
    add(cafeGroup, box(4.2, 0.05, 0.56, steelMat), 8.5, 0.62 + i * 0.62, -HALF_Z + 0.6);
  }
  add(cafeGroup, box(1.1, 0.5, 0.5, steelMat), 7.3, 1.6, -HALF_Z + 0.72);

  // Menu boards above the counter.
  const boards = [
    {
      title: 'BREAKFAST',
      rows: [
        { name: 'Buttermilk pancakes', price: '6.50' },
        { name: 'Two-egg breakfast', price: '7.25' },
        { name: 'Steel-cut oats', price: '4.50' },
        { name: 'Croissant & preserves', price: '3.75' },
      ],
    },
    {
      title: 'LUNCH · DINNER',
      rows: [
        { name: 'Copper room burger', price: '11.00' },
        { name: 'Roast chicken plate', price: '12.50' },
        { name: 'Garden grain bowl', price: '9.75' },
        { name: 'Soup of the day', price: '5.25' },
      ],
    },
    {
      title: 'COFFEE · DRINKS',
      rows: [
        { name: 'Espresso', price: '2.75' },
        { name: 'Flat white', price: '3.75' },
        { name: 'Iced tea', price: '3.25' },
        { name: 'Sparkling water', price: '2.50' },
      ],
    },
  ];
  boards.forEach((board, index) => {
    const menu = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 1.45),
      new THREE.MeshBasicMaterial({ map: menuBoard(board.title, board.rows, maxAnisotropy), transparent: true })
    );
    add(cafeGroup, menu, -5.4 + index * 2.9, 2.85, -HALF_Z + 0.16);
    add(cafeGroup, box(2.45, 1.6, 0.06, darkMat), -5.4 + index * 2.9, 2.85, -HALF_Z + 0.12);
  });

  // ── Dining floor ─────────────────────────────────────────────────────────
  const seats: CafeteriaSeat[] = [];
  const blockers: { x: number; z: number; hw: number; hd: number }[] = [];

  const pushSeat = (spec: CafeSeatSpec) => {
    seats.push({
      id: spec.id,
      label: spec.label,
      seatPos: { x: spec.x, y: 0.46, z: spec.z },
      approachPos: { x: spec.approach.x, z: spec.approach.z },
      facingYaw: spec.facingYaw,
    });
  };

  const buildChair = (x: number, z: number, yaw: number, fabric: THREE.Material) => {
    const chair = new THREE.Group();
    chair.position.set(x, 0, z);
    chair.rotation.y = yaw;
    add(chair, box(0.5, 0.07, 0.5, fabric), 0, 0.45, 0);
    add(chair, box(0.5, 0.52, 0.07, fabric), 0, 0.72, 0.22);
    for (const sx of [-0.21, 0.21]) {
      for (const sz of [-0.21, 0.21]) {
        add(chair, box(0.05, 0.44, 0.05, walnutMat), sx, 0.22, sz);
      }
    }
    add(chair, box(0.55, 0.03, 0.06, brassMat), 0, 0.49, -0.25);
    cafeGroup.add(chair);
  };

  const buildRoundTable = (table: CafeTableSpec, index: number) => {
    const { x, z, id } = table;
    add(cafeGroup, cast(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 24), stoneMat)), x, 0.74, z);
    add(cafeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.72, 12), brassMat), x, 0.37, z);
    add(cafeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.04, 18), brassMat), x, 0.03, z);
    // Table dressing: menus, cutlery and a small vase.
    add(cafeGroup, box(0.3, 0.02, 0.22, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9 })), x - 0.24, 0.78, z + 0.1);
    add(cafeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 10), steelMat), x + 0.22, 0.85, z - 0.12);
    add(cafeGroup, new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: index % 2 ? 0xc76a7a : 0xe8c17a, roughness: 0.75 })), x + 0.22, 0.96, z - 0.12);
    blockers.push({ x, z, hw: 1.35, hd: 1.05 });

    for (const side of [-1, 1] as const) {
      const seatX = x + side * 1.05;
      buildChair(seatX, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, index % 2 ? fabricGreen : fabricTan);
      pushSeat({
        id: `${id}_${side > 0 ? 'e' : 'w'}`,
        label: 'Cafeteria Table',
        x: seatX,
        z,
        facingYaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
        approach: { x: seatX + side * 0.62, z },
      });
    }
  };

  const buildRectTable = (table: CafeTableSpec, index: number) => {
    const { x, z, id } = table;
    add(cafeGroup, cast(box(2.4, 0.07, 1.1, stoneMat)), x, 0.74, z);
    for (const sx of [-1.0, 1.0]) {
      for (const sz of [-0.4, 0.4]) {
        add(cafeGroup, box(0.07, 0.7, 0.07, walnutMat), x + sx, 0.35, z + sz);
      }
    }
    add(cafeGroup, box(1.9, 0.05, 0.06, brassMat), x, 0.7, z);
    // Two place settings.
    for (const sz of [-1, 1] as const) {
      add(cafeGroup, box(0.32, 0.02, 0.24, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9 })), x - 0.55, 0.78, z + sz * 0.26);
      add(cafeGroup, box(0.32, 0.02, 0.24, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9 })), x + 0.55, 0.78, z + sz * 0.26);
    }
    add(cafeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.18, 10), steelMat), x, 0.87, z);
    blockers.push({ x, z, hw: 1.35, hd: 1.05 });

    for (const sz of [-1, 1] as const) {
      for (const sx of [-0.62, 0.62]) {
        const seatZ = z + sz * 1.0;
        buildChair(x + sx, seatZ, sz > 0 ? Math.PI : 0, index % 2 ? fabricTan : fabricGreen);
        pushSeat({
          id: `${id}_${sz > 0 ? 's' : 'n'}${sx > 0 ? 'e' : 'w'}`,
          label: 'Cafeteria Table',
          x: x + sx,
          z: seatZ,
          facingYaw: sz > 0 ? Math.PI : 0,
          approach: { x: x + sx, z: seatZ + sz * 0.62 },
        });
      }
    }
  };

  TABLES.forEach((table, index) => {
    if (table.kind === 'round') buildRoundTable(table, index);
    else buildRectTable(table, index);
  });

  // ── Banquette along the west wall ────────────────────────────────────────
  const banquette = new THREE.Group();
  add(banquette, cast(box(0.72, 0.42, 9.4, fabricGreen)), -11.34, 0.21, 0.9);
  add(banquette, cast(box(0.3, 0.82, 9.4, fabricGreen)), -11.62, 0.82, 0.9);
  add(banquette, box(0.76, 0.07, 9.5, walnutMat), -11.34, 0.44, 0.9);
  for (let i = 0; i < 6; i += 1) {
    add(banquette, box(0.3, 0.34, 0.5, fabricTan), -11.48, 0.7, -3.0 + i * 1.5);
  }
  for (const z of BANQUETTE_Z) {
    add(banquette, cast(box(1.15, 0.07, 1.05, stoneMat)), -10.15, 0.74, z);
    add(banquette, box(0.08, 0.7, 0.08, brassMat), -10.6, 0.35, z);
    add(banquette, box(0.08, 0.7, 0.08, brassMat), -9.7, 0.35, z);
    blockers.push({ x: -10.15, z, hw: 0.62, hd: 0.58 });
  }
  blockers.push({ x: -11.34, z: 0.9, hw: 0.5, hd: 4.8 });
  cafeGroup.add(banquette);

  BANQUETTE_Z.forEach((z, index) => {
    pushSeat({
      id: `cafe_banquette_${index + 1}`,
      label: 'Banquette Seat',
      x: -11.1,
      z,
      facingYaw: Math.PI / 2,
      approach: { x: -9.1, z },
    });
  });

  // ── Condiments, water, waste, plants, art, lights ────────────────────────
  const condiment = new THREE.Group();
  condiment.position.set(9.6, 0, 6.6);
  add(condiment, cast(box(1.5, 0.9, 0.66, walnutMat)), 0, 0.45, 0);
  add(condiment, box(1.6, 0.07, 0.74, stoneMat), 0, 0.93, 0);
  for (const [cx, label] of [
    [-0.45, 0.22],
    [0, 0.3],
    [0.45, 0.18],
  ] as const) {
    add(condiment, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, label, 12), glassMat), cx, 0.98 + label / 2, 0.1);
    add(condiment, box(0.1, 0.04, 0.1, steelMat), cx, 0.96, 0.1);
  }
  add(condiment, new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.3, 14), steelMat), 0, 1.1, -0.2);
  cafeGroup.add(condiment);
  blockers.push({ x: 9.6, z: 6.6, hw: 0.85, hd: 0.42 });

  // Water station near the east windows.
  const water = new THREE.Group();
  water.position.set(10.4, 0, 0.4);
  add(water, box(0.56, 1.1, 0.5, darkMat), 0, 0.55, 0);
  add(water, box(0.4, 0.3, 0.34, new THREE.MeshStandardMaterial({ color: 0x9fd0e4, roughness: 0.2, transparent: true, opacity: 0.7 })), 0, 1.3, 0);
  add(water, box(0.12, 0.18, 0.06, steelMat), 0, 1.0, -0.26);
  cafeGroup.add(water);
  blockers.push({ x: 10.4, z: 0.4, hw: 0.46, hd: 0.44 });

  // Waste and recycling beside the doors.
  for (const [x, color] of [
    [-9.7, 0x3f4a44],
    [-8.9, 0x2f5d4d],
  ] as const) {
    const bin = new THREE.Group();
    bin.position.set(x, 0, 7.6);
    add(bin, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.86, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.7 })), 0, 0.43, 0);
    add(bin, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 16), brassMat), 0, 0.88, 0);
    cafeGroup.add(bin);
    blockers.push({ x, z: 7.6, hw: 0.38, hd: 0.38 });
  }

  const potMat = new THREE.MeshStandardMaterial({ color: 0x8d7350, roughness: 0.8 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f6e50, roughness: 0.82 });
  for (const [x, z] of [
    [-11.2, -7.6],
    [11.2, -7.6],
    [-11.2, 7.9],
    [8.0, 7.9],
    [11.2, 7.9],
  ] as const) {
    add(cafeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.55, 14), potMat), x, 0.27, z);
    add(cafeGroup, new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 1), leafMat), x, 0.95, z);
    add(cafeGroup, new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), leafMat), x + 0.16, 1.2, z - 0.1);
    blockers.push({ x, z, hw: 0.4, hd: 0.4 });
  }

  // Framed art along the east wall (between the windows) and above the banquette.
  const artColors = [0x6b4f63, 0x3f5e6b, 0x8d6b45, 0x5b6b4a];
  for (let i = 0; i < 3; i += 1) {
    add(cafeGroup, box(0.07, 1.0, 0.78, darkMat), HALF_X - 0.19, 2.45, 4.6 + i * 1.35);
    add(
      cafeGroup,
      new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.9), new THREE.MeshStandardMaterial({ color: artColors[i % artColors.length], roughness: 0.86 })),
      HALF_X - 0.15,
      2.45,
      4.6 + i * 1.35,
      0,
      -Math.PI / 2
    );
  }
  for (let i = 0; i < 2; i += 1) {
    add(cafeGroup, box(0.07, 1.05, 0.85, darkMat), -HALF_X + 0.2, 2.6, -3.4 + i * 1.6);
    add(
      cafeGroup,
      new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.95), new THREE.MeshStandardMaterial({ color: artColors[(i + 2) % artColors.length], roughness: 0.86 })),
      -HALF_X + 0.24,
      2.6,
      -3.4 + i * 1.6,
      0,
      Math.PI / 2
    );
  }

  // Pendant lights over every table, track spots near the counter.
  for (const table of TABLES) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 6), brassMat);
    add(cafeGroup, stem, table.x, WALL_H - 0.55, table.z);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 0.28, 18, 1, true), brassMat);
    add(cafeGroup, shade, table.x, WALL_H - 1.15, table.z);
    add(cafeGroup, new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), bulbMat), table.x, WALL_H - 1.22, table.z);
  }
  for (const x of [-6.0, -2.0, 2.0, 6.0]) {
    add(cafeGroup, box(0.07, 0.07, 1.4, darkMat), x, WALL_H - 0.22, -7.6);
    for (const dz of [-0.4, 0.4]) {
      add(cafeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.12, 10), bulbMat), x, WALL_H - 0.32, -7.6 + dz);
    }
  }
  // Sconces by the entrance.
  for (const sx of [-3.2, 3.2]) {
    add(cafeGroup, box(0.1, 0.36, 0.06, brassMat), sx, 2.4, HALF_Z - 0.18);
    add(cafeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.28, 10), bulbMat), sx, 2.56, HALF_Z - 0.24);
  }

  // ── Collision ────────────────────────────────────────────────────────────
  // Blockers already cover tables, banquette, condiments, water and plants.
  // Counter and kitchen line:
  blockers.push({ x: -0.5, z: -6.2, hw: 8.0, hd: 0.75 });
  blockers.push({ x: -0.5, z: -7.55, hw: 7.9, hd: 0.45 });
  blockers.push({ x: 8.5, z: -8.2, hw: 2.2, hd: 0.7 });

  function isWalkable(x: number, z: number, radius = 0.28) {
    // The doorway strip stays walkable so the player can step out to the lobby.
    if (Math.abs(x) < ENTRY_HALF + 0.15 && z >= HALF_Z - 0.75 && z <= HALF_Z + 0.35) return true;
    if (
      x < -HALF_X + WALL_T + 0.45 + radius ||
      x > HALF_X - WALL_T - 0.45 - radius ||
      z < -HALF_Z + WALL_T + 0.45 + radius ||
      z > HALF_Z - WALL_T - 0.45 - radius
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

  function updateCafe(_elapsed: number, delta: number, px: number, pz: number) {
    const near = Math.hypot(px, pz - HALF_Z) < 2.9;
    const angle = near ? 1.22 : 0;
    const k = 1 - Math.exp(-9 * delta);
    leftDoorPivot.rotation.y = THREE.MathUtils.lerp(leftDoorPivot.rotation.y, angle, k);
    rightDoorPivot.rotation.y = THREE.MathUtils.lerp(rightDoorPivot.rotation.y, -angle, k);
  }

  return {
    cafeGroup,
    groundRaycastPlane,
    entrancePos: { x: 0, z: 7.8 },
    counterPos: { x: 0, z: -4.9 },
    kitchenPos: { x: 8.5, z: -4.9 },
    seats,
    updateCafe,
    isWalkable,
    setWallCutaway: (cut: { north: boolean; south: boolean; east: boolean; west: boolean }) => {
      for (const side of ['north', 'south', 'east', 'west'] as const) {
        for (const mesh of cutWalls[side]) mesh.visible = !cut[side];
      }
    },
  };
}
