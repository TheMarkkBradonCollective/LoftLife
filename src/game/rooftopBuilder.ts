import * as THREE from 'three';

/**
 * Level 9 — Niagara Loft Resort rooftop pool & recreation deck.
 *
 * A 44 m x 30 m open-air deck on top of the tower: a 22 m x 14 m pool with a
 * tiled basin, a teak deck ring with sun loungers, four private cabanas, the
 * Skyline poolside bar, a west outdoor lounge, enclosed changing rooms and
 * restrooms, a maintenance store, perimeter landscaping and the lift/stair
 * arrival core.
 *
 * The geometric layout is the canonical plan in shared/hotel-architecture.mjs
 * (ROOFTOP_SPACES), so the building directory, the drawings and this geometry
 * describe the same deck. Coordinates are level-local metres: +X east, +Z
 * south, origin at the plate centre.
 *
 * The renderer owns the camera, lighting, avatar and interaction routing; this
 * module supplies geometry, collision, sittable seats and contextual anchors.
 */

const HALF_X = 22;
const HALF_Z = 15;

const POOL = { minX: -11, maxX: 11, minZ: -7, maxZ: 7, depth: 1.35 };
const POOL_BLOCK = { minX: -11.5, maxX: 11.5, minZ: -7.5, maxZ: 7.5 };

const WALL_H = 1.15;
const ROOM_H = 2.7;
const WALL_T = 0.18;
const MARGIN = 0.6;

const COLORS = {
  deck: 0xe6ddcd,
  deckDark: 0xcfc2ac,
  stone: 0xd8cfbe,
  water: 0x3fb8c9,
  waterDeep: 0x1f7f95,
  coping: 0xf1e9da,
  teak: 0x8a5c34,
  teakDark: 0x63401f,
  fabric: 0xf2ede3,
  fabricShade: 0xdcd3c2,
  green: 0x3f6b46,
  greenDark: 0x2b4d33,
  brass: 0xc9a24a,
  charcoal: 0x2c3038,
  glass: 0xbfe0e6,
  white: 0xfaf7f0,
  terracotta: 0xb9784f,
};

export interface RooftopSeat {
  id: string;
  label: string;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
}

export interface RooftopAnchor {
  id: string;
  label: string;
  hint: string;
  x: number;
  z: number;
  range?: number;
}

export interface RooftopHandles {
  group: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  elevatorGroup: THREE.Group;
  elevatorPos: { x: number; z: number };
  seats: RooftopSeat[];
  anchors: RooftopAnchor[];
  ceilings: THREE.Object3D[];
  update: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: { north: boolean; south: boolean; east: boolean; west: boolean }) => void;
}

interface Blocker {
  x: number;
  z: number;
  hw: number;
  hd: number;
}

function box(w: number, h: number, d: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

function add<T extends THREE.Object3D>(
  parent: THREE.Object3D,
  object: T,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): T {
  object.position.set(x, y, z);
  object.rotation.set(rx, ry, rz);
  parent.add(object);
  return object;
}

function cast<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function block(list: Blocker[], x: number, z: number, hw: number, hd: number) {
  list.push({ x, z, hw, hd });
}

/** Segment of wall along X at fixed Z, optionally split around a doorway. */
function wallX(
  parent: THREE.Object3D,
  blockers: Blocker[],
  z: number,
  x0: number,
  x1: number,
  material: THREE.Material,
  height = ROOM_H,
  gap: { at: number; width: number } | null = null
) {
  const spans: [number, number][] = gap
    ? [
        [x0, Math.max(x0, gap.at - gap.width / 2)],
        [Math.min(x1, gap.at + gap.width / 2), x1],
      ]
    : [[x0, x1]];
  for (const [a, b] of spans) {
    if (b - a < 0.05) continue;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b - a, height, WALL_T), material);
    mesh.position.set((a + b) / 2, height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    block(blockers, (a + b) / 2, z, (b - a) / 2, WALL_T / 2 + 0.02);
  }
  if (gap) {
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(gap.width, height - 2.1, WALL_T),
      material
    );
    lintel.position.set(gap.at, 2.1 + (height - 2.1) / 2, z);
    parent.add(lintel);
  }
}

/** Segment of wall along Z at fixed X, optionally split around a doorway. */
function wallZ(
  parent: THREE.Object3D,
  blockers: Blocker[],
  x: number,
  z0: number,
  z1: number,
  material: THREE.Material,
  height = ROOM_H,
  gap: { at: number; width: number } | null = null
) {
  const spans: [number, number][] = gap
    ? [
        [z0, Math.max(z0, gap.at - gap.width / 2)],
        [Math.min(z1, gap.at + gap.width / 2), z1],
      ]
    : [[z0, z1]];
  for (const [a, b] of spans) {
    if (b - a < 0.05) continue;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, height, b - a), material);
    mesh.position.set(x, height / 2, (a + b) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    block(blockers, x, (a + b) / 2, WALL_T / 2 + 0.02, (b - a) / 2);
  }
  if (gap) {
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_T, height - 2.1, gap.width),
      material
    );
    lintel.position.set(x, 2.1 + (height - 2.1) / 2, gap.at);
    parent.add(lintel);
  }
}

function deckTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e7ddcb';
  ctx.fillRect(0, 0, 512, 512);
  // 1 m stone tiles on a 4 x 4 grid per texture repeat.
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const shade = 224 + ((x * 7 + y * 11) % 13);
      ctx.fillStyle = `rgb(${shade}, ${shade - 9}, ${shade - 24})`;
      ctx.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x * 128 + 6, y * 128 + 6, 116, 3);
    }
  }
  ctx.strokeStyle = 'rgba(150,138,118,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 128, 0);
    ctx.lineTo(i * 128, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * 128);
    ctx.lineTo(512, i * 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 7.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function poolTileTexture(anisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2d8fa3';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const light = (x + y) % 2 === 0 ? 56 : 40;
      ctx.fillStyle = `rgb(${light + 8}, ${light + 120}, ${light + 138})`;
      ctx.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x * 16 + 2, y * 16 + 2, 12, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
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
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, width / 2, 58);
  ctx.fillStyle = accent;
  ctx.font = '600 22px sans-serif';
  ctx.fillText(sub, width / 2, 98);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function buildRooftopDeck(maxAnisotropy: number): RooftopHandles {
  const group = new THREE.Group();
  group.name = 'rooftop-deck';
  const blockers: Blocker[] = [];

  // ── Materials ────────────────────────────────────────────────────────────
  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTexture(maxAnisotropy),
    roughness: 0.82,
    metalness: 0.03,
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: COLORS.stone, roughness: 0.86 });
  const copingMat = new THREE.MeshStandardMaterial({ color: COLORS.coping, roughness: 0.5 });
  const teakMat = new THREE.MeshStandardMaterial({ color: COLORS.teak, roughness: 0.6 });
  const teakDarkMat = new THREE.MeshStandardMaterial({ color: COLORS.teakDark, roughness: 0.62 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: COLORS.brass,
    roughness: 0.24,
    metalness: 0.86,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({ color: COLORS.charcoal, roughness: 0.5 });
  const fabricMat = new THREE.MeshStandardMaterial({
    color: COLORS.fabric,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const fabricShadeMat = new THREE.MeshStandardMaterial({
    color: COLORS.fabricShade,
    roughness: 0.94,
    side: THREE.DoubleSide,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: COLORS.white, roughness: 0.8 });
  const tileWallMat = new THREE.MeshStandardMaterial({ color: 0xe4ecea, roughness: 0.42 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: COLORS.glass,
    roughness: 0.08,
    metalness: 0.02,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: COLORS.water,
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
  });
  const poolTileMat = new THREE.MeshStandardMaterial({
    map: poolTileTexture(maxAnisotropy),
    roughness: 0.3,
    metalness: 0.05,
  });
  const greenMat = new THREE.MeshStandardMaterial({ color: COLORS.green, roughness: 0.9 });
  const greenDarkMat = new THREE.MeshStandardMaterial({ color: COLORS.greenDark, roughness: 0.92 });
  const terracottaMat = new THREE.MeshStandardMaterial({ color: COLORS.terracotta, roughness: 0.8 });

  // ── Structural slab & deck ───────────────────────────────────────────────
  // Structural slab in four rings around the basin: a single solid slab also
  // capped the pool from below, hiding the tiled floor and basin walls.
  const slabMat = new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.72 });
  const slabParts: [number, number, number, number][] = [
    [HALF_X * 2 + 0.6, HALF_Z - POOL_BLOCK.maxZ + 0.3, 0, (POOL_BLOCK.maxZ + HALF_Z + 0.3) / 2],
    [HALF_X * 2 + 0.6, HALF_Z + POOL_BLOCK.minZ + 0.3, 0, (POOL_BLOCK.minZ - HALF_Z - 0.3) / 2],
    [HALF_X - POOL_BLOCK.maxX + 0.3, POOL_BLOCK.maxZ - POOL_BLOCK.minZ, (POOL_BLOCK.maxX + HALF_X + 0.3) / 2, 0],
    [HALF_X + POOL_BLOCK.minX + 0.3, POOL_BLOCK.maxZ - POOL_BLOCK.minZ, (POOL_BLOCK.minX - HALF_X - 0.3) / 2, 0],
  ];
  for (const [w, d, x, z] of slabParts) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), slabMat);
    slab.position.set(x, -0.23, z);
    slab.receiveShadow = true;
    group.add(slab);
  }

  // The deck is a ring around the pool, not a solid sheet: a solid plane hid
  // the entire basin and water below it, so the pool was never visible in-game.
  const deckShape = new THREE.Shape();
  deckShape.moveTo(-HALF_X, -HALF_Z);
  deckShape.lineTo(HALF_X, -HALF_Z);
  deckShape.lineTo(HALF_X, HALF_Z);
  deckShape.lineTo(-HALF_X, HALF_Z);
  deckShape.closePath();
  const poolHole = new THREE.Path();
  poolHole.moveTo(POOL_BLOCK.minX, POOL_BLOCK.minZ);
  poolHole.lineTo(POOL_BLOCK.minX, POOL_BLOCK.maxZ);
  poolHole.lineTo(POOL_BLOCK.maxX, POOL_BLOCK.maxZ);
  poolHole.lineTo(POOL_BLOCK.maxX, POOL_BLOCK.minZ);
  poolHole.closePath();
  deckShape.holes.push(poolHole);
  const deckGeometry = new THREE.ShapeGeometry(deckShape);
  const deckPositions = deckGeometry.getAttribute('position');
  const deckUvs = deckGeometry.getAttribute('uv');
  for (let i = 0; i < deckPositions.count; i += 1) {
    deckUvs.setXY(
      i,
      (deckPositions.getX(i) + HALF_X) / (HALF_X * 2),
      (deckPositions.getY(i) + HALF_Z) / (HALF_Z * 2)
    );
  }
  deckUvs.needsUpdate = true;
  const deck = new THREE.Mesh(deckGeometry, deckMat);
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = 0.002;
  deck.receiveShadow = true;
  group.add(deck);

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  group.add(groundRaycastPlane);

  // ── Pool basin ───────────────────────────────────────────────────────────
  const poolGroup = new THREE.Group();
  group.add(poolGroup);
  const poolW = POOL.maxX - POOL.minX;
  const poolD = POOL.maxZ - POOL.minZ;
  const poolCx = (POOL.minX + POOL.maxX) / 2;
  const poolCz = (POOL.minZ + POOL.maxZ) / 2;

  const poolFloor = new THREE.Mesh(new THREE.PlaneGeometry(poolW - 0.2, poolD - 0.2), poolTileMat);
  poolFloor.rotation.x = -Math.PI / 2;
  poolFloor.position.set(poolCx, -POOL.depth, poolCz);
  poolGroup.add(poolFloor);

  // Basin walls (tiled) and a coping ring at deck level.
  for (const [w, d, x, z] of [
    [poolW, 0.24, poolCx, POOL.minZ + 0.12],
    [poolW, 0.24, poolCx, POOL.maxZ - 0.12],
    [0.24, poolD, POOL.minX + 0.12, poolCz],
    [0.24, poolD, POOL.maxX - 0.12, poolCz],
  ] as [number, number, number, number][]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, POOL.depth, d), poolTileMat);
    wall.position.set(x, -POOL.depth / 2, z);
    poolGroup.add(wall);
  }
  // Coping: slightly proud of the deck, 0.5 m wide.
  for (const [w, d, x, z] of [
    [poolW + 0.9, 0.5, poolCx, POOL.minZ - 0.25],
    [poolW + 0.9, 0.5, poolCx, POOL.maxZ + 0.25],
    [0.5, poolD + 0.9, POOL.minX - 0.25, poolCz],
    [0.5, poolD + 0.9, POOL.maxX + 0.25, poolCz],
  ] as [number, number, number, number][]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), copingMat);
    edge.position.set(x, 0.05, z);
    edge.receiveShadow = true;
    poolGroup.add(edge);
  }

  const water = new THREE.Mesh(new THREE.PlaneGeometry(poolW - 0.24, poolD - 0.24, 1, 1), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(poolCx, -0.07, poolCz);
  poolGroup.add(water);
  const waterBaseY = water.position.y;

  // Entry steps in the north-west corner and a brass ladder on the east side.
  for (let i = 0; i < 3; i += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.55), poolTileMat);
    step.position.set(POOL.minX + 1.5, -0.22 - i * 0.3, POOL.minZ + 0.9 + i * 0.5);
    poolGroup.add(step);
  }
  for (const z of [-0.45, 0.45]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), brassMat);
    rail.position.set(POOL.maxX + 0.25, 0.55, poolCz + z);
    poolGroup.add(rail);
    const bend = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 16, Math.PI), brassMat);
    bend.position.set(POOL.maxX + 0.03, 1.05, poolCz + z);
    bend.rotation.y = Math.PI / 2;
    poolGroup.add(bend);
  }

  // Pool water and coping are not walkable; the deck ring is.
  block(blockers, poolCx, poolCz, POOL_BLOCK.maxX - poolCx, POOL_BLOCK.maxZ - poolCz);

  // ── Perimeter parapet + glass balustrade ─────────────────────────────────
  const cutWalls: Record<'north' | 'south' | 'east' | 'west', THREE.Object3D[]> = {
    north: [],
    south: [],
    east: [],
    west: [],
  };
  const perimeter = new THREE.Group();
  group.add(perimeter);
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const horizontal = side === 'north' || side === 'south';
    const length = horizontal ? HALF_X * 2 : HALF_Z * 2;
    const x = side === 'east' ? HALF_X - 0.14 : side === 'west' ? -HALF_X + 0.14 : 0;
    const z = side === 'south' ? HALF_Z - 0.14 : side === 'north' ? -HALF_Z + 0.14 : 0;

    const base = cast(
      new THREE.Mesh(new THREE.BoxGeometry(horizontal ? length : 0.28, WALL_H, horizontal ? 0.28 : length), stoneMat)
    );
    base.position.set(x, WALL_H / 2, z);
    perimeter.add(base);
    cutWalls[side].push(base);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(horizontal ? length - 0.1 : 0.04, 0.92, horizontal ? 0.04 : length - 0.1),
      glassMat
    );
    glass.position.set(x, WALL_H + 0.46, z);
    perimeter.add(glass);

    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(horizontal ? length : 0.07, 0.06, horizontal ? 0.07 : length),
      brassMat
    );
    rail.position.set(x, WALL_H + 0.96, z);
    perimeter.add(rail);

    const posts = Math.round(length / 2.2);
    for (let i = 0; i <= posts; i += 1) {
      const t = -length / 2 + (i * length) / posts;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.94, 0.05), brassMat);
      post.position.set(horizontal ? t : x, WALL_H + 0.47, horizontal ? z : t);
      perimeter.add(post);
    }
  }
  // The roof edge is a solid parapet.
  for (let i = 0; i < 24; i += 1) {
    const t = -HALF_X + 0.6 + i * ((HALF_X * 2 - 1.2) / 23);
    block(blockers, t, -HALF_Z + 0.5, 0.9, 0.3);
    block(blockers, t, HALF_Z - 0.5, 0.9, 0.3);
  }
  for (let i = 0; i < 16; i += 1) {
    const t = -HALF_Z + 0.6 + i * ((HALF_Z * 2 - 1.2) / 15);
    block(blockers, -HALF_X + 0.5, t, 0.3, 0.9);
    block(blockers, HALF_X - 0.5, t, 0.3, 0.9);
  }

  // ── Signage ──────────────────────────────────────────────────────────────
  const sign = (label: string, sub: string, bg: string, accent: string) => {
    const tex = signTexture(label, sub, '#f8f7f2', bg, accent, maxAnisotropy);
    return new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.62, 0.07),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38 })
    );
  };
  const poolSign = sign('ROOFTOP POOL', 'LEVEL 9 · OPEN 07:00 – 23:00', '#0d1a1e', '#5fd6e6');
  add(group, poolSign, -8.4, 1.85, POOL.minZ - 0.7);
  const depthSign = sign('POOL 1.35 m', 'NO LIFEGUARD ON DUTY', '#0d1a1e', '#f2c14e');
  depthSign.scale.set(0.62, 0.62, 1);
  add(group, depthSign, 8.6, 1.45, POOL.minZ - 0.7);
  // Slim posts so the signs read as mounted boards, not floating panels.
  for (const sx of [-9.55, -7.25]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.65, 8), brassMat);
    post.position.set(sx, 0.825, POOL.minZ - 0.72);
    group.add(post);
  }
  for (const sx of [8.0, 9.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), brassMat);
    post.position.set(sx, 0.6, POOL.minZ - 0.72);
    group.add(post);
  }

  // ── Sun loungers & side tables ───────────────────────────────────────────
  const seats: RooftopSeat[] = [];
  const lounger = (x: number, z: number, yaw: number, id: string, label = 'Sun Lounger') => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    const frame = cast(new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 1.95), teakDarkMat));
    frame.position.y = 0.36;
    g.add(frame);
    const cushion = cast(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 1.5), fabricShadeMat));
    cushion.position.set(0, 0.47, 0.2);
    g.add(cushion);
    const back = cast(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.95), fabricShadeMat));
    back.position.set(0, 0.78, -0.72);
    back.rotation.x = -0.62;
    g.add(back);
    for (const [lx, lz] of [
      [-0.32, -0.82],
      [0.32, -0.82],
      [-0.32, 0.82],
      [0.32, 0.82],
    ] as [number, number][]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.07), teakDarkMat);
      leg.position.set(lx, 0.17, lz);
      g.add(leg);
    }
    // Towel roll for a resort feel.
    const towel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.62, 10), fabricMat);
    towel.rotation.z = Math.PI / 2;
    towel.position.set(0, 0.56, 0.72);
    g.add(towel);
    group.add(g);
    block(blockers, x, z, 0.48, 0.98);

    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);
    seats.push({
      id,
      label,
      seatPos: { x, y: 0.52, z },
      approachPos: { x: x + dirX * 1.35, z: z + dirZ * 1.35 },
      facingYaw: yaw,
    });
  };
  const sideTable = (x: number, z: number) => {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 14), teakMat);
    top.position.set(x, 0.48, z);
    top.castShadow = true;
    group.add(top);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.46, 8), charcoalMat);
    stem.position.set(x, 0.24, z);
    group.add(stem);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), charcoalMat);
    foot.position.set(x, 0.02, z);
    group.add(foot);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.04, 0.13, 10),
      new THREE.MeshPhysicalMaterial({ color: 0xe8b774, transparent: true, opacity: 0.8, roughness: 0.1 })
    );
    glass.position.set(x, 0.58, z);
    group.add(glass);
    block(blockers, x, z, 0.3, 0.3);
  };

  // North deck: four loungers facing the pool (south, yaw 0).
  const northXs = [-9.0, -5.2, -1.4, 2.4];
  northXs.forEach((x, i) => {
    lounger(x, -9.3, 0, `roof_lounger_n${i + 1}`, 'North Deck Lounger');
    sideTable(x + 1.05, -9.3);
  });
  // South deck: two loungers facing north (yaw PI).
  [7.2, 10.6].forEach((x, i) => {
    lounger(x, 9.4, Math.PI, `roof_lounger_s${i + 1}`, 'South Deck Lounger');
    sideTable(x - 1.05, 9.4);
  });
  // East deck: two loungers facing west (yaw -PI/2).
  [-3.2, 0.6].forEach((z, i) => {
    lounger(13.4, z, -Math.PI / 2, `roof_lounger_e${i + 1}`, 'East Deck Lounger');
    sideTable(13.4, z + 1.05);
  });

  // ── Private cabanas (south deck) ─────────────────────────────────────────
  const cabanaCanopies: THREE.Mesh[] = [];
  const cabanaXs = [-13.4, -8.2, -3.0, 2.2];
  cabanaXs.forEach((x, i) => {
    const g = new THREE.Group();
    g.position.set(x, 0, 12.6);
    group.add(g);
    for (const [px, pz] of [
      [-2.0, -1.6],
      [2.0, -1.6],
      [-2.0, 1.6],
      [2.0, 1.6],
    ] as [number, number][]) {
      const post = cast(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.55, 0.12), teakDarkMat));
      post.position.set(px, 1.275, pz);
      g.add(post);
      block(blockers, x + px, 12.6 + pz, 0.14, 0.14);
    }
    const canopy = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 3.5), fabricMat);
    canopy.rotation.x = -Math.PI / 2;
    canopy.position.set(0, 2.52, 0);
    canopy.castShadow = true;
    g.add(canopy);
    cabanaCanopies.push(canopy);
    const canopyEdge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.09), fabricShadeMat);
    canopyEdge.position.set(0, 2.48, 1.75);
    g.add(canopyEdge);
    // Side curtains, gathered at the posts.
    for (const side of [-1, 1]) {
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.3), fabricShadeMat);
      curtain.position.set(side * 1.92, 1.28, 0.9);
      curtain.rotation.y = side * 0.18;
      g.add(curtain);
    }
    // Two loungers inside, facing the pool.
    for (const lx of [-1.0, 1.0]) {
      const base = cast(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 1.8), teakDarkMat));
      base.position.set(lx, 0.36, 0.1);
      g.add(base);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 1.4), fabricShadeMat);
      cushion.position.set(lx, 0.47, 0.22);
      g.add(cushion);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.09, 0.82), fabricShadeMat);
      back.position.set(lx, 0.76, -0.55);
      back.rotation.x = -0.6;
      g.add(back);
      block(blockers, x + lx, 12.6 + 0.1, 0.45, 0.95);
    }
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 14), teakMat);
    table.position.set(0, 0.5, 1.0);
    g.add(table);
    block(blockers, x, 13.6, 0.36, 0.36);
    // Cabanas seat their guests on the two loungers.
    for (const lx of [-1.0, 1.0]) {
      seats.push({
        id: `roof_cabana_${i + 1}_${lx < 0 ? 'a' : 'b'}`,
        label: `Cabana ${i + 1} Lounger`,
        seatPos: { x: x + lx, y: 0.52, z: 12.7 },
        approachPos: { x: x + lx, z: 11.4 },
        facingYaw: 0,
      });
    }
    const cabSign = sign(`CABANA ${i + 1}`, 'PRIVATE · RESERVE AT THE BAR', '#0f1c18', '#d8c38c');
    cabSign.scale.set(0.5, 0.5, 1);
    add(g, cabSign, 0, 2.72, 1.6);
  });

  // ── Skyline poolside bar (east) ──────────────────────────────────────────
  const bar = new THREE.Group();
  group.add(bar);
  // Back bar against the east parapet.
  const backBar = cast(new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.4, 7.6), charcoalMat));
  backBar.position.set(21.1, 1.2, -7.8);
  bar.add(backBar);
  block(blockers, 21.1, -7.8, 0.32, 3.8);
  for (let shelf = 0; shelf < 3; shelf += 1) {
    const shelfMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 7.4), teakMat);
    shelfMesh.position.set(21.0, 1.0 + shelf * 0.55, -7.8);
    bar.add(shelfMesh);
    for (let b = 0; b < 18; b += 1) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.05, 0.3, 8),
        new THREE.MeshStandardMaterial({
          color: [0x6b3f1d, 0x1f4a2c, 0x3e2a4a, 0x8a6a2a][(b + shelf) % 4],
          roughness: 0.25,
          metalness: 0.1,
        })
      );
      bottle.position.set(21.0, 1.17 + shelf * 0.55, -11.0 + b * 0.36);
      bar.add(bottle);
    }
  }
  const barSign = sign('SKYLINE BAR', 'COCKTAILS · POOLSIDE SERVICE', '#0c1618', '#6fd3e0');
  add(bar, barSign, 21.02, 2.62, -7.8, 0, -Math.PI / 2, 0);

  // Bar counter.
  const counter = cast(new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.08, 8.2), teakDarkMat));
  counter.position.set(18.5, 0.54, -7.8);
  bar.add(counter);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.1, 8.4), stoneMat);
  counterTop.position.set(18.45, 1.12, -7.8);
  bar.add(counterTop);
  block(blockers, 18.5, -7.8, 0.45, 4.2);
  // Beer taps and a cocktail station.
  for (let t = 0; t < 4; t += 1) {
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 8), brassMat);
    tap.position.set(18.35, 1.34, -10.2 + t * 0.7);
    bar.add(tap);
  }
  const station = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 1.6), brassMat);
  station.position.set(18.5, 1.29, -4.6);
  bar.add(station);
  // Five stools.
  for (let i = 0; i < 5; i += 1) {
    const z = -10.6 + i * 1.4;
    const stool = new THREE.Group();
    stool.position.set(17.5, 0, z);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 14), fabricShadeMat);
    seat.position.y = 0.72;
    stool.add(seat);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 8), brassMat);
    stem.position.y = 0.36;
    stool.add(stem);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12), brassMat);
    foot.position.y = 0.02;
    stool.add(foot);
    bar.add(stool);
    block(blockers, 17.5, z, 0.26, 0.26);
    seats.push({
      id: `roof_bar_stool_${i + 1}`,
      label: 'Skyline Bar Stool',
      seatPos: { x: 17.5, y: 0.78, z },
      approachPos: { x: 16.4, z },
      facingYaw: Math.PI / 2,
    });
  }

  // ── West outdoor lounge ──────────────────────────────────────────────────
  const lounge = new THREE.Group();
  group.add(lounge);
  const sofa = (x: number, z: number, yaw: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    const base = cast(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.42, 0.86), fabricShadeMat));
    base.position.y = 0.3;
    g.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 0.2), fabricShadeMat);
    back.position.set(0, 0.78, -0.33);
    g.add(back);
    for (const ax of [-1.13, 1.13]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 0.86), teakDarkMat);
      arm.position.set(ax, 0.55, 0);
      g.add(arm);
    }
    group.add(g);
    block(blockers, x, z, yaw % Math.PI === 0 ? 1.18 : 0.46, yaw % Math.PI === 0 ? 0.46 : 1.18);
  };
  sofa(-20.0, -9.0, Math.PI / 2);
  sofa(-20.0, -3.0, Math.PI / 2);
  sofa(-16.2, -6.0, -Math.PI / 2);
  const loungeTable = cast(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.34, 0.9), teakMat));
  loungeTable.position.set(-18.0, 0.2, -6.0);
  lounge.add(loungeTable);
  block(blockers, -18.0, -6.0, 0.78, 0.48);
  const fireBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.3, 16), charcoalMat);
  fireBowl.position.set(-18.0, 0.18, -11.0);
  lounge.add(fireBowl);
  const embers = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 16),
    new THREE.MeshStandardMaterial({ color: 0xff8b3d, emissive: 0xff6a1a, emissiveIntensity: 1.4 })
  );
  embers.rotation.x = -Math.PI / 2;
  embers.position.set(-18.0, 0.34, -11.0);
  lounge.add(embers);
  block(blockers, -18.0, -11.0, 0.58, 0.58);
  seats.push(
    { id: 'roof_sofa_1', label: 'Lounge Sofa', seatPos: { x: -20.0, y: 0.5, z: -9.0 }, approachPos: { x: -19.0, z: -9.0 }, facingYaw: Math.PI / 2 },
    { id: 'roof_sofa_2', label: 'Lounge Sofa', seatPos: { x: -20.0, y: 0.5, z: -3.0 }, approachPos: { x: -19.0, z: -3.0 }, facingYaw: Math.PI / 2 },
    { id: 'roof_sofa_3', label: 'Lounge Sofa', seatPos: { x: -16.2, y: 0.5, z: -6.0 }, approachPos: { x: -17.2, z: -6.0 }, facingYaw: -Math.PI / 2 }
  );

  // ── Changing rooms & restrooms (west) ────────────────────────────────────
  const westBlock = new THREE.Group();
  group.add(westBlock);
  // Changing room x -21.4..-18.4, z 0..5, door on the east wall at z = 2.5.
  wallX(westBlock, blockers, 0.0, -21.4, -18.4, wallMat);
  wallX(westBlock, blockers, 5.0, -21.4, -18.4, wallMat);
  wallZ(westBlock, blockers, -21.4, 0.0, 5.0, wallMat);
  wallZ(westBlock, blockers, -18.4, 0.0, 5.0, wallMat, ROOM_H, { at: 2.5, width: 0.9 });
  // Restroom x -21.4..-18.4, z 5.4..10.4, door at z = 7.9.
  wallX(westBlock, blockers, 5.4, -21.4, -18.4, wallMat);
  wallX(westBlock, blockers, 10.4, -21.4, -18.4, wallMat);
  wallZ(westBlock, blockers, -21.4, 5.4, 10.4, wallMat);
  wallZ(westBlock, blockers, -18.4, 5.4, 10.4, wallMat, ROOM_H, { at: 7.9, width: 0.9 });
  // Roof over both.
  const westRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 10.6), stoneMat);
  westRoof.position.set(-19.9, ROOM_H + 0.12, 5.2);
  westBlock.add(westRoof);

  // Changing room interior: lockers, bench, mirror, hooks.
  for (let i = 0; i < 3; i += 1) {
    const locker = cast(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.9, 0.62), charcoalMat));
    locker.position.set(-21.0, 0.95, 0.7 + i * 0.72);
    westBlock.add(locker);
  }
  const changeBench = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 2.2), teakMat);
  changeBench.position.set(-20.2, 0.22, 3.6);
  westBlock.add(changeBench);
  block(blockers, -20.2, 3.6, 0.24, 1.12);
  const changeMirror = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xbcd2d6, roughness: 0.12, metalness: 0.6 })
  );
  changeMirror.rotation.y = Math.PI / 2;
  changeMirror.position.set(-18.48, 1.55, 2.5);
  westBlock.add(changeMirror);
  const changeSign = sign('CHANGING ROOMS', 'TOWELS · SHOWERS', '#0f1b1d', '#7fd6e0');
  changeSign.scale.set(0.5, 0.5, 1);
  add(westBlock, changeSign, -18.36, 2.35, 2.5, 0, Math.PI / 2, 0);

  // Restroom interior: two stalls, vanity, mirror.
  for (let i = 0; i < 2; i += 1) {
    const stall = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 1.15), tileWallMat);
    stall.position.set(-19.2, 0.95, 6.3 + i * 1.2);
    westBlock.add(stall);
    const toilet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.6), new THREE.MeshStandardMaterial({ color: COLORS.white, roughness: 0.3 }));
    toilet.position.set(-21.0, 0.21, 6.3 + i * 1.2);
    westBlock.add(toilet);
    block(blockers, -21.0, 6.3 + i * 1.2, 0.26, 0.34);
  }
  const vanity = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.82, 1.9), teakDarkMat);
  vanity.position.set(-20.9, 0.41, 9.4);
  westBlock.add(vanity);
  const vanityTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.95), stoneMat);
  vanityTop.position.set(-20.9, 0.86, 9.4);
  westBlock.add(vanityTop);
  block(blockers, -20.9, 9.4, 0.33, 1.0);
  const restMirror = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.0),
    new THREE.MeshStandardMaterial({ color: 0xbcd2d6, roughness: 0.12, metalness: 0.6 })
  );
  restMirror.position.set(-21.38, 1.5, 9.4);
  restMirror.rotation.y = Math.PI / 2;
  westBlock.add(restMirror);
  const restSign = sign('RESTROOMS', 'ALL GENDERS · ACCESSIBLE', '#0f1b1d', '#7fd6e0');
  restSign.scale.set(0.5, 0.5, 1);
  add(westBlock, restSign, -18.36, 2.35, 7.9, 0, Math.PI / 2, 0);

  // ── Storage & maintenance (east) ─────────────────────────────────────────
  const maintenance = new THREE.Group();
  group.add(maintenance);
  // x 15.4..21.8, z 9.2..14.6, door on the west wall at z = 11.9.
  wallX(maintenance, blockers, 9.2, 15.4, 21.8, wallMat);
  wallX(maintenance, blockers, 14.6, 15.4, 21.8, wallMat);
  wallZ(maintenance, blockers, 21.8, 9.2, 14.6, wallMat);
  wallZ(maintenance, blockers, 15.4, 9.2, 14.6, wallMat, ROOM_H, { at: 11.9, width: 0.9 });
  const maintRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.24, 5.6), stoneMat);
  maintRoof.position.set(18.6, ROOM_H + 0.12, 11.9);
  maintenance.add(maintRoof);
  for (let i = 0; i < 3; i += 1) {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.9, 1.3), charcoalMat);
    shelf.position.set(21.3, 0.95, 10.4 + i * 1.4);
    maintenance.add(shelf);
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), teakDarkMat);
  crate.position.set(17.0, 0.35, 13.6);
  maintenance.add(crate);
  block(blockers, 17.0, 13.6, 0.48, 0.48);
  const maintSign = sign('STAFF ONLY', 'STORAGE & MAINTENANCE', '#1d1512', '#e2a15c');
  maintSign.scale.set(0.46, 0.46, 1);
  add(maintenance, maintSign, 15.32, 2.32, 11.9, 0, -Math.PI / 2, 0);

  // ── Stair block (north-west) ─────────────────────────────────────────────
  const stairBlock = new THREE.Group();
  group.add(stairBlock);
  // x -15..-11, z -15..-11, opening on the south wall at x = -13.
  wallX(stairBlock, blockers, -15.0, -15.0, -11.0, wallMat);
  wallZ(stairBlock, blockers, -15.0, -15.0, -11.0, wallMat);
  wallZ(stairBlock, blockers, -11.0, -15.0, -11.0, wallMat);
  wallX(stairBlock, blockers, -11.0, -15.0, -11.0, wallMat, ROOM_H, { at: -13.0, width: 1.1 });
  const stairRoof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 4.2), stoneMat);
  stairRoof.position.set(-13.0, ROOM_H + 0.12, -13.0);
  stairBlock.add(stairRoof);
  // A visible flight going down to level 8.
  for (let i = 0; i < 12; i += 1) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.32), stoneMat);
    step.position.set(-13.0, -i * 0.16, -11.7 - i * 0.32);
    step.receiveShadow = true;
    stairBlock.add(step);
  }
  for (const rx of [-13.75, -12.25]) {
    const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 8), brassMat);
    handrail.position.set(rx, 0.75, -13.4);
    handrail.rotation.x = 0.9;
    stairBlock.add(handrail);
  }
  const stairSign = sign('STAIRS · LEVEL 8', 'EMERGENCY EXIT', '#14201a', '#7be08a');
  stairSign.scale.set(0.52, 0.52, 1);
  add(stairBlock, stairSign, -13.0, 2.3, -10.92);

  // ── Elevator arrival core (north centre) ─────────────────────────────────
  const arrival = new THREE.Group();
  group.add(arrival);
  const arrivalFloor = new THREE.Mesh(new THREE.PlaneGeometry(8, 4.6), deckMat);
  arrivalFloor.rotation.x = -Math.PI / 2;
  arrivalFloor.position.set(0, 0.004, -12.5);
  arrival.add(arrivalFloor);
  // Canopy over the lift lobby.
  for (const px of [-4.1, 4.1]) {
    const post = cast(new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, 0.16), charcoalMat));
    post.position.set(px, 1.5, -10.4);
    arrival.add(post);
    block(blockers, px, -10.4, 0.1, 0.1);
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.16, 4.8), stoneMat);
  canopy.position.set(0, 3.05, -12.6);
  canopy.castShadow = true;
  arrival.add(canopy);

  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(0, 0, -13.6);
  elevatorGroup.userData.isElevator = true;
  group.add(elevatorGroup);

  const liftBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.8, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0x2f3038,
      emissive: 0xffd28a,
      emissiveIntensity: 0.18,
      roughness: 0.42,
    })
  );
  liftBack.position.set(0, 1.4, -0.7);
  elevatorGroup.add(liftBack);
  for (const jx of [-1.24, 1.24]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.9, 0.3), brassMat);
    jamb.position.set(jx, 1.45, 0.04);
    elevatorGroup.add(jamb);
  }
  const liftTop = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.24, 0.32), brassMat);
  liftTop.position.set(0, 2.94, 0.04);
  elevatorGroup.add(liftTop);
  const liftLeft = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.6, 0.08), brassMat);
  liftLeft.position.set(-0.54, 1.3, 0.02);
  elevatorGroup.add(liftLeft);
  const liftRight = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.6, 0.08), brassMat);
  liftRight.position.set(0.54, 1.3, 0.02);
  elevatorGroup.add(liftRight);
  const indicator = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.3, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x39ff14, emissive: 0x39ff14, emissiveIntensity: 1.2 })
  );
  indicator.position.set(0, 3.28, 0.12);
  elevatorGroup.add(indicator);
  const liftSign = sign('LEVEL 9', 'ROOFTOP POOL & RECREATION', '#101a16', '#d4af5a');
  liftSign.scale.set(0.86, 0.86, 1);
  add(elevatorGroup, liftSign, 0, 3.62, 0.12);
  // Call plate.
  const callPlate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.06), brassMat);
  callPlate.position.set(1.55, 1.25, 0.08);
  elevatorGroup.add(callPlate);

  // ── Landscaping ──────────────────────────────────────────────────────────
  const plant = (x: number, z: number, scale = 1) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * scale, 0.34 * scale, 0.5 * scale, 12), terracottaMat);
    pot.position.set(x, 0.25 * scale, z);
    pot.castShadow = true;
    group.add(pot);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * scale, 0.09 * scale, 0.8 * scale, 8), teakDarkMat);
    trunk.position.set(x, 0.75 * scale, z);
    group.add(trunk);
    for (let f = 0; f < 6; f += 1) {
      const angle = (f / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.12 * scale, 0.9 * scale, 6), f % 2 === 0 ? greenMat : greenDarkMat);
      frond.position.set(x + Math.cos(angle) * 0.32 * scale, 1.05 * scale, z + Math.sin(angle) * 0.32 * scale);
      frond.rotation.set(Math.sin(angle) * 0.9, 0, Math.cos(angle) * -0.9);
      group.add(frond);
    }
    block(blockers, x, z, 0.46 * scale, 0.46 * scale);
  };
  plant(-21.0, -13.4, 1.15);
  plant(-21.0, 12.8, 1.0);
  plant(-16.4, 13.4, 0.9);
  plant(7.6, 13.6, 1.05);
  plant(13.0, 13.6, 0.95);
  plant(20.6, 3.0, 1.0);
  plant(-11.4, -10.6, 0.85);
  plant(11.6, -10.6, 0.85);
  plant(11.6, 10.6, 0.85);
  plant(-16.6, 8.0, 0.9);

  // ── Seats & anchors ──────────────────────────────────────────────────────
  const anchors: RooftopAnchor[] = [
    {
      id: 'roof-bar',
      label: 'Order at the Skyline Bar',
      hint: 'Skyline Bar · Cocktails, local beer, soft drinks and poolside service until 23:00',
      x: 16.6,
      z: -7.8,
      range: 2.6,
    },
    {
      id: 'roof-cabana',
      label: 'Reserve a Cabana',
      hint: 'Private cabanas · Two loungers, shade and waiter service — reserve with the bar host',
      x: 2.2,
      z: 11.2,
      range: 2.4,
    },
    {
      id: 'roof-pool',
      label: 'Use the Pool',
      hint: 'Resort pool · 22 m x 14 m, 1.35 m deep, steps at the west end and a ladder at the east',
      x: 12.4,
      z: 0.4,
      range: 2.4,
    },
    {
      id: 'roof-changing',
      label: 'Changing Rooms',
      hint: 'Changing rooms · Lockers, benches, towels and mirrors',
      x: -17.8,
      z: 2.5,
      range: 2.0,
    },
    {
      id: 'roof-restrooms',
      label: 'Rooftop Restrooms',
      hint: 'Restrooms · All-gender, with an accessible stall and a vanity',
      x: -17.8,
      z: 7.9,
      range: 2.0,
    },
    {
      id: 'roof-stairs',
      label: 'Emergency Stairs',
      hint: 'Emergency stair · Leads down to Level 8',
      x: -13.0,
      z: -10.2,
      range: 2.0,
    },
  ];

  // ── Animation ────────────────────────────────────────────────────────────
  function update(_elapsed: number, delta: number, px: number, pz: number) {
    // Gentle water bob. Moving one plane is cheaper than per-vertex work.
    const bob = Math.sin(_elapsed * 0.9) * 0.012;
    water.position.y = waterBaseY + bob;
    waterMat.opacity = 0.76 + Math.sin(_elapsed * 0.7) * 0.03;

    // Cabana fabric sway.
    const sway = Math.sin(_elapsed * 1.1) * 0.012;
    for (let i = 0; i < cabanaCanopies.length; i += 1) {
      cabanaCanopies[i].rotation.z = sway * (i % 2 === 0 ? 1 : -1);
    }

    // Lift doors part as the player approaches.
    const near = Math.hypot(px - 0, pz - -13.0) < 2.4;
    const target = near ? 1.02 : 0.54;
    const k = 1 - Math.exp(-9 * delta);
    liftLeft.position.x = THREE.MathUtils.lerp(liftLeft.position.x, -target, k);
    liftRight.position.x = THREE.MathUtils.lerp(liftRight.position.x, target, k);
  }

  function isWalkable(x: number, z: number, radius = 0.28): boolean {
    // Lift threshold stays passable so the player can step in.
    if (Math.abs(x) < 1.3 && z <= -13.4 && z >= -14.6) return true;
    if (
      x < -HALF_X + MARGIN + radius ||
      x > HALF_X - MARGIN - radius ||
      z < -HALF_Z + MARGIN + radius ||
      z > HALF_Z - MARGIN - radius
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

  return {
    group,
    groundRaycastPlane,
    elevatorGroup,
    elevatorPos: { x: 0, z: -12.2 },
    seats,
    anchors,
    ceilings: [],
    update,
    isWalkable,
    setWallCutaway: (hidden: { north: boolean; south: boolean; east: boolean; west: boolean }) => {
      for (const side of ['north', 'south', 'east', 'west'] as const) {
        for (const object of cutWalls[side]) object.visible = !hidden[side];
      }
    },
  };
}
