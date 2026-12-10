import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat, type KitOptions } from './helpers';

/**
 * World Asset Pack sheet 01 (interior structure): panelled interior doors,
 * an open timber stair with a single black handrail, and a black railing on
 * a timber step base. Soft bevels, matte finishes, sheet colours by default.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

function at(g: THREE.Object3D, m: THREE.Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material) =>
  new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)), mat);
const bx = (w: number, h: number, d: number, mat: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const OAK = 0xc48f58;
const BLACK = 0x1f2024;

/** Interior door: casing, leaf with one recessed tall panel, lever and hinges. */
export function buildInteriorDoor(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const c = new THREE.Color(opts.color ?? '#ecebe8');
  const dark = c.getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
  const leaf = makeMat(c, { roughness: 0.6 });
  const casing = makeMat(c.clone().offsetHSL(0, 0, dark ? 0.03 : -0.03), { roughness: 0.65 });
  const recess = makeMat(c.clone().offsetHSL(0, 0, dark ? -0.02 : -0.06), { roughness: 0.65 });
  const hw = makeMat(dark ? 0xb9bcc1 : BLACK, { roughness: 0.35, metalness: dark ? 0.8 : 0.3 });
  const w = num(params.width, 0.92), h = num(params.height, 2.08), cw = 0.075;
  // Casing (architrave) proud of the wall plane, leaf slightly recessed.
  for (const sx of [-1, 1]) at(g, rbox(cw, h + cw, 0.14, 0.012, casing), sx * (w / 2 + cw / 2), (h + cw) / 2, 0);
  at(g, rbox(w + 2 * cw, cw, 0.14, 0.012, casing), 0, h + cw / 2, 0);
  at(g, rbox(w, h, 0.045, 0.008, leaf), 0, h / 2, 0.01);
  // Recessed panel: a dark inset with a thin bevelled moulding round it.
  const pw = w - 0.26, ph = h - 0.42;
  at(g, bx(pw, ph, 0.01, recess), 0, h / 2 + 0.04, 0.03);
  const mould = 0.025;
  for (const sy of [-1, 1]) at(g, rbox(pw + mould, mould, 0.014, 0.004, leaf), 0, h / 2 + 0.04 + sy * (ph / 2), 0.036);
  for (const sx of [-1, 1]) at(g, rbox(mould, ph + mould, 0.014, 0.004, leaf), sx * (pw / 2), h / 2 + 0.04, 0.036);
  // Lever handle with a round rose, and two hinges on the opposite edge.
  const hx = w / 2 - 0.08, hy = 1.0;
  at(g, new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 14).rotateX(Math.PI / 2), hw), hx, hy, 0.04);
  at(g, new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 8).rotateX(Math.PI / 2), hw), hx, hy, 0.06);
  at(g, rbox(0.13, 0.018, 0.022, 0.008, hw), hx - 0.06, hy, 0.085);
  for (const y of [0.3, h - 0.3]) at(g, bx(0.012, 0.09, 0.03, hw), -w / 2 + 0.003, y, 0.02);
  return g;
}

/** Open stair: thick oak treads on two slim stringers, one black handrail. */
export function buildOpenStair(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const oak = makeMat(opts.color ?? OAK, { roughness: 0.78 });
  const stringer = makeMat(0xe6e3dd, { roughness: 0.8 });
  const rail = makeMat(BLACK, { roughness: 0.45, metalness: 0.3 });
  const steps = num(params.steps, 4), w = num(params.width, 1.1);
  const rise = 0.2, run = 0.3, t = 0.06;
  const z0 = (steps * run) / 2;
  for (let i = 0; i < steps; i++) {
    const y = rise * (i + 1);
    at(g, rbox(w, t, run + 0.03, 0.012, oak), 0, y - t / 2, z0 - run * (i + 0.5));
  }
  // Solid side stringers stepping up with the treads.
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 0; i < steps; i++) {
    shape.lineTo(-run * i, rise * (i + 1) - t);
    shape.lineTo(-run * (i + 1), rise * (i + 1) - t);
  }
  shape.lineTo(-run * steps, 0);
  shape.closePath();
  for (const sx of [-1, 1]) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
    geo.rotateY(-Math.PI / 2);
    const m = new THREE.Mesh(geo, stringer);
    at(g, m, sx * (w / 2 - 0.025) + 0.025, 0, z0);
  }
  // Single handrail on the right: a post at every tread, sloping rail, level top.
  const rx = w / 2 - 0.05;
  const posts: THREE.Vector3[] = [];
  for (let i = 0; i < steps; i += 1) posts.push(new THREE.Vector3(rx, rise * (i + 1), z0 - run * (i + 0.5)));
  for (const p of posts) at(g, new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 8), rail), p.x, p.y + 0.46, p.z);
  const a = posts[0].clone().add(new THREE.Vector3(0, 0.92, 0));
  const b = posts[posts.length - 1].clone().add(new THREE.Vector3(0, 0.92, 0));
  const len = a.distanceTo(b) + 0.06;
  const slope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 10), rail);
  slope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  slope.position.copy(a.clone().add(b).multiplyScalar(0.5));
  slope.castShadow = true;
  g.add(slope);
  at(g, new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 6), rail), a.x, a.y, a.z);
  at(g, new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 6), rail), b.x, b.y, b.z);
  return g;
}

/** Black railing standing on a two-tier timber step base. */
export function buildTimberBaseRail(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const oak = makeMat(opts.color ?? OAK, { roughness: 0.78 });
  const oakDark = makeMat(new THREE.Color(opts.color ?? OAK).offsetHSL(0, 0, -0.08), { roughness: 0.8 });
  const rail = makeMat(BLACK, { roughness: 0.45, metalness: 0.3 });
  const w = num(params.width, 1.7), d = num(params.depth, 0.7);
  const style = str(params.style, 'bars');
  // Base: a thick deck block with a lower step along the front.
  at(g, rbox(w, 0.2, d, 0.015, oak), 0, 0.1, -0.08);
  at(g, rbox(w, 0.1, 0.24, 0.015, oakDark), 0, 0.05, d / 2 + 0.04);
  for (let i = 0; i < 4; i++) at(g, bx(w + 0.002, 0.006, 0.002, oakDark), 0, 0.05 + i * 0.045, d / 2 - 0.08 + 0.001);
  // Rail: posts along the back and down the left return, top and mid rails.
  const top = 0.2 + 0.9, zb = -0.08 - d / 2 + 0.07, zf = -0.08 + d / 2 - 0.07;
  const n = 4;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.06 + (i / (n - 1)) * (w - 0.12);
    at(g, bx(0.035, 0.9, 0.035, rail), x, 0.2 + 0.45, zb);
  }
  at(g, bx(0.035, 0.9, 0.035, rail), -w / 2 + 0.06, 0.2 + 0.45, zf);
  at(g, rbox(w - 0.08, 0.04, 0.045, 0.012, rail), 0, top, zb);
  at(g, rbox(0.045, 0.04, zf - zb + 0.04, 0.012, rail), -w / 2 + 0.06, top, (zb + zf) / 2);
  if (style === 'bars') {
    for (const y of [0.55, 0.8]) {
      at(g, bx(w - 0.12, 0.022, 0.022, rail), 0, y, zb);
      at(g, bx(0.022, 0.022, zf - zb, rail), -w / 2 + 0.06, y, (zb + zf) / 2);
    }
  }
  return g;
}

/** Black bar railing: posts, a top rail and three horizontal bars. */
export function buildBarRail(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const rail = makeMat(opts.color ?? BLACK, { roughness: 0.45, metalness: 0.3 });
  const w = num(params.width, 3.8), h = num(params.height, 1.0);
  const posts = Math.max(2, Math.round(w / 1.25) + 1);
  for (let i = 0; i < posts; i++) {
    const x = -w / 2 + 0.03 + (i / (posts - 1)) * (w - 0.06);
    at(g, rbox(0.045, h, 0.045, 0.008, rail), x, h / 2, 0);
    at(g, rbox(0.1, 0.012, 0.1, 0.004, rail), x, 0.006, 0);
  }
  at(g, rbox(w, 0.05, 0.06, 0.014, rail), 0, h, 0);
  for (const y of [0.28, 0.5, 0.72]) at(g, rbox(w - 0.06, 0.022, 0.022, 0.006, rail), 0, y * h, 0);
  return g;
}
