import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat } from './helpers';

/**
 * Shared primitives for the World Asset Pack expansion kits: soft bevelled
 * boxes, lathe and tube helpers, puffy cushions and the sheet palette. Every
 * expansion builder uses these so the whole pack keeps one look: rounded
 * edges, matte materials, warm neutrals with pink/lavender/blue accents.
 */

export type Params = Record<string, any>;
export const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
export const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const UPV = new THREE.Vector3(0, 1, 0);

/** Sheet palette. */
export const C = {
  oak: '#c48f58',
  oakDark: '#a87443',
  walnut: '#7a5638',
  teak: '#b8864f',
  black: '#1f2024',
  charcoal: '#3e4046',
  graphite: '#4a4c51',
  chalk: '#ecebe8',
  white: '#f2f1ee',
  oat: '#d8cfc1',
  stone: '#bdb7ad',
  marble: '#e8e6e2',
  steel: '#b9bcc1',
  chrome: '#c9ccd1',
  brass: '#b59a63',
  pink: '#ee8fb0',
  blush: '#e6b7c4',
  lavender: '#a892cc',
  blue: '#7aa2d6',
  sky: '#a9c6e6',
  sage: '#8ea08a',
  terracotta: '#c0663f',
  leaf: '#3c6b2b',
  glass: '#cfe3ea',
};

export function mat(color: THREE.ColorRepresentation, rough = 0.7, metal = 0.04) {
  return makeMat(color as any, { roughness: rough, metalness: metal });
}
export const M = {
  oak: () => mat(C.oak, 0.62),
  walnut: () => mat(C.walnut, 0.6),
  black: () => mat(C.black, 0.5, 0.15),
  blackMetal: () => mat(C.black, 0.42, 0.45),
  chalk: () => mat(C.chalk, 0.75),
  white: () => mat(C.white, 0.7),
  steel: () => mat(C.steel, 0.32, 0.8),
  chrome: () => mat(C.chrome, 0.2, 0.9),
  brass: () => mat(C.brass, 0.3, 0.8),
  marble: () => mat(C.marble, 0.3),
  stone: () => mat(C.stone, 0.85),
  fabric: (c: THREE.ColorRepresentation) => mat(c, 0.94),
  glass: (opacity = 0.32) => makeMat(C.glass, { roughness: 0.06, metalness: 0.05, opacity }),
  glow: (c: THREE.ColorRepresentation, k = 1.4) => makeMat('#fff4e0', { roughness: 0.4, emissive: c as any, emissiveIntensity: k }),
};

export function shade(c: THREE.ColorRepresentation, dl: number, ds = 0) {
  return new THREE.Color(c as any).offsetHSL(0, ds, dl);
}

export function at<T extends THREE.Object3D>(g: THREE.Object3D, m: T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): T {
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  g.add(m);
  return m;
}

export const mesh = (geo: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(geo, m);
export const rbox = (w: number, h: number, d: number, r: number, m: THREE.Material, seg = 2) =>
  new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, Math.max(0.0005, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4))), m);
export const box = (w: number, h: number, d: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
export const cyl = (rt: number, rb: number, h: number, m: THREE.Material, seg = 24, open = false) =>
  new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), m);
export const sph = (r: number, m: THREE.Material, w = 16, h = 12) => new THREE.Mesh(new THREE.SphereGeometry(r, w, h), m);
export const tor = (r: number, t: number, m: THREE.Material, rs = 8, ts = 32, arc = Math.PI * 2) =>
  new THREE.Mesh(new THREE.TorusGeometry(r, t, rs, ts, arc), m);
export const lathe = (pts: Array<[number, number]>, m: THREE.Material, seg = 32) => {
  const l = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), m);
  return l;
};

/** Cylinder between two points. */
export function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 10) {
  const d = b.clone().sub(a);
  const c = cyl(r, r, d.length(), m, seg);
  c.quaternion.setFromUnitVectors(UPV, d.normalize());
  c.position.copy(a.clone().add(b).multiplyScalar(0.5));
  c.castShadow = true;
  g.add(c);
  return c;
}

/** Tube through points (Catmull-Rom). */
export function tube(g: THREE.Object3D, pts: THREE.Vector3[], r: number, m: THREE.Material, segs = 32, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.2);
  const t = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, r, 8, closed), m);
  t.castShadow = true;
  g.add(t);
  return t;
}

/** Plump cushion: squared superellipsoid puffed in the middle (w x h x d, centred). */
export function puffy(w: number, h: number, d: number, m: THREE.Material, roundness = 0.28, puff = 0.35) {
  const g = new THREE.SphereGeometry(1, 28, 18);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const sp = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < pos.count; i++) {
    const x = sp(pos.getX(i), roundness), y = sp(pos.getY(i), roundness * 1.6), z = sp(pos.getZ(i), roundness);
    const k = (1 - puff * Math.pow(Math.abs(x), 3)) * (1 - puff * Math.pow(Math.abs(z), 3));
    pos.setXYZ(i, (x * w) / 2, (y * h * k) / 2, (z * d) / 2);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}

/** Four legs inset from a footprint. */
export function legs4(g: THREE.Object3D, w: number, d: number, h: number, inset: number, make: () => THREE.Object3D) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, make(), sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset));
}

/** Tapered round leg (bottom at y=0). */
export function taperLeg(h: number, r0: number, r1: number, m: THREE.Material) {
  const l = cyl(r1, r0, h, m, 12);
  return l;
}

/** Books row: a run of upright books with varied heights and colours. */
export function books(g: THREE.Object3D, x0: number, x1: number, y: number, z: number, depth: number, seed = 1, maxH = 0.26) {
  const cols = [C.charcoal, C.oat, C.blush, C.sage, C.sky, '#9c7a5a', C.lavender, C.chalk, '#2f3d55'];
  let x = x0;
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  while (x < x1 - 0.02) {
    const t = 0.02 + rnd() * 0.025;
    const h = maxH * (0.72 + rnd() * 0.28);
    if (x + t > x1) break;
    const lean = rnd() < 0.08 ? 0.18 : 0;
    at(g, box(t, h, depth * (0.8 + rnd() * 0.2), mat(cols[Math.floor(rnd() * cols.length)], 0.85)), x + t / 2, y + h / 2, z, 0, 0, lean);
    x += t + 0.002 + (lean ? 0.03 : 0);
  }
}

/** Mark glowing materials for the fixture/emissive animation system. */
export function glows(g: THREE.Object3D, mats: THREE.Material[]) {
  g.userData.emissiveMats = mats;
}
