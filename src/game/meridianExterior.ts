import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BUILDING_NAME,
  LEVEL_ENTERTAINMENT,
  LEVEL_LOBBY,
  LEVEL_RESIDENTIAL_FIRST,
  LEVEL_RESIDENTIAL_LAST,
  LEVEL_ROOFTOP,
  levelByNumber,
  levelPlates,
  levelSpaces,
} from '../../shared/resort-architecture.mjs';
import { MERIDIAN_SITE, buildingRectToWorld, buildingToWorld, CITY_SLOPE } from '../../shared/meridian-parcel.mjs';

/**
 * The Meridian — city exterior, generated from the plan.
 *
 * Approved massing (plan.md §11.0): the Lower Level, L3–L9 and the Roof are a
 * 124 × 124 m square; only L1 and L2 are plus-shaped inside the same box. The
 * tower therefore rises as one square volume from the plus podium, and the
 * four corners of the square overhang the podium as covered shade.
 *
 * Every dimension is read from shared/resort-architecture.mjs: the L1 and L2
 * plates make the podium, the 124 × 124 plate makes the tower and the roof,
 * and the storey heights come from the level stack. The geometry is built in
 * plan coordinates inside one group placed on the approved parcel and turned
 * half a revolution, so the arrival porch (+Z in plan) faces north onto the
 * forecourt.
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
    ctx.font = `600 ${Math.round(height * 0.4)}px Fraunces, Georgia, serif`;
    ctx.fillText(label, width / 2, height / 2 + Math.round(height * 0.07));
    ctx.fillStyle = '#e7c98f';
    ctx.font = `500 ${Math.round(height * 0.145)}px "Plus Jakarta Sans", Helvetica, Arial, sans-serif`;
    ctx.fillText(sub, width / 2, height - Math.round(height * 0.155));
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
  | 'lobbyGlow'
  | 'soffit'
  | 'lightLine';

/** Convert a non-indexed geometry so it can merge with the box geometries. */
function toIndexed(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geometry.index) return geometry;
  const nonIndexed = geometry;
  const index: number[] = [];
  const position = nonIndexed.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) index.push(i);
  nonIndexed.setIndex(index);
  return nonIndexed;
}

export function buildMeridianExterior(options: MeridianExteriorOptions): MeridianExterior {
  const low = options.quality === 'low';
  const group = new THREE.Group();
  group.name = 'meridian-exterior';
  group.position.set(MERIDIAN_SITE.center.x, PAVEMENT, MERIDIAN_SITE.center.z);
  group.rotation.y = MERIDIAN_SITE.rotationY;

  const std = (params: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(params);
  const MAT: Record<MatKey, THREE.MeshStandardMaterial> = {
    limestone: std({ color: 0xe9dfcc, roughness: 0.74, metalness: 0.02 }),
    limestoneWarm: std({ color: 0xcbb08a, roughness: 0.8, metalness: 0.02 }),
    stoneDark: std({ color: 0x8f7a5c, roughness: 0.72, metalness: 0.08 }),
    granite: std({ color: 0x5f564c, roughness: 0.62, metalness: 0.08 }),
    bronzeDark: std({ color: 0x3f3122, roughness: 0.4, metalness: 0.66 }),
    lobbyGlass: std({
      color: 0x1d2f3b,
      roughness: 0.07,
      metalness: 0.6,
      emissive: 0xffc98e,
      emissiveIntensity: 0.3,
    }),
    residenceGlass: std({
      color: 0x15202a,
      roughness: 0.07,
      metalness: 0.7,
      emissive: 0xffc487,
      emissiveIntensity: 0.16,
    }),
    bridgeGlass: std({
      color: 0x93b6c8,
      roughness: 0.05,
      metalness: 0.4,
      transparent: true,
      opacity: 0.5,
      emissive: 0xffe2b8,
      emissiveIntensity: 0.22,
    }),
    amber: std({ color: 0xf2b866, roughness: 0.35, emissive: 0xff9a3c, emissiveIntensity: 0.5 }),
    bronze: std({ color: 0x7a5a36, roughness: 0.32, metalness: 0.8 }),
    deck: std({ color: 0xc7a57b, roughness: 0.82 }),
    roofCanvas: std({ color: 0xf4efe4, roughness: 0.86 }),
    green: std({ color: 0x5f7f47, roughness: 0.92 }),
    trunk: std({ color: 0x5b4632, roughness: 0.9 }),
    water: std({ color: 0x2aa6c9, roughness: 0.06, metalness: 0.25, emissive: 0x0f6e8c, emissiveIntensity: 0.35 }),
    poolTile: std({ color: 0x1f5f73, roughness: 0.5 }),
    rail: std({ color: 0xbfd8e2, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.4 }),
    accentPink: std({ color: 0xff7eb6, emissive: 0xff5fa2, emissiveIntensity: 0.9, roughness: 0.4 }),
    accentBlue: std({ color: 0x6fc3ff, emissive: 0x4aa8ff, emissiveIntensity: 0.9, roughness: 0.4 }),
    // The lit interior seen through the entrance glass, and the warm soffit
    // that closes the underside of the tower overhang.
    lobbyGlow: std({ color: 0xffe3b8, emissive: 0xffb877, emissiveIntensity: 0.85, roughness: 0.62 }),
    soffit: std({ color: 0xe7d9c2, emissive: 0xffcf9a, emissiveIntensity: 0.38, roughness: 0.72 }),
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

  /* ── The 124 × 124 plan box ─────────────────────────────────────────────── */

  const l1Plates = levelPlates(levelByNumber(LEVEL_LOBBY)) as Rect[];
  const l2Plates = levelPlates(levelByNumber(LEVEL_ENTERTAINMENT)) as Rect[];
  const towerPlate = (levelPlates(levelByNumber(LEVEL_RESIDENTIAL_FIRST)) as Rect[])[0] ?? {
    x: -62,
    z: -62,
    w: 124,
    d: 124,
  };
  const roofLevel = levelByNumber(LEVEL_ROOFTOP);
  const roofPlates = levelPlates(roofLevel) as Rect[];
  const roofSpaces = levelSpaces(roofLevel) as { id: string; kind: string; rect: Rect }[];
  const roofPlate = roofPlates[0] ?? towerPlate;
  const spaceRect = (id: string, fallback: Rect): Rect =>
    (roofSpaces.find((s) => s.id === id)?.rect as Rect | undefined) ?? fallback;

  const atrium = (levelSpaces(levelByNumber(LEVEL_LOBBY)) as { id: string; rect: Rect }[]).find(
    (s) => s.id === 'grand-atrium'
  )?.rect ?? { x: -18, z: -18, w: 36, d: 36 };
  const porch = (levelSpaces(levelByNumber(LEVEL_LOBBY)) as { id: string; rect: Rect }[]).find(
    (s) => s.id === 'arrival-porch'
  )?.rect ?? { x: -6, z: 57, w: 12, d: 5 };

  /* ── Level 1: the plus podium, glazed with stone piers ──────────────────── */

  const capH = 0.6;
  const RECESS_HALF = 2.3;
  const RECESS_DEPTH = 4.5;
  const isHall = (p: Rect) => p.x < 0 && p.x + p.w > 0 && p.z + p.d >= 54 - 0.01;

  for (const p of l1Plates) {
    if (isHall(p)) {
      // The arrival hall keeps a real doorway recess open behind the city portal.
      box('lobbyGlass', p.x + 0.5, p.z + 0.5, -RECESS_HALF - (p.x + 0.5), p.d - 1, Y1, Y2 - capH);
      box('lobbyGlass', RECESS_HALF, p.z + 0.5, p.x + p.w - 0.5 - RECESS_HALF, p.d - 1, Y1, Y2 - capH);
      box('lobbyGlass', -RECESS_HALF, p.z + 0.5, RECESS_HALF * 2, p.d - 0.5 - RECESS_DEPTH, Y1, Y2 - capH);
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
    if (!low) {
      const pier = 0.9;
      for (let x = p.x; x <= p.x + p.w + 0.01; x += GRID) {
        const px = Math.min(x, p.x + p.w - pier);
        box('limestone', px, p.z, pier, pier, Y1, Y2 - capH);
        box('limestone', px, p.z + p.d - pier, pier, pier, Y1, Y2 - capH);
      }
      for (let z = p.z; z <= p.z + p.d + 0.01; z += GRID) {
        const pz = Math.min(z, p.z + p.d - pier);
        box('limestone', p.x, pz, pier, pier, Y1, Y2 - capH);
        box('limestone', p.x + p.w - pier, pz, pier, pier, Y1, Y2 - capH);
      }
    }
  }

  // A dark granite plinth and a bronze shadow line ground the whole podium.
  for (const p of l1Plates) {
    box('granite', p.x - 0.12, p.z - 0.12, p.w + 0.24, 0.24, Y1, 0.55);
    box('bronzeDark', p.x - 0.18, p.z - 0.18, p.w + 0.36, 0.36, Y1 + 0.55, 0.12);
  }

  /* ── Main entrance: recessed portal, two canopies, signage ──────────────── */

  const hall = l1Plates.reduce((best, p) => (p.z + p.d > best.z + best.d ? p : best), l1Plates[0]);
  const front = hall.z + hall.d;
  const canopyW = porch.w + 20;
  const canopyD = 8;
  const canopyX = porch.x - 10;
  const canopyZ = front;

  /* ── Ground-floor presentation either side of the doors ─────────────────── */
  // Stone piers every 9 m, recessed display bays with warm lit interiors and a
  // continuous bronze fascia. The central 20 m stays clear for the porch.
  // Visual only: the collision rectangles below are not changed.
  const bayClear = 10.5;
  for (let x = hall.x + 1.2; x < hall.x + hall.w - 1.2; x += 9) {
    const pierX = Math.min(x, hall.x + hall.w - 2.1);
    box('limestone', pierX, front - 1.05, 0.9, 0.85, Y1, Y2 - capH);
    box('bronzeDark', pierX - 0.04, front - 1.1, 0.98, 0.14, Y1 + 4.2, 0.22);
  }
  for (let x = hall.x + 10.2; x < hall.x + hall.w - 7.5; x += 9) {
    const cx = x + 3.1;
    if (Math.abs(cx) < bayClear) continue;
    // Dark frame, recessed glass, a lit display and a bronze fascia.
    box('bronzeDark', x - 0.1, front - 1.18, 6.2, 0.34, Y1 + 0.35, 4.05);
    box('lobbyGlass', x + 0.15, front - 1.14, 5.9, 0.18, Y1 + 0.45, 3.3);
    box('lobbyGlow', x + 0.55, front - 1.1, 2.2, 0.05, Y1 + 0.8, 2.3);
    box('bronzeDark', x + 3.05, front - 1.16, 0.14, 0.3, Y1 + 0.45, 3.3);
    box('lightLine', x + 0.3, front - 1.08, 5.6, 0.06, Y1 + 3.88, 0.06);
    box('bronze', x - 0.16, front - 1.12, 6.5, 0.26, Y1 + 4.22, 0.22);
  }
  box('bronzeDark', hall.x + 0.6, front - 1.22, hall.w - 1.2, 0.4, Y1 + 4.0, 0.34);
  box('lightLine', hall.x + 0.8, front - 1.24, hall.w - 1.6, 0.05, Y1 + 3.97, 0.05);

  // Bronze portal frame around the doors.
  for (const side of [-1, 1]) {
    box('bronzeDark', side * 3.4 - 0.35, front - 0.6, 0.7, 1.2, Y1, 5.2);
    box('bronze', side * 3.4 - 0.4, front - 0.65, 0.8, 1.3, Y1 + 5.2, 0.18);
  }
  box('bronzeDark', -3.75, front - 0.6, 7.5, 1.2, Y1 + 5.2, 0.8);
  box('lightLine', -3.3, front - 0.55, 6.6, 0.1, Y1 + 5.15, 0.08);

  // Inside the recess: a lit lobby wall, a soffit with a light slot and two
  // bronze-framed glass doors. The recess itself and the city portal stay open.
  box('lobbyGlow', -2.0, front - 4.3, 4.0, 0.08, Y1 + 0.15, 3.0);
  box('soffit', -2.15, front - 4.25, 4.3, 3.25, 3.35, 0.1);
  box('lightLine', -1.9, front - 3.9, 3.8, 0.06, 3.32, 0.05);
  box('bronzeDark', -2.35, front - 4.35, 4.7, 0.14, Y1 + 3.15, 0.26);
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -1.68 : 0.06;
    // Two leaves: bronze stiles and rails with a full-height glass centre.
    box('bronzeDark', x0, front - 1.06, 0.1, 0.12, Y1 + 0.02, 3.05);
    box('bronzeDark', x0 + 1.52, front - 1.06, 0.1, 0.12, Y1 + 0.02, 3.05);
    box('bronzeDark', x0, front - 1.06, 1.62, 0.12, Y1 + 3.0, 0.07);
    box('bronzeDark', x0, front - 1.06, 1.62, 0.12, Y1 + 0.02, 0.16);
    box('bridgeGlass', x0 + 0.1, front - 1.11, 1.42, 0.06, Y1 + 0.18, 2.8);
    box('bronze', side < 0 ? -0.18 : 0.08, front - 1.13, 0.08, 0.08, Y1 + 0.9, 1.1);
  }
  // Threshold: granite sill, a contrasting stone band and a bronze inlay that
  // leads from the plaza to the doors.
  box('granite', -9.2, front - 0.1, 18.4, 1.1, Y1 + 0.01, 0.04);
  box('limestoneWarm', -9.2, front + 1.0, 18.4, 0.3, Y1 + 0.02, 0.03);
  box('limestone', -9.2, front + 2.0, 18.4, 0.16, Y1 + 0.02, 0.03);
  box('bronze', -1.8, front - 0.1, 3.6, 4.4, Y1 + 0.02, 0.02);
  // Two low planters flank the doors, with uplights on the canopy columns.
  for (const side of [-1, 1]) {
    const px = side * 5.6;
    box('granite', px - 1.1, front + 1.2, 2.2, 1.2, Y1 + 0.04, 0.62);
    box('green', px - 0.95, front + 1.35, 1.9, 0.9, Y1 + 0.66, 0.5);
    box('lightLine', px - 0.75, front + 1.25, 1.5, 0.06, Y1 + 1.1, 0.05);
  }

  // The long porch roof, its lit soffit and the pink-to-blue leading edge.
  box('bronze', canopyX, canopyZ, canopyW, canopyD, 7.0, 0.7);
  box('roofCanvas', canopyX + 0.2, canopyZ, canopyW - 0.4, canopyD - 0.2, 7.7, 0.22);
  box('accentPink', canopyX, canopyZ + canopyD - 0.1, canopyW / 2, 0.18, 7.15, 0.3);
  box('accentBlue', canopyX + canopyW / 2, canopyZ + canopyD - 0.1, canopyW / 2, 0.18, 7.15, 0.3);
  // A deep bronze fascia on the leading edge. The 0.7 m slab read as a thin
  // floating plate from the plaza; a 1.15 m beam gives the roof an edge and
  // shades the soffit without hiding the sign above it.
  box('bronze', canopyX - 0.15, canopyZ + canopyD - 0.35, canopyW + 0.3, 0.7, 6.45, 0.95);
  box('bronzeDark', canopyX - 0.2, canopyZ + canopyD - 0.32, canopyW + 0.4, 0.24, 6.28, 0.18);
  box('lightLine', canopyX + 0.6, canopyZ + canopyD - 0.3, canopyW - 1.2, 0.06, 6.3, 0.05);
  // Paving apron and threshold bands tie the canopy to the plaza instead of
  // leaving it perched on a line.
  box('limestoneWarm', canopyX - 1.2, canopyZ + canopyD + 0.2, canopyW + 2.4, 7.2, Y1 + 0.012, 0.035);
  box('limestone', canopyX - 1.2, canopyZ + canopyD + 7.4, canopyW + 2.4, 0.35, Y1 + 0.014, 0.03);
  box('bronzeDark', canopyX - 1.2, canopyZ + canopyD + 7.8, canopyW + 2.4, 0.12, Y1 + 0.016, 0.02);
  // A real lit soffit under the canopy: the panel sits below the dark trim,
  // with recessed downlights, so the underside never reads as a black slab.
  box('bronzeDark', canopyX - 0.15, canopyZ - 0.15, canopyW + 0.3, canopyD + 0.3, 6.94, 0.1);
  box('soffit', canopyX + 0.5, canopyZ + 0.5, canopyW - 1.0, canopyD - 1.0, 6.9, 0.05);
  box('bronzeDark', canopyX + 0.35, canopyZ + 0.35, canopyW - 0.7, 0.09, 6.86, 0.06);
  box('bronzeDark', canopyX + 0.35, canopyZ + canopyD - 0.44, canopyW - 0.7, 0.09, 6.86, 0.06);
  for (let i = 1; i < 9; i += 1) {
    const lx = canopyX + 1.2 + ((canopyW - 2.4) * i) / 9;
    box('lightLine', lx - 0.35, canopyZ + 2.0, 0.7, 0.7, 6.855, 0.04);
    box('lightLine', lx - 0.35, canopyZ + canopyD - 2.7, 0.7, 0.7, 6.855, 0.04);
  }
  box('bronzeDark', canopyX, canopyZ + canopyD, canopyW, 0.22, 6.4, 0.6);

  // A second, lower entry canopy gives the arrival two layers.
  box('bronzeDark', -8.5, front - 0.4, 17, 3.2, 4.35, 0.42);
  box('lightLine', -8.0, front - 0.1, 16, 2.6, 4.3, 0.05);
  box('bronze', -8.6, front + 2.5, 17.2, 0.22, 4.2, 0.55);

  // Porch columns with stone collars and bronze capitals.
  for (const cx of [-canopyW / 2 + 2, -6.5, -3.2, 3.2, 6.5, canopyW / 2 - 2]) {
    column('bronze', cx, canopyZ + canopyD - 1.2, Y1, 7.0, 0.32, 12);
    column('granite', cx, canopyZ + canopyD - 1.2, Y1, 0.62, 0.44, 12);
    column('bronzeDark', cx, canopyZ + canopyD - 1.2, 6.55, 0.5, 0.42, 12);
    const w = buildingToWorld(cx, canopyZ + canopyD - 1.2);
    obstacles.push({ type: 'circle', x: w.x, z: w.z, r: 0.45 });
  }

  // Tie rods from the canopy edge back to the podium.
  if (!low) {
    const rise = 2.3;
    const run = canopyD - 0.8;
    for (const side of [-1, 1]) {
      const rod = new THREE.CylinderGeometry(0.05, 0.05, Math.hypot(rise, run), 8);
      rod.rotateX(Math.atan2(run, rise));
      rod.translate(side * (canopyW / 2 - 1.2), 6.95 + rise / 2, canopyZ + 0.5 + run / 2);
      push('bronze', rod);
    }
    for (let i = 1; i < 8; i += 1) {
      const x = canopyX + (canopyW / 8) * i;
      box('bronzeDark', x - 0.06, canopyZ + 0.8, 0.12, canopyD - 1.4, 6.9, 0.06);
    }
  }

  // Flanking planters and trees.
  for (const side of [-1, 1]) {
    const px = side * (canopyW / 2 + 3.2);
    box('granite', px - 1.6, front + 1.4, 3.2, 1.8, Y1, 0.85);
    box('green', px - 1.35, front + 1.65, 2.7, 1.3, Y1 + 0.85, 0.75);
    column('trunk', px, front + 2.3, Y1 + 1.6, 1.5, 0.12, 6);
    const crown = new THREE.IcosahedronGeometry(1.1, 0);
    crown.translate(px, Y1 + 3.4, front + 2.3);
    push('green', toIndexed(crown));
  }

  // The building sign: a wide, centred band over the porch, plus a low strip
  // on the canopy fascia that reads from across the plaza.
  {
    const texture = signTexture(BUILDING_NAME.toUpperCase(), 'GRAND ATRIUM · LIFESTYLE · RESIDENCES', 1600, 220);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 1.25),
      new THREE.MeshStandardMaterial({
        map: texture,
        emissive: 0xffffff,
        emissiveMap: texture,
        emissiveIntensity: 0.85,
        roughness: 0.45,
      })
    );
    box('bronzeDark', -12.5, front + 0.02, 25.0, 0.14, Y1 + 7.78, 1.5);
    box('lightLine', -12.0, front + 0.05, 24.0, 0.04, Y1 + 7.72, 0.05);
    sign.scale.setScalar(1.22);
    sign.position.set(0, 8.34, front + 0.2);
    group.add(sign);

    // One sign only: the canopy already carries the name on its leading edge,
    // and a second plane above it read as a doubled, clipped label.
  }

  /* ── Level 2: the plus podium band with a warm ribbon ───────────────────── */

  for (const p of l2Plates) {
    rectBox('limestoneWarm', p, Y2, Y3 - Y2, 0.3);
    rectBox('granite', p, Y2, 0.5, 0.24);
    box('bronzeDark', p.x - 0.2, p.z - 0.2, p.w + 0.4, p.d + 0.4, Y3 - 1.05, 0.72);
    box('limestoneWarm', p.x - 0.32, p.z - 0.32, p.w + 0.64, p.d + 0.64, Y3 - 0.36, 0.36);
    box('lightLine', p.x - 0.22, p.z - 0.22, p.w + 0.44, 0.05, Y3 - 1.12, 0.06);
    // The warm L2 ribbon: a lit amber band between two dark reveals. The old
    // pair put the amber fully inside a solid dark box, so the band read as a
    // black stripe from the plaza.
    box('amber', p.x + 0.1, p.z + 0.1, p.w - 0.2, p.d - 0.2, Y2 + 2.4, 2.4);
    box('bronzeDark', p.x + 0.04, p.z + 0.04, p.w - 0.08, p.d - 0.08, Y2 + 2.25, 0.15);
    box('bronzeDark', p.x + 0.04, p.z + 0.04, p.w - 0.08, p.d - 0.08, Y2 + 4.8, 0.15);
    if (!low) {
      const pier = 0.46;
      for (let x = p.x + 4.5; x < p.x + p.w - 1; x += 4.5) {
        box('limestoneWarm', x - pier / 2, p.z + 0.1, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
        box('limestoneWarm', x - pier / 2, p.z + p.d - 0.56, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
      }
      for (let z = p.z + 4.5; z < p.z + p.d - 1; z += 4.5) {
        box('limestoneWarm', p.x + 0.1, z - pier / 2, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
        box('limestoneWarm', p.x + p.w - 0.56, z - pier / 2, pier, pier, Y2 + 0.5, Y3 - Y2 - 1.45);
      }
    }
    occlude(p, Y2, Y3);
  }

  // Planted terraces on the L1 roof where the L2 plus steps back.
  const coveredByL2 = (x: number, z: number) =>
    l2Plates.some((p) => x > p.x && x < p.x + p.w && z > p.z && z < p.z + p.d);
  for (const p of l1Plates) {
    if (coveredByL2(p.x + p.w / 2, p.z + p.d / 2)) continue;
    box('granite', p.x + 1.2, p.z + 1.2, p.w - 2.4, 2.1, Y2, 0.7);
    box('green', p.x + 1.5, p.z + 1.5, p.w - 3, 1.6, Y2 + 0.7, 0.75);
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

  /* ── Levels 3–9: the 124 × 124 square tower ─────────────────────────────── */

  const T = towerPlate;
  const towerH = Y9 - Y3;
  const faceInset = 0.0;

  // The tower's stone body, set back 0.3 m from the plan line so the facade
  // layers sit proud of it.
  rectBox('limestone', T, Y3, towerH, 0.3);
  occlude(T, Y3, Y9);
  // The tower starts 21.6 m up, so it adds no ground collision: the four
  // corners under the overhang stay walkable as the plan's covered shade.

  // Base plinth and crown band.
  box('granite', T.x - 0.1, T.z - 0.1, T.w + 0.2, T.d + 0.2, Y3, 0.9);
  box('bronzeDark', T.x - 0.35, T.z - 0.35, T.w + 0.7, T.d + 0.7, Y9 - 1.1, 1.1);
  box('lightLine', T.x - 0.4, T.z - 0.4, T.w + 0.8, 0.06, Y9 - 1.16, 0.06);

  // The tower overhangs the plus podium, so its underside is a real soffit:
  // a shadow gap at the edge, a warm plaster ceiling and recessed downlights.
  // This replaces the unlit black wedges above the podium corners.
  box('bronzeDark', T.x - 0.08, T.z - 0.08, T.w + 0.16, T.d + 0.16, Y3 - 0.2, 0.11);
  box('soffit', T.x + 0.7, T.z + 0.7, T.w - 1.4, T.d - 1.4, Y3 - 0.16, 0.08);
  for (let x = T.x + 4.5; x < T.x + T.w - 2; x += 6) {
    box('lightLine', x - 0.3, T.z + 1.5, 0.6, 0.6, Y3 - 0.2, 0.04);
    box('lightLine', x - 0.3, T.z + T.d - 2.1, 0.6, 0.6, Y3 - 0.2, 0.04);
  }
  for (let z = T.z + 4.5; z < T.z + T.d - 2; z += 6) {
    box('lightLine', T.x + 1.5, z - 0.3, 0.6, 0.6, Y3 - 0.2, 0.04);
    box('lightLine', T.x + T.w - 2.1, z - 0.3, 0.6, 0.6, Y3 - 0.2, 0.04);
  }

  // A projecting crown cornice and a lit parapet upstand finish the roofline.
  box('limestoneWarm', T.x - 0.55, T.z - 0.55, T.w + 1.1, 0.55, Y9 - 0.15, 0.55);
  box('limestoneWarm', T.x - 0.55, T.z + T.d, T.w + 1.1, 0.55, Y9 - 0.15, 0.55);
  box('limestoneWarm', T.x - 0.55, T.z, 0.55, T.d, Y9 - 0.15, 0.55);
  box('limestoneWarm', T.x + T.w, T.z, 0.55, T.d, Y9 - 0.15, 0.55);
  box('bronzeDark', T.x - 0.62, T.z - 0.62, T.w + 1.24, 0.12, Y9 + 0.4, 0.12);
  box('bronzeDark', T.x - 0.62, T.z + T.d + 0.5, T.w + 1.24, 0.12, Y9 + 0.4, 0.12);
  box('bronzeDark', T.x - 0.62, T.z, 0.12, T.d, Y9 + 0.4, 0.12);
  box('bronzeDark', T.x + T.w + 0.5, T.z, 0.12, T.d, Y9 + 0.4, 0.12);
  box('lightLine', T.x - 0.4, T.z - 0.4, T.w + 0.8, 0.05, Y9 - 0.22, 0.05);

  // Corner piers: a strong vertical edge on all four corners.
  const corner = 2.4;
  for (const [cx, cz] of [
    [T.x, T.z],
    [T.x + T.w - corner, T.z],
    [T.x, T.z + T.d - corner],
    [T.x + T.w - corner, T.z + T.d - corner],
  ] as const) {
    box('limestoneWarm', cx, cz, corner, corner, Y3, towerH);
    box('bronzeDark', cx + 0.1, cz + 0.1, corner - 0.2, corner - 0.2, Y3 + 0.9, 0.18);
  }

  // Vertical stone fins on the 9 m grid, on all four faces.
  if (!low) {
    for (let x = T.x + GRID; x < T.x + T.w - 1; x += GRID) {
      if (x < T.x + corner + 1 || x > T.x + T.w - corner - 1) continue;
      box('limestoneWarm', x - 0.25, T.z - 0.55, 0.5, 0.55, Y3 + 0.9, towerH - 2.0);
      box('limestoneWarm', x - 0.25, T.z + T.d, 0.5, 0.55, Y3 + 0.9, towerH - 2.0);
      box('bronze', x - 0.03, T.z - 0.62, 0.06, 0.08, Y3 + 0.9, towerH - 2.0);
      box('bronze', x - 0.03, T.z + T.d + 0.54, 0.06, 0.08, Y3 + 0.9, towerH - 2.0);
    }
    for (let z = T.z + GRID; z < T.z + T.d - 1; z += GRID) {
      if (z < T.z + corner + 1 || z > T.z + T.d - corner - 1) continue;
      box('limestoneWarm', T.x - 0.55, z - 0.25, 0.55, 0.5, Y3 + 0.9, towerH - 2.0);
      box('limestoneWarm', T.x + T.w, z - 0.25, 0.55, 0.5, Y3 + 0.9, towerH - 2.0);
      box('bronze', T.x - 0.62, z - 0.03, 0.08, 0.06, Y3 + 0.9, towerH - 2.0);
      box('bronze', T.x + T.w + 0.54, z - 0.03, 0.08, 0.06, Y3 + 0.9, towerH - 2.0);
    }
  }

  // A bronze feature fin every third bay breaks the 9 m stone rhythm and
  // gives each face a vertical accent without changing the massing.
  if (!low) {
    for (let x = T.x + 13.5; x < T.x + T.w - 4; x += 27) {
      box('bronze', x - 0.35, T.z - 1.0, 0.7, 1.0, Y3 + 0.9, towerH - 2.0);
      box('bronze', x - 0.35, T.z + T.d, 0.7, 1.0, Y3 + 0.9, towerH - 2.0);
    }
    for (let z = T.z + 13.5; z < T.z + T.d - 4; z += 27) {
      box('bronze', T.x - 1.0, z - 0.35, 1.0, 0.7, Y3 + 0.9, towerH - 2.0);
      box('bronze', T.x + T.w, z - 0.35, 1.0, 0.7, Y3 + 0.9, towerH - 2.0);
    }
  }

  // Seven residential floors: stone spandrel, recessed ribbon window, bronze
  // mullions and a floor band. The window is inset 0.35 m, so the facade has
  // real depth and a shadow line at every floor.
  const spandrel = 1.15;
  const windowH = SUITE_H - spandrel - 0.35;
  for (let f = 0; f < RES_FLOORS; f += 1) {
    const y = Y3 + f * SUITE_H;
    // Spandrel band.
    box('limestone', T.x + 0.3, T.z - 0.35, T.w - 0.6, 0.35, y, spandrel);
    box('limestone', T.x + 0.3, T.z + T.d, T.w - 0.6, 0.35, y, spandrel);
    box('limestone', T.x - 0.35, T.z + 0.3, 0.35, T.d - 0.6, y, spandrel);
    box('limestone', T.x + T.w, T.z + 0.3, 0.35, T.d - 0.6, y, spandrel);
    // Recessed glass.
    box('residenceGlass', T.x + 0.3, T.z + 0.02, T.w - 0.6, 0.06, y + spandrel, windowH);
    box('residenceGlass', T.x + 0.3, T.z + T.d - 0.08, T.w - 0.6, 0.06, y + spandrel, windowH);
    box('residenceGlass', T.x + 0.02, T.z + 0.3, 0.06, T.d - 0.6, y + spandrel, windowH);
    box('residenceGlass', T.x + T.w - 0.08, T.z + 0.3, 0.06, T.d - 0.6, y + spandrel, windowH);
    // Mullions every 3 m.
    if (!low) {
      for (let x = T.x + 3; x < T.x + T.w - 1; x += 3) {
        box('bronze', x - 0.06, T.z - 0.02, 0.12, 0.1, y + spandrel, windowH);
        box('bronze', x - 0.06, T.z + T.d - 0.08, 0.12, 0.1, y + spandrel, windowH);
      }
      for (let z = T.z + 3; z < T.z + T.d - 1; z += 3) {
        box('bronze', T.x - 0.02, z - 0.06, 0.1, 0.12, y + spandrel, windowH);
        box('bronze', T.x + T.w - 0.08, z - 0.06, 0.1, 0.12, y + spandrel, windowH);
      }
    }
    // A mid-height transom gives every window a second line, so the ribbon is
    // not one flat sheet of glass.
    box('bronze', T.x + 0.3, T.z - 0.03, T.w - 0.6, 0.06, y + spandrel + windowH * 0.58, 0.06);
    box('bronze', T.x + 0.3, T.z + T.d - 0.03, T.w - 0.6, 0.06, y + spandrel + windowH * 0.58, 0.06);
    box('bronze', T.x - 0.03, T.z + 0.3, 0.06, T.d - 0.6, y + spandrel + windowH * 0.58, 0.06);
    box('bronze', T.x + T.w - 0.03, T.z + 0.3, 0.06, T.d - 0.6, y + spandrel + windowH * 0.58, 0.06);
    // Bronze floor band and a warm cove line under it.
    box('bronzeDark', T.x - 0.12, T.z - 0.12, T.w + 0.24, 0.24, y + SUITE_H - 0.22, 0.22);
    box('lightLine', T.x - 0.16, T.z - 0.16, T.w + 0.32, 0.05, y + SUITE_H - 0.28, 0.05);
  }

  // The atrium lantern: a glazed crown over the triple-height atrium, carried
  // above the roof so it reads from the city.
  const lanternH = 5.0;
  box('bronze', atrium.x, atrium.z, atrium.w, atrium.d, YTOP, 0.45);
  box('bridgeGlass', atrium.x + 1, atrium.z + 1, atrium.w - 2, atrium.d - 2, YTOP + 0.45, lanternH - 0.9);
  box('bronze', atrium.x + 0.7, atrium.z + 0.7, atrium.w - 1.4, atrium.d - 1.4, YTOP + lanternH - 0.45, 0.45);
  if (!low) {
    for (let x = atrium.x + 3; x < atrium.x + atrium.w - 1; x += 3) {
      box('bronze', x - 0.07, atrium.z + 0.9, 0.14, 0.18, YTOP + 0.45, lanternH - 0.9);
      box('bronze', x - 0.07, atrium.z + atrium.d - 1.08, 0.14, 0.18, YTOP + 0.45, lanternH - 0.9);
    }
    for (let z = atrium.z + 3; z < atrium.z + atrium.d - 1; z += 3) {
      box('bronze', atrium.x + 0.9, z - 0.07, 0.18, 0.14, YTOP + 0.45, lanternH - 0.9);
      box('bronze', atrium.x + atrium.w - 1.08, z - 0.07, 0.18, 0.14, YTOP + 0.45, lanternH - 0.9);
    }
    box('lightLine', atrium.x + 1.2, atrium.z + 1.2, atrium.w - 2.4, 0.08, YTOP + lanternH - 0.5, 0.06);
  }

  /* ── Roof: the 124 × 124 deck, pool, bar and lounge ─────────────────────── */

  const pool = spaceRect('roof-pool', { x: -18, z: -6, w: 36, d: 20 });
  const barRect = spaceRect('roof-bar', { x: -10, z: -44, w: 20, d: 10 });
  const loungeRect = spaceRect('roof-social-lounge', { x: -44, z: -10, w: 28, d: 20 });
  const cabanaRect = spaceRect('roof-cabanas', { x: 10, z: 18, w: 34, d: 10 });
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
    // Glass balustrade and bronze fascia around the deck edge.
    box('rail', p.x, p.z, p.w, 0.08, deckTop, 1.1);
    box('rail', p.x, p.z + p.d - 0.08, p.w, 0.08, deckTop, 1.1);
    box('rail', p.x, p.z, 0.08, p.d, deckTop, 1.1);
    box('rail', p.x + p.w - 0.08, p.z, 0.08, p.d, deckTop, 1.1);
    box('bronze', p.x - 0.15, p.z - 0.15, p.w + 0.3, 0.15, Y9, deckT);
    box('bronze', p.x - 0.15, p.z + p.d, p.w + 0.3, 0.15, Y9, deckT);
    box('lightLine', p.x - 0.1, p.z + p.d + 0.15, p.w + 0.2, 0.04, Y9 + 0.05, 0.08);
    box('lightLine', p.x - 0.1, p.z - 0.19, p.w + 0.2, 0.04, Y9 + 0.05, 0.08);
    occlude(p, Y9, YTOP);
  }

  // Pool basin, water, coping and lane lines.
  box('poolTile', pool.x, pool.z, pool.w, pool.d, Y9 - 1.4, 0.2);
  for (const [w, d, x, z] of [
    [pool.w, 0.3, pool.x, pool.z],
    [pool.w, 0.3, pool.x, pool.z + pool.d - 0.3],
    [0.3, pool.d, pool.x, pool.z],
    [0.3, pool.d, pool.x + pool.w - 0.3, pool.z],
  ] as const) {
    box('poolTile', x, z, w, d, Y9 - 1.4, 1.4);
  }
  box('water', pool.x + 0.2, pool.z + 0.2, pool.w - 0.4, pool.d - 0.4, Y9 - 0.25, 0.08);
  for (const [w, d, x, z] of [
    [pool.w + 1.0, 0.5, pool.x - 0.5, pool.z - 0.5],
    [pool.w + 1.0, 0.5, pool.x - 0.5, pool.z + pool.d],
    [0.5, pool.d, pool.x - 0.5, pool.z],
    [0.5, pool.d, pool.x + pool.w, pool.z],
  ] as const) {
    box('limestone', x, z, w, d, Y9, 0.14);
  }

  // The bar, back-to-back with Bank A, with a canopy and a lit back bar.
  box('bronzeDark', barRect.x, barRect.z, barRect.w, barRect.d, deckTop, 0.1);
  box('limestoneWarm', barRect.x + 1, barRect.z + 1, barRect.w - 2, 0.9, deckTop, 1.0);
  box('bronze', barRect.x + 1, barRect.z + 1, barRect.w - 2, 0.12, deckTop + 1.0, 0.08);
  box('bronzeDark', barRect.x + 2, barRect.z + barRect.d - 1.2, barRect.w - 4, 0.6, deckTop, 2.4);
  box('amber', barRect.x + 2.2, barRect.z + barRect.d - 1.15, barRect.w - 4.4, 0.1, deckTop + 1.2, 0.9);
  for (const [px, pz] of [
    [barRect.x + 1, barRect.z + 1],
    [barRect.x + barRect.w - 1, barRect.z + 1],
    [barRect.x + 1, barRect.z + barRect.d - 1],
    [barRect.x + barRect.w - 1, barRect.z + barRect.d - 1],
  ] as const) {
    column('bronze', px, pz, deckTop, 3.2, 0.12, 8);
  }
  box('roofCanvas', barRect.x, barRect.z, barRect.w, barRect.d, deckTop + 3.2, 0.18);
  box('lightLine', barRect.x + 0.4, barRect.z + 0.4, barRect.w - 0.8, 0.06, deckTop + 3.14, 0.05);

  // The large lounge: a pergola, sofas and a fire table.
  box('deck', loungeRect.x, loungeRect.z, loungeRect.w, loungeRect.d, deckTop + 0.02, 0.04);
  for (const [px, pz] of [
    [loungeRect.x + 1, loungeRect.z + 1],
    [loungeRect.x + loungeRect.w - 1, loungeRect.z + 1],
    [loungeRect.x + 1, loungeRect.z + loungeRect.d - 1],
    [loungeRect.x + loungeRect.w - 1, loungeRect.z + loungeRect.d - 1],
  ] as const) {
    column('bronze', px, pz, deckTop, 3.0, 0.12, 8);
  }
  for (let x = loungeRect.x + 1; x < loungeRect.x + loungeRect.w - 1; x += 2.4) {
    box('bronze', x, loungeRect.z + 1, 0.1, loungeRect.d - 2, deckTop + 3.0, 0.1);
  }
  box('roofCanvas', loungeRect.x, loungeRect.z, loungeRect.w, loungeRect.d, deckTop + 3.1, 0.14);
  box('bronzeDark', loungeRect.x + 3, loungeRect.z + 3, loungeRect.w - 6, 0.5, deckTop, 0.5);
  box('amber', loungeRect.x + 3.4, loungeRect.z + 3.4, loungeRect.w - 6.8, 0.1, deckTop + 0.5, 0.08);
  for (const [sx, sz] of [
    [loungeRect.x + 2, loungeRect.z + 2],
    [loungeRect.x + loungeRect.w - 4, loungeRect.z + 2],
    [loungeRect.x + 2, loungeRect.z + loungeRect.d - 3],
    [loungeRect.x + loungeRect.w - 4, loungeRect.z + loungeRect.d - 3],
  ] as const) {
    box('limestoneWarm', sx, sz, 2.4, 0.9, deckTop, 0.45);
    box('roofCanvas', sx + 0.15, sz + 0.1, 2.1, 0.7, deckTop + 0.45, 0.16);
  }

  // Cabanas along the pool deck.
  for (let i = 0; i < 6; i += 1) {
    const x = cabanaRect.x + 1.5 + i * 5.4;
    const z = cabanaRect.z + cabanaRect.d / 2;
    box('roofCanvas', x, z - 1.7, 4.2, 3.4, deckTop + 2.5, 0.16);
    for (const [sx, sz] of [
      [x + 0.2, z - 1.5],
      [x + 3.8, z - 1.5],
      [x + 0.2, z + 1.5],
      [x + 3.8, z + 1.5],
    ] as const) {
      column('bronze', sx, sz, deckTop, 2.5, 0.08, 6);
    }
    box('limestoneWarm', x + 0.5, z - 0.9, 3.2, 1.8, deckTop, 0.42);
    box('roofCanvas', x + 0.6, z - 0.8, 3.0, 1.6, deckTop + 0.42, 0.16);
  }

  // Planters along the roof edge, clear of the pool and the arrival court.
  for (const [px, pz] of [
    [roofPlate.x + 3, roofPlate.z + 3],
    [roofPlate.x + roofPlate.w - 7, roofPlate.z + 3],
    [roofPlate.x + 3, roofPlate.z + roofPlate.d - 7],
    [roofPlate.x + roofPlate.w - 7, roofPlate.z + roofPlate.d - 7],
  ] as const) {
    box('granite', px, pz, 4, 4, deckTop, 0.8);
    box('green', px + 0.3, pz + 0.3, 3.4, 3.4, deckTop + 0.8, 0.9);
    column('trunk', px + 2, pz + 2, deckTop + 1.7, 1.6, 0.14, 6);
    const crown = new THREE.IcosahedronGeometry(1.3, 0);
    crown.translate(px + 2, deckTop + 3.7, pz + 2);
    push('green', toIndexed(crown));
  }

  /* ── Merge, materials and night lighting ────────────────────────────────── */

  const meshes: THREE.Mesh[] = [];
  for (const [key, list] of parts) {
    if (list.length === 0) continue;
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, MAT[key]);
    mesh.name = `meridian-exterior-${key}`;
    mesh.castShadow = key !== 'lightLine' && key !== 'accentPink' && key !== 'accentBlue';
    mesh.receiveShadow = true;
    group.add(mesh);
    meshes.push(mesh);
    for (const geometry of list) geometry.dispose();
  }

  const dayGlow: Partial<Record<MatKey, number>> = {
    lobbyGlass: 0.3,
    lobbyGlow: 0.85,
    soffit: 0.38,
    bridgeGlass: 0.22,
    residenceGlass: 0.16,
    amber: 0.5,
    lightLine: 0.9,
    accentPink: 0.9,
    accentBlue: 0.9,
    water: 0.35,
  };
  const nightGain: Partial<Record<MatKey, number>> = {
    residenceGlass: 1.5,
    lobbyGlass: 1.1,
    lobbyGlow: 1.3,
    soffit: 0.9,
    bridgeGlass: 1.4,
  };
  const setNightBoost = (boost: number) => {
    const b = Math.max(0, Math.min(1, boost));
    for (const key of Object.keys(dayGlow) as MatKey[]) {
      const material = MAT[key];
      const base = dayGlow[key] ?? 0;
      material.emissiveIntensity = base + b * (nightGain[key] ?? 0.7);
    }
    MAT.amber.emissiveIntensity = 0.5 + b * 1.2;
    MAT.lightLine.emissiveIntensity = 0.9 + b * 1.4;
  };

  return { group, obstacles, occluders, setNightBoost };
}
