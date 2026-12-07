import * as THREE from 'three';
import type { AmenityAnchor, AmenityInterior, AmenitySeat } from './amenityInterior';

/**
 * The Level 1 resort amenity wing of the Niagara Loft Resort.
 *
 * A 44 m × 34 m annexe entered from the lobby's east wall: a west entrance
 * vestibule, two 3 m corridors joined at the west end, and twelve real rooms —
 * fitness centre, spa, beauty salon, community/event room, men's and women's
 * locker rooms, laundry, wing restrooms, housekeeping, staff offices,
 * management, maintenance, storage, staff break and the event/AV store.
 *
 * Every room is reached through a doorway from a corridor (no sealed rooms).
 * Fixtures, signage, collision and interaction anchors live here; the renderer
 * owns the camera, lighting, avatar and the lobby-side door.
 */

const HALF_X = 22;
const HALF_Z = 17;
const WALL_H = 4.2;
const WALL_T = 0.24;
const DOOR_H = 2.45;
const ENTRY_Z = 5;
const ENTRY_HALF = 1.6;

const COLORS = {
  wall: 0xeae3d6,
  wainscot: 0x6c5540,
  stone: 0xd8cfc0,
  floor: 0xc9c1b1,
  carpet: 0x8e9b8a,
  brass: 0xc9a24a,
  walnut: 0x4a3324,
  dark: 0x2d2a26,
  linen: 0xf1ece2,
  sage: 0x6f8574,
  clay: 0xb07a58,
  glass: 0xd6e6e8,
  steel: 0x9aa3a6,
  rubber: 0x2f3a38,
  water: 0x8fb7b4,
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
  ry = 0
) {
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  group.add(mesh);
  return mesh;
}

function cast<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function signTexture(label: string, sub: string, accent: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1d2a26';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#f6f1e6';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 256, 58);
  ctx.fillStyle = accent;
  ctx.font = '600 20px sans-serif';
  ctx.fillText(sub, 256, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function floorTexture(tint: number, repeat = 10) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cdc5b5';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(96,86,70,0.32)';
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
  ctx.strokeStyle = `rgba(${(tint >> 16) & 255},${(tint >> 8) & 255},${tint & 255},0.5)`;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 246);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Rooms, corridors and the vestibule in local metres, for the building map. */
export const RESORT_WING_SPACES = [
  { id: 'wing-fitness', name: 'Fitness Centre', kind: 'amenity', x: -15, z: -9.5, w: 12, d: 15 },
  { id: 'wing-spa', name: 'Spa', kind: 'amenity', x: -4.5, z: -9.5, w: 7, d: 15 },
  { id: 'wing-salon', name: 'Beauty Salon', kind: 'amenity', x: 3.5, z: -9.5, w: 7, d: 15 },
  { id: 'wing-community', name: 'Community & Event Room', kind: 'amenity', x: 14.5, z: -9.5, w: 13, d: 15 },
  { id: 'wing-locker-men', name: "Men's Locker Room", kind: 'service', x: -11.5, z: 5, w: 5, d: 8 },
  { id: 'wing-locker-women', name: "Women's Locker Room", kind: 'service', x: -5.5, z: 5, w: 5, d: 8 },
  { id: 'wing-laundry', name: 'Laundry', kind: 'service', x: 0.5, z: 5, w: 5, d: 8 },
  { id: 'wing-restrooms', name: 'Wing Restrooms', kind: 'restroom', x: 6, z: 5, w: 4, d: 8 },
  { id: 'wing-housekeeping', name: 'Housekeeping', kind: 'service', x: 10.5, z: 5, w: 3, d: 8 },
  { id: 'wing-staff-offices', name: 'Staff Offices', kind: 'service', x: 14.5, z: 5, w: 3, d: 8 },
  { id: 'wing-management', name: 'Management Offices', kind: 'service', x: 19, z: 5, w: 4, d: 8 },
  { id: 'wing-maintenance', name: 'Maintenance', kind: 'service', x: -14.5, z: 14.5, w: 13, d: 5 },
  { id: 'wing-storage', name: 'Storage', kind: 'service', x: -2.5, z: 14.5, w: 9, d: 5 },
  { id: 'wing-break', name: 'Staff Break Room', kind: 'service', x: 7, z: 14.5, w: 8, d: 5 },
  { id: 'wing-av', name: 'Event & AV Store', kind: 'service', x: 16.5, z: 14.5, w: 9, d: 5 },
  { id: 'wing-corridor-north', name: 'North Corridor', kind: 'circulation', x: 1.5, z: -0.5, w: 39, d: 3 },
  { id: 'wing-corridor-south', name: 'South Corridor', kind: 'circulation', x: 1.5, z: 10.5, w: 39, d: 3 },
  { id: 'wing-connector', name: 'West Connector', kind: 'circulation', x: -17, z: 5, w: 4, d: 14 },
  { id: 'wing-entry', name: 'Amenity Wing Entrance', kind: 'circulation', x: -20, z: 5, w: 4, d: 6 },
] as const;

type CutSide = 'north' | 'south' | 'east' | 'west';

export function buildResortWing(): AmenityInterior {
  const group = new THREE.Group();
  group.name = 'resortWingGroup';

  const wallMat = new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.86 });
  const wainscotMat = new THREE.MeshStandardMaterial({ color: COLORS.wainscot, roughness: 0.62 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: COLORS.stone, roughness: 0.5 });
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(COLORS.sage, 12), roughness: 0.46 });
  const brassMat = new THREE.MeshStandardMaterial({ color: COLORS.brass, roughness: 0.3, metalness: 0.78 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: COLORS.walnut, roughness: 0.58 });
  const darkMat = new THREE.MeshStandardMaterial({ color: COLORS.dark, roughness: 0.55 });
  const linenMat = new THREE.MeshStandardMaterial({ color: COLORS.linen, roughness: 0.82 });
  const sageMat = new THREE.MeshStandardMaterial({ color: COLORS.sage, roughness: 0.68 });
  const clayMat = new THREE.MeshStandardMaterial({ color: COLORS.clay, roughness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: COLORS.steel, roughness: 0.32, metalness: 0.72 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: COLORS.rubber, roughness: 0.9 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: COLORS.glass,
    roughness: 0.08,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xb9d0d4, roughness: 0.05, metalness: 0.9 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3dc,
    emissive: 0xffdfae,
    emissiveIntensity: 1.2,
    roughness: 0.42,
  });
  const waterMat = new THREE.MeshStandardMaterial({ color: COLORS.water, roughness: 0.2, metalness: 0.1 });

  // ── Floor and raycast plane ─────────────────────────────────────────────
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  group.add(groundRaycastPlane);

  const cutWalls: Record<CutSide, THREE.Object3D[]> = { north: [], south: [], east: [], west: [] };
  const cutAdd = (side: CutSide, mesh: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) =>
    cutWalls[side].push(add(group, mesh, x, y, z, ry));

  const blockers: { x: number; z: number; hw: number; hd: number }[] = [];
  const block = (x: number, z: number, hw: number, hd: number) => blockers.push({ x, z, hw, hd });

  const seats: AmenitySeat[] = [];
  const anchors: AmenityAnchor[] = [];
  const sign = (label: string, sub: string, accent: string, x: number, y: number, z: number, ry: number, width = 2.6) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, width / 4),
      new THREE.MeshBasicMaterial({
        map: signTexture(label, sub, accent),
        transparent: true,
        side: THREE.DoubleSide,
      })
    );
    add(group, mesh, x, y, z, ry);
    return mesh;
  };

  // ── Shell ───────────────────────────────────────────────────────────────
  cutAdd('north', cast(box(HALF_X * 2, WALL_H, WALL_T, wallMat)), 0, WALL_H / 2, -HALF_Z);
  cutAdd('south', cast(box(HALF_X * 2, WALL_H, WALL_T, wallMat)), 0, WALL_H / 2, HALF_Z);
  cutAdd('east', cast(box(WALL_T, WALL_H, HALF_Z * 2, wallMat)), HALF_X, WALL_H / 2, 0);

  // West wall, split around the double entrance door at z = 5.
  for (const [z0, z1] of [
    [-HALF_Z, ENTRY_Z - ENTRY_HALF],
    [ENTRY_Z + ENTRY_HALF, HALF_Z],
  ] as const) {
    cutAdd('west', cast(box(WALL_T, WALL_H, z1 - z0, wallMat)), -HALF_X, WALL_H / 2, (z0 + z1) / 2);
  }
  cutAdd('west', cast(box(WALL_T, WALL_H - 2.95, ENTRY_HALF * 2, wallMat)), -HALF_X, 2.95 + (WALL_H - 2.95) / 2, ENTRY_Z);

  // Double glazed doors, hinged open toward the vestibule.
  for (const side of [-1, 1] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(-HALF_X + 0.08, 0, ENTRY_Z + side * ENTRY_HALF);
    const leaf = add(pivot, cast(box(0.06, 2.9, ENTRY_HALF, glassMat)), 0, 1.45, (-side * ENTRY_HALF) / 2);
    leaf.rotation.y = 0;
    add(pivot, box(0.12, 0.09, ENTRY_HALF, brassMat), 0, 2.92, (-side * ENTRY_HALF) / 2);
    add(pivot, box(0.1, 0.3, 0.06, brassMat), 0.1, 1.15, -side * 0.18);
    pivot.rotation.y = side * -1.25;
    group.add(pivot);
  }

  // Wainscot along the public shell, clear of the doorway.
  cutAdd('north', box(HALF_X * 2 - 0.4, 1.05, 0.04, wainscotMat), 0, 0.55, -HALF_Z + 0.15);
  cutAdd('south', box(HALF_X * 2 - 0.4, 1.05, 0.04, wainscotMat), 0, 0.55, HALF_Z - 0.15);
  cutAdd('east', box(0.04, 1.05, HALF_Z * 2 - 0.4, wainscotMat), HALF_X - 0.15, 0.55, 0);
  for (const [z0, z1] of [
    [-HALF_Z + 0.2, ENTRY_Z - ENTRY_HALF],
    [ENTRY_Z + ENTRY_HALF, HALF_Z - 0.2],
  ] as const) {
    cutAdd('west', box(0.04, 1.05, z1 - z0, wainscotMat), -HALF_X + 0.15, 0.55, (z0 + z1) / 2);
  }

  // ── Interior walls with doorways ───────────────────────────────────────
  const buildWallX = (z: number, x0: number, x1: number, openings: { at: number; width: number }[]) => {
    const sorted = [...openings].sort((a, b) => a.at - b.at);
    let cursor = x0;
    for (const opening of sorted) {
      const start = opening.at - opening.width / 2;
      const end = opening.at + opening.width / 2;
      if (start > cursor) {
        const w = start - cursor;
        add(group, cast(box(w, WALL_H, WALL_T, wallMat)), (cursor + start) / 2, WALL_H / 2, z);
        block((cursor + start) / 2, z, w / 2, WALL_T / 2);
        add(group, box(w, 1.05, 0.04, wainscotMat), (cursor + start) / 2, 0.55, z + 0.14);
      }
      add(group, cast(box(opening.width, WALL_H - DOOR_H, WALL_T, wallMat)), opening.at, DOOR_H + (WALL_H - DOOR_H) / 2, z);
      cursor = end;
    }
    if (cursor < x1) {
      const w = x1 - cursor;
      add(group, cast(box(w, WALL_H, WALL_T, wallMat)), (cursor + x1) / 2, WALL_H / 2, z);
      block((cursor + x1) / 2, z, w / 2, WALL_T / 2);
      add(group, box(w, 1.05, 0.04, wainscotMat), (cursor + x1) / 2, 0.55, z + 0.14);
    }
  };

  const buildWallZ = (x: number, z0: number, z1: number, openings: { at: number; width: number }[] = []) => {
    const sorted = [...openings].sort((a, b) => a.at - b.at);
    let cursor = z0;
    for (const opening of sorted) {
      const start = opening.at - opening.width / 2;
      const end = opening.at + opening.width / 2;
      if (start > cursor) {
        const d = start - cursor;
        add(group, cast(box(WALL_T, WALL_H, d, wallMat)), x, WALL_H / 2, (cursor + start) / 2);
        block(x, (cursor + start) / 2, WALL_T / 2, d / 2);
      }
      add(group, cast(box(WALL_T, WALL_H - DOOR_H, opening.width, wallMat)), x, DOOR_H + (WALL_H - DOOR_H) / 2, opening.at);
      cursor = end;
    }
    if (cursor < z1) {
      const d = z1 - cursor;
      add(group, cast(box(WALL_T, WALL_H, d, wallMat)), x, WALL_H / 2, (cursor + z1) / 2);
      block(x, (cursor + z1) / 2, WALL_T / 2, d / 2);
    }
  };

  // North row south wall (z = -2): fitness, spa, salon, community.
  buildWallX(-2, -21, 21, [
    { at: -15, width: 2.4 },
    { at: -4.5, width: 2.0 },
    { at: 3.5, width: 2.0 },
    { at: 14.5, width: 2.6 },
  ]);
  // North row dividers.
  buildWallZ(-8.5, -17, -2);
  buildWallZ(-0.5, -17, -2);
  buildWallZ(7.5, -17, -2);

  // Middle row north wall (z = 1) with every room door.
  buildWallX(1, -14, 21, [
    { at: -11.5, width: 2.0 },
    { at: -5.5, width: 2.0 },
    { at: 0.5, width: 2.0 },
    { at: 5, width: 1.6 },
    { at: 10.5, width: 1.8 },
    { at: 14.5, width: 1.8 },
    { at: 18, width: 1.9 },
  ]);
  // Middle row dividers and rear wall.
  for (const x of [-8.5, -2.5, 3.5, 8.5, 12.5, 16.5]) buildWallZ(x, 1, 9);
  buildWallX(9, -14, 21, []);
  buildWallZ(21, 1, 9);

  // South row north wall (z = 12).
  buildWallX(12, -21, 21, [
    { at: -14.5, width: 2.4 },
    { at: -2.5, width: 2.2 },
    { at: 7, width: 2.2 },
    { at: 16.5, width: 2.2 },
  ]);
  for (const x of [-7.5, 2.5, 11.5]) buildWallZ(x, 12, 17);

  // West connector walls: solid north/south of the vestibule opening.
  buildWallZ(-19, -2, 2);
  buildWallZ(-19, 8, 12);
  // Vestibule north and south walls.
  buildWallX(2, -22, -19, []);
  buildWallX(8, -22, -19, []);

  // Open door leaves beside each opening, so thresholds read as real doors.
  const doorLeaf = (x: number, z: number, width: number, ry: number, accent = brassMat) => {
    add(group, box(width, 2.4, 0.06, walnutMat), x, 1.2, z, ry);
    add(group, box(width, 0.1, 0.1, accent), x, 2.42, z, ry);
    add(group, box(0.12, 0.12, 0.1, brassMat), x + Math.cos(ry) * (width / 2 - 0.15), 1.05, z - Math.sin(ry) * (width / 2 - 0.15));
  };
  doorLeaf(-16.2, -2, 0.95, -1.25);
  doorLeaf(-5.5, -2, 0.85, -1.25);
  doorLeaf(2.5, -2, 0.85, -1.25);
  doorLeaf(13.2, -2, 1.0, -1.25);
  doorLeaf(-12.5, 1, 0.85, 1.9);
  doorLeaf(-6.5, 1, 0.85, 1.9);
  doorLeaf(-0.5, 1, 0.85, 1.9);
  doorLeaf(5.1, 1, 0.8, 1.9);
  doorLeaf(9.6, 1, 0.75, 1.9);
  doorLeaf(13.6, 1, 0.75, 1.9);
  doorLeaf(17.6, 1, 0.8, 1.9);
  doorLeaf(-15.7, 12, 1.0, -1.25);
  doorLeaf(-3.6, 12, 0.9, -1.25);
  doorLeaf(5.9, 12, 0.9, -1.25);
  doorLeaf(15.4, 12, 0.9, -1.25);

  // Room signage, on the corridor face above each door.
  const signNorthRow = (label: string, sub: string, accent: string, x: number) =>
    sign(label, sub, accent, x, 3.05, -1.82, 0);
  signNorthRow('FITNESS CENTRE', 'STRENGTH · CARDIO', '#7fae8b', -15);
  signNorthRow('SPA', 'TREATMENTS · STEAM', '#c9a24a', -4.5);
  signNorthRow('BEAUTY SALON', 'HAIR · NAILS', '#c98a9a', 3.5);
  signNorthRow('COMMUNITY ROOM', 'EVENTS · MEETINGS', '#7f9ec4', 14.5);

  const signMiddleRow = (label: string, sub: string, accent: string, x: number) =>
    sign(label, sub, accent, x, 3.0, 0.82, Math.PI);
  signMiddleRow('MEN', 'LOCKERS · SHOWERS', '#6f93b0', -11.5);
  signMiddleRow('WOMEN', 'LOCKERS · SHOWERS', '#a888b8', -5.5);
  signMiddleRow('LAUNDRY', 'WASH · DRY · FOLD', '#7fa8a4', 0.5);
  signMiddleRow('RESTROOMS', 'WING FACILITIES', '#8a9a8f', 5);
  signMiddleRow('HOUSEKEEPING', 'LINEN · SUPPLIES', '#b09a6a', 10.5);
  signMiddleRow('STAFF OFFICES', 'RESORT OPERATIONS', '#8a9ab0', 14.5);
  signMiddleRow('MANAGEMENT', 'GENERAL MANAGER', '#b08a6a', 18);

  const signSouthRow = (label: string, sub: string, accent: string, x: number) =>
    sign(label, sub, accent, x, 3.02, 11.82, Math.PI);
  signSouthRow('MAINTENANCE', 'ENGINEERING', '#b0806a', -14.5);
  signSouthRow('STORAGE', 'RESORT STORES', '#9a9a8a', -2.5);
  signSouthRow('STAFF BREAK', 'TEAM ROOM', '#8aa88a', 7);
  signSouthRow('EVENT STORE', 'AV · FURNITURE', '#8a8ab0', 16.5);

  sign('RESORT AMENITIES', 'FITNESS · SPA · SALON · EVENTS', '#c9a24a', -21.82, 2.7, ENTRY_Z, Math.PI / 2, 3.4);

  // ── Fitness centre ─────────────────────────────────────────────────────
  for (const x of [-19, -16.4, -13.8]) {
    add(group, cast(box(1.1, 0.28, 2.2, darkMat)), x, 0.32, -15.2);
    add(group, cast(box(0.9, 0.9, 0.16, darkMat)), x, 1.35, -16.2);
    add(group, box(0.75, 0.06, 1.7, rubberMat), x, 0.48, -15.0);
    block(x, -15.2, 0.62, 1.2);
  }
  // Mirror wall.
  add(group, box(0.05, 2.4, 11.8, mirrorMat), -20.8, 1.5, -9.4);
  add(group, box(0.04, 0.08, 11.8, brassMat), -20.78, 2.72, -9.4);
  // Dumbbell rack and benches.
  add(group, cast(box(0.8, 1.0, 4.0, steelMat)), -9.8, 0.5, -12.2);
  for (let i = 0; i < 5; i += 1) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 12), darkMat), -9.8, 1.08, -13.6 + i * 0.7);
  }
  block(-9.8, -12.2, 0.5, 2.1);
  for (const [x, z] of [
    [-18, -9],
    [-13.5, -9],
  ] as const) {
    add(group, cast(box(1.9, 0.16, 0.6, rubberMat)), x, 0.55, z);
    add(group, box(0.12, 0.55, 0.5, steelMat), x - 0.8, 0.28, z);
    add(group, box(0.12, 0.55, 0.5, steelMat), x + 0.8, 0.28, z);
    block(x, z, 1.0, 0.4);
  }
  add(group, box(2.4, 0.02, 2.0, new THREE.MeshStandardMaterial({ color: 0x6d8574, roughness: 0.95 })), -19.5, 0.015, -4.5);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 16), waterMat), -10.6, 0.9, -3.0);
  add(group, box(0.6, 0.9, 0.6, steelMat), -10.6, 0.45, -3.0);
  block(-10.6, -3.0, 0.35, 0.35);
  add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), sageMat), -20.2, 1.2, -3.6);

  // ── Spa ────────────────────────────────────────────────────────────────
  add(group, cast(box(1.8, 0.95, 0.8, walnutMat)), -2.0, 0.48, -3.6);
  add(group, box(2.0, 0.06, 0.9, stoneMat), -2.0, 0.98, -3.6);
  block(-2.0, -3.6, 0.9, 0.45);
  for (const z of [-13.6, -9.6, -5.6]) {
    add(group, cast(box(1.1, 0.55, 2.2, linenMat)), -6.8, 0.36, z);
    add(group, box(0.9, 0.12, 0.5, linenMat), -6.8, 0.68, z + 0.7);
    add(group, box(0.5, 0.4, 0.5, walnutMat), -6.8, 0.2, z - 0.9);
    block(-6.8, z, 0.6, 1.15);
  }
  // Steam room in the north-east corner.
  add(group, box(0.06, 2.6, 3.0, glassMat), -3.0, 1.3, -13.4);
  add(group, box(1.6, 2.6, 0.06, glassMat), -3.8, 1.3, -11.9);
  add(group, box(1.6, 0.08, 0.08, brassMat), -3.8, 2.6, -11.9);
  add(group, box(1.6, 0.42, 0.5, stoneMat), -3.8, 0.21, -14.4);
  block(-3.0, -13.4, 0.1, 1.5);
  block(-3.8, -11.9, 0.8, 0.1);
  block(-3.8, -14.4, 0.8, 0.28);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 12), glowMat), -1.6, 0.25, -12.2);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.5, 12), clayMat), -7.5, 0.25, -3.4);
  add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), sageMat), -7.5, 0.8, -3.4);
  block(-7.5, -3.4, 0.35, 0.35);

  // ── Beauty salon ───────────────────────────────────────────────────────
  add(group, box(5.8, 2.2, 0.05, mirrorMat), 3.5, 1.55, -16.7);
  for (const x of [1.3, 3.5, 5.7]) {
    add(group, cast(box(0.62, 0.1, 0.62, darkMat)), x, 0.55, -15.2);
    add(group, box(0.1, 0.55, 0.1, steelMat), x, 0.28, -15.2);
    add(group, box(0.56, 1.0, 0.12, darkMat), x, 1.05, -15.85);
    add(group, box(0.6, 0.06, 0.55, stoneMat), x, 0.78, -14.6);
    block(x, -15.2, 0.36, 0.38);
    seats.push({
      id: `salon-${x}`,
      label: 'Salon chair',
      seatPos: { x, y: 0.6, z: -15.2 },
      approachPos: { x, z: -14.2 },
      facingYaw: Math.PI,
    });
  }
  for (const z of [-9.5, -11.5]) {
    add(group, cast(box(0.9, 0.85, 1.5, stoneMat)), 6.3, 0.43, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.25 })), 6.3, 0.92, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), brassMat), 6.3, 1.05, z - 0.35);
    block(6.3, z, 0.5, 0.8);
  }
  add(group, cast(box(1.8, 0.95, 0.7, walnutMat)), 1.2, 0.48, -3.4);
  add(group, box(2.0, 0.06, 0.78, stoneMat), 1.2, 0.98, -3.4);
  block(1.2, -3.4, 1.0, 0.4);
  add(group, box(0.4, 1.8, 2.4, walnutMat), 0.55, 0.9, -8.5);
  block(0.55, -8.5, 0.25, 1.25);

  // ── Community / event room ─────────────────────────────────────────────
  add(group, cast(box(5.4, 0.5, 1.8, walnutMat)), 14.5, 0.25, -16.2);
  add(group, box(5.8, 0.08, 2.0, stoneMat), 14.5, 0.54, -16.2);
  block(14.5, -16.2, 2.8, 1.0);
  add(group, box(5.0, 2.2, 0.05, darkMat), 14.5, 2.2, -16.75);
  add(group, box(5.2, 0.1, 0.12, brassMat), 14.5, 3.3, -16.72);
  for (const [x, z] of [
    [11.2, -11.5],
    [14.5, -11.5],
    [17.8, -11.5],
    [11.2, -7.5],
    [14.5, -7.5],
    [17.8, -7.5],
  ] as const) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 20), walnutMat), x, 0.74, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.72, 10), darkMat), x, 0.36, z);
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const cx = x + Math.cos(angle) * 1.25;
      const cz = z + Math.sin(angle) * 1.25;
      add(group, cast(box(0.44, 0.08, 0.44, linenMat)), cx, 0.46, cz);
      add(group, box(0.06, 0.46, 0.06, steelMat), cx, 0.23, cz);
      block(cx, cz, 0.24, 0.24);
    }
    block(x, z, 0.9, 0.9);
  }
  // Buffet run along the east wall.
  add(group, cast(box(0.8, 0.95, 6.4, walnutMat)), 20.3, 0.48, -8.6);
  add(group, box(0.9, 0.06, 6.6, stoneMat), 20.3, 0.98, -8.6);
  for (let i = 0; i < 3; i += 1) {
    add(group, box(0.5, 0.12, 1.1, steelMat), 20.3, 1.05, -10.6 + i * 2.0);
  }
  block(20.3, -8.6, 0.45, 3.3);

  // ── Men's locker room ──────────────────────────────────────────────────
  const lockerBank = (x: number, z: number, hw: number, hd: number, ry = 0) => {
    add(group, cast(box(hw * 2, 2.05, hd * 2, sageMat)), x, 1.02, z, ry);
    for (let i = -1; i <= 1; i += 1) {
      add(group, box(0.04, 1.9, 0.03, walnutMat), x + i * (hw / 1.6), 1.02, z + hd + 0.02, ry);
      add(group, box(0.1, 0.02, 0.02, brassMat), x + i * (hw / 1.6), 1.15, z + hd + 0.05, ry);
    }
    block(x, z, hw, hd);
  };
  lockerBank(-13.55, 5.0, 0.3, 2.6);
  lockerBank(-9.45, 5.0, 0.3, 2.6);
  add(group, cast(box(1.8, 0.12, 0.5, walnutMat)), -11.5, 0.48, 5.0);
  add(group, box(0.08, 0.46, 0.4, steelMat), -12.3, 0.24, 5.0);
  add(group, box(0.08, 0.46, 0.4, steelMat), -10.7, 0.24, 5.0);
  block(-11.5, 5.0, 1.0, 0.34);
  for (const x of [-13.4, -11.5, -9.6]) {
    add(group, box(0.06, 2.1, 1.1, glassMat), x, 1.05, 8.2);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8), steelMat), x + 0.4, 1.7, 7.9);
    block(x, 8.2, 0.1, 0.6);
  }
  add(group, box(1.6, 0.06, 0.5, stoneMat), -11.5, 0.9, 8.6);
  block(-11.5, 8.6, 0.8, 0.3);

  // ── Women's locker room ────────────────────────────────────────────────
  lockerBank(-7.55, 5.0, 0.3, 2.6);
  lockerBank(-3.45, 5.0, 0.3, 2.6);
  add(group, cast(box(1.8, 0.12, 0.5, walnutMat)), -5.5, 0.48, 5.0);
  add(group, box(0.08, 0.46, 0.4, steelMat), -6.3, 0.24, 5.0);
  add(group, box(0.08, 0.46, 0.4, steelMat), -4.7, 0.24, 5.0);
  block(-5.5, 5.0, 1.0, 0.34);
  for (const x of [-7.4, -5.5, -3.6]) {
    add(group, box(0.06, 2.1, 1.1, glassMat), x, 1.05, 8.2);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8), steelMat), x + 0.4, 1.7, 7.9);
    block(x, 8.2, 0.1, 0.6);
  }
  add(group, box(1.6, 0.06, 0.5, stoneMat), -5.5, 0.9, 8.6);
  block(-5.5, 8.6, 0.8, 0.3);

  // ── Laundry ────────────────────────────────────────────────────────────
  for (const [x, z, dryer] of [
    [-1.4, 2.4, false],
    [2.0, 2.4, false],
    [-1.4, 4.0, false],
    [2.2, 5.8, true],
    [2.2, 7.2, true],
  ] as const) {
    add(group, cast(box(0.9, 1.1, 0.9, steelMat)), x, 0.55, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 18), darkMat), x, 0.62, z + 0.47);
    add(group, box(0.7, 0.1, 0.05, darkMat), x, 1.0, z + 0.47);
    block(x, z, 0.5, 0.5);
    if (dryer) add(group, box(0.8, 0.3, 0.05, steelMat), x, 1.15, z + 0.47);
  }
  add(group, cast(box(1.8, 0.85, 1.0, stoneMat)), -0.9, 0.42, 6.6);
  add(group, box(1.85, 0.06, 1.05, steelMat), -0.9, 0.88, 6.6);
  block(-0.9, 6.6, 0.9, 0.55);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.8, 12), clayMat), -1.6, 0.4, 8.2);
  block(-1.6, 8.2, 0.4, 0.4);
  add(group, box(0.06, 1.0, 0.8, mirrorMat), 2.8, 1.7, 3.9);

  // ── Wing restrooms ─────────────────────────────────────────────────────
  for (const z of [7.8]) {
    for (const x of [4.6, 6.0, 7.4]) {
      add(group, cast(box(1.25, 2.0, 0.06, linenMat)), x, 1.0, z);
      add(group, box(0.55, 0.4, 0.45, new THREE.MeshStandardMaterial({ color: 0xf8fbfa, roughness: 0.22 })), x, 0.3, z - 0.35);
      block(x, z - 0.35, 0.3, 0.3);
    }
  }
  add(group, box(0.06, 2.0, 4.2, linenMat), 4.0, 1.0, 7.8);
  add(group, box(1.2, 0.8, 0.55, stoneMat), 7.2, 0.4, 2.2);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.08, 16), new THREE.MeshStandardMaterial({ color: 0xf8fbfa, roughness: 0.2 })), 6.9, 0.84, 2.2);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.08, 16), new THREE.MeshStandardMaterial({ color: 0xf8fbfa, roughness: 0.2 })), 7.5, 0.84, 2.2);
  add(group, box(1.1, 0.8, 0.04, mirrorMat), 7.2, 1.6, 1.86);
  block(7.2, 2.2, 0.64, 0.32);

  // ── Housekeeping ───────────────────────────────────────────────────────
  for (const z of [5.2, 6.4, 7.6]) {
    add(group, cast(box(1.4, 1.8, 0.5, steelMat)), 10.2, 0.9, z);
    for (let i = 0; i < 3; i += 1) add(group, box(1.3, 0.04, 0.45, darkMat), 10.2, 0.5 + i * 0.55, z);
    block(10.2, z, 0.7, 0.3);
  }
  add(group, cast(box(0.8, 1.0, 1.3, sageMat)), 9.4, 0.5, 3.0);
  add(group, box(0.5, 0.5, 0.5, linenMat), 9.4, 1.2, 3.0);
  block(9.4, 3.0, 0.45, 0.7);
  add(group, box(0.9, 1.2, 0.7, linenMat), 11.5, 0.6, 3.4);
  block(11.5, 3.4, 0.5, 0.4);

  // ── Staff offices ──────────────────────────────────────────────────────
  for (const z of [3.2, 6.4]) {
    add(group, cast(box(1.4, 0.08, 0.9, walnutMat)), 15.8, 0.74, z);
    add(group, box(0.1, 0.72, 0.8, steelMat), 15.8, 0.37, z + 0.1);
    add(group, cast(box(0.48, 0.5, 0.48, darkMat)), 15.8, 1.05, z + 0.1);
    add(group, box(0.5, 0.36, 0.05, new THREE.MeshStandardMaterial({ color: 0x27313a, emissive: 0x3a5a6a, emissiveIntensity: 0.5 })), 15.8, 1.2, z + 0.34);
    block(15.8, z, 0.7, 0.5);
    add(group, cast(box(0.5, 0.08, 0.5, darkMat)), 15.8, 0.44, z - 1.15);
    add(group, box(0.06, 0.44, 0.06, steelMat), 15.8, 0.22, z - 1.15);
    block(15.8, z - 1.15, 0.3, 0.3);
  }
  add(group, box(0.5, 1.4, 1.6, steelMat), 13.2, 0.7, 8.2);
  block(13.2, 8.2, 0.3, 0.85);

  // ── Management ─────────────────────────────────────────────────────────
  add(group, cast(box(1.8, 0.08, 1.1, walnutMat)), 19.9, 0.74, 3.6);
  add(group, box(0.1, 0.72, 1.0, walnutMat), 19.9, 0.37, 3.7);
  add(group, box(0.5, 0.5, 0.5, darkMat), 19.9, 1.05, 3.7);
  block(19.9, 3.6, 0.95, 0.6);
  add(group, cast(box(1.8, 0.78, 1.0, walnutMat)), 19.4, 0.39, 6.6);
  add(group, box(1.9, 0.06, 1.1, stoneMat), 19.4, 0.8, 6.6);
  for (const x of [18.6, 20.2]) {
    add(group, box(0.46, 0.08, 0.46, linenMat), x, 0.46, 6.6);
    add(group, box(0.06, 0.46, 0.06, steelMat), x, 0.23, 6.6);
    block(x, 6.6, 0.26, 0.26);
  }
  block(19.4, 6.6, 0.8, 0.55);
  add(group, box(0.7, 1.7, 0.7, darkMat), 20.5, 0.85, 8.3);
  block(20.5, 8.3, 0.4, 0.4);
  add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), sageMat), 17.4, 1.1, 8.3);

  // ── Maintenance ────────────────────────────────────────────────────────
  add(group, cast(box(7.0, 0.9, 0.9, steelMat)), -16.5, 0.45, 16.2);
  add(group, box(7.1, 0.06, 1.0, walnutMat), -16.5, 0.92, 16.2);
  block(-16.5, 16.2, 3.55, 0.55);
  for (let i = 0; i < 6; i += 1) {
    add(group, box(0.08, 0.3, 0.45, darkMat), -19.2 + i * 1.1, 1.6, 16.7);
  }
  add(group, cast(box(0.7, 1.5, 0.7, clayMat)), -9.4, 0.75, 16.2);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.8, 12), steelMat), -9.4, 1.85, 16.2);
  block(-9.4, 16.2, 0.45, 0.45);
  add(group, box(1.2, 0.08, 1.2, darkMat), -19.4, 0.55, 13.4);
  add(group, box(0.1, 0.55, 1.0, steelMat), -19.4, 0.28, 13.4);
  block(-19.4, 13.4, 0.65, 0.65);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 18), new THREE.MeshStandardMaterial({ color: 0xb04030, roughness: 0.5 })), -17.4, 0.35, 13.3);
  block(-17.4, 13.3, 0.45, 0.45);

  // ── Storage ────────────────────────────────────────────────────────────
  add(group, cast(box(7.4, 2.2, 0.6, steelMat)), -2.5, 1.1, 16.3);
  for (let i = 0; i < 4; i += 1) add(group, box(7.3, 0.05, 0.58, darkMat), -2.5, 0.4 + i * 0.52, 16.3);
  for (let i = 0; i < 5; i += 1) {
    add(group, box(0.7, 0.42, 0.5, clayMat), -5.6 + i * 1.5, 0.68, 16.3);
    add(group, box(0.6, 0.34, 0.45, sageMat), -5.6 + i * 1.5, 1.24, 16.3);
  }
  block(-2.5, 16.3, 3.7, 0.32);
  add(group, cast(box(0.6, 2.1, 3.0, steelMat)), 1.5, 1.05, 14.2);
  for (let i = 0; i < 4; i += 1) add(group, box(0.58, 0.05, 2.9, darkMat), 1.5, 0.4 + i * 0.52, 14.2);
  for (let i = 0; i < 3; i += 1) add(group, box(0.5, 0.36, 0.7, walnutMat), 1.5, 0.7 + i * 0.52, 13.4 + i * 0.8);
  block(1.5, 14.2, 0.32, 1.55);
  add(group, box(1.2, 0.9, 1.0, walnutMat), -5.5, 0.45, 13.4);
  block(-5.5, 13.4, 0.65, 0.55);

  // ── Staff break room ───────────────────────────────────────────────────
  add(group, cast(box(3.2, 0.9, 0.7, sageMat)), 7, 0.45, 16.2);
  add(group, box(3.3, 0.06, 0.8, stoneMat), 7, 0.92, 16.2);
  add(group, box(0.5, 0.05, 0.4, darkMat), 8.1, 0.96, 16.2);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.35, 12), steelMat), 6.4, 1.05, 16.2);
  block(7, 16.2, 1.7, 0.42);
  add(group, cast(box(1.8, 0.08, 0.9, walnutMat)), 4.8, 0.74, 13.4);
  add(group, box(0.1, 0.72, 0.8, steelMat), 4.8, 0.37, 13.4);
  block(4.8, 13.4, 0.95, 0.5);
  for (const [x, z] of [
    [4.15, 13.4],
    [5.45, 13.4],
    [4.8, 14.3],
    [4.8, 12.5],
  ] as const) {
    add(group, box(0.42, 0.08, 0.42, linenMat), x, 0.46, z);
    add(group, box(0.06, 0.46, 0.06, steelMat), x, 0.23, z);
    block(x, z, 0.24, 0.24);
  }
  add(group, cast(box(2.4, 0.62, 0.9, sageMat)), 9.4, 0.31, 13.2);
  add(group, box(2.5, 0.5, 0.2, sageMat), 9.4, 0.75, 12.8);
  block(9.4, 13.2, 1.25, 0.55);
  for (const x of [9.4, 10.3]) {
    add(group, box(0.6, 1.9, 0.45, sageMat), x, 0.95, 15.9);
    block(x, 15.9, 0.32, 0.26);
  }

  // ── Event / AV store ───────────────────────────────────────────────────
  for (const [x, z, w, d] of [
    [13.4, 16.3, 1.5, 0.9],
    [15.2, 16.3, 1.5, 0.9],
    [18.4, 16.3, 1.2, 0.8],
  ] as const) {
    add(group, cast(box(w, 1.1, d, darkMat)), x, 0.55, z);
    add(group, box(w * 0.9, 0.08, d * 0.1, steelMat), x, 0.75, z + d / 2);
    block(x, z, w / 2 + 0.1, d / 2 + 0.1);
  }
  add(group, cast(box(0.5, 1.0, 2.2, steelMat)), 20.4, 0.5, 14.4);
  for (let i = 0; i < 3; i += 1) add(group, box(0.46, 0.06, 2.1, darkMat), 20.4, 0.3 + i * 0.3, 14.4);
  block(20.4, 14.4, 0.35, 1.15);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 16), darkMat), 12.6, 0.35, 13.0);
  block(12.6, 13.0, 0.45, 0.45);
  add(group, box(0.8, 0.8, 0.8, walnutMat), 17.8, 0.4, 13.2);
  block(17.8, 13.2, 0.45, 0.45);

  // ── Seats ──────────────────────────────────────────────────────────────
  for (const x of [11.2, 14.5, 17.8]) {
    seats.push({
      id: `event-${x}`,
      label: 'Event chair',
      seatPos: { x, y: 0.5, z: -7.6 },
      approachPos: { x, z: -5.4 },
      facingYaw: Math.PI,
    });
  }
  for (const z of [-8.2, -6.2]) {
    seats.push({
      id: `spa-lounge-${z}`,
      label: 'Spa lounge',
      seatPos: { x: -2.2, y: 0.5, z },
      approachPos: { x: -3.3, z },
      facingYaw: -Math.PI / 2,
    });
    add(group, cast(box(0.8, 0.42, 1.8, linenMat)), -2.4, 0.3, z);
    block(-2.4, z, 0.45, 0.95);
  }
  for (const x of [4.15, 5.45]) {
    seats.push({
      id: `break-${x}`,
      label: 'Break-room chair',
      seatPos: { x, y: 0.5, z: 13.4 },
      approachPos: { x, z: 12.5 },
      facingYaw: 0,
    });
  }

  // ── Anchors ────────────────────────────────────────────────────────────
  anchors.push(
    {
      id: 'fitness-checkin',
      label: 'Check In at the Fitness Centre',
      hint: 'A day pass, a towel and a locker key. The cardio deck faces the mirrored wall; free weights are to the east.',
      x: -13.2,
      z: -3.0,
      range: 2.5,
    },
    {
      id: 'spa-book',
      label: 'Book a Spa Treatment',
      hint: 'The spa offers a 50-minute massage, a steam session and a quiet lounge. Robes and slippers are in the changing rooms.',
      x: -3.2,
      z: -4.4,
      range: 2.4,
    },
    {
      id: 'salon-reception',
      label: 'Visit the Salon Reception',
      hint: 'Hair, colour and nails by appointment. The styling chairs face the north mirror wall, with two wash basins at the east.',
      x: 1.2,
      z: -4.4,
      range: 2.4,
    },
    {
      id: 'laundry-start',
      label: 'Start a Load of Laundry',
      hint: 'Three washers and three dryers, detergent in the wall dispenser. The folding table is in the middle of the room.',
      x: -0.5,
      z: 5.2,
      range: 2.4,
    },
    {
      id: 'event-book',
      label: 'Book the Community Room',
      hint: 'The community room seats forty at round tables, with a raised stage and a buffet run along the east wall.',
      x: 14.5,
      z: -3.8,
      range: 2.6,
    },
    {
      id: 'maintenance-log',
      label: 'File a Maintenance Log',
      hint: 'The engineering bench holds the day sheet: pool plant, lifts, lighting and the boiler are all on the round.',
      x: -16.5,
      z: 14.9,
      range: 2.5,
    },
    {
      id: 'storage-collect',
      label: 'Collect from Stores',
      hint: 'Shelving is racked by floor: linen, guest amenities, event furniture and spare fixtures, signed out on the clipboard.',
      x: -2.5,
      z: 15.0,
      range: 2.6,
    },
    {
      id: 'housekeeping-station',
      label: 'Use the Housekeeping Station',
      hint: 'Carts are loaded with fresh linen and amenities before each round. Linen chutes return soiled stock to the laundry.',
      x: 10.5,
      z: 6.0,
      range: 2.4,
    },
    {
      id: 'staff-roster',
      label: 'Check the Staff Roster',
      hint: 'The roster covers the front desk, housekeeping, engineering and the amenity wing across all three shifts.',
      x: 14.5,
      z: 7.8,
      range: 2.4,
    },
    {
      id: 'management-office',
      label: 'Visit the Management Office',
      hint: 'The general manager keeps the resort ledger here: occupancy, resident suites, guest rooms and the amenity schedule.',
      x: 19,
      z: 4.6,
      range: 2.5,
    },
    {
      id: 'locker-men',
      label: 'Use the Men\u2019s Changing Room',
      hint: 'Lockers, benches and three showers. Towels are stacked at the vanity; used linen goes in the hamper by the door.',
      x: -11.5,
      z: 3.4,
      range: 2.4,
    },
    {
      id: 'locker-women',
      label: 'Use the Women\u2019s Changing Room',
      hint: 'Lockers, benches and three showers. Towels are stacked at the vanity; used linen goes in the hamper by the door.',
      x: -5.5,
      z: 3.4,
      range: 2.4,
    },
  );

  // ── Lighting coves ─────────────────────────────────────────────────────
  for (const [x, z] of [
    [-15, -9],
    [-4.5, -9],
    [3.5, -9],
    [14.5, -9],
    [-11.5, 5],
    [-5.5, 5],
    [0.5, 5],
    [6, 5],
    [10.5, 5],
    [14.5, 5],
    [19, 5],
    [-14.5, 14.5],
    [-2.5, 14.5],
    [7, 14.5],
    [16.5, 14.5],
    [0, -0.5],
    [0, 10.5],
  ] as const) {
    add(group, box(2.2, 0.05, 0.28, glowMat), x, WALL_H - 0.12, z);
  }
  for (const [x, z] of [
    [-15, -0.5],
    [3.5, -0.5],
    [14.5, -0.5],
    [-5.5, 10.5],
    [7, 10.5],
  ] as const) {
    add(group, box(0.28, 0.05, 1.5, glowMat), x, WALL_H - 0.12, z);
  }

  // ── Collision ──────────────────────────────────────────────────────────
  function isWalkable(x: number, z: number, radius = 0.28) {
    // Entry strip beyond the west doors, so the player can walk back to the lobby.
    if (x >= -HALF_X - 0.75 && x <= -HALF_X + 0.3 && Math.abs(z - ENTRY_Z) < ENTRY_HALF - 0.15) {
      return true;
    }
    if (
      x < -HALF_X + WALL_T + 0.24 + radius ||
      x > HALF_X - WALL_T - 0.24 - radius ||
      z < -HALF_Z + WALL_T + 0.24 + radius ||
      z > HALF_Z - WALL_T - 0.24 - radius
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

  function update(_elapsed: number, _delta: number, _px: number, _pz: number) {
    // Static interior; the renderer owns door motion for the lobby side.
  }

  return {
    group,
    groundRaycastPlane,
    entrancePos: { x: -20.4, z: ENTRY_Z },
    exitTo: 'lobby',
    // The lobby door is on the west wall, so the renderer tests x, not z.
    exitSide: 'west',
    exitLine: -21.4,
    exitHalfWidth: ENTRY_HALF - 0.2,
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
