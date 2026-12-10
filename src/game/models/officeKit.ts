import * as THREE from 'three';
import type { KitOptions } from './helpers';
import { C, M, V, at, books, box, cyl, glows, lathe, mat, num, puffy, rbox, rod, shade, sph, str, tor, tube, type Params } from './kit';

/** Expansion 02 — Home office & study. */

/** Five-star castor base with a gas lift, seat top at y. */
function starBase(g: THREE.Group, y: number, m: THREE.Material) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const tip = V(Math.cos(a) * 0.3, 0.07, Math.sin(a) * 0.3);
    rod(g, V(0, 0.1, 0), tip, 0.018, m, 8);
    at(g, sph(0.03, M.black(), 10, 8), tip.x, 0.03, tip.z);
  }
  at(g, cyl(0.03, 0.03, y - 0.1, M.chrome(), 12), 0, 0.1 + (y - 0.1) / 2, 0);
  at(g, cyl(0.06, 0.06, 0.05, m, 16), 0, 0.12, 0);
}

function laptop(g: THREE.Object3D, x: number, y: number, z: number, open = 1.9) {
  const alu = mat('#c3c6cb', 0.35, 0.6);
  const l = new THREE.Group();
  at(l, rbox(0.34, 0.016, 0.23, 0.006, alu), 0, 0.008, 0);
  at(l, box(0.3, 0.002, 0.11, mat(C.charcoal, 0.8)), 0, 0.017, -0.02);
  const lid = new THREE.Group();
  at(lid, rbox(0.34, 0.23, 0.01, 0.006, alu), 0, 0.115, 0);
  const scr = mat('#1a2230', 0.3);
  scr.emissive = new THREE.Color('#6d8fc4');
  scr.emissiveIntensity = 0.35;
  at(lid, box(0.31, 0.2, 0.002, scr), 0, 0.118, 0.006);
  lid.position.set(0, 0.016, -0.115);
  lid.rotation.x = -(Math.PI - open);
  l.add(lid);
  at(g, l, x, y, z);
}

export function buildOfficeKit(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const v = str(params.variant, 'desk_l');
  const col = opts.color;
  const gl: THREE.Material[] = [];

  if (v === 'desk_l') {
    const top = mat(col ?? C.oak, 0.6);
    const legM = M.blackMetal();
    const h = 0.75;
    at(g, rbox(1.6, 0.035, 0.7, 0.012, top), 0, h, -0.45);
    at(g, rbox(0.7, 0.035, 1.0, 0.012, top), 0.45, h, 0.4);
    for (const [x, z] of [[-0.77, -0.77], [-0.77, -0.13], [0.77, -0.77], [0.77, 0.88], [0.13, 0.88]]) at(g, rbox(0.05, h - 0.02, 0.05, 0.008, legM), x, (h - 0.02) / 2, z);
    at(g, rbox(1.5, 0.3, 0.015, 0.004, legM), 0, h - 0.22, -0.78);
    laptop(g, -0.3, h + 0.018, -0.45);
    at(g, lathe([[0, 0], [0.04, 0], [0.042, 0.1], [0.036, 0.1], [0, 0.005]], mat(C.white, 0.5), 16), 0.45, h + 0.018, 0.2);
  } else if (v === 'desk_standing') {
    const top = mat(col ?? C.white, 0.6);
    const frame = M.blackMetal();
    const h = 1.05;
    at(g, rbox(1.4, 0.03, 0.7, 0.012, top), 0, h, 0);
    for (const sx of [-1, 1]) {
      at(g, rbox(0.07, 0.045, 0.62, 0.01, frame), sx * 0.58, 0.022, 0);
      at(g, rbox(0.075, 0.5, 0.055, 0.008, frame), sx * 0.58, 0.29, 0);
      at(g, rbox(0.06, h - 0.55, 0.045, 0.008, mat('#2a2b30', 0.4, 0.5)), sx * 0.58, 0.5 + (h - 0.55) / 2, 0);
    }
    at(g, rbox(1.2, 0.05, 0.08, 0.01, frame), 0, h - 0.045, 0);
    at(g, rbox(0.12, 0.025, 0.05, 0.008, M.black()), 0.55, h - 0.03, 0.33);
    const led = M.glow('#7fd1ff', 0.8);
    gl.push(led);
    at(g, box(0.04, 0.004, 0.01, led), 0.55, h - 0.016, 0.358);
    laptop(g, 0, h + 0.016, 0);
  } else if (v === 'desk_executive') {
    const wood = mat(col ?? C.walnut, 0.55);
    const w = 1.7, d = 0.8, h = 0.76;
    at(g, rbox(w, 0.05, d, 0.015, wood), 0, h - 0.025, 0);
    at(g, rbox(0.46, h - 0.05, d - 0.06, 0.01, wood), w / 2 - 0.26, (h - 0.05) / 2, 0);
    at(g, rbox(0.06, h - 0.05, d - 0.06, 0.01, wood), -w / 2 + 0.06, (h - 0.05) / 2, 0);
    at(g, rbox(w - 0.6, 0.5, 0.025, 0.006, mat(shade(col ?? C.walnut, -0.04), 0.6)), -0.1, h - 0.3, -d / 2 + 0.06);
    for (let i = 0; i < 3; i++) {
      at(g, rbox(0.42, 0.2, 0.015, 0.005, mat(shade(col ?? C.walnut, 0.03), 0.55)), w / 2 - 0.26, 0.13 + i * 0.22, d / 2 - 0.02);
      at(g, rbox(0.14, 0.012, 0.02, 0.005, M.brass()), w / 2 - 0.26, 0.2 + i * 0.22, d / 2 + 0.002);
    }
    at(g, rbox(0.55, 0.004, 0.36, 0.002, mat('#2f3a33', 0.8)), -0.2, h + 0.002, 0.05);
    at(g, lathe([[0, 0], [0.08, 0], [0.08, 0.012], [0.015, 0.025], [0.012, 0.3], [0, 0.3]], M.brass(), 20), 0.55, h, -0.22);
    at(g, lathe([[0.02, 0], [0.13, 0], [0.09, 0.13], [0.02, 0.13]], mat('#2f5a3a', 0.6), 24), 0.55, h + 0.28, -0.22);
  } else if (v === 'chair_mesh') {
    const frame = M.black();
    const mesh = mat(col ?? C.charcoal, 0.9);
    starBase(g, 0.45, frame);
    at(g, puffy(0.5, 0.08, 0.48, M.fabric(shade(col ?? C.charcoal, 0.04)), 0.25, 0.2), 0, 0.5, 0.02);
    const back = new THREE.Group();
    at(back, rbox(0.46, 0.56, 0.03, 0.06, frame), 0, 0.28, 0);
    at(back, rbox(0.42, 0.52, 0.012, 0.05, mesh), 0, 0.28, 0.012);
    for (let i = 0; i < 8; i++) at(back, box(0.4, 0.003, 0.004, mat(shade(col ?? C.charcoal, -0.05), 0.9)), 0, 0.06 + i * 0.06, 0.02);
    at(back, rbox(0.3, 0.12, 0.05, 0.03, mesh), 0, 0.66, 0.0);
    back.position.set(0, 0.55, -0.24);
    back.rotation.x = -0.12;
    g.add(back);
    rod(g, V(0, 0.5, -0.2), V(0, 0.6, -0.25), 0.02, frame);
    for (const sx of [-1, 1]) {
      rod(g, V(sx * 0.24, 0.5, -0.05), V(sx * 0.26, 0.7, -0.02), 0.014, frame);
      at(g, rbox(0.06, 0.03, 0.26, 0.012, frame), sx * 0.26, 0.71, 0.0);
    }
  } else if (v === 'chair_task') {
    const fab = M.fabric(col ?? C.blush);
    starBase(g, 0.44, M.chrome());
    at(g, puffy(0.5, 0.11, 0.48, fab, 0.25, 0.25), 0, 0.5, 0.02);
    const back = puffy(0.48, 0.44, 0.1, fab, 0.25, 0.2);
    at(g, back, 0, 0.8, -0.23, -0.1, 0, 0);
    rod(g, V(0, 0.48, -0.15), V(0, 0.62, -0.26), 0.015, M.chrome());
  } else if (v === 'ladder_shelf') {
    const wood = mat(col ?? C.oak, 0.6);
    const H = 1.85, lean = 0.28;
    for (const sx of [-1, 1]) rod(g, V(sx * 0.32, 0, 0.18), V(sx * 0.32, H, 0.18 - lean), 0.022, wood, 4);
    for (let i = 0; i < 5; i++) {
      const t = 0.1 + i * 0.2;
      const y = t * H, z = 0.18 - lean * t;
      const depth = 0.34 - i * 0.05;
      at(g, rbox(0.62, 0.025, depth, 0.006, wood), 0, y, z - depth / 2 + 0.02);
      if (i === 0) books(g, -0.28, 0.1, y + 0.012, z - depth / 2 + 0.02, depth * 0.8, 3, 0.26);
      if (i === 1) at(g, lathe([[0, 0], [0.07, 0], [0.08, 0.13], [0, 0.13]], mat(C.terracotta, 0.85), 18), 0.15, y + 0.012, z - 0.1);
      if (i === 1) at(g, puffy(0.18, 0.12, 0.18, mat(C.leaf, 0.85), 0.4, 0.1), 0.15, y + 0.18, z - 0.1);
      if (i === 2) books(g, -0.05, 0.27, y + 0.012, z - depth / 2 + 0.02, depth * 0.8, 9, 0.22);
      if (i === 3) at(g, lathe([[0, 0], [0.05, 0], [0.06, 0.1], [0.03, 0.16], [0, 0.16]], mat(C.white, 0.5), 18), -0.15, y + 0.012, z - 0.08);
    }
  } else if (v === 'library_bookcase') {
    const wood = mat(col ?? C.walnut, 0.6);
    const w = 1.2, d = 0.36, H = 2.2;
    for (const sx of [-1, 1]) at(g, rbox(0.04, H, d, 0.008, wood), sx * (w / 2 - 0.02), H / 2, 0);
    at(g, rbox(w + 0.06, 0.06, d + 0.04, 0.01, wood), 0, H - 0.03, 0.01);
    at(g, box(w - 0.06, H - 0.1, 0.012, mat(shade(col ?? C.walnut, -0.06), 0.7)), 0, H / 2, -d / 2 + 0.006);
    const shelves = 6;
    for (let i = 0; i < shelves; i++) {
      const y = 0.06 + i * ((H - 0.15) / shelves);
      at(g, rbox(w - 0.06, 0.025, d - 0.02, 0.004, wood), 0, y, 0);
      if (i < shelves) books(g, -w / 2 + 0.06, w / 2 - (i % 2 ? 0.25 : 0.06), y + 0.0125, 0.02, d * 0.75, 11 + i * 5, 0.28);
    }
    rod(g, V(-w / 2, H - 0.12, d / 2 + 0.05), V(w / 2, H - 0.12, d / 2 + 0.05), 0.01, M.brass());
    const lad = new THREE.Group();
    for (const sx of [-1, 1]) rod(lad, V(sx * 0.2, 0, 0.55), V(sx * 0.2, H - 0.12, 0.06), 0.016, mat(C.oak, 0.6), 6);
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      rod(lad, V(-0.2, t * (H - 0.12), 0.55 - t * 0.49), V(0.2, t * (H - 0.12), 0.55 - t * 0.49), 0.012, mat(C.oak, 0.6), 6);
    }
    lad.position.set(0.25, 0, d / 2 - 0.02);
    g.add(lad);
  } else if (v === 'filing_cabinet') {
    const steel = mat(col ?? C.black, 0.5, 0.35);
    at(g, rbox(0.46, 1.02, 0.6, 0.012, steel), 0, 0.51, 0);
    for (let i = 0; i < 3; i++) {
      const y = 0.18 + i * 0.33;
      at(g, rbox(0.42, 0.3, 0.012, 0.004, mat(shade(col ?? C.black, 0.04), 0.5, 0.35)), 0, y, 0.302);
      at(g, rbox(0.16, 0.022, 0.03, 0.008, M.chrome()), 0, y + 0.08, 0.32);
      at(g, box(0.08, 0.04, 0.004, mat(C.white, 0.6)), 0, y + 0.03, 0.31);
    }
  } else if (v === 'pedestal') {
    const body = mat(col ?? C.white, 0.6);
    at(g, rbox(0.42, 0.56, 0.55, 0.012, body), 0, 0.33, 0);
    for (const [y, hh] of [[0.53, 0.12], [0.38, 0.14], [0.17, 0.24]] as Array<[number, number]>) {
      at(g, rbox(0.4, hh - 0.012, 0.012, 0.004, mat(shade(col ?? C.white, -0.03), 0.6)), 0, y, 0.276);
      at(g, rbox(0.22, 0.012, 0.012, 0.004, M.black()), 0, y + hh / 2 - 0.03, 0.286);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, sph(0.025, M.black(), 10, 8), sx * 0.17, 0.025, sz * 0.22);
  } else if (v === 'laptop_stand') {
    at(g, rbox(0.3, 0.008, 0.26, 0.004, mat('#c3c6cb', 0.35, 0.6)), 0, 0.12, -0.04, 0.3, 0, 0);
    for (const sx of [-1, 1]) rod(g, V(sx * 0.13, 0, 0.08), V(sx * 0.13, 0.17, -0.14), 0.008, mat('#c3c6cb', 0.35, 0.6), 6);
    const lap = new THREE.Group();
    laptop(lap, 0, 0, 0, 2.0);
    at(g, lap, 0, 0.135, -0.03, 0.3, 0, 0);
    at(g, rbox(0.36, 0.012, 0.12, 0.004, mat(C.chalk, 0.6)), 0, 0.006, 0.22);
    at(g, puffy(0.06, 0.03, 0.1, mat(C.chalk, 0.5), 0.4, 0.1), 0.27, 0.015, 0.22);
  } else if (v === 'pinboard') {
    const frame = mat(col ?? C.oak, 0.6);
    at(g, rbox(1.0, 0.7, 0.03, 0.01, frame), 0, 0, 0.015);
    at(g, box(0.92, 0.62, 0.012, mat('#b08a5f', 0.95)), 0, 0, 0.032);
    const notes = [C.pink, C.sky, '#f3e38a', C.white, C.lavender, '#f3e38a', C.white];
    notes.forEach((c, i) => {
      const x = -0.34 + (i % 4) * 0.22 + (i > 3 ? 0.1 : 0), y = i > 3 ? -0.14 : 0.14;
      at(g, box(0.14, 0.14, 0.003, mat(c, 0.8)), x, y, 0.04, 0, 0, ((i * 7) % 5 - 2) * 0.05);
      at(g, sph(0.012, mat(i % 2 ? C.terracotta : C.blue, 0.4), 8, 6), x, y + 0.055, 0.045);
    });
    at(g, box(0.24, 0.17, 0.003, mat('#7fa6c9', 0.6)), 0.3, -0.18, 0.04, 0, 0, 0.04);
  } else if (v === 'whiteboard') {
    const frame = M.steel();
    at(g, rbox(1.4, 0.9, 0.025, 0.01, frame), 0, 0, 0.012);
    at(g, box(1.36, 0.86, 0.006, mat('#fbfbfa', 0.25)), 0, 0, 0.026);
    at(g, rbox(0.8, 0.03, 0.06, 0.008, frame), 0, -0.46, 0.04);
    const ink = [C.blue, '#d0454a', C.black];
    ink.forEach((c, i) => at(g, cyl(0.009, 0.009, 0.12, mat(c, 0.5), 8), -0.2 + i * 0.15, -0.43, 0.05, 0, 0, Math.PI / 2));
    // Scribbles: a chart and a few lines.
    for (let i = 0; i < 4; i++) at(g, box(0.06, 0.08 + i * 0.07, 0.002, mat([C.blue, C.pink, C.lavender, C.blue][i], 0.6)), -0.5 + i * 0.09, -0.3 + (0.08 + i * 0.07) / 2, 0.03);
    for (let i = 0; i < 4; i++) at(g, box(0.4 - i * 0.07, 0.008, 0.002, mat(C.charcoal, 0.6)), 0.25, 0.25 - i * 0.08, 0.03);
    tube(g, [V(-0.55, 0.05, 0.03), V(-0.4, 0.2, 0.03), V(-0.25, 0.12, 0.03), V(-0.08, 0.3, 0.03)], 0.004, mat('#d0454a', 0.6), 24);
  } else if (v === 'floor_globe') {
    const wood = mat(col ?? C.walnut, 0.55);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      rod(g, V(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28), V(Math.cos(a) * 0.14, 0.55, Math.sin(a) * 0.14), 0.02, wood, 8);
    }
    at(g, tor(0.2, 0.02, wood, 8, 32), 0, 0.56, 0, Math.PI / 2, 0, 0);
    const sea = mat('#7fa6c9', 0.6);
    const globe = sph(0.27, sea, 32, 24);
    at(g, globe, 0, 0.85, 0);
    const land = mat('#d9c9a0', 0.7);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.3, b = (i * 1.7) % 2.4 - 1.2;
      const p = V(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)).multiplyScalar(0.255);
      const patch = sph(0.09 + (i % 3) * 0.03, land, 10, 8);
      patch.scale.set(1, 0.7, 0.3);
      patch.lookAt(p.clone().multiplyScalar(2));
      at(g, patch, p.x, 0.85 + p.y, p.z, patch.rotation.x, patch.rotation.y, patch.rotation.z);
    }
    at(g, tor(0.3, 0.012, M.brass(), 8, 48, Math.PI * 1.2), 0, 0.85, 0, 0, 0, -0.6 - Math.PI * 0.1);
  } else if (v === 'pegboard') {
    const board = mat(col ?? C.chalk, 0.7);
    at(g, rbox(0.9, 0.6, 0.02, 0.008, board), 0, 0, 0.01);
    for (let i = 0; i < 11; i++) for (let j = 0; j < 7; j++) at(g, cyl(0.006, 0.006, 0.004, mat(C.graphite, 0.8), 6), -0.4 + i * 0.08, -0.24 + j * 0.08, 0.021, Math.PI / 2, 0, 0);
    at(g, rbox(0.3, 0.02, 0.1, 0.004, M.oak()), -0.2, -0.12, 0.06);
    at(g, lathe([[0, 0], [0.04, 0], [0.04, 0.1], [0, 0.1]], mat(C.terracotta, 0.85), 14), -0.28, -0.11, 0.06);
    at(g, puffy(0.1, 0.08, 0.1, mat(C.leaf, 0.85), 0.4, 0.1), -0.28, 0.02, 0.06);
    at(g, lathe([[0, 0], [0.035, 0], [0.035, 0.09], [0, 0.09]], M.black(), 14), -0.12, -0.11, 0.06);
    for (let i = 0; i < 4; i++) at(g, cyl(0.004, 0.004, 0.13, mat([C.pink, C.blue, C.charcoal, '#f3e38a'][i], 0.6), 6), -0.13 + i * 0.008, -0.01, 0.06, 0, 0, (i - 1.5) * 0.12);
    at(g, rbox(0.22, 0.16, 0.012, 0.004, mat(C.sky, 0.7)), 0.18, 0.12, 0.03);
    at(g, tor(0.07, 0.006, mat(C.black, 0.5), 6, 24), 0.25, -0.12, 0.04);
    at(g, rbox(0.12, 0.2, 0.06, 0.008, mat(C.blush, 0.8)), 0.08, -0.12, 0.05);
  } else if (v === 'wingback') {
    const fab = M.fabric(col ?? C.sage);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, cyl(0.02, 0.014, 0.16, M.walnut(), 10), sx * 0.3, 0.08, sz * 0.3);
    at(g, rbox(0.74, 0.2, 0.74, 0.05, fab), 0, 0.26, 0);
    at(g, puffy(0.6, 0.13, 0.6, fab, 0.25, 0.2), 0, 0.42, 0.04);
    const back = rbox(0.74, 0.8, 0.14, 0.06, fab);
    at(g, back, 0, 0.66, -0.31, -0.08, 0, 0);
    for (const sx of [-1, 1]) {
      at(g, rbox(0.12, 0.42, 0.62, 0.05, fab), sx * 0.31, 0.45, 0.02);
      at(g, rbox(0.1, 0.4, 0.3, 0.05, fab), sx * 0.32, 0.82, -0.2, 0, sx * 0.25, 0);
    }
    at(g, puffy(0.5, 0.36, 0.1, fab, 0.25, 0.25), 0, 0.7, -0.22, -0.1, 0, 0);
  } else if (v === 'desk_hutch') {
    const wood = mat(col ?? C.oak, 0.6);
    const w = 0.7, h = 0.34, d = 0.24;
    for (const x of [-w / 2 + 0.01, -0.08, w / 2 - 0.01]) at(g, rbox(0.02, h, d, 0.004, wood), x, h / 2, 0);
    for (const y of [0.01, h / 2, h - 0.01]) at(g, rbox(w, 0.02, d, 0.004, wood), 0, y, 0);
    books(g, -w / 2 + 0.03, -0.1, 0.02, 0, d * 0.8, 21, 0.13);
    at(g, rbox(0.18, 0.1, 0.2, 0.01, mat(C.blush, 0.8)), 0.15, 0.07, 0);
    at(g, rbox(0.18, 0.1, 0.2, 0.01, mat(C.sky, 0.8)), 0.15, h / 2 + 0.06, 0);
    at(g, lathe([[0, 0], [0.035, 0], [0.035, 0.09], [0, 0.09]], M.black(), 14), -0.25, h / 2 + 0.01, 0);
    for (let i = 0; i < 3; i++) at(g, cyl(0.004, 0.004, 0.12, mat([C.pink, C.blue, '#f3e38a'][i], 0.6), 6), -0.255 + i * 0.006, h / 2 + 0.07, 0, 0, 0, (i - 1) * 0.15);
  }
  glows(g, gl);
  return g;
}
