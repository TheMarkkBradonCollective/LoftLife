import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat, type KitOptions } from './helpers';
import { Bucket, barkMat, cluster, flush, flushShades, leafCard, leafMat, limb, range, rng, shadeBuckets, UP } from './nature';

/**
 * World Asset Pack sheet 12 (rooftop & patio) feature pieces: agave trough,
 * potted ficus, cart grill, market umbrella, drum fire pit and festoon pole.
 * Soft bevels and matte finishes, no outlines, sheet colours by default.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}
function at(g: THREE.Object3D, m: THREE.Object3D, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}
const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material) =>
  mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)), mat);
const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, seg = 24, open = false) =>
  mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat);

const BLACK = 0x1f2024;
const tmpQ = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();

/* ───────────────────────────── Agave trough ───────────────────────────── */

/** Rosette of long pointed blades that rise and arch out (agave / dracaena). */
function agave(group: THREE.Group, y: number, color: string, seed: number, size = 1) {
  const r = rng(seed);
  const base = new THREE.Color(color);
  const a = new Bucket(leafMat(base.clone().offsetHSL(0, 0, -0.05)));
  const b = new Bucket(leafMat(base.clone().offsetHSL(-0.015, 0.05, 0.07)));
  const blade = leafCard(1, 1);
  const n = 34;
  for (let i = 0; i < n; i++) {
    const az = i * 2.39996 + range(r, -0.1, 0.1);
    const tilt = range(r, 0.05, 0.9); // 0 = upright, 1 = splayed
    const len = range(r, 0.42, 0.62) * size * (1 - tilt * 0.25);
    const wid = range(r, 0.05, 0.07) * size;
    const lean = V(Math.cos(az) * tilt, 1, Math.sin(az) * tilt).normalize();
    const p0 = V(Math.cos(az) * 0.03, y, Math.sin(az) * 0.03);
    // Lower blade half plus an upper half that bends further out.
    tmpQ.setFromUnitVectors(UP, lean);
    tmpM.compose(p0, tmpQ, V(wid, len * 0.55, wid));
    const bucket = r() > 0.5 ? a : b;
    bucket.add(blade, tmpM, lean.clone().add(V(0, 0.6, 0)).normalize());
    const p1 = p0.clone().add(lean.clone().multiplyScalar(len * 0.42));
    const lean2 = V(Math.cos(az) * (tilt + 0.35), 1 - tilt * 0.3, Math.sin(az) * (tilt + 0.35)).normalize();
    tmpQ.setFromUnitVectors(UP, lean2);
    tmpM.compose(p1, tmpQ, V(wid * 0.85, len * 0.62, wid * 0.85));
    bucket.add(blade, tmpM, lean2.clone().add(V(0, 0.6, 0)).normalize());
  }
  flush(group, a, b);
}

export function buildRooftopAgaveTrough(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const w = num(params.width, 1.15), d = num(params.depth, 0.58), h = num(params.height, 0.5);
  const stone = makeMat(opts.color ?? '#cfcac2', { roughness: 0.92 });
  const t = 0.07;
  // Open-topped cast trough: four walls and a floor so the rim reads as a lip.
  at(g, rbox(w, h, t, 0.025, stone), 0, h / 2, d / 2 - t / 2);
  at(g, rbox(w, h, t, 0.025, stone), 0, h / 2, -d / 2 + t / 2);
  at(g, rbox(t, h, d - 0.02, 0.025, stone), w / 2 - t / 2, h / 2, 0);
  at(g, rbox(t, h, d - 0.02, 0.025, stone), -w / 2 + t / 2, h / 2, 0);
  at(g, mesh(new THREE.BoxGeometry(w - 2 * t, h - 0.1, d - 2 * t), stone), 0, (h - 0.1) / 2, 0);
  at(g, mesh(new THREE.BoxGeometry(w - 2 * t + 0.01, 0.02, d - 2 * t + 0.01), makeMat(0x3d2d22, { roughness: 1 })), 0, h - 0.06, 0);
  agave(g, h - 0.06, params.leaf ?? '#3f7d2c', 71, 1.05);
  return g;
}

/* ───────────────────────────── Potted ficus ───────────────────────────── */

export function buildRooftopFicus(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const r = rng(131);
  const pot = makeMat(opts.color ?? '#c0663f', { roughness: 0.86 });
  const potR = 0.24, potH = 0.48;
  at(g, cyl(potR, potR * 0.86, potH, pot, 28), 0, potH / 2, 0);
  at(g, cyl(potR + 0.015, potR + 0.015, 0.05, pot, 28), 0, potH - 0.025, 0);
  at(g, cyl(potR - 0.02, potR - 0.02, 0.01, makeMat(0x3a2a1e, { roughness: 1 }), 20), 0, potH - 0.035, 0);
  const bark = new Bucket(barkMat(0x5e4430), false);
  const top = V(0.02, 1.02, 0);
  limb(bark, V(0, potH - 0.04, 0), V(0.03, 0.75, 0.01), 0.028, 0.022, 7);
  limb(bark, V(0.03, 0.75, 0.01), top, 0.022, 0.012, 6);
  // Small-leaved crown: an upright ellipsoid of leafy clusters on short twigs.
  const s = shadeBuckets(params.leaf ?? '#3f7428');
  const centers: Array<[THREE.Vector3, number]> = [];
  for (let i = 0; i < 16; i++) {
    const az = range(r, 0, Math.PI * 2);
    const k = Math.sqrt(range(r, 0.15, 1));
    const c = V(Math.cos(az) * 0.2 * k, range(r, 0.72, 1.32), Math.sin(az) * 0.2 * k);
    const rad = range(r, 0.1, 0.15) * (1.2 - Math.abs(c.y - 1.02) * 0.9);
    limb(bark, V(0.02, Math.min(c.y, 1.0) - 0.08, 0), c, 0.01, 0.005, 4);
    centers.push([c, Math.max(0.08, rad)]);
  }
  for (const [c, rad] of centers) cluster(s, r, c, rad, { leafLen: 0.075, leaves: 46, squash: 0.95, sunY: 1.02 });
  flushShades(g, s);
  flush(g, bark);
  g.scale.setScalar(num(params.scale, 1));
  return g;
}

/* ───────────────────────────── Cart grill ───────────────────────────── */

export function buildRooftopGrill(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const body = makeMat(opts.color ?? '#232427', { roughness: 0.5, metalness: 0.25 });
  const panel = makeMat(new THREE.Color(opts.color ?? '#232427').offsetHSL(0, 0, 0.04), { roughness: 0.55, metalness: 0.2 });
  const chrome = makeMat(0xc9ccd1, { roughness: 0.25, metalness: 0.85 });
  const w = 0.95, d = 0.62;
  // Feet, cabinet with two doors, firebox, hood and right-hand side shelf.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, cyl(0.03, 0.03, 0.06, body, 10), sx * (w / 2 - 0.06), 0.03, sz * (d / 2 - 0.06));
  at(g, rbox(w, 0.62, d, 0.03, body), 0, 0.06 + 0.31, 0);
  for (const sx of [-1, 1]) at(g, rbox(w / 2 - 0.05, 0.5, 0.02, 0.01, panel), sx * (w / 4 - 0.005), 0.37, d / 2 + 0.005);
  at(g, mesh(new THREE.CylinderGeometry(0.012, 0.012, w * 0.7, 8).rotateZ(Math.PI / 2), chrome), 0, 0.58, d / 2 + 0.05);
  for (const sx of [-1, 1]) at(g, mesh(new THREE.BoxGeometry(0.02, 0.02, 0.05), chrome), sx * w * 0.33, 0.58, d / 2 + 0.03);
  at(g, rbox(w + 0.02, 0.16, d + 0.02, 0.03, body), 0, 0.76, 0);
  // Hood: rounded box with a softly domed top.
  const hood = rbox(w, 0.3, d - 0.04, 0.08, body);
  at(g, hood, 0, 0.84 + 0.15, -0.01);
  at(g, mesh(new THREE.CylinderGeometry(0.014, 0.014, w * 0.72, 8).rotateZ(Math.PI / 2), chrome), 0, 0.98, d / 2 + 0.06);
  for (const sx of [-1, 1]) at(g, mesh(new THREE.BoxGeometry(0.02, 0.02, 0.07), chrome), sx * w * 0.34, 0.98, d / 2 + 0.03);
  at(g, rbox(w - 0.04, 0.012, 0.012, 0.004, chrome), 0, 0.85, d / 2 + 0.002);
  at(g, rbox(0.32, 0.04, d - 0.1, 0.012, body), w / 2 + 0.16, 0.8, 0);
  for (const sz of [-1, 1]) at(g, mesh(new THREE.BoxGeometry(0.28, 0.03, 0.03), body), w / 2 + 0.14, 0.72, sz * (d / 2 - 0.1), 0, 0, -0.5);
  return g;
}

/* ───────────────────────────── Market umbrella ───────────────────────────── */

export function buildRooftopUmbrella(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const canopy = makeMat(opts.color ?? '#5f8bc8', { roughness: 0.88 });
  canopy.side = THREE.DoubleSide;
  const rib = makeMat(new THREE.Color(opts.color ?? '#5f8bc8').offsetHSL(0, -0.08, -0.22), { roughness: 0.75 });
  const timber = makeMat(0x7a5233, { roughness: 0.75 });
  const black = makeMat(BLACK, { roughness: 0.6, metalness: 0.2 });
  const H = num(params.height, 2.3), R = num(params.radius, 1.3), rise = 0.42, panels = 8;
  // Square cast base with a low pyramid boss, timber pole, finial.
  at(g, rbox(0.46, 0.07, 0.46, 0.02, black), 0, 0.035, 0);
  at(g, mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.1, 4).rotateY(Math.PI / 4), black), 0, 0.12, 0);
  at(g, cyl(0.028, 0.028, H + 0.1, timber, 10), 0, (H + 0.1) / 2, 0);
  at(g, mesh(new THREE.SphereGeometry(0.045, 10, 6), timber), 0, H + 0.16, 0);
  // Canopy panels: each one sags between its two ribs and dips at the hem.
  const pos: number[] = [];
  const apex = V(0, H + 0.08, 0);
  const steps = 6;
  for (let p = 0; p < panels; p++) {
    const a0 = (p / panels) * Math.PI * 2, a1 = ((p + 1) / panels) * Math.PI * 2;
    const ring = (t: number, s: number) => {
      // t along the rib (0 apex, 1 hem), s across the panel (0..1).
      const a = a0 + (a1 - a0) * s;
      const sag = Math.sin(Math.PI * s) * 0.09 * t;
      const rr = R * t * (1 - Math.sin(Math.PI * s) * 0.04);
      return V(Math.cos(a) * rr, apex.y - rise * Math.pow(t, 1.15) - sag, Math.sin(a) * rr);
    };
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      for (let j = 0; j < 4; j++) {
        const s0 = j / 4, s1 = (j + 1) / 4;
        const q = [ring(t0, s0), ring(t1, s0), ring(t1, s1), ring(t0, s1)];
        for (const k of [0, 2, 1, 0, 3, 2]) pos.push(q[k].x, q[k].y, q[k].z);
      }
    }
    // Rib along the panel seam.
    const tip = ring(1, 0);
    const ribGeo = new THREE.CylinderGeometry(0.017, 0.017, apex.distanceTo(tip), 6);
    const dir = tip.clone().sub(apex).normalize();
    const m = mesh(ribGeo, rib);
    m.quaternion.setFromUnitVectors(UP, dir);
    m.position.copy(apex.clone().add(tip).multiplyScalar(0.5)).add(V(0, -0.015, 0));
    g.add(m);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  // Normals point up and out for soft fabric shading (cone faces wound up).
  const n = geo.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.add(mesh(geo, canopy));
  // Runner and stretchers under the canopy.
  at(g, cyl(0.04, 0.04, 0.1, timber, 10), 0, H - 0.45, 0);
  for (let p = 0; p < panels; p++) {
    const a = (p / panels) * Math.PI * 2;
    const tip = V(Math.cos(a) * R * 0.55, apex.y - rise * 0.5, Math.sin(a) * R * 0.55);
    const s0 = V(0, H - 0.45, 0);
    const sg = mesh(new THREE.CylinderGeometry(0.008, 0.008, s0.distanceTo(tip), 4), rib);
    sg.quaternion.setFromUnitVectors(UP, tip.clone().sub(s0).normalize());
    sg.position.copy(s0.clone().add(tip).multiplyScalar(0.5));
    g.add(sg);
  }
  return g;
}

/* ───────────────────────────── Drum fire pit ───────────────────────────── */

export function buildRooftopFirePit(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const r = rng(211);
  const shell = makeMat(opts.color ?? '#2a2b2f', { roughness: 0.62, metalness: 0.15 });
  const dark = makeMat(0x18191c, { roughness: 0.7 });
  const lava = makeMat(0x3a3735, { roughness: 0.95 });
  const R = num(params.radius, 0.5), h = 0.36, base = 0.12;
  // Recessed plinth ring, drum body with a rolled rim, inner bowl.
  at(g, cyl(R * 0.82, R * 0.86, base, dark, 32), 0, base / 2, 0);
  at(g, cyl(R, R, h, shell, 40, true), 0, base + h / 2, 0);
  shell.side = THREE.DoubleSide;
  at(g, mesh(new THREE.TorusGeometry(R - 0.012, 0.02, 8, 40).rotateX(Math.PI / 2), shell), 0, base + h, 0);
  at(g, cyl(R, R, 0.02, dark, 40), 0, base + 0.01, 0);
  at(g, cyl(R - 0.02, R - 0.02, 0.02, lava, 32), 0, base + h - 0.09, 0);
  // Lava rocks heaped toward the middle, a few glowing.
  const hot = makeMat(0x2a1006, { roughness: 0.8, emissive: 0xff5a14, emissiveIntensity: opts.active ? 1.6 : 1.1 });
  const rocks = new Bucket(lava, false), glow = new Bucket(hot, false);
  const rock = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 70; i++) {
    const az = range(r, 0, Math.PI * 2), rr = Math.sqrt(r()) * (R - 0.08);
    const s = range(r, 0.03, 0.05);
    const y = base + h - 0.07 + (1 - rr / R) * 0.05;
    tmpM.compose(V(Math.cos(az) * rr, y, Math.sin(az) * rr), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, 0)), V(s, s * 0.7, s));
    (rr < R * 0.45 && r() > 0.4 ? glow : rocks).add(rock, tmpM);
  }
  flush(g, rocks, glow);
  const flame = makeMat(0x140a06, { roughness: 0.5, emissive: 0xff8a24, emissiveIntensity: opts.active ? 2.4 : 1.6 });
  const flameHot = makeMat(0x1a0d05, { roughness: 0.4, emissive: 0xffc95a, emissiveIntensity: opts.active ? 3 : 2 });
  const fy = base + h - 0.03;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const fh = 0.2 + ((i * 7) % 4) * 0.06;
    const cone = mesh(new THREE.ConeGeometry(0.055, fh, 6), i % 2 ? flame : flameHot, false);
    at(g, cone, Math.cos(a) * 0.1, fy + fh / 2, Math.sin(a) * 0.1, Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
  }
  at(g, mesh(new THREE.ConeGeometry(0.08, 0.42, 7), flameHot, false), 0, fy + 0.21, 0);
  g.userData.emissiveMats = [flame, flameHot, hot];
  return g;
}

/* ───────────────────────────── Festoon pole ───────────────────────────── */

export function buildRooftopFestoonPole(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const metal = makeMat(opts.color ?? '#2a2b2f', { roughness: 0.45, metalness: 0.5 });
  const bulb = makeMat(0xffc46b, { roughness: 0.3, emissive: 0xff9f3a, emissiveIntensity: opts.active ? 1.6 : 1.1 });
  const H = num(params.height, 2.5), span = num(params.span, 2.7), bulbs = 7;
  const x0 = -span / 2;
  at(g, rbox(0.22, 0.03, 0.22, 0.01, metal), x0, 0.015, 0);
  at(g, cyl(0.03, 0.035, H, metal, 10), x0, H / 2, 0);
  at(g, mesh(new THREE.SphereGeometry(0.035, 8, 6), metal), x0, H, 0);
  // Wire scallops from bulb to bulb, hanging off the pole top.
  const pts: THREE.Vector3[] = [];
  const segs = bulbs;
  for (let i = 0; i <= segs * 6; i++) {
    const t = i / (segs * 6);
    const local = (t * segs) % 1;
    const y = H - 0.12 - 0.12 * t - Math.sin(Math.PI * local) * 0.12;
    pts.push(V(x0 + 0.02 + t * (span - 0.02), y, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  g.add(mesh(new THREE.TubeGeometry(curve, 84, 0.007, 5, false), metal, false));
  for (let i = 1; i <= bulbs; i++) {
    const t = i / segs;
    const p = V(x0 + 0.02 + t * (span - 0.02), H - 0.12 - 0.12 * t, 0);
    at(g, cyl(0.004, 0.004, 0.06, metal, 4), p.x, p.y - 0.03, 0);
    at(g, cyl(0.03, 0.03, 0.07, metal, 10), p.x, p.y - 0.09, 0);
    at(g, mesh(new THREE.SphereGeometry(0.058, 12, 8).scale(1, 1.25, 1), bulb, false), p.x, p.y - 0.18, 0);
  }
  g.userData.emissiveMats = [bulb];
  return g;
}
