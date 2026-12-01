import * as THREE from 'three';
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
  const p = palette(opts.color, opts);
  const variant = str(params.variant, 'fabric');
  const group = new THREE.Group();
  const metal = makeMat(variant === 'leather' ? 0xb9b2a4 : 0x3a3d44, { roughness: 0.3, metalness: 0.7 });
  const seatMat = variant === 'leather' ? makeMat(0x9c6236, { roughness: 0.55 }) : p.fabric;
  const height = num(params.height, 0.78);
  place(group, cyl(0.23, 0.26, 0.04, metal, 20), 0, 0.02, 0);
  place(group, cyl(0.035, 0.05, height - 0.16, metal, 12), 0, (height - 0.16) / 2 + 0.04, 0);
  place(group, torus(0.16, 0.018, metal, 20), 0, 0.24, 0, Math.PI / 2);
  // Bucket seat with a low curved back.
  place(group, cyl(0.2, 0.17, 0.07, seatMat, 20), 0, height - 0.08, 0);
  place(group, cyl(0.19, 0.19, 0.03, seatMat, 20), 0, height - 0.03, 0);
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 18, 1, true, Math.PI * 0.2, Math.PI * 0.6), seatMat);
  back.material.side = THREE.DoubleSide;
  place(group, back, 0, height + 0.02, 0);
  place(group, torus(0.2, 0.012, seatMat, 18), 0, height + 0.17, 0, Math.PI / 2);
  place(group, box(0.16, 0.05, 0.03, metal), 0, height - 0.16, 0.16);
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
  const group = new THREE.Group();
  const body = makeMat(0x232529, { roughness: 0.55 });
  const trim = makeMat(0xb9bec7, { roughness: 0.25, metalness: 0.85 });
  const width = num(params.width, 2.6);
  const height = 0.95;
  const depth = 0.7;
  place(group, box(width, height, depth, body), 0, height / 2, 0);
  place(group, box(width, 0.04, depth + 0.02, makeMat(0x15161a, { roughness: 0.35 })), 0, height + 0.02, 0);
  place(group, box(width, 0.05, 0.05, trim), 0, height + 0.01, depth / 2 - 0.01);
  // Recessed front with a lit kick strip.
  const glow = makeMat(0x0b0b0d, { roughness: 0.3, emissive: opts.color, emissiveIntensity: opts.active ? 1.8 : 0.9 });
  place(group, box(width - 0.3, 0.03, 0.02, glow), 0, 0.16, depth / 2 + 0.005);
  place(group, box(width - 0.14, 0.42, 0.03, makeMat(0x1a1c20, { roughness: 0.7 })), 0, 0.42, depth / 2 + 0.005);
  turntable(group, -width / 2 + 0.42, height + 0.06, 0, 1.1);
  turntable(group, width / 2 - 0.42, height + 0.06, 0, 1.1);
  // Mixer between the decks.
  place(group, box(0.5, 0.05, 0.34, makeMat(0x191a1e, { roughness: 0.5 })), 0, height + 0.06, 0);
  for (let i = 0; i < 2; i++) {
    place(group, box(0.02, 0.02, 0.09, trim), -0.16 + i * 0.05, height + 0.1, 0.02);
    place(group, box(0.02, 0.02, 0.09, trim), -0.05 + i * 0.05, height + 0.1, 0.02);
  }
  for (let i = 0; i < 6; i++) place(group, cyl(0.014, 0.014, 0.02, trim, 10), 0.08 + (i % 3) * 0.07, height + 0.1, -0.08 + Math.floor(i / 3) * 0.1);
  // Booth monitor.
  place(group, box(0.34, 0.26, 0.26, makeMat(0x15161a, { roughness: 0.7 })), -width / 2 + 0.18, height + 0.16, -0.16);
  place(group, box(0.3, 0.2, 0.02, makeMat(0x0d0e11, { roughness: 0.3, metalness: 0.4 })), -width / 2 + 0.18, height + 0.16, -0.03);
  group.userData.emissiveMats = [glow];
  return group;
}

export function buildDjDeck(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'controller');
  if (variant === 'turntable') {
    turntable(group, 0, 0.03, 0, 1.5);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(group, cyl(0.016, 0.016, 0.035, makeMat(0x15161a, { roughness: 0.6 }), 8), sx * 0.24, 0.017, sz * 0.24);
  } else if (variant === 'mixer') {
    place(group, box(0.5, 0.08, 0.36, darkMat()), 0, 0.04, 0);
    for (let i = 0; i < 2; i++) place(group, box(0.025, 0.025, 0.1, makeMat(0xc3c8cf, { roughness: 0.3, metalness: 0.7 })), -0.12 + i * 0.06, 0.09, 0.02);
    for (let i = 0; i < 8; i++) place(group, cyl(0.016, 0.016, 0.02, makeMat(0xc3c8cf, { roughness: 0.3, metalness: 0.7 }), 10), 0.04 + (i % 4) * 0.08, 0.09, -0.08 + Math.floor(i / 4) * 0.12);
  } else {
    place(group, box(1.05, 0.07, 0.42, darkMat()), 0, 0.035, 0);
    place(group, box(1.0, 0.02, 0.38, makeMat(0x2b2e35, { roughness: 0.45 })), 0, 0.075, 0);
    for (const sx of [-1, 1]) {
      place(group, cyl(0.115, 0.115, 0.03, makeMat(0x15161a, { roughness: 0.4 }), 22), sx * 0.28, 0.09, 0.01);
      place(group, cyl(0.1, 0.1, 0.01, makeMat(0x33373f, { roughness: 0.35 }), 22), sx * 0.28, 0.107, 0.01);
    }
    for (let i = 0; i < 2; i++) place(group, box(0.02, 0.02, 0.09, makeMat(0xc3c8cf, { roughness: 0.3, metalness: 0.7 })), -0.03 + i * 0.06, 0.1, 0.02);
    for (let i = 0; i < 6; i++) place(group, cyl(0.014, 0.014, 0.018, makeMat(0xc3c8cf, { roughness: 0.3, metalness: 0.7 }), 10), 0.1 + (i % 3) * 0.07, 0.1, -0.1 + Math.floor(i / 3) * 0.1);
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
  const group = new THREE.Group();
  const leather = makeMat(0x1e1f24, { roughness: 0.62 });
  const seam = makeMat(0x121317, { roughness: 0.5 });
  const radius = num(params.radius, 1.5);
  const segments = 16;
  const arc = Math.PI * 0.95;
  const stepAngle = arc / segments;
  const segWidth = radius * stepAngle + 0.14;
  for (let i = 0; i < segments; i++) {
    const a = -arc / 2 + (i + 0.5) * stepAngle;
    const x = Math.sin(a) * radius;
    const z = Math.cos(a) * radius - radius;
    place(group, box(segWidth, 0.44, 0.66, leather), x, 0.22, z, 0, -a, 0);
    place(group, box(segWidth, 0.12, 0.6, seam), x, 0.47, z, 0, -a, 0);
    place(group, box(segWidth, 0.68, 0.18, leather), Math.sin(a) * (radius + 0.24), 0.72, Math.cos(a) * (radius + 0.24) - radius, -0.04, -a, 0);
    place(group, box(segWidth, 0.05, 0.56, seam), Math.sin(a) * (radius + 0.24), 1.04, Math.cos(a) * (radius + 0.24) - radius, -0.04, -a, 0);
  }
  // Rounded end arms close the banquette.
  for (const side of [-1, 1]) {
    const a = (side * arc) / 2;
    place(group, box(0.2, 0.62, 0.72, leather), Math.sin(a) * (radius + 0.02), 0.31, Math.cos(a) * (radius + 0.02) - radius, 0, -a, 0);
    place(group, box(0.22, 0.05, 0.74, seam), Math.sin(a) * (radius + 0.02), 0.63, Math.cos(a) * (radius + 0.02) - radius, 0, -a, 0);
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
  const group = new THREE.Group();
  const cabinet = makeMat(0x17181c, { roughness: 0.72 });
  const grille = makeMat(0x26282e, { roughness: 0.9 });
  const cone = makeMat(0x101114, { roughness: 0.55 });
  const height = num(params.height, 1.05);
  const width = 0.42;
  const depth = 0.34;
  place(group, box(width, height, depth, cabinet), 0, height / 2, 0);
  place(group, box(width - 0.04, height - 0.08, 0.02, grille), 0, height / 2, depth / 2 + 0.005);
  const big = 0.11;
  place(group, cyl(big, big, 0.02, cone, 22), 0, height * 0.32, depth / 2 + 0.012, Math.PI / 2, 0, 0);
  place(group, cyl(big * 0.7, big * 0.7, 0.02, makeMat(0x2a2d33, { roughness: 0.8 }), 20), 0, height * 0.32, depth / 2 + 0.016, Math.PI / 2, 0, 0);
  place(group, cyl(0.045, 0.045, 0.02, cone, 16), 0, height * 0.76, depth / 2 + 0.012, Math.PI / 2, 0, 0);
  for (const sx of [-1, 1]) place(group, box(0.03, 0.12, 0.02, makeMat(0x2c2f36, { roughness: 0.6 })), sx * 0.12, height - 0.05, depth / 2 + 0.012);
  place(group, box(0.1, 0.03, depth, makeMat(0x2c2f36, { roughness: 0.6 })), 0, height + 0.015, 0);
  return group;
}

export function buildStageSpot(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const metal = makeMat(0x2b2e34, { roughness: 0.32, metalness: 0.72 });
  const can = makeMat(0x1a1c21, { roughness: 0.45, metalness: 0.4 });
  const lens = makeMat(0x0c0b08, { roughness: 0.2, emissive: 0xfff3cf, emissiveIntensity: opts.active ? 2.8 : 1.2 });
  const height = num(params.height, 1.5);
  place(group, cyl(0.22, 0.24, 0.03, metal, 18), 0, 0.015, 0);
  place(group, cyl(0.028, 0.035, height, metal, 12), 0, height / 2, 0);
  place(group, torus(0.16, 0.012, metal, 20), 0, height - 0.08, 0, Math.PI / 2);
  const head = new THREE.Group();
  head.position.set(0, height + 0.22, 0);
  head.rotation.x = 0.5;
  group.add(head);
  place(head, new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.42, 20), can), 0, 0, 0);
  place(head, torus(0.175, 0.018, metal, 20), 0, 0.2, 0, Math.PI / 2);
  place(head, cyl(0.172, 0.172, 0.02, lens, 20), 0, 0.21, 0);
  for (const sx of [-1, 1]) place(head, box(0.022, 0.1, 0.06, metal), sx * 0.2, -0.02, 0);
  place(group, box(0.44, 0.025, 0.025, metal), 0, height + 0.26, 0);
  for (const sx of [-1, 1]) place(group, box(0.022, 0.14, 0.022, metal), sx * 0.21, height + 0.19, 0);
  group.userData.emissiveMats = [lens];
  return group;
}
