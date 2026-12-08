import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, cyl, makeMat, palette, place, sphere, torus, type KitOptions } from './helpers';

/**
 * Nightclub and bar set: LED bar counters, bottle display, bar stools, DJ
 * decks, stage platforms, ropes and the sound/lighting boxes around them.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

const BLACK = 0x1c1e23;
const WOOD_DARK = 0x3a2a20;

function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material, seg = 3) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function darkMat() {
  return makeMat(BLACK, { roughness: 0.5, metalness: 0.25 });
}

export function buildBarCounter(params: Params, opts: KitOptions) {
  const p = palette(opts.color, opts);
  const group = new THREE.Group();
  const width = num(params.width, 3.0);
  const depth = num(params.depth, 0.62);
  const height = num(params.height, 1.06);
  const led = str(params.led, '#ff2f9a');
  const body = makeMat(WOOD_DARK, { roughness: 0.62 });
  const bodyDark = makeMat(0x2a1e17, { roughness: 0.7 });
  place(group, box(width, height - 0.06, depth, body), 0, (height - 0.06) / 2, 0);
  place(group, box(width, 0.06, depth, makeMat(0x14151a, { roughness: 0.3, metalness: 0.4 })), 0, height - 0.02, 0);
  place(group, box(width + 0.06, 0.07, depth + 0.08, makeMat(0x101116, { roughness: 0.28, metalness: 0.35 })), 0, height - 0.07, 0);
  // Recessed LED channel under the front lip.
  const glowMat = makeMat(0x0a0a0c, { roughness: 0.2, emissive: led, emissiveIntensity: opts.active ? 2.6 : 1.5 });
  place(group, box(width - 0.16, 0.055, 0.02, glowMat), 0, height - 0.2, depth / 2 - 0.006);
  const spill = makeMat(0x0a0a0c, { roughness: 0.9, emissive: led, emissiveIntensity: opts.active ? 0.9 : 0.4 });
  place(group, box(width - 0.2, 0.5, 0.02, spill), 0, height - 0.52, depth / 2 - 0.02);
  // Kick rail and end panels.
  place(group, box(width - 0.1, 0.09, 0.04, bodyDark), 0, 0.1, depth / 2 + 0.01);
  for (const sx of [-1, 1]) place(group, box(0.05, height - 0.1, depth, bodyDark), sx * (width / 2 - 0.02), (height - 0.1) / 2, 0);
  group.userData.emissiveMats = [glowMat, spill];
  return group;
}

export function buildBottleShelf(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const frame = makeMat(0x241a14, { roughness: 0.65 });
  const inner = makeMat(0x171310, { roughness: 0.8 });
  const width = num(params.width, 1.25);
  const height = num(params.height, 2.1);
  const depth = 0.32;
  place(group, box(width, height, 0.03, inner), 0, height / 2, -depth / 2 + 0.02);
  for (const sx of [-1, 1]) place(group, box(0.05, height, depth, frame), sx * (width / 2 - 0.025), height / 2, 0);
  place(group, box(width, 0.07, depth, frame), 0, height - 0.035, 0);
  place(group, box(width, 0.07, depth, frame), 0, 0.035, 0);
  place(group, box(width, 0.05, 0.05, frame), 0, height * 0.52, 0.02);
  const rows = [0.5, 1.28, 1.9];
  const colors = [0x4fa8e0, 0xf07ab0];
  rows.forEach((y, r) => {
    const count = r === 1 ? 6 : 5;
    for (let i = 0; i < count; i++) {
      const x = -width / 2 + 0.14 + i * ((width - 0.28) / Math.max(1, count - 1));
      const c = colors[(i + r) % 2];
      place(group, cyl(0.042, 0.048, 0.2, makeMat(c, { roughness: 0.25, metalness: 0.1 }), 12), x, y + 0.1, 0.01);
      place(group, cyl(0.016, 0.026, 0.09, makeMat(c, { roughness: 0.25 }), 10), x, y + 0.24, 0.01);
      place(group, box(0.055, 0.055, 0.055, makeMat(0xc9c3b4, { roughness: 0.5 })), x, y + 0.29, 0.01);
    }
  });
  return group;
}

export function buildBarStool(params: Params, opts: KitOptions) {
  // Sheet 11: padded square seat with a low back, gas-lift column, footring and disc base.
  const variant = str(params.variant, 'fabric');
  const group = new THREE.Group();
  const metal = variant === 'leather'
    ? makeMat(0xc4c8ce, { roughness: 0.2, metalness: 0.9 })
    : makeMat(0x1d1e22, { roughness: 0.4, metalness: 0.55 });
  const seatMat = makeMat(opts.color, { roughness: variant === 'fabric' ? 0.9 : 0.55 });
  const height = num(params.height, 0.78);
  place(group, cyl(0.2, 0.22, 0.035, metal, 32), 0, 0.0175, 0);
  place(group, cyl(0.05, 0.06, 0.06, metal, 20), 0, 0.06, 0);
  place(group, cyl(0.026, 0.026, height - 0.2, metal, 16), 0, 0.09 + (height - 0.2) / 2, 0);
  place(group, cyl(0.038, 0.038, 0.18, metal, 16), 0, height - 0.2, 0);
  place(group, torus(0.16, 0.013, metal, 32), 0, 0.3, 0, Math.PI / 2);
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    place(group, box(0.13, 0.014, 0.014, metal), Math.sin(a) * 0.09, 0.3, Math.cos(a) * 0.09, 0, a + Math.PI / 2, 0);
  }
  // Seat plate, lever, cushion and back.
  place(group, box(0.22, 0.02, 0.2, metal), 0, height - 0.095, 0);
  place(group, box(0.1, 0.012, 0.016, metal), 0.13, height - 0.11, 0.06, 0, -0.3, 0);
  place(group, rbox(0.42, 0.085, 0.4, 0.035, seatMat), 0, height - 0.04, 0.01);
  place(group, rbox(0.4, 0.26, 0.07, 0.03, seatMat), 0, height + 0.17, -0.19, -0.12, 0, 0);
  place(group, box(0.05, 0.16, 0.02, metal), 0, height + 0.02, -0.21, -0.12, 0, 0);
  return group;
}

function turntable(parent: THREE.Group, x: number, y: number, z: number, scale = 1) {
  const body = darkMat();
  const platter = makeMat(0x14151a, { roughness: 0.45 });
  const chrome = makeMat(0xb9bec7, { roughness: 0.22, metalness: 0.9 });
  place(parent, box(0.36 * scale, 0.05 * scale, 0.36 * scale, body), x, y, z);
  place(parent, cyl(0.115 * scale, 0.115 * scale, 0.015 * scale, platter, 22), x, y + 0.03 * scale, z);
  place(parent, cyl(0.035 * scale, 0.035 * scale, 0.006 * scale, makeMat(0xd9a03a, { roughness: 0.4 }), 14), x, y + 0.04 * scale, z);
  place(parent, cyl(0.006 * scale, 0.006 * scale, 0.02 * scale, chrome, 6), x, y + 0.05 * scale, z);
  place(parent, box(0.1 * scale, 0.012 * scale, 0.012 * scale, chrome), x + 0.09 * scale, y + 0.05 * scale, z - 0.06 * scale, 0, -0.6, 0);
  place(parent, cyl(0.012 * scale, 0.012 * scale, 0.02 * scale, chrome, 8), x - 0.14 * scale, y + 0.04 * scale, z + 0.13 * scale);
  place(parent, box(0.03 * scale, 0.008 * scale, 0.03 * scale, makeMat(0x2c2f36, { roughness: 0.4 })), x + 0.11 * scale, y + 0.03 * scale, z + 0.13 * scale);
}

export function buildDjBooth(params: Params, opts: KitOptions) {
  // Sheet 11: black box console with a steel trim band, recessed top holding a controller, monitor back-left.
  const group = new THREE.Group();
  const body = makeMat(0x232428, { roughness: 0.6 });
  const trim = makeMat(0x8e939a, { roughness: 0.28, metalness: 0.85 });
  const width = num(params.width, 2.4);
  const height = 0.95;
  const depth = 0.78;
  place(group, rbox(width, height - 0.12, depth, 0.025, body), 0, (height - 0.12) / 2, 0);
  // Steel trim band and the raised rim around the recessed top.
  place(group, rbox(width + 0.02, 0.06, depth + 0.02, 0.012, trim), 0, height - 0.12, 0);
  for (const sz of [-1, 1]) place(group, rbox(width, 0.1, 0.06, 0.02, body), 0, height - 0.04, sz * (depth / 2 - 0.03));
  for (const sx of [-1, 1]) place(group, rbox(0.06, 0.1, depth, 0.02, body), sx * (width / 2 - 0.03), height - 0.04, 0);
  place(group, box(width - 0.1, 0.02, depth - 0.1, makeMat(0x16171a, { roughness: 0.5 })), 0, height - 0.08, 0);
  // Plinth and an optional lit kick strip.
  place(group, box(width - 0.08, 0.06, depth - 0.08, makeMat(0x121316, { roughness: 0.7 })), 0, 0.03, 0);
  const glow = makeMat(0x0b0b0d, { roughness: 0.3, emissive: opts.color, emissiveIntensity: opts.active ? 1.4 : 0.35 });
  place(group, box(width - 0.2, 0.012, 0.01, glow), 0, 0.065, depth / 2 - 0.035);
  // Controller sitting in the well.
  const ctrl = new THREE.Group();
  djController(ctrl, 1.15);
  ctrl.position.set(0.15, height - 0.07, 0.02);
  ctrl.scale.setScalar(1.3);
  group.add(ctrl);
  // Booth monitor at the back-left.
  place(group, rbox(0.26, 0.3, 0.24, 0.025, makeMat(0x1a1b1f, { roughness: 0.7 })), -width / 2 + 0.24, height + 0.13, -depth / 2 + 0.16);
  place(group, cyl(0.07, 0.07, 0.01, makeMat(0x0f1013, { roughness: 0.5 }), 24), -width / 2 + 0.24, height + 0.13, -depth / 2 + 0.285, Math.PI / 2);
  group.userData.emissiveMats = [glow];
  return group;
}

function djController(parent: THREE.Group, scale = 1) {
  const s = scale;
  const body = makeMat(0x1b1c20, { roughness: 0.5 });
  const face = makeMat(0x2a2c31, { roughness: 0.45 });
  const metal = makeMat(0xc3c8cf, { roughness: 0.3, metalness: 0.75 });
  const jog = makeMat(0x101114, { roughness: 0.35 });
  const ring = makeMat(0x8a8f97, { roughness: 0.3, metalness: 0.8 });
  place(parent, rbox(1.0 * s, 0.06 * s, 0.44 * s, 0.015 * s, body), 0, 0.03 * s, 0);
  place(parent, box(0.96 * s, 0.006 * s, 0.4 * s, face), 0, 0.062 * s, 0);
  for (const sx of [-1, 1]) {
    const x = sx * 0.3 * s;
    place(parent, cyl(0.135 * s, 0.135 * s, 0.012 * s, ring, 36), x, 0.068 * s, 0.02 * s);
    place(parent, cyl(0.125 * s, 0.125 * s, 0.02 * s, jog, 36), x, 0.074 * s, 0.02 * s);
    place(parent, cyl(0.04 * s, 0.04 * s, 0.022 * s, metal, 20), x, 0.076 * s, 0.02 * s);
    for (let i = 0; i < 4; i++) place(parent, box(0.035 * s, 0.01 * s, 0.03 * s, makeMat(0x3a3d44, { roughness: 0.4 })), x - 0.075 * s + i * 0.05 * s, 0.068 * s, 0.175 * s);
  }
  for (let i = 0; i < 4; i++) place(parent, box(0.012 * s, 0.016 * s, 0.1 * s, metal), -0.06 * s + i * 0.04 * s, 0.072 * s, 0.09 * s);
  for (let i = 0; i < 12; i++) place(parent, cyl(0.011 * s, 0.011 * s, 0.018 * s, metal, 10), -0.06 * s + (i % 4) * 0.04 * s, 0.072 * s, -0.15 * s + Math.floor(i / 4) * 0.05 * s);
  place(parent, box(0.12 * s, 0.012 * s, 0.014 * s, metal), 0, 0.072 * s, 0.18 * s);
}

export function buildDjDeck(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'controller');
  const metal = makeMat(0xc3c8cf, { roughness: 0.3, metalness: 0.75 });
  if (variant === 'turntable') {
    turntable(group, 0, 0.03, 0, 1.5);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, cyl(0.016, 0.016, 0.035, makeMat(0x15161a, { roughness: 0.6 }), 8), sx * 0.24, 0.017, sz * 0.24);
  } else if (variant === 'mixer') {
    // Sheet 11: compact single-deck unit with one platter and a strip of controls on the left.
    place(group, rbox(0.56, 0.08, 0.42, 0.018, darkMat()), 0, 0.04, 0);
    place(group, box(0.53, 0.006, 0.39, makeMat(0x2a2c31, { roughness: 0.45 })), 0, 0.082, 0);
    place(group, cyl(0.15, 0.15, 0.012, makeMat(0x8a8f97, { roughness: 0.3, metalness: 0.8 }), 36), 0.08, 0.09, 0.0);
    place(group, cyl(0.14, 0.14, 0.02, makeMat(0x101114, { roughness: 0.35 }), 36), 0.08, 0.096, 0.0);
    place(group, cyl(0.045, 0.045, 0.024, metal, 20), 0.08, 0.1, 0.0);
    for (let i = 0; i < 6; i++) place(group, cyl(0.013, 0.013, 0.018, metal, 10), -0.2 + (i % 2) * 0.05, 0.092, -0.12 + Math.floor(i / 2) * 0.07);
    place(group, box(0.014, 0.016, 0.1, metal), -0.2, 0.092, 0.13);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, cyl(0.014, 0.014, 0.02, makeMat(0x15161a, { roughness: 0.6 }), 8), sx * 0.24, 0.0, sz * 0.18);
  } else {
    djController(group, 1.05);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, cyl(0.016, 0.016, 0.02, makeMat(0x15161a, { roughness: 0.6 }), 8), sx * 0.47, 0.0, sz * 0.19);
    group.children.forEach((c) => { if (c.position.y > 0.005) c.position.y += 0.01; });
  }
  return group;
}

export function buildStagePlatform(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'stage');
  const black = makeMat(0x191a1f, { roughness: 0.72 });
  const edge = makeMat(0x0f1014, { roughness: 0.5, metalness: 0.3 });
  const width = num(params.width, variant === 'cube' ? 0.9 : 3.2);
  const depth = num(params.depth, variant === 'cube' ? 0.9 : 1.8);
  const height = num(params.height, variant === 'cube' ? 0.5 : 0.35);
  place(group, box(width, height, depth, black), 0, height / 2, 0);
  place(group, box(width + 0.02, 0.03, depth + 0.02, edge), 0, height, 0);
  if (variant === 'step' || params.step) {
    const stepH = height * 0.55;
    place(group, box(width * 0.4, stepH, 0.42, black), 0, stepH / 2, depth / 2 + 0.21);
    place(group, box(width * 0.4 + 0.02, 0.025, 0.44, edge), 0, stepH, depth / 2 + 0.21);
  }
  return group;
}

export function buildClubStairs(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const black = makeMat(0x1a1c21, { roughness: 0.7 });
  const nose = makeMat(0x0f1014, { roughness: 0.4, metalness: 0.25 });
  const steps = num(params.steps, 3);
  const width = num(params.width, 1.6);
  const rise = 0.18;
  const run = 0.32;
  for (let i = 0; i < steps; i++) {
    const h = rise * (i + 1);
    place(group, box(width, h, run, black), 0, h / 2, -run * i);
    place(group, box(width, 0.02, 0.04, nose), 0, h + 0.01, -run * i + run / 2 - 0.02);
  }
  for (const sx of [-1, 1]) place(group, box(0.05, 0.62, run * steps, black), sx * (width / 2 - 0.025), 0.31, -run * (steps - 1) / 2);
  return group;
}

export function buildStanchion(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const gold = makeMat(0xd7b45a, { roughness: 0.28, metalness: 0.9 });
  const ropeColor = str(params.rope, '#8b3fd6');
  const rope = makeMat(ropeColor, { roughness: 0.85 });
  const span = num(params.span, 1.3);
  for (const sx of [-1, 1]) {
    const x = sx * span / 2;
    place(group, cyl(0.15, 0.17, 0.03, gold, 18), x, 0.015, 0);
    place(group, cyl(0.028, 0.028, 0.92, gold, 12), x, 0.48, 0);
    place(group, sphere(0.045, gold, 12), x, 0.96, 0);
  }
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-span / 2, 0.88, 0),
    new THREE.Vector3(0, 0.66, 0),
    new THREE.Vector3(span / 2, 0.88, 0),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.028, 7, false), rope));
  return group;
}

export function buildClubSofa(params: Params, opts: KitOptions) {
  // Sheet 11: half-round black leather banquette, concave toward the front (+Z), channel-tufted back on a plinth.
  const group = new THREE.Group();
  const leather = makeMat(opts.color ?? 0x222327, { roughness: 0.55 });
  const plinthMat = makeMat(0x141518, { roughness: 0.7 });
  const outer = num(params.radius, 1.3);
  const backT = 0.2;
  const seatDepth = 0.6;
  const inner = outer - backT - seatDepth;
  const cz = outer / 2; // centre of curvature, so the footprint is centred on the origin
  const arc = (rOut: number, rIn: number, depth: number, bevel: number, mat: THREE.Material, y: number) => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, rOut, 0, Math.PI, false);
    shape.absarc(0, 0, rIn, Math.PI, 0, true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 48 });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(0, y + bevel, cz);
    group.add(mesh);
    return mesh;
  };
  arc(outer - 0.06, inner + 0.08, 0.08, 0.015, plinthMat, 0);
  arc(outer - backT + 0.02, inner + 0.045, 0.26, 0.045, leather, 0.08);
  // Channel-tufted back: rounded staves around the arc, the gaps read as stitched channels.
  const staves = 13;
  const backH = 0.74;
  const rMid = outer - backT / 2;
  const step = Math.PI / staves;
  const staveW = 2 * rMid * Math.sin(step / 2) + 0.01;
  for (let i = 0; i < staves; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * step;
    const stave = rbox(staveW, backH, backT, 0.05, leather, 4);
    stave.position.set(Math.sin(a) * rMid, 0.1 + backH / 2 + 0.06, cz - Math.cos(a) * rMid);
    stave.rotation.order = 'YXZ';
    stave.rotation.y = -a;
    stave.rotation.x = -0.08;
    group.add(stave);
  }
  // Rounded end caps where the back meets the open ends.
  for (const sx of [-1, 1]) {
    const capH = backH * 0.72;
    const cap = rbox(backT + 0.02, capH, seatDepth + backT - 0.02, 0.09, leather, 5);
    cap.position.set(sx * (outer - backT / 2 - 0.01), 0.1 + capH / 2, cz - (seatDepth + backT) / 2 + 0.08);
    group.add(cap);
  }
  return group;
}

export function buildCocktailTable(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const p = palette(opts.color, opts);
  const top = makeMat(0x24262c, { roughness: 0.35, metalness: 0.3 });
  const metal = makeMat(0x33363d, { roughness: 0.3, metalness: 0.7 });
  const radius = num(params.radius, 0.28);
  const height = num(params.height, 1.02);
  place(group, cyl(radius, radius, 0.04, top, 24), 0, height, 0);
  place(group, cyl(0.035, 0.045, height - 0.04, metal, 14), 0, (height - 0.04) / 2, 0);
  place(group, cyl(0.19, 0.22, 0.03, metal, 20), 0, 0.015, 0);
  return group;
}

export function buildPaSpeaker(params: Params, opts: KitOptions) {
  // Sheet 11: tall black cabinet, square horn tweeter on top, big woofer below.
  const group = new THREE.Group();
  const cabinet = makeMat(0x1a1b1f, { roughness: 0.75 });
  const baffle = makeMat(0x111215, { roughness: 0.85 });
  const cone = makeMat(0x0c0d10, { roughness: 0.6 });
  const rim = makeMat(0x2b2d33, { roughness: 0.5 });
  const height = num(params.height, 0.95);
  const width = 0.56;
  const depth = 0.44;
  const front = depth / 2;
  place(group, rbox(width, height, depth, 0.035, cabinet), 0, height / 2, 0);
  place(group, rbox(width - 0.05, height - 0.05, 0.02, 0.01, baffle), 0, height / 2, front - 0.005);
  // Horn: a square flared mouth recessed into the baffle.
  const hornY = height * 0.78;
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.04, 0.12, 4, 1, true), makeMat(0x0e0f12, { roughness: 0.55 }));
  horn.material.side = THREE.DoubleSide;
  horn.geometry.rotateY(Math.PI / 4);
  horn.geometry.rotateX(Math.PI / 2);
  horn.scale.set(1.0, 0.62, 1);
  horn.position.set(0, hornY, front - 0.05);
  group.add(horn);
  place(group, box(0.29, 0.02, 0.02, rim), 0, hornY + 0.095, front + 0.006);
  place(group, box(0.29, 0.02, 0.02, rim), 0, hornY - 0.095, front + 0.006);
  for (const sx of [-1, 1]) place(group, box(0.02, 0.21, 0.02, rim), sx * 0.145, hornY, front + 0.006);
  // Woofer: surround, cone and dust cap.
  const wy = height * 0.36;
  const wr = 0.2;
  place(group, torus(wr, 0.018, rim, 40), 0, wy, front + 0.01);
  const coneMesh = new THREE.Mesh(new THREE.CylinderGeometry(wr - 0.01, 0.05, 0.08, 40, 1, true), cone);
  coneMesh.material.side = THREE.DoubleSide;
  coneMesh.geometry.rotateX(Math.PI / 2);
  coneMesh.position.set(0, wy, front - 0.03);
  group.add(coneMesh);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), makeMat(0x1d1f24, { roughness: 0.4 }));
  cap.geometry.rotateX(Math.PI / 2);
  cap.position.set(0, wy, front - 0.07);
  group.add(cap);
  // Bass port slot and feet.
  place(group, rbox(0.3, 0.03, 0.02, 0.01, makeMat(0x050506, { roughness: 0.9 })), 0, 0.06, front + 0.002);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, cyl(0.025, 0.025, 0.015, rim, 10), sx * (width / 2 - 0.06), 0.0, sz * (depth / 2 - 0.06));
  group.children.forEach((c) => { c.position.y += 0.012; });
  return group;
}

export function buildStageSpot(params: Params, opts: KitOptions) {
  // Sheet 11: disc base, short pole, U-yoke holding a horizontal can with a glowing lens.
  const group = new THREE.Group();
  const metal = makeMat(0x1d1f23, { roughness: 0.4, metalness: 0.6 });
  const can = makeMat(0x17181c, { roughness: 0.42, metalness: 0.45 });
  const bezel = makeMat(0x9aa0a8, { roughness: 0.25, metalness: 0.9 });
  const lens = makeMat(0xfff6e0, { roughness: 0.1, emissive: 0xfff1cc, emissiveIntensity: opts.active ? 3.0 : 1.6 });
  const height = num(params.height, 0.62);
  place(group, cyl(0.17, 0.19, 0.03, metal, 36), 0, 0.015, 0);
  place(group, cyl(0.03, 0.03, 0.03, metal, 16), 0, 0.045, 0);
  place(group, cyl(0.018, 0.018, height, metal, 16), 0, height / 2 + 0.03, 0);
  place(group, cyl(0.03, 0.03, 0.05, metal, 16), 0, height + 0.03, 0);
  // Yoke.
  const yokeY = height + 0.06;
  const armH = 0.2;
  const armX = 0.155;
  place(group, rbox(armX * 2 + 0.03, 0.025, 0.05, 0.01, metal), 0, yokeY, 0);
  for (const sx of [-1, 1]) {
    place(group, rbox(0.025, armH, 0.05, 0.01, metal), sx * armX, yokeY + armH / 2, 0);
    place(group, cyl(0.03, 0.03, 0.02, metal, 16), sx * (armX + 0.018), yokeY + armH - 0.04, 0, 0, 0, Math.PI / 2);
  }
  // Head: horizontal can tilted slightly toward the front, lens facing +Z.
  const head = new THREE.Group();
  head.position.set(0, yokeY + armH - 0.04, 0);
  head.rotation.x = -0.15;
  group.add(head);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.26, 36), can);
  body.geometry.rotateX(Math.PI / 2);
  body.castShadow = true;
  head.add(body);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), can);
  back.geometry.rotateX(-Math.PI / 2);
  back.scale.z = 0.4;
  back.position.z = -0.13;
  head.add(back);
  const ring = torus(0.13, 0.016, bezel, 40);
  ring.position.z = 0.13;
  head.add(ring);
  const face = cyl(0.118, 0.118, 0.012, lens, 36);
  face.geometry.rotateX(Math.PI / 2);
  face.position.z = 0.128;
  head.add(face);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.006, 6, 36), metal);
    fin.position.z = -0.08 + i * 0.03;
    head.add(fin);
  }
  group.userData.emissiveMats = [lens];
  return group;
}
