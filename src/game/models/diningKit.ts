import * as THREE from 'three';
import type { KitOptions } from './helpers';
import { C, M, V, at, box, cyl, glows, lathe, mat, num, puffy, rbox, rod, shade, sph, str, tor, tube, type Params } from './kit';

/**
 * Expansion 01 — Dining room. Oak, marble and black-metal dining pieces in the
 * World Asset Pack look: soft bevels, matte finishes, plump upholstery.
 */

function chairLegs(g: THREE.Group, w: number, d: number, h: number, m: THREE.Material, splay = 0.06, r0 = 0.02, r1 = 0.014) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const top = V(sx * (w / 2 - 0.05), h, sz * (d / 2 - 0.05));
    const bot = V(sx * (w / 2 - 0.05 + splay), 0, sz * (d / 2 - 0.05 + splay));
    const leg = cyl(r0, r1, top.distanceTo(bot), m, 10);
    leg.quaternion.setFromUnitVectors(V(0, 1, 0), top.clone().sub(bot).normalize());
    leg.position.copy(top.clone().add(bot).multiplyScalar(0.5));
    leg.castShadow = true;
    g.add(leg);
  }
}

function bottle(g: THREE.Object3D, x: number, y: number, z: number, color: THREE.ColorRepresentation, h = 0.3, lying = false) {
  const b = lathe([[0, 0], [0.036, 0], [0.038, 0.01], [0.038, h * 0.62], [0.016, h * 0.8], [0.013, h], [0, h]], mat(color, 0.25, 0.1), 16);
  if (lying) at(g, b, x, y, z, Math.PI / 2, 0, 0);
  else at(g, b, x, y, z);
}

function plate(g: THREE.Object3D, x: number, y: number, z: number, r = 0.13, c: THREE.ColorRepresentation = C.white) {
  at(g, lathe([[0, 0], [r * 0.62, 0], [r * 0.7, 0.008], [r, 0.022], [r - 0.006, 0.024], [r * 0.68, 0.012], [0, 0.012]], mat(c, 0.45), 32), x, y, z);
}

function wineGlass(g: THREE.Object3D, x: number, y: number, z: number, s = 1) {
  const gl = M.glass(0.4);
  const wg = lathe([[0, 0], [0.035, 0], [0.035, 0.004], [0.004, 0.01], [0.004, 0.09], [0.03, 0.11], [0.04, 0.15], [0.034, 0.19], [0.032, 0.19], [0.036, 0.15], [0.026, 0.115], [0, 0.11]].map(([a, b]) => [a * s, b * s] as [number, number]), gl, 20);
  at(g, wg, x, y, z);
}

export function buildDiningKit(params: Params, opts: KitOptions) {
  const g = new THREE.Group();
  const v = str(params.variant, 'table_oak');
  const col = opts.color;
  const gl: THREE.Material[] = [];

  if (v === 'table_oak') {
    const w = num(params.width, 1.9), d = 0.95, h = 0.75;
    const wood = mat(col ?? C.oak, 0.6);
    at(g, rbox(w, 0.05, d, 0.02, wood), 0, h - 0.025, 0);
    at(g, rbox(w - 0.2, 0.09, d - 0.2, 0.01, mat(shade(col ?? C.oak, -0.05), 0.65)), 0, h - 0.095, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, cyl(0.032, 0.022, h - 0.05, wood, 4), sx * (w / 2 - 0.12), (h - 0.05) / 2, sz * (d / 2 - 0.12), 0, Math.PI / 4, 0);
  } else if (v === 'table_round') {
    const r = 0.58, h = 0.75;
    at(g, cyl(r, r, 0.04, mat(col ?? C.white, 0.5), 48), 0, h - 0.02, 0);
    at(g, cyl(r - 0.02, r - 0.03, 0.02, mat(shade(col ?? C.white, -0.06), 0.6), 48), 0, h - 0.05, 0);
    at(g, lathe([[0, 0], [0.3, 0], [0.3, 0.02], [0.24, 0.05], [0.07, 0.16], [0.05, 0.4], [0.06, 0.62], [0.16, 0.7], [0, 0.7]], M.black(), 40), 0, 0, 0);
  } else if (v === 'table_marble') {
    const h = 0.75;
    const top = cyl(1, 1, 0.045, mat(col ?? C.marble, 0.28), 64);
    top.scale.set(0.98, 1, 0.52);
    at(g, top, 0, h - 0.022, 0);
    // Faint grey veins.
    for (let i = 0; i < 5; i++) {
      const vein = box(0.5 + i * 0.12, 0.002, 0.008, mat('#b9b6b0', 0.4));
      at(g, vein, -0.5 + i * 0.25, h + 0.001, -0.2 + ((i * 37) % 5) * 0.08, 0, 0.3 + i * 0.25, 0);
    }
    for (const sx of [-1, 1]) at(g, lathe([[0, 0], [0.24, 0], [0.24, 0.03], [0.08, 0.12], [0.06, 0.55], [0.12, 0.7], [0, 0.7]], M.black(), 32), sx * 0.55, 0, 0);
  } else if (v === 'chair_upholstered') {
    const fab = M.fabric(col ?? C.oat);
    chairLegs(g, 0.46, 0.46, 0.42, M.oak(), 0.03);
    at(g, rbox(0.46, 0.04, 0.46, 0.012, M.oak()), 0, 0.42, 0);
    at(g, puffy(0.48, 0.1, 0.48, fab, 0.25, 0.25), 0, 0.48, 0.01);
    const back = puffy(0.46, 0.46, 0.09, fab, 0.25, 0.2);
    at(g, back, 0, 0.78, -0.22, -0.12, 0, 0);
    for (const sx of [-1, 1]) at(g, cyl(0.016, 0.016, 0.42, M.oak(), 8), sx * 0.19, 0.64, -0.24, -0.12, 0, 0);
  } else if (v === 'chair_spindle') {
    const wood = mat(col ?? C.oak, 0.6);
    chairLegs(g, 0.44, 0.42, 0.44, wood, 0.06, 0.02, 0.016);
    at(g, rbox(0.46, 0.045, 0.44, 0.03, wood), 0, 0.45, 0);
    // Stretchers.
    for (const sz of [-1, 1]) at(g, cyl(0.011, 0.011, 0.44, wood, 8), 0, 0.16, sz * 0.2, 0, 0, Math.PI / 2);
    // Bow back with spindles.
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (i / 12);
      pts.push(V(-Math.cos(a) * 0.21, 0.47 + Math.sin(a) * 0.48, -0.2 - Math.sin(a) * 0.04));
    }
    tube(g, pts, 0.016, wood, 40);
    for (let i = 1; i < 8; i++) {
      const x = -0.21 + (i / 8) * 0.42;
      const yTop = 0.47 + Math.sqrt(Math.max(0, 1 - (x / 0.21) ** 2)) * 0.48;
      rod(g, V(x * 0.95, 0.47, -0.19), V(x, yTop - 0.01, -0.2 - (yTop - 0.47) / 0.48 * 0.04), 0.008, wood, 8);
    }
  } else if (v === 'chair_cane') {
    const frame = mat(col ?? C.black, 0.5, 0.2);
    const cane = mat('#c9a878', 0.85);
    chairLegs(g, 0.46, 0.46, 0.44, frame, 0.0, 0.016, 0.014);
    at(g, rbox(0.47, 0.035, 0.47, 0.012, frame), 0, 0.44, 0);
    at(g, puffy(0.44, 0.07, 0.44, M.fabric(C.oat), 0.25, 0.2), 0, 0.49, 0.01);
    for (const sx of [-1, 1]) at(g, cyl(0.014, 0.014, 0.5, frame, 8), sx * 0.215, 0.69, -0.215, -0.1, 0, 0);
    at(g, rbox(0.45, 0.035, 0.03, 0.01, frame), 0, 0.93, -0.24, -0.1, 0, 0);
    const panel = rbox(0.4, 0.3, 0.012, 0.01, cane);
    at(g, panel, 0, 0.74, -0.226, -0.1, 0, 0);
    const weave = mat('#a7855a', 0.85);
    // Woven lattice kept inside the panel.
    const back = new THREE.Group();
    for (let i = 0; i < 9; i++) at(back, box(0.004, 0.27, 0.004, weave), -0.17 + i * 0.0425, 0, 0);
    for (let i = 0; i < 7; i++) at(back, box(0.37, 0.004, 0.004, weave), 0, -0.12 + i * 0.04, 0.002);
    at(g, back, 0, 0.74, -0.218, -0.1, 0, 0);
  } else if (v === 'bench') {
    const w = 1.4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, cyl(0.022, 0.016, 0.4, M.oak(), 10), sx * (w / 2 - 0.08), 0.2, sz * 0.13);
    for (const sx of [-1, 1]) at(g, cyl(0.011, 0.011, 0.26, M.oak(), 8), sx * (w / 2 - 0.08), 0.13, 0, Math.PI / 2, 0, 0);
    at(g, rbox(w, 0.04, 0.38, 0.012, M.oak()), 0, 0.4, 0);
    at(g, puffy(w - 0.02, 0.09, 0.38, M.fabric(col ?? C.oat), 0.2, 0.15), 0, 0.46, 0);
  } else if (v === 'sideboard') {
    const w = 1.8, d = 0.45, h = 0.78;
    const wood = mat(col ?? C.oak, 0.6);
    const flute = mat(shade(col ?? C.oak, -0.04), 0.65);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, cyl(0.02, 0.015, 0.16, M.black(), 10), sx * (w / 2 - 0.08), 0.08, sz * (d / 2 - 0.06));
    at(g, rbox(w, h - 0.16, d, 0.015, wood), 0, 0.16 + (h - 0.16) / 2, 0);
    const doors = 3, dw = (w - 0.06) / doors;
    for (let i = 0; i < doors; i++) {
      const cx = -w / 2 + 0.03 + dw * (i + 0.5);
      at(g, rbox(dw - 0.012, h - 0.24, 0.015, 0.004, wood), cx, 0.2 + (h - 0.24) / 2, d / 2);
      for (let f = 0; f < 10; f++) {
        const fx = cx - dw / 2 + 0.035 + f * ((dw - 0.07) / 9);
        at(g, cyl(0.011, 0.011, h - 0.3, flute, 8), fx, 0.2 + (h - 0.24) / 2, d / 2 + 0.008);
      }
      at(g, sph(0.014, M.brass(), 10, 8), cx + (i === 1 ? 0 : (i ? -1 : 1) * (dw / 2 - 0.05)), 0.5, d / 2 + 0.03);
    }
    // Styled top: vase with stems and a low bowl.
    at(g, lathe([[0, 0], [0.07, 0], [0.09, 0.08], [0.07, 0.2], [0.035, 0.26], [0.04, 0.28], [0, 0.28]], mat(C.chalk, 0.5), 24), -0.55, h, 0);
    for (let i = 0; i < 3; i++) rod(g, V(-0.55, h + 0.26, 0), V(-0.55 + (i - 1) * 0.1, h + 0.55 + i * 0.03, (i - 1) * 0.04), 0.004, mat(C.leaf, 0.8), 5);
    at(g, lathe([[0, 0], [0.06, 0], [0.16, 0.06], [0.155, 0.065], [0.05, 0.012], [0, 0.012]], mat(C.walnut, 0.5), 32), 0.45, h, 0);
  } else if (v === 'hutch') {
    const w = 0.95, d = 0.42, h = 1.95;
    const frame = mat(col ?? C.black, 0.5, 0.2);
    at(g, rbox(w, 0.8, d, 0.012, frame), 0, 0.4 + 0.06, 0);
    for (const sx of [-1, 1]) at(g, rbox(w / 2 - 0.02, 0.66, 0.015, 0.004, mat(shade(col ?? C.black, 0.04), 0.5, 0.2)), sx * (w / 4), 0.47, d / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, box(0.04, 0.06, 0.04, frame), sx * (w / 2 - 0.04), 0.03, sz * (d / 2 - 0.04));
    const up = new THREE.Group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(up, box(0.03, h - 0.86, 0.03, frame), sx * (w / 2 - 0.015), (h - 0.86) / 2, sz * (d / 2 - 0.03));
    at(up, rbox(w + 0.02, 0.04, d, 0.008, frame), 0, h - 0.86, 0);
    at(up, box(w - 0.03, h - 0.9, 0.01, mat(C.charcoal, 0.7)), 0, (h - 0.88) / 2, -d / 2 + 0.03);
    for (let s = 1; s <= 3; s++) {
      const y = s * 0.27;
      at(up, box(w - 0.04, 0.012, d - 0.06, M.glass(0.5)), 0, y - 0.006, 0);
      for (let k = 0; k < 4; k++) plate(up, -0.32 + k * 0.21, y, -0.05, 0.075 + (s % 2) * 0.01);
      if (s !== 2) for (let k = 0; k < 4; k++) wineGlass(up, -0.3 + k * 0.2, y + 0.024, 0.09, 0.7);
    }
    at(up, box(w - 0.04, 0.012, d - 0.06, M.glass(0.5)), 0, 0.006, 0);
    at(up, box(w - 0.04, h - 0.92, 0.008, M.glass(0.18)), 0, (h - 0.88) / 2, d / 2 - 0.02);
    at(up, box(0.012, h - 0.92, 0.014, frame), 0, (h - 0.88) / 2, d / 2 - 0.015);
    up.position.y = 0.86;
    g.add(up);
  } else if (v === 'bar_cart') {
    const metal = mat(col ?? C.brass, 0.3, 0.8);
    const w = 0.8, d = 0.42;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(g, V(sx * w / 2, 0.08, sz * d / 2), V(sx * w / 2, 0.84, sz * d / 2), 0.011, metal);
    for (const y of [0.18, 0.62]) {
      at(g, box(w - 0.01, 0.01, d - 0.01, M.glass(0.45)), 0, y, 0);
      for (const sz of [-1, 1]) rod(g, V(-w / 2, y + 0.04, sz * d / 2), V(w / 2, y + 0.04, sz * d / 2), 0.008, metal);
      for (const sx of [-1, 1]) rod(g, V(sx * w / 2, y + 0.04, -d / 2), V(sx * w / 2, y + 0.04, d / 2), 0.008, metal);
    }
    tube(g, [V(-w / 2, 0.84, -d / 2), V(-w / 2 - 0.08, 0.86, 0), V(-w / 2, 0.84, d / 2)], 0.011, metal, 16);
    for (const sz of [-1, 1]) {
      at(g, tor(0.07, 0.015, M.black(), 8, 24), w / 2, 0.075, sz * d / 2, 0, 0, 0);
      at(g, cyl(0.02, 0.02, 0.03, metal, 10), w / 2, 0.075, sz * d / 2, Math.PI / 2, 0, 0);
      at(g, cyl(0.025, 0.025, 0.04, M.black(), 10), -w / 2, 0.02, sz * d / 2);
    }
    bottle(g, -0.25, 0.625, -0.05, '#2f4a35', 0.3);
    bottle(g, -0.15, 0.625, 0.06, '#7a3a2a', 0.26);
    bottle(g, -0.05, 0.625, -0.08, '#c9b07a', 0.24);
    for (let i = 0; i < 3; i++) wineGlass(g, 0.12 + i * 0.09, 0.625, 0.05, 0.7);
    at(g, cyl(0.05, 0.04, 0.12, M.chrome(), 16), 0.25, 0.685, -0.08);
    at(g, rbox(0.3, 0.03, 0.2, 0.008, M.walnut()), 0.1, 0.2, 0);
  } else if (v === 'centrepiece') {
    at(g, rbox(1.3, 0.004, 0.36, 0.002, M.fabric(col ?? C.oat)), 0, 0.002, 0);
    for (const sx of [-1, 1]) {
      at(g, lathe([[0, 0], [0.045, 0], [0.045, 0.01], [0.012, 0.03], [0.01, 0.14], [0.02, 0.16], [0.018, 0.17], [0, 0.17]], M.brass(), 20), sx * 0.35, 0.004, 0);
      at(g, cyl(0.011, 0.011, 0.2, mat(C.chalk, 0.6), 12), sx * 0.35, 0.27, 0);
      const fl = M.glow('#ffb35c', 1.6);
      gl.push(fl);
      at(g, sph(0.012, fl, 8, 6), sx * 0.35, 0.385, 0).scale.set(1, 1.8, 1);
    }
    at(g, lathe([[0, 0], [0.07, 0], [0.09, 0.05], [0.06, 0.13], [0.03, 0.17], [0.035, 0.19], [0, 0.19]], mat(C.blush, 0.6), 24), 0, 0.004, 0);
    const greens = mat(C.leaf, 0.8);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      rod(g, V(0, 0.19, 0), V(Math.cos(a) * 0.12, 0.34 + (i % 3) * 0.04, Math.sin(a) * 0.08), 0.004, greens, 5);
      at(g, sph(0.03, mat(i % 2 ? C.white : C.pink, 0.85), 10, 8), Math.cos(a) * 0.12, 0.35 + (i % 3) * 0.04, Math.sin(a) * 0.08);
    }
  } else if (v === 'wine_rack') {
    const w = 0.62, h = 1.2, d = 0.32;
    const metal = mat(col ?? C.black, 0.45, 0.4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(g, box(0.025, h, 0.025, metal), sx * (w / 2), h / 2, sz * (d / 2));
    const rows = 5, cols = 4;
    for (let r = 0; r < rows; r++) {
      const y = 0.12 + r * 0.22;
      for (const sz of [-1, 1]) at(g, box(w, 0.012, 0.012, metal), 0, y - 0.045, sz * (d / 2));
      for (let c = 0; c < cols; c++) {
        const x = -w / 2 + 0.08 + c * ((w - 0.16) / (cols - 1));
        at(g, tor(0.045, 0.006, metal, 6, 16), x, y, d / 2, 0, 0, 0);
        if ((r * 7 + c * 3) % 5 !== 0) bottle(g, x, y, -d / 2 - 0.02, (r + c) % 3 ? '#23392a' : '#5a1f24', 0.34, true);
      }
    }
    at(g, rbox(w + 0.04, 0.03, d + 0.04, 0.008, mat(C.oak, 0.6)), 0, h + 0.015, 0);
  } else if (v === 'pendant_linear') {
    const L = 1.4, y = 2.25;
    const black = mat(col ?? C.black, 0.45, 0.25);
    at(g, rbox(0.3, 0.02, 0.06, 0.006, black), 0, 3.29, 0);
    for (const sx of [-1, 1]) rod(g, V(sx * (L / 2 - 0.15), 3.28, 0), V(sx * (L / 2 - 0.15), y + 0.04, 0), 0.003, black, 5);
    at(g, rbox(L, 0.07, 0.1, 0.02, black), 0, y, 0);
    const glow = M.glow('#ffd9a0', opts.active ? 1.8 : 0.6);
    gl.push(glow);
    at(g, box(L - 0.04, 0.006, 0.07, glow), 0, y - 0.036, 0);
  } else if (v === 'chandelier_globe') {
    const metal = mat(col ?? C.brass, 0.3, 0.8);
    const opal = makeOpal(opts.active);
    gl.push(opal);
    at(g, cyl(0.08, 0.08, 0.025, metal, 24), 0, 3.29, 0);
    rod(g, V(0, 3.28, 0), V(0, 2.55, 0), 0.008, metal, 8);
    at(g, sph(0.045, metal, 16, 12), 0, 2.55, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const len = i % 2 ? 0.38 : 0.28;
      const tip = V(Math.cos(a) * len, 2.55 + (i % 2 ? 0.0 : 0.12), Math.sin(a) * len);
      rod(g, V(0, 2.55, 0), tip, 0.007, metal, 8);
      at(g, cyl(0.02, 0.02, 0.03, metal, 10), tip.x, tip.y + 0.015, tip.z);
      at(g, sph(0.075, opal, 20, 14), tip.x, tip.y + 0.09, tip.z);
    }
  } else if (v === 'rug_round') {
    const r = num(params.radius, 1.2);
    const base = new THREE.Color(col ?? '#c9b48e');
    const rings = 9;
    for (let i = 0; i < rings; i++) {
      const rr = r * (1 - i / rings);
      at(g, cyl(rr, rr, 0.012 + i * 0.0006, mat(base.clone().offsetHSL(0, 0, i % 2 ? -0.05 : 0.02), 0.97), 64), 0, 0.006, 0);
    }
    at(g, tor(r - 0.01, 0.012, mat(base.clone().offsetHSL(0, 0, -0.1), 0.97), 6, 72), 0, 0.012, 0, Math.PI / 2, 0, 0);
  } else if (v === 'place_setting') {
    at(g, rbox(0.42, 0.004, 0.32, 0.01, M.fabric(col ?? C.oat)), 0, 0.002, 0);
    plate(g, 0, 0.004, 0, 0.15, C.charcoal);
    plate(g, 0, 0.018, 0, 0.12, C.white);
    plate(g, 0, 0.032, 0, 0.085, C.white);
    const steel = M.steel();
    for (const [x, len] of [[-0.18, 0.19], [-0.2, 0.17], [0.18, 0.2], [0.2, 0.18]] as Array<[number, number]>) at(g, rbox(0.012, 0.004, len, 0.002, steel), x, 0.006, 0);
    at(g, rbox(0.06, 0.012, 0.16, 0.004, M.fabric(C.blush)), -0.24, 0.008, 0);
    wineGlass(g, 0.17, 0.004, -0.15, 0.9);
  } else if (v === 'wall_plate_shelf') {
    const w = num(params.width, 1.2);
    const wood = mat(col ?? C.oak, 0.6);
    at(g, rbox(w, 0.035, 0.2, 0.008, wood), 0, -0.15, 0.1);
    at(g, rbox(w, 0.035, 0.2, 0.008, wood), 0, 0.2, 0.1);
    for (const sx of [-1, 1]) at(g, rbox(0.03, 0.42, 0.2, 0.006, wood), sx * (w / 2 - 0.015), 0.02, 0.1);
    for (const y of [-0.05, 0.3]) rod(g, V(-w / 2 + 0.03, y, 0.17), V(w / 2 - 0.03, y, 0.17), 0.006, M.brass(), 8);
    const cols = [C.white, C.blush, C.sky, C.white, C.sage];
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Group();
      plate(p, 0, 0, 0, 0.12, cols[i]);
      at(g, p, -w / 2 + 0.18 + i * ((w - 0.36) / 3), -0.13 + 0.12, 0.09, -Math.PI / 2 + 0.25, 0, 0);
    }
    for (let i = 0; i < 6; i++) at(g, lathe([[0, 0], [0.035, 0], [0.04, 0.09], [0.042, 0.1], [0, 0.1]], mat(cols[(i + 2) % 5], 0.5), 16), -w / 2 + 0.12 + i * ((w - 0.24) / 5), 0.2175, 0.1);
  }
  glows(g, gl);
  return g;
}

function makeOpal(active?: boolean) {
  const m = mat('#f4f1ea', 0.35);
  m.emissive = new THREE.Color('#ffe2b8');
  m.emissiveIntensity = active ? 1.2 : 0.35;
  return m;
}
