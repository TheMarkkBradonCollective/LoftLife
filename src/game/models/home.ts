import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat, place, type KitOptions } from './helpers';

/**
 * LoftLife World Asset Pack: living room, kitchen and bath.
 *
 * Built to match the official reference sheets in
 * plan/concept-art/world-assets/ (02 Living Room, 04 Kitchen & Bath): soft
 * rounded edges, matte upholstery, warm oak, white lacquer, brushed steel,
 * and the LoftLife pink / lavender / blue accents. Every model faces +Z (the
 * seat or door side) and stands on y = 0; wall pieces grow up from y = 0 with
 * their back on z = 0.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

/* ───────────────────────────── primitives ───────────────────────────── */

export function rbox(w: number, h: number, d: number, radius: number, material: THREE.Material, segments = 3) {
  const r = Math.max(0.001, Math.min(radius, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005));
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, segments, r), material);
}

function cyl(top: number, bottom: number, height: number, material: THREE.Material, segments = 20) {
  return new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, segments), material);
}

/** Tube along a list of points (handles, rails, taps). */
function tube(points: THREE.Vector3[], radius: number, material: THREE.Material, tubular = 24, curved = true) {
  const path = curved
    ? new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.2)
    : new THREE.CurvePath<THREE.Vector3>();
  if (!curved) for (let i = 0; i < points.length - 1; i++) (path as THREE.CurvePath<THREE.Vector3>).add(new THREE.LineCurve3(points[i], points[i + 1]));
  return new THREE.Mesh(new THREE.TubeGeometry(path as THREE.Curve<THREE.Vector3>, tubular, radius, 10, false), material);
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ───────────────────────────── materials ───────────────────────────── */

const fabric = (c: THREE.ColorRepresentation) => makeMat(c, { roughness: 0.94, metalness: 0 });
const leather = (c: THREE.ColorRepresentation) => makeMat(c, { roughness: 0.5, metalness: 0.02 });
const paint = (c: THREE.ColorRepresentation, roughness = 0.6) => makeMat(c, { roughness, metalness: 0 });
const blackMetal = () => makeMat(0x1c1d20, { roughness: 0.42, metalness: 0.55 });
const chrome = () => makeMat(0xd6d9de, { roughness: 0.16, metalness: 1 });
const steel = () => makeMat(0xbfc3c8, { roughness: 0.3, metalness: 0.88 });
const oak = (c: THREE.ColorRepresentation = 0xc48f58) => makeMat(c, { roughness: 0.62, metalness: 0 });
const white = () => paint(0xeeedea, 0.5);
const stoneTop = () => makeMat(0xf4f3f0, { roughness: 0.38, metalness: 0 });
const ceramic = () => makeMat(0xf6f6f4, { roughness: 0.22, metalness: 0 });
const glass = (opacity = 0.26) => makeMat(0xdcecf0, { roughness: 0.04, metalness: 0.1, opacity });
const mirror = () => makeMat(0xe7ecef, { roughness: 0.04, metalness: 1 });
const darkGlass = () => makeMat(0x16181c, { roughness: 0.12, metalness: 0.3 });

/* ───────────────────────────── living room ───────────────────────────── */

/**
 * Track-arm sofa. Matches the sheet's charcoal three-seater and light-grey
 * two-seater: a soft upholstered base, separate seat and back cushions, flat
 * rounded arms and small black feet.
 */
export function buildHomeSofa(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const seats = Math.max(1, Math.round(num(params.seats, 3)));
  const width = num(params.width, seats === 3 ? 2.2 : seats === 2 ? 1.72 : 0.95);
  const depth = num(params.depth, 0.92);
  const up = fabric(opts.color);
  const upDark = fabric(new THREE.Color(opts.color).offsetHSL(0, 0, -0.035));
  const feet = makeMat(0x141518, { roughness: 0.5 });
  const armW = 0.17;
  const footH = 0.07;
  const baseTop = 0.37;
  const armH = 0.62;
  const backH = 0.84;
  // Feet.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, cyl(0.024, 0.02, footH, feet, 10), sx * (width / 2 - 0.08), footH / 2, sz * (depth / 2 - 0.08));
  // Base and back frame.
  place(group, rbox(width - 0.02, baseTop - footH, depth - 0.02, 0.05, upDark), 0, footH + (baseTop - footH) / 2, 0);
  place(group, rbox(width, backH - footH - 0.02, 0.2, 0.07, up), 0, footH + (backH - footH) / 2 - 0.01, -depth / 2 + 0.1);
  // Arms.
  for (const sx of [-1, 1]) place(group, rbox(armW, armH - footH, depth, 0.07, up), sx * (width / 2 - armW / 2), footH + (armH - footH) / 2, 0);
  // Seat and back cushions.
  const inner = width - armW * 2 - 0.02;
  const cw = inner / seats;
  for (let i = 0; i < seats; i++) {
    const x = -inner / 2 + cw * (i + 0.5);
    place(group, rbox(cw - 0.012, 0.15, depth - 0.24, 0.06, up), x, baseTop + 0.065, 0.07);
    const back = place(group, rbox(cw - 0.012, 0.42, 0.17, 0.075, up), x, baseTop + 0.32, -depth / 2 + 0.27);
    back.rotation.x = -0.12;
  }
  return group;
}

/** Armchairs: the black leather box chair on chrome legs and the lavender club chair. */
export function buildHomeArmchair(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'leather');
  if (variant === 'leather') {
    const hide = leather(opts.color);
    const legs = chrome();
    const w = 0.82, d = 0.8, legH = 0.17;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = place(group, cyl(0.014, 0.012, legH + 0.02, legs, 10), sx * (w / 2 - 0.05), legH / 2, sz * (d / 2 - 0.06));
      leg.rotation.z = sx * 0.06;
    }
    place(group, rbox(w, 0.22, d, 0.05, hide), 0, legH + 0.11, 0);
    place(group, rbox(w, 0.5, 0.17, 0.06, hide), 0, legH + 0.42, -d / 2 + 0.085);
    for (const sx of [-1, 1]) place(group, rbox(0.15, 0.36, d, 0.06, hide), sx * (w / 2 - 0.075), legH + 0.36, 0);
    place(group, rbox(w - 0.3, 0.12, d - 0.2, 0.05, hide), 0, legH + 0.28, 0.07);
    const back = place(group, rbox(w - 0.31, 0.36, 0.12, 0.05, hide), 0, legH + 0.5, -d / 2 + 0.22);
    back.rotation.x = -0.1;
    return group;
  }
  // Lavender club chair: rounded shell, flared arms, splayed black legs.
  const up = fabric(opts.color);
  const legsMat = makeMat(0x1a1b1e, { roughness: 0.5 });
  const w = 0.84, d = 0.82, legH = 0.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = place(group, cyl(0.022, 0.014, legH + 0.03, legsMat, 10), sx * (w / 2 - 0.1), legH / 2, sz * (d / 2 - 0.1));
    leg.rotation.z = sx * 0.16;
    leg.rotation.x = -sz * 0.16;
  }
  place(group, rbox(w - 0.06, 0.2, d - 0.06, 0.08, up), 0, legH + 0.1, 0);
  // Curved back shell from rounded slices.
  const backH = 0.62;
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3) * 0.95;
    const r = 0.36;
    const seg = place(group, rbox(0.2, backH, 0.15, 0.07, up), Math.sin(a) * r, legH + 0.16 + backH / 2, -Math.cos(a) * r + 0.06);
    seg.rotation.y = -a;
  }
  for (const sx of [-1, 1]) {
    const arm = place(group, rbox(0.16, 0.34, d - 0.08, 0.075, up), sx * (w / 2 - 0.06), legH + 0.36, 0.0);
    arm.rotation.z = -sx * 0.12;
  }
  place(group, rbox(w - 0.3, 0.13, d - 0.24, 0.06, up), 0, legH + 0.26, 0.08);
  return group;
}

/** Coffee tables: black-framed glass box and the oak waterfall slab. */
export function buildHomeCoffeeTable(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'glass');
  const w = num(params.width, 1.15);
  const d = num(params.depth, 0.62);
  const h = num(params.height, 0.4);
  if (variant === 'glass') {
    const frame = makeMat(opts.color, { roughness: 0.4, metalness: 0.5 });
    const t = 0.03;
    for (const y of [t / 2, h - t / 2]) {
      for (const sz of [-1, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(w, t, t), frame), 0, y, sz * (d / 2 - t / 2));
      for (const sx of [-1, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(t, t, d), frame), sx * (w / 2 - t / 2), y, 0);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(t, h, t), frame), sx * (w / 2 - t / 2), h / 2, sz * (d / 2 - t / 2));
    place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.012, d - 0.02), glass(0.3)), 0, h + 0.006, 0);
    return group;
  }
  const wood = oak(opts.color);
  const t = 0.07;
  place(group, rbox(w, t, d, 0.015, wood), 0, h - t / 2, 0);
  for (const sx of [-1, 1]) place(group, rbox(t, h - 0.01, d, 0.015, wood), sx * (w / 2 - t / 2), (h - 0.01) / 2, 0);
  return group;
}

/** Media consoles: long black unit (closed door + open shelves) and the white unit (open cubbies + sliding door). */
export function buildHomeMediaConsole(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'black');
  const isWhite = variant === 'white';
  const w = num(params.width, isWhite ? 1.5 : 1.7);
  const d = num(params.depth, 0.42);
  const bodyH = num(params.height, isWhite ? 0.34 : 0.4);
  const legH = isWhite ? 0.06 : 0.09;
  const body = paint(opts.color, isWhite ? 0.5 : 0.55);
  const inside = paint(new THREE.Color(opts.color).offsetHSL(0, 0, isWhite ? -0.08 : -0.04), 0.7);
  const legMat = isWhite ? makeMat(0xc9c9c6, { roughness: 0.4, metalness: 0.4 }) : makeMat(0x111214, { roughness: 0.5 });
  const t = 0.025;
  const y0 = legH;
  // Legs.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    if (isWhite) place(group, cyl(0.02, 0.02, legH, legMat, 10), sx * (w / 2 - 0.06), legH / 2, sz * (d / 2 - 0.06));
    else place(group, new THREE.Mesh(new THREE.BoxGeometry(0.03, legH, 0.03), legMat), sx * (w / 2 - 0.02), legH / 2, sz * (d / 2 - 0.03));
  }
  // Carcass: top, bottom, sides, back.
  place(group, rbox(w, t, d, 0.008, body), 0, y0 + bodyH - t / 2, 0);
  place(group, rbox(w, t, d, 0.008, body), 0, y0 + t / 2, 0);
  for (const sx of [-1, 1]) place(group, rbox(t, bodyH, d, 0.008, body), sx * (w / 2 - t / 2), y0 + bodyH / 2, 0);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 2 * t, bodyH - 2 * t, 0.012), inside), 0, y0 + bodyH / 2, -d / 2 + 0.006);
  const split = isWhite ? -w / 2 + w * 0.44 : -w / 2 + w * 0.38;
  // Divider.
  place(group, new THREE.Mesh(new THREE.BoxGeometry(t, bodyH - 2 * t, d - 0.02), body), split, y0 + bodyH / 2, 0);
  if (isWhite) {
    // Left: two open cubbies. Right: one flush door.
    place(group, new THREE.Mesh(new THREE.BoxGeometry(split + w / 2 - t, t * 0.8, d - 0.03), body), (split - w / 2) / 2, y0 + bodyH / 2, 0);
    place(group, rbox(w / 2 - split - t * 1.5, bodyH - 2 * t - 0.01, 0.02, 0.006, body), (split + w / 2) / 2, y0 + bodyH / 2, d / 2 - 0.012);
  } else {
    // Left: closed door. Right: open bay with one shelf.
    place(group, rbox(split + w / 2 - t * 1.5, bodyH - 2 * t - 0.01, 0.02, 0.006, body), (split - w / 2) / 2, y0 + bodyH / 2, d / 2 - 0.012);
    place(group, new THREE.Mesh(new THREE.BoxGeometry(w / 2 - split - t, t * 0.8, d - 0.03), body), (split + w / 2) / 2, y0 + bodyH / 2, 0);
  }
  return group;
}

/** Flat-screen TV on two splayed feet. */
export function buildHomeTv(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 1.24);
  const h = num(params.height, 0.72);
  const shell = makeMat(opts.color, { roughness: 0.45, metalness: 0.3 });
  const screen = makeMat(0x08090b, { roughness: 0.14, metalness: 0.2, emissive: 0x111827, emissiveIntensity: opts.active ? 0.8 : 0.05 });
  const lift = 0.09;
  place(group, rbox(w, h, 0.05, 0.012, shell), 0, lift + h / 2, 0);
  place(group, new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), screen), 0, lift + h / 2, 0.0255);
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.12);
    const foot = place(group, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.3), shell), x, 0.01, 0.02);
    foot.rotation.y = sx * 0.55;
    place(group, new THREE.Mesh(new THREE.BoxGeometry(0.025, lift + 0.02, 0.025), shell), x, lift / 2, 0);
  }
  group.userData.emissiveMats = [screen];
  return group;
}

/** Oak open bookcase with three shelves and pink / blue / lavender books. */
export function buildHomeBookcase(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.8);
  const h = num(params.height, 1.5);
  const d = num(params.depth, 0.32);
  const wood = oak(opts.color);
  const back = oak(new THREE.Color(opts.color).offsetHSL(0, 0, -0.04));
  const t = 0.03;
  for (const sx of [-1, 1]) place(group, rbox(t, h, d, 0.006, wood), sx * (w / 2 - t / 2), h / 2, 0);
  const shelves = 4;
  const levels: number[] = [];
  for (let i = 0; i <= shelves; i++) {
    const y = t / 2 + 0.02 + (i * (h - t - 0.02)) / shelves;
    levels.push(y);
    place(group, rbox(w - 2 * t, t, d - 0.01, 0.005, wood), 0, i === 0 ? 0.035 : y, 0);
  }
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 2 * t, h - 0.01, 0.012), back), 0, h / 2, -d / 2 + 0.006);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 2 * t, 0.05, 0.02), wood), 0, 0.025, d / 2 - 0.02);
  const pink = makeMat(0xe78fb4, { roughness: 0.8 });
  const lav = makeMat(0xa996d6, { roughness: 0.8 });
  const blue = makeMat(0x6f9fd8, { roughness: 0.8 });
  const L = levels;
  const inX = -w / 2 + t;
  // Shelf 1 (top bay): upright pink + lavender at left.
  place(group, rbox(0.035, 0.24, 0.2, 0.005, pink), inX + 0.03, L[3] + t / 2 + 0.12, 0.01);
  place(group, rbox(0.03, 0.22, 0.2, 0.005, lav), inX + 0.07, L[3] + t / 2 + 0.11, 0.01);
  // Shelf 2: one blue book lying flat, centred.
  place(group, rbox(0.24, 0.035, 0.17, 0.005, blue), 0.02, L[2] + t / 2 + 0.0175, 0.02);
  // Shelf 3: upright blue + pink at left.
  place(group, rbox(0.035, 0.23, 0.2, 0.005, blue), inX + 0.03, L[1] + t / 2 + 0.115, 0.01);
  place(group, rbox(0.035, 0.24, 0.2, 0.005, pink), inX + 0.07, L[1] + t / 2 + 0.12, 0.01);
  // Bottom bay: lavender stack lying flat.
  place(group, rbox(0.26, 0.03, 0.18, 0.005, lav), 0.03, L[0] + t / 2 + 0.035, 0.02);
  place(group, rbox(0.24, 0.03, 0.17, 0.005, makeMat(0x9384c4, { roughness: 0.8 })), 0.04, L[0] + t / 2 + 0.065, 0.02);
  return group;
}

/** Round side table: thick white top on four slim splayed legs. */
export function buildHomeSideTable(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const r = num(params.radius, 0.27);
  const h = num(params.height, 0.52);
  const top = paint(opts.color, 0.55);
  const legMat = paint(new THREE.Color(opts.color).offsetHSL(0, -0.02, -0.08), 0.6);
  const topT = 0.05;
  // Thick round top with a softly rounded edge.
  place(group, new THREE.Mesh(new THREE.CylinderGeometry(r - 0.014, r - 0.014, topT, 48), top), 0, h - topT / 2, 0);
  place(group, new THREE.Mesh(new THREE.TorusGeometry(r - 0.014, topT / 2, 10, 48), top), 0, h - topT / 2, 0, Math.PI / 2);
  // Three tapered legs splayed outward.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const ix = Math.cos(a) * r * 0.45, iz = Math.sin(a) * r * 0.45;
    const ox = Math.cos(a) * r * 0.85, oz = Math.sin(a) * r * 0.85;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.014, 1, 12), legMat);
    const from = V(ix, h - topT, iz), to = V(ox, 0, oz);
    const dir = to.clone().sub(from);
    leg.scale.y = dir.length();
    leg.position.copy(from).add(to).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(V(0, -1, 0), dir.normalize());
    leg.castShadow = true;
    group.add(leg);
  }
  return group;
}

/** Area rugs: grey diamond-lattice rectangle and plain round rug. */
export function buildHomeRug(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'lattice');
  const pile = fabric(opts.color);
  if (variant === 'round') {
    const r = num(params.radius, 0.85);
    place(group, new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.022, 56), pile), 0, 0.011, 0);
    place(group, new THREE.Mesh(new THREE.TorusGeometry(r - 0.006, 0.011, 6, 56), pile), 0, 0.011, 0, Math.PI / 2);
    return group;
  }
  const w = num(params.width, 2.1);
  const d = num(params.depth, 1.45);
  const t = 0.016;
  place(group, rbox(w, t, d, 0.006, pile, 1), 0, t / 2, 0);
  const lineMat = fabric(str(params.line, '#d7d4cf'));
  const spacing = num(params.spacing, 0.36);
  const lw = 0.028;
  // Diagonal lattice clipped to the rug rectangle.
  const hw = w / 2 - 0.06;
  const hd = d / 2 - 0.06;
  for (const dir of [1, -1]) {
    for (let c = -w - d; c <= w + d; c += spacing) {
      // Line: z = dir * x + c, clipped to [-hw,hw] x [-hd,hd].
      let x0 = -hw, x1 = hw;
      const zAt = (x: number) => dir * x + c;
      const xAt = (z: number) => (z - c) / dir;
      const xa = xAt(-hd), xb = xAt(hd);
      x0 = Math.max(x0, Math.min(xa, xb));
      x1 = Math.min(x1, Math.max(xa, xb));
      if (x1 - x0 < 0.02) continue;
      const p0 = V(x0, 0, zAt(x0)), p1 = V(x1, 0, zAt(x1));
      const len = p0.distanceTo(p1);
      const m = place(group, new THREE.Mesh(new THREE.BoxGeometry(len, 0.004, lw), lineMat), (p0.x + p1.x) / 2, t + 0.001, (p0.z + p1.z) / 2);
      m.rotation.y = -Math.atan2(p1.z - p0.z, p1.x - p0.x);
    }
  }
  return group;
}

/** Soft square pouf with a small pink fabric tag. */
export function buildHomePouf(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const s = num(params.size, 0.6);
  const h = num(params.height, 0.4);
  place(group, rbox(s, h, s, 0.11, fabric(opts.color), 5), 0, h / 2, 0);
  place(group, rbox(0.035, 0.1, 0.012, 0.004, makeMat(str(params.tag, '#e8619b'), { roughness: 0.8 })), s / 2 - 0.12, h * 0.38, s / 2 - 0.002);
  return group;
}

/* ───────────────────────────── kitchen ───────────────────────────── */

function stoneSlab(w: number, d: number, t = 0.045) {
  return rbox(w, t, d, 0.012, stoneTop());
}

/** Kitchen island (three doors) and breakfast counter (plain panel, front overhang). */
export function buildKitchenIsland(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'doors');
  const w = num(params.width, 1.7);
  const d = num(params.depth, 0.85);
  const h = 0.92;
  const body = paint(opts.color, 0.5);
  const shadow = paint(new THREE.Color(opts.color).offsetHSL(0, 0, -0.1), 0.6);
  const kick = 0.09;
  if (variant === 'doors') {
    place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, kick, d - 0.1), shadow), 0, kick / 2, 0);
    place(group, rbox(w - 0.04, h - kick - 0.045, d - 0.04, 0.01, body), 0, kick + (h - kick - 0.045) / 2, 0);
    const doorW = (w - 0.08) / 3;
    for (let i = 0; i < 3; i++) {
      const x = -w / 2 + 0.04 + doorW * (i + 0.5);
      place(group, rbox(doorW - 0.008, h - kick - 0.065, 0.02, 0.008, body), x, kick + (h - kick - 0.045) / 2, d / 2 - 0.012);
    }
    place(group, stoneSlab(w, d), 0, h - 0.0225, 0);
    return group;
  }
  // Breakfast counter: end panels, recessed plain front, overhanging top.
  const endT = 0.06;
  for (const sx of [-1, 1]) place(group, rbox(endT, h - 0.045, d, 0.01, body), sx * (w / 2 - endT / 2), (h - 0.045) / 2, 0);
  place(group, rbox(w - endT * 2, h - 0.045 - 0.02, d - 0.2, 0.01, body), 0, (h - 0.065) / 2 + 0.02, -0.1);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - endT * 2, 0.02, d - 0.04), shadow), 0, 0.01, 0);
  place(group, stoneSlab(w + 0.02, d + 0.02), 0, h - 0.0225, 0);
  return group;
}

/** Stainless fridge with bottom freezer drawer. */
export function buildKitchenFridge(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.84), h = num(params.height, 1.8), d = 0.72;
  const skin = makeMat(opts.color, { roughness: 0.3, metalness: 0.86 });
  const seam = makeMat(0x2a2c30, { roughness: 0.6 });
  const handle = chrome();
  place(group, rbox(w, h, d - 0.06, 0.02, skin), 0, h / 2, -0.03);
  const split = h * 0.34;
  // Seams between doors.
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.012, 0.01), seam), 0, split, d / 2 - 0.058);
  // Fridge door over a bottom freezer drawer.
  const dh = h - split - 0.02;
  place(group, rbox(w - 0.01, dh, 0.05, 0.012, skin), 0, split + 0.008 + dh / 2, d / 2 - 0.04);
  place(group, rbox(w - 0.01, split - 0.03, 0.05, 0.012, skin), 0, (split - 0.03) / 2 + 0.01, d / 2 - 0.04);
  // Vertical handle on the left of the fridge door.
  const hx = -w / 2 + 0.07;
  for (const y of [split + 0.22, split + dh - 0.25]) place(group, cyl(0.009, 0.009, 0.04, handle, 8), hx, y, d / 2, Math.PI / 2);
  place(group, cyl(0.013, 0.013, dh - 0.4, handle, 12), hx, split + dh / 2 - 0.015, d / 2 + 0.025);
  // Bar handle across the freezer drawer.
  for (const sx of [-1, 1]) place(group, cyl(0.009, 0.009, 0.04, handle, 8), sx * (w / 2 - 0.12), split - 0.08, d / 2, Math.PI / 2);
  place(group, cyl(0.013, 0.013, w - 0.2, handle, 12), 0, split - 0.08, d / 2 + 0.025, 0, 0, Math.PI / 2);
  // Dark toe kick.
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.03, 0.02), seam), 0, 0.012, d / 2 - 0.07);
  return group;
}

/** Freestanding gas range: steel body, black cooktop with grates, knobs and glass oven door. */
export function buildKitchenRange(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.76), h = 0.92, d = 0.66;
  const skin = makeMat(opts.color, { roughness: 0.32, metalness: 0.86 });
  const black = makeMat(0x141518, { roughness: 0.35, metalness: 0.3 });
  const iron = makeMat(0x222327, { roughness: 0.6, metalness: 0.5 });
  const knob = makeMat(0x2b2d31, { roughness: 0.4, metalness: 0.6 });
  place(group, rbox(w, h - 0.03, d, 0.015, skin), 0, (h - 0.03) / 2, 0);
  // Cooktop.
  place(group, rbox(w - 0.02, 0.02, d - 0.04, 0.006, black), 0, h - 0.02, -0.01);
  // Backguard / control strip at the front top.
  place(group, rbox(w, 0.1, 0.03, 0.008, skin), 0, h - 0.11, d / 2 - 0.0);
  for (let i = 0; i < 5; i++) place(group, cyl(0.02, 0.02, 0.025, knob, 14), -w / 2 + 0.1 + i * ((w - 0.2) / 4), h - 0.11, d / 2 + 0.025, Math.PI / 2);
  // Grates and burners.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * w * 0.24, cz = sz * d * 0.22 - 0.01;
    place(group, cyl(0.045, 0.05, 0.014, iron, 16), cx, h - 0.003, cz);
    for (const r of [0, Math.PI / 2]) {
      const bar = place(group, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.014, 0.014), iron), cx, h + 0.012, cz);
      bar.rotation.y = r;
    }
  }
  for (const sz of [-1, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.016, 0.016), iron), 0, h + 0.012, sz * (d / 2 - 0.06) - 0.01);
  for (const sx of [-1, 0, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, d - 0.1), iron), sx * (w / 2 - 0.05), h + 0.012, -0.01);
  // Oven door with black glass window and bar handle.
  const doorH = 0.52;
  place(group, rbox(w - 0.04, doorH, 0.03, 0.01, skin), 0, 0.14 + doorH / 2, d / 2 + 0.005);
  place(group, rbox(w - 0.16, doorH - 0.18, 0.01, 0.01, darkGlass()), 0, 0.14 + doorH / 2 - 0.03, d / 2 + 0.022);
  place(group, cyl(0.013, 0.013, w - 0.12, chrome(), 12), 0, 0.14 + doorH - 0.05, d / 2 + 0.06, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) place(group, cyl(0.008, 0.008, 0.05, chrome(), 8), sx * (w / 2 - 0.1), 0.14 + doorH - 0.05, d / 2 + 0.035, Math.PI / 2);
  // Kick drawer.
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.05, 0.006, 0.01), black), 0, 0.12, d / 2 + 0.003);
  return group;
}

/** Sink base: white two-door cabinet, stone top, inset steel basin, gooseneck tap. */
export function buildKitchenSinkCabinet(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.9), h = 0.92, d = 0.62;
  const body = paint(opts.color, 0.5);
  const kick = 0.08;
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, kick, d - 0.08), paint(new THREE.Color(opts.color).offsetHSL(0, 0, -0.1), 0.6)), 0, kick / 2, 0);
  place(group, rbox(w - 0.02, h - kick - 0.045, d - 0.03, 0.01, body), 0, kick + (h - kick - 0.045) / 2, 0);
  for (const sx of [-1, 1]) place(group, rbox(w / 2 - 0.02, h - kick - 0.065, 0.02, 0.008, body), sx * (w / 4 - 0.003), kick + (h - kick - 0.045) / 2, d / 2 - 0.01);
  // Top with basin cut-out (frame of four slabs).
  const top = stoneTop();
  const bw = w * 0.56, bd = d * 0.5, bz = 0.03;
  const slab = (sw: number, sd: number, x: number, z: number) => place(group, rbox(sw, 0.045, sd, 0.01, top), x, h - 0.0225, z);
  slab(w, (d - bd) / 2 + bz, 0, -d / 2 + ((d - bd) / 2 + bz) / 2);
  slab(w, (d - bd) / 2 - bz, 0, d / 2 - ((d - bd) / 2 - bz) / 2);
  for (const sx of [-1, 1]) slab((w - bw) / 2, bd, sx * (bw / 2 + (w - bw) / 4), bz);
  const basin = makeMat(0xaeb2b7, { roughness: 0.32, metalness: 0.85 });
  place(group, new THREE.Mesh(new THREE.BoxGeometry(bw, 0.16, bd), basin), 0, h - 0.09, bz);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(bw - 0.02, 0.005, bd - 0.02), makeMat(0x7d8187, { roughness: 0.4, metalness: 0.8 })), 0, h - 0.15, bz);
  // Gooseneck tap.
  const tap = chrome();
  const tz = -d / 2 + 0.08;
  place(group, cyl(0.022, 0.026, 0.03, tap, 14), 0, h + 0.015, tz);
  group.add(tube([V(0, h + 0.02, tz), V(0, h + 0.3, tz), V(0, h + 0.38, tz + 0.08), V(0, h + 0.3, tz + 0.17), V(0, h + 0.24, tz + 0.18)], 0.012, tap, 30));
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.06, 0.012), tap), 0.035, h + 0.1, tz, 0, 0, -0.5);
  return group;
}

/** Counter stool: square timber seat on a black steel frame with rungs. */
export function buildKitchenStool(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const h = num(params.height, 0.76);
  const seat = oak(opts.color);
  const frame = blackMetal();
  const top = 0.34, base = 0.46, t = 0.028;
  place(group, rbox(top + 0.02, 0.05, top + 0.02, 0.014, seat), 0, h - 0.025, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    group.add(tube([V(sx * (top / 2 - 0.02), h - 0.05, sz * (top / 2 - 0.02)), V(sx * (base / 2 - 0.02), 0, sz * (base / 2 - 0.02))], t / 2, frame, 2, false));
  }
  const rung = (y: number) => {
    const f = (top + (base - top) * (1 - (y / (h - 0.05)))) / 2 - 0.02;
    for (const s of [-1, 1]) {
      place(group, new THREE.Mesh(new THREE.BoxGeometry(f * 2, 0.02, 0.02), frame), 0, y, s * f);
      place(group, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, f * 2), frame), s * f, y, 0);
    }
  };
  rung(0.27);
  rung(h - 0.075);
  return group;
}

/** Stainless chimney range hood (wall piece, grows up from y = 0). */
export function buildKitchenHood(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.9);
  const skin = makeMat(opts.color, { roughness: 0.3, metalness: 0.86 });
  const d = 0.5;
  // Canopy: flat base and a sloped shoulder.
  place(group, rbox(w, 0.05, d, 0.01, skin), 0, 0.025, d / 2);
  const slope = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.6, 0.12, 4, 1), skin);
  slope.geometry.rotateY(Math.PI / 4);
  slope.scale.set(w / 0.85, 1, d / 0.85);
  place(group, slope, 0, 0.11, d / 2);
  // Chimney.
  place(group, rbox(0.26, 0.62, 0.26, 0.008, skin), 0, 0.17 + 0.31, 0.15);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 0.012, 0.01), makeMat(0x2a2c30, { roughness: 0.5 })), 0, 0.03, d + 0.002);
  return group;
}

/** Stainless dishwasher with a top control strip, bar handle and black toe kick. */
export function buildKitchenDishwasher(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = 0.6, h = 0.85, d = 0.6;
  const skin = makeMat(opts.color, { roughness: 0.3, metalness: 0.86 });
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.09, d - 0.06), makeMat(0x16171a, { roughness: 0.6 })), 0, 0.045, -0.02);
  place(group, rbox(w, h - 0.09, d, 0.012, skin), 0, 0.09 + (h - 0.09) / 2, 0);
  place(group, rbox(w - 0.01, 0.1, 0.02, 0.006, makeMat(0x2c2e33, { roughness: 0.35, metalness: 0.6 })), 0, h - 0.06, d / 2 + 0.004);
  place(group, cyl(0.012, 0.012, w - 0.12, chrome(), 12), 0, h - 0.15, d / 2 + 0.04, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) place(group, cyl(0.008, 0.008, 0.04, chrome(), 8), sx * (w / 2 - 0.08), h - 0.15, d / 2 + 0.02, Math.PI / 2);
  return group;
}

/* ───────────────────────────── bathroom ───────────────────────────── */

function lathe(profile: Array<[number, number]>, material: THREE.Material, segments = 40) {
  return new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), material);
}

/** One-piece modern toilet. */
export function buildBathToilet(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const china = makeMat(opts.color, { roughness: 0.22, metalness: 0 });
  // Bowl: oval lathe, wider at the rim, tapering to a foot.
  const bowl = lathe([[0.0, 0], [0.13, 0], [0.14, 0.04], [0.15, 0.2], [0.19, 0.36], [0.19, 0.38], [0.0, 0.38]], china);
  bowl.scale.set(0.95, 1, 1.32);
  place(group, bowl, 0, 0, 0.08);
  // Seat and lid.
  const lid = lathe([[0.0, 0], [0.18, 0], [0.185, 0.02], [0.17, 0.04], [0.0, 0.045]], china);
  lid.scale.set(0.98, 1, 1.32);
  place(group, lid, 0, 0.38, 0.08);
  // Tank.
  place(group, rbox(0.4, 0.34, 0.18, 0.05, china), 0, 0.58, -0.18);
  place(group, rbox(0.42, 0.04, 0.2, 0.018, china), 0, 0.765, -0.18);
  place(group, cyl(0.018, 0.018, 0.008, chrome(), 14), 0.0, 0.788, -0.18);
  place(group, rbox(0.3, 0.2, 0.14, 0.05, china), 0, 0.42, -0.12);
  return group;
}

/** Square glass shower cubicle: low tray, white tiled back walls, chrome frame, rain head. */
export function buildBathShower(params: Params, opts: KitOptions) {
  // Sheet 04: square cubicle glazed on all four sides, chrome frame, white tray, rain head on a riser.
  const group = new THREE.Group();
  const s = num(params.size, 0.92);
  const h = num(params.height, 2.0);
  const trayMat = makeMat(opts.color, { roughness: 0.3 });
  const frame = chrome();
  const half = s / 2;
  const trayH = 0.09;
  place(group, rbox(s, trayH, s, 0.02, trayMat), 0, trayH / 2, 0);
  place(group, cyl(0.035, 0.035, 0.004, frame, 18), 0, trayH + 0.002, 0);
  const g = glass(0.18);
  const gh = h - trayH - 0.02;
  const gy = trayH + gh / 2;
  const e = half - 0.012;
  // Four glass panes.
  place(group, new THREE.Mesh(new THREE.BoxGeometry(s - 0.03, gh, 0.008), g), 0, gy, e);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(s - 0.03, gh, 0.008), g), 0, gy, -e);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.008, gh, s - 0.03), g), e, gy, 0);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.008, gh, s - 0.03), g), -e, gy, 0);
  // Chrome posts at every corner, top and bottom rails all round.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    place(group, new THREE.Mesh(new THREE.BoxGeometry(0.022, h - trayH, 0.022), frame), sx * e, trayH + (h - trayH) / 2, sz * e);
  }
  for (const y of [trayH + 0.01, h - 0.011]) {
    for (const sz of [-1, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(s - 0.02, 0.02, 0.02), frame), 0, y, sz * e);
    for (const sx of [-1, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, s - 0.02), frame), sx * e, y, 0);
  }
  // Door: hinge line and a long pull on the front pane.
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.012, gh, 0.014), frame), -0.05, gy, e + 0.006);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.32, 0.014), frame), 0.2, 1.05, e + 0.03);
  for (const y of [0.95, 1.15]) place(group, new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.03), frame), 0.2, y, e + 0.015);
  // Riser rail on the back pane, rain head, mixer and hand shower.
  const rz = -e + 0.03;
  place(group, cyl(0.011, 0.011, 1.15, frame, 12), 0, 0.85 + 0.575, rz);
  group.add(tube([V(0, h - 0.18, rz), V(0, h - 0.14, rz + 0.08), V(0, h - 0.14, rz + 0.2)], 0.01, frame, 10));
  place(group, cyl(0.1, 0.1, 0.014, frame, 28), 0, h - 0.15, rz + 0.22);
  place(group, cyl(0.035, 0.035, 0.03, frame, 16), 0, 1.0, rz + 0.01, Math.PI / 2);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.08), frame), 0.0, 1.0, rz + 0.05);
  place(group, cyl(0.022, 0.014, 0.17, frame, 12), 0.14, 1.25, rz + 0.02);
  group.add(tube([V(0.14, 1.16, rz + 0.02), V(0.12, 0.9, rz + 0.06), V(0.04, 0.84, rz + 0.04)], 0.007, makeMat(0x9ea3a9, { roughness: 0.3, metalness: 0.9 }), 16));
  return group;
}

/** Bathroom vanity: white two-door cabinet with an integrated basin top and gooseneck tap. */
export function buildBathVanity(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.82), h = 0.84, d = 0.5;
  const body = paint(opts.color, 0.5);
  const kick = 0.06;
  place(group, new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, kick, d - 0.06), paint(new THREE.Color(opts.color).offsetHSL(0, 0, -0.1), 0.6)), 0, kick / 2, 0);
  const bodyH = h - kick - 0.07;
  place(group, rbox(w - 0.02, bodyH, d - 0.02, 0.01, body), 0, kick + bodyH / 2, 0);
  for (const sx of [-1, 1]) place(group, rbox(w / 2 - 0.02, bodyH - 0.02, 0.02, 0.008, body), sx * (w / 4 - 0.003), kick + bodyH / 2, d / 2 - 0.005);
  for (const sx of [-1, 1]) place(group, new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.08, 0.012), chrome()), sx * 0.03, kick + bodyH - 0.1, d / 2 + 0.012);
  // Ceramic top with a shallow basin.
  const top = ceramic();
  const tt = 0.07;
  const bw = w * 0.62, bd = d * 0.55;
  const ring = (sw: number, sd: number, x: number, z: number) => place(group, rbox(sw, tt, sd, 0.02, top), x, h - tt / 2, z);
  ring(w + 0.01, (d - bd) / 2 + 0.04, 0, -d / 2 + ((d - bd) / 2 + 0.04) / 2);
  ring(w + 0.01, (d - bd) / 2 - 0.04, 0, d / 2 - ((d - bd) / 2 - 0.04) / 2);
  for (const sx of [-1, 1]) ring((w - bw) / 2, bd, sx * (bw / 2 + (w - bw) / 4), 0.04);
  place(group, rbox(bw, 0.03, bd, 0.012, makeMat(0xe5e6e6, { roughness: 0.25 })), 0, h - tt + 0.01, 0.04);
  const tap = chrome();
  const tz = -d / 2 + 0.06;
  place(group, cyl(0.02, 0.024, 0.03, tap, 14), 0, h + 0.015, tz);
  group.add(tube([V(0, h + 0.02, tz), V(0, h + 0.2, tz), V(0, h + 0.26, tz + 0.06), V(0, h + 0.2, tz + 0.12), V(0, h + 0.16, tz + 0.13)], 0.011, tap, 30));
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.05, 0.01), tap), 0.03, h + 0.08, tz, 0, 0, -0.5);
  return group;
}

/** Wall mirrors: square black rounded frame. */
export function buildBathWallMirror(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.72), h = num(params.height, 0.72);
  const frameMat = makeMat(opts.color, { roughness: 0.45, metalness: 0.3 });
  const outer = new THREE.Shape();
  const r = num(params.radius, 0.06);
  const rr = (s: THREE.Shape | THREE.Path, W: number, H: number, R: number) => {
    s.moveTo(-W / 2 + R, -H / 2);
    s.lineTo(W / 2 - R, -H / 2); s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R);
    s.lineTo(W / 2, H / 2 - R); s.quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2);
    s.lineTo(-W / 2 + R, H / 2); s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R);
    s.lineTo(-W / 2, -H / 2 + R); s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
  };
  rr(outer, w, h, r);
  const hole = new THREE.Path();
  const f = num(params.frame, 0.035);
  rr(hole, w - 2 * f, h - 2 * f, Math.max(0.01, r - f));
  outer.holes.push(hole);
  const frameGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 8 });
  place(group, new THREE.Mesh(frameGeo, frameMat), 0, h / 2, 0.0);
  const glassShape = new THREE.Shape();
  rr(glassShape, w - 2 * f + 0.004, h - 2 * f + 0.004, Math.max(0.01, r - f));
  place(group, new THREE.Mesh(new THREE.ShapeGeometry(glassShape, 8), mirror()), 0, h / 2, 0.02);
  return group;
}

/** Tabletop vanity mirror: round mirror in a chrome yoke on a weighted base. */
export function buildBathVanityMirror(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const metal = makeMat(opts.color, { roughness: 0.2, metalness: 0.95 });
  const r = 0.15;
  place(group, cyl(0.1, 0.11, 0.02, metal, 28), 0, 0.01, 0);
  place(group, cyl(0.012, 0.014, 0.2, metal, 10), 0, 0.12, 0);
  const cy = 0.22 + r;
  group.add(tube([V(-r - 0.03, cy, 0), V(-r - 0.03, 0.22, 0), V(r + 0.03, 0.22, 0), V(r + 0.03, cy, 0)], 0.008, metal, 30));
  place(group, new THREE.Mesh(new THREE.TorusGeometry(r, 0.014, 10, 44), metal), 0, cy, 0);
  place(group, cyl(r - 0.004, r - 0.004, 0.012, mirror(), 44), 0, cy, 0, Math.PI / 2);
  return group;
}

/** Oval freestanding bathtub with a floor-mounted gooseneck filler. */
export function buildBathTub(params: Params, opts: KitOptions) {
  // Sheet 04: chunky oval slipper tub, thick rolled rim, sides flaring out from a narrow foot.
  const group = new THREE.Group();
  const len = num(params.length, 1.72);
  const wid = num(params.width, 0.88);
  const h = 0.64;
  const china = makeMat(opts.color, { roughness: 0.2, metalness: 0 });
  const r = wid / 2;
  const tub = lathe([
    [0.0, 0], [r * 0.66, 0], [r * 0.72, 0.03], [r * 0.86, h * 0.3], [r * 0.97, h * 0.7], [r, h - 0.03],
    [r - 0.012, h], [r - 0.075, h], [r - 0.09, h - 0.03], [r - 0.1, h * 0.55], [r * 0.55, 0.12], [0.0, 0.11],
  ], china, 64);
  tub.scale.set(len / wid, 1, 1);
  place(group, tub, 0, 0, 0);
  // Floor filler at one end.
  const tap = chrome();
  const tx = len / 2 + 0.1;
  place(group, cyl(0.04, 0.045, 0.02, tap, 18), tx, 0.01, 0);
  group.add(tube([V(tx, 0.02, 0), V(tx, 0.78, 0), V(tx - 0.06, 0.86, 0), V(tx - 0.16, 0.8, 0), V(tx - 0.17, 0.74, 0)], 0.016, tap, 36));
  place(group, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), tap), tx + 0.02, 0.6, 0.0);
  place(group, cyl(0.006, 0.006, 0.01, tap, 10), 0, h - 0.06, 0.0);
  return group;
}

/** Wall towel rail with a folded grey towel (two lengths). */
export function buildBathTowelRail(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.62);
  const towelW = num(params.towel, 0.3);
  const metal = makeMat(0xa9aeb5, { roughness: 0.25, metalness: 0.9 });
  const towel = fabric(opts.color);
  const y = 0.6, z = 0.08;
  for (const sx of [-1, 1]) {
    place(group, cyl(0.03, 0.03, 0.015, metal, 18), sx * w / 2, y, 0.0075, Math.PI / 2);
    place(group, cyl(0.01, 0.01, z, metal, 10), sx * w / 2, y, z / 2, Math.PI / 2);
    place(group, new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), metal), sx * (w / 2 + 0.005), y, z);
  }
  place(group, cyl(0.011, 0.011, w, metal, 12), 0, y, z, 0, 0, Math.PI / 2);
  const tx = num(params.offset, -0.06);
  // Draped towel: front and back panels plus a rounded fold over the bar.
  place(group, rbox(towelW, 0.36, 0.022, 0.01, towel), tx, y - 0.18, z + 0.022);
  place(group, rbox(towelW, 0.26, 0.02, 0.01, towel), tx, y - 0.13, z - 0.02);
  place(group, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, towelW, 18, 1, false, 0, Math.PI), towel), tx, y, z, 0, 0, Math.PI / 2);
  place(group, new THREE.Mesh(new THREE.BoxGeometry(towelW - 0.02, 0.012, 0.004), fabric(new THREE.Color(opts.color).offsetHSL(0, 0, -0.06))), tx, y - 0.31, z + 0.035);
  return group;
}

/** Floating white shelf with pink, lavender and blue pump bottles. */
export function buildBathShelf(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const w = num(params.width, 0.62);
  place(group, rbox(w, 0.035, 0.16, 0.008, paint(opts.color, 0.5)), 0, 0.0175, 0.08);
  const bottles: Array<[number, number, number, number]> = [
    [-0.16, 0xe867a6, 0.15, 0.05],
    [-0.02, 0xa78bd9, 0.17, 0.052],
    [0.14, 0x5a9ae0, 0.21, 0.055],
  ];
  const pump = makeMat(0x2a2b30, { roughness: 0.4 });
  for (const [x, color, bh, br] of bottles) {
    const mat = makeMat(color, { roughness: 0.28 });
    const b = lathe([[0, 0], [br, 0], [br, bh * 0.82], [br * 0.6, bh * 0.95], [br * 0.3, bh], [0, bh]], mat, 28);
    place(group, b, x, 0.035, 0.09);
    place(group, cyl(br * 0.28, br * 0.28, 0.04, x === 0.14 ? makeMat(0xe8e8ea, { roughness: 0.3 }) : pump, 12), x, 0.035 + bh + 0.02, 0.09);
    place(group, new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.045), x === 0.14 ? makeMat(0xe8e8ea, { roughness: 0.3 }) : pump), x, 0.035 + bh + 0.04, 0.105);
  }
  return group;
}
