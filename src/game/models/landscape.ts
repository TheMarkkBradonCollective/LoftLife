import * as THREE from 'three';
import { box, cyl, makeMat, palette, place, sphere, type KitOptions } from './helpers';

/**
 * Landscaping set: street trees, clipped shrubs, flowering beds, boulders and
 * the small site planting that fills planters and verges. Foliage is built from
 * a handful of clustered low-poly volumes so it reads as leaf mass instead of a
 * single hard-edged blob.
 */

type Params = Record<string, any>;
const num = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? v : f);
const str = (v: unknown, f: string) => (typeof v === 'string' ? v : f);

const BARK = 0x6b5238;
const LEAF = 0x47763f;
const LEAF_LIGHT = 0x6b9a55;
const LEAF_DARK = 0x2f5a34;

function leafMats() {
  return {
    dark: makeMat(LEAF_DARK, { roughness: 0.94 }),
    mid: makeMat(LEAF, { roughness: 0.92 }),
    light: makeMat(LEAF_LIGHT, { roughness: 0.9 }),
  };
}

/** A canopy of overlapping spheres, slightly flattened, with a varied silhouette. */
function canopyCluster(group: THREE.Group, radius: number, height: number, spread: number, count: number, mats: ReturnType<typeof leafMats>, seg = 12) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.399;
    const t = i / count;
    const r = spread * (0.4 + 0.6 * ((i % 5) / 4));
    const blob = sphere(radius * (0.68 + (i % 4) * 0.09), i % 3 === 0 ? mats.light : i % 3 === 1 ? mats.mid : mats.dark, seg);
    place(group, blob, Math.cos(a) * r, height + (t - 0.5) * radius * 1.2, Math.sin(a) * r);
    blob.scale.set(1, 0.86, 1);
  }
}

export function buildPlantingTree(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'broadleaf');
  const scale = num(params.scale, 1);
  const mats = leafMats();
  const bark = makeMat(BARK, { roughness: 0.95 });
  const city = str(params.lod, 'detail') === 'city';
  const seg = city ? 8 : 12;
  if (variant === 'palm') {
    place(group, cyl(0.1, 0.19, 3.2, bark, 12), 0, 1.6, 0);
    for (let i = 0; i < 9; i++) {
      place(group, cyl(0.125 - i * 0.004, 0.14 - i * 0.004, 0.07, makeMat(0x7d6446, { roughness: 0.95 }), 12), 0, 0.34 + i * 0.34, 0);
    }
    // Each frond is a curved rachis with leaflets, rotated around the crown.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const len = 1.4 + (i % 3) * 0.16;
      const frond = new THREE.Group();
      const rachis = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.14, len * 0.38),
        new THREE.Vector3(0, -0.1, len * 0.72),
        new THREE.Vector3(0, -0.46, len),
      ]);
      frond.add(new THREE.Mesh(new THREE.TubeGeometry(rachis, 12, 0.022, 5, false), mats.dark));
      for (let k = 1; k <= 6; k++) {
        const t = k / 7;
        const point = rachis.getPoint(t);
        const size = 0.46 * (1 - t * 0.35);
        for (const side of [-1, 1]) {
          const leaflet = new THREE.Mesh(new THREE.ConeGeometry(0.05, size, 3), k % 2 ? mats.mid : mats.light);
          leaflet.scale.set(1, 1, 0.4);
          place(frond, leaflet, side * size * 0.32, point.y - 0.04, point.z, 0, 0, side * 1.05);
        }
      }
      frond.rotation.y = a;
      place(group, frond, 0, 3.16, 0);
    }
    place(group, sphere(0.13, mats.mid, 10), 0, 3.14, 0);
  } else if (variant === 'cycad') {
    place(group, cyl(0.17, 0.23, 0.55, makeMat(0x7a5f42, { roughness: 0.95 }), 10), 0, 0.28, 0);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2;
      const len = 0.66 + (i % 2) * 0.12;
      const frond = new THREE.Group();
      const rachis = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.3, len * 0.5),
        new THREE.Vector3(0, 0.24, len),
      ]);
      frond.add(new THREE.Mesh(new THREE.TubeGeometry(rachis, 8, 0.016, 4, false), mats.dark));
      for (let k = 1; k <= 5; k++) {
        const point = rachis.getPoint(k / 6);
        for (const side of [-1, 1]) {
          const leaflet = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.24, 3), k % 2 ? mats.mid : mats.light);
          leaflet.scale.set(1, 1, 0.4);
          place(frond, leaflet, side * 0.1, point.y, point.z, 0, 0, side * 1.1);
        }
      }
      frond.rotation.y = a;
      place(group, frond, 0, 0.56, 0);
    }
  } else if (variant === 'young') {
    place(group, cyl(0.06, 0.09, 2.1, bark, 9), 0, 1.05, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.9;
      place(group, cyl(0.03, 0.04, 0.5, bark, 7), Math.cos(a) * 0.14, 1.6 + i * 0.14, Math.sin(a) * 0.14, 0, 0, Math.cos(a) * 0.7);
    }
    canopyCluster(group, 0.42, 2.2, 0.28, city ? 5 : 7, mats, seg);
  } else if (variant === 'oval') {
    place(group, cyl(0.13, 0.2, 2.6, bark, 10), 0, 1.3, 0);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1;
      place(group, cyl(0.05, 0.08, 1.0, bark, 8), Math.cos(a) * 0.2, 2.4, Math.sin(a) * 0.2, 0, 0, Math.cos(a) * 0.5);
    }
    const ovalCount = city ? 6 : 9;
    for (let i = 0; i < ovalCount; i++) {
      const t = i / (ovalCount - 1);
      const blob = sphere(0.62 - t * 0.16, i % 2 ? mats.mid : mats.dark, seg);
      blob.scale.set(0.9, 1.15, 0.9);
      place(group, blob, Math.cos(i * 2.1) * 0.42 * (1 - t * 0.5), 2.5 + t * 1.5, Math.sin(i * 2.1) * 0.42 * (1 - t * 0.5));
    }
  } else {
    place(group, cyl(0.16, 0.26, 2.3, bark, 11), 0, 1.15, 0);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7;
      place(group, cyl(0.06, 0.1, 1.1, bark, 8), Math.cos(a) * 0.3, 2.3, Math.sin(a) * 0.3, 0, 0, Math.cos(a) * 0.75);
    }
    canopyCluster(group, 0.95, 3.3, 0.75, city ? 9 : 14, mats, seg);
    canopyCluster(group, 0.6, 4.0, 0.4, city ? 4 : 6, mats, seg);
  }
  group.scale.setScalar(scale);
  return group;
}

export function buildPlantingShrub(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'round');
  const mats = leafMats();
  const city = str(params.lod, 'detail') === 'city';
  const seg = city ? 7 : 10;
  const width = num(params.width, 1.2);
  const height = num(params.height, variant === 'low' ? 0.45 : variant === 'hedge' ? 1.0 : 0.8);
  if (variant === 'hedge') {
    place(group, box(width, height, num(params.depth, 0.7), mats.dark), 0, height / 2, 0);
    const rows = Math.max(2, Math.round(width / 0.22));
    for (let i = 0; i < rows; i++) {
      const x = -width / 2 + (width / rows) * (i + 0.5);
      place(group, sphere(0.16 + (i % 3) * 0.02, i % 2 ? mats.mid : mats.light, 7), x, height, (i % 2 ? 0.18 : -0.18), 0, i, 0);
    }
  } else if (variant === 'low') {
    for (let i = 0; i < (city ? 5 : 7); i++) {
      const a = i * 1.9;
      const blob = sphere(0.3 + (i % 3) * 0.05, i % 2 ? mats.mid : mats.light, seg);
      blob.scale.set(1.2, 0.6, 1.2);
      place(group, blob, Math.cos(a) * width * 0.3, 0.2, Math.sin(a) * width * 0.2);
    }
  } else {
    for (let i = 0; i < (city ? 6 : 9); i++) {
      const a = i * 2.3;
      const r = width * (0.18 + (i % 3) * 0.08);
      const blob = sphere(0.26 + (i % 4) * 0.05, i % 3 === 0 ? mats.light : i % 3 === 1 ? mats.mid : mats.dark, seg);
      place(group, blob, Math.cos(a) * r, height * (0.4 + (i % 3) * 0.12), Math.sin(a) * r);
    }
  }
  return group;
}

export function buildFlowerShrub(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'pink');
  const mats = leafMats();
  const city = str(params.lod, 'detail') === 'city';
  const width = num(params.width, 1.1);
  if (variant === 'lavender') {
    const bloom = makeMat(0x8f7bbf, { roughness: 0.8 });
    for (let i = 0; i < 18; i++) {
      const a = i * 2.399;
      const r = width * 0.32 * Math.sqrt((i + 1) / 18);
      place(group, sphere(0.14, i % 2 ? mats.dark : mats.mid, 8), Math.cos(a) * r, 0.1, Math.sin(a) * r).scale.set(1, 0.6, 1);
    }
    for (let i = 0; i < 26; i++) {
      const a = i * 2.399;
      const r = width * 0.34 * Math.sqrt((i + 1) / 26);
      const h = 0.38 + (i % 5) * 0.055;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      place(group, cyl(0.006, 0.009, h, mats.dark, 4), x, h / 2 + 0.12, z);
      for (let k = 0; k < 4; k++) {
        place(group, sphere(0.022, bloom, 6), x, h + 0.12 - k * 0.032, z);
      }
    }
  } else if (variant === 'wildflower') {
    const flowerColors = [0xd98fb8, 0xe4c766, 0xcfd8e0, 0xb27ac9];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.399;
      const r = width * 0.28 * Math.sqrt((i + 1) / 9);
      place(group, sphere(0.17, i % 2 ? mats.dark : mats.mid, 8), Math.cos(a) * r, 0.12, Math.sin(a) * r).scale.set(1.1, 0.55, 1.1);
    }
    for (let i = 0; i < 18; i++) {
      const a = i * 2.1;
      const r = width * 0.34 * Math.sqrt((i + 1) / 18);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.26 + (i % 4) * 0.055;
      place(group, cyl(0.007, 0.009, h, mats.mid, 4), x, h / 2 + 0.18, z);
      place(group, sphere(0.03, makeMat(flowerColors[i % 4], { roughness: 0.78 }), 6), x, h + 0.18, z);
    }
  } else {
    for (let i = 0; i < (city ? 6 : 9); i++) {
      const a = i * 1.8;
      const blob = sphere(0.26 + (i % 3) * 0.05, i % 2 ? mats.mid : mats.dark, city ? 7 : 10);
      blob.scale.set(1.15, 0.8, 1.15);
      place(group, blob, Math.cos(a) * width * 0.26, 0.26, Math.sin(a) * width * 0.22);
    }
    const petals = makeMat(0xe07a9e, { roughness: 0.78 });
    const petalPale = makeMat(0xf0a2bb, { roughness: 0.78 });
    for (let i = 0; i < (city ? 16 : 40); i++) {
      const a = i * 2.399;
      const r = width * 0.34 * Math.sqrt((i + 1) / 40);
      place(group, sphere(0.04, i % 3 === 0 ? petalPale : petals, 6), Math.cos(a) * r, 0.34 + (i % 4) * 0.055, Math.sin(a) * r);
    }
  }
  return group;
}

export function buildBoulder(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const variant = str(params.variant, 'single');
  const stone = makeMat(0x8c8a83, { roughness: 0.95, metalness: 0.02 });
  const stoneDark = makeMat(0x726f68, { roughness: 0.96 });
  const rock = (r: number) => {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), r > 0.5 ? stone : stoneDark);
    mesh.geometry.scale(1, 0.72, 0.9);
    return mesh;
  };
  if (variant === 'cluster') {
    place(group, rock(0.32), 0, 0.2, 0, 0.2, 0.6, 0.1);
    place(group, rock(0.24), 0.38, 0.15, 0.2, 0.1, 1.4, 0.2);
    place(group, rock(0.2), -0.3, 0.13, 0.24, 0.3, 2.1, 0.1);
    place(group, rock(0.15), 0.14, 0.1, -0.28, 0.1, 0.3, 0.2);
  } else {
    const geo = new THREE.IcosahedronGeometry(num(params.radius, 0.62), 1);
    geo.scale(1, 0.72, 0.86);
    const mesh = new THREE.Mesh(geo, stone);
    place(group, mesh, 0, 0.36, 0, 0.1, 0.5, 0.06);
    place(group, sphere(0.3, stoneDark, 8), 0.18, 0.18, 0.22).scale.set(1, 0.6, 1);
  }
  return group;
}

export function buildSteppingStone(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const stone = makeMat(0x8d8a82, { roughness: 0.95 });
  const edge = makeMat(0x6f6c65, { roughness: 0.96 });
  const radius = num(params.radius, 0.55);
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.94, 0.08, 7), stone);
  slab.geometry.scale(1, 1, 0.82);
  place(group, slab, 0, 0.04, 0, 0, 0.4, 0);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, 0.03, 7), edge);
  base.geometry.scale(1, 1, 0.82);
  place(group, base, 0, 0.015, 0, 0, 0.4, 0);
  return group;
}

export function buildHerbPlanter(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const timber = makeMat(0x9c7146, { roughness: 0.85 });
  const timberDark = makeMat(0x7d5936, { roughness: 0.88 });
  const soil = makeMat(0x3a2e25, { roughness: 0.98 });
  const width = num(params.width, 1.0);
  const depth = 0.5;
  const height = 0.4;
  for (let i = 0; i < 3; i++) {
    place(group, box(width, 0.12, 0.04, i % 2 ? timber : timberDark), 0, 0.1 + i * 0.12, depth / 2 - 0.02);
    place(group, box(width, 0.12, 0.04, i % 2 ? timber : timberDark), 0, 0.1 + i * 0.12, -depth / 2 + 0.02);
  }
  for (const sx of [-1, 1]) place(group, box(0.04, height, depth, timber), sx * (width / 2 - 0.02), height / 2, 0);
  place(group, box(width - 0.06, 0.02, depth - 0.06, soil), 0, height - 0.04, 0);
  const herb = makeMat(0x6c9a56, { roughness: 0.9 });
  const herbPale = makeMat(0x93b56f, { roughness: 0.9 });
  const clusters = Math.max(3, Math.round(width / 0.28));
  for (let i = 0; i < clusters; i++) {
    const x = -width / 2 + 0.16 + i * ((width - 0.32) / Math.max(1, clusters - 1));
    for (let k = 0; k < 5; k++) {
      const a = k * 1.7;
      place(group, sphere(0.075, k % 2 ? herb : herbPale, 8), x + Math.cos(a) * 0.06, height + 0.06 + (k % 3) * 0.03, Math.sin(a) * 0.06);
    }
  }
  return group;
}

export function buildGrassTuft(params: Params, opts: KitOptions) {
  const group = new THREE.Group();
  const green = makeMat(0x8fa35a, { roughness: 0.9 });
  const pale = makeMat(0xc8bb84, { roughness: 0.9 });
  const count = num(params.blades, 16);
  const height = num(params.height, 0.62);
  for (let i = 0; i < count; i++) {
    const a = i * 2.399;
    const r = 0.06 + (i % 4) * 0.035;
    const h = height * (0.6 + (i % 5) * 0.1);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.018, h, 3), i % 7 === 0 ? pale : green);
    place(group, blade, Math.cos(a) * r, h / 2, Math.sin(a) * r, Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35);
  }
  return group;
}
