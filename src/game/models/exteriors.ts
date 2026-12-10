import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat, type KitOptions } from './helpers';

/**
 * World Asset Pack sheet 09 (building exteriors): deep, solid storefront
 * modules rather than flat facade planes.
 *
 * Each front wall is a slab extruded from a shape with holes, so every
 * window and door sits in a real reveal. Glazing is dark tinted glass in
 * black frames, as on the sheet. Bodies are full boxes with a coping cap and
 * a plinth, so a module reads as a little building from any side.
 *
 * Origin: centre of the footprint at ground level, front facing +Z.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material) {
  return mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);
}
function bx(w: number, h: number, d: number, mat: THREE.Material) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat);
}
function at<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x: number, y: number, z: number) {
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

const mats = {
  glass: () => makeMat(0x46515b, { roughness: 0.18, metalness: 0.1 }),
  frame: () => makeMat(0x16171a, { roughness: 0.4, metalness: 0.35 }),
  handle: () => makeMat(0xc4c8ce, { roughness: 0.25, metalness: 0.85 }),
  dark: () => makeMat(0x55575b, { roughness: 0.8 }),
  darker: () => makeMat(0x3a3b3f, { roughness: 0.75 }),
  stone: () => makeMat(0x9b958d, { roughness: 0.85 }),
};

type Rect = [number, number, number, number]; // x0, y0, x1, y1

/** Front wall slab of thickness t with rectangular openings punched through. */
function frontWall(w: number, h: number, t: number, holes: Rect[], mat: THREE.Material, y0 = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, y0);
  shape.lineTo(w / 2, y0);
  shape.lineTo(w / 2, h);
  shape.lineTo(-w / 2, h);
  shape.closePath();
  for (const [x0, ya, x1, yb] of holes) {
    const hole = new THREE.Path();
    hole.moveTo(x0, ya);
    hole.lineTo(x0, yb);
    hole.lineTo(x1, yb);
    hole.lineTo(x1, ya);
    hole.closePath();
    shape.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  return mesh(geo, mat);
}

/** Glazed opening: recessed dark glass, black outer frame, mullions and transom. */
function glazing(
  g: THREE.Group,
  [x0, y0, x1, y1]: Rect,
  z: number,
  opts: { cols?: number; transom?: number; transomCols?: number; door?: [number, number]; solidDoor?: boolean } = {}
) {
  const frame = mats.frame();
  const f = 0.05;
  const w = x1 - x0, h = y1 - y0;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  at(g, bx(w - 0.01, h - 0.01, 0.02, mats.glass()), cx, cy, z - 0.03);
  // Outer frame.
  at(g, bx(w, f, 0.07, frame), cx, y0 + f / 2, z);
  at(g, bx(w, f, 0.07, frame), cx, y1 - f / 2, z);
  at(g, bx(f, h, 0.07, frame), x0 + f / 2, cy, z);
  at(g, bx(f, h, 0.07, frame), x1 - f / 2, cy, z);
  // Mullions (skipping the door bay).
  const cols = opts.cols ?? 1;
  const door = opts.door;
  for (let i = 1; i < cols; i++) {
    const x = x0 + (w * i) / cols;
    if (door && x > door[0] - 0.02 && x < door[1] + 0.02) continue;
    at(g, bx(0.04, h, 0.06, frame), x, cy, z);
  }
  if (door) {
    for (const x of door) at(g, bx(0.05, h, 0.07, frame), x, cy, z);
  }
  if (opts.transom) {
    const ty = y0 + opts.transom;
    at(g, bx(w, 0.05, 0.07, frame), cx, ty, z);
    const tc = opts.transomCols ?? 0;
    for (let i = 1; i < tc; i++) at(g, bx(0.03, y1 - ty, 0.05, frame), x0 + (w * i) / tc, (ty + y1) / 2, z);
  }
  if (door) {
    const [dx0, dx1] = door;
    const dh = (opts.transom ?? h) - 0.02;
    const dcx = (dx0 + dx1) / 2;
    if (opts.solidDoor) at(g, bx(dx1 - dx0 - 0.04, dh - 0.04, 0.04, frame), dcx, y0 + dh / 2, z - 0.01);
    // Door rails and a bar pull.
    at(g, bx(dx1 - dx0, 0.08, 0.07, frame), dcx, y0 + 0.04, z);
    at(g, bx(0.025, 0.32, 0.03, mats.handle()), dx1 - 0.1, y0 + 1.05, z + 0.06);
  }
}

/** Solid door in its own opening: black leaf with a pull and optional transom glass. */
function solidDoor(g: THREE.Group, [x0, y0, x1, y1]: Rect, z: number, transom = 0) {
  const frame = mats.frame();
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const top = transom ? y1 - transom : y1;
  at(g, bx(w, top - y0, 0.05, frame), cx, (y0 + top) / 2, z - 0.02);
  at(g, bx(w - 0.16, top - y0 - 0.3, 0.012, makeMat(0x202125, { roughness: 0.45 })), cx, (y0 + top) / 2 + 0.05, z + 0.012);
  at(g, bx(0.03, 0.03, 0.06, mats.handle()), x1 - 0.1, y0 + 1.0, z + 0.03);
  at(g, bx(0.12, 0.022, 0.022, mats.handle()), x1 - 0.14, y0 + 1.0, z + 0.06);
  if (transom) {
    at(g, bx(w, 0.04, 0.06, frame), cx, top + 0.02, z);
    at(g, bx(w - 0.06, transom - 0.06, 0.02, mats.glass()), cx, top + transom / 2, z - 0.02);
    at(g, bx(w, 0.04, 0.06, frame), cx, y1 - 0.02, z);
  }
}

/** Box body: back + sides + roof as one block, set back so the front wall slab can sit on top. */
function body(g: THREE.Group, w: number, h: number, d: number, t: number, wall: THREE.Material) {
  at(g, bx(w, h, d - t, wall), 0, h / 2, -t / 2);
}

/** Coping: a capped band round the roof edge, with a flat roof deck inside. */
function coping(g: THREE.Group, w: number, d: number, y: number, mat: THREE.Material, hgt = 0.08) {
  const band = 0.16;
  for (const sz of [-1, 1]) at(g, rbox(w + 0.06, hgt, band, 0.012, mat), 0, y + hgt / 2, sz * (d / 2 + 0.03 - band / 2));
  for (const sx of [-1, 1]) at(g, rbox(band, hgt, d + 0.06 - 2 * band, 0.012, mat), sx * (w / 2 + 0.03 - band / 2), y + hgt / 2, 0);
  at(g, bx(w - 0.2, 0.02, d - 0.2, makeMat(0x8c8b88, { roughness: 0.92 })), 0, y + 0.01, 0);
}

function brickLines(g: THREE.Group, w: number, h: number, d: number, base: THREE.Color, y0 = 0, holes: Rect[] = []) {
  const mortar = makeMat(base.clone().offsetHSL(0, -0.25, 0.24), { roughness: 0.95 });
  for (let y = y0 + 0.15; y < h - 0.05; y += 0.15) {
    // Front course, broken around any openings it crosses.
    const cuts = holes.filter(([, ya, , yb]) => y > ya - 0.01 && y < yb + 0.01).map(([xa, , xb]) => [xa, xb]).sort((a, b) => a[0] - b[0]);
    let x = -w / 2 - 0.002;
    for (const [xa, xb] of [...cuts, [w / 2 + 0.002, w / 2 + 0.002]]) {
      if (xa - x > 0.01) at(g, bx(xa - x, 0.022, 0.006, mortar), (x + xa) / 2, y, d / 2 + 0.001);
      x = Math.max(x, xb);
    }
    at(g, bx(0.006, 0.022, d, mortar), w / 2 + 0.002, y, 0);
    at(g, bx(0.006, 0.022, d, mortar), -w / 2 - 0.002, y, 0);
  }
}

/* ───────────────────────────── Storefronts ───────────────────────────── */

export function buildShopBlock(params: Params, opts: KitOptions) {
  const variant = str(params.variant, 'modern_grey');
  const g = new THREE.Group();
  const color = new THREE.Color(opts.color ?? '#e2ddd2');
  const wall = makeMat(color, { roughness: 0.88 });
  const t = 0.22; // front wall thickness = depth of every reveal
  const tall = ['modern_grey', 'brick_awning', 'grey_door', 'brick_two_storey'].includes(variant);
  const w = num(params.width, variant === 'narrow_shop' ? 3 : 4);
  const h = num(params.height, tall ? (variant === 'brick_two_storey' ? 4.2 : 3.7) : 2.7);
  const d = num(params.depth, tall ? 1.8 : 1.4);
  const fz = d / 2 - t; // back face of the front wall
  const gz = d / 2 - t + 0.06; // glazing plane inside the reveal
  const wallAt = (holes: Rect[], mat = wall, y0 = 0, hh = h) => at(g, frontWall(w, hh, t, holes, mat, y0), 0, 0, fz);

  if (variant === 'modern_grey') {
    const open: Rect = [-1.62, 0.22, 1.25, 3.05];
    body(g, w, h, d, t, wall);
    wallAt([open]);
    glazing(g, open, gz, { cols: 4, transom: 2.25, transomCols: 4, door: [0.15, 0.82] });
    at(g, bx(w + 0.01, 0.22, d + 0.01, mats.stone()), 0, 0.11, 0);
    coping(g, w, d, h, mats.dark(), 0.12);
  } else if (variant === 'brick_awning' || variant === 'brick_two_storey') {
    const two = variant === 'brick_two_storey';
    const open: Rect = two ? [-1.55, 0.42, 1.55, 3.2] : [-1.5, 0.38, 1.5, 2.5];
    body(g, w, h, d, t, wall);
    wallAt([open]);
    brickLines(g, w, h, d, color, 0.38, [open]);
    if (two) glazing(g, open, gz, { cols: 4, transom: 2.05, transomCols: 8, door: [-0.36, 0.36] });
    else glazing(g, open, gz, { cols: 4, door: [-0.36, 0.36] });
    at(g, bx(w + 0.01, 0.36, d + 0.01, mats.stone()), 0, 0.18, 0);
    // Stone sill under the glazing.
    at(g, bx(open[2] - open[0] + 0.1, 0.06, 0.12, mats.stone()), 0, open[1] - 0.03, d / 2 + 0.04);
    coping(g, w, d, h, makeMat(0x6b4334, { roughness: 0.85 }), 0.1);
    if (!two) at(g, awning(3.4, 1.0, '#ee8fb0'), 0, 2.58, d / 2);
  } else if (variant === 'grey_door') {
    const win: Rect = [-1.62, 0.32, 0.5, 2.45];
    const door: Rect = [0.86, 0.12, 1.5, 2.45];
    body(g, w, h, d, t, wall);
    wallAt([win, door]);
    glazing(g, win, gz, { cols: 3, transom: 1.85, transomCols: 3 });
    glazing(g, door, gz, { cols: 1, door: [0.86, 1.5] });
    // Dark grey upper band and plinth wrap the white render.
    at(g, bx(w + 0.02, h - 2.75, d + 0.02, mats.dark()), 0, 2.75 + (h - 2.75) / 2, 0);
    at(g, bx(w + 0.02, 0.3, d + 0.02, mats.dark()), 0, 0.15, 0);
    at(g, bx(0.7, 0.06, 0.22, mats.stone()), 1.18, 0.06, d / 2 + 0.1);
    coping(g, w, d, h, mats.darker(), 0.08);
  } else if (variant === 'wide_window') {
    const open: Rect = [-1.62, 0.32, 1.62, 2.2];
    body(g, w, h, d, t, wall);
    wallAt([open]);
    glazing(g, open, gz, { cols: 4 });
    at(g, bx(open[2] - open[0] + 0.12, 0.06, 0.14, mats.stone()), 0, open[1] - 0.03, d / 2 + 0.05);
    coping(g, w, d, h, makeMat(color.clone().offsetHSL(0, 0, 0.05), { roughness: 0.85 }), 0.1);
  } else if (variant === 'concrete_door') {
    const door: Rect = [-0.35, 0.1, 0.3, 2.15];
    body(g, w, h, d, t, wall);
    wallAt([door]);
    solidDoor(g, door, gz + 0.04);
    // Dark vertical timber slat panel beside the door.
    const slat = makeMat(0x2e2f33, { roughness: 0.7 });
    at(g, bx(0.6, h - 0.1, 0.03, mats.darker()), -0.85, (h - 0.1) / 2, d / 2 + 0.01);
    for (let i = 0; i < 8; i++) at(g, bx(0.05, h - 0.14, 0.04, slat), -1.12 + i * 0.077, (h - 0.1) / 2, d / 2 + 0.035);
    at(g, bx(0.75, 0.05, 0.2, mats.stone()), -0.03, 0.05, d / 2 + 0.1);
    coping(g, w, d, h, mats.darker(), 0.08);
  } else if (variant === 'narrow_shop') {
    const winA: Rect = [-1.25, 0.45, -0.55, 2.2];
    const winB: Rect = [-0.25, 0.45, 0.45, 2.2];
    const door: Rect = [0.72, 0.1, 1.22, 2.2];
    body(g, w, h, d, t, wall);
    wallAt([winA, winB, door]);
    glazing(g, winA, gz, { cols: 1 });
    glazing(g, winB, gz, { cols: 1 });
    solidDoor(g, door, gz + 0.04);
    // Panel joints in the render.
    const joint = makeMat(color.clone().offsetHSL(0, 0, -0.1), { roughness: 0.9 });
    for (const x of [-1.4, -0.4, 0.6]) at(g, bx(0.012, h - 0.1, 0.004, joint), x, h / 2, d / 2 + 0.002);
    for (const y of [0.35, 2.35]) at(g, bx(w, 0.012, 0.004, joint), 0, y, d / 2 + 0.002);
    coping(g, w, d, h, makeMat(color.clone().offsetHSL(0, 0, 0.05), { roughness: 0.85 }), 0.1);
  } else {
    // glass_front: wide window, central pilaster, glazed door bay.
    const win: Rect = [-1.62, 0.3, 0.05, 2.2];
    const door: Rect = [0.4, 0.1, 1.62, 2.2];
    body(g, w, h, d, t, wall);
    wallAt([win, door]);
    glazing(g, win, gz, { cols: 2 });
    glazing(g, door, gz, { cols: 2, door: [0.4, 1.0] });
    coping(g, w, d, h, makeMat(color.clone().offsetHSL(0, 0, 0.05), { roughness: 0.85 }), 0.1);
  }
  return g;
}

/* ───────────────────────── Roofs, awnings, bays ───────────────────────── */

export function buildRoofModule(params: Params, opts: KitOptions) {
  const variant = str(params.variant, 'parapet');
  const g = new THREE.Group();
  const w = num(params.width, 4), d = num(params.depth, 3);
  const wall = makeMat(opts.color ?? '#cdc5ba', { roughness: 0.88 });
  const deck = makeMat(0x67696d, { roughness: 0.9 });
  const cap = makeMat(0x5b5d61, { roughness: 0.8 });
  if (variant === 'slab') {
    at(g, rbox(w, 0.34, d, 0.02, wall), 0, 0.17, 0);
    at(g, rbox(w + 0.04, 0.06, d + 0.04, 0.02, cap), 0, 0.37, 0);
    at(g, bx(w - 0.2, 0.02, d - 0.2, deck), 0, 0.405, 0);
    return g;
  }
  const h = 0.55, pt = 0.18;
  at(g, bx(w, h - 0.2, d, wall), 0, (h - 0.2) / 2, 0);
  at(g, bx(w - 2 * pt, 0.02, d - 2 * pt, deck), 0, h - 0.2 + 0.01, 0);
  for (const sz of [-1, 1]) at(g, bx(w, 0.2, pt, wall), 0, h - 0.1, sz * (d / 2 - pt / 2));
  for (const sx of [-1, 1]) at(g, bx(pt, 0.2, d - 2 * pt, wall), sx * (w / 2 - pt / 2), h - 0.1, 0);
  for (const sz of [-1, 1]) at(g, rbox(w + 0.04, 0.05, pt + 0.06, 0.012, cap), 0, h + 0.025, sz * (d / 2 - pt / 2));
  for (const sx of [-1, 1]) at(g, rbox(pt + 0.06, 0.05, d - 2 * pt, 0.012, cap), sx * (w / 2 - pt / 2), h + 0.025, 0);
  // Rooftop plant box.
  at(g, rbox(0.75, 0.45, 0.6, 0.02, makeMat(0x4f5155, { roughness: 0.7 })), 0.4, h - 0.18 + 0.225, -0.3);
  at(g, bx(0.6, 0.02, 0.45, makeMat(0x3b3d41, { roughness: 0.7 })), 0.4, h - 0.18 + 0.46, -0.3);
  return g;
}

/** Box awning: sloped top, closed sides, deep front valance (sheet 09). */
function awning(width: number, depth: number, color: THREE.ColorRepresentation) {
  const g = new THREE.Group();
  const fabric = makeMat(color, { roughness: 0.85 });
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.55);
  shape.lineTo(depth, 0.22);
  shape.lineTo(depth, -0.08);
  shape.lineTo(depth - 0.05, -0.08);
  shape.lineTo(depth - 0.05, 0.14);
  shape.lineTo(0, 0.45);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
  // Profile lives in (z, y); extrude across X.
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  const m = mesh(geo, fabric);
  g.add(m);
  // Closed side cheeks.
  for (const sx of [-1, 1]) {
    const side = new THREE.Shape();
    side.moveTo(0, 0.55);
    side.lineTo(depth, 0.22);
    side.lineTo(depth, -0.08);
    side.lineTo(0, 0.3);
    side.closePath();
    const sg = new THREE.ExtrudeGeometry(side, { depth: 0.02, bevelEnabled: false });
    sg.rotateY(-Math.PI / 2);
    const sm = mesh(sg, fabric);
    sm.position.x = sx * (width / 2) + (sx < 0 ? 0.02 : 0);
    g.add(sm);
  }
  return g;
}

export function buildAwningBox(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const y = num(params.height, 2.6);
  const a = awning(num(params.width, 3.0), num(params.depth, 1.15), opts.color ?? '#b59ae0');
  a.position.set(0, y, -0.55);
  g.add(a);
  return g;
}

/** Garage-style bay: rendered surround with a recessed sectional shutter. */
export function buildShutterBay(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const w = num(params.width, 3.0), h = num(params.height, 2.5), d = num(params.depth, 0.7);
  const surround = makeMat(opts.color ?? '#b8aea4', { roughness: 0.86 });
  const panelColor = new THREE.Color(params.panel ?? (str(params.tone, 'grey') === 'black' ? '#1f2023' : '#7e7c7b'));
  const panel = makeMat(panelColor, { roughness: 0.6, metalness: 0.2 });
  const groove = makeMat(panelColor.clone().offsetHSL(0, 0, -0.07), { roughness: 0.7 });
  const t = 0.2;
  const open: Rect = [-w / 2 + 0.25, 0, w / 2 - 0.25, h - 0.35];
  at(g, bx(w, h, d - t, surround), 0, h / 2, -t / 2);
  at(g, frontWall(w, h, t, [open], surround), 0, 0, d / 2 - t);
  coping(g, w, d, h, makeMat(new THREE.Color(opts.color ?? '#b8aea4').offsetHSL(0, 0, 0.04), { roughness: 0.85 }), 0.07);
  const pw = open[2] - open[0], ph = open[3];
  at(g, bx(pw, ph, 0.04, panel), 0, ph / 2, d / 2 - t + 0.04);
  const sections = 4;
  for (let i = 1; i < sections; i++) at(g, bx(pw - 0.02, 0.02, 0.01, groove), 0, (ph / sections) * i, d / 2 - t + 0.065);
  return g;
}

/** Tall dark door bay with a transom light (sheet 09). */
export function buildDoorBay(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const w = num(params.width, 1.0), h = num(params.height, 2.6), d = num(params.depth, 0.45);
  const surround = makeMat(opts.color ?? '#2c2d31', { roughness: 0.7 });
  const t = 0.16;
  const open: Rect = [-0.36, 0.08, 0.36, 2.35];
  at(g, bx(w, h, d - t, surround), 0, h / 2, -t / 2);
  at(g, frontWall(w, h, t, [open], surround), 0, 0, d / 2 - t);
  solidDoor(g, open, d / 2 - t + 0.08, 0.26);
  at(g, bx(w + 0.06, 0.06, d + 0.12, mats.stone()), 0, 0.03, 0.04);
  return g;
}

/** Concrete upstand with a black terrace railing (sheet 09). */
export function buildRailUpstand(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const w = num(params.width, 2.6), d = num(params.depth, 0.7), h = 0.55;
  const wall = makeMat(opts.color ?? '#b8aea4', { roughness: 0.88 });
  const rail = makeMat(0x16171a, { roughness: 0.4, metalness: 0.4 });
  at(g, rbox(w - 0.2, h - 0.12, d - 0.16, 0.015, wall), 0, (h - 0.12) / 2, 0);
  at(g, rbox(w, 0.14, d, 0.02, makeMat(new THREE.Color(opts.color ?? '#b8aea4').offsetHSL(0, 0, 0.04), { roughness: 0.86 })), 0, h - 0.07, 0);
  const posts = 6;
  const rw = w - 0.3, rd = d - 0.26;
  for (let i = 0; i < posts; i++) {
    const x = -rw / 2 + (rw / (posts - 1)) * i;
    for (const sz of [-1, 1]) at(g, bx(0.03, 0.62, 0.03, rail), x, h + 0.31, sz * rd / 2);
  }
  for (const y of [h + 0.62, h + 0.42, h + 0.24]) {
    for (const sz of [-1, 1]) at(g, bx(rw, y === h + 0.62 ? 0.035 : 0.018, y === h + 0.62 ? 0.035 : 0.018, rail), 0, y, sz * rd / 2);
    for (const sx of [-1, 1]) at(g, bx(0.018, 0.018, rd, rail), sx * rw / 2, y, 0);
  }
  return g;
}

/** Black water tank with a domed lid on a rendered pedestal (sheet 09). */
export function buildTankPedestal(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const base = makeMat(opts.color ?? '#d8d0c4', { roughness: 0.86 });
  const tank = makeMat(0x2b2c30, { roughness: 0.55, metalness: 0.2 });
  const band = makeMat(0x3c3e43, { roughness: 0.5, metalness: 0.3 });
  const joint = makeMat(new THREE.Color(opts.color ?? '#d8d0c4').offsetHSL(0, 0, -0.12), { roughness: 0.9 });
  const ph = 0.8, pw = 1.0;
  at(g, rbox(pw, ph, pw, 0.02, base), 0, ph / 2, 0);
  for (const x of [-0.2, 0.2]) at(g, bx(0.012, ph - 0.04, 0.004, joint), x, ph / 2, pw / 2 + 0.001);
  const r = 0.62, th = 1.05;
  at(g, mesh(new THREE.CylinderGeometry(r, r, th, 40), tank), 0, ph + th / 2, 0);
  at(g, mesh(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.06, 40), band), 0, ph + th - 0.04, 0);
  at(g, mesh(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.05, 40), band), 0, ph + 0.03, 0);
  const lid = mesh(new THREE.SphereGeometry(r, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2), tank);
  lid.scale.y = 0.22;
  at(g, lid, 0, ph + th, 0);
  at(g, mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24), band), 0, ph + th + 0.13, 0);
  return g;
}

/** Wall window bay: rendered surround block with a black three-pane window. */
export function buildWindowBay(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const w = num(params.width, 2.2), h = num(params.height, 2.0), d = 0.3;
  const wall = makeMat(opts.color ?? '#b8aea4', { roughness: 0.86 });
  const t = 0.18;
  const open: Rect = [-w / 2 + 0.16, 0.18, w / 2 - 0.16, h - 0.2];
  // Wall layer: back on z = 0, growing toward +z.
  at(g, bx(w, h, d - t, wall), 0, h / 2, (d - t) / 2);
  at(g, frontWall(w, h, t, [open], wall), 0, 0, d - t);
  glazing(g, open, d - t + 0.05, { cols: 3 });
  at(g, bx(open[2] - open[0] + 0.1, 0.05, 0.1, mats.stone()), 0, open[1] - 0.025, d + 0.03);
  return g;
}
