import * as THREE from 'three';
import { createDoorRig, doorsBlockPoint, type DoorRig } from '../doorRig';
import { buildInteriorCeiling } from '../interiorOcclusion';
import { createWallCutaway, type WallCutState } from '../wallCutaway';
import {
  CORES,
  LEVELS,
  RESIDENTIAL_ANNEXES,
  levelByNumber,
  levelPlates,
  levelSpaces,
} from '../../../shared/resort-architecture.mjs';
import { roomNumberForSlot } from '../../../shared/hotel-layout.mjs';
import {
  housekeepingDoorId,
  suiteDoorId,
} from '../../../shared/doors.mjs';
import type { AmenityInterior, AmenitySeat, AmenityAnchor } from '../amenityInterior';
import type {
  HotelLobbyHandles,
  HotelHallwayHandles,
  HallwayDoorSlot,
  HotelSeat,
  RooftopAnchor,
  RooftopHandles,
  RooftopSeat,
} from './types';
import type { ActiveResident } from '../types';

/**
 * LoftLife Meridian — construction set.
 *
 * Every interior below is generated from shared/resort-architecture.mjs, the
 * same data the drawings and the building directory read. The old building's
 * hand-authored interiors are gone; this module is the only builder for the
 * hotel, the gaming floor, the residential galleries and the roof.
 *
 * The interiors keep the engine's per-location container model: each location
 * is a real part of the plan (its own rooms and walls), entered through a
 * modelled doorway from the level it belongs to.
 */

type Rect = { x: number; z: number; w: number; d: number };

const PALETTE = {
  marble: 0xefe9dd,
  marbleDark: 0xdfd5c2,
  limestone: 0xd8cdba,
  terrazzo: 0xe8e2d6,
  oak: 0xa97b4b,
  walnut: 0x53361f,
  teak: 0x8a5c34,
  brass: 0xd4af5a,
  bronze: 0x9a7340,
  charcoal: 0x272b31,
  ink: 0x151820,
  glass: 0xbfe0e6,
  sage: 0x6f8570,
  forest: 0x2f4a3f,
  blush: 0xb98a86,
  terracotta: 0xb9784f,
  water: 0x2fa9b8,
  waterDeep: 0x156b7c,
  linen: 0xf4efe4,
  greenery: 0x3f6b46,
};

function material(color: number, options: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...options });
}

const MAT = {
  floor: material(PALETTE.marble, { roughness: 0.3, metalness: 0.04 }),
  floorWarm: material(PALETTE.terrazzo, { roughness: 0.5 }),
  deck: material(PALETTE.limestone, { roughness: 0.72 }),
  wall: material(0xe9e2d5, { roughness: 0.82 }),
  wallDark: material(0x33373d, { roughness: 0.66 }),
  walnut: material(PALETTE.walnut, { roughness: 0.46 }),
  oak: material(PALETTE.oak, { roughness: 0.55 }),
  brass: material(PALETTE.brass, { roughness: 0.24, metalness: 0.82 }),
  bronze: material(PALETTE.bronze, { roughness: 0.35, metalness: 0.6 }),
  stone: material(PALETTE.limestone, { roughness: 0.68 }),
  charcoal: material(PALETTE.charcoal, { roughness: 0.6 }),
  glass: new THREE.MeshPhysicalMaterial({
    color: PALETTE.glass,
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.34,
  }),
  water: new THREE.MeshPhysicalMaterial({
    color: PALETTE.water,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.88,
  }),
  fabricSage: material(PALETTE.sage, { roughness: 0.86 }),
  fabricLinen: material(PALETTE.linen, { roughness: 0.9 }),
  fabricForest: material(PALETTE.forest, { roughness: 0.86 }),
  fabricBlush: material(PALETTE.blush, { roughness: 0.9 }),
  greenery: material(PALETTE.greenery, { roughness: 0.82 }),
  bulb: new THREE.MeshStandardMaterial({
    color: 0xfff1cf,
    emissive: 0xffc97a,
    emissiveIntensity: 1.3,
    roughness: 0.5,
  }),
  screen: new THREE.MeshStandardMaterial({
    color: 0x14334a,
    emissive: 0x2f83b8,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  }),
};

const CEILING: Record<number, number> = {};
for (const level of LEVELS) CEILING[level.number] = level.height - 0.12;

function cast<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(w: number, h: number, d: number, mat: THREE.Material) {
  return cast(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
}

function place<T extends THREE.Object3D>(
  parent: THREE.Object3D,
  object: T,
  x = 0,
  y = 0,
  z = 0,
  ry = 0
): T {
  object.position.set(x, y, z);
  object.rotation.y = ry;
  parent.add(object);
  return object;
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
  y?: number;
  yaw: number;
  kind: 'sofa' | 'chair' | 'lounger' | 'bench';
}

interface AnchorSpec {
  id: string;
  label: string;
  hint: string;
  x: number;
  z: number;
  range?: number;
  /** A real serving point: using it restores hunger (meal) or thirst (drink). */
  serves?: 'meal' | 'drink' | 'both';
}

/* ─────────────────────────── furniture ─────────────────────────── */

function sofa(mat: THREE.Material = MAT.fabricSage): THREE.Group {
  const g = new THREE.Group();
  const base = box(2.1, 0.34, 0.86, mat);
  base.position.y = 0.32;
  g.add(base);
  const back = box(2.1, 0.55, 0.2, mat);
  back.position.set(0, 0.7, -0.33);
  back.rotation.x = -0.12;
  g.add(back);
  for (const side of [-1, 1]) {
    const arm = box(0.18, 0.32, 0.86, mat);
    arm.position.set(side * 0.96, 0.55, 0);
    g.add(arm);
  }
  for (const x of [-0.5, 0.5]) {
    const cushion = box(0.88, 0.14, 0.72, MAT.fabricLinen);
    cushion.position.set(x, 0.52, 0.02);
    g.add(cushion);
  }
  for (const x of [-0.9, 0.9]) {
    for (const z of [-0.34, 0.34]) {
      const leg = box(0.07, 0.16, 0.07, MAT.brass);
      leg.position.set(x, 0.08, z);
      g.add(leg);
    }
  }
  return g;
}

function clubChair(mat: THREE.Material = MAT.fabricForest): THREE.Group {
  const g = new THREE.Group();
  const seat = box(0.78, 0.24, 0.74, mat);
  seat.position.y = 0.4;
  g.add(seat);
  const back = box(0.78, 0.62, 0.16, mat);
  back.position.set(0, 0.76, -0.3);
  back.rotation.x = -0.14;
  g.add(back);
  for (const side of [-1, 1]) {
    const arm = box(0.12, 0.26, 0.7, mat);
    arm.position.set(side * 0.42, 0.56, 0);
    g.add(arm);
  }
  for (const x of [-0.3, 0.3]) {
    for (const z of [-0.28, 0.28]) {
      const leg = box(0.06, 0.28, 0.06, MAT.brass);
      leg.position.set(x, 0.14, z);
      g.add(leg);
    }
  }
  return g;
}

function diningTable(w = 1.6, d = 0.9, mat = MAT.oak): THREE.Group {
  const g = new THREE.Group();
  const top = box(w, 0.07, d, mat);
  top.position.y = 0.74;
  g.add(top);
  for (const x of [-w / 2 + 0.12, w / 2 - 0.12]) {
    for (const z of [-d / 2 + 0.12, d / 2 - 0.12]) {
      const leg = box(0.07, 0.72, 0.07, MAT.brass);
      leg.position.set(x, 0.36, z);
      g.add(leg);
    }
  }
  return g;
}

function diningChair(mat: THREE.Material = MAT.fabricLinen): THREE.Group {
  const g = new THREE.Group();
  const seat = box(0.46, 0.08, 0.46, mat);
  seat.position.y = 0.45;
  g.add(seat);
  const back = box(0.46, 0.52, 0.07, MAT.walnut);
  back.position.set(0, 0.72, -0.2);
  g.add(back);
  for (const x of [-0.18, 0.18]) {
    for (const z of [-0.18, 0.18]) {
      const leg = box(0.045, 0.45, 0.045, MAT.walnut);
      leg.position.set(x, 0.22, z);
      g.add(leg);
    }
  }
  return g;
}

function lounger(): THREE.Group {
  const g = new THREE.Group();
  const base = box(0.72, 0.16, 1.9, MAT.fabricLinen);
  base.position.y = 0.4;
  g.add(base);
  const back = box(0.72, 0.5, 0.12, MAT.fabricLinen);
  back.position.set(0, 0.62, -0.78);
  back.rotation.x = 0.45;
  g.add(back);
  for (const z of [-0.7, 0.7]) {
    for (const x of [-0.28, 0.28]) {
      const leg = box(0.05, 0.32, 0.05, MAT.brass);
      leg.position.set(x, 0.16, z);
      g.add(leg);
    }
  }
  const towel = box(0.44, 0.05, 0.6, MAT.fabricBlush);
  towel.position.set(0, 0.5, 0.42);
  g.add(towel);
  return g;
}

function planter(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34 * scale, 0.28 * scale, 0.62 * scale, 14), MAT.stone);
  pot.position.y = 0.31 * scale;
  g.add(cast(pot));
  const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7 * scale, 1), MAT.greenery);
  foliage.position.y = 1.15 * scale;
  foliage.castShadow = true;
  g.add(foliage);
  const foliage2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44 * scale, 1), MAT.greenery);
  foliage2.position.set(0.28 * scale, 1.5 * scale, -0.16 * scale);
  foliage2.castShadow = true;
  g.add(foliage2);
  return g;
}

function counter(length: number, mat = MAT.walnut, topMat = MAT.stone): THREE.Group {
  const g = new THREE.Group();
  const body = box(length, 1.02, 0.7, mat);
  body.position.y = 0.51;
  g.add(body);
  const top = box(length + 0.16, 0.08, 0.86, topMat);
  top.position.y = 1.06;
  g.add(top);
  const kick = box(length - 0.1, 0.1, 0.6, MAT.charcoal);
  kick.position.y = 0.05;
  g.add(kick);
  return g;
}

function shelving(length: number): THREE.Group {
  const g = new THREE.Group();
  const back = box(length, 1.9, 0.08, MAT.walnut);
  back.position.set(0, 0.95, -0.28);
  g.add(back);
  for (let i = 0; i < 4; i += 1) {
    const shelf = box(length, 0.06, 0.42, MAT.oak);
    shelf.position.set(0, 0.28 + i * 0.46, -0.06);
    g.add(shelf);
  }
  for (const side of [-1, 1]) {
    const sidePanel = box(0.08, 1.9, 0.42, MAT.walnut);
    sidePanel.position.set(side * (length / 2 - 0.04), 0.95, -0.06);
    g.add(sidePanel);
  }
  return g;
}

function gamingTable(kind: 'table' | 'poker'): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 0.09, 26),
    material(kind === 'poker' ? 0x2f5a46 : 0x2c4a3c, { roughness: 0.5 })
  );
  top.position.y = 0.78;
  top.castShadow = true;
  g.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.07, 10, 30), MAT.brass);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.82;
  g.add(rim);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 0.72, 12), MAT.walnut);
  pedestal.position.y = 0.36;
  g.add(pedestal);
  return g;
}

function slotMachine(): THREE.Group {
  const g = new THREE.Group();
  const body = box(0.7, 1.72, 0.5, MAT.charcoal);
  body.position.y = 0.86;
  g.add(body);
  const screen = box(0.56, 0.46, 0.04, MAT.screen);
  screen.position.set(0, 1.28, 0.26);
  g.add(screen);
  const panel = box(0.58, 0.16, 0.05, MAT.brass);
  panel.position.set(0, 0.98, 0.26);
  g.add(panel);
  const topper = box(0.7, 0.16, 0.5, MAT.bronze);
  topper.position.y = 1.78;
  g.add(topper);
  return g;
}

function barBack(length: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const shelf = box(length, 0.07, 0.34, MAT.oak);
    shelf.position.set(0, 0.9 + i * 0.52, -0.2);
    g.add(shelf);
    for (let b = 0; b < Math.floor(length / 0.4); b += 1) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.055, 0.24, 8),
        material([0x8fae6a, 0xc0764a, 0xa8c4d8, 0xd8c07a][b % 4], { roughness: 0.3 })
      );
      bottle.position.set(-length / 2 + 0.24 + b * 0.4, 1.06 + i * 0.52, -0.2);
      g.add(bottle);
    }
  }
  const back = box(length, 2.2, 0.08, MAT.charcoal);
  back.position.set(0, 1.1, -0.38);
  g.add(back);
  return g;
}

function theatreSeat(): THREE.Group {
  const g = new THREE.Group();
  const seat = box(0.52, 0.12, 0.5, MAT.fabricBlush);
  seat.position.y = 0.44;
  g.add(seat);
  const back = box(0.52, 0.54, 0.1, MAT.fabricBlush);
  back.position.set(0, 0.72, -0.2);
  g.add(back);
  const frame = box(0.56, 0.36, 0.52, MAT.charcoal);
  frame.position.y = 0.2;
  g.add(frame);
  return g;
}

function arcadeMachine(): THREE.Group {
  const g = new THREE.Group();
  const body = box(0.78, 1.84, 0.7, MAT.charcoal);
  body.position.y = 0.92;
  g.add(body);
  const screen = box(0.6, 0.46, 0.03, MAT.screen);
  screen.position.set(0, 1.36, 0.36);
  g.add(screen);
  const control = box(0.62, 0.1, 0.3, MAT.bronze);
  control.position.set(0, 1.05, 0.4);
  g.add(control);
  const marquee = box(0.72, 0.24, 0.06, material(0xc0395a, { emissive: 0x7a1f36, emissiveIntensity: 0.6 }));
  marquee.position.set(0, 1.72, 0.36);
  g.add(marquee);
  return g;
}

function gymRig(): THREE.Group {
  const g = new THREE.Group();
  const frame = box(1.8, 1.5, 1.2, MAT.charcoal);
  frame.position.y = 0.75;
  g.add(frame);
  const pad = box(1.6, 0.16, 0.9, MAT.fabricForest);
  pad.position.y = 1.5;
  g.add(pad);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), MAT.brass);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 2.1;
  g.add(bar);
  return g;
}

/* ─────────────────────────── shell ─────────────────────────── */

function footPrint(plates: Rect[], inset = 0) {
  const shape = new THREE.Shape();
  // One extruded floor per plate keeps an L-shaped plan genuinely L-shaped.
  void shape;
  return plates.map((plate) => ({
    x: plate.x + inset,
    z: plate.z + inset,
    w: plate.w - inset * 2,
    d: plate.d - inset * 2,
  }));
}

function buildGround(group: THREE.Group, plates: Rect[], mat: THREE.Material, withRaycast = false) {
  let raycaster: THREE.Mesh | null = null;
  for (const plate of footPrint(plates)) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(plate.w, plate.d), mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(plate.x + plate.w / 2, 0, plate.z + plate.d / 2);
    floor.receiveShadow = true;
    group.add(floor);
    const slab = box(plate.w + 0.5, 0.4, plate.d + 0.5, MAT.charcoal);
    slab.position.set(plate.x + plate.w / 2, -0.21, plate.z + plate.d / 2);
    group.add(slab);
  }
  if (withRaycast) {
    const bounds = boundsOf(plates);
    raycaster = new THREE.Mesh(
      new THREE.PlaneGeometry(bounds.w, bounds.d),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    raycaster.rotation.x = -Math.PI / 2;
    raycaster.position.set(bounds.x + bounds.w / 2, 0.012, bounds.z + bounds.d / 2);
    group.add(raycaster);
  }
  return raycaster;
}

function boundsOf(rects: Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x));
  const z0 = Math.min(...rects.map((r) => r.z));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const z1 = Math.max(...rects.map((r) => r.z + r.d));
  return { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
}

function insideRect(rect: Rect, x: number, z: number, radius = 0) {
  return (
    x >= rect.x + radius &&
    x <= rect.x + rect.w - radius &&
    z >= rect.z + radius &&
    z <= rect.z + rect.d - radius
  );
}

/**
 * Wall run with openings. `axis` is the axis the wall runs along.
 */
function wallRun(
  group: THREE.Group,
  blockers: Blocker[],
  opts: {
    axis: 'x' | 'z';
    at: number;
    from: number;
    to: number;
    height: number;
    thickness?: number;
    mat?: THREE.Material;
    openings?: { at: number; width: number; height?: number }[];
    side?: 'north' | 'south' | 'east' | 'west';
    wallGroups?: Record<string, THREE.Group>;
  }
) {
  const thickness = opts.thickness ?? 0.22;
  const mat = opts.mat ?? MAT.wall;
  const openings = [...(opts.openings ?? [])].sort((a, b) => a.at - b.at);
  const runs: [number, number][] = [];
  let cursor = opts.from;
  for (const opening of openings) {
    const a = opening.at - opening.width / 2;
    const b = opening.at + opening.width / 2;
    if (a > cursor) runs.push([cursor, a]);
    cursor = Math.max(cursor, b);
    const headerHeight = opts.height - (opening.height ?? 2.3);
    if (headerHeight > 0.08) {
      const header =
        opts.axis === 'x'
          ? box(b - a, headerHeight, thickness, mat)
          : box(thickness, headerHeight, b - a, mat);
      const headerY = (opening.height ?? 2.3) + headerHeight / 2;
      if (opts.axis === 'x') header.position.set((a + b) / 2, headerY, opts.at);
      else header.position.set(opts.at, headerY, (a + b) / 2);
      const target = opts.side ? opts.wallGroups?.[opts.side] ?? group : group;
      target.add(header);
    }
  }
  if (cursor < opts.to) runs.push([cursor, opts.to]);

  const target = opts.side ? opts.wallGroups?.[opts.side] ?? group : group;
  for (const [a, b] of runs) {
    if (b - a < 0.06) continue;
    const mesh =
      opts.axis === 'x'
        ? box(b - a, opts.height, thickness, mat)
        : box(thickness, opts.height, b - a, mat);
    if (opts.axis === 'x') mesh.position.set((a + b) / 2, opts.height / 2, opts.at);
    else mesh.position.set(opts.at, opts.height / 2, (a + b) / 2);
    target.add(mesh);
    if (opts.axis === 'x') {
      blockers.push({ x: (a + b) / 2, z: opts.at, hw: (b - a) / 2, hd: thickness / 2 + 0.05 });
    } else {
      blockers.push({ x: opts.at, z: (a + b) / 2, hw: thickness / 2 + 0.05, hd: (b - a) / 2 });
    }
  }
}

/** Interior partition for each room, with an opening on its circulation side. */
function roomWalls(
  group: THREE.Group,
  blockers: Blocker[],
  room: Rect,
  height: number,
  openings: { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number }[] = []
) {
  const bySide = (side: string) => openings.filter((o) => o.side === side).map((o) => ({ at: o.at, width: o.width }));
  wallRun(group, blockers, { axis: 'x', at: room.z, from: room.x, to: room.x + room.w, height, openings: bySide('north') });
  wallRun(group, blockers, { axis: 'x', at: room.z + room.d, from: room.x, to: room.x + room.w, height, openings: bySide('south') });
  wallRun(group, blockers, { axis: 'z', at: room.x, from: room.z, to: room.z + room.d, height, openings: bySide('west') });
  wallRun(group, blockers, { axis: 'z', at: room.x + room.w, from: room.z, to: room.z + room.d, height, openings: bySide('east') });
}

/**
 * Where a room meets circulation: return the shared edge midpoint, so every
 * room gets a real, walkable opening without hand-authored door tables.
 */
function circulationOpening(room: Rect, circulation: Rect[]): { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number } | null {
  for (const hall of circulation) {
    const overlapX = Math.min(room.x + room.w, hall.x + hall.w) - Math.max(room.x, hall.x);
    const overlapZ = Math.min(room.z + room.d, hall.z + hall.d) - Math.max(room.z, hall.z);
    if (overlapX > 1.6 && Math.abs(hall.z + hall.d - room.z) < 0.3) {
      return { side: 'north', at: (Math.max(room.x, hall.x) + Math.min(room.x + room.w, hall.x + hall.w)) / 2, width: Math.min(3.2, overlapX - 0.4) };
    }
    if (overlapX > 1.6 && Math.abs(hall.z - (room.z + room.d)) < 0.3) {
      return { side: 'south', at: (Math.max(room.x, hall.x) + Math.min(room.x + room.w, hall.x + hall.w)) / 2, width: Math.min(3.2, overlapX - 0.4) };
    }
    if (overlapZ > 1.6 && Math.abs(hall.x + hall.w - room.x) < 0.3) {
      return { side: 'west', at: (Math.max(room.z, hall.z) + Math.min(room.z + room.d, hall.z + hall.d)) / 2, width: Math.min(3.2, overlapZ - 0.4) };
    }
    if (overlapZ > 1.6 && Math.abs(hall.x - (room.x + room.w)) < 0.3) {
      return { side: 'east', at: (Math.max(room.z, hall.z) + Math.min(room.z + room.d, hall.z + hall.d)) / 2, width: Math.min(3.2, overlapZ - 0.4) };
    }
  }
  return null;
}

function seededRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

/* ─────────────────────────── furnishing ─────────────────────────── */

interface FurnishContext {
  group: THREE.Group;
  blockers: Blocker[];
  seats: SeatSpec[];
  anchors: AnchorSpec[];
  rnd: () => number;
}

function addSeat(ctx: FurnishContext, mesh: THREE.Group, spec: Omit<SeatSpec, 'id' | 'label'> & { id: string; label: string }) {
  ctx.group.add(mesh);
  ctx.blockers.push({
    x: spec.x,
    z: spec.z,
    hw: spec.kind === 'sofa' ? 1.1 : spec.kind === 'lounger' ? 0.45 : 0.48,
    hd: spec.kind === 'sofa' ? 0.5 : spec.kind === 'lounger' ? 0.98 : 0.48,
  });
  ctx.seats.push({ ...spec, y: spec.y ?? 0.46 });
}

function furnishLounge(ctx: FurnishContext, room: Rect, dense = false) {
  const count = dense ? 4 : 2;
  for (let i = 0; i < count; i += 1) {
    const x = room.x + 2.4 + i * (room.w - 4.8) / Math.max(1, count - 1 || 1);
    const z = room.z + room.d / 2 - (i % 2 === 0 ? 1.6 : -1.6);
    addSeat(ctx, place(new THREE.Group(), sofa(i % 2 ? MAT.fabricSage : MAT.fabricForest), x, 0, z, i % 2 ? 0 : Math.PI), {
      id: `sofa-${Math.round(x)}-${Math.round(z)}`,
      label: 'Lounge Sofa',
      x,
      z,
      yaw: i % 2 ? 0 : Math.PI,
      kind: 'sofa',
    });
    const table = diningTable(1.1, 0.6);
    place(ctx.group, table, x, 0, z + (i % 2 ? 1.3 : -1.3));
    ctx.blockers.push({ x, z: z + (i % 2 ? 1.3 : -1.3), hw: 0.6, hd: 0.35 });
  }
  for (const corner of [
    { x: room.x + 0.8, z: room.z + 0.8 },
    { x: room.x + room.w - 0.8, z: room.z + 0.8 },
  ]) {
    place(ctx.group, planter(), corner.x, 0, corner.z);
    ctx.blockers.push({ x: corner.x, z: corner.z, hw: 0.42, hd: 0.42 });
  }
  ctx.anchors.push({
    id: `lounge-${Math.round(room.x)}`,
    label: 'Lounge',
    hint: 'Look out over the resort',
    x: room.x + room.w / 2,
    z: room.z + room.d / 2,
    range: 3.2,
  });
}

function furnishDining(ctx: FurnishContext, room: Rect) {
  const cols = Math.max(2, Math.floor(room.w / 4));
  const rows = Math.max(2, Math.floor(room.d / 4));
  for (let cx = 0; cx < cols; cx += 1) {
    for (let cz = 0; cz < rows; cz += 1) {
      const x = room.x + (room.w / cols) * (cx + 0.5);
      const z = room.z + (room.d / rows) * (cz + 0.5);
      place(ctx.group, diningTable(1.5, 0.9), x, 0, z);
      ctx.blockers.push({ x, z, hw: 0.8, hd: 0.5 });
      for (const side of [-1, 1]) {
        const chair = place(ctx.group, diningChair(side > 0 ? MAT.fabricLinen : MAT.fabricBlush), x, 0, z + side * 0.95, side > 0 ? 0 : Math.PI);
        chair.visible = true;
        if (ctx.rnd() > 0.45) {
          ctx.seats.push({
            id: `dining-${cx}-${cz}-${side}`,
            label: 'Dining Chair',
            x,
            z: z + side * 0.95,
            yaw: side > 0 ? 0 : Math.PI,
            kind: 'chair',
          });
        }
      }
    }
  }
  ctx.anchors.push({
    id: `dining-${Math.round(room.x)}`,
    label: 'Garden Terrace',
    hint: 'Order from the counters',
    x: room.x + room.w / 2,
    z: room.z + 1.6,
    range: 4,
    serves: 'meal',
  });
}

function furnishShops(ctx: FurnishContext, room: Rect, name: string) {
  const counterMesh = counter(Math.min(5.4, room.w - 2));
  place(ctx.group, counterMesh, room.x + room.w / 2, 0, room.z + 1.4);
  ctx.blockers.push({ x: room.x + room.w / 2, z: room.z + 1.4, hw: Math.min(2.7, (room.w - 2) / 2), hd: 0.45 });
  if (room.w > 4) {
    place(ctx.group, shelving(Math.min(5, room.w - 3)), room.x + room.w / 2, 0, room.z + room.d - 1.2, Math.PI);
    ctx.blockers.push({ x: room.x + room.w / 2, z: room.z + room.d - 1.2, hw: Math.min(2.5, (room.w - 3) / 2), hd: 0.35 });
  }
  ctx.anchors.push({
    id: `shop-${Math.round(room.x)}`,
    label: name,
    hint: 'Browse the collection',
    x: room.x + room.w / 2,
    z: room.z + 2.6,
    range: 3,
  });
}

function furnishCasino(ctx: FurnishContext, room: Rect) {
  const cols = Math.max(2, Math.floor(room.w / 4.4));
  const rows = Math.max(2, Math.floor(room.d / 4.4));
  for (let cx = 0; cx < cols; cx += 1) {
    for (let cz = 0; cz < rows; cz += 1) {
      const x = room.x + (room.w / cols) * (cx + 0.5);
      const z = room.z + (room.d / rows) * (cz + 0.5);
      place(ctx.group, gamingTable((cx + cz) % 3 === 0 ? 'poker' : 'table'), x, 0, z);
      ctx.blockers.push({ x, z, hw: 1.1, hd: 1.1 });
      ctx.anchors.push({
        id: `game-${cx}-${cz}`,
        label: (cx + cz) % 3 === 0 ? 'Poker Table' : 'Gaming Table',
        hint: 'Reserve a seat at the table',
        x,
        z: z + 1.6,
        range: 2.4,
      });
    }
  }
}

function furnishSlots(ctx: FurnishContext, room: Rect) {
  const rows = Math.max(1, Math.floor(room.d / 2.4));
  const cols = Math.max(1, Math.floor(room.w / 1.4));
  for (let cx = 0; cx < cols; cx += 1) {
    for (let cz = 0; cz < rows; cz += 1) {
      const x = room.x + 1 + cx * ((room.w - 2) / Math.max(1, cols - 1 || 1));
      const z = room.z + 1.6 + cz * ((room.d - 3.2) / Math.max(1, rows - 1 || 1));
      place(ctx.group, slotMachine(), x, 0, z, 0);
      ctx.blockers.push({ x, z, hw: 0.42, hd: 0.32 });
      if (cx % 2 === 0 && cz % 2 === 0) {
        ctx.seats.push({ id: `slot-${cx}-${cz}`, label: 'Slot Stool', x, z: z + 0.85, yaw: Math.PI, kind: 'chair' });
      }
    }
  }
  ctx.anchors.push({
    id: `slots-${Math.round(room.x)}`,
    label: 'Slot & Social Bank',
    hint: 'Try the social slots',
    x: room.x + room.w / 2,
    z: room.z + room.d / 2,
    range: 3,
  });
}

function furnishBar(ctx: FurnishContext, room: Rect, name: string) {
  const length = Math.min(room.w - 3, 9);
  const cx = room.x + room.w / 2;
  const cz = room.z + 2.2;
  place(ctx.group, counter(length, MAT.walnut, MAT.stone), cx, 0, cz);
  place(ctx.group, barBack(length), cx, 0, cz - 1.1, Math.PI);
  ctx.blockers.push({ x: cx, z: cz, hw: length / 2, hd: 0.5 });
  ctx.blockers.push({ x: cx, z: cz - 1.1, hw: length / 2, hd: 0.3 });
  for (let i = 0; i < Math.floor(length / 1.1); i += 1) {
    const x = cx - length / 2 + 0.8 + i * 1.1;
    place(ctx.group, diningChair(MAT.fabricForest), x, 0, cz + 0.95, Math.PI);
    ctx.seats.push({ id: `bar-${Math.round(x)}`, label: 'Bar Stool', x, z: cz + 0.95, yaw: Math.PI, kind: 'chair' });
  }
  ctx.anchors.push({
    id: `bar-${Math.round(room.x)}`,
    label: name,
    hint: 'Order a drink',
    x: cx,
    z: cz + 0.9,
    range: 3,
    serves: 'drink',
  });
}

function furnishGym(ctx: FurnishContext, room: Rect) {
  const count = Math.max(2, Math.floor(room.w / 3));
  for (let i = 0; i < count; i += 1) {
    const x = room.x + 1.6 + i * ((room.w - 3.2) / Math.max(1, count - 1));
    const z = room.z + room.d / 2;
    place(ctx.group, gymRig(), x, 0, z, 0);
    ctx.blockers.push({ x, z, hw: 0.95, hd: 0.65 });
  }
  ctx.anchors.push({
    id: `gym-${Math.round(room.x)}`,
    label: 'Fitness Studio',
    hint: 'Start a workout',
    x: room.x + room.w / 2,
    z: room.z + 1.2,
    range: 3,
  });
}

function furnishSpa(ctx: FurnishContext, room: Rect) {
  for (let i = 0; i < Math.max(1, Math.floor(room.w / 3.4)); i += 1) {
    const x = room.x + 1.8 + i * 3.2;
    const z = room.z + room.d / 2;
    const bed = box(0.9, 0.5, 2.0, MAT.fabricLinen);
    bed.position.set(x, 0.38, z);
    ctx.group.add(bed);
    ctx.blockers.push({ x, z, hw: 0.5, hd: 1.05 });
    ctx.seats.push({ id: `spa-bed-${i}`, label: 'Treatment Bed', x, z: z + 1.3, yaw: Math.PI, kind: 'lounger' });
  }
  ctx.anchors.push({
    id: `spa-${Math.round(room.x)}`,
    label: 'Spa & Wellness',
    hint: 'Book a treatment',
    x: room.x + room.w / 2,
    z: room.z + 1,
    range: 3,
  });
}

function furnishArcade(ctx: FurnishContext, room: Rect) {
  const rows = Math.max(1, Math.floor(room.d / 3));
  const cols = Math.max(2, Math.floor(room.w / 2.2));
  for (let cx = 0; cx < cols; cx += 1) {
    for (let cz = 0; cz < rows; cz += 1) {
      const x = room.x + 1.2 + cx * 2.0;
      const z = room.z + 2 + cz * 2.4;
      place(ctx.group, arcadeMachine(), x, 0, z, 0);
      ctx.blockers.push({ x, z, hw: 0.45, hd: 0.4 });
    }
  }
  ctx.anchors.push({
    id: `arcade-${Math.round(room.x)}`,
    label: 'Arcade & Rhythm Bar',
    hint: 'Play an arcade cabinet',
    x: room.x + room.w / 2,
    z: room.z + 1,
    range: 3.2,
  });
}

function furnishTheatre(ctx: FurnishContext, room: Rect) {
  const rows = Math.max(3, Math.floor((room.d - 5) / 1.4));
  const cols = Math.max(3, Math.floor((room.w - 3) / 0.78));
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = room.x + 1.8 + c * ((room.w - 3.4) / cols);
      const z = room.z + 5 + r * 1.25;
      place(ctx.group, theatreSeat(), x, r * 0.08, z, 0);
      if (c % 2 === 0 && r % 2 === 0) {
        ctx.seats.push({ id: `theatre-${r}-${c}`, label: 'Theatre Seat', x, z, yaw: 0, kind: 'chair', y: 0.44 + r * 0.08 });
      }
    }
  }
  const stage = box(room.w - 2, 0.4, 3, MAT.charcoal);
  stage.position.set(room.x + room.w / 2, 0.2, room.z + 1.8);
  ctx.group.add(stage);
  ctx.blockers.push({ x: room.x + room.w / 2, z: room.z + 1.8, hw: (room.w - 2) / 2, hd: 1.5 });
  ctx.anchors.push({
    id: `theatre-${Math.round(room.x)}`,
    label: 'Meridian Theatre',
    hint: 'Take a seat for the show',
    x: room.x + room.w / 2,
    z: room.z + room.d - 1.2,
    range: 4,
  });
}

function furnishBowling(ctx: FurnishContext, room: Rect) {
  const lanes = Math.max(1, Math.floor(room.w / 3));
  for (let i = 0; i < lanes; i += 1) {
    const x = room.x + 1.6 + i * ((room.w - 3) / Math.max(1, lanes - 1 || 1));
    const lane = box(1.1, 0.08, room.d - 4, MAT.oak);
    lane.position.set(x, 0.06, room.z + 3);
    ctx.group.add(lane);
    const pins = new THREE.Group();
    for (let p = 0; p < 4; p += 1) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), MAT.fabricLinen);
      pin.position.set((p % 2) * 0.2 - 0.1, 0.15, Math.floor(p / 2) * 0.2);
      pins.add(pin);
    }
    pins.position.set(x, 0, room.z + 3.2);
    ctx.group.add(pins);
  }
  ctx.anchors.push({
    id: `bowling-${Math.round(room.x)}`,
    label: 'Bowling Lanes',
    hint: 'Start a lane',
    x: room.x + room.w / 2,
    z: room.z + 1,
    range: 3,
  });
}

function furnishOffice(ctx: FurnishContext, room: Rect) {
  const cols = Math.max(1, Math.floor(room.w / 3));
  for (let i = 0; i < cols; i += 1) {
    const x = room.x + 1.6 + i * 3;
    const z = room.z + 2;
    place(ctx.group, diningTable(2.0, 0.8, MAT.walnut), x, 0, z);
    place(ctx.group, MAT.screen !== undefined ? box(0.6, 0.38, 0.04, MAT.screen) : box(0.6, 0.38, 0.04, MAT.charcoal), x, 1.02, z - 0.24);
    ctx.blockers.push({ x, z, hw: 1.05, hd: 0.5 });
    ctx.seats.push({ id: `desk-${i}`, label: 'Office Chair', x, z: z + 0.85, yaw: Math.PI, kind: 'chair' });
  }
  ctx.anchors.push({
    id: `office-${Math.round(room.x)}`,
    label: 'Resort Offices',
    hint: 'Speak to the duty manager',
    x: room.x + room.w / 2,
    z: room.z + room.d - 0.8,
    range: 3,
  });
}

function furnishPoolBar(ctx: FurnishContext, room: Rect) {
  furnishBar(ctx, room, 'Skyline Pool Bar');
}

function furnishRoom(ctx: FurnishContext, room: Rect, space: { id: string; name: string; kind: string }) {
  const label = space.name.toLowerCase();
  const tiny = room.w < 4 || room.d < 3.2;
  if (label.includes('arrival hall')) {
    return furnishLounge(ctx, room, true);
  }
  if (space.kind === 'service' || space.kind === 'circulation') {
    if (label.includes('office')) furnishOffice(ctx, room);
    return;
  }
  if (tiny) return;
  if (label.includes('bar') && !label.includes('restroom')) return furnishBar(ctx, room, space.name);
  if (label.includes('cafeteria') || label.includes('dining') || label.includes('grill')) return furnishDining(ctx, room);
  if (label.includes('boutique') || label.includes('gift') || label.includes('provisions') || label.includes('jeweller') || label.includes('florist')) {
    return furnishShops(ctx, room, space.name);
  }
  if (label.includes('gaming hall') || label.includes('high-limit') || label.includes('poker')) return furnishCasino(ctx, room);
  if (label.includes('slot')) return furnishSlots(ctx, room);
  if (label.includes('arcade')) return furnishArcade(ctx, room);
  if (label.includes('theatre')) return furnishTheatre(ctx, room);
  if (label.includes('bowling')) return furnishBowling(ctx, room);
  if (label.includes('fitness') || label.includes('gym')) return furnishGym(ctx, room);
  if (label.includes('treatment') || label.includes('spa')) return furnishSpa(ctx, room);
  if (label.includes('lounge') || label.includes('reception') || label.includes('concierge') || label.includes('winter garden') || label.includes('reading')) {
    return furnishLounge(ctx, room, label.includes('lounge'));
  }
  if (label.includes('theatre')) return furnishTheatre(ctx, room);
  if (label.includes('stage')) return furnishArcade(ctx, room);
  if (label.includes('pool bar')) return furnishPoolBar(ctx, room);
  furnishLounge(ctx, room, false);
}

function buildCeiling(group: THREE.Group, plates: Rect[], height: number, lights: number) {
  const bounds = boundsOf(plates);
  const ceiling = buildInteriorCeiling({
    width: bounds.w - 0.24,
    depth: bounds.d - 0.24,
    height,
    lights,
    color: 0xefe8dc,
  });
  ceiling.position.set(bounds.x + bounds.w / 2, 0, bounds.z + bounds.d / 2);
  group.add(ceiling);
  return ceiling;
}

/** Builds one interior's rooms, furniture and collision from the plan. */
function buildRoomsInterior(opts: {
  plates: Rect[];
  rooms: { id: string; name: string; kind: string; rect: Rect; door?: { wall: 'north' | 'south' | 'east' | 'west'; at: number; width: number } }[];
  circulation: Rect[];
  height: number;
  floor: THREE.Material;
  ceilingLights?: number;
  doorways?: { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number }[];
}) {
  const group = new THREE.Group();
  const blockers: Blocker[] = [];
  const seats: SeatSpec[] = [];
  const anchors: AnchorSpec[] = [];
  const floorRay = buildGround(group, opts.plates, opts.floor, true);
  const rnd = seededRandom(7);
  const wallGroups: Record<string, THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    east: new THREE.Group(),
    west: new THREE.Group(),
  };
  for (const g of Object.values(wallGroups)) group.add(g);

  for (const room of opts.rooms) {
    if (room.kind !== 'circulation') {
      const opening = circulationOpening(room.rect, opts.circulation);
      const openings: { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number }[] = opening ? [opening] : [];
      if (room.door && !openings.some((o) => o.side === room.door!.wall)) {
        openings.push({ side: room.door.wall, at: room.door.at, width: room.door.width });
      }
      roomWalls(group, blockers, room.rect, opts.height - 0.2, openings);
    }
    furnishRoom({ group, blockers, seats, anchors, rnd }, room.rect, room);
  }

  // Envelope walls follow each plate edge; openings where a portal is declared.
  const doorways = opts.doorways ?? [];
  for (const plate of opts.plates) {
    for (const side of ['north', 'south', 'east', 'west'] as const) {
      const openings = doorways
        .filter((door) => door.side === side)
        .map((door) => ({ at: door.at, width: door.width }));
      if (side === 'north' || side === 'south') {
        wallRun(group, blockers, {
          axis: 'x',
          at: side === 'north' ? plate.z : plate.z + plate.d,
          from: plate.x, to: plate.x + plate.w,
          height: opts.height, mat: MAT.wall, side, openings,
        });
      } else {
        wallRun(group, blockers, {
          axis: 'z',
          at: side === 'west' ? plate.x : plate.x + plate.w,
          from: plate.z, to: plate.z + plate.d,
          height: opts.height, mat: MAT.wall, side, openings,
        });
      }
    }
  }

  const ceiling = buildCeiling(group, opts.plates, opts.height - 0.12, opts.ceilingLights ?? 6);
  ceiling.name = 'ceiling';
  return { group, blockers, seats, anchors, floorRay, ceiling, wallGroups };
}

function makeWalkable(plates: Rect[], blockers: Blocker[], extra: Rect[] = []) {
  return (x: number, z: number, radius = 0.28) => {
    if (!plates.some((plate) => insideRect(plate, x, z, radius + 0.2))) return false;
    if (extra.some((rect) => insideRect(rect, x, z, -0.01))) return true;
    for (const b of blockers) {
      if (Math.abs(x - b.x) < b.hw + radius && Math.abs(z - b.z) < b.hd + radius) return false;
    }
    return true;
  };
}

/* ─────────────────────────── wall cutaway ─────────────────────────── */

function cutawayControl(
  group: THREE.Group,
  wallGroups: Record<string, THREE.Group>,
  heights: Record<string, number>
): (hidden: WallCutState) => void {
  const controller = createWallCutaway();
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const wallGroup = wallGroups[side];
    if (!wallGroup) continue;
    controller.register(side, wallGroup);
  }
  void group;
  void heights;
  return (hidden: WallCutState) => controller.setWallCutaway(hidden);
}

/* ─────────────────────────── lobby ─────────────────────────── */

const LOBBY_ROOM_IDS = new Set([
  'reception',
  'concierge',
  'lobby-lounge',
  'lobby-bar',
  'lobby-restrooms',
  'security',
  'back-of-house',
  'arrival-hall',
  'arrival-porch',
  'lift-lobby',
]);

export function buildMeridianLobby(): HotelLobbyHandles {
  const level = levelByNumber(1)!;
  const plates = levelPlates(level) as Rect[];
  const lobbyPlate: Rect = { x: -34, z: -18, w: 40, d: 36 };
  const rooms = level.spaces
    .filter((space: { id: string }) => LOBBY_ROOM_IDS.has(space.id))
    .map((space: { id: string; name: string; kind: string; rect: Rect; door?: { wall: 'north' | 'south' | 'east' | 'west'; at: number; width: number } }) => ({
      id: space.id,
      name: space.name,
      kind: space.kind,
      rect: space.rect,
      door: space.door,
    }));
  const circulation = rooms.filter((room) => room.kind === 'circulation').map((room) => room.rect);
  const built = buildRoomsInterior({
    plates: [lobbyPlate],
    rooms,
    circulation,
    height: level.height,
    floor: MAT.floor,
    ceilingLights: 12,
    doorways: [
      { side: 'south', at: -10, width: 5 },
      { side: 'east', at: -13, width: 1.9 },
      { side: 'east', at: -8, width: 1.9 },
      { side: 'east', at: -2, width: 1.9 },
      { side: 'east', at: 3, width: 1.9 },
      { side: 'east', at: 9, width: 1.9 },
      { side: 'south', at: -32, width: 0.95 },
    ],
  });
  const group = new THREE.Group();
  group.add(built.group);
  void plates;

  // Elevator bank on the north wall of the arrival hall.
  const elevatorPos = { x: -4, z: -12.6 };
  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(elevatorPos.x, 0, elevatorPos.z);
  elevatorGroup.userData.isElevator = true;
  const liftMat = MAT.bronze;
  const liftBack = box(2.6, 2.8, 0.16, MAT.walnut);
  liftBack.position.set(0, 1.4, -0.62);
  elevatorGroup.add(liftBack);
  for (const x of [-1.28, 1.28]) {
    const jamb = box(0.16, 2.9, 0.3, liftMat);
    jamb.position.set(x, 1.45, 0.02);
    elevatorGroup.add(jamb);
  }
  const liftTop = box(2.74, 0.24, 0.34, liftMat);
  liftTop.position.set(0, 2.94, 0.02);
  elevatorGroup.add(liftTop);
  const elevLeftDoor = box(1.08, 2.6, 0.08, liftMat);
  elevLeftDoor.position.set(-0.55, 1.3, 0.04);
  elevatorGroup.add(elevLeftDoor);
  const elevRightDoor = box(1.08, 2.6, 0.08, liftMat);
  elevRightDoor.position.set(0.55, 1.3, 0.04);
  elevatorGroup.add(elevRightDoor);
  const indicator = box(0.7, 0.28, 0.05, new THREE.MeshStandardMaterial({ color: 0x39ff14, emissive: 0x39ff14, emissiveIntensity: 1.4 }));
  indicator.position.set(0, 3.2, 0.08);
  elevatorGroup.add(indicator);
  group.add(elevatorGroup);

  // Street doors, hinged, at the arrival porch.
  const streetDoorGroup = new THREE.Group();
  streetDoorGroup.position.set(-10, 0, 17.9);
  const leftPivot = new THREE.Group();
  leftPivot.position.set(-2.3, 0, 0);
  const rightPivot = new THREE.Group();
  rightPivot.position.set(2.3, 0, 0);
  for (const [pivot, dir] of [[leftPivot, 1], [rightPivot, -1]] as const) {
    const leaf = box(2.24, 3.2, 0.09, MAT.glass);
    leaf.position.set(dir * 1.12, 1.6, 0);
    pivot.add(leaf);
    const stile = box(0.1, 3.2, 0.12, MAT.brass);
    stile.position.set(dir * 2.2, 1.6, 0);
    pivot.add(stile);
  }
  streetDoorGroup.add(leftPivot, rightPivot);
  group.add(streetDoorGroup);

  // Interactive doors for every public interior off the arrival hall.
  const interactiveDoors: DoorRig[] = [];
  const doorTable: { id: string; z: number; label: string }[] = [
    { id: 'lobby:casino', z: -8, label: 'Gaming Hall' },
    { id: 'lobby:food-court', z: -2, label: 'Garden Terrace' },
    { id: 'lobby:boutique', z: 3, label: 'Retail Arcade' },
    { id: 'lobby:offices', z: -13, label: 'Resort Offices' },
    { id: 'lobby:resort-wing', z: 9, label: 'Spa Pavilion' },
  ];
  for (const entry of doorTable) {
    const rig = createDoorRig({
      id: entry.id,
      style: 'amenity',
      width: 1.9,
      height: 2.9,
      hinge: 'left',
      swing: -1,
      frameColor: PALETTE.walnut,
      leafColor: PALETTE.walnut,
      label: entry.label,
    });
    rig.group.position.set(5.86, 0, entry.z);
    rig.group.rotation.y = -Math.PI / 2;
    rig.setInteractionPoint(4.9, entry.z, 3.1);
    rig.setState(false, false, true);
    group.add(rig.group);
    interactiveDoors.push(rig);
  }

  // The public restroom leaf.
  const restroomDoor = createDoorRig({
    id: 'lobby:restrooms',
    style: 'bathroom',
    width: 0.95,
    height: 2.1,
    hinge: 'left',
    swing: 1,
    frameColor: 0xc9c0b2,
    leafColor: 0xece6dc,
    label: 'Public Restrooms',
  });
  restroomDoor.group.position.set(-32, 0, 2.05);
  restroomDoor.group.rotation.y = 0;
  restroomDoor.setInteractionPoint(-32, 3.25, 2.6);
  restroomDoor.setState(false, false, true);
  group.add(restroomDoor.group);
  interactiveDoors.push(restroomDoor);

  // Chandeliers over the double-height hall.
  for (const [x, z] of [
    [-8, -1],
    [-2, 5],
    [-13, 4],
  ] as const) {
    const chandelier = new THREE.Group();
    chandelier.position.set(x, 5.9, z);
    for (const radius of [1.5, 0.95]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.05, 8, 40), MAT.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = radius === 0.95 ? -0.2 : 0;
      chandelier.add(ring);
    }
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), MAT.bulb);
      bulb.position.set(Math.cos(angle) * 1.5, 0.08, Math.sin(angle) * 1.5);
      chandelier.add(bulb);
    }
    group.add(chandelier);
  }

  const seats: HotelSeat[] = built.seats.map((seat) => ({
    id: seat.id,
    label: seat.label,
    mesh: new THREE.Group(),
    seatPos: { x: seat.x, y: seat.y ?? 0.46, z: seat.z },
    approachPos: {
      x: seat.x + Math.sin(seat.yaw) * 1.05,
      z: seat.z + Math.cos(seat.yaw) * 1.05,
    },
    facingYaw: seat.yaw,
  }));

  const blockers = built.blockers;
  const isWalkable = makeWalkable([lobbyPlate], blockers);

  const wallGroups = built.wallGroups;
  const setWallCutaway = cutawayControl(group, wallGroups, {});
  const ceiling = built.ceiling;

  function updateLobby(_elapsed: number, delta: number, px: number, pz: number) {
    const dk = 1 - Math.exp(-9 * delta);
    const near = Math.hypot(px - elevatorPos.x, pz - elevatorPos.z) < 3;
    elevLeftDoor.position.x = THREE.MathUtils.lerp(elevLeftDoor.position.x, near ? -1.55 : -0.55, dk);
    elevRightDoor.position.x = THREE.MathUtils.lerp(elevRightDoor.position.x, near ? 1.55 : 0.55, dk);
    const porch = Math.hypot(px + 10, pz - 17.6);
    const swing = porch < 3.4 ? 0.95 : 0;
    leftPivot.rotation.y = THREE.MathUtils.lerp(leftPivot.rotation.y, -swing, dk);
    rightPivot.rotation.y = THREE.MathUtils.lerp(rightPivot.rotation.y, swing, dk);
  }

  return {
    lobbyGroup: group,
    groundRaycastPlane: built.floorRay as THREE.Mesh,
    elevatorGroup,
    streetDoorGroup,
    elevLeftDoor,
    elevRightDoor,
    streetDoorLeftPivot: leftPivot,
    streetDoorRightPivot: rightPivot,
    elevatorPos,
    streetDoorPos: { x: -10, z: 17.2 },
    seats,
    npcs: [],
    interactiveDoors,
    ceilings: [ceiling],
    updateLobby,
    isWalkable: (x, z, radius) => {
      if (doorsBlockPoint(interactiveDoors, x, z, radius ?? 0.28)) return false;
      return isWalkable(x, z, radius);
    },
    setWallCutaway,
  };
}

/* ─────────────────────────── amenities ─────────────────────────── */

export function buildMeridianAmenity(location:
  | 'casino'
  | 'food_court'
  | 'boutique'
  | 'offices'
  | 'resort-wing'
  | 'entertainment-wing'
  | 'restrooms'): AmenityInterior {
  const levelNumber = location === 'casino' || location === 'entertainment-wing' ? 2 : 1;
  const level = levelByNumber(levelNumber)!;
  const selection: Record<string, {
    plates: Rect[];
    roomIds: string[];
    entry: { x: number; z: number };
    exitTo: 'lobby' | 'casino';
    exitLine: number;
    halfWidth: number;
    doorway: { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number };
    exitSide?: 'south' | 'west' | 'east';
  }> = {
    casino: {
      plates: [{ x: -36, z: -18, w: 38, d: 30 }],
      roomIds: ['casino-entry', 'casino-reception', 'casino-floor', 'casino-slot-bank', 'casino-cashier', 'casino-high-limit', 'casino-restrooms', 'casino-lift-lobby'],
      entry: { x: -2, z: 10.4 },
      exitTo: 'lobby',
      exitLine: 11.4,
      halfWidth: 2.4,
      doorway: { side: 'south', at: -2, width: 3.6 },
    },
    'entertainment-wing': {
      plates: [{ x: -20, z: 12, w: 50, d: 22 }],
      roomIds: ['ent-entry', 'ent-arcade', 'ent-theatre', 'ent-bowling', 'ent-stage', 'ent-restrooms'],
      entry: { x: 0, z: 13.2 },
      exitTo: 'casino',
      exitLine: 12.2,
      halfWidth: 2.4,
      doorway: { side: 'north', at: 0, width: 4 },
    },
    food_court: {
      plates: [{ x: -6, z: 18, w: 36, d: 20 }],
      roomIds: ['cafeteria-hall', 'kitchen-hot', 'kitchen-cold'],
      entry: { x: -2, z: 19.4 },
      exitTo: 'lobby',
      exitLine: 18.4,
      halfWidth: 2.2,
      doorway: { side: 'north', at: -2, width: 3 },
    },
    'resort-wing': {
      plates: [{ x: -50, z: -6, w: 16, d: 24 }],
      roomIds: ['spa-lobby', 'spa-treatment', 'spa-fitness', 'spa-locker-men', 'spa-locker-women'],
      entry: { x: -46, z: 4 },
      exitTo: 'lobby',
      exitLine: -48.6,
      halfWidth: 2.2,
      doorway: { side: 'west', at: 4, width: 3 },
      exitSide: 'west',
    },
    offices: {
      plates: [{ x: -28, z: -18, w: 18, d: 9 }],
      roomIds: ['security', 'back-of-house'],
      entry: { x: -20, z: -15.2 },
      exitTo: 'lobby',
      exitLine: -17.2,
      halfWidth: 2.2,
      doorway: { side: 'north', at: -20, width: 3 },
    },
    boutique: {
      plates: [{ x: 6, z: -18, w: 24, d: 24 }],
      roomIds: ['arcade-spine', 'shop-boutique', 'shop-gifts', 'shop-provisions', 'shop-jeweller', 'shop-florist'],
      entry: { x: 8, z: 1.6 },
      exitTo: 'lobby',
      exitLine: 5.4,
      halfWidth: 2.2,
      doorway: { side: 'south', at: 8, width: 3 },
    },
    restrooms: {
      plates: [{ x: -34, z: -6, w: 4, d: 8 }],
      roomIds: [],
      entry: { x: -32, z: 1.2 },
      exitTo: 'lobby',
      exitLine: 1.5,
      halfWidth: 1.8,
      doorway: { side: 'south', at: -32, width: 0.95 },
    },
  };
  const config = selection[location];
  const rooms = level.spaces
    .filter((space: { id: string }) => config.roomIds.includes(space.id))
    .map((space: { id: string; name: string; kind: string; rect: Rect; door?: { wall: 'north' | 'south' | 'east' | 'west'; at: number; width: number } }) => ({
      id: space.id,
      name: space.name,
      kind: space.kind,
      rect: space.rect,
      door: space.door,
    }));
  const circulation = rooms.filter((room) => room.kind === 'circulation').map((room) => room.rect);
  const built = buildRoomsInterior({
    plates: config.plates,
    rooms,
    circulation,
    height: location === 'restrooms' ? 2.5 : level.height,
    floor: location === 'casino' ? MAT.deck : MAT.floorWarm,
    ceilingLights: 8,
    doorways: [config.doorway],
  });
  const group = built.group;
  const ceiling = built.ceiling;

  const seats: AmenitySeat[] = built.seats.map((seat) => ({
    id: seat.id,
    label: seat.label,
    seatPos: { x: seat.x, y: seat.y ?? 0.46, z: seat.z },
    approachPos: {
      x: seat.x + Math.sin(seat.yaw) * 1.05,
      z: seat.z + Math.cos(seat.yaw) * 1.05,
    },
    facingYaw: seat.yaw,
  }));
  const anchors: AmenityAnchor[] = built.anchors;
  const isWalkable = makeWalkable(config.plates, built.blockers);
  const setWallCutaway = cutawayControl(group, built.wallGroups, {});

  return {
    group,
    groundRaycastPlane: built.floorRay as THREE.Mesh,
    entrancePos: config.entry,
    exitTo: config.exitTo,
    exitLine: config.exitLine,
    exitSide: config.exitSide,
    exitHalfWidth: config.halfWidth,
    seats,
    anchors,
    update: () => {
      void ceiling;
    },
    isWalkable,
    setWallCutaway,
  };
}

/* ─────────────────────────── gallery ─────────────────────────── */

export function buildMeridianGallery(): HotelHallwayHandles {
  const group = new THREE.Group();
  const blockers: Blocker[] = [];
  const plates: Rect[] = [{ x: -14.4, z: -5.4, w: 28.8, d: 10.8 }];
  const built = buildGround(group, plates, MAT.floorWarm, true);
  const ceiling = buildCeiling(group, plates, 3.3, 6);
  ceiling.name = 'ceiling';
  const wallGroups: Record<string, THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    east: new THREE.Group(),
    west: new THREE.Group(),
  };
  for (const g of Object.values(wallGroups)) group.add(g);

  const doorXs = [-9.2, -4.6, 0, 4.6, 9.2];
  const doorSlots = [
    ...doorXs.map((x) => ({ x, side: 'north' as const })),
    ...doorXs.map((x) => ({ x, side: 'south' as const })),
    { x: 11.96, side: 'end' as const },
  ];
  for (const side of ['north', 'south'] as const) {
    wallRun(group, blockers, {
      axis: 'x',
      at: side === 'north' ? -4.32 : 4.32,
      from: -12,
      to: 12,
      height: 3.4,
      openings: doorXs.map((x) => ({ at: x, width: 1.1 })),
      side,
      wallGroups,
    });
  }
  wallRun(group, blockers, { axis: 'z', at: 12.12, from: -4.42, to: 4.42, height: 3.4, openings: [{ at: 0, width: 1.4 }], side: 'east', wallGroups });
  wallRun(group, blockers, { axis: 'z', at: -12.12, from: -4.42, to: 4.42, height: 3.4, openings: [{ at: 0, width: 2.4 }], side: 'west', wallGroups });
  void plates;

  // Lift at the west end.
  const elevatorPos = { x: -11.4, z: 0 };
  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(-12, 0, 0);
  elevatorGroup.rotation.y = Math.PI / 2;
  elevatorGroup.userData.isElevator = true;
  const liftBack = box(2.1, 2.65, 0.14, MAT.walnut);
  liftBack.position.set(0, 1.32, -0.7);
  elevatorGroup.add(liftBack);
  for (const x of [-1.02, 1.02]) {
    const jamb = box(0.16, 2.68, 0.26, MAT.bronze);
    jamb.position.set(x, 1.34, 0.04);
    elevatorGroup.add(jamb);
  }
  const elevLeftDoor = box(0.92, 2.48, 0.08, MAT.bronze);
  elevLeftDoor.position.set(-0.46, 1.24, 0.02);
  elevatorGroup.add(elevLeftDoor);
  const elevRightDoor = box(0.92, 2.48, 0.08, MAT.bronze);
  elevRightDoor.position.set(0.46, 1.24, 0.02);
  elevatorGroup.add(elevRightDoor);
  group.add(elevatorGroup);

  // Lift lobby furniture and the corridor art run.
  const liftBench = box(1.9, 0.16, 0.6, MAT.fabricSage);
  liftBench.position.set(-10.4, 0.46, 3.3);
  group.add(liftBench);
  const benchLegs = box(1.7, 0.34, 0.2, MAT.brass);
  benchLegs.position.set(-10.4, 0.23, 3.3);
  group.add(benchLegs);
  blockers.push({ x: -10.4, z: 3.3, hw: 0.95, hd: 0.35 });

  for (const side of [-1, 1] as const) {
    for (const x of [-6.9, -2.3, 2.3, 6.9]) {
      const consoleTop = box(1.4, 0.07, 0.34, MAT.walnut);
      consoleTop.position.set(x, 0.8, side * 3.86);
      group.add(consoleTop);
      const frame = box(0.9, 1.0, 0.06, MAT.charcoal);
      frame.position.set(x, 2, side * 4.18);
      group.add(frame);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.88), material(x % 2 === 0 ? 0x5b6b4a : 0x8d6b45, { roughness: 0.9 }));
      art.position.set(x, 2, side * 4.14);
      art.rotation.y = side > 0 ? Math.PI : 0;
      group.add(art);
    }
  }
  for (const x of [-9.5, -4.5, 0.5, 5.5, 10.5]) {
    for (const side of [-1, 1]) {
      const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.065, 0.26, 10), MAT.bulb);
      sconce.position.set(x, 2.2, side * 3.16);
      group.add(sconce);
    }
  }

  // One door rig per slot; identities are rewritten by setFloorState.
  const doors: HallwayDoorSlot[] = doorSlots.map(({ x, side }, index) => {
    const doorGroup = new THREE.Group();
    const isEnd = side === 'end';
    doorGroup.position.set(isEnd ? 11.96 : x, 0, isEnd ? 0 : side === 'north' ? -4.2 : 4.2);
    doorGroup.rotation.y = isEnd ? -Math.PI / 2 : side === 'north' ? 0 : Math.PI;
    doorGroup.userData.hallDoorIndex = index;
    const rig = createDoorRig({
      id: `suite-entry:${index}`,
      style: 'suite',
      width: 0.96,
      height: 2.26,
      hinge: 'left',
      swing: -1,
      frameColor: 0x3a2a1c,
      leafColor: 0x623d26,
    });
    doorGroup.add(rig.group);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 2.24),
      new THREE.MeshStandardMaterial({ color: 0xffedd5, emissive: 0xffc878, emissiveIntensity: 0.4 })
    );
    glow.position.set(0, 1.14, -0.34);
    doorGroup.add(glow);
    const plaqueMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.4 });
    const plaque = box(0.95, 0.32, 0.05, plaqueMat);
    plaque.position.set(0, 2.65, 0.04);
    doorGroup.add(plaque);
    const reader = box(0.11, 0.18, 0.06, MAT.charcoal);
    reader.position.set(0.72, 1.16, 0.04);
    doorGroup.add(reader);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.4 });
    const led = box(0.07, 0.035, 0.07, ledMat);
    led.position.set(0.72, 1.22, 0.045);
    doorGroup.add(led);
    group.add(doorGroup);
    return {
      index,
      x: isEnd ? 11.96 : x,
      z: isEnd ? 0 : side === 'north' ? -4.2 : 4.2,
      side,
      roomNumber: `4${String(index + 1).padStart(2, '0')}`,
      kind: 'suite',
      resident: null,
      isPlayerSuite: false,
      unlocked: false,
      doorId: `suite-entry:${index}`,
      doorGroup,
      doorPivot: rig.leafPivot,
      doorRig: rig,
      ledMat,
      plaqueMat,
      plaqueTex: undefined as unknown as THREE.CanvasTexture,
    } satisfies HallwayDoorSlot;
  });

  function setFloorState(
    floor: number,
    unlockedRooms: Set<string>,
    residents: ActiveResident[],
    playerName: string,
    playerSuiteNumber: string,
    playerSuiteFloor: number,
    _anisotropy?: number
  ) {
    doors.forEach((door, index) => {
      const roomNumber = roomNumberForSlot(floor, index);
      const isHousekeeping = roomNumber === null;
      const resident = roomNumber ? residents.find((r) => r.roomNumber === roomNumber) ?? null : null;
      const unlocked = Boolean(roomNumber && unlockedRooms.has(roomNumber));
      const isPlayer = Boolean(roomNumber && floor === playerSuiteFloor && roomNumber === playerSuiteNumber);
      door.roomNumber = roomNumber ?? 'HOUSEKEEPING';
      door.kind = isHousekeeping ? 'housekeeping' : 'suite';
      door.resident = resident;
      door.isPlayerSuite = isPlayer;
      door.unlocked = unlocked;
      const doorId = isHousekeeping ? housekeepingDoorId(floor) : suiteDoorId(roomNumber);
      door.doorId = doorId;
      door.doorRig.setId(doorId);
      const stand =
        door.side === 'end'
          ? { x: 10.96, z: 0 }
          : { x: door.x, z: door.side === 'north' ? -3.0 : 3.0 };
      door.doorRig.setInteractionPoint(stand.x, stand.z, isHousekeeping ? 2.4 : 3.2);
      const led = unlocked ? 0x39ff14 : isHousekeeping ? 0xf59e0b : resident || isPlayer ? 0xf59e0b : 0x64748b;
      door.ledMat.color.setHex(led);
      door.ledMat.emissive.setHex(led);
      void playerName;
    });
  }

  function setDoorStates(states: Record<string, { open: boolean; locked: boolean }>) {
    for (const door of doors) {
      const state = states[door.doorId];
      if (!state) continue;
      door.doorRig.setState(state.open, state.locked);
      door.unlocked = !state.locked;
      const led = state.locked ? 0xd94040 : state.open ? 0x39ff14 : 0xf5c94a;
      door.ledMat.color.setHex(led);
      door.ledMat.emissive.setHex(led);
    }
  }

  const isWalkable = (x: number, z: number, radius = 0.28) => {
    const inLift = Math.abs(z) < 0.8 && x >= -12.5 && x <= -11.2;
    const inDoor = doors.some((door) => {
      if (!door.doorRig.isOpen()) return false;
      const threshold =
        door.side === 'north' ? z <= -3.5 && z >= -5.1 :
        door.side === 'south' ? z >= 3.5 && z <= 5.1 :
        x >= 11.1 && x <= 12.4;
      return threshold && Math.abs(x - door.x) < (door.side === 'end' ? 1.4 : 0.6);
    });
    if (doorsBlockPoint(doors.map((door) => door.doorRig), x, z, radius)) return false;
    if (!inLift && !inDoor && !insideRect({ x: -11.9, z: -4.2, w: 23.8, d: 8.4 }, x, z, radius)) return false;
    for (const blocker of blockers) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) return false;
    }
    return true;
  };

  // The per-floor annex is swapped in by setFloorState's floor data at build
  // time by the renderer through buildMeridianAnnex(); kept separately below.
  function updateHallway(_elapsed: number, delta: number, px: number, pz: number) {
    const dk = 1 - Math.exp(-9 * delta);
    const near = Math.hypot(px + 11.2, pz) < 2.4;
    elevLeftDoor.position.x = THREE.MathUtils.lerp(elevLeftDoor.position.x, near ? -1.3 : -0.46, dk);
    elevRightDoor.position.x = THREE.MathUtils.lerp(elevRightDoor.position.x, near ? 1.3 : 0.46, dk);
    for (const door of doors) door.doorRig.update?.(delta);
  }

  return {
    hallwayGroup: group,
    groundRaycastPlane: built as THREE.Mesh,
    elevatorGroup,
    elevLeftDoor,
    elevRightDoor,
    elevatorPos,
    doors,
    interactiveDoors: doors.map((door) => door.doorRig),
    ceilings: [ceiling],
    setDoorStates,
    setFloorState,
    updateHallway,
    isWalkable,
    setWallCutaway: cutawayControl(group, wallGroups, {}),
  };
}

/** The per-floor annex that makes each residential level distinct. */
export function buildMeridianAnnex(floor: number): { group: THREE.Group; blockers: Blocker[]; seats: AmenitySeat[]; anchors: RooftopAnchor[] } | null {
  const annex = (RESIDENTIAL_ANNEXES as Record<number, { plate: Rect; spaces: { id: string; name: string; kind: string; rect: Rect }[] } | undefined>)[floor];
  if (!annex) return null;
  const group = new THREE.Group();
  const blockers: Blocker[] = [];
  const seats: SeatSpec[] = [];
  const anchors: AnchorSpec[] = [];
  buildGround(group, [annex.plate], floor === 5 || floor === 6 ? MAT.deck : MAT.floorWarm, false);
  const rnd = seededRandom(floor * 31);
  for (const space of annex.spaces) {
    roomWalls(group, blockers, space.rect, 3.2, [{ side: 'south', at: space.rect.x + space.rect.w / 2, width: 3 }]);
    furnishRoom({ group, blockers, seats, anchors, rnd }, space.rect, space);
  }
  const ceiling = buildCeiling(group, [annex.plate], 3.28, 4);
  ceiling.name = 'ceiling';
  return {
    group,
    blockers,
    seats: seats.map((seat) => ({
      id: seat.id,
      label: seat.label,
      seatPos: { x: seat.x, y: seat.y ?? 0.46, z: seat.z },
      approachPos: { x: seat.x + Math.sin(seat.yaw) * 1.05, z: seat.z + Math.cos(seat.yaw) * 1.05 },
      facingYaw: seat.yaw,
    })),
    anchors,
  };
}

/* ─────────────────────────── rooftop ─────────────────────────── */

export function buildMeridianRooftop(): RooftopHandles {
  const level = levelByNumber(9)!;
  const plates: Rect[] = [{ x: -22, z: -15, w: 44, d: 30 }, { x: -38, z: -6, w: 16, d: 16 }];
  const group = new THREE.Group();
  const blockers: Blocker[] = [];
  const floorRay = buildGround(group, plates, MAT.deck, true);

  // Pool basin: ring deck with a real hole, water surface and coping.
  const pool = { x: -12, z: -8, w: 24, d: 16, depth: 1.4 };
  const deck = new THREE.Shape();
  deck.moveTo(-22, -15);
  deck.lineTo(22, -15);
  deck.lineTo(22, 15);
  deck.lineTo(-22, 15);
  deck.closePath();
  const hole = new THREE.Path();
  hole.moveTo(pool.x, pool.z);
  hole.lineTo(pool.x, pool.z + pool.d);
  hole.lineTo(pool.x + pool.w, pool.z + pool.d);
  hole.lineTo(pool.x + pool.w, pool.z);
  hole.closePath();
  deck.holes.push(hole);
  const deckMesh = new THREE.Mesh(new THREE.ShapeGeometry(deck), MAT.deck);
  deckMesh.rotation.x = -Math.PI / 2;
  deckMesh.position.y = 0.02;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  const basinFloor = box(pool.w, 0.2, pool.d, material(0xd9e6e4, { roughness: 0.4 }));
  basinFloor.position.set(pool.x + pool.w / 2, -pool.depth, pool.z + pool.d / 2);
  group.add(basinFloor);
  for (const [w, d, x, z] of [
    [pool.w, 0.2, pool.x + pool.w / 2, pool.z],
    [pool.w, 0.2, pool.x + pool.w / 2, pool.z + pool.d],
    [0.2, pool.d, pool.x, pool.z + pool.d / 2],
    [0.2, pool.d, pool.x + pool.w, pool.z + pool.d / 2],
  ] as const) {
    const wall = box(w, pool.depth, d, material(0xe4eeec, { roughness: 0.35 }));
    wall.position.set(x, -pool.depth / 2, z);
    group.add(wall);
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(pool.w - 0.1, pool.d - 0.1), MAT.water);
  water.rotation.x = -Math.PI / 2;
  water.position.set(pool.x + pool.w / 2, -0.18, pool.z + pool.d / 2);
  group.add(water);
  const coping = box(pool.w + 0.8, 0.12, pool.d + 0.8, material(0xf1e9da, { roughness: 0.5 }));
  coping.position.set(pool.x + pool.w / 2, 0.06, pool.z + pool.d / 2);
  group.add(coping);
  // Pool is not walkable.
  const poolBlocker = { x: pool.x + pool.w / 2, z: pool.z + pool.d / 2, hw: pool.w / 2, hd: pool.d / 2 };
  blockers.push(poolBlocker);

  const seats: RooftopSeat[] = [];
  const anchors: RooftopAnchor[] = [];

  // Loungers around the deck.
  const loungerSpots: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < 6; i += 1) {
    loungerSpots.push({ x: -17 + i * 2.3, z: -12.6, yaw: Math.PI });
    loungerSpots.push({ x: -17 + i * 2.3, z: 12.4, yaw: 0 });
  }
  for (let i = 0; i < 4; i += 1) {
    loungerSpots.push({ x: -15.4, z: -6 + i * 3.4, yaw: -Math.PI / 2 });
    loungerSpots.push({ x: 13.4, z: -6 + i * 3.4, yaw: Math.PI / 2 });
  }
  loungerSpots.forEach((spot, index) => {
    place(group, lounger(), spot.x, 0, spot.z, spot.yaw);
    blockers.push({ x: spot.x, z: spot.z, hw: 0.42, hd: 1.0 });
    seats.push({
      id: `roof-lounger-${index}`,
      label: 'Sun Lounger',
      seatPos: { x: spot.x, y: 0.5, z: spot.z },
      approachPos: { x: spot.x + Math.sin(spot.yaw) * 1.5, z: spot.z + Math.cos(spot.yaw) * 1.5 },
      facingYaw: spot.yaw,
    });
  });

  // Cabanas.
  for (let i = 0; i < 3; i += 1) {
    const x = -17 + i * 4.4;
    const z = 11.4;
    const canopy = box(2.6, 0.16, 2.4, MAT.fabricLinen);
    canopy.position.set(x, 2.3, z);
    group.add(canopy);
    for (const sx of [-1.15, 1.15]) {
      for (const sz of [-1.0, 1.0]) {
        const post = box(0.1, 2.3, 0.1, MAT.brass);
        post.position.set(x + sx, 1.15, z + sz);
        group.add(post);
      }
    }
    blockers.push({ x, z, hw: 1.3, hd: 1.2 });
    anchors.push({ id: `cabana-${i}`, label: 'Private Cabana', hint: 'Reserve the cabana', x, z: z + 1.6, range: 2.6 });
  }

  // Skyline bar.
  const barRoom = { x: 15, z: -13, w: 7, d: 9 };
  roomWalls(group, blockers, barRoom, 3, [{ side: 'south', at: 18.5, width: 3 }]);
  const barTop = counter(5.4, MAT.walnut, MAT.stone);
  place(group, barTop, 18.5, 0, -9.6);
  place(group, barBack(5.4), 18.5, 0, -10.7, Math.PI);
  blockers.push({ x: 18.5, z: -9.6, hw: 2.7, hd: 0.5 });
  for (let i = 0; i < 5; i += 1) {
    const x = 16.2 + i * 1.15;
    place(group, diningChair(MAT.fabricForest), x, 0, -8.5, Math.PI);
    seats.push({
      id: `roof-bar-stool-${i}`,
      label: 'Bar Stool',
      seatPos: { x, y: 0.46, z: -8.5 },
      approachPos: { x, z: -7.4 },
      facingYaw: Math.PI,
    });
  }
  anchors.push({ id: 'roof-bar', label: 'Skyline Pool Bar', hint: 'Order a drink by the pool', x: 18.5, z: -8, range: 3, serves: 'drink' });

  // Changing rooms, restrooms, maintenance and the garden.
  const serviceRooms = level.spaces.filter((space: { id: string }) =>
    ['roof-changing', 'roof-restrooms', 'roof-maintenance', 'roof-bar-kitchen'].includes(space.id)
  );
  for (const room of serviceRooms) {
    roomWalls(group, blockers, room.rect, 2.9, [{ side: 'east', at: room.rect.z + room.rect.d / 2, width: 0.95 }]);
  }
  place(group, planter(1.3), -32, 0, 7.4);
  place(group, planter(1.1), -35, 0, 4.6);
  place(group, planter(1.2), -30, 0, 5.2);
  blockers.push({ x: -32, z: 7.4, hw: 0.5, hd: 0.5 }, { x: -35, z: 4.6, hw: 0.5, hd: 0.5 });
  anchors.push({ id: 'roof-garden', label: 'Sky Garden', hint: 'Sit among the planting', x: -32, z: 5.6, range: 3 });

  // Perimeter glass balustrade.
  for (const plate of plates) {
    const edges: { x: number; z: number; w: number; d: number }[] = [
      { x: plate.x, z: plate.z, w: plate.w, d: 0.1 },
      { x: plate.x, z: plate.z + plate.d, w: plate.w, d: 0.1 },
      { x: plate.x, z: plate.z, w: 0.1, d: plate.d },
      { x: plate.x + plate.w, z: plate.z, w: 0.1, d: plate.d },
    ];
    for (const edge of edges) {
      const rail = box(edge.w, 1.15, edge.d, MAT.glass);
      rail.position.set(edge.x + edge.w / 2, 0.58, edge.z + edge.d / 2);
      group.add(rail);
      blockers.push({ x: edge.x + edge.w / 2, z: edge.z + edge.d / 2, hw: Math.max(edge.w / 2, 0.1), hd: Math.max(edge.d / 2, 0.1) });
    }
  }

  // Lift and stair arrival.
  const elevatorPos = { x: -4, z: -11.4 };
  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(-4, 0, -13.4);
  elevatorGroup.userData.isElevator = true;
  const liftBack = box(2.6, 2.8, 0.14, MAT.walnut);
  liftBack.position.set(0, 1.4, -0.7);
  elevatorGroup.add(liftBack);
  for (const x of [-1.24, 1.24]) {
    const jamb = box(0.18, 2.9, 0.3, MAT.brass);
    jamb.position.set(x, 1.45, 0.04);
    elevatorGroup.add(jamb);
  }
  const liftLeft = box(1.06, 2.6, 0.08, MAT.brass);
  liftLeft.position.set(-0.54, 1.3, 0.02);
  elevatorGroup.add(liftLeft);
  const liftRight = box(1.06, 2.6, 0.08, MAT.brass);
  liftRight.position.set(0.54, 1.3, 0.02);
  elevatorGroup.add(liftRight);
  group.add(elevatorGroup);
  // Canopy over the arrival.
  const canopy = box(9, 0.16, 4.4, MAT.stone);
  canopy.position.set(-4, 3.1, -12.4);
  group.add(canopy);
  for (const x of [-8.2, 0.2]) {
    const post = box(0.16, 3.1, 0.16, MAT.charcoal);
    post.position.set(x, 1.55, -10.4);
    group.add(post);
  }

  const isWalkable = (x: number, z: number, radius = 0.28) => {
    const onDeck = plates.some((plate) => insideRect(plate, x, z, radius + 0.2));
    if (!onDeck) return false;
    if (insideRect({ x: pool.x - 0.1, z: pool.z - 0.1, w: pool.w + 0.2, d: pool.d + 0.2 }, x, z, 0.05)) return false;
    for (const blocker of blockers) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) return false;
    }
    return true;
  };

  const wallGroups = { north: new THREE.Group(), south: new THREE.Group(), east: new THREE.Group(), west: new THREE.Group() };

  return {
    group,
    groundRaycastPlane: floorRay as THREE.Mesh,
    elevatorGroup,
    elevatorPos,
    seats,
    anchors,
    ceilings: [],
    update: (elapsed: number) => {
      water.position.y = -0.18 + Math.sin(elapsed * 0.9) * 0.015;
    },
    isWalkable,
    setWallCutaway: cutawayControl(group, wallGroups, {}),
  };
}
