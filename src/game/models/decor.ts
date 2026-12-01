import * as THREE from 'three';
import { box, cyl, makeMat, palette, place, sphere, torus, type KitOptions } from './helpers';

/**
 * Indoor plant, print and desktop set: the house plants, framed graphics,
 * audio gear and small objects from the interior sheet.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

const LEAF = 0x3f6b40;
const LEAF_MID = 0x4e7f4a;
const LEAF_LIGHT = 0x6f9c5b;

function leafMats() {
  return {
    dark: makeMat(LEAF, { roughness: 0.9 }),
    mid: makeMat(LEAF_MID, { roughness: 0.88 }),
    light: makeMat(LEAF_LIGHT, { roughness: 0.86 }),
  };
}

function pot(group: THREE.Group, radius: number, height: number, colour: number) {
  const mat = makeMat(colour, { roughness: 0.72 });
  place(group, cyl(radius, radius * 0.82, height, mat, 20), 0, height / 2, 0);
  place(group, cyl(radius * 0.94, radius * 0.94, 0.03, makeMat(0x3a2e25, { roughness: 0.98 }), 20), 0, height, 0);
  return mat;
}

export function buildHouseplant(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'fig');
  const mats = leafMats();
  const scale = num(params.scale, 1);
  if (variant === 'succulent') {
    pot(group, 0.13, 0.16, 0x8f9194);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.399;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.2, 4), i % 2 ? mats.mid : mats.light);
      place(group, blade, Math.cos(a) * 0.05, 0.24 + (i % 3) * 0.02, Math.sin(a) * 0.05, Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
    }
  } else if (variant === 'snake') {
    pot(group, 0.17, 0.32, 0x24262b);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.399;
      const h = 0.5 + (i % 4) * 0.12;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.045, h, 4), i % 3 === 0 ? mats.light : mats.dark);
      blade.scale.set(1, 1, 0.35);
      place(group, blade, Math.cos(a) * 0.05, 0.32 + h / 2, Math.sin(a) * 0.05, Math.cos(a) * 0.16, 0, -Math.sin(a) * 0.16);
    }
  } else if (variant === 'fern') {
    pot(group, 0.16, 0.26, 0x24262b);
    const frond = new THREE.ConeGeometry(0.13, 0.5, 4);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      place(group, new THREE.Mesh(frond, i % 2 ? mats.mid : mats.light), Math.cos(a) * 0.16, 0.5, Math.sin(a) * 0.16, Math.PI * 0.34, -a, 0);
    }
  } else if (variant === 'monstera') {
    pot(group, 0.22, 0.28, 0xb0603c);
    place(group, cyl(0.015, 0.02, 0.5, mats.dark, 6), 0, 0.53, 0);
    for (let i = 0; i < 7; i++) {
      const a = i * 1.9;
      const h = 0.6 + (i % 3) * 0.18;
      place(group, cyl(0.012, 0.016, 0.42, mats.dark, 6), Math.cos(a) * 0.12, h, Math.sin(a) * 0.12, 0, 0, Math.cos(a) * 0.5);
      const leaf = sphere(0.19, i % 2 ? mats.mid : mats.dark, 10);
      leaf.scale.set(1.12, 0.16, 0.86);
      place(group, leaf, Math.cos(a) * 0.28, h + 0.2, Math.sin(a) * 0.28, 0.28, -a, 0.2);
    }
  } else if (variant === 'potted') {
    pot(group, 0.15, 0.22, 0xe8e2d6);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.399;
      const leaf = sphere(0.14, i % 2 ? mats.mid : mats.light, 9);
      leaf.scale.set(1, 0.35, 0.8);
      place(group, leaf, Math.cos(a) * 0.14, 0.3 + (i % 4) * 0.06, Math.sin(a) * 0.14, 0, -a, 0.3);
    }
  } else {
    // Fiddle-leaf fig: upright stem with broad, cupped leaves.
    pot(group, 0.21, 0.3, 0xe9e3d7);
    place(group, cyl(0.022, 0.03, 1.15, mats.dark, 7), 0, 0.87, 0);
    for (let i = 0; i < 12; i++) {
      const a = i * 1.62;
      const y = 0.7 + i * 0.075;
      const r = 0.18 + (i % 3) * 0.06;
      const leaf = sphere(0.2, i % 3 === 0 ? mats.light : i % 3 === 1 ? mats.mid : mats.dark, 10);
      leaf.scale.set(1.15, 0.14, 0.85);
      place(group, leaf, Math.cos(a) * r, y, Math.sin(a) * r, 0.3, -a, 0.18);
    }
  }
  group.scale.setScalar(scale);
  return group;
}

export function buildHangingPlant(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const mats = leafMats();
  const cord = makeMat(0x2e2a26, { roughness: 0.9 });
  const basket = makeMat(0xb9a98c, { roughness: 0.85 });
  const drop = num(params.drop, 0.9);
  place(group, cyl(0.055, 0.055, 0.05, makeMat(0x2b2e33, { roughness: 0.5, metalness: 0.5 }), 10), 0, 0.02, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    place(group, cyl(0.006, 0.006, drop, cord, 5), Math.cos(a) * 0.16, -drop / 2, Math.sin(a) * 0.16, Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
  }
  place(group, cyl(0.21, 0.16, 0.22, basket, 16), 0, -drop - 0.1, 0);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.399;
    const leaf = sphere(0.1, i % 2 ? mats.mid : mats.light, 8);
    leaf.scale.set(1.4, 0.4, 1.4);
    place(group, leaf, Math.cos(a) * 0.18, -drop + 0.06 + (i % 3) * 0.05, Math.sin(a) * 0.18, 0, -a, 0.2);
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.1;
    const vine = cyl(0.012, 0.012, 0.5 + (i % 3) * 0.16, mats.dark, 5);
    place(group, vine, Math.cos(a) * 0.2, -drop - 0.3, Math.sin(a) * 0.2, 0, 0, Math.cos(a) * 0.08);
    place(group, sphere(0.07, mats.mid, 7), Math.cos(a) * 0.24, -drop - 0.52 - (i % 3) * 0.08, Math.sin(a) * 0.24);
  }
  return group;
}

export function buildArtPrint(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'pink');
  const frame = makeMat(0x1f2126, { roughness: 0.55 });
  const width = num(params.width, 0.66);
  const height = num(params.height, 0.86);
  place(group, box(width, height, 0.05, frame), 0, height / 2, 0);
  place(group, box(width - 0.06, height - 0.06, 0.01, makeMat(0xf2ede3, { roughness: 0.85 })), 0, height / 2, 0.03);
  if (variant === 'pink') {
    place(group, cyl(0.13, 0.13, 0.005, makeMat(0xec7fae, { roughness: 0.8 }), 28), -0.06, height * 0.62, 0.04, Math.PI / 2, 0, 0);
    place(group, cyl(0.09, 0.09, 0.005, makeMat(0x7d94d8, { roughness: 0.8 }), 28), 0.07, height * 0.42, 0.04, Math.PI / 2, 0, 0);
    place(group, box(0.2, 0.12, 0.005, makeMat(0x9b7ed6, { roughness: 0.8 })), 0.05, height * 0.3, 0.041);
  } else if (variant === 'landscape') {
    place(group, box(width - 0.1, height * 0.34, 0.005, makeMat(0x8f8b84, { roughness: 0.82 })), 0, height * 0.3, 0.04);
    place(group, box(width - 0.1, height * 0.2, 0.005, makeMat(0x565a5f, { roughness: 0.82 })), 0, height * 0.24, 0.041);
    place(group, cyl(0.07, 0.07, 0.005, makeMat(0xe6dfd2, { roughness: 0.8 }), 22), 0.12, height * 0.66, 0.04, Math.PI / 2, 0, 0);
  } else {
    place(group, box(0.2, 0.34, 0.005, makeMat(0x2b2d33, { roughness: 0.8 })), -0.09, height * 0.6, 0.04);
    place(group, box(0.24, 0.24, 0.005, makeMat(0xd7cbb7, { roughness: 0.82 })), 0.06, height * 0.34, 0.04);
    place(group, cyl(0.11, 0.11, 0.005, makeMat(0x2b2d33, { roughness: 0.8 }), 22), 0.05, height * 0.22, 0.041, Math.PI / 2, 0, 0);
  }
  return group;
}

export function buildDesktopPc(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const p = palette(opts.color, opts);
  const screen = makeMat(0x0d0e11, { roughness: 0.16, metalness: 0.2 });
  const caseMat = makeMat(0x24262b, { roughness: 0.55 });
  const keys = makeMat(0x2c2f34, { roughness: 0.7 });
  place(group, box(0.52, 0.32, 0.03, caseMat), 0, 0.62, 0);
  place(group, box(0.49, 0.29, 0.005, screen), 0, 0.62, 0.018);
  place(group, box(0.05, 0.2, 0.05, caseMat), 0, 0.41, 0);
  place(group, box(0.24, 0.02, 0.16, caseMat), 0, 0.31, 0);
  place(group, box(0.46, 0.015, 0.15, keys), 0, 0.012, 0.06);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) {
    place(group, box(0.026, 0.008, 0.026, makeMat(0x3a3d43, { roughness: 0.7 })), -0.2 + i * 0.036, 0.022, 0.03 + r * 0.04);
  }
  place(group, box(0.12, 0.01, 0.075, keys), 0.28, 0.01, 0.08);
  place(group, box(0.05, 0.026, 0.085, keys), 0.28, 0.024, 0.08);
  return group;
}

export function buildGameController(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const shell = makeMat(0x1e2025, { roughness: 0.42 });
  const grip = makeMat(0x2b2e34, { roughness: 0.55 });
  const trim = makeMat(0x3a3d44, { roughness: 0.45 });
  place(group, box(0.2, 0.05, 0.09, shell), 0, 0.025, 0);
  for (const sx of [-1, 1]) {
    place(group, cyl(0.035, 0.028, 0.11, grip, 10), sx * 0.075, 0.015, 0.05, 0.5, 0, sx * 0.3);
    place(group, sphere(0.028, trim, 10), sx * 0.06, 0.055, 0.02);
  }
  place(group, cyl(0.008, 0.008, 0.02, trim, 8), 0, 0.055, 0.01);
  place(group, box(0.05, 0.008, 0.02, trim), 0, 0.055, -0.03);
  return group;
}

export function buildSideStool(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const p = palette(opts.color, opts);
  const top = makeMat(0x9d7040, { roughness: 0.7 });
  const frame = makeMat(0x232529, { roughness: 0.5, metalness: 0.3 });
  const height = num(params.height, 0.4);
  place(group, box(0.42, 0.04, 0.32, top), 0, height, 0);
  for (const sx of [-1, 1]) {
    place(group, box(0.03, height, 0.26, frame), sx * 0.17, height / 2, 0);
    place(group, box(0.42, 0.03, 0.04, frame), 0, height - 0.02, -0.13);
    place(group, box(0.42, 0.03, 0.04, frame), 0, 0.12, 0.13);
  }
  place(group, box(0.42, 0.03, 0.04, frame), 0, 0.08, -0.13);
  return group;
}

export function buildWoodenBowl(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const wood = makeMat(0xa4713f, { roughness: 0.62 });
  const inner = makeMat(0x875c33, { roughness: 0.7 });
  const radius = num(params.radius, 0.16);
  place(group, cyl(radius, radius * 0.7, 0.09, wood, 22), 0, 0.045, 0);
  place(group, cyl(radius * 0.9, radius * 0.9, 0.01, inner, 22), 0, 0.085, 0);
  return group;
}

export function buildSquiggleSculpture(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const stone = makeMat(0x2e2f33, { roughness: 0.62 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0.1, 0.12, 0.02),
    new THREE.Vector3(-0.04, 0.24, -0.02),
    new THREE.Vector3(0.09, 0.36, 0.02),
    new THREE.Vector3(-0.05, 0.46, 0),
  ]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.045, 10, false), stone));
  place(group, cyl(0.09, 0.1, 0.02, stone, 18), 0, 0.01, 0);
  return group;
}
