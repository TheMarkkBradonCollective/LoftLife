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
  | 'granite'
  | 'bronzeDark'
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
    limestone: std({ color: 0xeee3cf, roughness: 0.76, metalness: 0.02 }),
    limestoneWarm: std({ color: 0xcdb28c, roughness: 0.8, metalness: 0.02 }),
    stoneDark: std({ color: 0x9c8664, roughness: 0.72, metalness: 0.08 }),
    // A darker base and trim pair, so the podium reads as stone sitting on a
    // shadow line instead of one flat cream volume.
    granite: std({ color: 0x6d6257, roughness: 0.66, metalness: 0.06 }),
    bronzeDark: std({ color: 0x4b3a28, roughness: 0.42, metalness: 0.62 }),
    lobbyGlass: std({
      color: 0x22333f,
      roughness: 0.08,
      metalness: 0.58,
      emissive: 0xffc98e,
      emissiveIntensity: 0.26,
    }),
    residenceGlass: std({
      color: 0x17222b,
      roughness: 0.08,
      metalness: 0.68,
      emissive: 0xffc487,
      emissiveIntensity: 0.18,
    }),
    bridgeGlass: std({
      color: 0x93b6c8,
      roughness: 0.05,
      metalness: 0.4,
      transparent: true,
      opacity: 0.48,
      emissive: 0xffe2b8,
      emissiveIntensity: 0.22,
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

  // Podium articulation: a dark granite plinth, a projecting stone cornice on
  // a bronze shadow line, vertical bronze mullions and lit retail display
  // bays. It gives the glazed base the depth a hotel podium needs, without
  // moving a wall or adding a door the plan does not have.
  for (const p of l1Plates) {
    const hall = isHall(p);
    rectBox('granite', p, Y1, 0.42, -0.02);
    box('stoneDark', p.x - 0.02, p.z - 0.02, p.w + 0.04, p.d + 0.04, Y1 + 0.42, 0.1);
    // A cornice that oversails both faces, with a bronze reveal under it.
    box('limestone', p.x - 0.32, p.z - 0.32, p.w + 0.64, p.d + 0.64, Y2 - capH - 0.06, 0.34);
    box('bronzeDark', p.x - 0.3, p.z - 0.3, p.w + 0.6, p.d + 0.6, Y2 - capH - 0.12, 0.06);
    if (low) continue;

    // Vertical mullions on the street faces, at half the structural grid so
    // the glass reads as bays and not one sheet.
    const fin = 0.16;
    const finH = Y2 - capH - 0.55;
    for (let x = p.x + 4.5; x < p.x + p.w - 1; x += 4.5) {
      if (hall && Math.abs(x) < 7) continue;
      box('bronze', x - fin / 2, p.z - 0.16, fin, 0.2, Y1 + 0.52, finH);
      box('bronze', x - fin / 2, p.z + p.d - 0.04, fin, 0.2, Y1 + 0.52, finH);
    }
    for (let z = p.z + 4.5; z < p.z + p.d - 1; z += 4.5) {
      box('bronze', p.x - 0.16, z - fin / 2, 0.2, fin, Y1 + 0.52, finH);
      box('bronze', p.x + p.w - 0.04, z - fin / 2, 0.2, fin, Y1 + 0.52, finH);
    }

    // Lit retail display bays on the long street faces: a stone frame, a
    // recessed glazed panel and a warm display line low down.
    if (!hall) {
      const bays = Math.max(2, Math.round(p.w / 12));
      const bayW = (p.w - 4) / bays;
      for (let i = 0; i < bays; i += 1) {
        const x = p.x + 2 + i * bayW;
        box('limestoneWarm', x, p.z + p.d - 0.42, bayW - 0.5, 0.28, Y1 + 0.6, 3.4);
        box('lobbyGlass', x + 0.3, p.z + p.d - 0.5, bayW - 1.1, 0.12, Y1 + 0.8, 2.9);
        box('amber', x + 0.34, p.z + p.d - 0.4, bayW - 1.18, 0.08, Y1 + 0.72, 0.1);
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
  // A second, lower entry canopy over the doors gives the arrival two layers:
  // a close bronze portal and the long porch roof above it.
  box('bronzeDark', -8.5, front - 0.4, 17, 3.2, 4.35, 0.42);
  box('lightLine', -8.0, front - 0.1, 16, 2.6, 4.3, 0.05);
  box('bronze', -8.6, front + 2.5, 17.2, 0.22, 4.2, 0.55);
  for (const side of [-1, 1]) {
    column('bronze', side * 7.4, front + 2.1, Y1, 4.35, 0.18, 10);
    column('granite', side * 7.4, front + 2.1, Y1, 0.4, 0.28, 10);
  }

  // A deeper bronze fascia, a coffered lit soffit and slender tie rods back to
  // the podium, so the canopy reads as a supported stone roof rather than a
  // slab on posts.
  box('bronzeDark', canopyX - 0.15, canopyZ - 0.15, canopyW + 0.3, canopyD + 0.3, 6.94, 0.1);
  box('bronzeDark', canopyX, canopyZ + canopyD, canopyW, 0.22, 6.4, 0.6);
  if (!low) {
    for (let i = 1; i < 8; i += 1) {
      const x = canopyX + (canopyW / 8) * i;
      box('bronzeDark', x - 0.06, canopyZ + 0.8, 0.12, canopyD - 1.4, 6.9, 0.06);
    }
    // Tie rods from the outer canopy edge back up to the podium wall.
    const rise = 2.3;
    const run = canopyD - 0.8;
    for (const side of [-1, 1]) {
      const rod = new THREE.CylinderGeometry(0.05, 0.05, Math.hypot(rise, run), 8);
      rod.rotateX(Math.atan2(run, rise));
      rod.translate(side * (canopyW / 2 - 1.2), 6.95 + rise / 2, canopyZ + 0.5 + run / 2);
      push('bronze', rod);
    }
  }
  for (const cx of [-canopyW / 2 + 2, -6.5, 6.5, canopyW / 2 - 2]) {
    column('bronze', cx, canopyZ + canopyD - 1.2, Y1, 7.0, 0.32, 12);
    // A stone collar at the foot and a bronze capital, so no column floats.
    column('granite', cx, canopyZ + canopyD - 1.2, Y1, 0.62, 0.44, 12);
    column('bronzeDark', cx, canopyZ + canopyD - 1.2, 6.55, 0.5, 0.42, 12);
    const w = buildingToWorld(cx, canopyZ + canopyD - 1.2);
    obstacles.push({ type: 'circle', x: w.x, z: w.z, r: 0.45 });
  }
  // Flanking planters on the arrival frontage.
  for (const side of [-1, 1]) {
    const px = side * (canopyW / 2 + 3.2);
    box('granite', px - 1.6, front + 1.4, 3.2, 1.8, Y1, 0.85);
    box('green', px - 1.35, front + 1.65, 2.7, 1.3, Y1 + 0.85, 0.75);
    column('trunk', px, front + 2.3, Y1 + 1.6, 1.5, 0.12, 6);
    const crown = new THREE.IcosahedronGeometry(1.1, 0);
    crown.translate(px, Y1 + 3.4, front + 2.3);
    push('green', toIndexed(crown));
  }

  // Planted terraces on the Level 1 roof where Level 2 steps back.
  const l2Plates = levelPlates(levelByNumber(LEVEL_ENTERTAINMENT)) as Rect[];
  const coveredByL2 = (x: number, z: number) =>
    l2Plates.some((p) => x > p.x && x < p.x + p.w && z > p.z && z < p.z + p.d);
  for (const p of l1Plates) {
    if (coveredByL2(p.x + p.w / 2, p.z + p.d / 2)) continue;
    // A stone planter with a clipped hedge and a line of small trees, plus a
    // bronze light line on the parapet: a planted terrace at podium level.
    box('granite', p.x + 1.2, p.z + 1.2, p.w - 2.4, 2.1, Y2, 0.7);
    box('green', p.x + 1.5, p.z + 1.5, p.w - 3, 1.6, Y2 + 0.7, 0.75);
    box('granite', p.x + 1.2, p.z + p.d - 3.3, p.w - 2.4, 2.1, Y2, 0.7);
    box('green', p.x + 1.5, p.z + p.d - 3.1, p.w - 3, 1.6, Y2 + 0.7, 0.75);
    box('rail', p.x + 0.2, p.z + p.d - 0.2, p.w - 0.4, 0.08, Y2, 1.1);
    box('lightLine', p.x + 0.4, p.z + p.d - 0.16, p.w - 0.8, 0.06, Y2 + 1.02, 0.06);
    if (!low) {
      const trees = Math.max(2, Math.round(p.w / 16));
      for (let i = 0; i < trees; i += 1) {
        const tx = p.x + 5 + (i * (p.w - 10)) / Math.max(1, trees - 1);
        column('trunk', tx, p.z + 2.25, Y2 + 1.45, 1.3, 0.1, 6);
        const crown = new THREE.IcosahedronGeometry(1.0, 0);
        crown.translate(tx, Y2 + 3.25, p.z + 2.25);
        push('green', toIndexed(crown));
      }
    }
  }

  /* ── Level 2: limestone band with a warm amber ribbon ──────────────────── */
  for (const p of l2Plates) {
    rectBox('limestoneWarm', p, Y2, Y3 - Y2);
    // A dark plinth at the podium joint and a projecting cornice above, so the
    // entertainment band reads as its own storey.
    rectBox('granite', p, Y2, 0.5, -0.03);
    box('bronzeDark', p.x - 0.5, p.z - 0.5, p.w + 1.0, p.d + 1.0, Y3 - 1.05, 0.72);
    box('limestoneWarm', p.x - 0.62, p.z - 0.62, p.w + 1.24, p.d + 1.24, Y3 - 0.36, 0.36);
    box('lightLine', p.x - 0.52, p.z - 0.52, p.w + 1.04, 0.05, Y3 - 1.12, 0.06);
    // The warm ribbon window sits in a shadow reveal between stone piers.
    box('stoneDark', p.x - 0.16, p.z - 0.16, p.w + 0.32, p.d + 0.32, Y2 + 2.35, 2.5);
    box('amber', p.x - 0.12, p.z - 0.12, p.w + 0.24, p.d + 0.24, Y2 + 2.55, 2.1);
    if (!low) {
      const pier = 0.46;
      for (let x = p.x + 4.5; x < p.x + p.w - 1; x += 4.5) {
        box('limestoneWarm', x - pier / 2, p.z - pier, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
        box('limestoneWarm', x - pier / 2, p.z + p.d, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
        box('bronzeDark', x - pier / 2 - 0.04, p.z - pier - 0.02, pier + 0.08, 0.06, Y2 + 0.5, Y3 - Y2 - 1.45);
      }
      for (let z = p.z + 4.5; z < p.z + p.d - 1; z += 4.5) {
        box('limestoneWarm', p.x - pier, z - pier / 2, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
        box('limestoneWarm', p.x + p.w, z - pier / 2, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
      }
    }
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
  // Bronze mullions and a lit rim turn the skylight into the building's crown.
  if (!low) {
    const mullionTop = Y3 + 2.05;
    for (let x = atrium.x + 3; x < atrium.x + atrium.w - 1; x += 3) {
      box('bronze', x - 0.07, atrium.z + 0.9, 0.14, 0.18, Y3 + 0.45, 1.6);
      box('bronze', x - 0.07, atrium.z + atrium.d - 1.08, 0.14, 0.18, Y3 + 0.45, 1.6);
    }
    for (let z = atrium.z + 3; z < atrium.z + atrium.d - 1; z += 3) {
      box('bronze', atrium.x + 0.9, z - 0.07, 0.18, 0.14, Y3 + 0.45, 1.6);
      box('bronze', atrium.x + atrium.w - 1.08, z - 0.07, 0.18, 0.14, Y3 + 0.45, 1.6);
    }
    box('lightLine', atrium.x + 6, atrium.z + 4.9, atrium.w - 12, 0.2, mullionTop + 1.38, 0.06);
  }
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

  const stoneWing = (r: Rect, y: number, index: number) => {
    // A deeper spandrel with its own shadow reveal, a recessed glazed band and
    // a projecting stone fin at every structural bay. The bay alternation
    // (limestone / warm / dark) keeps a long wing from reading as one grid.
    const spandrel = 1.15;
    box('limestone', r.x, r.z, r.w, r.d, y, spandrel);
    box('stoneDark', r.x - 0.04, r.z - 0.04, r.w + 0.08, r.d + 0.08, y + spandrel - 0.09, 0.09);
    rectBox('residenceGlass', r, y + spandrel, SUITE_H - spandrel, 0.45);
    // A dark shadow reveal at every floor line: the strongest single cue that
    // the wing is a stack of floors rather than a lattice.
    box('bronzeDark', r.x - 0.06, r.z - 0.06, r.w + 0.12, r.d + 0.12, y + SUITE_H - 0.24, 0.24);
    if (low) return;

    const fin = index % 3 === 2 ? 'stoneDark' : index % 3 === 1 ? 'limestoneWarm' : 'limestone';
    for (let x = r.x + GRID / 2; x < r.x + r.w - 1; x += GRID) {
      box(fin, x - 0.34, r.z - 0.78, 0.68, 0.78, y, SUITE_H);
      box(fin, x - 0.34, r.z + r.d, 0.68, 0.78, y, SUITE_H);
      box('bronze', x - 0.36, r.z - 0.8, 0.72, 0.08, y + SUITE_H - 0.22, 0.22);
      box('bronze', x - 0.36, r.z + r.d + 0.72, 0.72, 0.08, y + SUITE_H - 0.22, 0.22);
    }
    for (let z = r.z + GRID / 2; z < r.z + r.d - 1; z += GRID) {
      box(fin, r.x - 0.78, z - 0.34, 0.78, 0.68, y, SUITE_H);
      box(fin, r.x + r.w, z - 0.34, 0.78, 0.68, y, SUITE_H);
    }
    // Slim bronze mullions split each glazed bay into three windows.
    for (let x = r.x + 2.25; x < r.x + r.w - 1; x += 2.25) {
      if (Math.abs((x - r.x) % GRID) < 0.4) continue;
      box('bronze', x - 0.035, r.z - 0.05, 0.07, 0.1, y + spandrel, SUITE_H - spandrel - 0.06);
      box('bronze', x - 0.035, r.z + r.d - 0.05, 0.07, 0.1, y + spandrel, SUITE_H - spandrel - 0.06);
    }
    // A stone corner pier at each corner, carried the full height of the wing.
    for (const [cx, cz] of [
      [r.x - 0.15, r.z - 0.15],
      [r.x + r.w - 0.85, r.z - 0.15],
      [r.x - 0.15, r.z + r.d - 0.85],
      [r.x + r.w - 0.85, r.z + r.d - 0.85],
    ] as const) {
      box('limestone', cx, cz, 1.0, 1.0, y, SUITE_H);
      box('bronzeDark', cx - 0.02, cz - 0.02, 1.04, 1.04, y + 0.06, 0.09);
    }
  };

  for (let f = 0; f < RES_FLOORS; f += 1) {
    const y = Y3 + f * SUITE_H;
    stoneWing(westWing, y, f);
    stoneWing(eastWing, y, f + 1);
    stoneWing(gardenWing, y, f + 2);
    // Central atrium suites: bronze-framed glass, the building's lantern.
    box('bronze', centre.x, centre.z, centre.w, centre.d, y, 0.55);
    rectBox('residenceGlass', centre, y + 0.55, SUITE_H - 0.55, 0.3);
    box('bronzeDark', centre.x - 0.06, centre.z - 0.06, centre.w + 0.12, centre.d + 0.12, y + SUITE_H - 0.22, 0.22);
    if (!low) {
      for (let x = centre.x; x <= centre.x + centre.w + 0.01; x += 4.67) {
        box('bronze', x - 0.12, centre.z - 0.3, 0.24, 0.3, y, SUITE_H);
        box('bronze', x - 0.12, centre.z + centre.d, 0.24, 0.3, y, SUITE_H);
      }
    }
    // The gallery bridges, with a bronze mullion rhythm so they read as glazed
    // galleries rather than plain glass slots.
    for (const b of bridges) {
      rectBox('bridgeGlass', b, y + 0.45, SUITE_H - 0.45);
      box('bronze', b.x, b.z - 0.2, b.w, b.d + 0.4, y, 0.45);
      box('bronzeDark', b.x, b.z - 0.22, b.w, 0.06, y + SUITE_H - 0.2, 0.2);
      if (!low) {
        for (let x = b.x + 2; x < b.x + b.w - 0.5; x += 2) {
          box('bronze', x - 0.05, b.z - 0.24, 0.1, 0.1, y + 0.45, SUITE_H - 0.65);
        }
      }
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
    // A bronze crown band and a lit reveal under the floating roof deck.
    box('bronzeDark', r.x - 0.42, r.z - 0.42, r.w + 0.84, r.d + 0.84, Y9 - 0.62, 0.62);
    box('lightLine', r.x - 0.46, r.z - 0.46, r.w + 0.92, 0.06, Y9 - 0.7, 0.06);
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
  // Rooftop crown: a bronze corner lantern at each corner, and low stone
  // planters along the promenade ring, so the roof edge reads as a designed
  // sky garden rather than an empty parapet.
  for (const p of roofPlates) {
    for (const [cx, cz] of [
      [p.x + 2.2, p.z + 2.2],
      [p.x + p.w - 2.2, p.z + 2.2],
      [p.x + 2.2, p.z + p.d - 2.2],
      [p.x + p.w - 2.2, p.z + p.d - 2.2],
    ] as const) {
      box('bronzeDark', cx - 0.7, cz - 0.7, 1.4, 1.4, deckTop, 0.35);
      box('lightLine', cx - 0.55, cz - 0.55, 1.1, 1.1, deckTop + 2.1, 0.1);
      for (const side of [-1, 1]) {
        box('bronzeDark', cx + side * 0.62 - 0.04, cz - 0.62, 0.08, 1.24, deckTop, 2.1);
        box('bronzeDark', cx - 0.62, cz + side * 0.62 - 0.04, 1.24, 0.08, deckTop, 2.1);
      }
    }
    if (low) continue;
    for (let x = p.x + 9; x < p.x + p.w - 4; x += 18) {
      for (const z of [p.z + 1.5, p.z + p.d - 3.3]) {
        // Keep the planter run clear of the pool and the arrival court.
        const nearPool = x + 2.4 > pool.x - 1 && x < pool.x + pool.w + 1 && z > pool.z - 2 && z < pool.z + pool.d + 2;
        if (nearPool) continue;
        box('granite', x, z, 2.6, 1.2, deckTop, 0.55);
        box('green', x + 0.18, z + 0.16, 2.24, 0.88, deckTop + 0.55, 0.5);
      }
    }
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
  for (const c of colonnade) {
    column('bronze', c.x, c.z, Y3, Y9 - Y3, 0.44, 12);
    column('granite', c.x, c.z, Y3, 0.5, 0.62, 12);
    column('bronzeDark', c.x, c.z, Y9 - 0.55, 0.55, 0.56, 12);
  }
  // Tie the free colonnade with a bronze edge beam at roof level, so the
  // columns read as an exoskeleton carrying the floating deck and not as
  // loose poles in the sky court.
  for (const p of roofPlates) {
    box('bronzeDark', p.x + 1.2, p.z + 1.35, p.w - 2.4, 0.42, Y9 - 0.95, 0.5);
    box('bronzeDark', p.x + 1.2, p.z + p.d - 1.77, p.w - 2.4, 0.42, Y9 - 0.95, 0.5);
    box('bronzeDark', p.x + 1.35, p.z + 1.2, 0.42, p.d - 2.4, Y9 - 0.95, 0.5);
    box('bronzeDark', p.x + p.w - 1.77, p.z + 1.2, 0.42, p.d - 2.4, Y9 - 0.95, 0.5);
  }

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
