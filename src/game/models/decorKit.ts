import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat, type KitOptions } from './helpers';
import { Bucket, cluster, flush, flushShades, leafMat, range, rng, shadeBuckets, UP } from './nature';

/**
 * World Asset Pack sheet 06 (plants & decor): full, leafy houseplants with
 * real leaf shapes (fiddle-leaf, split monstera, sword snake-plant blades,
 * fern fronds), a hanging pothos, box speakers and a low side table.
 * Leaves are merged into one mesh per shade, seeded for stable previews.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Rand = () => number;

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

/* ───────────────────────────── Leaf geometry ───────────────────────────── */

/**
 * Leaf from an outline (XY, base at origin, tip +Y), bent along its length and
 * folded at the midrib. Stored double-wound with one shared normal so it reads
 * from both sides with a front-face material.
 */
function leafGeo(outline: THREE.Vector2[], len: number, droop: number, fold: number) {
  const shape = new THREE.Shape(outline);
  const flat = new THREE.ShapeGeometry(shape, 1).toNonIndexed();
  const p = flat.attributes.position as THREE.BufferAttribute;
  const pos: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const t = y / len;
    pos.push(x, y, fold * Math.abs(x) - droop * t * t);
  }
  const out: number[] = [];
  for (let i = 0; i < pos.length; i += 9) {
    out.push(...pos.slice(i, i + 9));
    out.push(...pos.slice(i, i + 3), ...pos.slice(i + 6, i + 9), ...pos.slice(i + 3, i + 6));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

/** Outline sampled from a width profile w(t), t = 0 base .. 1 tip, with optional edge notches. */
function outline(len: number, width: (t: number) => number, steps = 14, notches: number[] = [], notchDepth = 0.6) {
  const right: THREE.Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let w = width(t);
    for (const n of notches) if (Math.abs(t - n) < 0.5 / steps) w *= 1 - notchDepth;
    right.push(new THREE.Vector2(w / 2, t * len));
  }
  const left = right.slice(1, -1).reverse().map((v) => new THREE.Vector2(-v.x, v.y));
  return [new THREE.Vector2(0, 0), ...right.slice(1), ...left];
}

const tmpM = new THREE.Matrix4();
const basis = (dir: THREE.Vector3, roll: number) => {
  const y = dir.clone().normalize();
  let x = new THREE.Vector3().crossVectors(y, UP);
  if (x.lengthSq() < 1e-4) x = V(1, 0, 0);
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  return m.premultiply(new THREE.Matrix4().makeRotationAxis(y, roll));
};

/** Place a leaf whose tip points along dir and whose face looks mostly up. */
function putLeaf(b: Bucket, geo: THREE.BufferGeometry, p: THREE.Vector3, dir: THREE.Vector3, scale: number, roll = 0) {
  tmpM.copy(basis(dir, roll));
  tmpM.scale(V(scale, scale, scale));
  tmpM.setPosition(p);
  const n = dir.clone().normalize().multiplyScalar(0.5).add(V(0, 0.9, 0)).normalize();
  b.add(geo, tmpM, n);
}

function stem(b: Bucket, a: THREE.Vector3, c: THREE.Vector3, r: number) {
  const d = c.clone().sub(a);
  const g = new THREE.CylinderGeometry(r * 0.7, r, d.length(), 5);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
  b.add(g, new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), q, V(1, 1, 1)));
}

/** Pot from a lathe profile: tapered body, soft rounded rim, soil disc. */
function pot(g: THREE.Group, rTop: number, rBot: number, h: number, color: THREE.ColorRepresentation, rough = 0.85) {
  const mat = makeMat(color, { roughness: rough });
  const pts = [V(0, 0, 0), V(rBot - 0.015, 0, 0), V(rBot, 0.015, 0), V(rTop, h - 0.02, 0), V(rTop - 0.004, h, 0), V(rTop - 0.022, h, 0), V(rTop - 0.026, h - 0.03, 0)].map(
    (v) => new THREE.Vector2(v.x, v.y)
  );
  at(g, new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat), 0, 0, 0);
  at(g, new THREE.Mesh(new THREE.CircleGeometry(rTop - 0.024, 24).rotateX(-Math.PI / 2), makeMat(0x3a2a1e, { roughness: 1 })), 0, h - 0.03, 0);
  return h - 0.03;
}

function greens(color: string | undefined, fallback: string) {
  const c = new THREE.Color(color ?? fallback);
  return {
    dark: new Bucket(leafMat(c.clone().offsetHSL(0, 0.02, -0.07))),
    mid: new Bucket(leafMat(c)),
    light: new Bucket(leafMat(c.clone().offsetHSL(-0.015, 0.04, 0.07))),
  };
}
const pick = (r: Rand, s: ReturnType<typeof greens>, bias = 0) => {
  const v = r() + bias;
  return v > 0.66 ? s.light : v < 0.3 ? s.dark : s.mid;
};

/* ───────────────────────────── Plants ───────────────────────────── */

function fiddleLeaf(g: THREE.Group, top: number, color: string | undefined) {
  const r = rng(601);
  const s = greens(color, '#3c6b2b');
  const bark = new Bucket(makeMat(0x6b4a33, { roughness: 0.9 }), false);
  const len = 0.36;
  const geo = leafGeo(outline(len, (t) => 0.27 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)), 0.7) * (0.75 + 0.35 * t)), len, 0.05, 0.25);
  // Two or three stems rising from the pot, leaves spiralling up each.
  const trunks = [V(-0.05, 1.18, 0.03), V(0.06, 1.36, -0.03), V(-0.08, 0.98, -0.07), V(0.09, 1.05, 0.08)];
  for (const tip of trunks) {
    const base = V(0, top, 0);
    stem(bark, base, tip, 0.018);
    const n = Math.round((tip.y - top) * 24);
    for (let i = 0; i < n; i++) {
      const t = 0.25 + (i / n) * 0.78;
      const p = base.clone().lerp(tip, Math.min(1, t));
      const az = i * 2.4 + r();
      const out = range(r, 0.9, 1.5) * (1.2 - t * 0.5);
      const dir = V(Math.cos(az) * out, range(r, 0.35, 0.9), Math.sin(az) * out);
      putLeaf(pick(r, s, (t - 0.5) * 0.4), geo, p, dir, range(r, 0.85, 1.15) * (1.1 - t * 0.25), range(r, -0.4, 0.4));
    }
    putLeaf(s.light, geo, tip, V(0.05, 1, 0.05), 0.9);
  }
  flush(g, bark, s.dark, s.mid, s.light);
}

function monstera(g: THREE.Group, top: number, color: string | undefined) {
  const r = rng(613);
  const s = greens(color, '#2f622c');
  const stems = new Bucket(makeMat(0x4f7a37, { roughness: 0.8 }), false);
  const len = 0.5;
  const geo = leafGeo(
    outline(len, (t) => 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)), 0.75) * (t < 0.12 ? 0.6 + t * 3 : 1), 26, [0.22, 0.32, 0.42, 0.52, 0.62, 0.72, 0.82], 0.72),
    len,
    0.08,
    0.12
  );
  for (let i = 0; i < 10; i++) {
    const az = i * 2.39996 + range(r, -0.2, 0.2);
    const reach = range(r, 0.16, 0.34);
    const h = range(r, 0.5, 0.95);
    const tip = V(Math.cos(az) * reach, top + h, Math.sin(az) * reach);
    const mid = V(Math.cos(az) * reach * 0.3, top + h * 0.7, Math.sin(az) * reach * 0.3);
    stem(stems, V(0, top, 0), mid, 0.009);
    stem(stems, mid, tip, 0.008);
    const dir = V(Math.cos(az) * 0.8, range(r, 0.45, 0.95), Math.sin(az) * 0.8);
    putLeaf(pick(r, s), geo, tip.clone().add(V(0, -0.02, 0)), dir, range(r, 0.85, 1.15), range(r, -0.3, 0.3));
  }
  flush(g, stems, s.dark, s.mid, s.light);
}

function snakePlant(g: THREE.Group, top: number, color: string | undefined) {
  const r = rng(619);
  const s = greens(color, '#2e5a2a');
  const edge = new Bucket(leafMat('#c9c05a'));
  const band = new Bucket(leafMat(new THREE.Color(color ?? '#2e5a2a').offsetHSL(0, 0, 0.1)));
  for (let i = 0; i < 13; i++) {
    const len = range(r, 0.45, 0.78);
    const wid = range(r, 0.055, 0.075);
    const prof = (t: number) => wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.6);
    const blade = leafGeo(outline(len, prof, 10), len, 0.03, 0.4);
    const rim = leafGeo(outline(len * 1.01, (t) => prof(t) * 1.22 + 0.004, 10), len * 1.01, 0.03, 0.4);
    const az = range(r, 0, Math.PI * 2), rr = range(r, 0, 0.09);
    const p = V(Math.cos(az) * rr, top - 0.02, Math.sin(az) * rr);
    const dir = V(Math.cos(az) * range(r, 0.05, 0.3), 1, Math.sin(az) * range(r, 0.05, 0.3));
    const roll = range(r, 0, Math.PI);
    tmpM.copy(basis(dir, roll)).setPosition(p);
    const n = V(Math.cos(az), 0.6, Math.sin(az)).normalize();
    edge.add(rim, tmpM.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.003)), n);
    (i % 3 ? s.dark : s.mid).add(blade, tmpM, n);
    // Pale cross-bands on the blade face.
    for (let k = 1; k < 6; k++) {
      const t = k / 6.5;
      const bandGeo = new THREE.PlaneGeometry(prof(t) * 1.6, 0.012);
      bandGeo.translate(0, t * len, 0.0015 + 0.4 * prof(t) * 0.2);
      band.add(bandGeo, tmpM, n);
    }
  }
  flush(g, edge, s.dark, s.mid, band);
}

function succulent(g: THREE.Group, top: number, color: string | undefined) {
  const r = rng(631);
  const s = greens(color, '#4f7f38');
  const leaf = new THREE.ConeGeometry(0.03, 0.085, 5);
  leaf.translate(0, 0.0425, 0);
  leaf.scale(1, 1, 0.6);
  for (let i = 0; i < 26; i++) {
    const az = i * 2.39996;
    const ring = i / 26;
    const tilt = 0.15 + ring * 0.9;
    const dir = V(Math.cos(az) * tilt, 1, Math.sin(az) * tilt).normalize();
    const p = V(Math.cos(az) * ring * 0.035, top + 0.005, Math.sin(az) * ring * 0.035);
    const sc = 0.65 + ring * 0.55;
    tmpM.copy(basis(dir, az)).scale(V(sc, sc, sc)).setPosition(p);
    pick(r, s, 0.25 - ring * 0.4).add(leaf, tmpM, dir.clone().add(V(0, 0.8, 0)).normalize());
  }
  flush(g, s.dark, s.mid, s.light);
}

function bushyPlant(g: THREE.Group, top: number, color: string | undefined, seed: number, count: number, len: number, reach: number) {
  const r = rng(seed);
  const s = greens(color, '#3d7a2c');
  const stems = new Bucket(makeMat(0x4c7434, { roughness: 0.8 }), false);
  const geo = leafGeo(outline(len, (t) => len * 0.62 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)), 0.8) * (1.1 - t * 0.3)), len, len * 0.25, 0.3);
  for (let i = 0; i < count; i++) {
    const az = i * 2.39996 + range(r, -0.2, 0.2);
    const k = Math.sqrt((i + 1) / count);
    const h = range(r, 0.05, 0.22) + (1 - k) * 0.12;
    const out = reach * k;
    const p = V(Math.cos(az) * out * 0.55, top + h, Math.sin(az) * out * 0.55);
    stem(stems, V(Math.cos(az) * 0.02, top, Math.sin(az) * 0.02), p, 0.005);
    const dir = V(Math.cos(az) * (0.4 + k), 0.9 - k * 0.6, Math.sin(az) * (0.4 + k));
    putLeaf(pick(r, s, (1 - k) * 0.3), geo, p, dir, range(r, 0.85, 1.15), range(r, -0.4, 0.4));
  }
  flush(g, stems, s.dark, s.mid, s.light);
}

function fern(g: THREE.Group, top: number, color: string | undefined) {
  const r = rng(659);
  const s = greens(color, '#4d8a30');
  const rach = new Bucket(leafMat(new THREE.Color(color ?? '#4d8a30').offsetHSL(0, 0, -0.05)));
  const pinna = leafGeo(outline(1, (t) => 0.32 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)), 4), 1, 0, 0.15);
  for (let f = 0; f < 15; f++) {
    const az = f * 2.39996 + range(r, -0.15, 0.15);
    const lift = range(r, 0.45, 1.25);
    const L = range(r, 0.34, 0.48);
    // Frond rises then arches over: quadratic curve.
    const p0 = V(0, top, 0);
    const p1 = V(Math.cos(az) * L * 0.35, top + L * lift * 0.75, Math.sin(az) * L * 0.35);
    const p2 = V(Math.cos(az) * L * 0.85, top + L * lift * 0.45, Math.sin(az) * L * 0.85);
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    const segs = 14;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const a = curve.getPoint(t), tan = curve.getTangent(t);
      stem(rach, curve.getPoint((i - 1) / segs), a, 0.003);
      if (t < 0.15) continue;
      const side = new THREE.Vector3().crossVectors(tan, UP).normalize();
      const plen = 0.085 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) + 0.012;
      for (const sd of [-1, 1]) {
        const dir = side.clone().multiplyScalar(sd).add(tan.clone().multiplyScalar(0.55)).add(V(0, 0.15, 0));
        putLeaf(pick(r, s, (t - 0.5) * 0.3), pinna, a, dir, plen, 0);
      }
    }
    void L;
  }
  flush(g, rach, s.dark, s.mid, s.light);
}

export function buildDecorPlant(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const variant = str(params.variant, 'potted');
  const color = opts.color;
  if (variant === 'fig') fiddleLeaf(g, pot(g, 0.17, 0.14, 0.3, params.pot ?? '#e6e1d8'), color);
  else if (variant === 'monstera') monstera(g, pot(g, 0.2, 0.15, 0.28, params.pot ?? '#c0663f'), color);
  else if (variant === 'snake') snakePlant(g, pot(g, 0.16, 0.13, 0.27, params.pot ?? '#232427', 0.7), color);
  else if (variant === 'succulent') succulent(g, pot(g, 0.1, 0.08, 0.13, params.pot ?? '#8e8d8a'), color);
  else if (variant === 'fern') fern(g, pot(g, 0.14, 0.13, 0.25, params.pot ?? '#232427', 0.7), color);
  else bushyPlant(g, pot(g, 0.17, 0.14, 0.27, params.pot ?? '#e6e1d8'), color, 641, 30, 0.15, 0.36);
  g.scale.setScalar(num(params.scale, 1));
  return g;
}

/** Hanging pothos: bowl pot on three black cords, mounded and trailing vines. */
export function buildDecorHangingPlant(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const r = rng(673);
  const s = greens(opts.color, '#3f7d2d');
  const vine = new Bucket(leafMat('#4a7a32'));
  const cord = makeMat(0x1f2024, { roughness: 0.5 });
  const hang = num(params.hang, 1.7); // underside of the pot
  const potH = 0.18, rTop = 0.18;
  const potG = new THREE.Group();
  const top = pot(potG, rTop, 0.1, potH, params.pot ?? '#b9a48f');
  potG.position.y = hang;
  g.add(potG);
  const hook = hang + 0.42;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const p = V(Math.cos(a) * rTop * 0.95, hang + potH - 0.01, Math.sin(a) * rTop * 0.95);
    const d = V(0, hook, 0).sub(p);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, d.length(), 4), cord);
    m.quaternion.setFromUnitVectors(UP, d.clone().normalize());
    m.position.copy(p.clone().add(V(0, hook, 0)).multiplyScalar(0.5));
    g.add(m);
  }
  at(g, new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 16, Math.PI * 1.5), cord), 0, hook + 0.035, 0, 0, 0, -Math.PI / 4);
  const len = 0.075;
  const heart = leafGeo(outline(len, (t) => len * 0.85 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)), 0.7)), len, 0.01, 0.2);
  // Mound on top of the pot.
  const y0 = hang + top;
  for (let i = 0; i < 46; i++) {
    const az = range(r, 0, Math.PI * 2), rr = Math.sqrt(r()) * rTop * 1.05;
    const p = V(Math.cos(az) * rr, y0 + 0.02 + (1 - rr / rTop) * 0.07 + r() * 0.03, Math.sin(az) * rr);
    putLeaf(pick(r, s, 0.1), heart, p, V(Math.cos(az) * 0.8, 0.6, Math.sin(az) * 0.8), range(r, 0.8, 1.2), range(r, -0.5, 0.5));
  }
  // Trailing vines spilling over the rim.
  for (let v = 0; v < 9; v++) {
    const az = (v / 9) * Math.PI * 2 + range(r, -0.2, 0.2);
    const drop = range(r, 0.35, 0.95);
    let p = V(Math.cos(az) * rTop, y0 + 0.02, Math.sin(az) * rTop);
    const steps = Math.round(drop / 0.06);
    for (let i = 0; i < steps; i++) {
      const out = Math.max(0, 0.04 - i * 0.008);
      const n = p.clone().add(V(Math.cos(az) * out + range(r, -0.012, 0.012), -0.06, Math.sin(az) * out + range(r, -0.012, 0.012)));
      stem(vine, p, n, 0.003);
      if (i % 2 === 0) {
        const side = (i / 2) % 2 ? 1 : -1;
        const dir = V(Math.cos(az + side * 1.2), -0.3, Math.sin(az + side * 1.2));
        putLeaf(pick(r, s), heart, n, dir, range(r, 0.75, 1.05), 0);
      }
      p = n;
    }
  }
  flush(g, vine, s.dark, s.mid, s.light);
  return g;
}

/* ───────────────────────────── Speakers & table ───────────────────────────── */

/** Box speaker: soft-cornered black cabinet, cloth grille, base slot. */
export function buildDecorSpeaker(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const c = new THREE.Color(opts.color ?? '#232427');
  const cab = makeMat(c, { roughness: 0.55 });
  const grille = makeMat(c.clone().offsetHSL(0, 0, -0.03), { roughness: 0.95 });
  const slot = makeMat(0x0c0c0e, { roughness: 0.9 });
  const h = num(params.height, 0.42), w = num(params.width, h * 0.62), d = num(params.depth, h * 0.7);
  at(g, rbox(w, h, d, 0.025, cab), 0, h / 2, 0);
  at(g, rbox(w - 0.03, h - 0.08, 0.012, 0.01, grille), 0, h / 2 + 0.025, d / 2 + 0.002);
  at(g, rbox(w * 0.5, 0.012, 0.01, 0.004, slot), 0, 0.03, d / 2 + 0.001);
  return g;
}

/** Low side table: black slab frame with a walnut top and a black tray on it. */
export function buildDecorLowTable(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const wood = makeMat(opts.color ?? '#8a5634', { roughness: 0.7 });
  const black = makeMat(0x1f2024, { roughness: 0.55 });
  const w = num(params.width, 0.6), d = num(params.depth, 0.36), h = num(params.height, 0.38);
  for (const sx of [-1, 1]) at(g, rbox(0.06, h - 0.04, d, 0.012, black), sx * (w / 2 - 0.03), (h - 0.04) / 2, 0);
  at(g, rbox(w, 0.04, d, 0.012, black), 0, h - 0.06, 0);
  at(g, rbox(w + 0.03, 0.035, d + 0.03, 0.012, wood), 0, h - 0.02, 0);
  at(g, rbox(w * 0.55, 0.06, d * 0.6, 0.01, black), -w * 0.1, h + 0.03, -d * 0.1);
  return g;
}

/** Round wall clock: thick black rim, white face, black ticks and hands (back at z = 0). */
export function buildDecorWallClock(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const R = num(params.radius, 0.2);
  const rim = makeMat(opts.color ?? '#1f2024', { roughness: 0.5 });
  const face = makeMat(0xf4f2ee, { roughness: 0.7 });
  const ink = makeMat(0x1a1b1e, { roughness: 0.5 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 0.02, 0.026, 12, 48), rim);
  at(g, ring, 0, 0, 0.035);
  at(g, new THREE.Mesh(new THREE.CylinderGeometry(R - 0.03, R - 0.03, 0.04, 48).rotateX(Math.PI / 2), face), 0, 0, 0.02);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    const len = big ? 0.035 : 0.022;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.008 : 0.005, len, 0.004), ink);
    const rr = R - 0.05 - len / 2;
    at(g, tick, Math.sin(a) * rr, Math.cos(a) * rr, 0.042, 0, 0, -a);
  }
  const hand = (len: number, w: number, a: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.004), ink);
    m.geometry.translate(0, len / 2 - 0.012, 0);
    at(g, m, 0, 0, z, 0, 0, -a);
  };
  hand(R * 0.5, 0.012, (10 / 12) * Math.PI * 2, 0.046);
  hand(R * 0.72, 0.008, (2 / 12) * Math.PI * 2, 0.05);
  at(g, new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 12).rotateX(Math.PI / 2), ink), 0, 0, 0.052);
  return g;
}
