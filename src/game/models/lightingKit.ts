import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeMat, type KitOptions } from './helpers';

/**
 * World Asset Pack sheet 05 (lighting): ceiling drums and panels, black dome
 * pendants, floor/arc/table/desk/reading lamps, a box wall sconce, festoon
 * strands, neon rings and chevrons, and a black LED bar.
 *
 * Conventions match the existing fixtures: ceiling pieces hang from 3.3 m,
 * wall pieces are centred on their wall height with the back at z = 0 and the
 * face toward +Z. Glowing parts are tagged in userData.emissiveMats.
 */

type Params = Record<string, any>;
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const CEIL = 3.3;
const BLACK = 0x1f2024;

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
const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, seg = 24, open = false) =>
  new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat);
const lathe = (pts: Array<[number, number]>, mat: THREE.Material, seg = 32) =>
  new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);

function rod(g: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) {
  const d = b.clone().sub(a);
  const m = cyl(r, r, d.length(), mat, 10);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  m.position.copy(a.clone().add(b).multiplyScalar(0.5));
  m.castShadow = true;
  g.add(m);
  return m;
}

function glowMat(color: string | number, active: boolean | undefined, on = 1.8, off = 0.55) {
  return makeMat(0xfff4e0, { roughness: 0.4, emissive: color, emissiveIntensity: active ? on : off });
}
function shadeMat(color: string | number) {
  // Linen shade lit from inside: a faint warm emissive keeps it reading white.
  const m = makeMat(color, { roughness: 0.9, emissive: 0xfff1dc, emissiveIntensity: 0.28 });
  m.side = THREE.DoubleSide;
  return m;
}

/** Black dome shade (flat top, flared skirt) with a glowing diffuser, rim at y. */
function domeShade(g: THREE.Group, y: number, r: number, black: THREE.Material, glow: THREE.Material) {
  const shade = lathe([[0.02, r * 0.8], [r * 0.6, r * 0.8], [r * 0.85, r * 0.72], [r * 0.93, r * 0.45], [r, r * 0.06], [r, 0], [r - 0.012, 0]], black);
  (shade.material as THREE.Material).side = THREE.DoubleSide;
  at(g, shade, 0, y, 0);
  at(g, cyl(r - 0.015, r - 0.015, 0.01, glow, 28), 0, y + 0.012, 0);
}

/* ───────────────────────────── Builders ───────────────────────────── */

export function buildWorldLight(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const v = str(params.variant, 'ceiling_round');
  const warm = '#ffd9a0';
  const black = makeMat(BLACK, { roughness: 0.5, metalness: 0.2 });
  const white = makeMat(0xeeece8, { roughness: 0.7 });
  const glows: THREE.MeshStandardMaterial[] = [];
  const glow = (c: string | number = warm, on?: number, off?: number) => {
    const m = glowMat(c, opts.active, on, off);
    glows.push(m);
    return m;
  };

  if (v === 'ceiling_round') {
    // Flush drum: white body, bevelled lip and a glowing domed diffuser.
    const r = 0.32;
    at(g, cyl(r, r, 0.1, makeMat(opts.color ?? '#e9e7e2', { roughness: 0.6 }), 40), 0, CEIL - 0.05, 0);
    at(g, new THREE.Mesh(new THREE.TorusGeometry(r - 0.01, 0.012, 8, 40).rotateX(Math.PI / 2), white), 0, CEIL - 0.1, 0);
    at(g, new THREE.Mesh(new THREE.SphereGeometry(r - 0.03, 32, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.14, 1), glow()), 0, CEIL - 0.1, 0);
  } else if (v === 'ceiling_panel') {
    const w = 1.1, d = 0.5;
    at(g, rbox(w, 0.05, d, 0.012, makeMat(opts.color ?? '#ecebe8', { roughness: 0.6 })), 0, CEIL - 0.025, 0);
    at(g, new THREE.Mesh(new THREE.BoxGeometry(w - 0.07, 0.01, d - 0.07), glow()), 0, CEIL - 0.052, 0);
  } else if (v === 'pendant_dome') {
    const y = 2.3;
    at(g, cyl(0.06, 0.06, 0.03, black, 20), 0, CEIL - 0.015, 0);
    rod(g, V(0, CEIL - 0.03, 0), V(0, y + 0.24, 0), 0.008, black);
    at(g, cyl(0.03, 0.03, 0.06, black, 12), 0, y + 0.25, 0);
    domeShade(g, y, 0.24, black, glow());
  } else if (v === 'pendant_cluster') {
    at(g, cyl(0.26, 0.26, 0.03, black, 32), 0, CEIL - 0.015, 0);
    const drops: Array<[number, number, number]> = [[-0.16, 2.55, -0.05], [0.17, 2.6, -0.06], [0.0, 2.25, 0.14]];
    for (const [x, y, z] of drops) {
      rod(g, V(x, CEIL - 0.03, z), V(x, y + 0.2, z), 0.005, black);
      const s = new THREE.Group();
      at(s, cyl(0.022, 0.022, 0.05, black, 12), 0, 0.2, 0);
      domeShade(s, 0, 0.13, black, glow());
      s.scale.set(1, 1.35, 1);
      s.position.set(x, y, z);
      g.add(s);
    }
  } else if (v === 'floor_shade') {
    at(g, cyl(0.15, 0.16, 0.035, black, 32), 0, 0.0175, 0);
    at(g, cyl(0.014, 0.014, 1.38, black, 10), 0, 0.035 + 0.69, 0);
    const shade = cyl(0.19, 0.24, 0.3, shadeMat('#f7f5f0'), 32, true);
    at(g, shade, 0, 1.5, 0);
    at(g, cyl(0.18, 0.18, 0.01, glow(), 24), 0, 1.37, 0);
  } else if (v === 'arc') {
    const marble = makeMat(0xe8e6e2, { roughness: 0.35 });
    at(g, cyl(0.17, 0.17, 0.09, marble, 32), 0, 0.045, 0);
    const curve = new THREE.CubicBezierCurve3(V(0, 0.09, 0), V(0, 1.75, 0), V(0.25, 1.95, 0), V(0.65, 1.62, 0));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.013, 8, false), black);
    tube.castShadow = true;
    g.add(tube);
    const head = new THREE.Group();
    const shade = lathe([[0.02, 0.2], [0.11, 0.2], [0.2, 0.0], [0.19, 0.0]], black);
    (shade.material as THREE.Material).side = THREE.DoubleSide;
    at(head, shade, 0, 0, 0);
    at(head, cyl(0.18, 0.18, 0.008, glow(), 24), 0, 0.01, 0);
    head.position.set(0.68, 1.4, 0);
    head.rotation.z = 0.35;
    g.add(head);
  } else if (v === 'table_ceramic') {
    const ceramic = makeMat(opts.color ?? '#e4e0d8', { roughness: 0.55 });
    at(g, lathe([[0, 0], [0.09, 0], [0.12, 0.05], [0.125, 0.16], [0.1, 0.26], [0.045, 0.31], [0.04, 0.34], [0, 0.34]], ceramic), 0, 0, 0);
    at(g, cyl(0.008, 0.008, 0.12, makeMat(0xb59a63, { roughness: 0.3, metalness: 0.8 }), 8), 0, 0.39, 0);
    at(g, cyl(0.15, 0.2, 0.22, shadeMat('#f7f5f0'), 32, true), 0, 0.53, 0);
    at(g, cyl(0.14, 0.14, 0.008, glow(), 24), 0, 0.43, 0);
  } else if (v === 'wall_sconce') {
    // Back plate with a black box that throws light up and down.
    at(g, rbox(0.16, 0.42, 0.02, 0.006, black), 0, 0, 0.01);
    at(g, rbox(0.12, 0.26, 0.12, 0.01, black), 0.0, -0.02, 0.08);
    at(g, rbox(0.04, 0.26, 0.012, 0.004, black), 0.065, -0.02, 0.14);
    at(g, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.006, 0.1), glow()), 0, -0.153, 0.08);
    at(g, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.006, 0.1), glow()), 0, 0.113, 0.08);
  } else if (v === 'festoon') {
    const span = num(params.width, 1.9);
    const bulb = makeMat(0xffc46b, { roughness: 0.3, emissive: 0xff9f3a, emissiveIntensity: opts.active ? 1.6 : 1.1 });
    glows.push(bulb);
    for (const [y0, sag, n] of [[0.18, 0.12, 6], [-0.12, 0.14, 7]] as Array<[number, number, number]>) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const local = (t * (n - 1)) % 1;
        pts.push(V(-span / 2 + t * span, y0 - Math.sin(Math.PI * local) * sag * 0.35 - Math.sin(Math.PI * t) * sag, 0.06));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.005, 5, false), black));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const p = curve.getPoint(t);
        at(g, cyl(0.014, 0.014, 0.035, black, 8), p.x, p.y - 0.02, p.z);
        at(g, new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8).scale(1, 1.3, 1), bulb), p.x, p.y - 0.08, p.z);
      }
    }
  } else if (v === 'neon_rings') {
    // Two overlapping rings: pink and blue tubes with a soft tinted fill.
    const cols = [str(params.a, '#ff5fae'), str(params.b, '#5a8dff')];
    const R = 0.32;
    cols.forEach((c, i) => {
      const x = (i ? 1 : -1) * R * 0.62;
      const tube = makeMat(new THREE.Color(c).multiplyScalar(0.5), { roughness: 0.3, emissive: c, emissiveIntensity: opts.active ? 1.3 : 0.9 });
      glows.push(tube);
      at(g, new THREE.Mesh(new THREE.TorusGeometry(R, 0.016, 10, 64), tube), x, 0, 0.05 + i * 0.012);
      // White-hot core riding the front of the tube.
      const core = makeMat(0xffffff, { roughness: 0.2, emissive: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.75).getHex(), emissiveIntensity: opts.active ? 1.8 : 1.3 });
      glows.push(core);
      at(g, new THREE.Mesh(new THREE.TorusGeometry(R, 0.0065, 6, 64), core), x, 0, 0.064 + i * 0.012);
      const fill = makeMat(c, { roughness: 0.6, emissive: c, emissiveIntensity: 0.12, opacity: 0.3 });
      at(g, new THREE.Mesh(new THREE.CircleGeometry(R - 0.01, 48), fill), x, 0, 0.02 + i * 0.006);
    });
  } else if (v === 'neon_chevron') {
    // Chevron outline with rounded ends: an offset path traced in one tube.
    const c = opts.color ?? '#ff5fae';
    const tube = makeMat(new THREE.Color(c).multiplyScalar(0.5), { roughness: 0.3, emissive: c, emissiveIntensity: opts.active ? 1.3 : 0.9 });
    glows.push(tube);
    const w = 0.42, h = 0.24, t = 0.07; // half-width, rise, arm thickness
    const outline = [V(-w, -h / 2, 0), V(0, h / 2, 0), V(w, -h / 2, 0), V(w - t * 0.6, -h / 2 - t, 0), V(0, h / 2 - t * 1.4, 0), V(-w + t * 0.6, -h / 2 - t, 0)];
    const curve = new THREE.CatmullRomCurve3(outline, true, 'catmullrom', 0.08);
    at(g, new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.014, 8, true), tube), 0, 0, 0.05);
    const core = makeMat(0xffffff, { roughness: 0.2, emissive: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.75).getHex(), emissiveIntensity: opts.active ? 1.8 : 1.3 });
    glows.push(core);
    at(g, new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.006, 6, true), core), 0, 0, 0.062);
    const shape = new THREE.Shape(curve.getPoints(60).map((p) => new THREE.Vector2(p.x, p.y)));
    const fill = makeMat(c, { roughness: 0.6, emissive: c, emissiveIntensity: 0.12, opacity: 0.35 });
    at(g, new THREE.Mesh(new THREE.ShapeGeometry(shape), fill), 0, 0, 0.03);
  } else if (v === 'led_bar') {
    const w = num(params.width, 1.2);
    at(g, rbox(w, 0.06, 0.07, 0.01, black), 0, 0, 0.035);
    at(g, new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.006, 0.05), glow()), 0, -0.031, 0.035);
  } else if (v === 'desk_black') {
    at(g, cyl(0.09, 0.095, 0.025, black, 28), 0, 0.0125, 0);
    const curve = new THREE.CubicBezierCurve3(V(0, 0.025, 0), V(0, 0.42, 0), V(0, 0.48, 0), V(-0.1, 0.48, 0));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.012, 8, false), black));
    at(g, rbox(0.28, 0.025, 0.06, 0.008, black), -0.2, 0.48, 0);
    at(g, new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.004, 0.045), glow()), -0.21, 0.466, 0);
  } else {
    // floor_reading: brushed steel base, slim stem, short horizontal head.
    const steel = makeMat(opts.color ?? '#a9adb2', { roughness: 0.3, metalness: 0.85 });
    at(g, cyl(0.13, 0.14, 0.03, steel, 32), 0, 0.015, 0);
    at(g, cyl(0.011, 0.011, 1.35, steel, 10), 0, 0.03 + 0.675, 0);
    at(g, rbox(0.26, 0.022, 0.05, 0.008, steel), 0.1, 1.39, 0);
    at(g, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.004, 0.035), glow()), 0.12, 1.378, 0);
  }
  g.userData.emissiveMats = glows;
  return g;
}
