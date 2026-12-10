import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMat, type KitOptions } from './helpers';

/**
 * World Asset Pack sheet 10 (nature): stylized leafy foliage.
 *
 * Canopies are built from leaf clusters: each cluster is a dark core that
 * stops see-through plus a shell of small folded leaf cards, so silhouettes
 * break up into leaves instead of reading as smooth blobs. Leaves are merged
 * into one mesh per shade so a tree stays at a handful of draw calls.
 * Everything is seeded, so a model (and its preview) is identical every build.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Rand = () => number;
const range = (r: Rand, a: number, b: number) => a + (b - a) * r();

function randomDir(r: Rand, upBias = 0) {
  const u = r() * 2 - 1;
  const t = r() * Math.PI * 2;
  const s = Math.sqrt(1 - u * u);
  return V(s * Math.cos(t), u + upBias, s * Math.sin(t)).normalize();
}

/** Pointed leaf card (a diamond) in the XY plane, tip at +Y, base at the origin. */
function leafCard(len: number, wid: number) {
  const pos = [0, 0, 0, -wid / 2, len * 0.42, 0, wid / 2, len * 0.42, 0, 0, len, 0];
  // Both windings are stored so the leaf shows from either side with a
  // front-face material, which keeps the shared outward normal on both faces.
  const idx = [0, 2, 1, 1, 2, 3, 0, 1, 2, 1, 3, 2];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.leaf = true;
  return g;
}

/** Collects geometry per shade, then merges it into one mesh per shade. */
class Bucket {
  parts: THREE.BufferGeometry[] = [];
  constructor(public mat: THREE.Material, public foliage = true) {}
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, normal?: THREE.Vector3) {
    const c = g.clone();
    c.applyMatrix4(m);
    // Strip attributes that differ between primitives so they merge cleanly.
    for (const k of Object.keys(c.attributes)) if (k !== 'position' && k !== 'normal') c.deleteAttribute(k);
    const flat = c.index ? c.toNonIndexed() : c;
    // Loose leaves and blades without a cluster shade as if lit from above.
    if (!normal && g.userData.leaf) normal = SKY;
    if (normal) {
      // Stylized foliage shading: every leaf takes its cluster's outward normal,
      // so a canopy shades as soft volumes while the silhouette stays leafy.
      const n = flat.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < n.count; i++) n.setXYZ(i, normal.x, normal.y, normal.z);
    }
    this.parts.push(flat);
  }
  mesh() {
    if (!this.parts.length) return null;
    const merged = mergeGeometries(this.parts, false);
    if (!merged) return null;
    const m = new THREE.Mesh(merged, this.mat);
    m.castShadow = true;
    // Foliage skips self-shadowing: a dense canopy would otherwise go black inside.
    m.receiveShadow = !this.foliage;
    return m;
  }
}

function leafMat(color: THREE.ColorRepresentation) {
  return makeMat(color, { roughness: 0.78, metalness: 0 });
}

/** Three greens from one swatch: shadowed interior, mid and sunlit top. */
function greens(base: string | undefined, fallback = '#4c7a2e') {
  const c = new THREE.Color(base ?? fallback);
  return {
    dark: c.clone().offsetHSL(0.005, 0.02, -0.11),
    mid: c.clone(),
    light: c.clone().offsetHSL(-0.02, 0.04, 0.1),
  };
}

type Shades = { dark: Bucket; mid: Bucket; light: Bucket; core: Bucket };

function shadeBuckets(base: string | undefined, fallback?: string): Shades {
  const g = greens(base, fallback);
  return {
    dark: new Bucket(leafMat(g.dark)),
    mid: new Bucket(leafMat(g.mid)),
    light: new Bucket(leafMat(g.light)),
    core: new Bucket(makeMat(g.dark.clone().lerp(g.mid, 0.4), { roughness: 0.9 })),
  };
}

const UP = V(0, 1, 0);
const SKY = V(0.15, 1, 0.25).normalize();
const tmpQ = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();

/** One leaf cluster: a dark core plus a shell of leaves pointing outward. */
function cluster(
  s: Shades,
  r: Rand,
  center: THREE.Vector3,
  radius: number,
  opts: { leaves?: number; leafLen?: number; leafWid?: number; squash?: number; core?: boolean; sunY?: number } = {}
) {
  const count = opts.leaves ?? Math.round(22 + radius * radius * 250);
  const len = opts.leafLen ?? 0.16;
  const wid = opts.leafWid ?? len * 0.62;
  const squash = opts.squash ?? 0.85;
  const leaf = leafCard(len, wid);
  if (opts.core !== false) {
    const core = new THREE.IcosahedronGeometry(radius * 0.78, 1);
    tmpM.compose(center, new THREE.Quaternion(), V(1, squash, 1));
    s.core.add(core, tmpM);
  }
  const sunY = opts.sunY ?? center.y;
  for (let i = 0; i < count; i++) {
    const dir = randomDir(r, 0.15);
    const p = center.clone().add(V(dir.x * radius, dir.y * radius * squash, dir.z * radius).multiplyScalar(range(r, 0.72, 1.02)));
    // Leaf points outward and slightly up, rolled randomly about its axis.
    const out = dir.clone().add(V(range(r, -0.5, 0.5), range(r, 0.1, 0.6), range(r, -0.5, 0.5))).normalize();
    tmpQ.setFromUnitVectors(UP, out);
    const roll = new THREE.Quaternion().setFromAxisAngle(out, r() * Math.PI * 2);
    const q = roll.multiply(tmpQ);
    const sc = range(r, 0.75, 1.2);
    tmpM.compose(p, q, V(sc, sc, sc));
    const light = dir.y * 0.8 + (p.y - sunY) * 0.6 + range(r, -0.45, 0.45);
    const b = light > 0.35 ? s.light : light < -0.3 ? s.dark : s.mid;
    b.add(leaf, tmpM, dir.clone().multiplyScalar(0.7).add(V(0, 0.75, 0)).normalize());
  }
}

function flush(group: THREE.Group, ...buckets: Bucket[]) {
  for (const b of buckets) {
    const m = b.mesh();
    if (m) group.add(m);
  }
}
function flushShades(group: THREE.Group, s: Shades) {
  flush(group, s.core, s.dark, s.mid, s.light);
}

/** Tapered limb between two points, merged into the bark bucket. */
function limb(b: Bucket, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1: number, seg = 8) {
  const dir = c.clone().sub(a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, false);
  tmpQ.setFromUnitVectors(UP, dir.normalize());
  tmpM.compose(a.clone().add(c).multiplyScalar(0.5), tmpQ, V(1, 1, 1));
  b.add(g, tmpM);
  const joint = new THREE.SphereGeometry(r1, seg, 4);
  tmpM.compose(c, new THREE.Quaternion(), V(1, 1, 1));
  b.add(joint, tmpM);
}

function barkMat(color = 0x6b4a30) {
  return makeMat(color, { roughness: 0.92 });
}

/* ───────────────────────────── Trees ───────────────────────────── */

export function buildNatureTree(params: Params, opts: KitOptions) {
  const variant = str(params.variant, 'broadleaf');
  if (variant === 'palm') return buildPalm(params, opts, false);
  if (variant === 'cycad') return buildPalm(params, opts, true);
  const group = new THREE.Group();
  const r = rng(variant === 'broadleaf' ? 11 : variant === 'oval' ? 23 : 37);
  const scale = num(params.scale, 1);
  const s = shadeBuckets(opts.color);
  const bark = new Bucket(barkMat(0x6e4b31), false);

  const cfg = {
    broadleaf: { trunkH: 1.35, trunkR: 0.15, w: 1.55, h: 1.3, cy: 2.85, clusters: 30, cr: [0.5, 0.72], branches: 5 },
    oval: { trunkH: 1.45, trunkR: 0.12, w: 0.92, h: 1.6, cy: 3.15, clusters: 24, cr: [0.4, 0.56], branches: 4 },
    young: { trunkH: 1.4, trunkR: 0.07, w: 0.72, h: 1.15, cy: 2.65, clusters: 18, cr: [0.22, 0.34], branches: 5 },
  }[variant as 'broadleaf' | 'oval' | 'young'] ?? { trunkH: 1.6, trunkR: 0.15, w: 1.65, h: 1.45, cy: 3.05, clusters: 26, cr: [0.45, 0.7], branches: 5 };

  // Trunk with a slight root flare, then branches forking up into the crown.
  const base = V(0, 0, 0);
  const fork = V(0.04, cfg.trunkH, 0.02);
  limb(bark, V(0, -0.02, 0), V(0, 0.18, 0), cfg.trunkR * 1.45, cfg.trunkR * 1.05, 10);
  limb(bark, V(0, 0.18, 0), fork, cfg.trunkR * 1.05, cfg.trunkR * 0.8, 10);
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < cfg.branches; i++) {
    const a = (i / cfg.branches) * Math.PI * 2 + range(r, -0.3, 0.3);
    const spread = cfg.w * range(r, 0.42, 0.6);
    const mid = V(Math.cos(a) * spread * 0.45, cfg.trunkH + (cfg.cy - cfg.trunkH) * 0.55, Math.sin(a) * spread * 0.45);
    const tip = V(Math.cos(a) * spread, cfg.cy + range(r, -0.1, 0.45) * cfg.h, Math.sin(a) * spread);
    limb(bark, fork, mid, cfg.trunkR * 0.62, cfg.trunkR * 0.42, 7);
    limb(bark, mid, tip, cfg.trunkR * 0.42, cfg.trunkR * 0.18, 6);
    tips.push(tip);
  }
  // Leader up the middle.
  limb(bark, fork, V(0, cfg.cy + cfg.h * 0.5, 0), cfg.trunkR * 0.6, cfg.trunkR * 0.15, 7);
  void base;

  // Crown: clusters spread over an ellipsoid, plus one on every branch tip.
  const centers: Array<[THREE.Vector3, number]> = [];
  for (const t of tips) centers.push([t, range(r, cfg.cr[0], cfg.cr[1])]);
  for (let i = 0; i < cfg.clusters; i++) {
    const d = randomDir(r, 0.1);
    const k = Math.cbrt(range(r, 0.35, 1));
    const c = V(d.x * cfg.w * k, cfg.cy + d.y * cfg.h * k * 0.9, d.z * cfg.w * k);
    if (c.y < cfg.trunkH + 0.35) c.y = cfg.trunkH + 0.35 + r() * 0.2;
    centers.push([c, range(r, cfg.cr[0], cfg.cr[1])]);
  }
  const leafLen = variant === 'young' ? 0.19 : 0.26;
  for (const [c, rad] of centers) {
    cluster(s, r, c, rad, { leafLen, squash: 0.82, sunY: cfg.cy, core: variant !== 'young' || rad > 0.26 });
  }
  flushShades(group, s);
  flush(group, bark);
  group.scale.setScalar(scale);
  return group;
}

function buildPalm(params: Params, opts: KitOptions, dwarf: boolean) {
  const group = new THREE.Group();
  const r = rng(dwarf ? 71 : 53);
  const s = shadeBuckets(opts.color, '#4f8a2c');
  const bark = new Bucket(barkMat(dwarf ? 0x6a4a2e : 0x7c5b3c), false);
  const ring = new Bucket(barkMat(dwarf ? 0x55391f : 0x5f432a), false);
  const height = num(params.height, dwarf ? 0.4 : 4.4);
  // Gently curved trunk, built as stacked tapered segments with ring bands.
  const segs = dwarf ? 3 : 14;
  const curve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(dwarf ? 0 : 0.12, height * 0.5, 0), V(dwarf ? 0.02 : 0.05, height, dwarf ? 0 : 0.04));
  const r0 = dwarf ? 0.11 : 0.28;
  const r1 = dwarf ? 0.08 : 0.19;
  for (let i = 0; i < segs; i++) {
    const a = curve.getPoint(i / segs);
    const b = curve.getPoint((i + 1) / segs);
    const ra = r0 + (r1 - r0) * (i / segs);
    const rb = r0 + (r1 - r0) * ((i + 1) / segs);
    limb(bark, a, b, ra, rb * 0.92, 10);
    const band = new THREE.TorusGeometry(rb * 0.97, rb * 0.09, 5, 14);
    const dir = b.clone().sub(a).normalize();
    tmpQ.setFromUnitVectors(V(0, 0, 1), dir);
    tmpM.compose(b, tmpQ, V(1, 1, 1));
    ring.add(band, tmpM);
  }
  const top = curve.getPoint(1);
  // Crown of arching fronds: a rachis with paired, drooping leaflets.
  const fronds = dwarf ? 24 : 16;
  const frondLen = dwarf ? 0.78 : 2.0;
  const leaflet = leafCard(1, 1);
  for (let f = 0; f < fronds; f++) {
    const az = (f / fronds) * Math.PI * 2 + range(r, -0.15, 0.15);
    const lift = dwarf ? (f % 2 ? range(r, 0.35, 0.8) : range(r, 0.9, 1.35)) : f % 3 === 0 ? range(r, 0.6, 0.95) : range(r, 0.1, 0.45);
    const out = V(Math.cos(az), 0, Math.sin(az));
    const pts: THREE.Vector3[] = [];
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = t * frondLen;
      // Arc rises, then droops toward the tip.
      const y = Math.sin(lift) * x - (dwarf ? 0.55 : 0.6) * x * x / frondLen;
      pts.push(top.clone().add(out.clone().multiplyScalar(x * Math.cos(lift * 0.5))).add(V(0, y, 0)));
    }
    const rachis = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(rachis, 10, dwarf ? 0.008 : 0.016, 4, false);
    tmpM.identity();
    s.dark.add(tube, tmpM);
    const side = V(-out.z, 0, out.x);
    const n = dwarf ? 20 : 22;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      const p = rachis.getPoint(t);
      const tan = rachis.getTangent(t);
      const L = (dwarf ? 0.3 : 0.62) * Math.sin(Math.PI * (0.15 + 0.85 * t)) + 0.05;
      const W = dwarf ? 0.04 : 0.08;
      for (const sd of [-1, 1]) {
        // Leaflet hangs out sideways and down from the rachis.
        const dir = side.clone().multiplyScalar(sd).add(tan.clone().multiplyScalar(0.55)).add(V(0, dwarf ? 0.15 : -0.55, 0)).normalize();
        tmpQ.setFromUnitVectors(UP, dir);
        tmpM.compose(p, tmpQ, V(W, L, W));
        const b = (f + i) % 5 === 0 ? s.light : p.y > top.y + 0.1 || (i + f) % 3 === 0 ? s.mid : s.light;
        b.add(leaflet, tmpM);
      }
    }
  }
  // Fibrous boot at the crown.
  const boot = new THREE.SphereGeometry(r1 * 1.5, 10, 6);
  tmpM.compose(top, new THREE.Quaternion(), V(1, 0.8, 1));
  ring.add(boot, tmpM);
  flush(group, bark, ring);
  flush(group, s.dark, s.mid, s.light);
  group.scale.setScalar(num(params.scale, 1));
  return group;
}

/* ───────────────────────────── Shrubs ───────────────────────────── */

export function buildNatureShrub(params: Params, opts: KitOptions) {
  const variant = str(params.variant, 'round');
  const group = new THREE.Group();
  const r = rng(variant === 'round' ? 101 : variant === 'low' ? 103 : 107);
  const s = shadeBuckets(opts.color);
  if (variant === 'hedge') {
    const w = num(params.width, 1.8);
    const h = num(params.height, 0.95);
    const d = num(params.depth, 0.62);
    const core = new THREE.BoxGeometry(w - 0.06, h - 0.04, d - 0.06);
    tmpM.makeTranslation(0, (h - 0.04) / 2, 0);
    s.core.add(core, tmpM);
    // Dense small leaves on every face of the clipped block.
    const leaf = leafCard(0.105, 0.072);
    const faces: Array<{ n: THREE.Vector3; area: number; pick: () => THREE.Vector3 }> = [
      { n: V(0, 0, 1), area: w * h, pick: () => V(range(r, -w / 2, w / 2), range(r, 0.02, h), d / 2) },
      { n: V(0, 0, -1), area: w * h, pick: () => V(range(r, -w / 2, w / 2), range(r, 0.02, h), -d / 2) },
      { n: V(1, 0, 0), area: d * h, pick: () => V(w / 2, range(r, 0.02, h), range(r, -d / 2, d / 2)) },
      { n: V(-1, 0, 0), area: d * h, pick: () => V(-w / 2, range(r, 0.02, h), range(r, -d / 2, d / 2)) },
      { n: V(0, 1, 0), area: w * d, pick: () => V(range(r, -w / 2, w / 2), h, range(r, -d / 2, d / 2)) },
    ];
    for (const f of faces) {
      const count = Math.round(f.area * 560);
      for (let i = 0; i < count; i++) {
        const p = f.pick();
        const out = f.n.clone().add(V(range(r, -0.7, 0.7), range(r, -0.2, 0.8), range(r, -0.7, 0.7))).normalize();
        tmpQ.setFromUnitVectors(UP, out);
        const roll = new THREE.Quaternion().setFromAxisAngle(out, r() * 6.28);
        tmpM.compose(p.add(f.n.clone().multiplyScalar(-0.03)), roll.multiply(tmpQ), V(1, 1, 1));
        const shade = f.n.y > 0 ? 0.5 : f.n.z > 0 || f.n.x > 0 ? 0.0 : -0.4;
        const l = shade + (p.y / h - 0.5) * 0.6 + range(r, -0.5, 0.5);
        (l > 0.35 ? s.light : l < -0.35 ? s.dark : s.mid).add(leaf, tmpM);
      }
    }
    flushShades(group, s);
    return group;
  }
  const low = variant === 'low';
  const W = num(params.width, low ? 1.0 : 0.85);
  const H = low ? 0.42 : 0.68;
  const n = low ? 16 : 14;
  for (let i = 0; i < n; i++) {
    const d = randomDir(r, low ? -0.2 : 0.2);
    const k = Math.cbrt(range(r, 0.3, 1));
    const rad = range(r, low ? 0.2 : 0.22, low ? 0.27 : 0.3);
    const c = V(d.x * (W / 2 - rad * 0.6) * k, Math.max(rad * 0.75, H / 2 + d.y * (H / 2 - rad * 0.4) * k), d.z * (W / 2 - rad * 0.6) * k);
    cluster(s, r, c, rad, { leafLen: 0.13, leaves: Math.round(rad * 300), squash: low ? 0.7 : 0.9, sunY: H * 0.6 });
  }
  flushShades(group, s);
  return group;
}

/* ───────────────────────────── Flowers ───────────────────────────── */

function flower(b: Bucket, centerB: Bucket, p: THREE.Vector3, size: number, r: Rand) {
  const petal = new THREE.SphereGeometry(size * 0.5, 6, 4);
  const up = V(range(r, -0.3, 0.3), 1, range(r, -0.3, 0.3)).normalize();
  tmpQ.setFromUnitVectors(UP, up);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const off = V(Math.cos(a) * size * 0.55, 0, Math.sin(a) * size * 0.55).applyQuaternion(tmpQ);
    tmpM.compose(p.clone().add(off), tmpQ, V(1, 0.35, 0.75));
    b.add(petal, tmpM);
  }
  tmpM.compose(p.clone().add(up.clone().multiplyScalar(size * 0.12)), tmpQ, V(0.45, 0.3, 0.45));
  centerB.add(petal, tmpM);
}

export function buildNatureFlowers(params: Params, opts: KitOptions) {
  const variant = str(params.variant, 'pink');
  const group = new THREE.Group();
  const r = rng(variant === 'pink' ? 211 : variant === 'lavender' ? 223 : 227);
  if (variant === 'pink') {
    const s = shadeBuckets(opts.color);
    const petals = new Bucket(makeMat(0xf0628f, { roughness: 0.7 }));
    const eye = new Bucket(makeMat(0xffd2df, { roughness: 0.7 }));
    const W = 0.9, H = 0.6;
    const centers: Array<[THREE.Vector3, number]> = [];
    for (let i = 0; i < 12; i++) {
      const d = randomDir(r, 0.25);
      const k = Math.cbrt(range(r, 0.3, 1));
      const rad = range(r, 0.2, 0.27);
      centers.push([V(d.x * (W / 2 - rad * 0.6) * k, Math.max(rad * 0.7, H / 2 + d.y * (H / 2 - rad * 0.4) * k), d.z * (W / 2 - rad * 0.6) * k), rad]);
    }
    for (const [c, rad] of centers) cluster(s, r, c, rad, { leafLen: 0.12, leaves: Math.round(rad * 290), squash: 0.85, sunY: H * 0.6 });
    // Blossoms on the outer, upper surface.
    for (let i = 0; i < 70; i++) {
      const [c, rad] = centers[i % centers.length];
      const d = randomDir(r, 0.5);
      if (d.y < -0.25) continue;
      flower(petals, eye, c.clone().add(d.multiplyScalar(rad * 1.02)), range(r, 0.085, 0.11), r);
    }
    flushShades(group, s);
    flush(group, petals, eye);
    return group;
  }
  if (variant === 'lavender') {
    const foliage = new Bucket(leafMat(new THREE.Color(opts.color ?? '#4c7a2e').offsetHSL(0.02, -0.15, 0.05)));
    const stems = new Bucket(leafMat(0x5d7f45));
    const bloomA = new Bucket(makeMat(0x7b5ad0, { roughness: 0.75 }));
    const bloomB = new Bucket(makeMat(0x9a7ae0, { roughness: 0.75 }));
    const blade = leafCard(1, 1);
    // Grey-green narrow foliage at the base.
    for (let i = 0; i < 160; i++) {
      const a = r() * Math.PI * 2;
      const rr = Math.sqrt(r()) * 0.3;
      const p = V(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      const dir = V(Math.cos(a) * range(r, 0.2, 0.9), 1, Math.sin(a) * range(r, 0.2, 0.9)).normalize();
      tmpQ.setFromUnitVectors(UP, dir);
      tmpM.compose(p, tmpQ, V(0.025, range(r, 0.22, 0.34), 0.025));
      foliage.add(blade, tmpM);
    }
    // Flower spikes fanning out, each a stack of small florets.
    const floret = new THREE.SphereGeometry(1, 6, 4);
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2;
      const rr = Math.sqrt(r()) * 0.16;
      const p0 = V(Math.cos(a) * rr, 0.05, Math.sin(a) * rr);
      const tilt = range(r, 0.05, 0.45);
      const dir = V(Math.cos(a) * tilt, 1, Math.sin(a) * tilt).normalize();
      const len = range(r, 0.5, 0.78);
      const top = p0.clone().add(dir.clone().multiplyScalar(len));
      const stemG = new THREE.CylinderGeometry(0.004, 0.005, len, 4);
      tmpQ.setFromUnitVectors(UP, dir);
      tmpM.compose(p0.clone().add(top).multiplyScalar(0.5), tmpQ, V(1, 1, 1));
      stems.add(stemG, tmpM);
      const spike = range(r, 0.14, 0.22);
      for (let k = 0; k < 9; k++) {
        const t = k / 8;
        const p = top.clone().add(dir.clone().multiplyScalar(-spike * (1 - t)));
        const fr = 0.022 * (1 - t * 0.55);
        tmpM.compose(p, tmpQ, V(fr, fr * 1.3, fr));
        ((i + k) % 3 === 0 ? bloomB : bloomA).add(floret, tmpM);
      }
    }
    flush(group, foliage, stems, bloomA, bloomB);
    return group;
  }
  // Wildflower patch: a low meadow of blades with small pink, violet and white flowers.
  const grassA = new Bucket(leafMat(new THREE.Color(opts.color ?? '#4c7a2e')));
  const grassB = new Bucket(leafMat(new THREE.Color(opts.color ?? '#4c7a2e').offsetHSL(-0.02, 0.05, 0.08)));
  const stems = new Bucket(leafMat(0x557a3a));
  const cols = [0xe46fb0, 0xb48be0, 0xf4f0f4, 0xe88fc0];
  const blooms = cols.map((c) => new Bucket(makeMat(c, { roughness: 0.7 })));
  const eye = new Bucket(makeMat(0xf2d35a, { roughness: 0.7 }));
  const blade = leafCard(1, 1);
  const W = 0.95, D = 0.5;
  for (let i = 0; i < 420; i++) {
    const p = V(range(r, -W / 2, W / 2), 0, range(r, -D / 2, D / 2));
    const edge = 1 - Math.max(Math.abs(p.x) / (W / 2), Math.abs(p.z) / (D / 2)) ** 3;
    const dir = V(range(r, -0.45, 0.45), 1, range(r, -0.45, 0.45)).normalize();
    tmpQ.setFromUnitVectors(UP, dir);
    tmpM.compose(p, tmpQ, V(0.018, range(r, 0.1, 0.26) * (0.5 + edge * 0.6), 0.018));
    (r() > 0.5 ? grassA : grassB).add(blade, tmpM);
  }
  for (let i = 0; i < 46; i++) {
    const p0 = V(range(r, -W / 2 + 0.06, W / 2 - 0.06), 0, range(r, -D / 2 + 0.05, D / 2 - 0.05));
    const h = range(r, 0.2, 0.36);
    const top = p0.clone().add(V(range(r, -0.03, 0.03), h, range(r, -0.03, 0.03)));
    const stem = new THREE.CylinderGeometry(0.003, 0.004, h, 4);
    tmpQ.setFromUnitVectors(UP, top.clone().sub(p0).normalize());
    tmpM.compose(p0.clone().add(top).multiplyScalar(0.5), tmpQ, V(1, 1, 1));
    stems.add(stem, tmpM);
    flower(blooms[i % blooms.length], eye, top, range(r, 0.035, 0.05), r);
  }
  flush(group, grassA, grassB, stems, ...blooms, eye);
  return group;
}

/* ───────────────────────────── Stone ───────────────────────────── */

/** Smooth noise from a few sines: enough for soft rock facets, fully deterministic. */
function rockNoise(p: THREE.Vector3, seed: number) {
  return (
    Math.sin(p.x * 3.1 + seed) * Math.cos(p.y * 2.7 + seed * 1.7) * 0.5 +
    Math.sin(p.z * 3.7 + seed * 0.6 + p.x * 1.3) * 0.35 +
    Math.sin((p.x + p.y + p.z) * 6.3 + seed * 2.1) * 0.12 +
    Math.sin(p.x * 13.1 + seed * 3.3) * Math.sin(p.z * 11.7 - seed) * Math.sin(p.y * 12.3 + seed * 0.4) * 0.16
  );
}

function rock(mat: THREE.Material, w: number, h: number, d: number, seed: number, flat = 0.18) {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    // Low-frequency lumps plus planar facets give a chunky weathered rock.
    const facet = Math.max(Math.abs(p.x * 0.9 + p.y * 0.3), Math.abs(p.z * 0.95 - p.y * 0.2), Math.abs(p.y)) ;
    const n = (1 + rockNoise(p, seed) * 0.3) * (0.8 + 0.2 / Math.max(0.6, facet));
    p.multiplyScalar(n);
    p.set(p.x * w / 2, p.y * h / 2, p.z * d / 2);
    // Flatten the underside so it sits on the ground.
    const floor = -h / 2 + flat * h;
    if (p.y < floor) p.y = floor + (p.y - floor) * 0.15;
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  const minY = g.boundingBox!.min.y;
  g.translate(0, -minY, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function stoneMat(color: string | undefined) {
  const m = makeMat(color ?? '#6f6a62', { roughness: 0.97 });
  m.flatShading = true;
  return m;
}

export function buildNatureBoulder(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const mat = stoneMat(opts.color);
  if (str(params.variant, 'single') === 'cluster') {
    const specs: Array<[number, number, number, number, number, number, number]> = [
      [0.02, 0, -0.04, 0.5, 0.52, 0.44, 3.1],
      [-0.33, 0, 0.1, 0.3, 0.24, 0.27, 5.3],
      [0.33, 0, 0.12, 0.3, 0.22, 0.26, 7.7],
      [-0.06, 0, 0.27, 0.2, 0.14, 0.17, 9.1],
    ];
    for (const [x, y, z, w, h, d, seed] of specs) {
      const m = rock(mat, w, h, d, seed);
      m.position.set(x, y, z);
      m.rotation.y = seed;
      group.add(m);
    }
    return group;
  }
  const m = rock(mat, 0.92, 0.66, 0.72, 1.7, 0.22);
  m.rotation.y = 0.4;
  group.add(m);
  return group;
}

export function buildNatureSteppingStone(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const mat = stoneMat(opts.color);
  const w = num(params.width, 0.85), d = num(params.depth, 0.6), h = 0.13;
  const shape = new THREE.Shape();
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + Math.sin(a * 3 + 1.1) * 0.04 + Math.sin(a * 5 + 0.4) * 0.025;
    const x = Math.cos(a) * (w / 2) * k, y = Math.sin(a) * (d / 2) * k;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h - 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.035, bevelSegments: 2 });
  geo.rotateX(-Math.PI / 2);
  // Gentle lumps on the top face.
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    if (p.y > h * 0.4) pos.setY(i, p.y + rockNoise(V(p.x * 2, 0, p.z * 2), 4.2) * 0.012);
  }
  geo.computeVertexNormals();
  geo.translate(0, 0.025, 0);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return group;
}

/* ───────────────────────── Planter and grass ───────────────────────── */

export function buildNatureHerbPlanter(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const r = rng(307);
  const wood = makeMat(opts.color ?? '#8a5a34', { roughness: 0.82 });
  const woodDark = makeMat(new THREE.Color(opts.color ?? '#8a5a34').offsetHSL(0, 0, -0.07), { roughness: 0.85 });
  const soil = makeMat(0x3a2a1e, { roughness: 1 });
  const w = num(params.width, 0.92), d = num(params.depth, 0.42), h = 0.3;
  const plank = 0.1, t = 0.035;
  // Stacked planks on every side, with corner posts.
  for (let i = 0; i < 3; i++) {
    const y = plank / 2 + i * plank;
    for (const sz of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, plank - 0.006, t), i % 2 ? woodDark : wood);
      m.position.set(0, y, sz * (d / 2 - t / 2));
      m.castShadow = true;
      group.add(m);
    }
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(t, plank - 0.006, d - 2 * t), i % 2 ? woodDark : wood);
      m.position.set(sx * (w / 2 - t / 2), y, 0);
      group.add(m);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, h + 0.01, 0.05), woodDark);
    post.position.set(sx * (w / 2 - 0.02), (h + 0.01) / 2, sz * (d / 2 - 0.02));
    group.add(post);
  }
  const soilM = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * t, 0.02, d - 2 * t), soil);
  soilM.position.set(0, h - 0.04, 0);
  group.add(soilM);
  // A row of leafy herb mounds spilling over the top.
  const s = shadeBuckets(params.leaf ?? '#4f8a2c');
  for (let i = 0; i < 7; i++) {
    const x = -w / 2 + 0.1 + (i / 6) * (w - 0.2) + range(r, -0.03, 0.03);
    const z = range(r, -0.06, 0.06);
    cluster(s, r, V(x, h + 0.06, z), range(r, 0.12, 0.16), { leafLen: 0.075, leaves: 50, squash: 0.85, sunY: h });
  }
  flushShades(group, s);
  return group;
}

export function buildNatureGrass(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const r = rng(401);
  const base = new THREE.Color(opts.color ?? '#4c7a2e');
  const a = new Bucket(leafMat(base.clone().offsetHSL(0.01, 0.0, -0.04)));
  const b = new Bucket(leafMat(base.clone().offsetHSL(-0.02, 0.06, 0.08)));
  const stalk = new Bucket(leafMat(0xbfa77a));
  const plume = new Bucket(makeMat(0xdcc8a0, { roughness: 0.9 }));
  const blade = leafCard(1, 1);
  // Fountain of arching blades.
  for (let i = 0; i < 260; i++) {
    const az = r() * Math.PI * 2;
    const rr = Math.sqrt(r()) * 0.1;
    const p = V(Math.cos(az) * rr, 0, Math.sin(az) * rr);
    const out = range(r, 0.1, 0.75);
    const len = range(r, 0.35, 0.7) * (1 - out * 0.35);
    // Two-part blade so it arches over.
    const d1 = V(Math.cos(az) * out * 0.6, 1, Math.sin(az) * out * 0.6).normalize();
    tmpQ.setFromUnitVectors(UP, d1);
    tmpM.compose(p, tmpQ, V(0.022, len * 0.6, 0.022));
    const bucket = r() > 0.45 ? a : b;
    bucket.add(blade, tmpM);
    const p2 = p.clone().add(d1.clone().multiplyScalar(len * 0.55));
    const d2 = V(Math.cos(az) * out * 1.6, 1 - out, Math.sin(az) * out * 1.6).normalize();
    tmpQ.setFromUnitVectors(UP, d2);
    tmpM.compose(p2, tmpQ, V(0.018, len * 0.5, 0.018));
    bucket.add(blade, tmpM);
  }
  // Feathery plumes on tall stalks.
  const tuft = new THREE.SphereGeometry(1, 6, 4);
  for (let i = 0; i < 9; i++) {
    const az = (i / 9) * Math.PI * 2 + range(r, -0.2, 0.2);
    const out = range(r, 0.1, 0.35);
    const dir = V(Math.cos(az) * out, 1, Math.sin(az) * out).normalize();
    const len = range(r, 0.75, 0.95);
    const top = dir.clone().multiplyScalar(len);
    const st = new THREE.CylinderGeometry(0.003, 0.004, len, 4);
    tmpQ.setFromUnitVectors(UP, dir);
    tmpM.compose(top.clone().multiplyScalar(0.5), tmpQ, V(1, 1, 1));
    stalk.add(st, tmpM);
    for (let k = 0; k < 10; k++) {
      const t = k / 9;
      const p = top.clone().add(dir.clone().multiplyScalar(-0.2 * (1 - t))).add(V(range(r, -0.012, 0.012), 0, range(r, -0.012, 0.012)));
      const s = 0.022 * Math.sin(Math.PI * (0.2 + 0.8 * t)) + 0.006;
      tmpM.compose(p, tmpQ, V(s, s * 2.2, s));
      plume.add(tuft, tmpM);
    }
  }
  flush(group, a, b, stalk, plume);
  return group;
}

/** Foliage toolkit shared with other leafy builders (rooftop planters, potted trees). */
export { rng, range, cluster, shadeBuckets, flushShades, flush, limb, barkMat, Bucket, leafCard, leafMat, UP };
