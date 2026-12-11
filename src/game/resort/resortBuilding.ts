import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createDoorRig, doorsBlockPoint, type DoorRig } from '../doorRig';
import { buildInteriorCeiling } from '../interiorOcclusion';
import { MERIDIAN_ATRIUM, MERIDIAN_DRESSED_HALLS, MERIDIAN_OPEN_LOBBY_ROOMS, buildMeridianAtrium, dressMeridianWingHall, isolateMaterials, oliveTree as atriumOlive, planterBed as atriumPlanterBed, ringSlabGeometry, sign as atriumSign, sofa as atriumSofa } from './meridianAtrium';
import { F as FINISH, finishConcourse, finishRoom, floorFinish, shopfront, themeFor, type FinishSink, type PlanRoom } from './meridianFinish';
import { createWallCutaway, type WallCutState } from '../wallCutaway';
import {
  CORES,
  ESCALATORS,
  LEVELS,
  RESIDENTIAL_AMENITY,
  RESIDENTIAL_ANNEXES,
  RESIDENTIAL_CORE,
  RESIDENTIAL_PLATES,
  RESIDENTIAL_FLOOR_BOUNDS,
  RESIDENTIAL_PLANS,
  LEVEL_ROOFTOP,
  levelByNumber,
  levelPlates,
  levelSpaces,
} from '../../../shared/resort-architecture.mjs';
import {
  residentialKeySlots,
  residentialSuites,
  suiteStandPoint,
} from '../../../shared/meridian-residential.mjs';
import {
  LOBBY_DOOR_GEOMETRY,
  RESIDENTIAL_DOOR_SLOTS,
  hallwayDoorStandPoint,
  lobbyDoorStandPoint,
} from '../../../shared/hotel-door-geometry.mjs';
import { roomNumberForSlot } from '../../../shared/hotel-layout.mjs';
import { geometryIdForShell, hasShell, shellIdForSpace } from '../../../shared/meridian-shells.mjs';
import { FLOOR1_DESTINATIONS, FLOOR1_LIFT_BANKS, FLOOR1_WINGS } from '../../../shared/meridian-floor1.mjs';
import { SHELL_DESIGN_OVERRIDES } from '../../../shared/meridian-room-design.mjs';
import {
  furnitureById,
  normalizeYaw,
  placementHalfExtents,
} from '../../../shared/meridian-furniture-catalogue.mjs';
import { WALL_THICKNESS, roomWallHeight as contractWallHeight } from '../../../shared/meridian-coordinates.mjs';
import {
  housekeepingDoorId,
  suiteDoorId,
} from '../../../shared/doors.mjs';
import type { AmenityInterior, AmenitySeat, AmenityAnchor } from '../amenityInterior';
import type {
  ElevatorBank,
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
 * FRIENDR Meridian — construction set.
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
  marble: 0xc9bca4,
  marbleDark: 0xa39279,
  limestone: 0xb9a688,
  terrazzo: 0xbfb19a,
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
  floor: material(PALETTE.marble, { roughness: 0.56, metalness: 0.02 }),
  floorWarm: material(PALETTE.terrazzo, { roughness: 0.5 }),
  deck: material(PALETTE.limestone, { roughness: 0.72 }),
  wall: material(0xc4ae8c, { roughness: 0.82 }),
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
  /** A real shop: using it opens the catalogue for that department. */
  opens?: 'clothing' | 'furniture';
  /** A designed entrance: using it enters that shell through its own door. */
  enters?: string;
  doorId?: string;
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
  const sides = Object.fromEntries(
    (['north', 'south', 'east', 'west'] as const).map((side) => {
      const wall = new THREE.Group();
      wall.name = `shell-wall-${side}`;
      group.add(wall);
      return [side, wall];
    })
  ) as Record<'north' | 'south' | 'east' | 'west', THREE.Group>;
  const bySide = (side: string) => openings.filter((o) => o.side === side).map((o) => ({ at: o.at, width: o.width }));
  wallRun(group, blockers, { axis: 'x', at: room.z, from: room.x, to: room.x + room.w, height, openings: bySide('north'), side: 'north', wallGroups: sides });
  wallRun(group, blockers, { axis: 'x', at: room.z + room.d, from: room.x, to: room.x + room.w, height, openings: bySide('south'), side: 'south', wallGroups: sides });
  wallRun(group, blockers, { axis: 'z', at: room.x, from: room.z, to: room.z + room.d, height, openings: bySide('west'), side: 'west', wallGroups: sides });
  wallRun(group, blockers, { axis: 'z', at: room.x + room.w, from: room.z, to: room.z + room.d, height, openings: bySide('east'), side: 'east', wallGroups: sides });
}

/**
 * Where a room meets circulation: return the shared edge midpoint, so every
 * room gets a real, walkable opening without hand-authored door tables.
 */
function circulationOpening(room: Rect, circulation: Rect[]): { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number } | null {
  // The nearest concourse edge wins. Plan rooms often stand a metre or two
  // back from their concourse (a walkable apron), so a gap of up to 2.4 m
  // still gets the opening; without it those shops were sealed boxes.
  let best: { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number; gap: number } | null = null;
  const consider = (side: 'north' | 'south' | 'east' | 'west', gap: number, at: number, overlap: number) => {
    if (overlap <= 1.6 || gap < -0.3 || gap > 2.4) return;
    if (best && best.gap <= gap) return;
    best = { side, at, width: Math.min(3.2, overlap - 0.4), gap };
  };
  for (const hall of circulation) {
    const overlapX = Math.min(room.x + room.w, hall.x + hall.w) - Math.max(room.x, hall.x);
    const overlapZ = Math.min(room.z + room.d, hall.z + hall.d) - Math.max(room.z, hall.z);
    const midX = (Math.max(room.x, hall.x) + Math.min(room.x + room.w, hall.x + hall.w)) / 2;
    const midZ = (Math.max(room.z, hall.z) + Math.min(room.z + room.d, hall.z + hall.d)) / 2;
    consider('north', room.z - (hall.z + hall.d), midX, overlapX);
    consider('south', hall.z - (room.z + room.d), midX, overlapX);
    consider('west', room.x - (hall.x + hall.w), midZ, overlapZ);
    consider('east', hall.x - (room.x + room.w), midZ, overlapZ);
  }
  if (!best) return null;
  const { side, at, width } = best;
  return { side, at, width };
}

function seededRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

/* ─────────────────────────── furnishing ─────────────────────────── */

export interface FurnishContext {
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

function furnishLounge(ctx: FurnishContext, room: Rect, dense = false, front?: Opening | null) {
  // A lounge is a row of seats along its back wall with a coffee table in
  // front of each. The wall opposite the door is the back wall: a room whose
  // door is on its north wall must not put the row over the doorway. The count
  // and the table offset follow the real depth, so a shallow room cannot push
  // furniture through its wall.
  const side = front?.side ?? 'south';
  const alongX = side === 'north' || side === 'south';
  const inset = 1.1;
  const span = alongX ? room.w : room.d;
  const usable = Math.max(1.2, span - inset * 2);
  const count = Math.max(1, Math.min(dense ? 4 : 2, Math.floor(usable / 2.6)));
  const back = side === 'north' ? room.z + room.d - 1.0 : side === 'south' ? room.z + 1.0 : side === 'west' ? room.x + room.w - 1.0 : room.x + 1.0;
  const yaw = side === 'north' ? Math.PI : side === 'west' ? -Math.PI / 2 : side === 'east' ? Math.PI / 2 : 0;
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : (i + 0.5) / count;
    const u = (alongX ? room.x : room.z) + inset + usable * t;
    const x = alongX ? u : back;
    const z = alongX ? back : u;
    addSeat(ctx, place(new THREE.Group(), sofa(i % 2 ? MAT.fabricSage : MAT.fabricForest), x, 0, z, yaw), {
      id: `sofa-${Math.round(x)}-${Math.round(z)}`,
      label: 'Lounge Sofa',
      x,
      z,
      yaw,
      kind: 'sofa',
    });
    const toward = side === 'north' ? -1 : side === 'south' ? 1 : side === 'west' ? 1 : -1;
    const tableX = alongX ? x : Math.max(room.x + 1.2, Math.min(room.x + room.w - 1.2, x + toward * 1.25));
    const tableZ = alongX ? Math.max(room.z + 1.2, Math.min(room.z + room.d - 1.2, z + toward * 1.25)) : z;
    if (Math.hypot(tableX - x, tableZ - z) > 0.9) {
      place(ctx.group, diningTable(1.1, 0.6), tableX, 0, tableZ, alongX ? 0 : Math.PI / 2);
      ctx.blockers.push({ x: tableX, z: tableZ, hw: alongX ? 0.6 : 0.35, hd: alongX ? 0.35 : 0.6 });
    }
  }
  const cornerZ = side === 'north' ? room.z + room.d - 0.8 : room.z + 0.8;
  const cornerX = side === 'west' ? room.x + room.w - 0.8 : room.x + 0.8;
  for (const corner of [
    { x: cornerX, z: cornerZ },
    { x: side === 'west' ? cornerX : room.x + room.w - 0.8, z: side === 'north' || side === 'south' ? cornerZ : room.z + room.d - 0.8 },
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

/**
* The two signature residential lounges. The generic lounge puts a short row
 * of sofas on the back wall, which reads as an empty room in a 58 x 14 m
 * space. This builds three seating islands in the sight line from the door,
 * a bar, a feature wall and the lighting that makes them readable.
 */
function furnishSignatureLounge(ctx: FurnishContext, room: Rect, sky: boolean) {
  const wax = sky ? MAT.fabricBlush : MAT.fabricForest;
  const cloth = sky ? MAT.fabricSage : MAT.fabricLinen;
  const cx = room.x + room.w / 2;
  const clusterZ = room.z + room.d * 0.54;

  // Three islands across the room, all visible from the entrance.
  for (const [index, dx] of [-16, 0, 16].entries()) {
    const x = cx + dx;
    const rug = box(8.6, 0.015, 6.0, index === 1 ? MAT.fabricSage : MAT.fabricForest);
    rug.position.set(x, 0.014, clusterZ);
    ctx.group.add(rug);
    addSeat(ctx, place(new THREE.Group(), sofa(index === 1 ? wax : cloth), x, 0, clusterZ + 1.85, Math.PI), {
      id: `signature-sofa-s-${index}`,
      label: sky ? 'Sky Lounge Sofa' : 'Club Lounge Sofa',
      x,
      z: clusterZ + 1.85,
      yaw: Math.PI,
      kind: 'sofa',
    });
    addSeat(ctx, place(new THREE.Group(), sofa(index === 1 ? cloth : wax), x, 0, clusterZ - 1.85, 0), {
      id: `signature-sofa-n-${index}`,
      label: sky ? 'Sky Lounge Sofa' : 'Club Lounge Sofa',
      x,
      z: clusterZ - 1.85,
      yaw: 0,
      kind: 'sofa',
    });
    place(ctx.group, diningTable(2.8, 1.2), x, 0, clusterZ);
    ctx.blockers.push({ x, z: clusterZ, hw: 1.4, hd: 0.65 });
    for (const side of [-1, 1]) {
      place(ctx.group, clubChair(side > 0 ? cloth : wax), x + side * 3.25, 0, clusterZ, side > 0 ? -Math.PI / 2 : Math.PI / 2);
      ctx.blockers.push({ x: x + side * 3.25, z: clusterZ, hw: 0.45, hd: 0.45 });
    }
    // A pendant over each island gives the seating a lit centre.
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), MAT.bronze);
    stem.position.set(x, 3.12, clusterZ);
    ctx.group.add(stem);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.52, 0.36, 18), MAT.brass);
    shade.position.set(x, 2.86, clusterZ);
    ctx.group.add(shade);
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 18), MAT.bulb);
    bulb.position.set(x, 2.68, clusterZ);
    ctx.group.add(bulb);
  }

  // Bar at the east end, facing back into the room.
  const barX = room.x + room.w - 3.0;
  const barZ = room.z + room.d / 2;
  const counter = box(2.1, 1.08, 7.0, MAT.walnut);
  counter.position.set(barX, 0.54, barZ);
  ctx.group.add(counter);
  const counterTop = box(2.3, 0.08, 7.2, MAT.stone);
  counterTop.position.set(barX, 1.12, barZ);
  ctx.group.add(counterTop);
  ctx.blockers.push({ x: barX, z: barZ, hw: 1.15, hd: 3.6 });
  const shelf = box(0.35, 2.2, 7.0, MAT.oak);
  shelf.position.set(room.x + room.w - 0.5, 1.1, barZ);
  ctx.group.add(shelf);
  for (let i = 0; i < 9; i += 1) {
    const bottle = box(0.16, 0.34, 0.16, i % 2 ? MAT.bulb : MAT.brass);
    bottle.position.set(room.x + room.w - 0.72, 1.85, barZ - 3.0 + i * 0.75);
    ctx.group.add(bottle);
  }
  for (let i = 0; i < 4; i += 1) {
    const z = barZ - 2.4 + i * 1.6;
    place(ctx.group, clubChair(MAT.fabricLinen), barX - 2.0, 0, z, -Math.PI / 2);
    ctx.blockers.push({ x: barX - 2.0, z, hw: 0.45, hd: 0.45 });
    ctx.seats.push({ id: `bar-stool-${i}`, label: 'Bar Stool', x: barX - 2.0, z, y: 0.62, yaw: -Math.PI / 2, kind: 'chair' });
  }

  // Feature wall at the west end: a fireplace for the Club, a sky map for the
  // Sky Lounge. Both give the far end a reason to be walked to.
  const featureX = room.x + 0.6;
  const feature = box(0.6, 2.5, 4.4, sky ? MAT.walnut : MAT.stone);
  feature.position.set(featureX, 1.25, barZ);
  ctx.group.add(feature);
  const core = box(0.25, 1.25, 2.4, sky ? MAT.screen : MAT.charcoal);
  core.position.set(featureX + 0.34, 0.72, barZ);
  ctx.group.add(core);
  const glowBar = box(0.16, 0.12, 2.0, MAT.bulb);
  glowBar.position.set(featureX + 0.42, 0.42, barZ);
  ctx.group.add(glowBar);
  const mantel = box(0.8, 0.14, 4.8, MAT.bronze);
  mantel.position.set(featureX + 0.15, 1.48, barZ);
  ctx.group.add(mantel);
  ctx.blockers.push({ x: featureX + 0.2, z: barZ, hw: 0.5, hd: 2.4 });

  // Planting and floor lamps at both ends soften the long walls.
  for (const [x, z] of [
    [room.x + 2.2, room.z + 2.0],
    [room.x + room.w - 2.2, room.z + 2.0],
    [room.x + 2.2, room.z + room.d - 2.0],
    [room.x + room.w - 2.2, room.z + room.d - 2.0],
  ]) {
    place(ctx.group, planter(1.0), x, 0, z);
    ctx.blockers.push({ x, z, hw: 0.42, hd: 0.42 });
  }
  for (const x of [cx - 9, cx + 9]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.5, 14), MAT.brass);
    lamp.position.set(x, 1.55, room.z + room.d - 1.1);
    ctx.group.add(lamp);
    const light = new THREE.PointLight(0xffd9a8, 0.55, 14, 1.8);
    light.position.set(x, 2.2, room.z + room.d - 1.1);
    ctx.group.add(light);
  }

  ctx.anchors.push({
    id: sky ? 'sky-lounge-bar' : 'club-lounge-bar',
    label: sky ? 'Sky Lounge Bar' : 'Club Lounge Bar',
    hint: 'Order a drink from the bar',
    x: barX - 2.2,
    z: barZ,
    range: 3.0,
    serves: 'drink',
  });
  ctx.anchors.push({
    id: 'signature-lounge',
    label: sky ? 'Sky Lounge' : 'Club Lounge',
    hint: 'Sit and look out over the city',
    x: cx,
    z: clusterZ + 3.2,
    range: 3.2,
  });
}

/**
 * The cannabis lounge: low seating pairs that face each other over a table,
 * a vapour counter along the outer wall and planters at the corners. It keeps
 * the middle walk clear so a group can reach every seat.
 */
function furnishCannabisLounge(ctx: FurnishContext, room: Rect) {
  const cols = Math.max(1, Math.min(2, Math.floor(room.w / 8)));
  const rows = Math.max(1, Math.min(3, Math.floor(room.d / 11)));
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const x = room.x + (room.w / cols) * (i + 0.5);
      const z = room.z + (room.d / rows) * (j + 0.5);
      for (const side of [-1, 1]) {
        const seatX = x + side * 1.9;
        const sofaMesh = sofa(side > 0 ? MAT.fabricSage : MAT.fabricForest);
        sofaMesh.position.set(seatX, 0, z);
        sofaMesh.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        ctx.group.add(sofaMesh);
        ctx.blockers.push({ x: seatX, z, hw: 0.6, hd: 1.1 });
        ctx.seats.push({ id: `cannabis-sofa-${i}-${j}-${side}`, label: 'Lounge Sofa', x: seatX, z, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, kind: 'sofa', y: 0.45 });
      }
      const table = diningTable(1.2, 0.7);
      table.position.set(x, 0, z);
      ctx.group.add(table);
      ctx.blockers.push({ x, z, hw: 0.6, hd: 0.4 });
    }
  }
  for (const corner of [
    { x: room.x + 1.1, z: room.z + 1.1 },
    { x: room.x + room.w - 1.1, z: room.z + 1.1 },
    { x: room.x + 1.1, z: room.z + room.d - 1.1 },
    { x: room.x + room.w - 1.1, z: room.z + room.d - 1.1 },
  ]) {
    place(ctx.group, planter(1.2), corner.x, 0, corner.z);
    ctx.blockers.push({ x: corner.x, z: corner.z, hw: 0.6, hd: 0.6 });
  }
  if (room.w >= 12 && room.d >= 12) {
    const counterMesh = counter(Math.min(room.d - 6, 10), MAT.walnut, MAT.stone);
    counterMesh.position.set(room.x + room.w - 1.3, 0, room.z + room.d / 2);
    counterMesh.rotation.y = Math.PI / 2;
    ctx.group.add(counterMesh);
    ctx.blockers.push({ x: room.x + room.w - 1.3, z: room.z + room.d / 2, hw: 0.6, hd: Math.min(room.d - 6, 10) / 2 });
  }
  ctx.anchors.push({
    id: `cannabis-${Math.round(room.x)}`,
    label: 'Cannabis Lounge',
    hint: 'Take a seat or visit the vapour counter',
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

function furnishShops(ctx: FurnishContext, room: Rect, name: string, front?: Opening | null) {
  // The till stands against the back wall, away from the shop door, with a
  // display table in the middle of the floor.
  const side = front?.side ?? 'south';
  const alongX = side === 'north' || side === 'south';
  const len = Math.min(5.4, (alongX ? room.w : room.d) - 2);
  const cx = room.x + room.w / 2;
  const cz = room.z + room.d / 2;
  const back =
    side === 'south' ? { x: cx, z: room.z + 1.4, ry: 0, fx: 0, fz: 1 } :
    side === 'north' ? { x: cx, z: room.z + room.d - 1.4, ry: Math.PI, fx: 0, fz: -1 } :
    side === 'west' ? { x: room.x + room.w - 1.4, z: cz, ry: -Math.PI / 2, fx: -1, fz: 0 } :
    { x: room.x + 1.4, z: cz, ry: Math.PI / 2, fx: 1, fz: 0 };
  place(ctx.group, counter(len), back.x, 0, back.z, back.ry);
  ctx.blockers.push(alongX ? { x: back.x, z: back.z, hw: len / 2, hd: 0.45 } : { x: back.x, z: back.z, hw: 0.45, hd: len / 2 });
  if ((alongX ? room.d : room.w) > 9 && (alongX ? room.w : room.d) > 5) {
    const tx = cx + back.fx * 1.2;
    const tz = cz + back.fz * 1.2;
    place(ctx.group, diningTable(2.0, 1.0, MAT.walnut), tx, 0, tz, alongX ? 0 : Math.PI / 2);
    ctx.blockers.push(alongX ? { x: tx, z: tz, hw: 1.05, hd: 0.55 } : { x: tx, z: tz, hw: 0.55, hd: 1.05 });
  }
  ctx.anchors.push({
    id: `shop-${Math.round(room.x)}-${Math.round(room.z)}`,
    label: name,
    hint: 'Browse the collection',
    x: back.x + back.fx * 1.3,
    z: back.z + back.fz * 1.3,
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

function furnishBar(ctx: FurnishContext, room: Rect, name: string, front?: Opening | null) {
  // The counter stands on the wall opposite the door, with its bottle shelf
  // against that wall. A north-facing door must not put the back bar in the
  // doorway. `u` runs along the counter, `v` runs from the door into the room.
  const side = front?.side ?? 'south';
  const horizontal = side === 'north' || side === 'south';
  const vIn = side === 'north' || side === 'west' ? 1 : -1;
  const depth = horizontal ? room.d : room.w;
  const doorV = side === 'north' ? room.z : side === 'south' ? room.z + room.d : side === 'west' ? room.x : room.x + room.w;
  const backV = doorV + vIn * depth;
  const span = horizontal ? room.w : room.d;
  const length = Math.min(span - 3, 9);
  const cu = (horizontal ? room.x : room.z) + span / 2;
  const cv = backV - vIn * 2.2;
  const at = (u: number, v: number) => (horizontal ? { x: u, z: v } : { x: v, z: u });
  const box = (a: number, b: number) => (horizontal ? { hw: a, hd: b } : { hw: b, hd: a });
  const yawAlong = horizontal ? 0 : Math.PI / 2;
  place(ctx.group, counter(length, MAT.walnut, MAT.stone), at(cu, cv).x, 0, at(cu, cv).z, yawAlong);
  const shelf = at(cu, backV - vIn * 0.6);
  place(ctx.group, barBack(length), shelf.x, 0, shelf.z, yawAlong + (vIn > 0 ? 0 : Math.PI));
  ctx.blockers.push({ x: at(cu, cv).x, z: at(cu, cv).z, ...box(length / 2, 0.5) });
  ctx.blockers.push({ x: shelf.x, z: shelf.z, ...box(length / 2, 0.3) });
  for (let i = 0; i < Math.floor(length / 1.1); i += 1) {
    const u = cu - length / 2 + 0.8 + i * 1.1;
    const seat = at(u, cv - vIn * 0.95);
    place(ctx.group, diningChair(MAT.fabricForest), seat.x, 0, seat.z, horizontal ? (vIn > 0 ? Math.PI : 0) : vIn > 0 ? Math.PI / 2 : -Math.PI / 2);
    ctx.seats.push({ id: `bar-${Math.round(u)}`, label: 'Bar Stool', x: seat.x, z: seat.z, yaw: horizontal ? (vIn > 0 ? Math.PI : 0) : vIn > 0 ? Math.PI / 2 : -Math.PI / 2, kind: 'chair' });
  }
  // Side banquettes and high tables fill the floor between the bar and the
  // door. They stop 2.6 m short of the door wall, so the doorway stays clear.
  const limitV = doorV + vIn * 2.6;
  const firstRow = cv - vIn * 4.2;
  const gap = Math.abs(limitV - firstRow);
  const rows = gap < 4.2 ? 0 : Math.min(2, Math.floor(gap / 5.2) + 1);
  for (let i = 0; i < rows; i += 1) {
    const raw = cv - vIn * (4.2 + i * 5.2);
    const v = vIn > 0 ? Math.max(limitV, raw) : Math.min(limitV, raw);
    for (const dir of [-1, 1]) {
      const u = cu + dir * Math.min(4.6, span / 2 - 1.6);
      const sofaAt = at(u, v);
      const sofaMesh = sofa(dir > 0 ? MAT.fabricSage : MAT.fabricForest);
      sofaMesh.position.set(sofaAt.x, 0, sofaAt.z);
      sofaMesh.rotation.y = horizontal ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : dir > 0 ? Math.PI : 0;
      ctx.group.add(sofaMesh);
      ctx.blockers.push({ x: sofaAt.x, z: sofaAt.z, ...box(0.6, 1.1) });
      ctx.seats.push({ id: `bar-sofa-${i}-${dir}`, label: 'Bar Banquette', x: sofaAt.x, z: sofaAt.z, yaw: sofaMesh.rotation.y, kind: 'sofa', y: 0.45 });
      const tableAt = at(u - dir * 1.3, v);
      const table = diningTable(1.0, 0.6);
      table.position.set(tableAt.x, 0, tableAt.z);
      table.rotation.y = yawAlong;
      ctx.group.add(table);
      ctx.blockers.push({ x: tableAt.x, z: tableAt.z, ...box(0.5, 0.35) });
    }
  }
  const anchor = at(cu, cv - vIn * 0.9);
  ctx.anchors.push({
    id: `bar-${Math.round(room.x)}`,
    label: name,
    hint: 'Order a drink',
    x: anchor.x,
    z: anchor.z,
    range: 3,
    serves: 'drink',
  });
}

function furnishGym(ctx: FurnishContext, room: Rect) {
  const z0 = room.z;
  const z1 = room.z + room.d;
  const cx = room.x + room.w / 2;
  const block = (parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = box(w, h, d, mat);
    mesh.position.set(x, y + h / 2, z);
    parent.add(mesh);
    return mesh;
  };
  // Mirror wall along the back: a long reflective band over a dark plinth,
  // so the room reads as a training studio and the floor looks twice as deep.
  block(ctx.group, MAT.charcoal, room.w - 1.2, 0.28, 0.16, cx, 0, z0 + 0.55);
  block(ctx.group, FINISH.mirror, room.w - 1.6, 2.1, 0.08, cx, 0.42, z0 + 0.6);
  block(ctx.group, FINISH.steel, room.w - 1.6, 0.1, 0.14, cx, 2.52, z0 + 0.6);

  // Cardio row: treadmills facing the mirror, with a clear 4 m aisle behind.
  const treadmills = Math.max(3, Math.min(8, Math.floor((room.w - 7) / 2.4)));
  for (let i = 0; i < treadmills; i += 1) {
    const x = room.x + 4.2 + i * 2.4;
    const z = z0 + 2.9;
    block(ctx.group, MAT.wallDark, 1.05, 0.16, 1.9, x, 0.16, z);
    block(ctx.group, MAT.charcoal, 0.82, 0.05, 1.3, x, 0.34, z + 0.16);
    block(ctx.group, FINISH.steel, 0.12, 1.05, 0.12, x, 0.32, z - 0.78);
    block(ctx.group, MAT.screen, 0.74, 0.4, 0.08, x, 1.36, z - 0.78);
    block(ctx.group, FINISH.steel, 0.9, 0.06, 0.06, x, 1.2, z - 0.42);
    ctx.blockers.push({ x, z, hw: 0.55, hd: 1.0 });
  }
  place(ctx.group, gymRig(), room.x + room.w - 5.4, 0, z0 + 3.4, -Math.PI / 2);
  ctx.blockers.push({ x: room.x + room.w - 5.4, z: z0 + 3.4, hw: 0.7, hd: 1.0 });

  // Free-weights run along the south wall: two racks, a bench and a plate tree.
  for (let i = 0; i < 2; i += 1) {
    const x = room.x + 5 + i * 5.2;
    const z = z1 - 1.35;
    block(ctx.group, MAT.walnut, 3.6, 0.16, 0.55, x, 0.72, z);
    block(ctx.group, FINISH.steel, 3.4, 0.08, 0.5, x, 0.88, z);
    for (const side of [-1, 1]) block(ctx.group, FINISH.steel, 0.12, 0.72, 0.5, x + side * 1.75, 0, z);
    for (let d = 0; d < 5; d += 1) {
      const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 12), d % 2 ? MAT.brass : MAT.charcoal);
      weight.rotation.z = Math.PI / 2;
      weight.position.set(x - 1.3 + d * 0.65, 1.02, z);
      ctx.group.add(weight);
    }
    ctx.blockers.push({ x, z, hw: 1.9, hd: 0.4 });
  }
  const benchX = room.x + 17.2;
  const benchZ = z1 - 1.4;
  block(ctx.group, MAT.charcoal, 1.9, 0.42, 0.62, benchX, 0.18, benchZ);
  block(ctx.group, MAT.fabricLinen, 1.9, 0.12, 0.62, benchX, 0.48, benchZ);
  ctx.blockers.push({ x: benchX, z: benchZ, hw: 1.0, hd: 0.36 });

  // Mat zone in the middle-west: mats, blocks and two stability balls.
  for (let i = 0; i < 4; i += 1) {
    const x = room.x + 4.4 + (i % 2) * 2.2;
    const z = room.z + 6.4 + Math.floor(i / 2) * 2.4;
    const mat = box(1.9, 0.05, 1.0, i % 2 ? MAT.fabricSage : MAT.fabricBlush);
    mat.position.set(x, 0.03, z);
    ctx.group.add(mat);
    ctx.blockers.push({ x, z, hw: 0.95, hd: 0.5 });
  }
  for (const [x, z] of [[room.x + 9.4, room.z + 7.2], [room.x + 10.6, room.z + 9.4]] as const) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), MAT.fabricBlush);
    ball.position.set(x, 0.42, z);
    ctx.group.add(ball);
    ctx.blockers.push({ x, z, hw: 0.42, hd: 0.42 });
  }

  // Water station and towel shelf by the entrance, clear of the doorway.
  const stationX = room.x + 2.6;
  const stationZ = z1 - 2.2;
  block(ctx.group, MAT.stone, 2.4, 0.94, 0.7, stationX, 0, stationZ);
  block(ctx.group, FINISH.steel, 2.4, 0.08, 0.7, stationX, 0.94, stationZ);
  for (let i = 0; i < 4; i += 1) {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 10), FINISH.cyan);
    bottle.position.set(stationX - 0.7 + i * 0.45, 1.14, stationZ);
    ctx.group.add(bottle);
  }
  ctx.blockers.push({ x: stationX, z: stationZ, hw: 1.2, hd: 0.4 });
  for (let i = 0; i < 2; i += 1) {
    const x = room.x + room.w - 2.0;
    const z = room.z + 6.6 + i * 3.2;
    place(ctx.group, planter(0.9), x, 0, z);
    ctx.blockers.push({ x, z, hw: 0.4, hd: 0.4 });
  }

  ctx.seats.push({ id: `gym-bench-${Math.round(room.x)}`, label: 'Gym Bench', x: benchX, z: benchZ, y: 0.56, yaw: 0, kind: 'bench' });
  ctx.anchors.push({
    id: `gym-${Math.round(room.x)}`,
    label: 'Fitness Studio',
    hint: 'Start a workout',
    x: cx,
    z: z0 + 5.6,
    range: 3.4,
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

function furnishArcade(ctx: FurnishContext, room: Rect, front?: Opening | null) {
  const rows = Math.max(1, Math.floor(room.d / 3));
  const cols = Math.max(2, Math.floor(room.w / 2.2));
  // Keep the doorway apron clear: a cabinet never stands in the 1.9 m strip in
  // front of the opening, so a player can walk in and turn.
  const apron = front
    ? { x0: front.side === 'west' ? room.x : front.side === 'east' ? room.x + room.w - 1.9 : front.at - front.width / 2 - 0.4,
        x1: front.side === 'west' ? room.x + 1.9 : front.side === 'east' ? room.x + room.w : front.at + front.width / 2 + 0.4,
        z0: front.side === 'north' ? room.z : front.side === 'south' ? room.z + room.d - 1.9 : front.at - front.width / 2 - 0.4,
        z1: front.side === 'north' ? room.z + 1.9 : front.side === 'south' ? room.z + room.d : front.at + front.width / 2 + 0.4 }
    : null;
  for (let cx = 0; cx < cols; cx += 1) {
    for (let cz = 0; cz < rows; cz += 1) {
      const x = room.x + 1.2 + cx * 2.0;
      const z = room.z + 2 + cz * 2.4;
      if (apron && x + 0.45 > apron.x0 && x - 0.45 < apron.x1 && z + 0.4 > apron.z0 && z - 0.4 < apron.z1) continue;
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

/** A market stall: counter, striped awning, crates and a hanging name. */
function furnishMarketStall(ctx: FurnishContext, room: Rect, name: string) {
  const stalls = room.w >= 12 ? 2 : 1;
  for (let i = 0; i < stalls; i += 1) {
    const cx = room.x + room.w * ((i + 0.5) / stalls);
    const cz = room.z + room.d * 0.32;
    const len = Math.min(3.4, room.w / stalls - 1.4);
    place(ctx.group, counter(len), cx, 0, cz, 0);
    ctx.blockers.push({ x: cx, z: cz, hw: len / 2 + 0.1, hd: 0.5 });
    // Crates on the floor in front of the counter.
    for (let k = 0; k < 3; k += 1) {
      const x = cx - len / 2 + 0.6 + k * (len / 3);
      const crate = box(0.7, 0.5, 0.5, k % 2 ? MAT.oak : MAT.walnut);
      crate.position.set(x, 0.25, cz + 1.1);
      ctx.group.add(crate);
      const goods = box(0.5, 0.14, 0.34, k % 2 ? FINISH.amber : FINISH.cove);
      goods.position.set(x, 0.56, cz + 1.1);
      ctx.group.add(goods);
      ctx.blockers.push({ x, z: cz + 1.1, hw: 0.4, hd: 0.3 });
    }
    // Striped awning over the counter, tilted out towards the aisle.
    const aw = Math.min(3.7, room.w / stalls - 0.9);
    for (let s = 0; s < 6; s += 1) {
      const stripe = box(aw / 6, 0.04, 1.5, s % 2 ? FINISH.cove : FINISH.pink);
      stripe.position.set(cx - aw / 2 + (aw / 6) * (s + 0.5), 2.62, cz + 0.35);
      stripe.rotation.x = -0.32;
      ctx.group.add(stripe);
    }
    const rail = box(aw + 0.1, 0.06, 0.06, MAT.bronze);
    rail.position.set(cx, 2.72, cz + 1.06);
    ctx.group.add(rail);
    atriumSign(
      ctx.group,
      [{ text: name.toUpperCase(), size: 52, color: '#e9c98f' }],
      Math.min(3.6, aw),
      0.48,
      cx,
      3.15,
      room.z + 0.12,
      0
    );
    ctx.anchors.push({
      id: `${spaceAnchorId(name)}-${i}`,
      label: name,
      hint: 'Browse the stall',
      x: cx,
      z: cz + 1.8,
      range: 2.8,
      serves: i === 0 ? 'meal' : undefined,
    });
  }
}

function spaceAnchorId(name: string) {
  return `market-stall-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

export function furnishRoom(ctx: FurnishContext, room: Rect, space: { id: string; name: string; kind: string }, front?: Opening | null) {
  const label = space.name.toLowerCase();
  if (label.includes('vendor') || label.includes('specialty')) return furnishMarketStall(ctx, room, space.name);
  const tiny = room.w < 4 || room.d < 3.2;
  if (label.includes('arrival hall')) {
    return furnishLounge(ctx, room, true);
  }
  // A plan category is more reliable than a room name: a "Game Lounge" is
  // still the arcade floor, not a sofa lounge.
  if (space.kind === 'arcade') return furnishArcade(ctx, room, front);
  if (space.kind === 'event') return furnishLounge(ctx, room, true);
  if (space.kind === 'service' || space.kind === 'circulation') {
    if (label.includes('office')) furnishOffice(ctx, room);
    return;
  }
  if (tiny) return;
  if (label.includes('cannabis')) return furnishCannabisLounge(ctx, room);
  if (/\bbar\b/.test(label) && !label.includes('restroom')) return furnishBar(ctx, room, space.name, front);
  if (label.includes('cafeteria') || label.includes('dining') || label.includes('grill')) return furnishDining(ctx, room);
  if (label.includes('boutique') || label.includes('gift') || label.includes('provisions') || label.includes('jeweller') || label.includes('florist')) {
    return furnishShops(ctx, room, space.name, front);
  }
  if (
    label.includes('showroom') || label.includes('atelier') || label.includes('retail') ||
    label.includes('salon') || label.includes('barber') || label.includes('makeup') ||
    label.includes('nails') || label.includes('beauty') || label.includes('fragrance') ||
    label.includes('denim') || label.includes('footwear') || label.includes('accessories') ||
    label.includes('tailoring') || label.includes('resortwear') || label.includes('preview') ||
    label.includes('fashion') || label.includes('gallery') || label.includes('wardrobe') ||
    label.includes('studio') ||
    label.includes('living') || label.includes('furniture') || label.includes('lighting') ||
    label.includes('sundries') || label.includes('convenience') || label.includes('goods')
  ) {
    return furnishShops(ctx, room, space.name, front);
  }
  if (label.includes('gaming hall') || label.includes('high-limit') || label.includes('poker')) return furnishCasino(ctx, room);
  if (label.includes('slot')) return furnishSlots(ctx, room);
  if (label.includes('arcade')) return furnishArcade(ctx, room, front);
  if (label.includes('theatre')) return furnishTheatre(ctx, room);
  if (label.includes('bowling')) return furnishBowling(ctx, room);
  if (label.includes('fitness') || label.includes('gym')) return furnishGym(ctx, room);
  // Word-boundary test: "event space" contains the letters "spa" but is not a
  // spa. A plain includes() check furnished the Event Space with treatment beds.
  if (/\bspa\b/.test(label) || label.includes('treatment') || label.includes('wellness') || label.includes('sauna')) return furnishSpa(ctx, room);
  if (label.includes('lounge') || label.includes('reception') || label.includes('concierge') || label.includes('winter garden') || label.includes('reading')) {
    return furnishLounge(ctx, room, label.includes('lounge'), front);
  }
  if (label.includes('theatre')) return furnishTheatre(ctx, room);
  if (label.includes('stage')) return furnishArcade(ctx, room, front);
  if (label.includes('pool bar')) return furnishPoolBar(ctx, room);
  furnishLounge(ctx, room, false, front);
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

/* ─────────────────────────── plan-driven structure ─────────────────────── */

/**
 * The Meridian is built from the plan, not from hand-placed walls. Every
 * builder below reads `shared/resort-architecture.mjs`, so the geometry, the
 * drawings, the map and the door domain cannot drift apart.
 *
 * The structure helpers generalise what the old building did per interior:
 *   - `buildPerimeter` walls the true outline of a multi-plate floor, skipping
 *     edges shared with a neighbouring plate and punching real openings, so an
 *     L-shaped lobby is one continuous space instead of four walled boxes.
 *   - `buildPlanInterior` walls and furnishes every room on a level from its
 *     plan rectangle and shared circulation.
 *   - `buildLiftBank` / `buildEscalator` give every vertical core real,
 *     inspectable geometry.
 */

type PlanSpace = {
  id: string;
  name: string;
  kind: string;
  rect: Rect;
  door?: { wall: 'north' | 'south' | 'east' | 'west'; at: number; width: number };
  /** Frontage type of the designed entrance (storefront, glazed, portal...). */
  front?: { kind: string; width: number };
  note?: string;
  /** An open lounge or desk island: furnished, but no room walls. */
  open?: boolean;
  wing?: string;
  entrance?: { style: string; label: string };
};

type Opening = { side: 'north' | 'south' | 'east' | 'west'; at: number; width: number };

/** Subtract [a,b] spans from a list of spans. */
function subtractSpans(spans: [number, number][], cuts: [number, number][]): [number, number][] {
  let result = spans;
  for (const [ca, cb] of cuts) {
    const next: [number, number][] = [];
    for (const [a, b] of result) {
      if (cb <= a + 0.01 || ca >= b - 0.01) {
        next.push([a, b]);
        continue;
      }
      if (ca > a + 0.01) next.push([a, ca]);
      if (cb < b - 0.01) next.push([cb, b]);
    }
    result = next;
  }
  return result;
}

/**
 * Wall the outline of a plate union. Shared edges between plates are skipped,
 * which is what makes the podium behave as one building.
 */
function buildPerimeter(
  group: THREE.Group,
  blockers: Blocker[],
  plates: Rect[],
  height: number,
  openings: Opening[],
  wallGroups?: Record<string, THREE.Group>
) {
  const sides = ['north', 'south', 'east', 'west'] as const;
  for (const plate of plates) {
    for (const side of sides) {
      const horizontal = side === 'north' || side === 'south';
      const line = side === 'north' ? plate.z : side === 'south' ? plate.z + plate.d : side === 'east' ? plate.x + plate.w : plate.x;
      const from = horizontal ? plate.x : plate.z;
      const to = horizontal ? plate.x + plate.w : plate.z + plate.d;
      // Edges covered by a neighbouring plate are interior, not envelope.
      const neighbourCuts: [number, number][] = [];
      for (const other of plates) {
        if (other === plate) continue;
        const otherLine =
          side === 'north' ? other.z + other.d :
          side === 'south' ? other.z :
          side === 'east' ? other.x :
          other.x + other.w;
        if (Math.abs(otherLine - line) > 0.02) continue;
        const oFrom = horizontal ? other.x : other.z;
        const oTo = horizontal ? other.x + other.w : other.z + other.d;
        const a = Math.max(from, oFrom);
        const b = Math.min(to, oTo);
        if (b - a > 0.05) neighbourCuts.push([a, b]);
      }
      // Plates overlap at their seams so a body can cross them. An edge that
      // runs through the inside of an overlapping plate is interior too;
      // walling it would split one floor into rooms joined by gaps.
      for (const other of plates) {
        if (other === plate) continue;
        const lo = horizontal ? other.z : other.x;
        const hi = horizontal ? other.z + other.d : other.x + other.w;
        if (!(line > lo + 0.05 && line < hi - 0.05)) continue;
        const oFrom = horizontal ? other.x : other.z;
        const oTo = horizontal ? other.x + other.w : other.z + other.d;
        const a = Math.max(from, oFrom);
        const b = Math.min(to, oTo);
        if (b - a > 0.05) neighbourCuts.push([a, b]);
      }
      const doorCuts: [number, number][] = openings
        .filter((opening) => opening.side === side)
        .map((opening) => [opening.at - opening.width / 2, opening.at + opening.width / 2]);
      const spans = subtractSpans([[from, to]], [...neighbourCuts, ...doorCuts]);
      for (const [a, b] of spans) {
        if (b - a < 0.08) continue;
        if (horizontal) {
          wallRun(group, blockers, { axis: 'x', at: line, from: a, to: b, height, side, wallGroups });
        } else {
          wallRun(group, blockers, { axis: 'z', at: line, from: a, to: b, height, side, wallGroups });
        }
      }
    }
  }
}

function plateCeiling(group: THREE.Group, plate: Rect, height: number, lights: number) {
  const ceiling = buildInteriorCeiling({
    width: Math.max(2, plate.w - 0.24),
    depth: Math.max(2, plate.d - 0.24),
    height,
    lights,
    color: 0xefe8dc,
    centerX: plate.x + plate.w / 2,
    centerZ: plate.z + plate.d / 2,
  });
  ceiling.name = 'ceiling';
  // Warm lit plaster: the slab glows faintly so first-person ceilings read
  // as lit plaster instead of a grey lid.
  ceiling.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || mesh.geometry.type !== 'PlaneGeometry') return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat.emissiveIntensity > 0.5) return;
    mat.emissive = new THREE.Color(0xa8834f);
    // A large hall has few fixtures: the slab carries its own warm glow so the
    // middle of the ceiling never falls to black.
    mat.emissiveIntensity = 0.62;
  });
  group.add(ceiling);
  return ceiling;
}

/** Everything that gets walls and furniture on a level. */
function planRoomList(level: { spaces: PlanSpace[] }): PlanSpace[] {
  return level.spaces.filter(
    (space) => space.kind !== 'suite' && space.kind !== 'core' && space.kind !== 'void'
  );
}

/** Keep only spaces whose centre lands on one of the given plates. */
function roomsWithin(plates: Rect[], rooms: PlanSpace[]): PlanSpace[] {
  return rooms.filter((space) => {
    const cx = space.rect.x + space.rect.w / 2;
    const cz = space.rect.z + space.rect.d / 2;
    return plates.some((plate) => insideRect(plate, cx, cz));
  });
}

/**
 * A design as far as geometry is concerned. It is a subset of the shared room
 * design record (`shared/meridian-room-design.mjs`); the persisted record is
 * validated there before it reaches this builder.
 */
export interface ShellDesignPlacement {
  uid: string;
  catalogId?: string;
  /** Original library asset; the version is pinned by the published design. */
  assetId?: string;
  assetVersion?: number;
  /** Dimensions read from the asset model, stored by the server. */
  w?: number;
  d?: number;
  h?: number;
  x: number;
  z: number;
  yaw?: number;
  scale?: number;
}

export interface ShellDesignInput {
  materials?: { floor?: string; wall?: string; ceiling?: string };
  lighting?: { mood?: string; lux?: number; colorTemp?: number };
  features?: string[];
  /** The room's own furniture. Each piece is drawn inside this shell only. */
  placements?: ShellDesignPlacement[];
}

/**
 * One independently manageable piece of shell geometry.
 *
 * The room's walls, floor finish, ceiling finish, furniture, hanging pieces
 * and design lighting all live under `group`. `group` is attached to the level
 * container only while the shell is loaded, so removing one room leaves every
 * neighbour, wall and hallway untouched. `build` is deterministic: it can run
 * again with another design and produces the same room in the same place.
 */
export interface ShellGeometryUnit {
  /** Geometry unit id (`meridian.<level>.<space>`); cabanas share one unit. */
  id: string;
  /** Shell ids that draw this unit. */
  shellIds: string[];
  room: PlanSpace;
  group: THREE.Group;
  wallGroup: THREE.Group;
  decor: THREE.Group;
  upper: THREE.Group;
  blockers: Blocker[];
  seats: SeatSpec[];
  anchors: AnchorSpec[];
  attached: boolean;
  alwaysLoaded: boolean;
  design: ShellDesignInput | null;
  /** Accepts any validated design record; unknown fields are ignored. */
  build: (design?: unknown) => void;
  attach: () => void;
  detach: () => void;
  dispose: () => void;
}

/** Finish ids match `shared/meridian-room-design.mjs` exactly. */
const SHELL_FLOOR_FINISH: Record<string, { color: number; roughness: number }> = {
  oak_parquet: { color: 0xb98d5c, roughness: 0.62 },
  pale_ash: { color: 0xc9ad86, roughness: 0.66 },
  travertine: { color: 0xcbbba1, roughness: 0.4 },
  terrazzo: { color: 0xc4b8a4, roughness: 0.45 },
  polished_concrete: { color: 0x8e8b85, roughness: 0.3 },
  dark_walnut: { color: 0x6f4a2f, roughness: 0.5 },
  veined_marble: { color: 0xd6cdbb, roughness: 0.28 },
  wool_carpet: { color: 0x6d6a63, roughness: 0.95 },
};
const SHELL_WALL_FINISH: Record<string, number> = {
  warm_chalk: 0xe6dfd1,
  linen: 0xd9cdb9,
  sage: 0x8d9a83,
  charcoal: 0x4a4a48,
  bronze: 0x8a6c42,
  ivory: 0xefe8d8,
  clay: 0xa9674d,
  ink: 0x2f3233,
  fluted_timber: 0x6b4a32,
  glazed_brick: 0x7d5145,
};
const SHELL_CEILING_FINISH: Record<string, number> = {
  plaster_white: 0xeee9de,
  exposed_concrete: 0x9b9890,
  timber_slat: 0x7a583c,
  coffered: 0xd8cebb,
  skylit: 0xf4f1ea,
};
const SHELL_LIGHT_MOOD: Record<string, { color: number; intensity: number }> = {
  morning: { color: 0xffe0b8, intensity: 1.2 },
  day: { color: 0xfff4e6, intensity: 1.35 },
  evening: { color: 0xffc98a, intensity: 1.0 },
  night: { color: 0xffa860, intensity: 0.6 },
};

/**
 * Design finish materials are cached by finish id and shared by every shell
 * that selects them. Two rooms with an oak floor get one material, and
 * unloading one room never disposes the other's floor. This is the renderer
 * side of the shared-asset ledger in `shared/meridian-coordinates.mjs`.
 */
const SHELL_DESIGN_MATERIALS = new Map<string, THREE.MeshStandardMaterial>();
function shellDesignMaterial(key: string, color: number, roughness: number): THREE.MeshStandardMaterial {
  const cached = SHELL_DESIGN_MATERIALS.get(key);
  if (cached) return cached;
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.04 });
  mat.name = `shell-finish:${key}`;
  mat.userData.shellSharedMaterial = true;
  SHELL_DESIGN_MATERIALS.set(key, mat);
  return mat;
}

/** Number of shared finish materials currently held by loaded shells. */
export function shellDesignMaterialCount(): number {
  return SHELL_DESIGN_MATERIALS.size;
}

/** Dispose only geometry, and only materials this shell created itself. */
function disposeShellTree(root: THREE.Object3D) {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    // Uploaded GLB geometry and materials live in the shared asset cache, not
    // in this room. Disposing them here would break every other room that
    // reuses the same asset.
    if (!mesh.userData?.assetShared && mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (!material) return;
    for (const entry of Array.isArray(material) ? material : [material]) {
      if (!entry?.userData?.shellOwnedMaterial) continue;
      const map = (entry as THREE.MeshStandardMaterial).map;
      if (map?.userData?.shellOwnedTexture) map.dispose();
      entry.dispose();
    }
  });
  root.clear();
}

function buildPlanInterior(options: {
  plates: Rect[];
  rooms: PlanSpace[];
  height: number;
  level: number;
  floor: THREE.Material;
  ceilingLights?: number;
  openings?: Opening[];
  furnish?: boolean;
  floorRay?: boolean;
  /** Concourses dressed by a dedicated builder instead of the generic benches. */
  dressedHalls?: Set<string>;
  /** Height of the walls round rooms inside the plate (defaults to full height). */
  roomWallHeight?: number;
  /** Extra shell dressing for this level, after the standard room kit. */
  dressShell?: (
    decor: THREE.Group,
    upper: THREE.Group,
    room: PlanSpace,
    sink: FinishSink,
    front: Opening | null
  ) => void;
}) {
  const group = new THREE.Group();
  const blockers: Blocker[] = [];
  const seats: SeatSpec[] = [];
  const anchors: AnchorSpec[] = [];
  const floorRay = buildGround(group, options.plates, options.floor, options.floorRay !== false);
  const wallGroups: Record<string, THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    east: new THREE.Group(),
    west: new THREE.Group(),
  };
  for (const g of Object.values(wallGroups)) group.add(g);

  // Pendants, chandeliers and hanging signs for the shared concourses: faded
  // with the ceilings for the aerial camera, seen in full from the floor.
  const sharedUpper = new THREE.Group();
  sharedUpper.name = 'finish-upper';
  group.add(sharedUpper);
  const wallHeight = options.roomWallHeight ?? contractWallHeight(options.level, options.height - 0.2);
  const circulation = options.rooms.filter((room) => room.kind === 'circulation').map((room) => room.rect);
  const shells = new Map<string, ShellGeometryUnit>();

  const removeFrom = <T,>(list: T[], items: T[]) => {
    for (const item of items) {
      const index = list.indexOf(item);
      if (index >= 0) list.splice(index, 1);
    }
  };

  const createUnit = (room: PlanSpace, unitId: string, shellIds: string[]): ShellGeometryUnit => {
    const shellGroup = new THREE.Group();
    shellGroup.name = `shell:${unitId}`;
    shellGroup.userData.shellId = shellIds[0];
    shellGroup.userData.shellUnit = unitId;
    const roomWallsGroup = new THREE.Group();
    roomWallsGroup.name = 'shell-walls';
    const decor = new THREE.Group();
    decor.name = 'shell-decor';
    const upper = new THREE.Group();
    upper.name = 'shell-upper';
    shellGroup.add(roomWallsGroup, decor, upper);

    const localBlockers: Blocker[] = [];
    const localSeats: SeatSpec[] = [];
    const localAnchors: AnchorSpec[] = [];
    const sink: FinishSink = { blockers: localBlockers, seats: localSeats, anchors: localAnchors };
    const unit: ShellGeometryUnit = {
      id: unitId,
      shellIds,
      room,
      group: shellGroup,
      wallGroup: roomWallsGroup,
      decor,
      upper,
      blockers: localBlockers,
      seats: localSeats,
      anchors: localAnchors,
      attached: false,
      alwaysLoaded: room.kind === 'circulation',
      design: null,
      build: () => {},
      attach: () => {},
      detach: () => {},
      dispose: () => {},
    };

    const build = (designInput?: unknown) => {
      const design = (designInput ?? unit.design) as ShellDesignInput | null;
      unit.design = design;
      if (unit.attached) {
        removeFrom(blockers, localBlockers);
        removeFrom(seats, localSeats);
        removeFrom(anchors, localAnchors);
      }
      localBlockers.length = 0;
      localSeats.length = 0;
      localAnchors.length = 0;
      disposeShellTree(roomWallsGroup);
      disposeShellTree(decor);
      disposeShellTree(upper);

      const opening = circulationOpening(room.rect, circulation);
      // A room's declared door is the authority for its front. The old
      // circulation guess could pick a wall with no door (L2 centre rooms are
      // surrounded by the lobby plate), so the stage and shopfront faced the
      // wrong wall. Fall back to the circulation opening only when no door is
      // declared.
      const declared = room.door
        ? { side: room.door.wall, at: room.door.at, width: room.door.width }
        : null;
      // Keep the circulation opening as well as the door: a centre room can
      // open to the hall on one wall and have its own door on another. The
      // declared door becomes the front, but it must not seal the other way
      // through the room.
      const openings: Opening[] = opening ? [opening] : [];
      if (declared) {
        if (options.level === 2) {
          // Floor 2 centre rooms sit inside the lobby plate: the circulation
          // guess can name the outer wall and cut a hole to the sky, so the
          // declared door is the only opening there.
          openings.length = 0;
          openings.push(declared);
        } else {
          const index = openings.findIndex((entry) => entry.side === declared.side);
          if (index >= 0) openings[index] = declared;
          else openings.push(declared);
        }
      }
      const front = declared ?? opening;

      if (room.kind === 'circulation') {
        if (options.furnish !== false && !options.dressedHalls?.has(room.id)) {
          finishConcourse(decor, upper, room, options.height);
        }
        // An open hall has no room walls; a hall with its own storefront does.
        if (!room.door) {
          isolateMaterials(upper);
          if (unit.attached) {
            blockers.push(...localBlockers);
            seats.push(...localSeats);
            anchors.push(...localAnchors);
          }
          return;
        }
      }

      // Open lounges and desk islands keep the floor continuous: they are
      // furnished but never boxed in.
      if (!room.open) roomWalls(roomWallsGroup, localBlockers, room.rect, wallHeight, openings);
      if (options.furnish !== false) {
        // A stable seed per room means rebuilding one shell never reshuffles a
        // neighbour's chairs.
        const seed = 11 + [...unitId].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 100000, 7);
        const handled =
          room.kind !== 'circulation' &&
          finishRoom(decor, upper, room, sink, { front, wallHeight, ceilingHeight: options.height });
        if (!handled) {
          furnishRoom(
            { group: decor, blockers: localBlockers, seats: localSeats, anchors: localAnchors, rnd: seededRandom(seed) },
            room.rect,
            room,
            front
          );
        }
      }
      options.dressShell?.(decor, upper, room, sink, front);
      applyShellDesign(unit, design, wallHeight, options.height);
      isolateMaterials(upper);

      if (unit.attached) {
        blockers.push(...localBlockers);
        seats.push(...localSeats);
        anchors.push(...localAnchors);
      }
    };

    unit.build = build;
    unit.attach = () => {
      if (unit.attached) return;
      if (!unit.group.parent) group.add(unit.group);
      blockers.push(...localBlockers);
      seats.push(...localSeats);
      anchors.push(...localAnchors);
      unit.attached = true;
      unit.group.visible = true;
    };
    unit.detach = () => {
      if (!unit.attached) return;
      removeFrom(blockers, localBlockers);
      removeFrom(seats, localSeats);
      removeFrom(anchors, localAnchors);
      unit.attached = false;
      unit.group.removeFromParent();
    };
    unit.dispose = () => {
      unit.detach();
      disposeShellTree(roomWallsGroup);
      disposeShellTree(decor);
      disposeShellTree(upper);
      unit.group.removeFromParent();
    };
    return unit;
  };

  for (const room of options.rooms) {
    const shellId = shellIdForSpace(room.id, options.level);
    if (!hasShell(shellId)) {
      // Not a shell (the open lobby desks and the like): build it into the
      // shared concourse as before so no room is lost.
      const opening = room.door
        ? { side: room.door.wall, at: room.door.at, width: room.door.width }
        : circulationOpening(room.rect, circulation);
      if (!room.open) roomWalls(group, blockers, room.rect, wallHeight, opening ? [opening] : []);
      if (options.furnish !== false) {
        const front = opening;
        const sink: FinishSink = { blockers, seats, anchors };
        const handled = room.kind !== 'circulation' && finishRoom(group, sharedUpper, room, sink, { front, wallHeight, ceilingHeight: options.height });
        if (!handled) furnishRoom({ group, blockers, seats, anchors, rnd: seededRandom(11) }, room.rect, room, front);
      }
      continue;
    }
    const unitId = geometryIdForShell(shellId);
    const existing = shells.get(unitId);
    if (existing) {
      existing.shellIds.push(shellId);
      continue;
    }
    const unit = createUnit(room, unitId, [shellId]);
    // The committed per-room overrides are real geometry, not a data file the
    // renderer ignores. Persisted designs follow the same path via
    // `ShellGeometryManager.setDesigns`.
    const overrides = SHELL_DESIGN_OVERRIDES as Record<string, ShellDesignInput | undefined>;
    unit.build(overrides[shellId] ?? null);
    unit.attach();
    shells.set(unitId, unit);
  }

  // Furniture for the public concourses: benches and planters, no walls. This
  // is shared structure, not room geometry, so it never unloads with a shell.
  for (const hall of options.rooms.filter((room) => room.kind === 'circulation')) {
    if (hall.rect.w < 8 || hall.rect.d < 8) continue;
    if (options.dressedHalls?.has(hall.id)) continue;
    const count = Math.min(6, Math.max(1, Math.floor(Math.max(hall.rect.w, hall.rect.d) / 22)));
    for (let i = 0; i < count; i += 1) {
      const alongX = hall.rect.w >= hall.rect.d;
      const t = (i + 0.5) / count;
      // Offset the planter islands from the centre line so the middle of the
      // hall stays a clear walking route.
      const side = i % 2 === 0 ? -1 : 1;
      const x = alongX ? hall.rect.x + hall.rect.w * t : hall.rect.x + hall.rect.w / 2 + side * (hall.rect.w / 2 - 3.2);
      const z = alongX ? hall.rect.z + hall.rect.d / 2 + side * (hall.rect.d / 2 - 3.2) : hall.rect.z + hall.rect.d * t;
      place(group, planter(1.1), x, 0, z);
      blockers.push({ x, z, hw: 0.5, hd: 0.5 });
      const bench = box(2.4, 0.14, 0.55, MAT.fabricLinen);
      bench.position.set(alongX ? x : x + 1.8, 0.45, alongX ? z + 1.8 : z);
      group.add(bench);
      blockers.push({ x: alongX ? x : x + 1.8, z: alongX ? z + 1.8 : z, hw: 1.2, hd: 0.35 });
    }
  }

  buildPerimeter(group, blockers, options.plates, options.height, options.openings ?? [], wallGroups);
  const ceilings: THREE.Object3D[] = options.plates.map((plate) =>
    plateCeiling(group, plate, options.height - 0.12, options.ceilingLights ?? 6)
  );
  // The floor, the walls, the ceiling and the fixtures are shared structure:
  // isolating one room must never hide them, or the view out of its door is a
  // black hole.
  for (const wallGroup of Object.values(wallGroups)) wallGroup.userData.sharedStructure = true;
  sharedUpper.userData.sharedStructure = true;
  for (const ceiling of ceilings) ceiling.userData.sharedStructure = true;
  if (floorRay && typeof floorRay === 'object') {
    (floorRay as THREE.Object3D).userData = { ...(floorRay as THREE.Object3D).userData, sharedStructure: true };
  }
  const plateBoundary = box(0.01, 0.01, 0.01, MAT.stone);
  plateBoundary.visible = false;
  plateBoundary.userData.sharedStructure = true;
  group.add(plateBoundary);
  isolateMaterials(sharedUpper);
  return { group, blockers, seats, anchors, floorRay, ceilings, upper: sharedUpper, wallGroups, shells };
}

/**
 * A real mesh for one placed piece. Kind picks a cheap proxy shape; the piece
 * carries its placement uid so the design studio can pick and drag it.
 * @param {{ id: string, kind: string, w: number, d: number, h: number, color: string }} entry
 * @param {string} uid
 */
function shellPlacementMesh(
  entry: { id: string; kind: string; w: number; d: number; h: number; color: string },
  uid: string
): THREE.Group {
  const group = new THREE.Group();
  group.name = `shell-placement:${uid}`;
  group.userData.designUid = uid;
  group.userData.catalogId = entry.id;
  const material = shellDesignMaterial(`furniture:${entry.id}`, new THREE.Color(entry.color).getHex(), 0.72);
  const accent = shellDesignMaterial(`furniture:${entry.id}:accent`, 0x2f3233, 0.5);
  const { w, d, h } = entry;
  const add = (mesh: THREE.Mesh, y: number, x = 0, z = 0) => {
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.userData.designUid = uid;
    group.add(mesh);
    return mesh;
  };

  if (entry.kind === 'rug') {
    add(box(w, Math.max(0.02, h), d, material), Math.max(0.01, h / 2));
  } else if (entry.kind === 'light') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, h * 0.82, 8), accent);
    add(pole, h * 0.41);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, h * 0.18, 10), material);
    add(shade, h * 0.9);
  } else if (entry.kind === 'plant') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.3, w * 0.36, h * 0.28, 10), accent);
    add(pot, h * 0.14);
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(w * 0.5, 10, 8), material);
    add(leaves, h * 0.62);
  } else if (entry.kind === 'bed') {
    add(box(w, h * 0.5, d, material), h * 0.25);
    add(box(w * 0.9, h * 0.24, d * 0.3, accent), h * 0.62, 0, d * 0.28);
  } else if (entry.kind === 'screen') {
    add(box(w, h, Math.max(0.08, d), accent), h / 2);
    add(box(w * 0.35, 0.05, d * 2.4, material), 0.025);
  } else if (entry.kind === 'counter') {
    add(box(w, h * 0.92, d, accent), h * 0.46);
    add(box(w * 1.02, h * 0.08, d * 1.04, material), h * 0.96);
  } else if (entry.kind === 'storage') {
    add(box(w, h, d, material), h / 2);
    for (let shelf = 1; shelf <= 3; shelf += 1) {
      add(box(w * 0.92, 0.03, d * 0.92, accent), (h * shelf) / 4);
    }
  } else if (entry.kind === 'seat') {
    add(box(w, h * 0.22, d, material), h * 0.35);
    add(box(w, h * 0.62, Math.max(0.08, d * 0.16), material), h * 0.55, 0, -d * 0.42);
    for (const side of [-1, 1]) {
      add(box(0.06, h * 0.24, d * 0.8, accent), h * 0.12, (side * w) / 2 * 0.86, 0);
    }
  } else if (entry.kind === 'table' || entry.kind === 'game') {
    add(box(w, h * 0.12, d, material), h * 0.94);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        add(box(0.07, h * 0.88, 0.07, accent), h * 0.44, (sx * w) / 2 * 0.86, (sz * d) / 2 * 0.82);
      }
    }
  } else if (entry.kind === 'stage') {
    add(box(w, h, d, accent), h / 2);
    add(box(w * 0.98, 0.04, d * 0.98, material), h + 0.02);
  } else {
    add(box(w, h, d, material), h / 2);
  }
  return group;
}

/**
 * Uploaded models are loaded once per asset version and cloned per placement.
 * The cache is shared by every room, so the rooftop lounge and a suite use the
 * same sofa file and GPU upload. Geometry is marked `assetShared`, and the
 * room disposer skips it.
 */
const ASSET_GLTF_LOADER = new GLTFLoader();
const ASSET_MODEL_CACHE = new Map<string, Promise<THREE.Group>>();

function loadAssetTemplate(assetId: string, version: number): Promise<THREE.Group> {
  const key = `${assetId}:${version}`;
  const cached = ASSET_MODEL_CACHE.get(key);
  if (cached) return cached;
  const url = `/api/meridian/assets/${encodeURIComponent(assetId)}/model?v=${encodeURIComponent(String(version))}`;
  const pending = new Promise<THREE.Group>((resolve, reject) => {
    ASSET_GLTF_LOADER.load(
      url,
      (gltf) => {
        const scene = gltf.scene;
        const bounds = new THREE.Box3().setFromObject(scene);
        if (!Number.isFinite(bounds.min.x) || bounds.isEmpty()) {
          reject(new Error('empty asset'));
          return;
        }
        // Furniture sits on the floor and is centred on its placement point.
        const centre = bounds.getCenter(new THREE.Vector3());
        scene.position.set(-centre.x, -bounds.min.y, -centre.z);
        scene.updateMatrixWorld(true);
        scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.assetShared = true;
          mesh.frustumCulled = true;
        });
        resolve(scene);
      },
      undefined,
      reject
    );
  });
  ASSET_MODEL_CACHE.set(key, pending);
  pending.catch(() => ASSET_MODEL_CACHE.delete(key));
  return pending;
}

/** A placed original asset. The proxy box holds the room until the GLB loads. */
function shellAssetPlacementMesh(
  placement: ShellDesignPlacement,
  entry: { w: number; d: number; h: number }
): THREE.Group {
  const group = new THREE.Group();
  group.name = `shell-asset:${placement.uid}`;
  group.userData.designUid = placement.uid;
  group.userData.assetId = placement.assetId;
  group.userData.assetVersion = placement.assetVersion;
  const proxyMaterial = shellDesignMaterial(`asset:${placement.assetId}:proxy`, 0x6f8f88, 0.9);
  const proxy = box(entry.w * 0.7, entry.h * 0.7, entry.d * 0.7, proxyMaterial);
  proxy.position.y = entry.h * 0.35;
  proxy.userData.designUid = placement.uid;
  group.add(proxy);
  if (!placement.assetId || !placement.assetVersion) return group;
  void loadAssetTemplate(placement.assetId, placement.assetVersion)
    .then((template) => {
      // The room may have unloaded while the file was in flight.
      if (!group.parent) return;
      proxy.geometry.dispose();
      group.clear();
      const model = template.clone(true);
      model.traverse((object) => {
        object.userData.designUid = placement.uid;
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) mesh.userData.assetShared = true;
      });
      group.add(model);
    })
    .catch(() => {
      // Keep the proxy; a deleted asset must not blank out the room.
    });
  return group;
}

/**
 * Apply one room's design on top of its own walls and furniture.
 *
 * The finish overlays are new geometry, not visibility toggles: a floor slab,
 * a ceiling plane, a paint layer on that room's wall meshes, a room light and
 * its feature fit-out. All materials are owned by the shell and disposed when
 * the shell unloads or rebuilds, so no other room changes appearance.
 */
function applyShellDesign(
  unit: ShellGeometryUnit,
  design: ShellDesignInput | null | undefined,
  wallHeight: number,
  levelHeight: number
) {
  const { rect } = unit.room;
  const inset = WALL_THICKNESS / 2 + 0.02;
  const w = rect.w - inset * 2;
  const d = rect.d - inset * 2;
  if (w <= 0.2 || d <= 0.2) return;

  const floorKey = design?.materials?.floor ?? 'travertine';
  const floor = SHELL_FLOOR_FINISH[floorKey] ?? SHELL_FLOOR_FINISH.travertine;
  if (floor) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shellDesignMaterial(`floor:${floorKey}`, floor.color, floor.roughness));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(rect.x + rect.w / 2, 0.012, rect.z + rect.d / 2);
    mesh.receiveShadow = true;
    mesh.name = `shell-floor:${unit.id}`;
    unit.decor.add(mesh);
  }

  const ceilingKey = design?.materials?.ceiling ?? 'plaster_white';
  const ceiling = SHELL_CEILING_FINISH[ceilingKey] ?? SHELL_CEILING_FINISH.plaster_white;
  // A pavilion whose walls stop below the structural ceiling is open to its
  // clerestory or atrium; a room ceiling there would wall off the shared volume.
  if (ceiling && levelHeight - wallHeight < 0.6) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shellDesignMaterial(`ceiling:${ceilingKey}`, ceiling, 0.9));
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(rect.x + rect.w / 2, levelHeight - 0.14, rect.z + rect.d / 2);
    mesh.name = `shell-ceiling:${unit.id}`;
    unit.upper.add(mesh);
  }

  const wallKey = design?.materials?.wall ?? 'warm_chalk';
  const wallColor = SHELL_WALL_FINISH[wallKey] ?? SHELL_WALL_FINISH.warm_chalk;
  if (wallColor !== undefined) {
    unit.wallGroup.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = mesh.material as THREE.Material;
      if (!source || Array.isArray(mesh.material)) return;
      mesh.material = shellDesignMaterial(`wall:${wallKey}`, wallColor, 0.82);
    });
  }

  const lighting = design?.lighting;
  const mood = lighting?.mood ? SHELL_LIGHT_MOOD[lighting.mood] : undefined;
  if (mood || Number.isFinite(lighting?.lux)) {
    const lux = Number.isFinite(lighting?.lux) ? Number(lighting!.lux) : 320;
    const color = Number.isFinite(lighting?.colorTemp) ? new THREE.Color().setHSL(0.08, 0.35, 0.72) : undefined;
    const light = new THREE.PointLight(mood?.color ?? 0xffe4c0, Math.min(2.4, Math.max(0.15, lux / 320)), Math.max(6, Math.hypot(w, d) * 0.8), 1.6);
    light.position.set(rect.x + rect.w / 2, Math.min(wallHeight * 0.72, 3.2), rect.z + rect.d / 2);
    light.name = `shell-light:${unit.id}`;
    light.userData.shellDesignLight = true;
    if (color) light.color.lerp(color, 0.15);
    unit.decor.add(light);
  }

  // The design's own furniture. Every piece is built into this shell's decor
  // group and gets its own blocker, so adding or removing one never touches a
  // neighbour. Geometry is disposed with the room; the coloured finishes are
  // shared by the design-material cache.
  for (const placement of design?.placements ?? []) {
    const yaw = normalizeYaw(placement.yaw ?? 0);
    const scale = Number.isFinite(placement.scale) ? Math.max(0.5, Math.min(2, Number(placement.scale))) : 1;
    let entry = furnitureById(placement.catalogId);
    if (!entry && placement.assetId) {
      // The published record carries the dimensions the server read from the
      // pinned model version. The renderer still waits for the real file, but
      // the boundary check has a real size before the GLB arrives.
      const w = Number(placement.w ?? 0);
      const d = Number(placement.d ?? 0);
      const h = Number(placement.h ?? 0);
      if (w > 0 && d > 0 && h > 0) {
        entry = { id: placement.assetId, label: placement.assetId, kind: 'asset', w, d, h, color: '#8ea6a0' };
      }
    }
    if (!entry) continue;
    const group = placement.assetId
      ? shellAssetPlacementMesh(placement, entry)
      : shellPlacementMesh(entry, placement.uid);
    group.position.set(placement.x, 0, placement.z);
    group.rotation.y = (yaw * Math.PI) / 180;
    group.scale.setScalar(scale);
    unit.decor.add(group);
    const { hw, hd } = placementHalfExtents(entry, yaw, scale);
    unit.blockers.push({ x: placement.x, z: placement.z, hw, hd });
  }

  const features = new Set(design?.features ?? []);
  const cx = rect.x + rect.w / 2;
  const cz = rect.z + rect.d / 2;
  if (features.has('reading_nook')) {
    const chair = box(0.9, 0.5, 0.9, shellDesignMaterial('feature:reading_nook', SHELL_WALL_FINISH.sage, 0.9));
    chair.position.set(rect.x + 1.4, 0.25, rect.z + rect.d - 1.4);
    unit.decor.add(chair);
    unit.blockers.push({ x: rect.x + 1.4, z: rect.z + rect.d - 1.4, hw: 0.55, hd: 0.55 });
  }
  if (features.has('planter_bed')) {
    place(unit.decor, planter(1.2), rect.x + rect.w - 1.4, 0, rect.z + 1.4);
    unit.blockers.push({ x: rect.x + rect.w - 1.4, z: rect.z + 1.4, hw: 0.6, hd: 0.6 });
  }
  if (features.has('display_table')) {
    const table = box(1.8, 0.78, 0.9, shellDesignMaterial('feature:display_table', SHELL_FLOOR_FINISH.dark_walnut.color, 0.55));
    table.position.set(cx, 0.39, cz);
    unit.decor.add(table);
    unit.blockers.push({ x: cx, z: cz, hw: 0.9, hd: 0.45 });
  }
  if (features.has('stage')) {
    const stage = box(Math.min(5, w * 0.5), 0.32, 2.2, shellDesignMaterial('feature:stage', 0x2c2622, 0.8));
    stage.position.set(cx, 0.16, rect.z + rect.d * 0.28);
    unit.decor.add(stage);
    unit.blockers.push({ x: cx, z: rect.z + rect.d * 0.28, hw: Math.min(5, w * 0.5) / 2, hd: 1.1 });
  }
}

/* ─────────────────────────── vertical circulation ─────────────────────── */

function buildLiftBank(options: { x: number; z: number; ry?: number; cars?: number; label?: string }) {
  const group = new THREE.Group();
  group.position.set(options.x, 0, options.z);
  group.rotation.y = options.ry ?? 0;
  group.userData.isElevator = true;
  group.userData.liftLabel = options.label ?? 'Meridian Lift';
  const cars = options.cars ?? 2;
  const width = cars * 1.16 + 0.7;
  const back = box(width, 2.9, 0.16, MAT.walnut);
  back.position.set(0, 1.45, -0.62);
  group.add(back);
  const doors: THREE.Mesh[] = [];
  for (let car = 0; car < cars; car += 1) {
    const cx = -width / 2 + 1.05 + car * 1.16;
    for (const side of [-1, 1]) {
      const jamb = box(0.14, 2.95, 0.3, MAT.bronze);
      jamb.position.set(cx + side * 0.54, 1.48, 0.02);
      group.add(jamb);
    }
    const door = box(0.96, 2.6, 0.08, MAT.bronze);
    door.position.set(cx, 1.3, 0.04);
    group.add(door);
    doors.push(door);
  }
  const header = box(width, 0.24, 0.34, MAT.bronze);
  header.position.set(0, 3.0, 0.02);
  group.add(header);
  const indicator = box(width * 0.5, 0.26, 0.05, new THREE.MeshStandardMaterial({ color: 0x39ff14, emissive: 0x39ff14, emissiveIntensity: 1.2 }));
  indicator.position.set(0, 3.26, 0.08);
  group.add(indicator);
  const plaque = box(width * 0.7, 0.22, 0.04, MAT.charcoal);
  plaque.position.set(0, 2.72, 0.06);
  group.add(plaque);
  return { group, doors, width };
}

function buildEscalator(options: { x: number; z: number; w: number; d: number; direction: 1 | -1 }) {
  const group = new THREE.Group();
  group.position.set(options.x, 0, options.z);
  const length = Math.hypot(options.d, 3.2);
  const steps = Math.max(10, Math.round(options.d * 1.6));
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    const step = box(options.w - 0.5, 0.16, options.d / steps + 0.02, MAT.charcoal);
    step.position.set(0, t * 3.1, options.d / 2 - t * options.d * options.direction);
    group.add(step);
    if (i % 3 === 0) {
      const strip = box(options.w - 0.7, 0.02, 0.06, MAT.bulb);
      strip.position.set(0, t * 3.1 + 0.09, options.d / 2 - t * options.d * options.direction);
      group.add(strip);
    }
  }
  for (const side of [-1, 1]) {
    const glass = box(0.06, 1.4, length, MAT.glass);
    glass.position.set(side * (options.w / 2 - 0.15), 1.9, 0);
    glass.rotation.x = Math.atan2(3.1, options.d) * options.direction;
    group.add(glass);
  }
  const base = box(options.w, 0.5, 1.2, MAT.stone);
  base.position.set(0, 0.25, options.d / 2 * options.direction);
  group.add(base);
  const top = box(options.w, 0.5, 1.2, MAT.stone);
  top.position.set(0, 3.35, -options.d / 2 * options.direction);
  group.add(top);
  return group;
}

function buildStairBlock(x: number, z: number, w: number, d: number, height: number) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const flights = Math.max(6, Math.round(height * 2));
  for (let i = 0; i < flights; i += 1) {
    const t = i / flights;
    const step = box(w - 0.4, height / flights, d / flights, MAT.stone);
    step.position.set(0, (i + 0.5) * (height / flights), -d / 2 + (i + 0.5) * (d / flights));
    group.add(step);
  }
  const rail = box(0.08, 1.0, d, MAT.bronze);
  rail.position.set(-w / 2 + 0.2, height * 0.55, 0);
  group.add(rail);
  return group;
}

function placePlanDoor(
  group: THREE.Group,
  id: string,
  style: 'amenity' | 'bathroom' | 'suite' | 'housekeeping',
  position: { x: number; z: number },
  side: 'north' | 'south' | 'east' | 'west',
  size: { width: number; height: number },
  colors: { frame: number; leaf: number },
  label?: string
) {
  const rig = createDoorRig({
    id,
    style,
    width: size.width,
    height: size.height,
    hinge: 'left',
    swing: side === 'north' || side === 'west' ? -1 : 1,
    frameColor: colors.frame,
    leafColor: colors.leaf,
    label,
  });
  rig.group.position.set(position.x, 0, position.z);
  rig.group.rotation.y = side === 'east' ? -Math.PI / 2 : side === 'west' ? Math.PI / 2 : side === 'south' ? Math.PI : 0;
  rig.setState(false, false, true);
  group.add(rig.group);
  return rig;
}

/* ─────────────────────────── Level 1 · Grand Lobby ─────────────────────── */

export function buildMeridianLobby(): HotelLobbyHandles {
  const level = levelByNumber(1)!;
  // Level 1 is one connected floor: the atrium, arrival hall, Fashion Hall,
  // Dining Hall, spa, back of house and both prows. Walking the building is a
  // single continuous scene; the doors on its internal walls open rooms.
  const plates = levelPlates(level) as Rect[];
  const rooms = planRoomList(level as unknown as { spaces: PlanSpace[] });

  const built = buildPlanInterior({
    plates,
    // Every plan room is built. Open desks and lounges carry `open: true`, so
    // they are furnished without walls and the floor stays continuous.
    rooms,
    dressedHalls: MERIDIAN_DRESSED_HALLS,
    level: 1,
    // Shops and destination rooms on the 9.6 m floor are pavilions with an open
    // clerestory above, so each wing reads as one volume from any camera.
    roomWallHeight: 4.4,
    height: level.height,
    floor: MAT.floor,
    ceilingLights: 32,
    openings: [{ side: 'south', at: 0, width: 8 }],
  });
  void MERIDIAN_OPEN_LOBBY_ROOMS;
  const group = built.group;

  // The Meridian Atrium: the central plate's ceiling is cut open over the
  // void, and the atrium dresses the floor, galleries and skylight above it.
  {
    const a = MERIDIAN_ATRIUM;
    const centralIndex = plates.findIndex(
      (plate) => plate.x <= a.x && plate.z <= a.z && plate.x + plate.w >= a.x + a.w && plate.z + plate.d >= a.z + a.d
    );
    if (centralIndex >= 0) {
      const plate = plates[centralIndex];
      const previous = built.ceilings[centralIndex];
      previous.parent?.remove(previous);
      const holed = new THREE.Group();
      holed.name = 'ceiling';
      const slab = new THREE.Mesh(
        ringSlabGeometry(
          { x0: plate.x, z0: plate.z, x1: plate.x + plate.w, z1: plate.z + plate.d },
          { x0: a.x, z0: a.z, x1: a.x + a.w, z1: a.z + a.d }
        ),
        new THREE.MeshStandardMaterial({ color: 0xd8c9ae, roughness: 0.92, side: THREE.DoubleSide })
      );
      slab.rotation.x = Math.PI / 2;
      slab.position.y = level.height - 0.12;
      holed.add(slab);
      group.add(holed);
      built.ceilings[centralIndex] = holed;
    }
    const atrium = buildMeridianAtrium();
    group.add(atrium.ground, atrium.upper);
    built.ceilings.push(atrium.upper, built.upper);
    built.blockers.push(...atrium.blockers);
    built.seats.push(...atrium.seats);
    built.anchors.push(...atrium.anchors);
    // Each wing hall gets its own cove light, framed end wall and corner
    // planting so the 44 m run reads as a designed concourse.
    for (const wing of FLOOR1_WINGS) {
      dressMeridianWingHall(atrium.ground, atrium.blockers, wing);
    }
  }

  // Fixed atrium chandeliers over the triple-height hall. They hang inside
  // the volume, so they fade with the ceilings for the isometric camera.
  const chandeliers = new THREE.Group();
  chandeliers.name = 'atrium-chandeliers';
  group.add(chandeliers);
  built.ceilings.push(chandeliers);
  for (const [x, z] of [
    [-10, -9],
    [10, -9],
    [-10, 9],
    [10, 9],
  ] as const) {
    const chandelier = new THREE.Group();
    chandelier.position.set(x, 7.2, z);
    for (const radius of [2.2, 1.4]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.06, 8, 44), MAT.brass);
      ring.rotation.x = Math.PI / 2;
      chandelier.add(ring);
    }
    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), MAT.bulb);
      bulb.position.set(Math.cos(angle) * 2.2, 0.08, Math.sin(angle) * 2.2);
      chandelier.add(bulb);
    }
    chandeliers.add(chandelier);
  }
  isolateMaterials(chandeliers);

  // Lift banks on the plan's cores.
  const elevators: ElevatorBank[] = [];
  // The approved Floor 1 banks: four cars each, doors facing the atrium.
  const bankPositions = FLOOR1_LIFT_BANKS.map((bank) => ({
    id: bank.id,
    x: bank.rect.x + bank.rect.w / 2,
    z: bank.rect.z + bank.rect.d / 2,
    ry: bank.faces === 'south' ? Math.PI : 0,
    cars: bank.cars,
  }));
  for (const bank of bankPositions) {
    const builtBank = buildLiftBank({ x: bank.x, z: bank.z, ry: bank.ry, cars: bank.cars, label: bank.id });
    group.add(builtBank.group);
    elevators.push({
      id: bank.id,
      group: builtBank.group,
      doors: builtBank.doors,
      pos: { x: bank.x, z: bank.z },
    });
    built.blockers.push({ x: bank.x, z: bank.z, hw: builtBank.width / 2, hd: 1.0 });
  }

  // Broad wing portals and every destination entrance. A tap on any of them is
  // a real shell transition: entry spawns just inside the entrance and exit
  // returns to the same place in the wing.
  const interactiveDoors: DoorRig[] = [];
  // The four wing mouths are open architectural portals built by the atrium
  // module: no leaf, no frame rig, and nothing to open. Only the restroom
  // entrance is a real door here.
  {
    // The leaf must fill the 2.4 m opening the plan cuts into the restroom's
    // east wall, or a strip of the parlour shows through beside the door.
    const restroom = level.spaces.find((space) => space.id === 'atrium-restrooms');
    const spec = { id: 'lobby:restrooms', side: 'east' as const, x: 15.5, z: 7.5, label: 'Atrium Restrooms' };
    const rig = placePlanDoor(
      group,
      spec.id,
      'bathroom',
      { x: spec.x, z: spec.z },
      spec.side,
      { width: restroom?.door?.width ?? 2.4, height: 2.3 },
      { frame: PALETTE.walnut, leaf: PALETTE.walnut },
      spec.label
    );
    const stand = lobbyDoorStandPoint(spec.id) ?? { x: spec.x - 2.2, z: spec.z };
    rig.setInteractionPoint(stand.x, stand.z, 2.4);
    interactiveDoors.push(rig);
  }
  // One interactive entrance for each of the 24 wing destinations.
  for (const destination of FLOOR1_DESTINATIONS) {
    const r = destination.rect;
    const door = destination.door!;
    const horizontal = door.wall === 'north' || door.wall === 'south';
    const x = horizontal ? door.at : door.wall === 'west' ? r.x : r.x + r.w;
    const z = horizontal ? (door.wall === 'north' ? r.z : r.z + r.d) : door.at;
    const rig = placePlanDoor(
      group,
      `meridian.l1.${destination.id}`,
      'amenity',
      { x, z },
      door.wall,
      { width: Math.min(door.width, 5.4), height: 4.2 },
      { frame: PALETTE.walnut, leaf: PALETTE.walnut },
      destination.name
    );
    const stand = lobbyDoorStandPoint(`meridian.l1.${destination.id}`) ?? {
      x: x + (door.wall === 'west' ? 2.4 : door.wall === 'east' ? -2.4 : 0),
      z: z + (door.wall === 'north' ? 2.4 : door.wall === 'south' ? -2.4 : 0),
    };
    rig.setInteractionPoint(stand.x, stand.z, 3.8);
    interactiveDoors.push(rig);
  }
  void LOBBY_DOOR_GEOMETRY;

  // The marketplace door sits in a short wall stub; a limestone portal with
  // piers either side and a lit lintel makes it read as the way down to B1.
  {
    const pier = (x0: number, x1: number) => {
      const mesh = box(x1 - x0, 4.4, 0.6, MAT.stone);
      mesh.position.set((x0 + x1) / 2, 2.2, 28);
      group.add(mesh);
      const cap = box(x1 - x0 + 0.08, 0.08, 0.68, MAT.brass);
      cap.position.set((x0 + x1) / 2, 4.44, 28);
      group.add(cap);
      built.blockers.push({ x: (x0 + x1) / 2, z: 28, hw: (x1 - x0) / 2, hd: 0.3 });
    };
    pier(-19.5, -17.2);
    pier(-14.8, -13.5);
    const lintel = box(6.0, 1.4, 0.6, MAT.stone);
    lintel.position.set(-16.5, 3.7, 28);
    group.add(lintel);
    for (const [z, ry] of [[27.68, Math.PI], [28.32, 0]] as const) {
      atriumSign(group, [{ text: 'MARKETPLACE', size: 92, color: '#e9c98f' }, { text: 'LL · Shops · Food Hall · Metro', size: 40, color: '#d9ccb5', weight: '400' }], 4.2, 0.95, -16.4, 3.72, z, ry);
    }
  }

  for (const esc of Object.values(ESCALATORS) as { id: string; x: number; z: number; w: number; d: number }[]) {
    const arcade = buildEscalator({ x: esc.x + esc.w / 2, z: esc.z + esc.d / 2, w: esc.w, d: esc.d, direction: -1 });
    group.add(arcade);
    built.blockers.push({ x: esc.x + esc.w / 2, z: esc.z + esc.d / 2, hw: esc.w / 2 - 0.3, hd: esc.d / 2 });
  }

  // Grand arrival doors, hinged, at the street entrance of the Lifestyle Wing.
  const streetDoorGroup = new THREE.Group();
  streetDoorGroup.position.set(0, 0, 61.4);
  const leftPivot = new THREE.Group();
  leftPivot.position.set(-4.1, 0, 0);
  const rightPivot = new THREE.Group();
  rightPivot.position.set(4.1, 0, 0);
  for (const [pivot, dir] of [[leftPivot, 1], [rightPivot, -1]] as const) {
    const leaf = box(4.0, 3.6, 0.12, MAT.glass);
    leaf.position.set(dir * 2.0, 1.8, 0);
    pivot.add(leaf);
    const stile = box(0.12, 3.6, 0.16, MAT.brass);
    stile.position.set(dir * 4.0, 1.8, 0);
    pivot.add(stile);
  }
  streetDoorGroup.add(leftPivot, rightPivot);
  group.add(streetDoorGroup);


  const seats: HotelSeat[] = built.seats.map((seat) => ({
    id: seat.id,
    label: seat.label,
    mesh: new THREE.Group(),
    seatPos: { x: seat.x, y: seat.y ?? 0.46, z: seat.z },
    approachPos: { x: seat.x + Math.sin(seat.yaw) * 1.05, z: seat.z + Math.cos(seat.yaw) * 1.05 },
    facingYaw: seat.yaw,
  }));

  const baseWalkable = makeWalkable(plates, built.blockers);
  const isWalkable = (x: number, z: number, radius = 0.28) => {
    if (doorsBlockPoint(interactiveDoors, x, z, radius)) return false;
    return baseWalkable(x, z, radius);
  };

  function updateLobby(_elapsed: number, delta: number, px: number, pz: number) {
    const dk = 1 - Math.exp(-9 * delta);
    for (const bank of elevators) {
      const near = Math.hypot(px - bank.pos.x, pz - bank.pos.z) < 3.4;
      bank.doors.forEach((door, index) => {
        const closed = index % 2 === 0 ? -0.28 : 0.28;
        door.position.x = THREE.MathUtils.lerp(door.position.x, near ? (index % 2 === 0 ? -0.75 : 0.75) : closed, dk);
      });
    }
    const porch = Math.hypot(px, pz - 60);
    const swing = porch < 4.2 ? 0.95 : 0;
    leftPivot.rotation.y = THREE.MathUtils.lerp(leftPivot.rotation.y, -swing, dk);
    rightPivot.rotation.y = THREE.MathUtils.lerp(rightPivot.rotation.y, swing, dk);
  }

  return {
    lobbyGroup: group,
    groundRaycastPlane: built.floorRay as THREE.Mesh,
    elevatorGroup: elevators[0].group,
    streetDoorGroup,
    elevLeftDoor: elevators[0].doors[0],
    elevRightDoor: elevators[0].doors[1] ?? elevators[0].doors[0],
    streetDoorLeftPivot: leftPivot,
    streetDoorRightPivot: rightPivot,
    elevatorPos: elevators[0].pos,
    streetDoorPos: { x: 0, z: 59 },
    elevators,
    seats,
    anchors: built.anchors,
    npcs: [],
    interactiveDoors,
    ceilings: built.ceilings,
    shells: built.shells,
    updateLobby,
    isWalkable,
    setWallCutaway: cutawayControl(group, built.wallGroups, {}),
  };
}

/* ─────────────────────────── Level 2 · Gaming & nightlife ─────────────── */

/* ─────────────────────────── B1 · Marketplace ─────────────────────────── */

/**
 * A shallow lit display inside a shop doorway. The room behind the opening is
 * its own networked shell and is hidden while the player is on the street, so
 * this fills the opening: a coloured backdrop, two display plinths with goods
 * and a warm light strip. It belongs to the shared level, never to the shell.
 */
function addShopWindow(
  parent: THREE.Group,
  ax: number,
  az: number,
  alongX: boolean,
  dir: number,
  width: number,
  kind: string
) {
  const depth = 1.15;
  const color = kind === 'portal' ? 0x9d6234 : kind === 'glazed' ? 0x6f8286 : 0x9d7a52;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.02 });
  const backW = width + 0.5;
  const back = alongX ? box(backW, 2.9, 0.12, mat) : box(0.12, 2.9, backW, mat);
  back.position.set(alongX ? ax : ax - dir * depth, 1.45, alongX ? az - dir * depth : az);
  parent.add(back);
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0xe8ddcb, roughness: 0.8 });
  for (const [off, h] of [[-0.55, 0.55], [0.15, 0.85]] as const) {
    const plinth = box(0.5, h, 0.5, plinthMat);
    plinth.position.set(
      alongX ? ax + off : ax - dir * (depth * 0.55),
      h / 2,
      alongX ? az - dir * (depth * 0.55) : az + off
    );
    parent.add(plinth);
    const goods = box(0.34, 0.2, 0.34, new THREE.MeshStandardMaterial({ color: 0xb4603f, roughness: 0.8 }));
    goods.position.set(plinth.position.x, h + 0.08, plinth.position.z);
    parent.add(goods);
  }
  const strip = alongX ? box(backW - 0.3, 0.05, 0.2, FINISH.amber) : box(0.2, 0.05, backW - 0.3, FINISH.amber);
  strip.position.set(
    alongX ? ax : ax - dir * (depth - 0.1),
    2.86,
    alongX ? az - dir * (depth - 0.1) : az
  );
  parent.add(strip);
}

/**
 * Interior dressing for a Marketplace destination. The room is its own shell,
 * so everything the player should see inside it is built here: a shelving run
 * opposite the door, the destination name on the back wall, display plinths, a
 * rug and a pendant. Deterministic per room, and it hides with the room when
 * the street is showing.
 */
function dressMarketplaceShell(
  decor: THREE.Group,
  upper: THREE.Group,
  room: PlanSpace,
  sink: FinishSink,
  _front: Opening | null
) {
  if (room.kind === 'circulation') return;
  const r = room.rect;
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  const doorWall = room.door?.wall ?? 'south';
  const back =
    doorWall === 'north' ? 'south' : doorWall === 'south' ? 'north' : doorWall === 'east' ? 'west' : 'east';
  const inX = back === 'north' || back === 'south';
  const runLength = Math.max(2.4, Math.min(5, (inX ? r.w : r.d) - 2.6));

  const shelf = shelving(runLength);
  if (back === 'north') place(decor, shelf, cx, 0, r.z + 0.55, 0);
  else if (back === 'south') place(decor, shelf, cx, 0, r.z + r.d - 0.55, Math.PI);
  else if (back === 'west') place(decor, shelf, r.x + 0.55, 0, cz, Math.PI / 2);
  else place(decor, shelf, r.x + r.w - 0.55, 0, cz, -Math.PI / 2);

  const signX = back === 'west' ? r.x + 0.14 : back === 'east' ? r.x + r.w - 0.14 : cx;
  const signZ = back === 'north' ? r.z + 0.14 : back === 'south' ? r.z + r.d - 0.14 : cz;
  const ry =
    back === 'north' ? 0 : back === 'south' ? Math.PI : back === 'west' ? Math.PI / 2 : -Math.PI / 2;
  atriumSign(
    decor,
    [{ text: room.name.toUpperCase(), size: 58, color: '#e9c98f' }],
    Math.min(4.6, runLength),
    0.5,
    signX,
    3.24,
    signZ,
    ry
  );

  // Two plinths, off the walking line from the door.
  for (const [dx, dz] of [[-2, 0.4], [2, 0.4]] as const) {
    const plinth = box(0.6, 1, 0.6, MAT.stone);
    plinth.position.set(cx + dx, 0.5, cz + dz);
    decor.add(plinth);
    const goods = box(0.34, 0.18, 0.34, FINISH.amber);
    goods.position.set(cx + dx, 1.09, cz + dz);
    decor.add(goods);
    sink.blockers.push({ x: cx + dx, z: cz + dz, hw: 0.4, hd: 0.4 });
  }

  const rug = box(Math.max(2, Math.min(4.4, r.w - 3)), 0.03, Math.max(2, Math.min(3.4, r.d - 3)), MAT.fabricLinen);
  rug.position.set(cx, 0.015, cz);
  decor.add(rug);

  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.34, 16, 1, true), FINISH.amber);
  shade.position.set(cx, 3.62, cz);
  upper.add(shade);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xffcf7a, emissiveIntensity: 1.5 })
  );
  bulb.position.set(cx, 3.48, cz);
  upper.add(bulb);
  const cord = box(0.03, 1.1, 0.03, MAT.charcoal);
  cord.position.set(cx, 4.3, cz);
  upper.add(cord);
}

function buildMarketplace(): AmenityInterior {
  const level = levelByNumber(0)!;
  const plates = levelPlates(level) as Rect[];
  const rooms = planRoomList(level as unknown as { spaces: PlanSpace[] });
  const built = buildPlanInterior({
    plates,
    rooms,
    height: level.height,
    level: 0,
    floor: MAT.floorWarm,
    ceilingLights: 34,
    dressShell: dressMarketplaceShell,
    // Internal walls reach the plate ceiling: a 3.3 m wall under a 4.9 m slab
    // leaves a black band across the whole level.
    roomWallHeight: level.height - 0.2,
    openings: [
      { side: 'south', at: 0, width: 12 },
    ],
  });
  const group = built.group;

  /**
   * One designed entrance. It is the room's own plan door: two piers, a header
   * and a leaf, in the finish the frontage calls for. The interaction anchor
   * sits in front of it and enters the room's shell through this door.
   */
  const buildEntrance = (room: PlanSpace) => {
    const door = room.door;
    if (!door) return;
    const r = room.rect;
    const front = room.front ?? null;
    const kind = front?.kind ?? 'storefront';
    if (kind === 'service') {
      // A back-of-house door is a solid leaf: it closes the opening, so the
      // hall never shows a black hole where the room behind is hidden.
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x6d6257, roughness: 0.85 });
      if (door.wall === 'north' || door.wall === 'south') {
        const z = door.wall === 'north' ? r.z : r.z + r.d;
        const dir = door.wall === 'north' ? -1 : 1;
        const leaf = box(door.width + 0.1, 3.3, 0.16, leafMat);
        leaf.position.set(door.at, 1.65, z + dir * 0.02);
        group.add(leaf);
        const handle = box(0.06, 0.06, 0.3, MAT.bronze);
        handle.position.set(door.at + door.width * 0.3, 1.05, z + dir * 0.14);
        group.add(handle);
        atriumSign(
          group,
          [{ text: room.name.toUpperCase(), size: 52, color: '#cfc2ad' }],
          Math.min(3.4, door.width + 1.2),
          0.36,
          door.at,
          3.62,
          z + dir * 0.1,
          door.wall === 'north' ? Math.PI : 0
        );
      } else {
        const x = door.wall === 'west' ? r.x : r.x + r.w;
        const dir = door.wall === 'west' ? -1 : 1;
        const leaf = box(0.16, 3.3, door.width + 0.1, leafMat);
        leaf.position.set(x + dir * 0.02, 1.65, door.at);
        group.add(leaf);
        atriumSign(
          group,
          [{ text: room.name.toUpperCase(), size: 52, color: '#cfc2ad' }],
          Math.min(3.4, door.width + 1.2),
          0.36,
          x + dir * 0.1,
          3.62,
          door.at,
          door.wall === 'west' ? -Math.PI / 2 : Math.PI / 2
        );
      }
      // The leaf still needs its entrance anchor: a service destination is
      // enterable like any other, it just has a plain door.
      if (door.wall === 'north' || door.wall === 'south') {
        const z = door.wall === 'north' ? r.z : r.z + r.d;
        const dir = door.wall === 'north' ? -1 : 1;
        built.anchors.push({
          id: `entrance:${room.id}`,
          label: room.name,
          hint: `Enter ${room.name}`,
          x: door.at,
          z: z + dir * 2.0,
          range: 3.2,
          enters: shellIdForSpace(room.id, 0),
          doorId: `${shellIdForSpace(room.id, 0)}#0`,
        });
      } else {
        const x = door.wall === 'west' ? r.x : r.x + r.w;
        const dir = door.wall === 'west' ? -1 : 1;
        built.anchors.push({
          id: `entrance:${room.id}`,
          label: room.name,
          hint: `Enter ${room.name}`,
          x: x + dir * 2.0,
          z: door.at,
          range: 3.2,
          enters: shellIdForSpace(room.id, 0),
          doorId: `${shellIdForSpace(room.id, 0)}#0`,
        });
      }
      return;
    }
    const glazed = kind === 'glazed' || kind === 'storefront';
    const pierMat = kind === 'portal' ? MAT.stone : MAT.bronze;
    const half = door.width / 2;
    const porch = 0.9;
    if (door.wall === 'north' || door.wall === 'south') {
      const z = door.wall === 'north' ? r.z : r.z + r.d;
      const dir = door.wall === 'north' ? -1 : 1;
      for (const side of [-1, 1]) {
        const pier = box(0.5, 3.4, 0.5, pierMat);
        pier.position.set(door.at + side * (half + 0.3), 1.7, z);
        group.add(pier);
        built.blockers.push({ x: door.at + side * (half + 0.3), z, hw: 0.3, hd: 0.3 });
      }
      const header = box(door.width + 1.1, 0.3, 0.45, pierMat);
      header.position.set(door.at, 3.5, z);
      group.add(header);
      if (glazed) {
        const glass = box(door.width, 3.4, 0.05, MAT.glass);
        glass.position.set(door.at, 1.7, z + dir * 0.18);
        group.add(glass);
      }
      // The room behind the opening is its own networked shell, so it is hidden
      // from the street. A shallow lit display sits just inside the doorway: the
      // shopfront reads as a shop instead of a dark hole, and the name sign over
      // the header tells the player which destination the door belongs to.
      addShopWindow(group, door.at, z, true, dir, door.width, kind);
      atriumSign(
        group,
        [{ text: room.name.toUpperCase(), size: 58, color: '#e9c98f' }],
        Math.min(5.0, door.width + 2.4),
        0.6,
        door.at,
        3.98,
        z + dir * 0.07,
        door.wall === 'north' ? Math.PI : 0
      );
      const blade = box(door.width, 0.07, 0.9, MAT.charcoal);
      blade.position.set(door.at, 0.035, z + dir * porch / 2);
      group.add(blade);
      built.anchors.push({
        id: `entrance:${room.id}`,
        label: room.name,
        hint: front?.kind === 'portal' ? `Step into ${room.name}` : `Enter ${room.name}`,
        x: door.at,
        z: z + dir * (porch + 1.1),
        range: 3.2,
        enters: shellIdForSpace(room.id, 0),
        doorId: `${shellIdForSpace(room.id, 0)}#0`,
      });
    } else {
      const x = door.wall === 'west' ? r.x : r.x + r.w;
      const dir = door.wall === 'west' ? -1 : 1;
      for (const side of [-1, 1]) {
        const pier = box(0.5, 3.4, 0.5, pierMat);
        pier.position.set(x, 1.7, door.at + side * (half + 0.3));
        group.add(pier);
        built.blockers.push({ x, z: door.at + side * (half + 0.3), hw: 0.3, hd: 0.3 });
      }
      const header = box(0.45, 0.3, door.width + 1.1, pierMat);
      header.position.set(x, 3.5, door.at);
      group.add(header);
      if (glazed) {
        const glass = box(0.05, 3.4, door.width, MAT.glass);
        glass.position.set(x + dir * 0.18, 1.7, door.at);
        group.add(glass);
      }
      addShopWindow(group, x, door.at, false, dir, door.width, kind);
      atriumSign(
        group,
        [{ text: room.name.toUpperCase(), size: 58, color: '#e9c98f' }],
        Math.min(5.0, door.width + 2.4),
        0.6,
        x + dir * 0.07,
        3.98,
        door.at,
        door.wall === 'west' ? -Math.PI / 2 : Math.PI / 2
      );
      built.anchors.push({
        id: `entrance:${room.id}`,
        label: room.name,
        hint: `Enter ${room.name}`,
        x: x + dir * (porch + 1.1),
        z: door.at,
        range: 3.2,
        enters: shellIdForSpace(room.id, 0),
        doorId: `${shellIdForSpace(room.id, 0)}#0`,
      });
    }
  };

  for (const room of rooms) buildEntrance(room);

  // Rotating vendor kiosks: a counter under a lit canopy, set back to the sides
  // of the promenade so the street centre stays open.
  const kioskSpots: { x: number; z: number; side: number; name: string }[] = [
    { x: -10.6, z: -2, side: -1, name: 'Makers Market' },
    { x: 10.6, z: 12, side: 1, name: 'Flower Cart' },
    { x: -10.6, z: 26, side: -1, name: 'Coffee Cart' },
    { x: 10.6, z: 38, side: 1, name: 'Bakery Stall' },
  ];
  kioskSpots.forEach((spot, index) => {
    const ry = spot.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    place(group, counter(2.6, MAT.walnut, MAT.stone), spot.x, 0, spot.z, ry);
    for (const [dx, dz] of [[-1.1, -0.7], [1.1, -0.7]] as const) {
      const post = box(0.08, 2.5, 0.08, MAT.bronze);
      post.position.set(spot.x + dx, 1.25, spot.z + dz);
      group.add(post);
    }
    const canopy = box(2.8, 0.1, 1.7, MAT.bronze);
    canopy.position.set(spot.x, 2.52, spot.z - 0.02);
    group.add(canopy);
    const glow = box(2.4, 0.04, 1.3, FINISH.amber);
    glow.position.set(spot.x, 2.45, spot.z - 0.02);
    group.add(glow);
    for (const [dx, color] of [[-0.7, 0x9a5f4a], [0, 0x556b5d], [0.7, 0xb08a54]] as const) {
      const crate = box(0.42, 0.26, 0.42, new THREE.MeshStandardMaterial({ color, roughness: 0.82 }));
      crate.position.set(spot.x + dx, 1.19, spot.z - 0.02);
      group.add(crate);
    }
    atriumSign(
      group,
      [{ text: spot.name.toUpperCase(), size: 54, color: '#f2e6c8' }],
      2.4,
      0.4,
      spot.x - spot.side * 0.86,
      2.28,
      spot.z,
      spot.side > 0 ? Math.PI / 2 : -Math.PI / 2
    );
    built.blockers.push({ x: spot.x, z: spot.z, hw: 0.9, hd: 1.4 });
    built.anchors.push({
      id: `market-kiosk-${spot.side > 0 ? 'e' : 'w'}${index}`,
      label: spot.name,
      hint: 'Browse this week’s makers',
      x: spot.x - spot.side * 1.7,
      z: spot.z,
      range: 2.6,
    });
  });

  // FRIENDR Line Metro gates across the south hall, with the departures board over
  // the gate line.
  for (let i = 0; i < 6; i += 1) {
    const gx = -10 + i * 4;
    const gate = box(1.1, 1.1, 0.4, MAT.bronze);
    gate.position.set(gx, 0.55, 55);
    group.add(gate);
    built.blockers.push({ x: gx, z: 55, hw: 0.6, hd: 0.3 });
    for (const side of [-1, 1]) {
      const paddle = box(0.7, 0.8, 0.04, MAT.glass);
      paddle.position.set(gx + side * 0.9, 0.85, 55);
      group.add(paddle);
    }
    const go = box(0.5, 0.05, 0.2, FINISH.cyan);
    go.position.set(gx, 1.12, 55);
    group.add(go);
  }
  {
    const frame = box(9.6, 1.5, 0.3, MAT.bronze);
    frame.position.set(0, 3.85, 55.6);
    group.add(frame);
    for (const [z, ry] of [[55.43, Math.PI], [55.77, 0]] as const) {
      atriumSign(
        group,
        [
          { text: 'LOFTLINE METRO · DEPARTURES', size: 56, color: '#e9c98f' },
          { text: 'L1  City Centre        2 min', size: 40, color: '#f2e6c8', weight: '400' },
          { text: 'L2  Harbour & Beach    6 min', size: 40, color: '#f2e6c8', weight: '400' },
          { text: 'L3  Airport Express   11 min', size: 40, color: '#f2e6c8', weight: '400' },
        ],
        9.2,
        1.34,
        0,
        3.85,
        z,
        ry
      );
    }
    for (const x of [-4.4, 4.4]) {
      const rod = box(0.05, 1.1, 0.05, MAT.bronze);
      rod.position.set(x, 4.9, 55.6);
      group.add(rod);
    }
    const band = box(40, 0.05, 0.3, FINISH.amber);
    band.position.set(0, 0.03, 53.4);
    group.add(band);
  }
  // The 12 m street opening in the south wall looks onto Meridian Boulevard.
  // A dim lit panel one metre behind it stops the doorway reading as a hole.
  {
    const night = new THREE.MeshStandardMaterial({
      color: 0x1d2534,
      emissive: 0x27364f,
      emissiveIntensity: 0.55,
      roughness: 0.9,
    });
    const backdrop = box(11.6, 4.6, 0.12, night);
    backdrop.position.set(0, 2.3, 63);
    group.add(backdrop);
    for (let i = 0; i < 14; i += 1) {
      const lamp = box(0.3, 0.16, 0.06, FINISH.amber);
      lamp.position.set(-5 + (i % 7) * 1.6, 1.4 + Math.floor(i / 7) * 1.1, 62.9);
      group.add(lamp);
    }
    for (const side of [-1, 1]) {
      const pier = box(0.5, 5, 0.5, MAT.bronze);
      pier.position.set(side * 6.0, 2.5, 62);
      group.add(pier);
    }
    const doorGlass = box(11.2, 3.4, 0.05, MAT.glass);
    doorGlass.position.set(0, 1.7, 62);
    group.add(doorGlass);
  }
  built.anchors.push({
    id: 'market-metro-gates',
    label: 'FRIENDR Line Metro Gates',
    hint: 'The metro concourse opens onto Meridian Boulevard',
    x: 0,
    z: 58,
    range: 3,
  });
  built.anchors.push({
    id: 'market-food-hall',
    label: 'Marketplace Food Hall',
    hint: 'Order from the food hall counters',
    x: 55,
    z: 37,
    range: 3.4,
    serves: 'meal',
  });

  // Bank A: the full-range lift bank. Two cars open into the Marketplace Lift
  // Lobby and two into the promenade landing beside it, exactly as the plan
  // records them, so the Lower Level is reached and left by lift only.
  const elevators: ElevatorBank[] = [];
  for (const def of Object.values(CORES) as { id: string; name: string; kind: string; x: number; z: number; w: number; d: number; serves: number[] }[]) {
    if (def.kind !== 'elevator' || !def.serves.includes(0)) continue;
    const cx = def.x + def.w / 2;
    const cz = def.z + def.d / 2;
    if (!plates.some((plate) => insideRect(plate, cx, cz))) continue;
    const bank = buildLiftBank({ x: cx, z: cz, ry: Math.PI, cars: 2, label: def.id });
    group.add(bank.group);
    elevators.push({ id: def.id, group: bank.group, doors: bank.doors, pos: { x: cx, z: cz } });
    built.blockers.push({ x: cx, z: cz, hw: bank.width / 2, hd: 1 });
    built.anchors.push({
      id: `lift:${def.id}`,
      label: `${def.name}`,
      hint: 'Call the lift · Bank A serves every floor, Lower Level through Roof',
      x: cx,
      z: cz + 4.2,
      range: 3.4,
    });
  }

  return {
    group,
    groundRaycastPlane: built.floorRay as THREE.Mesh,
    entrancePos: { x: 0, z: 40 },
    elevators,
    exitTo: 'lobby',
    exitLine: 56,
    exitSide: 'south',
    exitHalfWidth: 6,
    seats: built.seats.map((seat) => ({
      id: seat.id,
      label: seat.label,
      seatPos: { x: seat.x, y: seat.y ?? 0.46, z: seat.z },
      approachPos: { x: seat.x + Math.sin(seat.yaw) * 1.05, z: seat.z + Math.cos(seat.yaw) * 1.05 },
      facingYaw: seat.yaw,
    })),
    anchors: built.anchors,
    shells: built.shells,
    update: () => {},
    isWalkable: makeWalkable(plates, built.blockers),
    setWallCutaway: cutawayControl(group, built.wallGroups, {}),
    ...amenityOcclusion(built, plates, level.height),
  };
}

/** Ceilings and hung fixtures for the interior occlusion, with the floor's footprint. */
function amenityOcclusion(built: { ceilings: THREE.Object3D[]; upper: THREE.Object3D }, plates: Rect[], height: number) {
  const b = boundsOf(plates);
  return {
    ceilings: [
      ...built.ceilings.map((object) => ({ object, height: height - 0.12 })),
      { object: built.upper, height: Math.min(3.4, height - 1.2) },
    ],
    bounds: { minX: b.x - 1, maxX: b.x + b.w + 1, minZ: b.z - 1, maxZ: b.z + b.d + 1 },
  };
}

type AmenityKey = 'casino' | 'food_court' | 'boutique' | 'offices' | 'resort-wing' | 'entertainment-wing' | 'restrooms' | 'marketplace';

/**
 * Premium interiors reached from the lobby. The gaming floor and the
 * marketplace are the full planned floors; the rest are the individual
 * pavilions the same plan defines, kept so saved locations still resolve.
 */
export function buildMeridianAmenity(location: AmenityKey): AmenityInterior {
  if (location === 'marketplace') return buildMarketplace();

  const specs: Record<
    Exclude<AmenityKey, 'marketplace'>,
    {
      level: number;
      plates: Rect[];
      match: (space: PlanSpace) => boolean;
      entry: { x: number; z: number };
      exitTo: 'lobby' | 'casino';
      exitLine: number;
      halfWidth: number;
      exitSide?: 'south' | 'west' | 'east';
    }
  > = {
    casino: {
      level: 2,
      plates: levelPlates(levelByNumber(2)!) as Rect[],
      match: () => true,
      // The plus-shaped floor arrives in the central Entertainment Lobby and
      // leaves at the south front, beside the nightclub.
      entry: { x: 0, z: 0 },
      exitTo: 'lobby',
      exitLine: 62.4,
      halfWidth: 3,
    },
    'entertainment-wing': {
      level: 2,
      plates: [{ x: -36, z: -36, w: 72, d: 72 }, { x: -36, z: 35, w: 72, d: 27 }],
      match: (space) =>
        ['nightclub', 'club-lounge', 'vip-lounge', 'music-venue', 'ent-bar', 'ent-event-space', 'arcade-hall'].includes(space.id),
      entry: { x: 0, z: 32 },
      exitTo: 'casino',
      exitLine: 34.6,
      halfWidth: 2.6,
      exitSide: 'south',
    },
    boutique: {
      level: 1,
      plates: [{ x: -92, z: -28, w: 56, d: 64 }, { x: -106, z: -12, w: 14, d: 36 }],
      match: (space) => space.id.startsWith('retail-') || space.kind === 'circulation',
      entry: { x: -34, z: -6 },
      exitTo: 'lobby',
      exitLine: -36,
      halfWidth: 2.6,
      exitSide: 'west',
    },
    food_court: {
      level: 1,
      plates: [{ x: 36, z: -28, w: 56, d: 64 }, { x: 92, z: -12, w: 14, d: 36 }],
      match: (space) => space.id.startsWith('dining-') || space.id.startsWith('grand-restaurant') || space.id === 'cafe' || space.id === 'food-hall' || space.id.startsWith('kitchen'),
      entry: { x: 34, z: -6 },
      exitTo: 'lobby',
      exitLine: 36,
      halfWidth: 2.6,
      exitSide: 'east',
    },
    offices: {
      level: 1,
      plates: [{ x: 0, z: -58, w: 48, d: 30 }],
      match: (space) => ['security', 'management', 'operations', 'staff-facilities', 'rear-concourse', 'back-of-house', 'storage-rear', 'gathering-hall', 'rear-restrooms', 'maintenance-access'].includes(space.id),
      entry: { x: 2, z: -30 },
      exitTo: 'lobby',
      exitLine: -28,
      halfWidth: 2.2,
      exitSide: 'east',
    },
    'resort-wing': {
      level: 1,
      plates: [{ x: -46, z: -56, w: 30, d: 28 }],
      match: (space) => space.id.startsWith('spa-'),
      entry: { x: -38, z: -31 },
      exitTo: 'lobby',
      exitLine: -28,
      halfWidth: 2.2,
      exitSide: 'south',
    },
    restrooms: {
      level: 1,
      plates: [{ x: 18, z: 32, w: 10, d: 10 }],
      match: (space) => space.id === 'lobby-restrooms',
      entry: { x: 20, z: 36 },
      exitTo: 'lobby',
      exitLine: 32,
      halfWidth: 1.6,
      exitSide: 'east',
    },
  };
  const config = specs[location];
  const level = levelByNumber(config.level)!;
  // L2 is 12.0 m floor-to-floor with 10.2 m clear; the 1.8 m above the clear
  // height is structure and services. Other levels use their full height.
  const roomHeight = Number(level.clear ?? level.height);
  const allRooms = planRoomList(level as unknown as { spaces: PlanSpace[] });
  const rooms = roomsWithin(config.plates, allRooms.filter((space) => config.match(space)));
  const built = buildPlanInterior({
    plates: config.plates,
    rooms,
    height: roomHeight,
    level: config.level,
    floor: config.level === 2 ? MAT.floorWarm : MAT.floorWarm,
    ceilingLights: config.level === 2 ? 22 : 8,
    openings: [{ side: config.exitSide ?? 'south', at: config.entry.x, width: 4 }],
  });
  const group = built.group;
  if (config.level === 2 && location === 'casino') decorateEntertainmentFloor(group, built.blockers, built.seats);
  const elevators: ElevatorBank[] = [];
  for (const def of Object.values(CORES) as { id: string; kind: string; x: number; z: number; w: number; d: number; serves: number[] }[]) {
    if (def.kind !== 'elevator' || !def.serves.includes(config.level)) continue;
    if (!config.plates.some((plate) => insideRect(plate, def.x + def.w / 2, def.z + def.d / 2))) continue;
    const bank = buildLiftBank({ x: def.x + def.w / 2, z: def.z + def.d / 2, ry: Math.PI, cars: 2, label: def.id });
    group.add(bank.group);
    elevators.push({ id: def.id, group: bank.group, doors: bank.doors, pos: { x: def.x + def.w / 2, z: def.z + def.d / 2 } });
    built.blockers.push({ x: def.x + def.w / 2, z: def.z + def.d / 2, hw: bank.width / 2, hd: 1 });
  }

  return {
    group,
    groundRaycastPlane: built.floorRay as THREE.Mesh,
    entrancePos: config.entry,
    exitTo: config.exitTo,
    exitLine: config.exitLine,
    exitSide: config.exitSide,
    exitHalfWidth: config.halfWidth,
    elevators,
    seats: built.seats.map((seat) => ({
      id: seat.id,
      label: seat.label,
      seatPos: { x: seat.x, y: seat.y ?? 0.46, z: seat.z },
      approachPos: { x: seat.x + Math.sin(seat.yaw) * 1.05, z: seat.z + Math.cos(seat.yaw) * 1.05 },
      facingYaw: seat.yaw,
    })),
    anchors: built.anchors,
    shells: built.shells,
    update: () => {},
    isWalkable: makeWalkable(config.plates, built.blockers),
    setWallCutaway: cutawayControl(group, built.wallGroups, {}),
    ...amenityOcclusion(built, config.plates, roomHeight),
  };
}

/**
 * Floor 2 set pieces that belong to the level, not to a single plan room:
 * the nightclub DJ stage and dance floor, the theatre proscenium, the casino
 * chip bar and the cannabis lounge planters.
 */
function decorateEntertainmentFloor(
  group: THREE.Group,
  blockers: { x: number; z: number; hw: number; hd: number }[],
  seats: { id: string; label: string; x: number; z: number; y?: number; yaw: number; kind: 'sofa' | 'chair' | 'lounger' | 'bench' }[]
) {
  // ── Nightclub: raised DJ stage on the south wall, dance floor in front ──
  {
    const cx = -14;
    const stageZ = 59.6;
    const stage = box(24, 0.5, 3.4, MAT.charcoal);
    stage.position.set(cx, 0.25, stageZ);
    group.add(stage);
    blockers.push({ x: cx, z: stageZ, hw: 12, hd: 1.7 });
    const desk = box(7.0, 1.05, 0.75, MAT.walnut);
    desk.position.set(cx, 0.85, stageZ - 0.2);
    group.add(desk);
    for (const dx of [-2.2, 0, 2.2]) {
      const deck = box(1.1, 0.08, 0.9, MAT.glass);
      deck.position.set(cx + dx, 1.42, stageZ - 0.2);
      group.add(deck);
    }
    const screen = box(8.0, 3.0, 0.14, MAT.charcoal);
    screen.position.set(cx, 2.6, stageZ + 1.5);
    group.add(screen);
    for (let i = 0; i < 28; i += 1) {
      const tile = box(1.15, 0.03, 1.15, MAT.charcoal);
      tile.position.set(-24 + (i % 7) * 1.35, 0.02, 44 + Math.floor(i / 7) * 1.35);
      group.add(tile);
    }
    for (const side of [-1, 1]) {
      const stack = box(1.2, 2.6, 1.2, MAT.charcoal);
      stack.position.set(cx + side * 13.4, 1.3, stageZ - 2.2);
      group.add(stack);
      blockers.push({ x: cx + side * 13.4, z: stageZ - 2.2, hw: 0.6, hd: 0.6 });
    }
    blockers.push({ x: cx, z: stageZ - 0.2, hw: 3.5, hd: 0.45 });
    seats.push({ id: 'dj-booth-seat', label: 'DJ Booth', x: cx, z: stageZ - 1.4, yaw: 0, kind: 'chair' });
  }
  // ── Theatre: proscenium arch, stage lip and a lit sign ──
  {
    const stageZ = -59.2;
    const proscenium = box(34, 0.9, 0.5, MAT.bronze);
    proscenium.position.set(-7, 7.4, stageZ + 3.4);
    group.add(proscenium);
    for (const side of [-1, 1]) {
      const leg = box(0.9, 7.0, 0.5, MAT.bronze);
      leg.position.set(-7 + side * 16.4, 3.5, stageZ + 3.4);
      group.add(leg);
      blockers.push({ x: -7 + side * 16.4, z: stageZ + 3.4, hw: 0.45, hd: 0.25 });
    }
    for (let i = 0; i < 6; i += 1) {
      const lamp = box(0.7, 0.3, 0.7, MAT.bulb);
      lamp.position.set(-22 + i * 6, 7.0, stageZ + 2.6);
      group.add(lamp);
    }
    const rail = box(50, 0.08, 0.08, MAT.bronze);
    rail.position.set(-7, 4.2, -44.5);
    group.add(rail);
    const sign = box(12, 1.1, 0.16, MAT.bronze);
    sign.position.set(-7, 4.7, -42.06);
    group.add(sign);
  }
  // ── Casino: free-chip cashier counter and a chips-only notice board ──
  {
    const counterMesh = counter(7.0, MAT.walnut, MAT.stone);
    counterMesh.position.set(-39, 0, 31.0);
    group.add(counterMesh);
    blockers.push({ x: -39, z: 31.0, hw: 3.5, hd: 0.6 });
    const board = box(5.2, 1.2, 0.12, MAT.charcoal);
    board.position.set(-39, 2.4, 35.4);
    group.add(board);
  }
  // ── Cannabis lounge: low seating groups, planters and a vapour counter ──
  {
    for (let i = 0; i < 5; i += 1) {
      const z = -2 + i * 8;
      for (const x of [48.5, 56.5]) {
        const sofaMesh = sofa(i % 2 ? MAT.fabricSage : MAT.fabricForest);
        sofaMesh.position.set(x, 0, z);
        sofaMesh.rotation.y = Math.PI / 2;
        group.add(sofaMesh);
        blockers.push({ x, z, hw: 0.6, hd: 1.1 });
        seats.push({ id: `cannabis-sofa-${i}-${x}`, label: 'Lounge Sofa', x, z, yaw: Math.PI / 2, kind: 'sofa', y: 0.45 });
        const table = diningTable(1.1, 0.6);
        table.position.set(x - 1.3, 0, z);
        table.rotation.y = Math.PI / 2;
        group.add(table);
        blockers.push({ x: x - 1.3, z, hw: 0.35, hd: 0.6 });
      }
      for (const x of [43.2, 60.4]) {
        const planterMesh = planter(1.2);
        planterMesh.position.set(x, 0, z);
        group.add(planterMesh);
        blockers.push({ x, z, hw: 0.6, hd: 0.6 });
      }
    }
    const bench = box(9.0, 0.45, 1.2, MAT.fabricSage);
    bench.position.set(56.5, 0.22, 33);
    group.add(bench);
    blockers.push({ x: 56.5, z: 33, hw: 4.5, hd: 0.6 });
  }
  // ── Entertainment Lobby: central gathering ring and a hanging lighting rig ──
  {
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const x = Math.cos(angle) * 6.5;
      const z = Math.sin(angle) * 6.5;
      const sofaMesh = sofa(i % 2 ? MAT.fabricSage : MAT.fabricForest);
      sofaMesh.position.set(x, 0, z);
      sofaMesh.rotation.y = -angle + Math.PI / 2;
      group.add(sofaMesh);
      blockers.push({ x, z, hw: 0.6, hd: 1.1 });
      seats.push({ id: `l2-lobby-${i}`, label: 'Lobby Sofa', x, z, yaw: -angle + Math.PI / 2, kind: 'sofa', y: 0.45 });
    }
    const rig = box(5.0, 0.14, 5.0, MAT.bronze);
    rig.position.set(0, 8.4, 0);
    group.add(rig);
    for (let i = 0; i < 12; i += 1) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), MAT.bulb);
      lamp.position.set(-2.1 + (i % 4) * 1.4, 8.1, -2.1 + Math.floor(i / 4) * 1.4);
      group.add(lamp);
    }
  }
  // ── Social Bar: banquette wall, high tables and a lit bottle shelf ──
  {
    for (let i = 0; i < 3; i += 1) {
      const z = 19 + i * 6;
      const banquet = sofa(i % 2 ? MAT.fabricSage : MAT.fabricForest);
      banquet.position.set(34.5, 0, z);
      banquet.rotation.y = -Math.PI / 2;
      group.add(banquet);
      blockers.push({ x: 34.5, z, hw: 0.6, hd: 1.1 });
      const table = diningTable(1.1, 0.7);
      table.position.set(31.6, 0, z);
      group.add(table);
      blockers.push({ x: 31.6, z, hw: 0.55, hd: 0.4 });
      const stool = box(0.5, 0.45, 0.5, MAT.walnut);
      stool.position.set(30.2, 0.22, z);
      group.add(stool);
    }
    const shelf = box(0.3, 2.2, 8.0, MAT.walnut);
    shelf.position.set(35.6, 1.4, 24);
    group.add(shelf);
    blockers.push({ x: 35.6, z: 24, hw: 0.2, hd: 4.0 });
  }
  // ── Live Music Venue: side banquettes and extra standing tables ──
  {
    for (let i = 0; i < 3; i += 1) {
      const x = 25 + i * 4.5;
      const banquet = sofa(i % 2 ? MAT.fabricBlush : MAT.fabricForest);
      banquet.position.set(x, 0, -33.4);
      group.add(banquet);
      blockers.push({ x, z: -33.4, hw: 1.1, hd: 0.6 });
    }
    for (let i = 0; i < 3; i += 1) {
      const x = 26;
      const z = -29 + i * 5;
      const table = diningTable(1.0, 0.7);
      table.position.set(x, 0, z);
      group.add(table);
      blockers.push({ x, z, hw: 0.5, hd: 0.4 });
    }
  }
  // ── Cannabis Lounge: vapour counter with stools and a centre rug ──
  {
    const vapour = counter(9.0, MAT.walnut, MAT.stone);
    vapour.position.set(59.2, 0, 16);
    vapour.rotation.y = -Math.PI / 2;
    group.add(vapour);
    blockers.push({ x: 59.2, z: 16, hw: 0.6, hd: 4.5 });
    for (let i = 0; i < 5; i += 1) {
      const z = 12 + i * 2.0;
      const stool = box(0.5, 0.5, 0.5, MAT.bronze);
      stool.position.set(57.9, 0.25, z);
      group.add(stool);
      seats.push({ id: `cannabis-stool-${i}`, label: 'Vapour Bar Stool', x: 57.9, z, yaw: Math.PI / 2, kind: 'chair', y: 0.5 });
    }
    const rug = box(10, 0.02, 16, MAT.fabricSage);
    rug.position.set(52, 0.01, 14);
    group.add(rug);
  }
}

/* ─────────────────────────── residential galleries ────────────────────── */

function buildLegacyMeridianGallery(): HotelHallwayHandles {
  const group = new THREE.Group();
  const blockers: Blocker[] = [];
  const plates: Rect[] = [
    RESIDENTIAL_PLATES.spine,
    RESIDENTIAL_PLATES.rear,
    RESIDENTIAL_PLATES.annex,
    RESIDENTIAL_PLATES.rearAnnex,
  ];
  const built = buildGround(group, plates, MAT.floorWarm, true);
  const ceilings: THREE.Object3D[] = plates.map((plate) => plateCeiling(group, plate, 3.44, Math.max(2, Math.round(plate.w / 30))));
  const wallGroups: Record<string, THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    east: new THREE.Group(),
    west: new THREE.Group(),
  };
  for (const g of Object.values(wallGroups)) group.add(g);

  const slotList = RESIDENTIAL_DOOR_SLOTS as { index: number; wing: string; side: string; x: number; z: number }[];
  const northDoors = slotList.filter((slot) => slot.side === 'north');
  const southDoors = slotList.filter((slot) => slot.side === 'south');
  const rearWest = slotList.filter((slot) => slot.side === 'west');
  const rearEast = slotList.filter((slot) => slot.side === 'east');

  // Spine walls: the double-loaded gallery run from x -88 to 88.
  for (const side of ['north', 'south'] as const) {
    wallRun(group, blockers, {
      axis: 'x',
      at: side === 'north' ? -4.2 : 4.2,
      from: -88,
      to: 88,
      height: 3.5,
      openings: [
        ...(side === 'north' ? northDoors : southDoors).map((slot) => ({ at: slot.x, width: 1.08 })),
        // The Garden Gallery and the residents' annex are not suites: they join
        // the spine through their own wide openings, so the corridors really
        // connect instead of ending at a sealed wall.
        ...(side === 'north'
          ? [
              { at: -29.8, width: 6 },
              { at: 30, width: 6 },
            ]
          : []),
      ],
      side,
      wallGroups,
    });
  }
  wallRun(group, blockers, { axis: 'z', at: -88, from: -4.2, to: 4.2, height: 3.5, openings: [{ at: 2.7, width: 2.2 }], side: 'west', wallGroups });
  wallRun(group, blockers, { axis: 'z', at: 88, from: -4.2, to: 4.2, height: 3.5, openings: [{ at: 2.7, width: 2.2 }], side: 'east', wallGroups });

  // Rear gallery: eight-metre link running north from the spine.
  for (const side of ['west', 'east'] as const) {
    wallRun(group, blockers, {
      axis: 'z',
      at: side === 'west' ? -34 : -25.6,
      from: -44,
      to: -4.2,
      height: 3.5,
      openings: (side === 'west' ? rearWest : rearEast).map((slot) => ({ at: slot.z, width: 1.08 })),
      side,
      wallGroups,
    });
  }
  // The rear lift bank stands on the gallery's centre line, so the way into
  // the rear room runs past its east side.
  wallRun(group, blockers, { axis: 'x', at: -44, from: -34, to: -25.6, height: 3.5, openings: [{ at: -26.9, width: 2.2 }], side: 'south', wallGroups });

  // Residents' lounge and the rear room open off the galleries.
  for (const [rect, openingSide, at] of [
    [RESIDENTIAL_PLATES.annex, 'south', RESIDENTIAL_PLATES.annex.x + RESIDENTIAL_PLATES.annex.w / 2] as const,
    [RESIDENTIAL_PLATES.rearAnnex, 'south', -26.9] as const,
  ]) {
    roomWalls(group, blockers, rect, 3.3, [{ side: openingSide, at, width: 4 }]);
  }

  // Lift banks and stairs.
  const elevators: ElevatorBank[] = [];
  for (const def of [
    { id: 'lift-west', x: -80, z: -2.6, ry: Math.PI },
    { id: 'lift-east', x: 80, z: -2.6, ry: Math.PI },
    { id: 'lift-rear', x: -30.2, z: -42.2, ry: Math.PI },
  ] as const) {
    const bank = buildLiftBank({ x: def.x, z: def.z, ry: def.ry, cars: 2, label: def.id });
    group.add(bank.group);
    elevators.push({ id: def.id, group: bank.group, doors: bank.doors, pos: { x: def.x, z: def.z } });
    blockers.push({ x: def.x, z: def.z, hw: bank.width / 2, hd: 1.0 });
  }
  for (const [x, z] of [
    [-86, 2.6],
    [86, 2.6],
    [-31.8, -38],
  ] as const) {
    group.add(buildStairBlock(x, z, 3.6, 2.8, 3.4));
    blockers.push({ x, z, hw: 1.8, hd: 1.4 });
  }

  // Gallery furniture: benches, planters, sconces and art, spread down the
  // 176 m spine so it never reads as an empty corridor.
  for (let x = -80; x <= 80; x += 16) {
    if (Math.abs(x) < 14) continue;
    const bench = box(2.6, 0.16, 0.62, MAT.fabricSage);
    bench.position.set(x, 0.46, 3.4);
    group.add(bench);
    const legs = box(2.2, 0.36, 0.22, MAT.brass);
    legs.position.set(x, 0.22, 3.4);
    group.add(legs);
    blockers.push({ x, z: 3.4, hw: 1.3, hd: 0.4 });
    place(group, planter(1.0), x + 7, 0, -3.3);
    blockers.push({ x: x + 7, z: -3.3, hw: 0.45, hd: 0.45 });
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.3),
      material(x % 32 === 0 ? 0x6b7a5a : 0x8d6b45, { roughness: 0.9 })
    );
    art.position.set(x, 2.1, -4.05);
    group.add(art);
  }
  for (let z = -38; z <= -10; z += 9) {
    place(group, planter(0.9), -32.8, 0, z);
    blockers.push({ x: -32.8, z, hw: 0.4, hd: 0.4 });
  }

  // Gallery finish: a walnut-edged travertine runner down the spine and the
  // Garden Gallery, warm cove lines under the ceiling and bronze sconces
  // between the suite doors (one instanced draw for all of them).
  const galleryUpper = new THREE.Group();
  galleryUpper.name = 'gallery-upper';
  group.add(galleryUpper);
  finishConcourse(group, galleryUpper, { id: 'gallery-spine', name: 'Residential Gallery', kind: 'circulation', rect: RESIDENTIAL_PLATES.spine as Rect }, 3.6);
  finishConcourse(group, galleryUpper, { id: 'gallery-rear', name: 'Garden Gallery', kind: 'circulation', rect: RESIDENTIAL_PLATES.rear as Rect }, 3.6);
  for (const z of [-4.07, 4.07]) {
    const cove = box(176, 0.05, 0.04, FINISH.cove);
    cove.castShadow = false;
    cove.position.set(0, 3.3, z);
    group.add(cove);
  }
  {
    const sconcePositions: { x: number; z: number; ry: number }[] = [];
    for (const [side, z] of [['north', -4.06], ['south', 4.06]] as const) {
      const doorXs = (side === 'north' ? northDoors : southDoors).map((slot) => slot.x);
      for (let x = -86; x <= 86; x += 4) {
        if (doorXs.some((dx) => Math.abs(dx - x) < 1.3)) continue;
        if (Math.abs(x) < 14 && side === 'north') continue;
        sconcePositions.push({ x, z, ry: side === 'north' ? 0 : Math.PI });
      }
    }
    const sconces = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.34, 0.08), FINISH.amber, sconcePositions.length);
    const m4 = new THREE.Matrix4();
    sconcePositions.forEach((p, i) => {
      m4.makeTranslation(p.x, 2.05, p.z);
      sconces.setMatrixAt(i, m4);
    });
    sconces.instanceMatrix.needsUpdate = true;
    group.add(sconces);
  }

  // Each residential floor has its own amenity in the annex and the rear room
  // (winter garden, library, fitness, sky terrace, residents' kitchen, club
  // lounge). One set per floor is built; setFloorState shows the right one.
  const amenityFloors = new Map<number, { group: THREE.Group; blockers: Blocker[] }>();
  for (let floor = 3; floor <= 8; floor += 1) {
    const level = levelByNumber(floor);
    if (!level) continue;
    const floorGroup = new THREE.Group();
    floorGroup.name = `gallery-amenity-${floor}`;
    floorGroup.visible = false;
    const floorBlockers: Blocker[] = [];
    const floorSeats: SeatSpec[] = [];
    const floorAnchors: AnchorSpec[] = [];
    const sinkF: FinishSink = { blockers: floorBlockers, seats: floorSeats, anchors: floorAnchors };
    const spaces = (levelSpaces(level) as unknown as PlanSpace[]).filter((space) => space.kind === 'amenity' || space.kind === 'outdoor' || space.kind === 'service');
    for (const [plate, front] of [
      [RESIDENTIAL_PLATES.annex as Rect, { side: 'south' as const, at: RESIDENTIAL_PLATES.annex.x + RESIDENTIAL_PLATES.annex.w / 2, width: 4 }],
      [RESIDENTIAL_PLATES.rearAnnex as Rect, { side: 'south' as const, at: -26.9, width: 4 }],
    ] as const) {
      const space = spaces.find((entry) => insideRect(plate, entry.rect.x + entry.rect.w / 2, entry.rect.z + entry.rect.d / 2));
      if (!space) continue;
      const room = { id: `${space.id}`, name: space.name, kind: space.kind === 'outdoor' ? 'amenity' : space.kind, rect: plate };
      const handled = finishRoom(floorGroup, galleryUpper, room, sinkF, { front, wallHeight: 3.3, ceilingHeight: 3.6 });
      if (!handled) furnishRoom({ group: floorGroup, blockers: floorBlockers, seats: floorSeats, anchors: floorAnchors, rnd: seededRandom(floor) }, plate, space, front);
    }
    group.add(floorGroup);
    amenityFloors.set(floor, { group: floorGroup, blockers: floorBlockers });
  }
  let activeAmenity: { group: THREE.Group; blockers: Blocker[] } | null = null;
  const showAmenityFloor = (floor: number) => {
    const next = amenityFloors.get(floor) ?? null;
    if (next === activeAmenity) return;
    if (activeAmenity) activeAmenity.group.visible = false;
    activeAmenity = next;
    if (activeAmenity) activeAmenity.group.visible = true;
  };
  showAmenityFloor(4);
  isolateMaterials(galleryUpper);
  ceilings.push(galleryUpper);

  // One door rig per slot; identities are rewritten by setFloorState.
  const doors: HallwayDoorSlot[] = slotList.map((slot) => {
    const doorGroup = new THREE.Group();
    doorGroup.position.set(slot.x, 0, slot.z);
    doorGroup.rotation.y = slot.side === 'east' ? -Math.PI / 2 : slot.side === 'west' ? Math.PI / 2 : slot.side === 'south' ? Math.PI : 0;
    doorGroup.userData.hallDoorIndex = slot.index;
    const rig = createDoorRig({
      id: `suite-entry:${slot.index}`,
      style: 'suite',
      width: 0.96,
      height: 2.26,
      hinge: 'left',
      swing: slot.side === 'north' || slot.side === 'west' ? -1 : 1,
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
    blockers.push({ x: slot.x, z: slot.z, hw: 0.5, hd: 0.4 });
    return {
      index: slot.index,
      x: slot.x,
      z: slot.z,
      side: slot.side as HallwayDoorSlot['side'],
      roomNumber: `4${String(slot.index + 1).padStart(2, '0')}`,
      kind: 'suite',
      resident: null,
      isPlayerSuite: false,
      unlocked: false,
      doorId: `suite-entry:${slot.index}`,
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
    showAmenityFloor(floor);
    doors.forEach((door) => {
      const roomNumber = roomNumberForSlot(floor, door.index);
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
      const stand = hallwayDoorStandPoint({
        side: door.side,
        x: door.x,
        z: door.z,
      }) ?? { x: door.x, z: door.z };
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
    const onPlate = plates.some((plate) => insideRect(plate, x, z, radius + 0.2));
    const inDoor = doors.some((door) => {
      if (!door.doorRig.isOpen()) return false;
      const threshold =
        door.side === 'north' ? z <= -3.5 && z >= -5.4 :
        door.side === 'south' ? z >= 3.5 && z <= 5.4 :
        door.side === 'west' ? x >= door.x - 2.0 && x <= door.x + 0.4 :
        door.side === 'east' ? x <= door.x + 2.0 && x >= door.x - 0.4 :
        x >= 10.6 && x <= 12.6;
      const cross = door.side === 'north' || door.side === 'south' || door.side === 'end'
        ? Math.abs(x - door.x) < (door.side === 'end' ? 1.4 : 0.6)
        : Math.abs(z - door.z) < 0.6;
      return threshold && cross;
    });
    if (doorsBlockPoint(doors.map((door) => door.doorRig), x, z, radius)) return false;
    if (!inDoor && !onPlate) return false;
    for (const blocker of blockers) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) return false;
    }
    for (const blocker of activeAmenity?.blockers ?? []) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) return false;
    }
    return true;
  };

  function updateHallway(_elapsed: number, delta: number, px: number, pz: number) {
    const dk = 1 - Math.exp(-9 * delta);
    for (const bank of elevators) {
      const near = Math.hypot(px - bank.pos.x, pz - bank.pos.z) < 3.0;
      bank.doors.forEach((door, index) => {
        const closed = index % 2 === 0 ? -0.28 : 0.28;
        door.position.x = THREE.MathUtils.lerp(door.position.x, near ? (index % 2 === 0 ? -0.75 : 0.75) : closed, dk);
      });
    }
    for (const door of doors) door.doorRig.update?.(delta);
  }

  return {
    hallwayGroup: group,
    groundRaycastPlane: built as THREE.Mesh,
    elevatorGroup: elevators[0].group,
    elevLeftDoor: elevators[0].doors[0],
    elevRightDoor: elevators[0].doors[1] ?? elevators[0].doors[0],
    elevatorPos: elevators[0].pos,
    elevators,
    doors,
    interactiveDoors: doors.map((door) => door.doorRig),
    ceilings,
    setDoorStates,
    setFloorState,
    updateHallway,
    isWalkable,
    setWallCutaway: cutawayControl(group, wallGroups, {}),
  };
}

/* ─────────────────── residential floors 3-9 · 124 m loop ─────────────── */

/**
 * The seven approved residential floors. One 124 x 124 m plate, one continuous
 * loop, the central Bank A/B core, suites outside and inside the loop, and the
 * floor's own amenity, lounge and service rooms.
 */
export function buildMeridianGallery(): HotelHallwayHandles {
  const group = new THREE.Group();
  group.name = 'residential-floors';
  const blockers: Blocker[] = [];
  const plate = RESIDENTIAL_FLOOR_BOUNDS as Rect;
  const built = buildGround(group, [plate], MAT.floorWarm, true);
  const ceilings: THREE.Object3D[] = [plateCeiling(group, plate, 3.44, 8)];
  const wallGroups: Record<string, THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
    east: new THREE.Group(),
    west: new THREE.Group(),
  };
  for (const g of Object.values(wallGroups)) group.add(g);

  // Outer envelope, with a window bay behind every perimeter suite.
  buildPerimeter(group, blockers, [plate], 3.5, [], wallGroups);

  // Suite walls. Standard floors share one wall set; Level 9 has its own.
  const standardWalls = new THREE.Group();
  const skyWalls = new THREE.Group();
  standardWalls.name = 'residential-suite-walls-standard';
  skyWalls.name = 'residential-suite-walls-sky';
  group.add(standardWalls, skyWalls);
  const buildSuiteWalls = (container: THREE.Group, floor: number) => {
    for (const suite of residentialSuites(floor)) {
      roomWalls(container, blockers, suite.rect, 3.3, [
        { side: suite.door.wall, at: suite.door.at, width: 1.0 },
      ]);
    }
  };
  buildSuiteWalls(standardWalls, 3);
  buildSuiteWalls(skyWalls, 9);
  skyWalls.visible = false;

  // The central core block. Bank A opens north into the amenity, Bank B south
  // into the lounge. Both banks have four cars on the master plan.
  roomWalls(group, blockers, RESIDENTIAL_CORE.block as Rect, 3.35, [
    { side: 'north', at: 0, width: 14 },
    { side: 'south', at: 0, width: 14 },
  ]);
  const elevators: ElevatorBank[] = [];
  for (const bank of RESIDENTIAL_CORE.banks) {
    const builtBank = buildLiftBank({
      x: bank.x + bank.w / 2,
      z: bank.opens === 'north' ? bank.z : bank.z + bank.d,
      ry: bank.opens === 'north' ? Math.PI : 0,
      cars: bank.cars,
      label: bank.name,
    });
    group.add(builtBank.group);
    elevators.push({
      id: bank.id,
      group: builtBank.group,
      doors: builtBank.doors,
      pos: { x: bank.x + bank.w / 2, z: bank.opens === 'north' ? bank.z : bank.z + bank.d },
    });
    blockers.push({
      x: bank.x + bank.w / 2,
      z: bank.opens === 'north' ? bank.z : bank.z + bank.d,
      hw: builtBank.width / 2,
      hd: 0.6,
    });
  }

  // The loop: one continuous public room. A finished runner and coves follow
  // each corridor part, so the 96 m ring reads as a place, not a blank floor.
  const loopUpper = new THREE.Group();
  loopUpper.name = 'residential-loop-upper';
  group.add(loopUpper);
  const loopParts = (RESIDENTIAL_PLANS[0]?.spaces.find((entry) => entry.id === 'residential-loop-3')?.parts ?? []) as Rect[];
  for (const [index, part] of loopParts.entries()) {
    finishConcourse(group, loopUpper, {
      id: `residential-loop-part-${index}`,
      name: 'Residential Loop',
      kind: 'circulation',
      rect: part,
    }, 3.6);
  }

  // The public ring between the central rooms and the loop corridor is the
  // shared residents' lounge. It is the same on every residential floor, so
  // the floors read as one building; each floor's own amenity stays separate.
  // The ring is 14 m deep, so every island keeps 4 m of clear circulation.
  {
    const islands: [number, number][] = [
      [37, 0], [-37, 0], [0, 37], [0, -37],
      [37, 37], [-37, 37], [37, -37], [-37, -37],
    ];
    islands.forEach(([x, z], index) => {
      const rug = box(6.6, 0.02, 4.8, index % 2 ? MAT.fabricForest : MAT.fabricSage);
      rug.position.set(x, 0.015, z);
      group.add(rug);
      // Two sofas face each other across a low table.
      for (const side of [-1, 1]) {
        place(group, sofa(index % 2 ? MAT.fabricSage : MAT.fabricLinen), x, 0, z + side * 1.55, side < 0 ? 0 : Math.PI);
        blockers.push({ x, z: z + side * 1.55, hw: 1.15, hd: 0.5 });
      }
      const table = box(1.7, 0.34, 0.85, MAT.walnut);
      table.position.set(x, 0.17, z);
      group.add(table);
      const tableTop = box(1.8, 0.05, 0.95, MAT.stone);
      tableTop.position.set(x, 0.36, z);
      group.add(tableTop);
      blockers.push({ x, z, hw: 0.9, hd: 0.48 });
      for (const side of [-1, 1]) {
        place(group, planter(0.9), x + side * 2.9, 0, z);
        blockers.push({ x: x + side * 2.9, z, hw: 0.4, hd: 0.4 });
      }
      // A warm pendant marks each island from across the floor.
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), MAT.bronze);
      stem.position.set(x, 3.1, z);
      loopUpper.add(stem);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.5, 0.34, 16), MAT.brass);
      shade.position.set(x, 2.84, z);
      loopUpper.add(shade);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), MAT.bulb);
      bulb.position.set(x, 2.64, z);
      loopUpper.add(bulb);
    });
    // Benches and planting along the four sides of the ring, clear of the loop.
    for (const side of [-1, 1]) {
      for (const offset of [-22, -11, 11, 22]) {
        const bench = box(2.6, 0.14, 0.62, MAT.oak);
        bench.position.set(offset, 0.45, side * 41);
        group.add(bench);
        const legs = box(2.2, 0.36, 0.44, MAT.bronze);
        legs.position.set(offset, 0.18, side * 41);
        group.add(legs);
        blockers.push({ x: offset, z: side * 41, hw: 1.3, hd: 0.35 });
        const benchX = box(0.62, 0.14, 2.6, MAT.oak);
        benchX.position.set(side * 41, 0.45, offset);
        group.add(benchX);
        blockers.push({ x: side * 41, z: offset, hw: 0.35, hd: 1.3 });
      }
    }
  }

  isolateMaterials(loopUpper);
  ceilings.push(loopUpper);

  // One amenity group per floor. It holds the suite-independent rooms around
  // the core: the floor amenity, the lounge, services and the corner nooks.
  const floorGroups = new Map<number, { group: THREE.Group; blockers: Blocker[]; seats: AmenitySeat[]; anchors: RooftopAnchor[] }>();
  const amenityCeilingMat = new THREE.MeshStandardMaterial({
    color: 0xf1e8d9,
    emissive: 0x6a563f,
    emissiveIntensity: 0.55,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  for (const plan of RESIDENTIAL_PLANS) {
    if (!plan) continue;
    const floorGroup = new THREE.Group();
    floorGroup.name = `residential-floor-${plan.floor}`;
    floorGroup.visible = false;
    const floorBlockers: Blocker[] = [];
    const seats: AmenitySeat[] = [];
    const anchors: RooftopAnchor[] = [];
    const sink: FinishSink = { blockers: floorBlockers, seats: seats as never, anchors: anchors as never };
    const rnd = seededRandom(plan.floor * 17);
    const ctx: FurnishContext = { group: floorGroup, blockers: floorBlockers, seats: seats as never, anchors: anchors as never, rnd };
    for (const space of plan.spaces as unknown as PlanSpace[]) {
      if (space.kind === 'suite' || space.id.startsWith('residential-loop-')) continue;
      const openings = space.door
        ? [{ side: space.door.wall, at: space.door.at, width: space.door.width }]
        : [];
      // The amenity hall and residents' lounge sit against the core, and the
      // core wall has a 14 m lift opening on each side. Without a matching
      // opening in the room wall the lift doors are sealed behind it and Bank A
      // and Bank B cannot be reached on foot.
      if (space.id.startsWith('residents-lounge-')) {
        openings.push({ side: 'north', at: 0, width: 14 });
      } else if (space.kind === 'amenity' && Math.abs(space.rect.z + 30) < 0.01) {
        openings.push({ side: 'south', at: 0, width: 14 });
      }
      if (space.kind !== 'outdoor') {
        roomWalls(floorGroup, floorBlockers, space.rect as Rect, 3.25, openings as never);
        // Each room gets its own lit ceiling. The plate ceiling above it is
        // back-face dark from below in play view, so the amenity read as a
        // black void even though a slab existed.
        const rc = space.rect as Rect;
        const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.5, rc.w - 0.3), Math.max(0.5, rc.d - 0.3)), amenityCeilingMat);
        ceiling.name = `residential-ceiling-${space.id}`;
        ceiling.rotation.x = Math.PI / 2;
        ceiling.position.set(rc.x + rc.w / 2, 3.36, rc.z + rc.d / 2);
        floorGroup.add(ceiling);
        ceilings.push(ceiling);
      }
      const room = space.rect as Rect;
      const featureLounge = space.id.startsWith('club-lounge-') || space.id.startsWith('sky-lounge-');
      if (space.kind === 'outdoor') {
        // Terraces are open: planters, daybeds and a rail, no ceiling.
        if (openings[0]) shopfront(floorGroup, space as unknown as PlanRoom, openings[0], 3.25, themeFor(space as unknown as PlanRoom));
        for (const [x, z] of [
          [room.x + 2, room.z + 2],
          [room.x + room.w - 2, room.z + 2],
          [room.x + 2, room.z + room.d - 2],
          [room.x + room.w - 2, room.z + room.d - 2],
          [room.x + room.w / 2, room.z + room.d - 1.4],
        ] as const) {
          place(floorGroup, planter(1.0), x, 0, z);
          floorBlockers.push({ x, z, hw: 0.4, hd: 0.4 });
        }
        for (const [x, z] of [
          [room.x + 6, room.z + 3.6],
          [room.x + room.w - 6, room.z + 3.6],
          [room.x + 6, room.z + room.d - 3.6],
          [room.x + room.w - 6, room.z + room.d - 3.6],
        ] as const) {
          const bed = box(2.2, 0.36, 1.0, MAT.fabricSage);
          bed.position.set(x, 0.26, z);
          floorGroup.add(bed);
          const cushion = box(0.5, 0.14, 0.8, MAT.fabricLinen);
          cushion.position.set(x - 0.75, 0.51, z);
          floorGroup.add(cushion);
          floorBlockers.push({ x, z, hw: 1.1, hd: 0.5 });
        }
        for (const dx of [-7, 7]) {
          const bed = box(3.0, 0.4, 1.3, MAT.fabricLinen);
          bed.position.set(room.x + room.w / 2 + dx, 0.3, room.z + 6.2);
          floorGroup.add(bed);
          const bolster = box(0.6, 0.18, 1.0, MAT.fabricSage);
          bolster.position.set(room.x + room.w / 2 + dx, 0.56, room.z + 5.9);
          floorGroup.add(bolster);
          floorBlockers.push({ x: room.x + room.w / 2 + dx, z: room.z + 6.2, hw: 1.5, hd: 0.65 });
        }
        const centreBed = box(3.2, 0.42, 1.4, MAT.fabricSage);
        centreBed.position.set(room.x + room.w / 2, 0.3, room.z + 8.4);
        floorGroup.add(centreBed);
        const centreBolster = box(0.7, 0.16, 1.05, MAT.fabricLinen);
        centreBolster.position.set(room.x + room.w / 2, 0.57, room.z + 8.1);
        floorGroup.add(centreBolster);
        floorBlockers.push({ x: room.x + room.w / 2, z: room.z + 8.4, hw: 1.6, hd: 0.7 });
        const loungeTable = box(2.4, 0.08, 1.2, MAT.stone);
        loungeTable.position.set(room.x + room.w / 2, 0.42, room.z + room.d - 1.8);
        floorGroup.add(loungeTable);
        const tableBase = box(1.6, 0.38, 0.5, MAT.brass);
        tableBase.position.set(room.x + room.w / 2, 0.19, room.z + room.d - 1.8);
        floorGroup.add(tableBase);
        floorBlockers.push({ x: room.x + room.w / 2, z: room.z + room.d - 1.8, hw: 1.2, hd: 0.6 });
        const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xffc27a, emissiveIntensity: 1.4 });
        for (const x of [room.x + 10, room.x + room.w - 10]) {
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lampMat);
          lamp.position.set(x, 2.85, room.z + room.d / 2);
          floorGroup.add(lamp);
        }
      } else {
        const handled = finishRoom(floorGroup, loopUpper, space as unknown as PlanRoom, sink, {
          front: openings[0] ?? null,
          wallHeight: 3.25,
          ceilingHeight: 3.44,
        });
        if (featureLounge) {
          furnishSignatureLounge(ctx, room, space.id.startsWith('sky-lounge-'));
        } else if (!handled) {
          furnishRoom(ctx, room, space);
        }
        const light = new THREE.PointLight(0xffd9a8, plan.lighting.mood === 'day' ? 0.55 : 0.85, Math.max(room.w, room.d) * 0.9, 1.6);
        light.position.set(room.x + room.w / 2, 2.9, room.z + room.d / 2);
        floorGroup.add(light);
      }
    }
    group.add(floorGroup);
    floorGroups.set(plan.floor, { group: floorGroup, blockers: floorBlockers, seats, anchors });
  }

  // 47 suite door rigs. They are repositioned for every floor; Level 9 uses
  // the first 24 and hides the rest, so a hidden floor can never take a hit.
  const doors: HallwayDoorSlot[] = [];
  for (let index = 0; index < 47; index += 1) {
    const doorGroup = new THREE.Group();
    doorGroup.userData.hallDoorIndex = index;
    const rig = createDoorRig({
      id: `suite-entry:${301 + index}`,
      style: 'suite',
      width: 0.96,
      height: 2.26,
      hinge: 'left',
      swing: 1,
      frameColor: 0x3a2a1c,
      leafColor: 0x623d26,
    });
    doorGroup.add(rig.group);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.2 });
    const led = box(0.07, 0.035, 0.07, ledMat);
    led.position.set(0.72, 1.22, 0.045);
    doorGroup.add(led);
    const plaqueMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.4 });
    const plaque = box(0.95, 0.32, 0.05, plaqueMat);
    plaque.position.set(0, 2.65, 0.04);
    doorGroup.add(plaque);
    group.add(doorGroup);
    doors.push({
      index,
      x: 0,
      z: 0,
      side: 'north',
      roomNumber: '',
      kind: 'suite',
      resident: null,
      isPlayerSuite: false,
      unlocked: false,
      doorId: '',
      doorGroup,
      doorPivot: rig.leafPivot,
      doorRig: rig,
      ledMat,
      plaqueMat,
      plaqueTex: undefined as unknown as THREE.CanvasTexture,
    } satisfies HallwayDoorSlot);
  }

  let activeFloor = 3;
  const showFloor = (floor: number) => {
    activeFloor = floor;
    for (const [number, entry] of floorGroups) entry.group.visible = number === floor;
    standardWalls.visible = floor !== 9;
    skyWalls.visible = floor === 9;
  };
  showFloor(3);

  function setFloorState(
    floor: number,
    unlockedRooms: Set<string>,
    residents: ActiveResident[],
    _playerName: string,
    playerSuiteNumber: string,
    playerSuiteFloor: number,
    _anisotropy?: number
  ) {
    showFloor(floor);
    const slots = residentialKeySlots(floor);
    doors.forEach((door, index) => {
      const slot = slots[index];
      if (!slot) {
        door.doorGroup.visible = false;
        return;
      }
      const suite = slot.kind === 'suite' ? slot : null;
      const room = suite?.number ?? null;
      const rect = slot.rect;
      const wall = slot.door.wall;
      door.doorGroup.visible = true;
      door.x = wall === 'north' || wall === 'south' ? slot.door.at : wall === 'west' ? rect.x : rect.x + rect.w;
      door.z = wall === 'north' ? rect.z : wall === 'south' ? rect.z + rect.d : slot.door.at;
      door.side = wall;
      door.doorGroup.position.set(door.x, 0, door.z);
      door.doorGroup.rotation.y = wall === 'north' ? 0 : wall === 'south' ? Math.PI : wall === 'west' ? Math.PI / 2 : -Math.PI / 2;
      door.roomNumber = room;
      door.kind = room ? 'suite' : 'housekeeping';
      const resident = room ? residents.find((entry) => entry.roomNumber === room) ?? null : null;
      const unlocked = Boolean(room && unlockedRooms.has(room));
      door.resident = resident;
      door.unlocked = unlocked;
      door.isPlayerSuite = Boolean(room && floor === playerSuiteFloor && room === playerSuiteNumber);
      const doorId = room ? suiteDoorId(room) : housekeepingDoorId(floor);
      door.doorId = doorId;
      door.doorRig.setId(doorId);
      const stand = room ? suiteStandPoint(room) : { x: door.x, z: door.z };
      door.doorRig.setInteractionPoint(stand?.x ?? door.x, stand?.z ?? door.z, room ? 3.2 : 2.4);
      const led = unlocked ? 0x39ff14 : resident || door.isPlayerSuite ? 0xf59e0b : 0x64748b;
      door.ledMat.color.setHex(led);
      door.ledMat.emissive.setHex(led);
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
    if (!insideRect(plate, x, z, radius + 0.2)) return false;
    if (doorsBlockPoint(doors.filter((door) => door.doorGroup.visible).map((door) => door.doorRig), x, z, radius)) return false;
    const active = floorGroups.get(activeFloor);
    for (const blocker of [...blockers, ...(active?.blockers ?? [])]) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) return false;
    }
    return true;
  };

  function updateHallway(_elapsed: number, delta: number, px: number, pz: number) {
    const dk = 1 - Math.exp(-9 * delta);
    for (const bank of elevators) {
      const near = Math.hypot(px - bank.pos.x, pz - bank.pos.z) < 3.0;
      bank.doors.forEach((door, index) => {
        const closed = index % 2 === 0 ? -0.28 : 0.28;
        door.position.x = THREE.MathUtils.lerp(door.position.x, near ? (index % 2 === 0 ? -0.75 : 0.75) : closed, dk);
      });
    }
    for (const door of doors) door.doorRig.update?.(delta);
  }

  return {
    hallwayGroup: group,
    groundRaycastPlane: built as THREE.Mesh,
    elevatorGroup: elevators[0].group,
    elevLeftDoor: elevators[0].doors[0],
    elevRightDoor: elevators[0].doors[1] ?? elevators[0].doors[0],
    elevatorPos: elevators[0].pos,
    elevators,
    doors,
    interactiveDoors: doors.map((door) => door.doorRig),
    ceilings,
    setDoorStates,
    setFloorState,
    updateHallway,
    isWalkable,
    setWallCutaway: cutawayControl(group, wallGroups, {}),
  };
}

/** The residential amenities are part of the loop floor, not a portal. */
export function buildMeridianAnnex(): { group: THREE.Group; blockers: Blocker[]; seats: AmenitySeat[]; anchors: RooftopAnchor[] } | null {
  return null;
}

/* ───────────────────────────── R · The Roof ───────────────────────────── */

/**
 * The Roof (R) is one shared destination on one square 124 m × 124 m plate:
 * the pool, the bar and the large lounge are one continuous open room, so a
 * player at the pool, at the bar and in the lounge is in the same place and
 * the same networked shell. The bar sits back to back with Bank A, the main L1
 * lift, and Bank A is the only vertical route: no other bank stops here and the
 * building has no stairs.
 *
 * Everything below reads its rectangles from shared/resort-architecture.mjs.
 * The named zones are parts of the one roof room: they give the deck, the map
 * and the directory place names, and only the four enclosed service rooms have
 * walls and doors.
 */

/** A palm: ringed trunk, arching fronds and a few coconuts. */
function roofPalm(height = 5.6, lean = 0, seeds = 3) {
  const g = new THREE.Group();
  const trunkMat = material(0x8a6a48, { roughness: 0.92 });
  const ringMat = material(0x74563a, { roughness: 0.95 });
  const frondMat = material(0x3d7a3c, { roughness: 0.84, side: THREE.DoubleSide });
  const frondLight = material(0x4f8f45, { roughness: 0.82, side: THREE.DoubleSide });
  const steps = 8;
  const top = new THREE.Vector3();
  for (let i = 0; i < steps; i += 1) {
    const t = i / steps;
    const r = 0.3 - t * 0.12;
    const seg = box(r * 2, height / steps + 0.03, r * 2, i % 2 ? ringMat : trunkMat);
    seg.position.set(lean * t * t * 1.6, (t + 0.5) * (height / steps), lean * t * t * 0.9);
    g.add(seg);
    top.set(lean * 1.6, height, lean * 0.9);
  }
  for (let i = 0; i < 11; i += 1) {
    const a = (i / 11) * Math.PI * 2 + seeds * 0.21;
    const droop = i % 2 ? 0.5 : 0.68;
    const len = i % 3 === 0 ? 3.0 : 2.4;
    const frond = box(0.36, 0.05, len, i % 2 ? frondMat : frondLight);
    frond.position.set(top.x + Math.cos(a) * len * 0.44, top.y - 0.15 - droop * 0.4, top.z + Math.sin(a) * len * 0.44);
    frond.rotation.y = -a + Math.PI / 2;
    frond.rotation.x = droop;
    g.add(frond);
    const tip = box(0.22, 0.04, len * 0.62, frondMat);
    tip.position.set(top.x + Math.cos(a) * len * 0.9, top.y - 0.5 - droop * 0.5, top.z + Math.sin(a) * len * 0.9);
    tip.rotation.y = -a + Math.PI / 2;
    tip.rotation.x = droop + 0.45;
    g.add(tip);
  }
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), material(0x5d4a25, { roughness: 0.8 }));
    nut.position.set(top.x + Math.cos(a) * 0.24, top.y - 0.28, top.z + Math.sin(a) * 0.24);
    g.add(nut);
  }
  return g;
}

export function buildMeridianRooftop(): RooftopHandles {
  const level = levelByNumber(LEVEL_ROOFTOP)!;
  const plates = levelPlates(level) as Rect[];
  const plate = plates[0] as Rect;
  const group = new THREE.Group();
  const blockers: Blocker[] = [];
  const seats: RooftopSeat[] = [];
  const anchors: RooftopAnchor[] = [];
  const zone = (id: string): Rect => {
    const space = levelSpaces(level).find((entry: PlanSpace) => entry.id === id);
    if (!space) throw new Error(`the roof plan is missing ${id}`);
    return space.rect as Rect;
  };

  const lift = CORES['lift-atrium-north'];
  const arrival = zone('roof-arrival');
  const barRect = zone('roof-bar');
  const pool = { ...zone('roof-pool'), depth: 1.4 };
  const deckNorth = zone('roof-deck-north');
  const deckSouth = zone('roof-deck-south');
  const deckWest = zone('roof-deck-west');
  const deckEast = zone('roof-deck-east');
  const cabanas = zone('roof-cabanas');
  const lounge = zone('roof-social-lounge');
  const skyLounge = zone('roof-sky-lounge');
  const terrace = zone('roof-viewing-terrace');
  const garden = zone('roof-garden');
  const dining = zone('roof-dining');
  const eventDeck = zone('roof-event-deck');

  const deckMat = material(0x8a5c34, { roughness: 0.72 });
  const walkMat = material(0xc9bca4, { roughness: 0.62 });
  const copingMat = material(0xe6dcc8, { roughness: 0.5 });
  const tileMat = material(0xd9e6e4, { roughness: 0.4 });
  const gravelMat = material(0xb9ab92, { roughness: 1 });
  const planterMat = material(0x9a8a72, { roughness: 0.9 });
  const soilMat = material(0x3d2d22, { roughness: 1 });
  const bronzeMat = material(0x9a7340, { roughness: 0.35, metalness: 0.6 });
  const steelMat = material(0x3a3d44, { roughness: 0.42, metalness: 0.55 });
  const shadeMat = material(0xf1e8d8, { roughness: 0.92, side: THREE.DoubleSide });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x2a2116,
    roughness: 0.3,
    emissive: 0xffd79a,
    emissiveIntensity: 1.9,
  });
  const waterGlow = new THREE.MeshStandardMaterial({
    color: 0x1d6f7e,
    roughness: 0.2,
    emissive: 0x2fa9b8,
    emissiveIntensity: 0.8,
  });
  const fireGlow = new THREE.MeshStandardMaterial({
    color: 0x2a1006,
    roughness: 0.55,
    emissive: 0xff8a3a,
    emissiveIntensity: 2.2,
  });

  /* ── Structural slab and the teak deck with its pool cut-out ─────────── */

  // A Shape is drawn in XY and then laid flat by rotating -90° about X, which
  // maps shape Y to -Z. Author the outline in (x, -z) so the deck and its pool
  // hole land on the plan's real coordinates.
  const deckShape = new THREE.Shape();
  deckShape.moveTo(plate.x, -plate.z);
  deckShape.lineTo(plate.x + plate.w, -plate.z);
  deckShape.lineTo(plate.x + plate.w, -(plate.z + plate.d));
  deckShape.lineTo(plate.x, -(plate.z + plate.d));
  deckShape.closePath();
  const poolHole = new THREE.Path();
  poolHole.moveTo(pool.x, -pool.z);
  poolHole.lineTo(pool.x, -(pool.z + pool.d));
  poolHole.lineTo(pool.x + pool.w, -(pool.z + pool.d));
  poolHole.lineTo(pool.x + pool.w, -pool.z);
  poolHole.closePath();
  deckShape.holes.push(poolHole);
  // The structural slab takes the same pool opening, so the basin is a real
  // hole through the deck and not a dark patch on a solid plate.
  const slab = new THREE.Mesh(new THREE.ShapeGeometry(deckShape), MAT.charcoal);
  slab.rotation.x = -Math.PI / 2;
  slab.position.y = -0.08;
  group.add(slab);
  const deckMesh = new THREE.Mesh(new THREE.ShapeGeometry(deckShape), deckMat);
  deckMesh.rotation.x = -Math.PI / 2;
  deckMesh.position.y = 0.02;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Plank joints: one strip per 3 m board, so the deck reads as teak. A strip
  // over the pool is split into the boards north and south of the water.
  {
    const jointMat = material(0x6d4726, { roughness: 0.8 });
    for (let x = plate.x + 1.5; x < plate.x + plate.w - 1; x += 3) {
      const spans: [number, number][] = [];
      if (x > pool.x - 0.1 && x < pool.x + pool.w + 0.1) {
        spans.push([plate.z + 0.4, pool.z - plate.z - 0.4]);
        spans.push([pool.z + pool.d, plate.z + plate.d - 0.4 - (pool.z + pool.d)]);
      } else {
        spans.push([plate.z + 0.4, plate.d - 0.8]);
      }
      for (const [z0, dz] of spans) {
        if (dz <= 0.2) continue;
        const joint = box(0.045, 0.012, dz, jointMat);
        joint.position.set(x, 0.03, z0 + dz / 2);
        group.add(joint);
      }
    }
  }

  // A stone promenade ring on the four edges: the safety walk behind the rail.
  for (const strip of [
    { x: plate.x, z: plate.z, w: plate.w, d: 3 },
    { x: plate.x, z: plate.z + plate.d - 3, w: plate.w, d: 3 },
    { x: plate.x, z: plate.z, w: 3, d: plate.d },
    { x: plate.x + plate.w - 3, z: plate.z, w: 3, d: plate.d },
  ] as Rect[]) {
    const walk = box(strip.w, 0.06, strip.d, walkMat);
    walk.position.set(strip.x + strip.w / 2, 0.025, strip.z + strip.d / 2);
    group.add(walk);
  }

  // The pool basin: floor, four tiled walls, water, coping, steps and lights.
  for (const [w, h, d, x, y, z] of [
    [pool.w, 0.2, pool.d, pool.x + pool.w / 2, -pool.depth, pool.z + pool.d / 2],
    [pool.w, pool.depth, 0.3, pool.x + pool.w / 2, -pool.depth / 2, pool.z],
    [pool.w, pool.depth, 0.3, pool.x + pool.w / 2, -pool.depth / 2, pool.z + pool.d],
    [0.3, pool.depth, pool.d, pool.x, -pool.depth / 2, pool.z + pool.d / 2],
    [0.3, pool.depth, pool.d, pool.x + pool.w, -pool.depth / 2, pool.z + pool.d / 2],
  ] as const) {
    const piece = box(w, h, d, tileMat);
    piece.position.set(x, y, z);
    group.add(piece);
  }
  // Liner and water: a light tiled floor under a shallow, lit sheet of water, so
  // the sky pool reads as water and not as a hole in the deck.
  const liner = new THREE.Mesh(new THREE.PlaneGeometry(pool.w - 0.4, pool.d - 0.4), tileMat);
  liner.rotation.x = -Math.PI / 2;
  liner.position.set(pool.x + pool.w / 2, -pool.depth + 0.12, pool.z + pool.d / 2);
  group.add(liner);
  const poolWater = new THREE.MeshPhysicalMaterial({
    color: 0x2fa9b8,
    emissive: 0x0d5f6e,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(pool.w - 0.1, pool.d - 0.1), poolWater);
  water.rotation.x = -Math.PI / 2;
  water.position.set(pool.x + pool.w / 2, -0.22, pool.z + pool.d / 2);
  group.add(water);
  for (const [w, d, x, z] of [
    [pool.w + 1.0, 0.5, pool.x + pool.w / 2, pool.z - 0.25],
    [pool.w + 1.0, 0.5, pool.x + pool.w / 2, pool.z + pool.d + 0.25],
    [0.5, pool.d, pool.x - 0.25, pool.z + pool.d / 2],
    [0.5, pool.d, pool.x + pool.w + 0.25, pool.z + pool.d / 2],
  ] as const) {
    const coping = box(w, 0.14, d, copingMat);
    coping.position.set(x, 0.07, z);
    group.add(coping);
  }
  // Lane markers, so the pool reads as a swimming pool and not a pond.
  for (let i = 1; i < 4; i += 1) {
    const lane = box(pool.w - 1.4, 0.02, 0.12, waterGlow);
    lane.position.set(pool.x + pool.w / 2, -0.16, pool.z + (pool.d / 4) * i);
    group.add(lane);
  }
  for (let i = 0; i < 3; i += 1) {
    const step = box(1.1, 0.18, 5.0 - i * 0.9, material(0xe4eeec, { roughness: 0.35 }));
    step.position.set(pool.x + 0.9 + i * 0.55, -0.86 + i * 0.18, pool.z + pool.d / 2);
    group.add(step);
  }
  // Pale stone apron around the water, so the pool reads as a designed deck
  // and not a blue rectangle on the timber.
  for (const [w, d, x, z] of [
    [pool.w + 4.4, 1.8, pool.x + pool.w / 2, pool.z - 1.1],
    [pool.w + 4.4, 1.8, pool.x + pool.w / 2, pool.z + pool.d + 1.1],
    [1.8, pool.d + 4.0, pool.x - 1.1, pool.z + pool.d / 2],
    [1.8, pool.d + 4.0, pool.x + pool.w + 1.1, pool.z + pool.d / 2],
  ] as const) {
    const apron = box(w, 0.05, d, copingMat);
    apron.position.set(x, 0.045, z);
    group.add(apron);
  }
  // Shade parasols between the lounger rows on the north and south decks.
  for (const [x, z] of [
    [20.5, deckNorth.z + 1.4], [28.9, deckNorth.z + 1.4], [37.3, deckNorth.z + 1.4], [45.7, deckNorth.z + 1.4],
    [20.5, deckSouth.z + 4.4], [28.9, deckSouth.z + 4.4], [37.3, deckSouth.z + 4.4], [45.7, deckSouth.z + 4.4],
  ] as const) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 10), bronzeMat);
    pole.position.set(x, 1.35, z);
    group.add(pole);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.45, 10), shadeMat);
    canopy.position.set(x, 2.72, z);
    group.add(canopy);
    blockers.push({ x, z, hw: 0.2, hd: 0.2 });
  }
  for (const [x, z] of [
    [pool.x + 1, pool.z + 1],
    [pool.x + pool.w - 1, pool.z + 1],
    [pool.x + 1, pool.z + pool.d - 1],
    [pool.x + pool.w - 1, pool.z + pool.d - 1],
  ] as const) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), waterGlow);
    light.position.set(x, -pool.depth + 0.35, z);
    group.add(light);
  }
  blockers.push({ x: pool.x + pool.w / 2, z: pool.z + pool.d / 2, hw: pool.w / 2 + 0.1, hd: pool.d / 2 + 0.1 });

  /* ── Perimeter safety boundary: planter rail, glass, handrail ─────────── */

  {
    const posts: THREE.Vector3[] = [];
    const edge = 0.35;
    for (let x = plate.x + 1; x <= plate.x + plate.w - 1; x += 3) {
      posts.push(new THREE.Vector3(x, 0, plate.z + edge), new THREE.Vector3(x, 0, plate.z + plate.d - edge));
    }
    for (let z = plate.z + 1; z <= plate.z + plate.d - 1; z += 3) {
      posts.push(new THREE.Vector3(plate.x + edge, 0, z), new THREE.Vector3(plate.x + plate.w - edge, 0, z));
    }
    const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 1.15, 0.08), bronzeMat, posts.length);
    const m4 = new THREE.Matrix4();
    posts.forEach((p, i) => {
      m4.makeTranslation(p.x, 0.575, p.z);
      postMesh.setMatrixAt(i, m4);
    });
    postMesh.instanceMatrix.needsUpdate = true;
    group.add(postMesh);
    for (const [w, d, x, z] of [
      [plate.w, 0.06, plate.x + plate.w / 2, plate.z + edge],
      [plate.w, 0.06, plate.x + plate.w / 2, plate.z + plate.d - edge],
      [0.06, plate.d, plate.x + edge, plate.z + plate.d / 2],
      [0.06, plate.d, plate.x + plate.w - edge, plate.z + plate.d / 2],
    ] as const) {
      const glass = box(w, 1.0, d, MAT.glass);
      glass.position.set(x, 0.55, z);
      group.add(glass);
      const cap = box(w + 0.04, 0.06, d + 0.04, bronzeMat);
      cap.position.set(x, 1.13, z);
      group.add(cap);
      blockers.push({ x, z, hw: Math.max(w / 2, 0.08), hd: Math.max(d / 2, 0.08) });
    }
  }

  /* ── Bar, back to back with Bank A ────────────────────────────────────── */

  const barCentre = { x: barRect.x + barRect.w / 2, z: barRect.z + barRect.d / 2 };
  // The counter runs north-south on the pool side of the bar, so the lift court
  // and Bank A stay clear and every stool looks across the water.
  const counterX = barRect.x + barRect.w - 2;
  const counterLen = barRect.d - 1.5;
  place(group, counter(counterLen, MAT.walnut, MAT.stone), counterX, 0, barCentre.z, Math.PI / 2);
  place(group, barBack(counterLen - 1.2), counterX - 3.4, 0, barCentre.z, Math.PI / 2);
  blockers.push({ x: counterX, z: barCentre.z, hw: 0.5, hd: counterLen / 2 });
  blockers.push({ x: counterX - 3.4, z: barCentre.z, hw: 0.4, hd: (counterLen - 1.2) / 2 });
  for (let i = 0; i < 6; i += 1) {
    const z = barCentre.z - 3.4 + i * 1.35;
    addStool(counterX + 1.0, z, -Math.PI / 2);
    seats.push({
      id: `roof-bar-stool-${i}`,
      label: 'Bar Stool',
      seatPos: { x: counterX + 1.0, y: 0.62, z },
      approachPos: { x: counterX + 2.2, z },
      facingYaw: -Math.PI / 2,
    });
  }
  anchors.push({ id: 'roof-bar', label: 'Rooftop Bar', hint: 'Order a drink by the pool', x: counterX + 2.6, z: barCentre.z + 4.6, range: 3.2, serves: 'drink' });
  // Bar pergola: a bronze frame with timber slats over the counter, so the
  // bar reads as a designed pavilion and not a floating white slab.
  {
    const canopyW = 9;
    const canopyD = Math.min(barRect.d - 1, 12);
    const canopyX = counterX - 1.6;
    const canopyZ = barCentre.z;
    for (const [w, d, x, z] of [
      [canopyW, 0.12, canopyX, canopyZ - canopyD / 2],
      [canopyW, 0.12, canopyX, canopyZ + canopyD / 2],
      [0.12, canopyD, canopyX - canopyW / 2, canopyZ],
      [0.12, canopyD, canopyX + canopyW / 2, canopyZ],
    ] as const) {
      const beam = box(w, 0.16, d, bronzeMat);
      beam.position.set(x, 3.02, z);
      group.add(beam);
    }
    for (let i = 0; i <= Math.round(canopyD / 0.55); i += 1) {
      const slat = box(canopyW, 0.07, 0.1, MAT.oak);
      slat.position.set(canopyX, 3.12, canopyZ - canopyD / 2 + i * 0.55);
      group.add(slat);
    }
    for (const [x, z] of [
      [canopyX - canopyW / 2 + 0.2, canopyZ - canopyD / 2 + 0.2],
      [canopyX + canopyW / 2 - 0.2, canopyZ - canopyD / 2 + 0.2],
      [canopyX - canopyW / 2 + 0.2, canopyZ + canopyD / 2 - 0.2],
      [canopyX + canopyW / 2 - 0.2, canopyZ + canopyD / 2 - 0.2],
    ] as const) {
      const post = box(0.14, 3.0, 0.14, bronzeMat);
      post.position.set(x, 1.5, z);
      group.add(post);
      blockers.push({ x, z, hw: 0.12, hd: 0.12 });
    }
    const strip = box(0.08, 0.06, canopyD - 1, glowMat);
    strip.position.set(canopyX - canopyW / 2 + 0.6, 2.92, canopyZ);
    group.add(strip);
    for (let i = 0; i < 5; i += 1) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glowMat);
      lamp.position.set(canopyX - 2.4 + i * 1.2, 2.62, canopyZ + canopyD / 2 - 1.2);
      group.add(lamp);
    }
  }

  /* ── Cabanas along the south pool deck ────────────────────────────────── */

  for (let i = 0; i < 6; i += 1) {
    const x = cabanas.x + 2.6 + i * 5.6;
    const z = cabanas.z + cabanas.d / 2;
    const canopy = box(4.0, 0.14, 3.2, shadeMat);
    canopy.position.set(x, 2.68, z);
    group.add(canopy);
    // A shallow hipped roof over the flat canopy: from the deck and from the
    // aerial view a cabana reads as a small pavilion, not a white slab.
    const hip = new THREE.Mesh(new THREE.ConeGeometry(2.9, 0.55, 4), shadeMat);
    hip.rotation.y = Math.PI / 4;
    hip.scale.z = 0.8;
    hip.position.set(x, 2.98, z);
    group.add(hip);
    // A bronze edge beam and a short fabric valance give the canopy a real
    // edge, so it reads as a cabana roof and not a floating white slab.
    for (const [w, d, ox, oz] of [
      [4.0, 0.08, 0, -1.6],
      [4.0, 0.08, 0, 1.6],
      [0.08, 3.2, -2.0, 0],
      [0.08, 3.2, 2.0, 0],
    ] as const) {
      const beam = box(w, 0.1, d, bronzeMat);
      beam.position.set(x + ox, 2.6, z + oz);
      group.add(beam);
    }
    for (const [w, d, ox, oz] of [
      [4.0, 0.03, 0, -1.6],
      [4.0, 0.03, 0, 1.6],
      [0.03, 3.2, -2.0, 0],
      [0.03, 3.2, 2.0, 0],
    ] as const) {
      const valance = box(w, 0.22, d, shadeMat);
      valance.position.set(x + ox, 2.48, z + oz);
      group.add(valance);
    }
    for (const sx of [-1.9, 1.9]) {
      for (const sz of [-1.5, 1.5]) {
        const post = box(0.1, 2.6, 0.1, bronzeMat);
        post.position.set(x + sx, 1.3, z + sz);
        group.add(post);
      }
    }
    const back = box(4.2, 2.3, 0.06, shadeMat);
    back.position.set(x, 1.3, z + 1.6);
    group.add(back);
    const daybed = box(3.2, 0.42, 2.0, MAT.walnut);
    daybed.position.set(x, 0.21, z + 0.1);
    group.add(daybed);
    const mattress = box(3.1, 0.18, 1.9, i % 2 ? MAT.fabricSage : MAT.fabricLinen);
    mattress.position.set(x, 0.51, z + 0.1);
    group.add(mattress);
    blockers.push({ x, z, hw: 2.1, hd: 1.7 });
    seats.push({ id: `roof-cabana-${i}`, label: 'Cabana Daybed', seatPos: { x, y: 0.64, z: z + 0.1 }, approachPos: { x, z: z - 2.4 }, facingYaw: 0 });
  }
  anchors.push({ id: 'roof-cabanas', label: 'Private Cabanas', hint: 'A daybed, shade and pool service', x: cabanas.x + cabanas.w - 2, z: cabanas.z - 1.2, range: 4 });

  /* ── Pool seating: loungers and shade sails ───────────────────────────── */

  function addStool(x: number, z: number, yaw: number) {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 14), MAT.fabricForest);
    seat.position.set(x, 0.68, z);
    group.add(seat);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.68, 10), MAT.bronze);
    leg.position.set(x, 0.34, z);
    group.add(leg);
    const back = box(0.44, 0.34, 0.06, MAT.fabricForest);
    back.position.set(x + Math.sin(yaw + Math.PI) * 0.22, 0.92, z + Math.cos(yaw + Math.PI) * 0.22);
    back.rotation.y = yaw;
    group.add(back);
    blockers.push({ x, z, hw: 0.28, hd: 0.28 });
  }
  const addLounger = (x: number, z: number, yaw: number) => {
    place(group, lounger(), x, 0, z, yaw);
    blockers.push({ x, z, hw: 0.42, hd: 1.0 });
    seats.push({
      id: `roof-lounger-${seats.length}`,
      label: 'Sun Lounger',
      seatPos: { x, y: 0.5, z },
      approachPos: { x: x + Math.sin(yaw) * 1.5, z: z + Math.cos(yaw) * 1.5 },
      facingYaw: yaw,
    });
  };
  for (let i = 0; i < 8; i += 1) {
    addLounger(deckNorth.x + 2.4 + i * 4.2, deckNorth.z + 3, 0);
    addLounger(deckSouth.x + 2.4 + i * 4.2, deckSouth.z + 3, Math.PI);
  }
  for (let i = 0; i < 4; i += 1) {
    addLounger(deckWest.x + 3, deckWest.z + 3 + i * 4.4, -Math.PI / 2);
    addLounger(deckEast.x + 3, deckEast.z + 3 + i * 4.4, Math.PI / 2);
  }
  // Two sail shades over the north loungers.
  for (const x of [deckNorth.x + 9, deckNorth.x + 26]) {
    const sail = box(5.4, 0.08, 4.2, shadeMat);
    sail.position.set(x, 3.35, deckNorth.z + 3);
    sail.rotation.z = 0.05;
    group.add(sail);
    for (const sx of [-2.5, 2.5]) {
      for (const sz of [-1.9, 1.9]) {
        const post = box(0.1, 3.3, 0.1, steelMat);
        post.position.set(x + sx, 1.65, deckNorth.z + 3 + sz);
        group.add(post);
        blockers.push({ x: x + sx, z: deckNorth.z + 3 + sz, hw: 0.1, hd: 0.1 });
      }
    }
  }
  // Outdoor showers and a towel station at the deck edge: the details that
  // make a pool deck read as a pool deck rather than a hole with chairs.
  for (const [x, z] of [
    [deckWest.x + 2.4, deckWest.z + 1.4],
    [deckWest.x + 2.4, deckWest.z + deckWest.d - 1.4],
  ] as const) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.5, 10), steelMat);
    post.position.set(x, 1.25, z);
    group.add(post);
    const arm = box(0.36, 0.08, 0.08, steelMat);
    arm.position.set(x + 0.18, 2.46, z);
    group.add(arm);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 14), steelMat);
    head.position.set(x + 0.36, 2.42, z);
    group.add(head);
    const base = box(0.9, 0.06, 0.9, tileMat);
    base.position.set(x + 0.2, 0.03, z);
    group.add(base);
    blockers.push({ x, z, hw: 0.15, hd: 0.15 });
  }
  {
    const cart = box(1.1, 0.75, 0.7, MAT.oak);
    cart.position.set(cabanas.x + 1.2, 0.38, cabanas.z + cabanas.d - 1.6);
    group.add(cart);
    for (let i = 0; i < 3; i += 1) {
      const towel = box(0.9, 0.08, 0.6, MAT.fabricLinen);
      towel.position.set(cabanas.x + 1.2, 0.8 + i * 0.09, cabanas.z + cabanas.d - 1.6);
      group.add(towel);
    }
    blockers.push({ x: cabanas.x + 1.2, z: cabanas.z + cabanas.d - 1.6, hw: 0.6, hd: 0.4 });
  }
  anchors.push({ id: 'roof-pool', label: 'Meridian Sky Pool', hint: 'Swim above the city', x: deckSouth.x + 6, z: deckSouth.z + 1.6, range: 3.4 });

  /* ── The large rooftop lounge ─────────────────────────────────────────── */

  {
    const cx = lounge.x + lounge.w / 2;
    const cz = lounge.z + lounge.d / 2;
    // A sunken fire lounge in the middle of the room.
    const rug = box(16, 0.03, 12, material(0x7d6a55, { roughness: 0.95 }));
    rug.position.set(cx, 0.03, cz);
    group.add(rug);
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.44, 22), MAT.stone);
    pit.position.set(cx, 0.22, cz);
    group.add(pit);
    const coal = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 20), fireGlow);
    coal.position.set(cx, 0.46, cz);
    group.add(coal);
    blockers.push({ x: cx, z: cz, hw: 1.2, hd: 1.2 });
    const sofas: [number, number, number][] = [
      [cx - 5.4, cz, Math.PI / 2],
      [cx + 5.4, cz, -Math.PI / 2],
      [cx, cz - 4.6, Math.PI],
      [cx, cz + 4.6, 0],
    ];
    sofas.forEach(([x, z, yaw], index) => {
      place(group, sofa(index % 2 ? MAT.fabricSage : MAT.fabricForest), x, 0, z, yaw);
      blockers.push({ x, z, hw: 1.15, hd: 0.55 });
      for (const offset of [-0.55, 0.55]) {
        seats.push({
          id: `roof-lounge-sofa-${index}-${offset}`,
          label: 'Lounge Sofa',
          seatPos: { x: x + Math.sin(yaw) * offset, y: 0.52, z: z + Math.cos(yaw) * offset },
          approachPos: { x: x + Math.sin(yaw) * offset, z: z + Math.cos(yaw) * 1.6 },
          facingYaw: yaw,
        });
      }
    });
    // Side tables and low lamps.
    for (const [x, z] of [
      [cx - 4.2, cz - 2.6],
      [cx + 4.2, cz + 2.6],
    ] as const) {
      const table = box(1.2, 0.42, 1.2, MAT.walnut);
      table.position.set(x, 0.21, z);
      group.add(table);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), glowMat);
      lamp.position.set(x, 0.62, z);
      group.add(lamp);
      blockers.push({ x, z, hw: 0.6, hd: 0.6 });
    }
    // A second cluster and planting along the west edge, so the room reads as a
    // large lounge and not four sofas on a deck.
    const westCluster: [number, number, number][] = [
      [lounge.x + 5, lounge.z + 14, 0],
      [lounge.x + 5, lounge.z + 24, Math.PI],
      [lounge.x + 12.5, lounge.z + 19, -Math.PI / 2],
    ];
    westCluster.forEach(([x, z, yaw], index) => {
      place(group, sofa(index % 2 ? MAT.fabricLinen : MAT.fabricSage), x, 0, z, yaw);
      blockers.push({ x, z, hw: 0.6, hd: 1.1 });
      seats.push({
        id: `roof-lounge-west-${index}`,
        label: 'Lounge Sofa',
        seatPos: { x: x + Math.cos(yaw) * 0.5, y: 0.52, z: z + Math.sin(yaw) * 0.5 },
        approachPos: { x: x + Math.cos(yaw) * 1.6, z: z + Math.sin(yaw) * 1.6 },
        facingYaw: yaw + Math.PI,
      });
    });
    const westTable = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.44, 20), MAT.walnut);
    westTable.position.set(lounge.x + 8.6, 0.22, lounge.z + 19);
    group.add(westTable);
    blockers.push({ x: lounge.x + 8.6, z: lounge.z + 19, hw: 1.1, hd: 1.1 });
    for (let i = 0; i < 3; i += 1) {
      const z = lounge.z + 3 + i * 10;
      place(group, planter(1.2), lounge.x + 1.4, 0, z);
      blockers.push({ x: lounge.x + 1.4, z, hw: 0.5, hd: 0.5 });
    }
    // A lounge bar along the south edge of the room, so the large lounge has
    // its own drinks without crossing to the pool bar.
    const loungeBarX = cx - 4;
    const loungeBarZ = lounge.z + lounge.d - 1.6;
    place(group, counter(14, MAT.walnut, MAT.stone), loungeBarX, 0, loungeBarZ);
    place(group, barBack(12.5), loungeBarX, 0, loungeBarZ + 1.4, 0);
    blockers.push({ x: loungeBarX, z: loungeBarZ, hw: 7, hd: 0.5 });
    blockers.push({ x: loungeBarX, z: loungeBarZ + 1.4, hw: 6.2, hd: 0.4 });
    for (let i = 0; i < 7; i += 1) {
      const x = loungeBarX - 5.4 + i * 1.8;
      addStool(x, loungeBarZ - 1.0, Math.PI);
      seats.push({
        id: `roof-lounge-bar-stool-${i}`,
        label: 'Lounge Bar Stool',
        seatPos: { x, y: 0.62, z: loungeBarZ - 1.0 },
        approachPos: { x, z: loungeBarZ - 2.2 },
        facingYaw: 0,
      });
    }
    anchors.push({ id: 'roof-social-lounge-bar', label: 'Lounge Bar', hint: 'A quieter drink in the lounge', x: loungeBarX + 8.4, z: loungeBarZ - 1.4, range: 3.2, serves: 'drink' });
    // Long communal table on the north side of the lounge.
    const table = diningTable(9, 1.5, MAT.oak);
    table.position.set(cx, 0, lounge.z + 4.6);
    group.add(table);
    blockers.push({ x: cx, z: lounge.z + 4.6, hw: 4.5, hd: 0.8 });
    for (let i = 0; i < 8; i += 1) {
      const x = cx - 3.6 + i * 1.05;
      seats.push({
        id: `roof-lounge-table-${i}`,
        label: 'Communal Table Seat',
        seatPos: { x, y: 0.5, z: lounge.z + 5.9 },
        approachPos: { x, z: lounge.z + 6.8 },
        facingYaw: Math.PI,
      });
    }
    anchors.push({ id: 'roof-social-lounge', label: 'Rooftop Lounge', hint: 'Settle in with a drink above the city', x: cx + 8.4, z: cz + 6.2, range: 4 });
  }

  // Sky lounge: quieter seating and views on the west side.
  {
    const cx = skyLounge.x + skyLounge.w / 2;
    for (let i = 0; i < 4; i += 1) {
      const x = skyLounge.x + 5 + i * 9.2;
      place(group, sofa(MAT.fabricLinen), x, 0, skyLounge.z + 5, 0);
      blockers.push({ x, z: skyLounge.z + 5, hw: 1.15, hd: 0.55 });
      seats.push({
        id: `roof-sky-sofa-${i}`,
        label: 'Sky Lounge Sofa',
        seatPos: { x: x - 0.7, y: 0.5, z: skyLounge.z + 5 },
        approachPos: { x: x - 0.7, z: skyLounge.z + 6.4 },
        facingYaw: Math.PI,
      });
    }
    void cx;
    anchors.push({ id: 'roof-sky-lounge', label: 'Sky Lounge', hint: 'Look out over the city', x: skyLounge.x + skyLounge.w - 4, z: skyLounge.z + 9, range: 4 });
  }

  /* ── Viewing terrace, fire bowl and benches ───────────────────────────── */

  {
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 0.42, 20), MAT.stone);
    pit.position.set(terrace.x + terrace.w / 2, 0.21, terrace.z + 9);
    group.add(pit);
    const flame = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 20), fireGlow);
    flame.position.set(terrace.x + terrace.w / 2, 0.45, terrace.z + 9);
    group.add(flame);
    blockers.push({ x: terrace.x + terrace.w / 2, z: terrace.z + 9, hw: 1.1, hd: 1.1 });
    for (let i = 0; i < 3; i += 1) {
      const x = terrace.x + 4 + i * 8;
      const bench = box(3.0, 0.14, 0.7, MAT.oak);
      bench.position.set(x, 0.45, terrace.z + 15);
      group.add(bench);
      const legs = box(2.6, 0.38, 0.5, MAT.bronze);
      legs.position.set(x, 0.2, terrace.z + 15);
      group.add(legs);
      blockers.push({ x, z: terrace.z + 15, hw: 1.5, hd: 0.35 });
      seats.push({
        id: `roof-terrace-bench-${i}`,
        label: 'Terrace Bench',
        seatPos: { x, y: 0.52, z: terrace.z + 15 },
        approachPos: { x, z: terrace.z + 13.4 },
        facingYaw: 0,
      });
    }
    anchors.push({ id: 'roof-viewing-terrace', label: 'Viewing Terrace', hint: 'Warm up by the fire and watch the skyline', x: terrace.x + terrace.w / 2, z: terrace.z + 5, range: 4 });
  }

  /* ── Sky garden: planting, palms, gravel walk, benches ────────────────── */

  {
    const walk = box(garden.w - 2, 0.03, 2.6, gravelMat);
    walk.position.set(garden.x + garden.w / 2, 0.05, garden.z + garden.d / 2);
    group.add(walk);
    const beds: [number, number, number, number][] = [
      [garden.x + 1, garden.z + 1, 18, 6],
      [garden.x + 21, garden.z + 1, garden.w - 22, 6],
      [garden.x + 1, garden.z + 13, 18, 6],
      [garden.x + 21, garden.z + 13, garden.w - 22, 6],
    ];
    beds.forEach(([x, z, w, d], index) => {
      const kerb = box(w, 0.55, d, planterMat);
      kerb.position.set(x + w / 2, 0.275, z + d / 2);
      group.add(kerb);
      const soil = box(w - 0.4, 0.08, d - 0.4, soilMat);
      soil.position.set(x + w / 2, 0.58, z + d / 2);
      group.add(soil);
      blockers.push({ x: x + w / 2, z: z + d / 2, hw: w / 2, hd: d / 2 });
      if (index < 2) {
        place(group, roofPalm(5.2 + index * 0.5, index ? 0.35 : -0.3, index), x + w / 2, 0.6, z + d / 2);
      } else {
        const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), MAT.greenery);
        shrub.position.set(x + w / 2, 1.1, z + d / 2);
        group.add(shrub);
      }
    });
    for (let i = 0; i < 3; i += 1) {
      const x = garden.x + 8 + i * 10;
      const bench = box(2.4, 0.14, 0.6, MAT.oak);
      bench.position.set(x, 0.45, garden.z + 10);
      group.add(bench);
      blockers.push({ x, z: garden.z + 10, hw: 1.2, hd: 0.35 });
      seats.push({ id: `roof-garden-bench-${i}`, label: 'Garden Bench', seatPos: { x, y: 0.52, z: garden.z + 10 }, approachPos: { x, z: garden.z + 8.4 }, facingYaw: 0 });
    }
    anchors.push({ id: 'roof-garden', label: 'Sky Garden', hint: 'Walk the palm garden above the city', x: garden.x + garden.w - 5, z: garden.z + 10, range: 4 });
  }

  /* ── Rooftop dining, east of the pool ─────────────────────────────────── */

  {
    for (let i = 0; i < 4; i += 1) {
      const x = dining.x + 4 + (i % 2) * 11;
      const z = dining.z + 4 + Math.floor(i / 2) * 8;
      place(group, diningTable(2.4, 1.2), x, 0, z);
      blockers.push({ x, z, hw: 1.3, hd: 0.7 });
      for (const [dx, dz] of [
        [-0.6, -1.1],
        [0.6, -1.1],
        [-0.6, 1.1],
        [0.6, 1.1],
      ] as const) {
        seats.push({
          id: `roof-dining-chair-${i}-${dx}-${dz}`,
          label: 'Dining Chair',
          seatPos: { x: x + dx, y: 0.5, z: z + dz },
          approachPos: { x: x + dx, z: z + dz + (dz < 0 ? -0.9 : 0.9) },
          facingYaw: dz < 0 ? 0 : Math.PI,
        });
      }
    }
    anchors.push({ id: 'roof-dining', label: 'Rooftop Dining', hint: 'Reserve a table above the city', x: dining.x + dining.w - 2, z: dining.z + dining.d / 2, range: 3.4, serves: 'meal' });
  }

  /* ── Event deck: stage, truss and festoon lights ──────────────────────── */

  {
    const stage = box(12, 0.6, 5, MAT.charcoal);
    stage.position.set(eventDeck.x + eventDeck.w / 2, 0.3, eventDeck.z + eventDeck.d - 4);
    group.add(stage);
    blockers.push({ x: eventDeck.x + eventDeck.w / 2, z: eventDeck.z + eventDeck.d - 4, hw: 6, hd: 2.5 });
    for (const dx of [-5.6, 5.6]) {
      const leg = box(0.28, 4.4, 0.28, steelMat);
      leg.position.set(eventDeck.x + eventDeck.w / 2 + dx, 2.2, eventDeck.z + eventDeck.d - 5.8);
      group.add(leg);
    }
    const beam = box(12, 0.28, 0.28, steelMat);
    beam.position.set(eventDeck.x + eventDeck.w / 2, 4.4, eventDeck.z + eventDeck.d - 5.8);
    group.add(beam);
    const backdrop = box(11.4, 3.0, 0.08, MAT.fabricForest);
    backdrop.position.set(eventDeck.x + eventDeck.w / 2, 2.1, eventDeck.z + eventDeck.d - 5.9);
    group.add(backdrop);
    for (let i = 0; i < 4; i += 1) {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.4, 10), glowMat);
      lamp.position.set(eventDeck.x + 4 + i * 4.4, 4.1, eventDeck.z + eventDeck.d - 5.8);
      group.add(lamp);
    }
    anchors.push({ id: 'roof-event-deck', label: 'Event Deck', hint: 'Host a rooftop gathering', x: eventDeck.x + eventDeck.w / 2, z: eventDeck.z + 6, range: 4 });
  }

  /* ── Arrival court: a pergola east of the lift walk, open pool view ────── */

  // The palms used to stand at (-10,-6) and (4,-4), directly in front of the
  // lift doors, so the first thing a rider saw was a frond across the camera.
  // The court keeps the lift axis clear and puts the greenery in the pergola
  // and the garden instead.
  {
    const pergX0 = arrival.x + arrival.w - 14;
    const pergX1 = arrival.x + arrival.w - 2;
    const pergZ0 = arrival.z + 2;
    const pergZ1 = arrival.z + arrival.d - 2;
    const beamY = 3.1;
    const pergW = pergX1 - pergX0;
    const pergD = pergZ1 - pergZ0;
    const cx = (pergX0 + pergX1) / 2;
    const cz = (pergZ0 + pergZ1) / 2;
    // Four posts, two beams each way, and slats across the short span.
    for (const x of [pergX0, pergX1]) {
      for (const z of [pergZ0, pergZ1]) {
        const post = box(0.18, beamY, 0.18, bronzeMat);
        post.position.set(x, beamY / 2, z);
        group.add(post);
        blockers.push({ x, z, hw: 0.16, hd: 0.16 });
      }
    }
    for (const z of [pergZ0, pergZ1]) {
      const beam = box(pergW + 0.3, 0.18, 0.16, bronzeMat);
      beam.position.set(cx, beamY, z);
      group.add(beam);
    }
    for (let i = 0; i <= Math.round(pergD / 0.6); i += 1) {
      const slat = box(pergW + 0.6, 0.07, 0.09, MAT.oak);
      slat.position.set(cx, beamY + 0.12, pergZ0 + i * 0.6);
      group.add(slat);
    }
    // Climbing greenery: low planting boxes at the posts plus a green fringe
    // hanging from the slats, so the pergola reads as a garden room.
    for (const x of [pergX0 + 0.6, pergX1 - 0.6]) {
      const trough = box(1.8, 0.5, 0.7, planterMat);
      trough.position.set(x, 0.25, pergZ1 + 0.4);
      group.add(trough);
      const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 1), MAT.greenery);
      leaves.position.set(x, 0.85, pergZ1 + 0.4);
      group.add(leaves);
      blockers.push({ x, z: pergZ1 + 0.4, hw: 0.9, hd: 0.35 });
    }
    for (let i = 0; i < 6; i += 1) {
      const vine = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), MAT.greenery);
      vine.position.set(pergX0 + 1.2 + i * (pergW - 2.4) / 5, beamY + 0.45, pergZ0 + (i % 2 ? 0.4 : pergD - 0.4));
      vine.scale.set(1.3, 0.55, 1);
      group.add(vine);
    }
    // A small bar-height table under the pergola.
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.95, 16), MAT.stone);
    table.position.set(cx, 0.47, cz);
    group.add(table);
    blockers.push({ x: cx, z: cz, hw: 0.6, hd: 0.6 });
    // Festoon lights zig-zagging under the slats: warm points that read at
    // night without changing the daylight look.
    for (let i = 0; i < 18; i += 1) {
      const t = i / 17;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), glowMat);
      bulb.position.set(pergX0 + t * pergW, beamY - 0.28 - Math.sin(t * Math.PI * 6) * 0.08, pergZ0 + (i % 2 ? pergD * 0.35 : pergD * 0.65));
      group.add(bulb);
    }
  }
  // Palm court moved into the garden edge, clear of the lift doors and the
  // pool sightline.
  for (const [x, z, lean] of [
    [garden.x + 3, garden.z + 3, 0.4],
    [garden.x + garden.w - 4, garden.z + 4, -0.4],
    [garden.x + 8, garden.z + garden.d - 4, 0.3],
    [garden.x + garden.w - 12, garden.z + garden.d - 3, -0.3],
  ] as const) {
    place(group, planter(1.1), x, 0, z);
    blockers.push({ x, z, hw: 0.45, hd: 0.45 });
    place(group, roofPalm(6.2 + Math.abs(lean), lean, Math.round(x + z)), x, 0.55, z);
  }
  for (let i = 0; i < 6; i += 1) {
    const x = -12 + i * 5.2;
    const bench = box(2.2, 0.14, 0.6, MAT.oak);
    bench.position.set(x, 0.45, 6);
    group.add(bench);
    blockers.push({ x, z: 6, hw: 1.1, hd: 0.35 });
    seats.push({ id: `roof-court-bench-${i}`, label: 'Court Bench', seatPos: { x, y: 0.52, z: 6 }, approachPos: { x, z: 7.5 }, facingYaw: Math.PI });
  }

  /* ── Enclosed service rooms: changing, restrooms, plant, store ────────── */

  const SERVICE_ROOMS = [
    { id: 'roof-changing', name: 'Changing Rooms', kind: 'amenity', theme: 'wellness' },
    { id: 'roof-restrooms', name: 'Rooftop Restrooms', kind: 'service', theme: 'service' },
    { id: 'roof-plant', name: 'Roof Plant & Maintenance', kind: 'service', theme: 'service' },
    { id: 'roof-maintenance', name: 'Rooftop Service Store', kind: 'service', theme: 'service' },
  ] as const;
  for (const room of SERVICE_ROOMS) {
    const rect = zone(room.id);
    const wallHeight = 3.2;
    const doorAt = rect.x + rect.w / 2;
    roomWalls(group, blockers, rect, wallHeight, [{ side: 'south', at: doorAt, width: 1.2 }]);
    const floor = box(rect.w, 0.05, rect.d, MAT.floorWarm);
    floor.position.set(rect.x + rect.w / 2, 0.03, rect.z + rect.d / 2);
    group.add(floor);
    const roof = box(rect.w + 0.5, 0.24, rect.d + 0.5, MAT.stone);
    roof.position.set(rect.x + rect.w / 2, wallHeight + 0.12, rect.z + rect.d / 2);
    group.add(roof);
    if (room.id === 'roof-plant') {
      for (let i = 0; i < 3; i += 1) {
        const unit = box(2.6, 1.5, 2.0, steelMat);
        unit.position.set(rect.x + 4 + i * 5.6, 0.75, rect.z + 4);
        group.add(unit);
        blockers.push({ x: rect.x + 4 + i * 5.6, z: rect.z + 4, hw: 1.3, hd: 1.0 });
      }
    }
    anchors.push({
      id: room.id,
      label: room.name,
      hint: room.id === 'roof-changing' ? 'Change before a swim' : room.id === 'roof-restrooms' ? 'Rooftop restrooms' : 'Staff only',
      x: doorAt,
      z: rect.z + rect.d + 1.4,
      range: 3,
    });
  }

  /* ── Bank A arrival: canopy, mat and the lift itself ──────────────────── */

  const elevators: ElevatorBank[] = [];
  {
    const bank = buildLiftBank({ x: lift.x + lift.w / 2, z: lift.z + lift.d / 2, ry: 0, cars: 4, label: lift.id });
    group.add(bank.group);
    elevators.push({ id: lift.id, group: bank.group, doors: bank.doors, pos: { x: lift.x + lift.w / 2, z: lift.z + lift.d / 2 } });
    blockers.push({ x: lift.x + lift.w / 2, z: lift.z + lift.d / 2, hw: bank.width / 2, hd: 1.2 });
    // Arrival mat and sign, so the lift always reads as the way off the roof.
    const mat = box(8, 0.03, 2.4, material(0x2d3138, { roughness: 0.9 }));
    mat.position.set(lift.x + lift.w / 2, 0.035, lift.z + lift.d + 2.6);
    group.add(mat);
    // A slim, high canopy: the arrival view must show the deck, not a roof.
    const canopyX = lift.x + lift.w / 2;
    const canopyZ = lift.z + lift.d + 1.1;
    const canopy = box(9, 0.16, 3.2, MAT.stone);
    canopy.position.set(canopyX, 4.8, canopyZ);
    group.add(canopy);
    // A bronze fascia and a lit soffit tie the canopy into the architecture;
    // without them it read as a white slab floating over the deck.
    for (const [w, d, ox, oz] of [
      [9.1, 0.2, 0, -1.6],
      [9.1, 0.2, 0, 1.6],
      [0.2, 3.2, -4.5, 0],
      [0.2, 3.2, 4.5, 0],
    ] as const) {
      const fascia = box(w, 0.3, d, bronzeMat);
      fascia.position.set(canopyX + ox, 4.7, canopyZ + oz);
      group.add(fascia);
    }
    for (let i = 0; i < 4; i += 1) {
      const down = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glowMat);
      down.position.set(canopyX - 2.7 + i * 1.8, 4.62, canopyZ);
      group.add(down);
    }
    // Pairs of planting troughs at the posts make the arrival a threshold.
    for (const dx of [-3.4, 3.4]) {
      const trough = box(1.6, 0.5, 0.8, planterMat);
      trough.position.set(canopyX + dx, 0.25, lift.z + lift.d + 2.9);
      group.add(trough);
      const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), MAT.greenery);
      shrub.position.set(canopyX + dx, 0.8, lift.z + lift.d + 2.9);
      group.add(shrub);
      blockers.push({ x: canopyX + dx, z: lift.z + lift.d + 2.9, hw: 0.8, hd: 0.4 });
    }
    for (const dx of [-4.1, 4.1]) {
      const post = box(0.18, 4.8, 0.18, bronzeMat);
      post.position.set(lift.x + lift.w / 2 + dx, 2.4, lift.z + lift.d + 2.6);
      group.add(post);
      blockers.push({ x: lift.x + lift.w / 2 + dx, z: lift.z + lift.d + 2.6, hw: 0.13, hd: 0.13 });
    }
    const sign = box(4.2, 0.5, 0.1, bronzeMat);
    sign.position.set(lift.x + lift.w / 2, 4.3, lift.z + lift.d + 2.58);
    group.add(sign);
    const signFace = box(3.8, 0.24, 0.04, glowMat);
    signFace.position.set(lift.x + lift.w / 2, 4.3, lift.z + lift.d + 2.64);
    group.add(signFace);
    blockers.push({ x: lift.x + lift.w / 2, z: lift.z + lift.d + 2.6, hw: 2.1, hd: 0.1 });
    void arrival;
  }

  /* ── Ambient lighting: festoon runs and bollards ──────────────────────── */

  {
    const bulbs: [number, number, number][] = [];
    const run = (x0: number, z0: number, x1: number, z1: number, y: number, sag: number) => {
      const n = Math.max(4, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.2));
      for (let i = 0; i <= n; i += 1) {
        const t = i / n;
        bulbs.push([x0 + (x1 - x0) * t, y - Math.sin(Math.PI * t) * sag, z0 + (z1 - z0) * t]);
      }
    };
    // Lounge, garden and cabana runs.
    for (let k = 0; k < 3; k += 1) run(lounge.x + 3, lounge.z + 6 + k * 11, lounge.x + lounge.w - 3, lounge.z + 6 + k * 11, 3.6, 0.5);
    for (let k = 0; k < 2; k += 1) run(garden.x + 3, garden.z + 4 + k * 10, garden.x + garden.w - 3, garden.z + 4 + k * 10, 3.4, 0.45);
    for (let k = 0; k < 2; k += 1) run(cabanas.x + 2, cabanas.z + 1 + k * 5, cabanas.x + cabanas.w - 2, cabanas.z + 1 + k * 5, 3.3, 0.4);
    const festoon = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), glowMat, bulbs.length);
    const m4 = new THREE.Matrix4();
    bulbs.forEach((b, i) => {
      m4.makeTranslation(b[0], b[1], b[2]);
      festoon.setMatrixAt(i, m4);
    });
    festoon.instanceMatrix.needsUpdate = true;
    group.add(festoon);
    for (const [x, z] of [
      [lounge.x + 3, lounge.z + 6],
      [lounge.x + lounge.w - 3, lounge.z + 6],
      [lounge.x + 3, lounge.z + 28],
      [lounge.x + lounge.w - 3, lounge.z + 28],
      [garden.x + 3, garden.z + 4],
      [garden.x + garden.w - 3, garden.z + 4],
      [cabanas.x + 2, cabanas.z + 1],
      [cabanas.x + cabanas.w - 2, cabanas.z + 1],
    ] as const) {
      const pole = box(0.08, 4.0, 0.08, bronzeMat);
      pole.position.set(x, 2.0, z);
      group.add(pole);
    }
  }
  // Bollard uplights round the promenade ring.
  {
    const spots: [number, number][] = [];
    for (let x = plate.x + 3; x < plate.x + plate.w - 2; x += 9) spots.push([x, plate.z + 1.6], [x, plate.z + plate.d - 1.6]);
    for (let z = plate.z + 5; z < plate.z + plate.d - 4; z += 9) spots.push([plate.x + 1.6, z], [plate.x + plate.w - 1.6, z]);
    const bollards = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.11, 0.6, 8), glowMat, spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((p, i) => {
      m4.makeTranslation(p[0], 0.3, p[1]);
      bollards.setMatrixAt(i, m4);
    });
    bollards.instanceMatrix.needsUpdate = true;
    group.add(bollards);
  }

  /* ── Walkable ground and the invisible picking plane ──────────────────── */

  const floorRay = new THREE.Mesh(new THREE.PlaneGeometry(plate.w, plate.d), new THREE.MeshBasicMaterial({ visible: false }));
  floorRay.rotation.x = -Math.PI / 2;
  floorRay.position.set(plate.x + plate.w / 2, 0.012, plate.z + plate.d / 2);
  group.add(floorRay);

  const isWalkable = (x: number, z: number, radius = 0.28) => {
    if (!insideRect({ x: plate.x + 0.5, z: plate.z + 0.5, w: plate.w - 1, d: plate.d - 1 }, x, z, radius)) return false;
    for (const blocker of blockers) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) return false;
    }
    return true;
  };

  return {
    group,
    groundRaycastPlane: floorRay as THREE.Mesh,
    elevatorGroup: elevators[0].group,
    elevatorPos: elevators[0].pos,
    elevators,
    seats,
    anchors,
    ceilings: [],
    update: (elapsed: number) => {
      water.position.y = -0.22 + Math.sin(elapsed * 0.9) * 0.015;
    },
    isWalkable,
    setWallCutaway: cutawayControl(group, {}, {}),
  };
}
