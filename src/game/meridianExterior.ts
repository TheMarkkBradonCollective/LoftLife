import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BUILDING_NAME,
  LEVEL_ENTERTAINMENT,
  LEVEL_LOBBY,
  LEVEL_RESIDENTIAL_FIRST,
  LEVEL_RESIDENTIAL_LAST,
  LEVEL_ROOFTOP,
  RESIDENTIAL_PLATES,
  SUITE_SIZE,
  levelByNumber,
  levelPlates,
  levelSpaces,
} from '../../shared/resort-architecture.mjs';
import { MERIDIAN_SITE, buildingRectToWorld, buildingToWorld, CITY_SLOPE } from '../../shared/meridian-parcel.mjs';

/**
 * The Meridian — city exterior, generated from the plan.
 *
 * Every volume below is read from shared/resort-architecture.mjs: the Level 1
 * and Level 2 plates make the stepped podium, the residential gallery plates
 * (widened by one suite depth either side) make the two limestone wings, the
 * central suites, the glass gallery bridges and the garden wing, and the
 * Level 9 plates and spaces make the floating rooftop resort with its 36 × 20 m
 * sky pool. Storey heights come from the level stack, so the exterior is the
 * same 212 × 144 m, 48.8 m building the interiors, drawings and map describe.
 *
 * The geometry is built in plan coordinates inside one group placed on the
 * approved parcel (shared/meridian-parcel.mjs) and turned half a revolution,
 * so the arrival porch (+Z in plan) faces north onto the forecourt.
 */

type Rect = { x: number; z: number; w: number; d: number };

const PAVEMENT = 0.16;

function levelHeight(number: number): number {
  return (levelByNumber(number) as { height: number }).height;
}

const L1_H = levelHeight(LEVEL_LOBBY);
const L2_H = levelHeight(LEVEL_ENTERTAINMENT);
const SUITE_H = levelHeight(LEVEL_RESIDENTIAL_FIRST);
const ROOF_H = levelHeight(LEVEL_ROOFTOP);
const RES_FLOORS = LEVEL_RESIDENTIAL_LAST - LEVEL_RESIDENTIAL_FIRST + 1;

/** Storey tops above the pavement, derived from the level stack. */
export const MERIDIAN_LEVEL_HEIGHTS = Object.freeze({
  lobbyTop: L1_H,
  entertainmentTop: L1_H + L2_H,
  residentialTop: L1_H + L2_H + SUITE_H * RES_FLOORS,
  roofTop: L1_H + L2_H + SUITE_H * RES_FLOORS + ROOF_H,
});

export interface MeridianExteriorOptions {
  quality: 'high' | 'medium' | 'low';
  maxAnisotropy: number;
}

export interface MeridianExterior {
  group: THREE.Group;
  obstacles: { type: 'box' | 'circle'; x: number; z: number; hw?: number; hd?: number; r?: number }[];
  occluders: { u0: number; u1: number; z0: number; z1: number; y0: number; y1: number }[];
  /** 0 (day) … 1 (night): drives the window glow, the porch light line and the pool. */
  setNightBoost: (boost: number) => void;
}

/** Emissive sign panel; repainted once the bundled brand font is available. */
function signTexture(label: string, sub: string, width = 1024, height = 192): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const paint = () => {
    ctx.fillStyle = '#2a2016';
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createLinearGradient(0, 0, width, 0);
    glow.addColorStop(0, '#ff6fae');
    glow.addColorStop(0.5, '#e7c98f');
    glow.addColorStop(1, '#5aa8ff');
    ctx.strokeStyle = glow;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fdf6ea';
    ctx.font = '600 76px Fraunces, Georgia, serif';
    ctx.fillText(label, width / 2, height / 2 + 14);
    ctx.fillStyle = '#e7c98f';
    ctx.font = '500 28px "Plus Jakarta Sans", Helvetica, Arial, sans-serif';
    ctx.fillText(sub, width / 2, height - 30);
  };
  paint();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      paint();
      texture.needsUpdate = true;
    });
  }
  return texture;
}

type MatKey =
  | 'limestone'
  | 'limestoneWarm'
  | 'stoneDark'
  | 'lobbyGlass'
  | 'residenceGlass'
  | 'bridgeGlass'
  | 'amber'
  | 'bronze'
  | 'deck'
  | 'roofCanvas'
  | 'green'
  | 'trunk'
  | 'water'
  | 'poolTile'
  | 'rail'
  | 'accentPink'
  | 'accentBlue'
  | 'lightLine';

export function buildMeridianExterior(options: MeridianExteriorOptions): MeridianExterior {
  const low = options.quality === 'low';
  const group = new THREE.Group();
  group.name = 'meridian-exterior';
  group.position.set(MERIDIAN_SITE.center.x, PAVEMENT, MERIDIAN_SITE.center.z);
  group.rotation.y = MERIDIAN_SITE.rotationY;

  const std = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(params);
  const MAT: Record<MatKey, THREE.MeshStandardMaterial> = {
    limestone: std({ color: 0xe9dcc3, roughness: 0.78, metalness: 0.02 }),
    limestoneWarm: std({ color: 0xdcc8a4, roughness: 0.8, metalness: 0.02 }),
    stoneDark: std({ color: 0x9c8664, roughness: 0.72, metalness: 0.08 }),
    lobbyGlass: std({
      color: 0x7d98aa,
      roughness: 0.1,
      metalness: 0.45,
      emissive: 0xffc98e,
      emissiveIntensity: 0.32,
    }),
    residenceGlass: std({
      color: 0x26323c,
      roughness: 0.12,
      metalness: 0.55,
      emissive: 0xffd6a0,
      emissiveIntensity: 0.22,
    }),
    bridgeGlass: std({
      color: 0x9fc0cf,
      roughness: 0.05,
      metalness: 0.35,
      transparent: true,
      opacity: 0.55,
      emissive: 0xffe2b8,
      emissiveIntensity: 0.25,
    }),
    amber: std({ color: 0xf2b866, roughness: 0.35, emissive: 0xff9a3c, emissiveIntensity: 0.55 }),
    bronze: std({ color: 0x7a5a36, roughness: 0.34, metalness: 0.78 }),
    deck: std({ color: 0xc7a57b, roughness: 0.82 }),
    roofCanvas: std({ color: 0xf4efe4, roughness: 0.86 }),
    green: std({ color: 0x5f7f47, roughness: 0.92 }),
    trunk: std({ color: 0x5b4632, roughness: 0.9 }),
    water: std({ color: 0x2aa6c9, roughness: 0.06, metalness: 0.25, emissive: 0x0f6e8c, emissiveIntensity: 0.35 }),
    poolTile: std({ color: 0x1f5f73, roughness: 0.5 }),
    rail: std({ color: 0xbfd8e2, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.4 }),
    accentPink: std({ color: 0xff7eb6, emissive: 0xff5fa2, emissiveIntensity: 0.9, roughness: 0.4 }),
    accentBlue: std({ color: 0x6fc3ff, emissive: 0x4aa8ff, emissiveIntensity: 0.9, roughness: 0.4 }),
    lightLine: std({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0.9, roughness: 0.4 }),
  };

  const parts = new Map<MatKey, THREE.BufferGeometry[]>();
  const push = (key: MatKey, geometry: THREE.BufferGeometry) => {
    const list = parts.get(key) ?? [];
    list.push(geometry);
    parts.set(key, list);
  };
  /** A box from its plan corner (x, z), size (w, d), base y and height h. */
  const box = (key: MatKey, x: number, z: number, w: number, d: number, y: number, h: number) => {
    if (w <= 0 || d <= 0 || h <= 0) return;
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x + w / 2, y + h / 2, z + d / 2);
    push(key, g);
  };
  const rectBox = (key: MatKey, r: Rect, y: number, h: number, inset = 0) =>
    box(key, r.x + inset, r.z + inset, r.w - inset * 2, r.d - inset * 2, y, h);
  const column = (key: MatKey, x: number, z: number, y: number, h: number, r: number, sides = 10) => {
    const g = new THREE.CylinderGeometry(r, r, h, sides);
    g.translate(x, y + h / 2, z);
    push(key, g);
  };

  const obstacles: MeridianExterior['obstacles'] = [];
  const occluders: MeridianExterior['occluders'] = [];
  /** Collision for a plan rectangle, in world space. */
  const solid = (r: Rect, pad = 0) => {
    const w = buildingRectToWorld(r);
    obstacles.push({ type: 'box', x: w.x + w.w / 2, z: w.z + w.d / 2, hw: w.w / 2 + pad, hd: w.d / 2 + pad });
  };
  /** Camera occluders: the world box sliced along z so each slice's u-range is tight. */
  const occlude = (r: Rect, y0: number, y1: number) => {
    const w = buildingRectToWorld(r);
    const step = 8;
    for (let z0 = w.z; z0 < w.z + w.d - 0.01; z0 += step) {
      const z1 = Math.min(w.z + w.d, z0 + step);
      occluders.push({
        u0: w.x - CITY_SLOPE * z1,
        u1: w.x + w.w - CITY_SLOPE * z0,
        z0,
        z1,
        y0: y0 + PAVEMENT,
        y1: y1 + PAVEMENT,
      });
    }
  };

  const Y1 = 0;
  const Y2 = MERIDIAN_LEVEL_HEIGHTS.lobbyTop;
  const Y3 = MERIDIAN_LEVEL_HEIGHTS.entertainmentTop;
  const Y9 = MERIDIAN_LEVEL_HEIGHTS.residentialTop;
  const YTOP = MERIDIAN_LEVEL_HEIGHTS.roofTop;
  const GRID = 9;

  /* ── Level 1: glazed podium, limestone piers on the 9 m grid ───────────── */
  const l1Plates = levelPlates(levelByNumber(LEVEL_LOBBY)) as Rect[];
  const capH = 0.6;
  // The plan's street doors sit at local z 53.8 on the arrival hall face; the
  // city portal (worldBuilder) supplies the doors and vestibule piers, so the
  // hall keeps a 4.6 m wide, 4.5 m deep recess open behind them.
  const RECESS_HALF = 2.3;
  const RECESS_DEPTH = 4.5;
  const isHall = (p: Rect) => p.x < 0 && p.x + p.w > 0 && p.z + p.d >= 54 - 0.01;
  for (const p of l1Plates) {
    if (isHall(p)) {
      box('lobbyGlass', p.x + 0.5, p.z + 0.5, -RECESS_HALF - (p.x + 0.5), p.d - 1, Y1, Y2 - capH);
      box('lobbyGlass', RECESS_HALF, p.z + 0.5, p.x + p.w - 0.5 - RECESS_HALF, p.d - 1, Y1, Y2 - capH);
      box('lobbyGlass', -RECESS_HALF, p.z + 0.5, RECESS_HALF * 2, p.d - 0.5 - RECESS_DEPTH, Y1, Y2 - capH);
      // Collision: solid hall with a doorway notch through to the doors.
      solid({ x: p.x, z: p.z, w: -1.1 - p.x, d: p.d });
      solid({ x: 1.1, z: p.z, w: p.x + p.w - 1.1, d: p.d });
      solid({ x: -1.1, z: p.z, w: 2.2, d: p.d - 3 });
      rectBox('limestone', p, Y2 - capH, capH);
      occlude(p, Y1, Y2);
      continue;
    }
    rectBox('lobbyGlass', p, Y1, Y2 - capH, 0.5);
    rectBox('limestone', p, Y2 - capH, capH);
    solid(p);
    occlude(p, Y1, Y2);
    // Piers around the plate perimeter on the structural grid.
    if (!low) {
      const pier = 0.9;
      for (let x = p.x; x <= p.x + p.w + 0.01; x += GRID) {
        const px = Math.min(x, p.x + p.w - pier);
        box('limestone', px, p.z, pier, pier, Y1, Y2 - capH);
        box('limestone', px, p.z + p.d - pier, pier, pier, Y1, Y2 - capH);
      }
      for (let z = p.z + GRID; z < p.z + p.d - 0.01; z += GRID) {
        box('limestone', p.x, z, pier, pier, Y1, Y2 - capH);
        box('limestone', p.x + p.w - pier, z, pier, pier, Y1, Y2 - capH);
      }
    }
  }

  // Arrival hall frontage: bronze fins and a warm light line over the doors.
  const hall = l1Plates.reduce((best, p) => (p.z + p.d > best.z + best.d ? p : best), l1Plates[0]);
  const front = hall.z + hall.d;
  for (let x = hall.x + 4.5; x < hall.x + hall.w - 1; x += 4.5) {
    if (Math.abs(x) < 6) continue; // keep the doors clear
    box('bronze', x - 0.12, front - 0.05, 0.24, 0.55, Y1, Y2 - capH);
    // In-ground uplight at each fin's foot.
    box('amber', x - 0.25, front + 0.5, 0.5, 0.3, Y1, 0.06);
  }

  // The arrival porch: a 32 m bronze canopy on four columns, with the pink-to-
  // blue light line on its leading edge. Its depth is the porch in the plan.
  const porch = (levelSpaces(levelByNumber(LEVEL_LOBBY)) as { id: string; rect: Rect }[]).find(
    (s) => s.id === 'arrival-porch'
  )?.rect ?? { x: -12, z: 44, w: 24, d: 10 };
  const canopyW = porch.w + 8;
  const canopyD = 8;
  const canopyX = porch.x - 4;
  const canopyZ = front;
  box('bronze', canopyX, canopyZ, canopyW, canopyD, 7.0, 0.7);
  box('roofCanvas', canopyX + 0.2, canopyZ, canopyW - 0.4, canopyD - 0.2, 7.7, 0.22);
  box('accentPink', canopyX, canopyZ + canopyD - 0.1, canopyW / 2, 0.18, 7.15, 0.3);
  box('accentBlue', canopyX + canopyW / 2, canopyZ + canopyD - 0.1, canopyW / 2, 0.18, 7.15, 0.3);
  box('lightLine', canopyX + 0.6, canopyZ + 0.6, canopyW - 1.2, canopyD - 1.2, 6.96, 0.05);
  for (const cx of [-canopyW / 2 + 2, -6.5, 6.5, canopyW / 2 - 2]) {
    column('bronze', cx, canopyZ + canopyD - 1.2, Y1, 7.0, 0.32, 12);
    const w = buildingToWorld(cx, canopyZ + canopyD - 1.2);
    obstacles.push({ type: 'circle', x: w.x, z: w.z, r: 0.45 });
  }

  // Planted terraces on the Level 1 roof where Level 2 steps back.
  const l2Plates = levelPlates(levelByNumber(LEVEL_ENTERTAINMENT)) as Rect[];
  const coveredByL2 = (x: number, z: number) =>
    l2Plates.some((p) => x > p.x && x < p.x + p.w && z > p.z && z < p.z + p.d);
  for (const p of l1Plates) {
    if (coveredByL2(p.x + p.w / 2, p.z + p.d / 2)) continue;
    box('green', p.x + 1.5, p.z + 1.5, p.w - 3, 1.6, Y2, 0.8);
    box('green', p.x + 1.5, p.z + p.d - 3.1, p.w - 3, 1.6, Y2, 0.8);
    box('rail', p.x + 0.2, p.z + p.d - 0.2, p.w - 0.4, 0.08, Y2, 1.1);
  }

  /* ── Level 2: limestone band with a warm amber ribbon ──────────────────── */
  for (const p of l2Plates) {
    rectBox('limestoneWarm', p, Y2, Y3 - Y2);
    box('amber', p.x - 0.12, p.z - 0.12, p.w + 0.24, p.d + 0.24, Y2 + 2.2, 2.2);
    box('stoneDark', p.x - 0.18, p.z - 0.18, p.w + 0.36, p.d + 0.36, Y3 - 0.5, 0.5);
    occlude(p, Y2, Y3);
  }

  // The Meridian Atrium lantern: a stepped glass skylight over the triple-
  // height atrium, read from the atrium space on the plan.
  const atrium = (levelSpaces(levelByNumber(LEVEL_LOBBY)) as { id: string; rect: Rect }[]).find(
    (s) => s.id === 'grand-atrium'
  )?.rect ?? { x: -18, z: -18, w: 36, d: 36 };
  box('bronze', atrium.x, atrium.z, atrium.w, atrium.d, Y3, 0.45);
  box('bridgeGlass', atrium.x + 1, atrium.z + 1, atrium.w - 2, atrium.d - 2, Y3 + 0.45, 1.6);
  box('bridgeGlass', atrium.x + 6, atrium.z + 5, atrium.w - 12, atrium.d - 10, Y3 + 2.05, 1.4);
  box('bronze', -0.3, atrium.z + 5, 0.6, atrium.d - 10, Y3 + 3.45, 0.3);

  /* ── Levels 3–8: limestone wings, glass bridges, the garden wing ───────── */
  const spine = RESIDENTIAL_PLATES.spine as Rect;
  const rear = RESIDENTIAL_PLATES.rear as Rect;
  const annex = RESIDENTIAL_PLATES.annex as Rect;
  const rearAnnex = RESIDENTIAL_PLATES.rearAnnex as Rect;
  const suiteBand = (gallery: Rect): Rect => ({
    x: gallery.x,
    z: gallery.z - SUITE_SIZE,
    w: gallery.w,
    d: gallery.d + SUITE_SIZE * 2,
  });
  const spineBand = suiteBand(spine);
  // The spine's suites cluster in three runs: the west wing, the central atrium
  // suites and the east wing. Between them the gallery crosses the sky court
  // as a glazed bridge.
  const westWing: Rect = { x: spine.x - 4, z: spineBand.z, w: 52, d: spineBand.d };
  const eastWing: Rect = { x: spine.x + spine.w - 48, z: spineBand.z, w: 52, d: spineBand.d };
  const centre: Rect = { x: -14, z: spineBand.z, w: 28, d: spineBand.d };
  const bridges: Rect[] = [
    { x: westWing.x + westWing.w, z: spine.z, w: centre.x - (westWing.x + westWing.w), d: spine.d },
    { x: centre.x + centre.w, z: spine.z, w: eastWing.x - (centre.x + centre.w), d: spine.d },
  ];
  const gardenWing: Rect = { x: rear.x - SUITE_SIZE, z: rear.z, w: rear.w + SUITE_SIZE * 2, d: spine.z - rear.z };

  const stoneWing = (r: Rect, y: number) => {
    box('limestone', r.x, r.z, r.w, r.d, y, 1.0);
    rectBox('residenceGlass', r, y + 1.0, SUITE_H - 1.0, 0.45);
    if (low) return;
    for (let x = r.x + GRID / 2; x < r.x + r.w - 1; x += GRID) {
      box('limestone', x - 0.25, r.z - 0.6, 0.5, 0.6, y, SUITE_H);
      box('limestone', x - 0.25, r.z + r.d, 0.5, 0.6, y, SUITE_H);
    }
    for (let z = r.z + GRID / 2; z < r.z + r.d - 1; z += GRID) {
      box('limestone', r.x - 0.6, z - 0.25, 0.6, 0.5, y, SUITE_H);
      box('limestone', r.x + r.w, z - 0.25, 0.6, 0.5, y, SUITE_H);
    }
  };

  for (let f = 0; f < RES_FLOORS; f += 1) {
    const y = Y3 + f * SUITE_H;
    stoneWing(westWing, y);
    stoneWing(eastWing, y);
    stoneWing(gardenWing, y);
    // Central atrium suites: bronze-framed glass, the building's lantern.
    box('bronze', centre.x, centre.z, centre.w, centre.d, y, 0.55);
    rectBox('residenceGlass', centre, y + 0.55, SUITE_H - 0.55, 0.3);
    if (!low) {
      for (let x = centre.x; x <= centre.x + centre.w + 0.01; x += 4.67) {
        box('bronze', x - 0.12, centre.z - 0.3, 0.24, 0.3, y, SUITE_H);
        box('bronze', x - 0.12, centre.z + centre.d, 0.24, 0.3, y, SUITE_H);
      }
    }
    // The gallery bridges.
    for (const b of bridges) {
      rectBox('bridgeGlass', b, y + 0.45, SUITE_H - 0.45);
      box('bronze', b.x, b.z - 0.2, b.w, b.d + 0.4, y, 0.45);
    }
    // Residents' amenity pods off the galleries.
    box('amber', annex.x, annex.z, annex.w, annex.d, y + 0.2, SUITE_H - 0.4);
    box('bronze', annex.x - 0.3, annex.z - 0.3, annex.w + 0.6, annex.d + 0.6, y, 0.3);
    const level = LEVEL_RESIDENTIAL_FIRST + f;
    box(level === 3 || level === 6 ? 'green' : 'amber', rearAnnex.x, rearAnnex.z, rearAnnex.w, rearAnnex.d, y + 0.2, SUITE_H - 0.4);
    box('bronze', rearAnnex.x - 0.3, rearAnnex.z - 0.3, rearAnnex.w + 0.6, rearAnnex.d + 0.6, y, 0.3);
  }
  // Evening detailing from the dusk render: a warm cove line along every
  // stone sill and a grazing wash up each street-facing pier.
  for (let f = 0; f < RES_FLOORS; f += 1) {
    const y = Y3 + f * SUITE_H;
    for (const r of [westWing, eastWing, gardenWing]) {
      box('lightLine', r.x, r.z + r.d + 0.02, r.w, 0.05, y + 0.92, 0.06);
      box('lightLine', r.x, r.z - 0.07, r.w, 0.05, y + 0.92, 0.06);
    }
  }
  if (!low) {
    for (const r of [westWing, eastWing]) {
      for (let x = r.x + GRID / 2; x < r.x + r.w - 1; x += GRID) {
        box('lightLine', x - 0.06, r.z + r.d + 0.6, 0.12, 0.02, Y3, RES_FLOORS * SUITE_H * 0.35);
      }
    }
  }
  for (const r of [westWing, eastWing, gardenWing, centre]) {
    box('limestone', r.x - 0.3, r.z - 0.3, r.w + 0.6, r.d + 0.6, Y9 - 0.05, 0.4);
    occlude(r, Y3, YTOP);
  }

  /* ── Level 9: the floating rooftop resort ───────────────────────────────── */
  const roofLevel = levelByNumber(LEVEL_ROOFTOP);
  const roofPlates = levelPlates(roofLevel) as Rect[];
  const roofSpaces = levelSpaces(roofLevel) as { id: string; kind: string; rect: Rect }[];
  const pool = roofSpaces.find((s) => s.id === 'roof-pool')?.rect ?? { x: -18, z: -6, w: 36, d: 20 };
  const deckT = 0.8;
  const deckTop = Y9 + deckT;
  const cutPool = (p: Rect): Rect[] => {
    const inside = pool.x >= p.x && pool.x + pool.w <= p.x + p.w && pool.z >= p.z && pool.z + pool.d <= p.z + p.d;
    if (!inside) return [p];
    return [
      { x: p.x, z: p.z, w: p.w, d: pool.z - p.z },
      { x: p.x, z: pool.z + pool.d, w: p.w, d: p.z + p.d - (pool.z + pool.d) },
      { x: p.x, z: pool.z, w: pool.x - p.x, d: pool.d },
      { x: pool.x + pool.w, z: pool.z, w: p.x + p.w - (pool.x + pool.w), d: pool.d },
    ];
  };
  for (const p of roofPlates) {
    for (const piece of cutPool(p)) {
      rectBox('limestone', piece, Y9, deckT);
      rectBox('deck', piece, deckTop, 0.1, 0.25);
    }
    // Glass balustrade around the deck edge and a bronze fascia.
    box('rail', p.x, p.z, p.w, 0.08, deckTop, 1.1);
    box('rail', p.x, p.z + p.d - 0.08, p.w, 0.08, deckTop, 1.1);
    box('rail', p.x, p.z, 0.08, p.d, deckTop, 1.1);
    box('rail', p.x + p.w - 0.08, p.z, 0.08, p.d, deckTop, 1.1);
    box('bronze', p.x - 0.15, p.z - 0.15, p.w + 0.3, 0.15, Y9, deckT);
    box('bronze', p.x - 0.15, p.z + p.d, p.w + 0.3, 0.15, Y9, deckT);
    // Crown light under the fascia and a lit handrail cap: the roof's
    // silhouette at dusk.
    box('lightLine', p.x - 0.1, p.z + p.d + 0.15, p.w + 0.2, 0.04, Y9 + 0.05, 0.08);
    box('lightLine', p.x - 0.1, p.z - 0.19, p.w + 0.2, 0.04, Y9 + 0.05, 0.08);
    box('lightLine', p.x, p.z + p.d - 0.1, p.w, 0.12, deckTop + 1.1, 0.04);
    box('lightLine', p.x, p.z - 0.02, p.w, 0.12, deckTop + 1.1, 0.04);
  }
  // The sky pool: a lit basin cut through the deck.
  box('poolTile', pool.x, pool.z, pool.w, pool.d, Y9 - 0.6, 0.4);
  box('water', pool.x + 0.2, pool.z + 0.2, pool.w - 0.4, pool.d - 0.4, Y9 - 0.2, deckT + 0.05);
  box('lightLine', pool.x - 0.1, pool.z - 0.1, pool.w + 0.2, 0.12, deckTop - 0.02, 0.06);
  box('lightLine', pool.x - 0.1, pool.z + pool.d - 0.02, pool.w + 0.2, 0.12, deckTop - 0.02, 0.06);

  // Pavilions for every enclosed rooftop space, cabanas and the sky garden.
  for (const space of roofSpaces) {
    const r = space.rect;
    if (space.kind === 'amenity' || space.kind === 'service') {
      const glass: MatKey = space.kind === 'service' ? 'limestoneWarm' : 'lobbyGlass';
      rectBox(glass, r, deckTop + 0.1, 3.4, 0.4);
      box('roofCanvas', r.x - 1.2, r.z - 1.2, r.w + 2.4, r.d + 2.4, deckTop + 3.5, 0.35);
      box('bronze', r.x - 1.3, r.z - 1.3, r.w + 2.6, r.d + 2.6, deckTop + 3.4, 0.12);
    } else if (space.id === 'roof-cabanas') {
      const n = 6;
      const cw = (r.w - (n + 1) * 0.6) / n;
      for (let i = 0; i < n; i += 1) {
        const x = r.x + 0.6 + i * (cw + 0.6);
        box('roofCanvas', x, r.z + 1, cw, r.d - 2, deckTop + 2.3, 0.15);
        for (const [dx, dz] of [[0.1, 1.1], [cw - 0.2, 1.1], [0.1, r.d - 1.2], [cw - 0.2, r.d - 1.2]] as const) {
          box('bronze', x + dx, r.z + dz, 0.1, 0.1, deckTop, 2.3);
        }
        box('roofCanvas', x + 0.4, r.z + 2.2, cw - 0.8, r.d - 4.4, deckTop + 0.1, 0.45);
      }
    } else if (space.id === 'roof-garden') {
      box('green', r.x + 1, r.z + 1, r.w - 2, r.d - 2, deckTop, 0.7);
      const trees = low ? 4 : 8;
      for (let i = 0; i < trees; i += 1) {
        const tx = r.x + 3 + (i * (r.w - 6)) / Math.max(1, trees - 1);
        const tz = r.z + r.d / 2 + (i % 2 ? 3 : -3);
        column('trunk', tx, tz, deckTop + 0.7, 2.0, 0.16, 6);
        const crown = new THREE.IcosahedronGeometry(1.9, 0);
        crown.scale(1, 0.85, 1);
        crown.translate(tx, deckTop + 3.6, tz);
        push('green', toIndexed(crown));
      }
    }
  }

  // Sky-court colonnade: bronze columns on the 9 m grid carry the floating deck
  // wherever no residential wing stands beneath it.
  const supported = (x: number, z: number) =>
    [westWing, eastWing, centre, gardenWing, ...bridges, annex, rearAnnex].some(
      (r) => x > r.x - 1 && x < r.x + r.w + 1 && z > r.z - 1 && z < r.z + r.d + 1
    );
  const colonnade: { x: number; z: number }[] = [];
  for (const p of roofPlates) {
    for (let x = p.x + 1.5; x <= p.x + p.w - 1.4; x += GRID) {
      for (const z of [p.z + 1.5, p.z + p.d - 1.5]) {
        if (!supported(x, z)) colonnade.push({ x, z });
      }
    }
  }
  for (const c of colonnade) column('bronze', c.x, c.z, Y3, Y9 - Y3, 0.38, 10);

  /* ── Signage ─────────────────────────────────────────────────────────── */
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 4.9),
    new THREE.MeshStandardMaterial({
      map: signTexture(BUILDING_NAME.toUpperCase(), 'CITY RESORT · RESIDENCES · MARKETPLACE'),
      emissive: 0xffffff,
      emissiveMap: null,
      emissiveIntensity: 0.0,
      roughness: 0.5,
    })
  );
  const signMat = sign.material as THREE.MeshStandardMaterial;
  signMat.emissiveMap = signMat.map;
  signMat.emissiveIntensity = 0.55;
  const l2Front = l2Plates.reduce((best, p) => (p.z + p.d > best.z + best.d ? p : best), l2Plates[0]);
  sign.position.set(0, Y2 + 3.6, l2Front.z + l2Front.d + 0.32);
  group.add(sign);
  const porchSign = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 2.25),
    new THREE.MeshStandardMaterial({ map: signMat.map, emissiveMap: signMat.map, emissive: 0xffffff, emissiveIntensity: 0.6 })
  );
  porchSign.position.set(0, 8.1, canopyZ + canopyD + 0.02);
  group.add(porchSign);

  /* ── The Meridian arc over the sky pool ────────────────────────────────── */
  const arcR = pool.w / 2 + 1.2;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(arcR, 0.42, 10, 72, Math.PI), MAT.bronze);
  arc.scale.set(1, (YTOP - deckTop - 0.3) / arcR, 1);
  arc.position.set(pool.x + pool.w / 2, deckTop, pool.z + pool.d / 2);
  arc.castShadow = !low;
  group.add(arc);

  /* ── Merge by material ─────────────────────────────────────────────────── */
  for (const [key, list] of parts) {
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, MAT[key]);
    mesh.name = `meridian:${key}`;
    const transparent = MAT[key].transparent;
    mesh.castShadow = !low && !transparent;
    mesh.receiveShadow = !transparent;
    group.add(mesh);
  }

  // Building-wide camera occluder for the rooftop band above the wings.
  for (const p of roofPlates) occlude(p, Y9, YTOP);

  const baseEmissive: [THREE.MeshStandardMaterial, number][] = [
    [MAT.lobbyGlass, 0.32],
    [MAT.residenceGlass, 0.22],
    [MAT.bridgeGlass, 0.25],
    [MAT.amber, 0.55],
    [MAT.lightLine, 0.9],
    [MAT.accentPink, 0.9],
    [MAT.accentBlue, 0.9],
    [MAT.water, 0.35],
    [signMat, 0.55],
  ];
  const setNightBoost = (boost: number) => {
    const b = Math.max(0, Math.min(1, boost));
    for (const [mat, base] of baseEmissive) mat.emissiveIntensity = base * (0.2 + b * 1.8);
  };
  setNightBoost(0.4);

  return { group, obstacles, occluders, setNightBoost };
}

function toIndexed(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geometry.index) return geometry;
  const count = geometry.getAttribute('position').count;
  const index: number[] = [];
  for (let i = 0; i < count; i += 1) index.push(i);
  geometry.setIndex(index);
  return geometry;
}
