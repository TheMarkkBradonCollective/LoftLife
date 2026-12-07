import * as THREE from 'three';
import type { AmenityAnchor, AmenityInterior, AmenitySeat } from './amenityInterior';

/**
 * The Falls Food Court — the casino resort's shared dining hall.
 *
 * Five independent restaurant counters (pizza, burgers, wok, deli, sweets)
 * trade around one 28 m × 22 m seating floor: heaped trays, booths, communal
 * tables, a window high-top and a self-serve drinks station. The room only
 * supplies geometry, seats, anchors and walkability; the renderer owns exit
 * transitions, prompts and the avatar.
 */

const HALF_X = 14;
const HALF_Z = 11;
const WALL_H = 4.6;
const WALL_T = 0.24;
const ENTRY_HALF = 1.45;

const CREAM = 0xf1eadc;
const WALNUT = 0x4b3120;
const BRASS = 0xd4af5a;
const STEEL = 0xb8bcc0;
const JADE = 0x2f5d4d;
const TERRACOTTA = 0xb4583f;
const CHARCOAL = 0x23272b;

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
  ctx.fillText(label, width / 2, 58);
  ctx.fillStyle = accent;
  ctx.font = '600 20px sans-serif';
  ctx.fillText(sub, width / 2, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function menuBoard(
  title: string,
  rows: { name: string; price: string }[],
  accent: string,
  anisotropy: number
) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#16211d';
  ctx.fillRect(0, 0, 512, 288);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 272);
  ctx.fillStyle = '#f3ecd9';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 52);
  ctx.strokeStyle = 'rgba(243,236,217,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(36, 70);
  ctx.lineTo(476, 70);
  ctx.stroke();
  ctx.font = '600 23px sans-serif';
  rows.forEach((row, index) => {
    const y = 108 + index * 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#efe8dc';
    ctx.fillText(row.name, 40, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.fillText(row.price, 472, y);
  });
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
  ctx.fillStyle = '#e9e2d4';
  ctx.fillRect(0, 0, 256, 256);
  const chips = ['#cdbfa6', '#b9a789', '#9aa78f', '#dcc9a6', '#ac8f74', '#d5d9cf'];
  for (let i = 0; i < 160; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 131) % 256;
    const r = 2 + (i % 4);
    ctx.fillStyle = chips[i % chips.length];
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.4, r, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(110,96,78,0.28)';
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
  texture.repeat.set(9, 7);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function tileWallTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(120,108,90,0.32)';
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
  texture.repeat.set(8, 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

interface StallSpec {
  id: string;
  title: string;
  sub: string;
  accent: string;
  accentHex: number;
  x: number;
  z: number;
  /** Width along local x. */
  width: number;
  /** Depth along local z (customer side is +z). */
  depth: number;
  rotY: number;
  menu: { name: string; price: string }[];
}

interface Blocker {
  x: number;
  z: number;
  hw: number;
  hd: number;
}

interface SeatSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  facingYaw: number;
  approach: { x: number; z: number };
  height: number;
}

const STALLS: StallSpec[] = [
  {
    id: 'pizza',
    title: 'FALLS PIZZA CO.',
    sub: 'SLICE · WHOLE PIE · GARLIC KNOTS',
    accent: '#e2703a',
    accentHex: TERRACOTTA,
    x: -7.6,
    z: -9.2,
    width: 8.4,
    depth: 1.1,
    rotY: 0,
    menu: [
      { name: 'Niagara slice', price: '4.25' },
      { name: 'Whole 16" pie', price: '19.00' },
      { name: 'Garlic knots (6)', price: '5.50' },
      { name: 'Caesar side salad', price: '4.75' },
    ],
  },
  {
    id: 'burgers',
    title: "BIG NICK'S BURGERS",
    sub: 'GRILL · FRIES · SHAKES',
    accent: '#d49a45',
    accentHex: 0xc9893c,
    x: 7.6,
    z: -9.2,
    width: 8.4,
    depth: 1.1,
    rotY: 0,
    menu: [
      { name: 'Double smash burger', price: '9.75' },
      { name: 'Crispy chicken sandwich', price: '8.50' },
      { name: 'Falls fries', price: '3.75' },
      { name: 'Vanilla shake', price: '4.50' },
    ],
  },
  {
    id: 'wok',
    title: 'WOK & ROLL',
    sub: 'NOODLES · RICE · STIR FRY',
    accent: '#59b58c',
    accentHex: JADE,
    x: -12.35,
    z: -2.2,
    width: 5.4,
    depth: 1.05,
    rotY: Math.PI / 2,
    menu: [
      { name: 'Chicken chow mein', price: '10.25' },
      { name: 'Beef & broccoli', price: '11.50' },
      { name: 'Veggie fried rice', price: '8.75' },
      { name: 'Spring rolls (4)', price: '4.25' },
    ],
  },
  {
    id: 'deli',
    title: 'DELI ON THIRD',
    sub: 'SANDWICHES · SOUP · SALAD',
    accent: '#d8b45c',
    accentHex: 0xb99a3f,
    x: 12.35,
    z: -2.2,
    width: 5.4,
    depth: 1.05,
    rotY: -Math.PI / 2,
    menu: [
      { name: 'Montreal smoked meat', price: '10.50' },
      { name: 'Turkey club', price: '8.95' },
      { name: 'Soup of the day', price: '5.25' },
      { name: 'Chopped salad', price: '7.50' },
    ],
  },
  {
    id: 'sweets',
    title: 'SWEET NIAGARA',
    sub: 'PASTRY · ICE CREAM · COFFEE',
    accent: '#d98aa4',
    accentHex: 0xb85f7d,
    x: 9.6,
    z: 5.6,
    width: 5.2,
    depth: 1.05,
    rotY: Math.PI,
    menu: [
      { name: 'Butter tart', price: '3.50' },
      { name: 'Soft-serve cone', price: '4.00' },
      { name: 'Maple doughnut', price: '2.75' },
      { name: 'Flat white', price: '3.75' },
    ],
  },
];

export function buildFoodCourt(maxAnisotropy: number): AmenityInterior {
  const group = new THREE.Group();
  group.name = 'the-falls-food-court';

  const wallMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.78 });
  const accentWall = new THREE.MeshStandardMaterial({ color: JADE, roughness: 0.7 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: WALNUT, roughness: 0.46 });
  const brassMat = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.24, metalness: 0.86 });
  const steelMat = new THREE.MeshStandardMaterial({ color: STEEL, roughness: 0.32, metalness: 0.72 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xefe8dc, roughness: 0.22, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: CHARCOAL, roughness: 0.44 });
  const tileMat = new THREE.MeshStandardMaterial({
    map: tileWallTexture(maxAnisotropy),
    roughness: 0.36,
  });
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
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffe7b8,
    emissive: 0xffc477,
    emissiveIntensity: 0.85,
    roughness: 0.5,
  });
  const fabricGreen = new THREE.MeshStandardMaterial({ color: 0x35604f, roughness: 0.86 });
  const fabricTan = new THREE.MeshStandardMaterial({ color: 0xa98a63, roughness: 0.88 });
  const fabricRed = new THREE.MeshStandardMaterial({ color: 0x8d4638, roughness: 0.88 });

  // ── Floor, slab and the ground raycast plane ─────────────────────────────
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshStandardMaterial({ map: floorTexture(maxAnisotropy), roughness: 0.36, metalness: 0.04 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  add(
    group,
    box(
      HALF_X * 2 + 0.8,
      0.4,
      HALF_Z * 2 + 0.8,
      new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.82 })
    ),
    0,
    -0.21,
    0
  );

  // Inlaid aisle from the doors to the north counters.
  add(
    group,
    box(2.9, 0.02, 17.4, new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.9 })),
    0,
    0.012,
    1.4
  );

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  group.add(groundRaycastPlane);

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
  ) => cutWalls[side].push(add(group, mesh, x, y, z, rx, ry));

  // North wall: tiled service backdrop behind the two north counters.
  cutAdd('north', cast(box(HALF_X * 2, WALL_H, WALL_T, wallMat)), 0, WALL_H / 2, -HALF_Z);
  cutAdd('north', box(9.2, 2.5, 0.06, tileMat), -7.6, 1.55, -HALF_Z + 0.17);
  cutAdd('north', box(9.2, 2.5, 0.06, tileMat), 7.6, 1.55, -HALF_Z + 0.17);
  cutAdd('north', box(2.2, 2.5, 0.06, tileMat), 0, 1.55, -HALF_Z + 0.17);

  // West wall: window run beside the high-top counter.
  cutAdd('west', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), -HALF_X, WALL_H / 2, 0);
  cutAdd('west', box(0.06, 2.1, 5.6, accentWall), -HALF_X + 0.17, 1.6, -2.2);
  for (const z of [3.5, 5.6, 7.7]) {
    cutAdd(
      'west',
      new THREE.Mesh(new THREE.PlaneGeometry(1.9, 2.1), glassMat),
      -HALF_X + 0.16,
      2.5,
      z,
      0,
      Math.PI / 2
    );
    cutAdd('west', box(0.1, 2.3, 0.1, darkMat), -HALF_X + 0.2, 2.5, z - 1.05);
    cutAdd('west', box(0.1, 2.3, 0.1, darkMat), -HALF_X + 0.2, 2.5, z + 1.05);
    cutAdd('west', box(0.12, 0.1, 2.2, darkMat), -HALF_X + 0.2, 1.45, z);
    cutAdd('west', box(0.12, 0.1, 2.2, darkMat), -HALF_X + 0.2, 3.55, z);
  }

  // East wall: two tall windows over the deli, plus the corner service door.
  cutAdd('east', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), HALF_X, WALL_H / 2, 0);
  for (const z of [-8.0, 2.6]) {
    cutAdd(
      'east',
      new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), glassMat),
      HALF_X - 0.16,
      2.55,
      z,
      0,
      -Math.PI / 2
    );
    cutAdd('east', box(2.6, 0.1, 0.1, darkMat), HALF_X - 0.2, 1.35, z);
    cutAdd('east', box(2.6, 0.1, 0.1, darkMat), HALF_X - 0.2, 3.75, z);
    cutAdd('east', box(0.1, 2.5, 0.1, darkMat), HALF_X - 0.2, 2.55, z - 1.3);
    cutAdd('east', box(0.1, 2.5, 0.1, darkMat), HALF_X - 0.2, 2.55, z + 1.3);
  }
  cutAdd('east', box(0.06, 2.3, 0.06, darkMat), HALF_X - 0.18, 1.15, 9.4);
  cutAdd('east', box(0.06, 1.2, 1.0, new THREE.MeshStandardMaterial({ color: 0x3c4a44, roughness: 0.7 })), HALF_X - 0.18, 1.15, 9.4);

  // South wall around the glazed entrance.
  for (const [x0, x1] of [
    [-HALF_X, -ENTRY_HALF],
    [ENTRY_HALF, HALF_X],
  ] as const) {
    cutAdd('south', cast(box(x1 - x0, WALL_H, WALL_T, wallMat)), (x0 + x1) / 2, WALL_H / 2, HALF_Z);
    cutAdd(
      'south',
      new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 - 0.7, 2.3), glassMat),
      (x0 + x1) / 2,
      2.3,
      HALF_Z - 0.15
    );
    cutAdd('south', box(x1 - x0 - 0.7, 0.1, 0.1, darkMat), (x0 + x1) / 2, 1.05, HALF_Z - 0.15);
  }
  cutAdd('south', cast(box(ENTRY_HALF * 2 + 0.5, WALL_H - 3.0, WALL_T, wallMat)), 0, 3.0 + (WALL_H - 3.0) / 2, HALF_Z);
  for (const sx of [-1, 1]) {
    cutAdd('south', cast(box(0.16, 3.0, 0.5, walnutMat)), sx * (ENTRY_HALF + 0.08), 1.5, HALF_Z - 0.12);
  }

  // Entrance doors, two glazed leaves hinged at the jambs.
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(-ENTRY_HALF, 0, HALF_Z - 0.12);
  add(leftDoorPivot, box(ENTRY_HALF, 2.88, 0.06, glassMat), ENTRY_HALF / 2, 1.45, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.09, 0.1, brassMat), ENTRY_HALF / 2, 2.9, 0);
  add(leftDoorPivot, box(ENTRY_HALF, 0.09, 0.1, brassMat), ENTRY_HALF / 2, 0.06, 0);
  add(leftDoorPivot, box(0.05, 0.55, 0.09, brassMat), ENTRY_HALF - 0.12, 1.1, 0.09);
  group.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(ENTRY_HALF, 0, HALF_Z - 0.12);
  add(rightDoorPivot, box(ENTRY_HALF, 2.88, 0.06, glassMat), -ENTRY_HALF / 2, 1.45, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.09, 0.1, brassMat), -ENTRY_HALF / 2, 2.9, 0);
  add(rightDoorPivot, box(ENTRY_HALF, 0.09, 0.1, brassMat), -ENTRY_HALF / 2, 0.06, 0);
  add(rightDoorPivot, box(0.05, 0.55, 0.09, brassMat), -ENTRY_HALF + 0.12, 1.1, 0.09);
  group.add(rightDoorPivot);

  // Signage: main fascia, exit sign, seating notice.
  const entranceSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.4, 1.18),
    new THREE.MeshBasicMaterial({
      map: canvasSign(
        'THE FALLS FOOD COURT',
        'FIVE RESTAURANTS · OPEN 10 – 23',
        '#f7f3ea',
        '#16211d',
        '#d4af5a',
        maxAnisotropy,
        1024
      ),
      transparent: true,
    })
  );
  add(group, entranceSign, 0, 3.55, HALF_Z - 0.42, 0, Math.PI);

  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.42),
    new THREE.MeshBasicMaterial({
      map: canvasSign('HOTEL LOBBY', 'EXIT', '#0e1512', '#f2ece0', '#2f5d4d', maxAnisotropy, 256),
      transparent: true,
    })
  );
  add(group, exitSign, -3.0, 2.5, HALF_Z - 0.2, 0, Math.PI);

  const seatingSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.62),
    new THREE.MeshBasicMaterial({
      map: canvasSign('SEATING', 'ALL WELCOME · NO TABLE SERVICE', '#f7f3ea', '#2f3b34', '#d4af5a', maxAnisotropy, 512),
      transparent: true,
    })
  );
  add(group, seatingSign, -9.6, 3.2, -HALF_Z + 0.2);

  // ── Ceiling ──────────────────────────────────────────────────────────────
  const ceiling = box(
    HALF_X * 2 - 0.1,
    0.16,
    HALF_Z * 2 - 0.1,
    new THREE.MeshStandardMaterial({ color: 0xf3ecdd, roughness: 0.88 })
  );
  ceiling.name = 'ceiling';
  add(group, ceiling, 0, WALL_H - 0.08, 0);
  for (const z of [-8.2, -4.4, -0.6, 3.2, 7.0]) {
    add(group, box(23.6, 0.05, 0.36, bulbMat), 0, WALL_H - 0.18, z);
  }
  for (const [w, d, x, z] of [
    [HALF_X * 2 - 0.1, 0.18, 0, -HALF_Z + 0.12],
    [HALF_X * 2 - 0.1, 0.18, 0, HALF_Z - 0.12],
    [0.18, HALF_Z * 2 - 0.1, -HALF_X + 0.12, 0],
    [0.18, HALF_Z * 2 - 0.1, HALF_X - 0.12, 0],
  ] as const) {
    add(group, box(w, 0.22, d, brassMat), x, WALL_H - 0.3, z);
  }

  // ── Seats, anchors and collision ─────────────────────────────────────────
  const seats: AmenitySeat[] = [];
  const anchors: AmenityAnchor[] = [];
  const blockers: Blocker[] = [];

  const pushSeat = (spec: SeatSpec) => {
    seats.push({
      id: spec.id,
      label: spec.label,
      seatPos: { x: spec.x, y: spec.height, z: spec.z },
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
    group.add(chair);
  };

  const buildStool = (x: number, z: number, yaw: number) => {
    const stool = new THREE.Group();
    stool.position.set(x, 0, z);
    stool.rotation.y = yaw;
    add(stool, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.07, 16), fabricRed), 0, 0.73, 0);
    add(stool, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.7, 10), brassMat), 0, 0.36, 0);
    add(stool, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.04, 16), brassMat), 0, 0.02, 0);
    add(stool, box(0.26, 0.03, 0.03, brassMat), 0, 0.24, 0.17);
    group.add(stool);
  };

  // ── Counter stalls ───────────────────────────────────────────────────────
  const buildStall = (spec: StallSpec) => {
    const stall = new THREE.Group();
    stall.position.set(spec.x, 0, spec.z);
    stall.rotation.y = spec.rotY;
    stall.name = `stall-${spec.id}`;
    group.add(stall);

    const halfW = spec.width / 2;
    const halfD = spec.depth / 2;
    const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentHex, roughness: 0.6 });

    // Cabinet, counter top, kick and brass rail.
    add(stall, cast(box(spec.width, 0.94, spec.depth, walnutMat)), 0, 0.47, 0);
    add(stall, box(spec.width + 0.1, 0.08, spec.depth + 0.18, stoneMat), 0, 0.98, 0.04);
    add(stall, box(spec.width, 0.09, 0.06, brassMat), 0, 0.05, halfD + 0.02);
    add(stall, box(spec.width, 0.05, 0.05, brassMat), 0, 1.14, halfD + 0.06);
    add(stall, box(spec.width, 0.34, 0.06, accentMat), 0, 0.72, halfD - 0.32);

    // Sneeze guard over the pass.
    add(stall, box(spec.width - 0.5, 0.48, 0.03, glassMat), 0, 1.52, halfD - 0.16);
    for (const gx of [-halfW + 0.35, 0, halfW - 0.35]) {
      add(stall, box(0.04, 0.5, 0.05, steelMat), gx, 1.52, halfD - 0.16);
    }

    // Fascia sign and menu board, facing the customer side.
    const fascia = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(spec.width - 0.4, 5.6), 0.82),
      new THREE.MeshBasicMaterial({
        map: canvasSign(spec.title, spec.sub, '#f7f3ea', '#16211d', spec.accent, maxAnisotropy, 768),
        transparent: true,
      })
    );
    add(stall, fascia, 0, 3.28, -halfD + 0.24);
    add(stall, box(Math.min(spec.width - 0.2, 5.9), 1.0, 0.08, darkMat), 0, 3.28, -halfD + 0.18);

    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(2.35, 1.32),
      new THREE.MeshBasicMaterial({
        map: menuBoard(spec.title, spec.menu, spec.accent, maxAnisotropy),
        transparent: true,
      })
    );
    add(stall, board, 0, 2.42, -halfD + 0.22);
    add(stall, box(2.5, 1.46, 0.06, darkMat), 0, 2.42, -halfD + 0.16);

    // Pendant lights over the service line.
    for (const lx of [-halfW * 0.55, halfW * 0.55]) {
      add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 6), brassMat), lx, WALL_H - 0.55, halfD - 0.3);
      add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.24, 16, 1, true), brassMat), lx, WALL_H - 1.08, halfD - 0.3);
      add(stall, new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bulbMat), lx, WALL_H - 1.14, halfD - 0.3);
    }

    const perStall = (fn: () => void) => fn();
    switch (spec.id) {
      case 'pizza': {
        perStall(() => {
          // Brick pizza oven with a warm mouth.
          add(stall, cast(box(2.5, 1.9, 1.1, new THREE.MeshStandardMaterial({ color: 0x8d5a44, roughness: 0.8 }))), -1.9, 0.95, -1.25);
          add(stall, box(1.3, 0.72, 0.22, new THREE.MeshStandardMaterial({ color: 0x211a16, roughness: 0.9 })), -1.9, 0.86, -0.68);
          add(stall, box(1.1, 0.5, 0.06, glowMat), -1.9, 0.84, -0.58);
          add(stall, box(2.7, 0.14, 1.2, steelMat), -1.9, 1.94, -1.25);
          add(stall, box(0.5, 0.9, 1.0, steelMat), 0.35, 0.45, -1.25);
          // Dough prep bench and flour bins.
          add(stall, cast(box(2.4, 0.86, 0.8, steelMat)), 2.4, 0.43, -1.2);
          for (const [bx, color] of [
            [-0.1, 0xf3ede0],
            [0.55, 0xe8dfc9],
          ] as const) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.36, 14), new THREE.MeshStandardMaterial({ color: 0xcfd3cb, roughness: 0.5 })), 2.1 + bx, 1.04, -1.2);
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.06, 14), new THREE.MeshStandardMaterial({ color, roughness: 0.9 })), 2.1 + bx, 1.17, -1.2);
          }
          // Glass slice case with three pies.
          add(stall, box(2.2, 0.56, 0.62, glassMat), -0.4, 1.27, 0.12);
          add(stall, box(2.24, 0.05, 0.66, brassMat), -0.4, 1.57, 0.12);
          for (let i = 0; i < 3; i += 1) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 18), new THREE.MeshStandardMaterial({ color: 0xd8a45a, roughness: 0.85 })), -1.1 + i * 0.62, 1.15, 0.12);
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 18), new THREE.MeshStandardMaterial({ color: 0xb8402c, roughness: 0.9 })), -1.1 + i * 0.62, 1.18, 0.12);
          }
          // Pizza peel leaning by the oven.
          add(stall, box(0.42, 1.2, 0.04, steelMat), -0.55, 0.72, -0.62, 0, 0, 0.14);
          add(stall, box(0.06, 0.5, 0.05, walnutMat), -0.62, 1.45, -0.62, 0, 0, 0.14);
          // Napkin and shaker caddy.
          add(stall, box(0.3, 0.16, 0.24, walnutMat), 2.6, 1.06, 0.3);
        });
        break;
      }
      case 'burgers': {
        perStall(() => {
          // Flat-top with a hood.
          add(stall, cast(box(3.2, 0.42, 1.05, steelMat)), -1.5, 0.95, -1.2);
          add(stall, box(3.0, 0.06, 0.9, new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.5, metalness: 0.4 })), -1.5, 1.18, -1.2);
          add(stall, box(3.4, 0.5, 1.15, steelMat), -1.5, WALL_H - 0.62, -1.25);
          add(stall, box(3.1, 0.08, 0.9, new THREE.MeshStandardMaterial({ color: 0x8f9498, roughness: 0.3, metalness: 0.8 })), -1.5, WALL_H - 0.9, -1.25);
          // Twin fryer baskets.
          add(stall, cast(box(1.3, 0.9, 0.85, steelMat)), 1.35, 0.45, -1.25);
          for (const fx of [-0.32, 0.32]) {
            add(stall, box(0.42, 0.34, 0.5, darkMat), 1.35 + fx, 0.86, -1.15);
            add(stall, box(0.05, 0.62, 0.05, steelMat), 1.35 + fx, 1.2, -0.92);
          }
          // Bun warmer and shake machine on the back line.
          add(stall, box(0.9, 0.62, 0.62, steelMat), 2.7, 1.3, -1.2);
          add(stall, box(0.92, 0.06, 0.64, brassMat), 2.7, 1.63, -1.2);
          add(stall, box(0.72, 0.9, 0.62, new THREE.MeshStandardMaterial({ color: 0xe4e7e6, roughness: 0.4 })), 3.45, 1.44, -1.2);
          for (const sx of [-0.18, 0.18]) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.2, 12), steelMat), 3.45 + sx, 1.9, -1.06);
          }
          // Counter dressing: wrapped burgers under the lamp.
          for (let i = 0; i < 3; i += 1) {
            add(stall, box(0.3, 0.14, 0.26, new THREE.MeshStandardMaterial({ color: 0xe8dcc2, roughness: 0.9 })), -0.4 + i * 0.55, 1.1, 0.12);
          }
          add(stall, box(0.3, 0.16, 0.24, walnutMat), 2.9, 1.06, 0.3);
        });
        break;
      }
      case 'wok': {
        perStall(() => {
          // Two-burner wok range with a deep hood.
          add(stall, cast(box(3.0, 0.9, 0.95, steelMat)), -0.9, 0.45, -1.15);
          for (const wx of [-1.5, -0.3]) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.22, 18), darkMat), wx, 0.98, -1.15);
            add(stall, new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 18), steelMat), wx, 1.09, -1.15, Math.PI / 2);
          }
          add(stall, box(3.4, 0.6, 1.1, steelMat), -0.9, WALL_H - 0.68, -1.2);
          add(stall, box(3.1, 0.08, 0.9, new THREE.MeshStandardMaterial({ color: 0x8f9498, roughness: 0.3, metalness: 0.8 })), -0.9, WALL_H - 1.0, -1.2);
          // Steam table with three trays.
          add(stall, cast(box(1.9, 0.8, 0.85, steelMat)), 1.65, 0.4, -1.15);
          for (let i = 0; i < 3; i += 1) {
            add(stall, box(0.52, 0.06, 0.62, steelMat), 1.05 + i * 0.6, 0.83, -1.15);
            add(stall, box(0.46, 0.08, 0.54, new THREE.MeshStandardMaterial({ color: [0xc98f54, 0x7fa05a, 0xd8c07a][i], roughness: 0.88 })), 1.05 + i * 0.6, 0.89, -1.15);
          }
          // Hanging ladles and a noodle bowl stack on the pass.
          for (const [hx, hy] of [
            [-1.8, 2.1],
            [-1.55, 2.1],
            [-1.3, 2.1],
          ] as const) {
            add(stall, box(0.03, 0.5, 0.03, steelMat), hx, hy, -1.2);
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.12, 10), steelMat), hx, hy - 0.3, -1.2);
          }
          for (let i = 0; i < 4; i += 1) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.06, 14), new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.6 })), 1.9, 1.06 + i * 0.07, 0.2);
          }
          add(stall, box(0.32, 0.14, 0.24, walnutMat), -0.4, 1.05, 0.28);
        });
        break;
      }
      case 'deli': {
        perStall(() => {
          // Meat slicer with a guarded blade.
          add(stall, cast(box(1.4, 0.72, 0.8, steelMat)), -1.4, 0.36, -1.1);
          add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 24), steelMat), -1.4, 0.92, -1.16, Math.PI / 2);
          add(stall, box(0.5, 0.42, 0.7, glassMat), -1.4, 1.0, -0.94);
          // Sandwich press and soup urn.
          add(stall, box(0.9, 0.5, 0.66, darkMat), 0.2, 0.72, -1.15);
          add(stall, box(0.86, 0.04, 0.6, new THREE.MeshStandardMaterial({ color: 0x9ea3a6, roughness: 0.4, metalness: 0.5 })), 0.2, 0.99, -1.15);
          add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.62, 18), steelMat), 1.6, 0.95, -1.15);
          add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), brassMat), 1.6, 1.31, -1.15);
          // Back shelves of bread and preserves.
          add(stall, box(3.4, 0.06, 0.4, walnutMat), 0.6, 1.75, -1.52);
          add(stall, box(3.4, 0.06, 0.4, walnutMat), 0.6, 2.15, -1.52);
          for (let i = 0; i < 6; i += 1) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 12), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xc99a63 : 0xa8794b, roughness: 0.9 })), -1.0 + i * 0.34, 1.85, -1.52);
          }
          // Chalkboard soup list and counter salad case.
          add(stall, box(1.1, 0.8, 0.04, new THREE.MeshStandardMaterial({ color: 0x22312b, roughness: 0.9 })), 2.55, 2.2, -1.55);
          add(stall, box(2.3, 0.5, 0.6, glassMat), 0.4, 1.24, 0.12);
          for (let i = 0; i < 3; i += 1) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.12, 14), new THREE.MeshStandardMaterial({ color: [0x6f9a56, 0xc7b45e, 0xb55e4a][i], roughness: 0.9 })), -0.4 + i * 0.6, 1.12, 0.12);
          }
          add(stall, box(0.34, 0.16, 0.24, walnutMat), 2.5, 1.06, 0.28);
        });
        break;
      }
      case 'sweets': {
        perStall(() => {
          // Two-tier pastry case.
          add(stall, box(2.6, 0.86, 0.72, glassMat), -1.0, 1.42, 0.08);
          add(stall, box(2.64, 0.05, 0.78, brassMat), -1.0, 1.87, 0.08);
          add(stall, box(2.5, 0.04, 0.66, glassMat), -1.0, 1.44, 0.08);
          for (let i = 0; i < 6; i += 1) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 14), new THREE.MeshStandardMaterial({ color: [0xd9a86a, 0xb8734a, 0xe8d3a2, 0xa8613f][i % 4], roughness: 0.9 })), -2.0 + i * 0.4, 1.32, 0.08);
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 14), new THREE.MeshStandardMaterial({ color: [0xc76a8a, 0xf0e2c4, 0xb58a5c][i % 3], roughness: 0.9 })), -2.0 + i * 0.4, 1.56, 0.08);
          }
          // Soft-serve machine with cones.
          add(stall, cast(box(1.1, 1.15, 0.72, new THREE.MeshStandardMaterial({ color: 0xe8e3d8, roughness: 0.42 }))), 1.35, 1.3, -1.2);
          for (const nx of [-0.22, 0.22]) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.16, 12), steelMat), 1.35 + nx, 0.84, -0.9);
            add(stall, new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 12), new THREE.MeshStandardMaterial({ color: 0xd8b071, roughness: 0.9 })), 1.35 + nx, 0.98, -0.72, Math.PI);
          }
          // Espresso bar.
          add(stall, cast(box(1.2, 0.62, 0.72, steelMat)), -2.4, 1.45, -1.2);
          add(stall, box(1.26, 0.1, 0.78, brassMat), -2.4, 1.8, -1.2);
          for (const gx of [-0.3, 0.3]) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), darkMat), -2.4 + gx, 1.36, -0.86);
          }
          add(stall, box(0.5, 0.06, 0.02, new THREE.MeshStandardMaterial({ color: 0x39ff14, emissive: 0x39ff14, emissiveIntensity: 0.7 })), -2.4, 1.6, -0.85);
          // Cup stack and a maple-doughnut tray.
          for (let i = 0; i < 4; i += 1) {
            add(stall, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0xf4efe3, roughness: 0.7 })), 2.35, 1.08 + i * 0.06, -0.3);
          }
          add(stall, box(0.8, 0.06, 0.5, walnutMat), 0.2, 1.04, 0.24);
          for (let i = 0; i < 4; i += 1) {
            add(stall, new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 8, 16), new THREE.MeshStandardMaterial({ color: 0xc99a63, roughness: 0.9 })), 0.0 + i * 0.18, 1.09, 0.24, Math.PI / 2);
          }
        });
        break;
      }
      default:
        break;
    }

    // Blockers: the counter itself and the equipment line behind it.
    const swap = Math.abs(Math.sin(spec.rotY)) > 0.5;
    const localBlocker = (localX: number, localZ: number, width: number, depth: number) => {
      const cx = spec.x + localX * Math.cos(spec.rotY) + localZ * Math.sin(spec.rotY);
      const cz = spec.z - localX * Math.sin(spec.rotY) + localZ * Math.cos(spec.rotY);
      blockers.push({
        x: cx,
        z: cz,
        hw: (swap ? depth : width) / 2 + 0.04,
        hd: (swap ? width : depth) / 2 + 0.04,
      });
    };
    localBlocker(0, 0, spec.width + 0.2, spec.depth + 0.2);
    // The sweets counter backs onto its own partition, so its service line is
    // shallower than the wall-mounted kitchens.
    localBlocker(0, -(halfD + 0.62), spec.width, spec.id === 'sweets' ? 0.55 : 1.1);

    // Customer-side anchor, one clear metre off the counter.
    const forward = halfD + 1.05;
    anchors.push({
      id: `order-${spec.id}`,
      label:
        spec.id === 'pizza'
          ? 'Order at Falls Pizza Co.'
          : spec.id === 'burgers'
            ? "Order at Big Nick's Burgers"
            : spec.id === 'wok'
              ? 'Order at Wok & Roll'
              : spec.id === 'deli'
                ? 'Order at Deli on Third'
                : 'Order at Sweet Niagara',
      hint:
        spec.id === 'pizza'
          ? 'Falls Pizza Co. · Slices out of the brick oven all day, whole pies in twenty minutes'
          : spec.id === 'burgers'
            ? "Big Nick's Burgers · Smashed to order on the flat-top, fries straight out of the fryer"
            : spec.id === 'wok'
              ? 'Wok & Roll · Noodles tossed in the wok, three steam trays rotating through the evening'
              : spec.id === 'deli'
                ? 'Deli on Third · Smoked meat carved to order, soup ladled from the urn'
                : 'Sweet Niagara · Butter tarts, soft-serve and a proper flat white',
      x: spec.x + Math.sin(spec.rotY) * forward,
      z: spec.z + Math.cos(spec.rotY) * forward,
      range: 2.6,
    });
  };

  STALLS.forEach(buildStall);

  // A back partition closes Sweet Niagara's service nook off from the seating.
  // It stops short of the booth so the east chair keeps a clear stand point.
  add(group, cast(box(4.4, 2.4, 0.14, new THREE.MeshStandardMaterial({ color: 0x2f3b34, roughness: 0.8 }))), 10.1, 1.2, 7.1);
  add(group, box(4.4, 0.12, 0.2, brassMat), 10.1, 2.44, 7.1);
  blockers.push({ x: 10.1, z: 7.1, hw: 2.2, hd: 0.2 });

  // ── Shared tables ────────────────────────────────────────────────────────
  const rectTables: { x: number; z: number; id: string }[] = [
    { x: -7.0, z: -4.6, id: 'food_rect1' },
    { x: 7.0, z: -4.6, id: 'food_rect2' },
    { x: -7.0, z: 1.2, id: 'food_rect3' },
    { x: 7.0, z: 1.2, id: 'food_rect4' },
  ];
  rectTables.forEach((table, index) => {
    const { x, z } = table;
    add(group, cast(box(2.4, 0.07, 1.1, stoneMat)), x, 0.74, z);
    for (const sx of [-1.0, 1.0]) {
      for (const sz of [-0.4, 0.4]) {
        add(group, box(0.07, 0.7, 0.07, walnutMat), x + sx, 0.35, z + sz);
      }
    }
    add(group, box(1.9, 0.05, 0.06, brassMat), x, 0.7, z);
    for (const sz of [-1, 1] as const) {
      add(group, box(0.32, 0.02, 0.24, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9 })), x - 0.55, 0.78, z + sz * 0.26);
      add(group, box(0.32, 0.02, 0.24, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9 })), x + 0.55, 0.78, z + sz * 0.26);
    }
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.18, 10), steelMat), x, 0.87, z);
    blockers.push({ x, z, hw: 1.35, hd: 1.05 });

    for (const sz of [-1, 1] as const) {
      for (const sx of [-0.62, 0.62]) {
        const seatZ = z + sz * 1.0;
        buildChair(x + sx, seatZ, sz > 0 ? Math.PI : 0, index % 2 ? fabricTan : fabricGreen);
        pushSeat({
          id: `${table.id}_${sz > 0 ? 's' : 'n'}${sx > 0 ? 'e' : 'w'}`,
          label: 'Food Court Table',
          x: x + sx,
          z: seatZ,
          facingYaw: sz > 0 ? Math.PI : 0,
          approach: { x: x + sx, z: seatZ + sz * 0.62 },
          height: 0.46,
        });
      }
    }
  });

  const roundTables: { x: number; z: number; id: string }[] = [
    { x: -2.6, z: -1.8, id: 'food_round1' },
    { x: 2.6, z: -1.8, id: 'food_round2' },
    { x: -2.6, z: 3.6, id: 'food_round3' },
    { x: 2.6, z: 3.6, id: 'food_round4' },
    { x: 9.8, z: 2.6, id: 'food_round5' },
    { x: -8.6, z: 5.6, id: 'food_round6' },
  ];
  roundTables.forEach((table, index) => {
    const { x, z } = table;
    add(group, cast(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 24), stoneMat)), x, 0.74, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.72, 12), brassMat), x, 0.37, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.04, 18), brassMat), x, 0.03, z);
    add(group, box(0.3, 0.02, 0.22, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9 })), x - 0.22, 0.78, z + 0.1);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 10), steelMat), x + 0.22, 0.85, z - 0.12);
    blockers.push({ x, z, hw: 1.15, hd: 1.0 });

    for (const side of [-1, 1] as const) {
      const seatX = x + side * 1.05;
      buildChair(seatX, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, index % 2 ? fabricGreen : fabricTan);
      pushSeat({
        id: `${table.id}_${side > 0 ? 'e' : 'w'}`,
        label: 'Food Court Table',
        x: seatX,
        z,
        facingYaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
        approach: { x: seatX + side * 0.62, z },
        height: 0.46,
      });
    }
  });

  // ── Booths along the south wall ──────────────────────────────────────────
  const booths = [-6.0, 6.0];
  booths.forEach((bx, index) => {
    const benchX = bx;
    add(group, cast(box(5.0, 0.42, 0.6, fabricRed)), benchX, 0.21, 10.3);
    add(group, cast(box(5.0, 0.72, 0.22, fabricRed)), benchX, 0.78, 10.55);
    add(group, box(5.1, 0.08, 0.66, walnutMat), benchX, 0.44, 10.3);
    for (let i = 0; i < 3; i += 1) {
      add(group, box(0.34, 0.3, 0.5, fabricTan), benchX - 1.6 + i * 1.6, 0.7, 10.5);
    }
    blockers.push({ x: benchX, z: 10.3, hw: 2.55, hd: 0.42 });

    add(group, cast(box(4.6, 0.07, 0.95, stoneMat)), bx, 0.74, 9.35);
    for (const sx of [-1.9, 1.9]) {
      add(group, box(0.07, 0.7, 0.07, walnutMat), bx + sx, 0.35, 9.35);
    }
    add(group, box(4.2, 0.05, 0.06, brassMat), bx, 0.7, 9.35);
    for (const sx of [-1.3, 0, 1.3]) {
      add(group, box(0.34, 0.02, 0.26, new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9 })), bx + sx, 0.78, 9.28);
    }
    blockers.push({ x: bx, z: 9.35, hw: 2.4, hd: 0.55 });

    // Three chairs face the table across from the upholstered bench. The bench
    // itself has no stand point: its table fills the floor in front of it and
    // the wall sits behind it, so a seat there could never be approached.
    for (const [sx, tag] of [
      [-1.35, 'w'],
      [0, 'c'],
      [1.35, 'e'],
    ] as const) {
      buildChair(bx + sx, 8.3, Math.PI, index === 0 ? fabricGreen : fabricTan);
      pushSeat({
        id: `food_booth${index + 1}_chair${tag}`,
        label: 'Booth Table',
        x: bx + sx,
        z: 8.3,
        facingYaw: Math.PI,
        approach: { x: bx + sx, z: 7.55 },
        height: 0.46,
      });
    }
  });

  // ── Window high-top along the west wall ──────────────────────────────────
  add(group, cast(box(0.5, 0.08, 5.2, stoneMat)), -13.05, 1.02, 5.6);
  add(group, box(0.4, 0.98, 4.9, walnutMat), -13.1, 0.51, 5.6);
  add(group, box(0.06, 0.08, 5.0, brassMat), -12.78, 1.08, 5.6);
  blockers.push({ x: -13.05, z: 5.6, hw: 0.35, hd: 2.7 });
  for (let i = 0; i < 4; i += 1) {
    const z = 3.8 + i * 1.2;
    buildStool(-11.95, z, -Math.PI / 2);
    pushSeat({
      id: `food_hightop_${i + 1}`,
      label: 'Window High-Top',
      x: -11.95,
      z,
      facingYaw: -Math.PI / 2,
      approach: { x: -11.1, z },
      height: 0.74,
    });
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 10), steelMat), -12.3, 1.11, z);
  }

  // ── Self-serve drinks, condiments, tray return, waste ───────────────────
  const drinks = new THREE.Group();
  drinks.position.set(0.9, 0, -10.0);
  add(drinks, cast(box(1.2, 0.92, 0.62, walnutMat)), 0, 0.46, 0);
  add(drinks, box(1.24, 0.07, 0.66, steelMat), 0, 0.95, 0);
  for (const nx of [-0.38, 0, 0.38]) {
    add(drinks, box(0.26, 0.3, 0.2, darkMat), nx, 1.2, -0.18);
    add(drinks, new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 10), steelMat), nx, 1.03, -0.05);
  }
  add(drinks, box(0.54, 0.12, 0.34, new THREE.MeshStandardMaterial({ color: 0x3d4750, roughness: 0.5 })), -0.95, 0.98, 0);
  for (let i = 0; i < 3; i += 1) {
    add(drinks, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.13, 12), new THREE.MeshStandardMaterial({ color: 0xf4efe3, roughness: 0.7 })), 0.95, 1.0 + i * 0.06, 0);
  }
  add(drinks, box(0.5, 0.1, 0.3, new THREE.MeshStandardMaterial({ color: 0xbcd6de, roughness: 0.3 })), 0.9, 1.19, 0.12);
  group.add(drinks);
  blockers.push({ x: 0.9, z: -10.0, hw: 0.66, hd: 0.38 });
  anchors.push({
    id: 'drinks',
    label: 'Fill Your Drink',
    hint: 'Self-serve drinks · Three sodas, iced tea and a cup of ice — refills are free',
    x: 0.9,
    z: -8.6,
    range: 2.4,
  });

  const condiment = new THREE.Group();
  condiment.position.set(-1.7, 0, -10.0);
  add(condiment, cast(box(1.1, 0.9, 0.55, walnutMat)), 0, 0.45, 0);
  add(condiment, box(1.16, 0.07, 0.6, stoneMat), 0, 0.93, 0);
  for (const [cx, color] of [
    [-0.34, 0xb8402c],
    [0, 0xd8b45c],
    [0.34, 0x2f7d5e],
  ] as const) {
    add(condiment, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 12), new THREE.MeshStandardMaterial({ color: 0xdfe4e2, roughness: 0.4 })), cx, 1.09, 0.06);
    add(condiment, box(0.16, 0.05, 0.16, new THREE.MeshStandardMaterial({ color, roughness: 0.7 })), cx, 1.24, 0.06);
  }
  add(condiment, box(0.32, 0.12, 0.24, steelMat), 0, 1.02, -0.16);
  group.add(condiment);
  blockers.push({ x: -1.7, z: -10.0, hw: 0.62, hd: 0.34 });

  const trayReturn = new THREE.Group();
  trayReturn.position.set(2.6, 0, 9.5);
  add(trayReturn, cast(box(0.95, 0.86, 0.62, steelMat)), 0, 0.43, 0);
  add(trayReturn, box(1.0, 0.06, 0.66, new THREE.MeshStandardMaterial({ color: 0x2f3b34, roughness: 0.8 })), 0, 0.88, 0);
  for (let i = 0; i < 5; i += 1) {
    add(trayReturn, box(0.62, 0.03, 0.44, new THREE.MeshStandardMaterial({ color: 0x8d4638, roughness: 0.8 })), 0, 0.92 + i * 0.035, 0);
  }
  add(trayReturn, box(0.5, 0.28, 0.4, darkMat), 0, 0.55, 0.12);
  group.add(trayReturn);
  blockers.push({ x: 2.6, z: 9.5, hw: 0.52, hd: 0.36 });
  anchors.push({
    id: 'trays',
    label: 'Return Your Tray',
    hint: 'Tray return · Slide your tray in and the cart goes back to the dish room',
    x: 2.6,
    z: 8.55,
    range: 2.4,
  });

  for (const [x, z, color] of [
    [-2.9, 9.9, 0x3f4a44],
    [-2.2, 9.9, 0x2f5d4d],
  ] as const) {
    const bin = new THREE.Group();
    bin.position.set(x, 0, z);
    add(bin, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.8, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.7 })), 0, 0.4, 0);
    add(bin, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 16), brassMat), 0, 0.82, 0);
    group.add(bin);
    blockers.push({ x, z, hw: 0.3, hd: 0.3 });
  }

  // ── Plants and art ───────────────────────────────────────────────────────
  const potMat = new THREE.MeshStandardMaterial({ color: 0x8d7350, roughness: 0.8 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f6e50, roughness: 0.82 });
  for (const [x, z] of [
    [-13.2, -10.2],
    [13.2, -10.2],
    [-13.2, 9.7],
    [13.2, 9.7],
    [-3.6, -10.2],
    [3.6, -10.2],
  ] as const) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.55, 14), potMat), x, 0.27, z);
    add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), leafMat), x, 0.92, z);
    add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), leafMat), x + 0.15, 1.16, z - 0.1);
    blockers.push({ x, z, hw: 0.38, hd: 0.38 });
  }

  const artColors = [0x6b4f63, 0x3f5e6b, 0x8d6b45, 0x5b6b4a];
  for (let i = 0; i < 2; i += 1) {
    add(group, box(0.07, 1.0, 0.8, darkMat), -HALF_X + 0.19, 2.5, 6.4 + i * 1.3);
    add(
      group,
      new THREE.Mesh(
        new THREE.PlaneGeometry(0.7, 0.9),
        new THREE.MeshStandardMaterial({ color: artColors[i], roughness: 0.86 })
      ),
      -HALF_X + 0.15,
      2.5,
      6.4 + i * 1.3,
      0,
      Math.PI / 2
    );
  }

  // ── Collision ────────────────────────────────────────────────────────────
  function isWalkable(x: number, z: number, radius = 0.28) {
    // The doorway strip stays walkable so the player can step out to the lobby.
    if (Math.abs(x) < ENTRY_HALF + 0.25 && z >= HALF_Z - 0.8 && z <= HALF_Z + 0.4) return true;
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

  // ── Doors ────────────────────────────────────────────────────────────────
  function update(_elapsed: number, delta: number, px: number, pz: number) {
    const near = Math.hypot(px, pz - HALF_Z) < 3.0;
    const angle = near ? 1.22 : 0;
    const k = 1 - Math.exp(-9 * delta);
    leftDoorPivot.rotation.y = THREE.MathUtils.lerp(leftDoorPivot.rotation.y, angle, k);
    rightDoorPivot.rotation.y = THREE.MathUtils.lerp(rightDoorPivot.rotation.y, -angle, k);
  }

  return {
    group,
    groundRaycastPlane,
    entrancePos: { x: 0, z: HALF_Z - 1.0 },
    exitTo: 'lobby',
    exitLine: HALF_Z - 0.45,
    exitHalfWidth: 1.6,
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
