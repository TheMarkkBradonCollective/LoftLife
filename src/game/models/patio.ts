import * as THREE from 'three';
import { box, cyl, makeMat, palette, place, sphere, torus, type KitOptions } from './helpers';

/**
 * Outdoor living set: slatted timber furniture on black steel frames, a stone
 * trough planter, a lit fire pit and the small site pieces that finish a patio.
 * Proportions are real-world metres so the same model works in a garden, on a
 * rooftop or inside a venue.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

const STEEL = 0x23252b;
const CONCRETE = 0xc3bdb1;

function steelMat() {
  return makeMat(STEEL, { roughness: 0.42, metalness: 0.6 });
}

/** Slatted top: boards run along X, spaced evenly across Z. */
function slatTop(group: THREE.Group, width: number, depth: number, slat: number, gap: number, y: number, mat: THREE.Material) {
  const count = Math.max(1, Math.round(depth / (slat + gap)));
  for (let i = 0; i < count; i++) {
    const z = -depth / 2 + slat / 2 + i * (slat + gap);
    place(group, box(width, 0.045, slat, mat), 0, y, z);
  }
}

function steelFrame(group: THREE.Group, width: number, depth: number, height: number, leg = 0.06) {
  const mat = steelMat();
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      place(group, box(leg, height, leg, mat), sx * (width / 2 - leg / 2), height / 2, sz * (depth / 2 - leg / 2));
    }
  }
  for (const sz of [-1, 1]) place(group, box(width - leg, 0.06, leg * 0.8, mat), 0, height - 0.09, sz * (depth / 2 - leg / 2));
  for (const sx of [-1, 1]) place(group, box(leg * 0.8, 0.06, depth - leg, mat), sx * (width / 2 - leg / 2), height - 0.09, 0);
}

export function buildPatioTable(params: Params, opts: KitOptions) {
  const p = palette(opts.color, opts);
  const variant = str(params.variant, 'dining');
  const group = new THREE.Group();
  const timber = p.wood;
  if (variant === 'coffee') {
    steelFrame(group, 1.2, 0.62, 0.34, 0.05);
    slatTop(group, 1.24, 0.64, 0.085, 0.018, 0.365, timber);
  } else if (variant === 'side') {
    steelFrame(group, 0.58, 0.58, 0.42, 0.045);
    slatTop(group, 0.62, 0.6, 0.11, 0.02, 0.445, timber);
    if (params.drinks !== false) {
      const glass = makeMat(0xd7e6ea, { roughness: 0.1, opacity: 0.42 });
      place(group, cyl(0.075, 0.085, 0.24, makeMat(0xece9e2, { roughness: 0.5 }), 14), -0.1, 0.59, 0);
      place(group, cyl(0.06, 0.06, 0.03, makeMat(0x8d5f3a, { roughness: 0.6 }), 12), -0.1, 0.725, 0);
      place(group, cyl(0.03, 0.035, 0.16, makeMat(0x8d5f3a, { roughness: 0.6 }), 10), -0.1, 0.81, 0);
      for (let i = 0; i < 2; i++) {
        place(group, cyl(0.045, 0.038, 0.1, glass, 12), 0.12 + i * 0.15, 0.52, 0.05);
      }
    }
  } else {
    steelFrame(group, 1.8, 0.92, 0.71);
    slatTop(group, 1.84, 0.94, 0.1, 0.022, 0.735, timber);
  }
  return group;
}

export function buildPatioArmchair(params: Params, opts: KitOptions) {
  const p = palette(opts.color, opts);
  const variant = str(params.variant, 'slat');
  const group = new THREE.Group();
  const mat = steelMat();
  const seatY = 0.42;
  // Black steel frame: four legs, seat rails and arms.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) place(group, box(0.05, seatY, 0.05, mat), sx * 0.28, seatY / 2, sz * 0.24);
    place(group, box(0.05, 0.04, 0.55, mat), sx * 0.28, seatY, 0);
    place(group, box(0.05, 0.24, 0.05, mat), sx * 0.28, seatY + 0.12, -0.26);
    place(group, box(0.05, 0.035, 0.62, mat), sx * 0.28, seatY + 0.26, 0.01);
    place(group, box(0.05, 0.2, 0.05, mat), sx * 0.28, seatY + 0.16, 0.28);
  }
  place(group, box(0.56, 0.035, 0.05, mat), 0, seatY, 0.28);
  if (variant === 'lounge') {
    const fabric = makeMat(new THREE.Color(opts.color).offsetHSL(0, -0.12, 0.18), { roughness: 0.92 });
    place(group, box(0.52, 0.13, 0.5, fabric), 0, seatY + 0.08, 0.01);
    place(group, box(0.52, 0.46, 0.15, fabric), 0, seatY + 0.3, -0.24, -0.14, 0, 0);
    place(group, box(0.56, 0.1, 0.16, fabric), 0, seatY + 0.52, -0.27, -0.14, 0, 0);
    place(group, box(0.52, 0.05, 0.5, fabric), 0, seatY + 0.15, 0.01);
  } else {
    // Timber slats: four across the seat, five up the back.
    for (let i = 0; i < 4; i++) place(group, box(0.54, 0.035, 0.1, p.wood), 0, seatY + 0.045, -0.19 + i * 0.13);
    for (let i = 0; i < 5; i++) place(group, box(0.54, 0.085, 0.03, p.wood), 0, seatY + 0.12 + i * 0.1, -0.265, -0.12, 0, 0);
  }
  for (const sx of [-1, 1]) place(group, box(0.05, 0.06, 0.03, mat), sx * 0.28, seatY + 0.3, -0.27);
  return group;
}

export function buildPatioSofa(params: Params, opts: KitOptions) {
  const p = palette(opts.color, opts);
  const group = new THREE.Group();
  const mat = steelMat();
  const width = 2.0;
  const depth = 0.82;
  const seatY = 0.4;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) place(group, box(0.06, seatY, 0.06, mat), sx * (width / 2 - 0.06), seatY / 2, sz * (depth / 2 - 0.06));
    place(group, box(0.06, 0.05, depth, mat), sx * (width / 2 - 0.06), seatY, 0);
  }
  place(group, box(width - 0.1, 0.05, 0.06, mat), 0, seatY, depth / 2 - 0.06);
  place(group, box(width - 0.1, 0.05, 0.06, mat), 0, seatY, -depth / 2 + 0.06);
  place(group, box(width - 0.1, 0.05, 0.06, mat), 0, seatY + 0.32, -depth / 2 + 0.05);
  const seatLeft = params.seatLeft === undefined ? 0x8f9bd8 : Number(params.seatLeft);
  const seatRight = params.seatRight === undefined ? 0xf0a3c8 : Number(params.seatRight);
  const backLeft = params.backLeft === undefined ? 0x5aa9dd : Number(params.backLeft);
  const backRight = params.backRight === undefined ? 0xef76a8 : Number(params.backRight);
  place(group, box((width - 0.16) / 2, 0.14, depth - 0.16, makeMat(seatLeft, { roughness: 0.94 })), -(width - 0.16) / 4, seatY + 0.09, 0.02);
  place(group, box((width - 0.16) / 2, 0.14, depth - 0.16, makeMat(seatRight, { roughness: 0.94 })), (width - 0.16) / 4, seatY + 0.09, 0.02);
  place(group, box((width - 0.16) / 2, 0.5, 0.15, makeMat(backLeft, { roughness: 0.94 })), -(width - 0.16) / 4, seatY + 0.36, -depth / 2 + 0.11, -0.12, 0, 0);
  place(group, box((width - 0.16) / 2, 0.5, 0.15, makeMat(backRight, { roughness: 0.94 })), (width - 0.16) / 4, seatY + 0.36, -depth / 2 + 0.11, -0.12, 0, 0);
  for (const sx of [-1, 1]) place(group, box(0.09, 0.34, depth - 0.12, p.dark), sx * (width / 2 - 0.1), seatY + 0.2, 0.02);
  return group;
}

export function buildSunLounger(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const mat = steelMat();
  const fabric = makeMat(new THREE.Color(opts.color).offsetHSL(0, -0.14, 0.16), { roughness: 0.94 });
  const frame = makeMat(0x2b2d33, { roughness: 0.5, metalness: 0.45 });
  const length = num(params.length, 1.9);
  const width = 0.68;
  for (const sx of [-1, 1]) {
    place(group, box(0.055, 0.055, length, frame), sx * (width / 2 - 0.03), 0.36, 0);
    for (const sz of [-1, 0, 1]) {
      place(group, box(0.05, 0.34, 0.05, frame), sx * (width / 2 - 0.03), 0.18, sz * (length / 2 - 0.12));
    }
    place(group, box(0.05, 0.05, 0.5, frame), sx * (width / 2 - 0.03), 0.56, -length / 2 + 0.3, 0.55, 0, 0);
  }
  place(group, box(width, 0.06, length - 0.1, frame), 0, 0.35, 0.02);
  place(group, box(width - 0.08, 0.1, length - 0.16, fabric), 0, 0.42, 0.02);
  const backLen = 0.85;
  place(group, box(width - 0.02, 0.05, backLen, frame), 0, 0.6, -length / 2 + 0.1, 0.62, 0, 0);
  place(group, box(width - 0.06, 0.13, backLen, fabric), 0, 0.68, -length / 2 + 0.12, 0.62, 0, 0);
  place(group, box(width - 0.04, 0.06, 0.12, fabric), 0, 0.93, -length / 2 + 0.02, 0.3, 0, 0);
  for (const sx of [-1, 1]) place(group, box(0.04, 0.06, backLen, frame), sx * (width / 2 - 0.03), 0.66, -length / 2 + 0.1, 0.62, 0, 0);
  return group;
}

export function buildFirePit(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const shell = makeMat(0x2c2e34, { roughness: 0.62, metalness: 0.18 });
  const rim = makeMat(0x1d1f24, { roughness: 0.45, metalness: 0.3 });
  const coal = makeMat(0x221a16, { roughness: 0.95 });
  const radius = num(params.radius, 0.6);
  place(group, cyl(radius, radius * 0.86, 0.44, shell, 28), 0, 0.22, 0);
  place(group, torus(radius + 0.015, 0.035, rim, 28), 0, 0.44, 0, Math.PI / 2);
  place(group, cyl(radius * 0.82, radius * 0.82, 0.04, coal, 26), 0, 0.4, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    place(group, sphere(0.07, coal, 8), Math.cos(a) * radius * 0.42, 0.44, Math.sin(a) * radius * 0.42);
  }
  const flame = makeMat(0x140a06, { roughness: 0.5, emissive: 0xff8a24, emissiveIntensity: opts.active ? 2.4 : 1.6 });
  const flameHot = makeMat(0x1a0d05, { roughness: 0.4, emissive: 0xffc95a, emissiveIntensity: opts.active ? 3 : 2 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const h = 0.3 + (i % 3) * 0.13;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.085, h, 7), i % 2 ? flame : flameHot);
    place(group, cone, Math.cos(a) * 0.16, 0.44 + h / 2, Math.sin(a) * 0.16, 0, a, 0);
  }
  place(group, new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.46, 7), flameHot), 0, 0.68, 0);
  group.userData.emissiveMats = [flame, flameHot];
  return group;
}

export function buildPatioUmbrella(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const pole = makeMat(0x2b2d33, { roughness: 0.42, metalness: 0.6 });
  const canopy = makeMat(opts.color, { roughness: 0.82 });
  const shade = makeMat(new THREE.Color(opts.color).offsetHSL(0, 0.02, -0.08), { roughness: 0.82 });
  const height = num(params.height, 2.45);
  place(group, cyl(0.3, 0.34, 0.09, makeMat(0x24262b, { roughness: 0.55, metalness: 0.3 }), 20), 0, 0.045, 0);
  place(group, cyl(0.028, 0.028, height, pole, 10), 0, height / 2, 0);
  // Single eight-segment canopy plus a scalloped valance and exposed ribs.
  canopy.side = THREE.DoubleSide;
  place(group, new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.46, 8, 1, true), canopy), 0, height - 0.02, 0);
  shade.side = THREE.DoubleSide;
  place(group, torus(1.38, 0.035, shade, 32), 0, height - 0.25, 0, Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    place(group, box(0.5, 0.12, 0.02, shade), Math.cos(a) * 1.2, height - 0.31, Math.sin(a) * 1.2, 0.25, -a, 0);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    place(group, box(0.018, 0.018, 1.42, pole), Math.cos(a) * 0.68, height - 0.26, Math.sin(a) * 0.68, 0.33, -a, 0);
  }
  place(group, sphere(0.05, pole, 10), 0, height + 0.18, 0);
  return group;
}

export function buildTroughPlanter(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const stone = makeMat(CONCRETE, { roughness: 0.88 });
  const dark = makeMat(0x8f8a7e, { roughness: 0.9 });
  const soil = makeMat(0x3a2e25, { roughness: 0.98 });
  const leaf = makeMat(0x5c7f57, { roughness: 0.86 });
  const leafPale = makeMat(0x86a878, { roughness: 0.86 });
  const width = num(params.width, 1.2);
  const depth = num(params.depth, 0.55);
  const height = num(params.height, 0.5);
  place(group, box(width, height, depth, stone), 0, height / 2, 0);
  place(group, box(width * 0.96, 0.03, depth * 0.94, dark), 0, height + 0.005, 0);
  place(group, box(width * 0.9, 0.02, depth * 0.86, soil), 0, height + 0.02, 0);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.52 + (i % 3) * 0.1, 4), i % 2 ? leaf : leafPale);
    place(group, blade, Math.cos(a) * 0.16, height + 0.26, Math.sin(a) * 0.12, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
  }
  return group;
}

export function buildGlassBalustrade(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const concrete = makeMat(CONCRETE, { roughness: 0.9 });
  const metal = makeMat(0x2a2d33, { roughness: 0.35, metalness: 0.7 });
  const glass = makeMat(0xd3e6ee, { roughness: 0.06, metalness: 0.05, opacity: 0.28 });
  const width = num(params.width, 2.4);
  place(group, box(width, 0.36, 0.28, concrete), 0, 0.18, 0);
  place(group, box(width, 0.05, 0.32, makeMat(0xb5aea1, { roughness: 0.85 })), 0, 0.38, 0);
  const panels = Math.max(1, Math.round(width / 1.1));
  const panelW = width / panels;
  for (let i = 0; i < panels; i++) {
    const x = -width / 2 + panelW * (i + 0.5);
    place(group, box(panelW - 0.08, 0.86, 0.02, glass), x, 0.85, 0);
    for (const sx of [-1, 1]) {
      if (i === 0 || sx > 0) place(group, box(0.05, 0.98, 0.06, metal), x + sx * panelW / 2, 0.88, 0);
    }
  }
  place(group, box(width, 0.05, 0.07, metal), 0, 1.36, 0);
  return group;
}

export function buildStringLights(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const metal = makeMat(0x2a2d33, { roughness: 0.38, metalness: 0.62 });
  const bulb = makeMat(0x120f0a, { roughness: 0.4, emissive: 0xffd79a, emissiveIntensity: opts.active ? 2.6 : 1.8 });
  const height = num(params.height, 2.8);
  const span = num(params.span, 3.2);
  place(group, cyl(0.16, 0.2, 0.1, metal, 16), 0, 0.05, 0);
  place(group, cyl(0.045, 0.055, height, metal, 10), 0, height / 2, 0);
  place(group, box(0.06, 0.06, 0.5, metal), 0, height - 0.05, 0.2);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, height - 0.07, 0.42),
    new THREE.Vector3(0, height - 0.3, 0.42 + span / 2),
    new THREE.Vector3(0, height - 0.07, 0.42 + span),
  ]);
  const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.008, 5, false), metal);
  group.add(wire);
  const bulbs = 6;
  for (let i = 0; i < bulbs; i++) {
    const t = (i + 0.5) / bulbs;
    const point = curve.getPoint(t);
    place(group, cyl(0.008, 0.008, 0.09, metal, 5), point.x, point.y - 0.045, point.z);
    place(group, sphere(0.052, bulb, 12), point.x, point.y - 0.13, point.z);
    place(group, cyl(0.03, 0.03, 0.02, metal, 8), point.x, point.y - 0.075, point.z);
  }
  group.userData.emissiveMats = [bulb];
  return group;
}
