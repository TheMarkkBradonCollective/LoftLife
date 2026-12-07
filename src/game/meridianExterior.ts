import * as THREE from 'three';
import { uzToWorldX } from './cityLayout';

/**
 * The Meridian — city exterior.
 *
 * The interior plans live in `shared/resort-architecture.mjs` (see
 * docs/MERIDIAN-BUILDING.md). This module is their exterior expression at city
 * scale: three wings on the hotel's own blocks, joined over the retained
 * streets by two glazed galleries, with the arrival portal on the north face
 * opening onto the existing civic plaza.
 *
 * Geometry is built in the city's (u, z) street space and converted with
 * `uzToWorldX`, so every wall is parallel to the diagonal street grid the
 * blocks are laid out on. Heights are the plan's storey stack measured from
 * the pavement: podium 0-9.6 m (Level 1), entertainment 9.6-16.8 (Level 2),
 * six residential floors 16.8-38.4 (Levels 3-8), rooftop 38.4-43.8 (Level 9).
 */

const PAVEMENT = 0.16;

export const MERIDIAN_LEVEL_HEIGHTS = Object.freeze({
  lobbyTop: 9.6,
  entertainmentTop: 16.8,
  residentialTop: 38.4,
  roofTop: 43.8,
  lanternTop: 47.6,
});

const FLOOR = 3.6;

interface Accumulator {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

function createAccumulator(): Accumulator {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function pushQuadUV(
  acc: Accumulator,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  uv0: [number, number],
  uv1: [number, number],
  uv2: [number, number],
  uv3: [number, number]
) {
  const base = acc.positions.length / 3;
  const ax = p1[0] - p0[0];
  const ay = p1[1] - p0[1];
  const az = p1[2] - p0[2];
  const bx = p2[0] - p0[0];
  const by = p2[1] - p0[1];
  const bz = p2[2] - p0[2];
  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  acc.positions.push(...p0, ...p1, ...p2, ...p3);
  acc.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
  acc.uvs.push(...uv0, ...uv1, ...uv2, ...uv3);
  acc.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

type UvScale = { u: number; v: number };

/** A sheared prism in street space: walls parallel to the (u, z) block edges. */
function pushPrism(
  acc: Accumulator,
  u0: number,
  u1: number,
  z0: number,
  z1: number,
  y0: number,
  y1: number,
  uvScale: UvScale = { u: 1, v: 1 },
  includeTop = true
) {
  const x00 = uzToWorldX(u0, z0);
  const x10 = uzToWorldX(u1, z0);
  const x11 = uzToWorldX(u1, z1);
  const x01 = uzToWorldX(u0, z1);
  const wSpan = (u1 - u0) / uvScale.u;
  const dSpan = Math.hypot(x01 - x00, z1 - z0) / uvScale.u;
  const hSpan = (y1 - y0) / uvScale.v;

  if (includeTop) {
    pushQuadUV(
      acc,
      [x01, y1, z1],
      [x11, y1, z1],
      [x10, y1, z0],
      [x00, y1, z0],
      [0, dSpan],
      [wSpan, dSpan],
      [wSpan, 0],
      [0, 0]
    );
  }
  // South (+Z)
  pushQuadUV(
    acc,
    [x01, y0, z1],
    [x11, y0, z1],
    [x11, y1, z1],
    [x01, y1, z1],
    [0, 0],
    [wSpan, 0],
    [wSpan, hSpan],
    [0, hSpan]
  );
  // North (-Z)
  pushQuadUV(
    acc,
    [x10, y0, z0],
    [x00, y0, z0],
    [x00, y1, z0],
    [x10, y1, z0],
    [0, 0],
    [wSpan, 0],
    [wSpan, hSpan],
    [0, hSpan]
  );
  // East (+U)
  pushQuadUV(
    acc,
    [x11, y0, z1],
    [x10, y0, z0],
    [x10, y1, z0],
    [x11, y1, z1],
    [0, 0],
    [dSpan, 0],
    [dSpan, hSpan],
    [0, hSpan]
  );
  // West (-U)
  pushQuadUV(
    acc,
    [x00, y0, z0],
    [x01, y0, z1],
    [x01, y1, z1],
    [x00, y1, z0],
    [0, 0],
    [dSpan, 0],
    [dSpan, hSpan],
    [0, hSpan]
  );
}

function mergeMesh(acc: Accumulator, material: THREE.Material, name: string): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(acc.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(acc.normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uvs, 2));
  geometry.setIndex(acc.indices);
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A thin band following the north facade, used for parapets and light coves. */
function northBand(
  acc: Accumulator,
  u0: number,
  u1: number,
  z: number,
  y: number,
  height: number,
  projection = 0.22
) {
  const x0 = uzToWorldX(u0, z - projection);
  const x1 = uzToWorldX(u1, z - projection);
  pushQuadUV(
    acc,
    [x1, y, z - projection],
    [x0, y, z - projection],
    [x0, y + height, z - projection],
    [x1, y + height, z - projection],
    [0, 0],
    [u1 - u0, 0],
    [u1 - u0, height],
    [0, height]
  );
}

export interface MeridianWingSpec {
  id: 'west' | 'central' | 'east';
  u0: number;
  u1: number;
  z0: number;
  z1: number;
  /** Height of the wing's main roof above the pavement. */
  roof: number;
}

export interface MeridianExteriorOptions {
  wings: MeridianWingSpec[];
  quality: 'high' | 'medium' | 'low';
  maxAnisotropy: number;
  facade: {
    map: THREE.Texture;
    emissiveMap: THREE.Texture;
    roughnessMap: THREE.Texture;
  };
  /** World position of the entrance threshold. */
  door: { x: number; z: number };
}

export interface MeridianExterior {
  group: THREE.Group;
  obstacles: { type: 'box'; x: number; z: number; hw: number; hd: number }[];
  occluders: { u0: number; u1: number; z0: number; z1: number; y0: number; y1: number }[];
}

function wingExtents(wing: MeridianWingSpec) {
  const x0 = uzToWorldX(wing.u0, wing.z0);
  const x1 = uzToWorldX(wing.u1, wing.z1);
  return { x: (x0 + x1) / 2, z: (wing.z0 + wing.z1) / 2, w: x1 - x0, d: wing.z1 - wing.z0 };
}

/** Emissive sign panel; repainted once the bundled brand font is available. */
function signTexture(label: string, sub: string, width = 1024, height = 192): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const paint = () => {
    ctx.fillStyle = '#0d0b12';
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createLinearGradient(0, 0, width, 0);
    glow.addColorStop(0, '#ff6fae');
    glow.addColorStop(0.5, '#c9a4ff');
    glow.addColorStop(1, '#5aa8ff');
    ctx.strokeStyle = glow;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, width - 20, height - 20);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fdf6ea';
    ctx.font = '600 76px Fraunces, Georgia, serif';
    ctx.fillText(label, width / 2, height / 2 + 14);
    ctx.fillStyle = '#e7c98f';
    ctx.font = '500 28px "Plus Jakarta Sans", Helvetica, Arial, sans-serif';
    ctx.fillText(sub, width / 2, height - 30);
  };
  paint();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // Fraunces and Plus Jakarta Sans are bundled webfonts: they load after the
  // first paint, and canvas would otherwise keep the fallback (or, on a system
  // with no installed fonts at all, an empty glyph run).
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      paint();
      texture.needsUpdate = true;
    });
  }
  return texture;
}

export function buildMeridianExterior(options: MeridianExteriorOptions): MeridianExterior {
  const { wings, quality } = options;
  void options.facade;
  const group = new THREE.Group();
  group.name = 'meridian-exterior';
  const obstacles: MeridianExterior['obstacles'] = [];
  const occluders: MeridianExterior['occluders'] = [];
  const low = quality === 'low';

  const limestone = new THREE.MeshStandardMaterial({
    color: 0xefe6d6,
    roughness: 0.68,
    metalness: 0.06,
  });
  const darkStone = new THREE.MeshStandardMaterial({
    color: 0x4a474f,
    roughness: 0.55,
    metalness: 0.24,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: 0x6b5334,
    roughness: 0.3,
    metalness: 0.82,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xd8b45a,
    roughness: 0.22,
    metalness: 0.9,
  });
  const lobbyGlass = new THREE.MeshStandardMaterial({
    color: 0x7fa3b8,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.58,
    emissive: 0xffd9a8,
    emissiveIntensity: low ? 0.16 : 0.3,
  });
  const residenceGlass = new THREE.MeshStandardMaterial({
    color: 0x1b2733,
    roughness: 0.12,
    metalness: 0.55,
    emissive: 0xffe0b4,
    emissiveIntensity: low ? 0.22 : 0.36,
  });
  const lobbyGlow = new THREE.MeshStandardMaterial({
    color: 0xffe6c4,
    roughness: 0.85,
    emissive: 0xffcf96,
    emissiveIntensity: low ? 0.4 : 0.8,
  });
  const bridgeGlass = new THREE.MeshStandardMaterial({
    color: 0x9db9cc,
    roughness: 0.06,
    metalness: 0.4,
    transparent: true,
    opacity: 0.55,
    emissive: 0xc7b6ff,
    emissiveIntensity: low ? 0.2 : 0.42,
  });
  const water = new THREE.MeshStandardMaterial({
    color: 0x2f7f9e,
    roughness: 0.12,
    metalness: 0.55,
    emissive: 0x1d5f7c,
    emissiveIntensity: 0.35,
  });
  const accents = {
    west: new THREE.MeshStandardMaterial({
      color: 0xff6fae,
      emissive: 0xff5f9f,
      emissiveIntensity: low ? 0.7 : 1.5,
      roughness: 0.35,
    }),
    central: new THREE.MeshStandardMaterial({
      color: 0xa06bff,
      emissive: 0x9457ff,
      emissiveIntensity: low ? 0.7 : 1.5,
      roughness: 0.35,
    }),
    east: new THREE.MeshStandardMaterial({
      color: 0x5aa8ff,
      emissive: 0x3f95ff,
      emissiveIntensity: low ? 0.7 : 1.5,
      roughness: 0.35,
    }),
  };

  const central = wings.find((w) => w.id === 'central') ?? wings[1] ?? wings[0];
  const west = wings.find((w) => w.id === 'west');
  const east = wings.find((w) => w.id === 'east');
  const doorU = options.door.x; // world x; converted back below where needed
  void doorU;

  // ---- Wings -------------------------------------------------------------
  for (const wing of wings) {
    const isCentral = wing === central;
    const roof = Math.min(wing.roof, MERIDIAN_LEVEL_HEIGHTS.roofTop);

    // Level 1: double-height glazed podium, stone piers at the corners.
    const lobby = createAccumulator();
    pushPrism(lobby, wing.u0, wing.u1, wing.z0, wing.z1, PAVEMENT, MERIDIAN_LEVEL_HEIGHTS.lobbyTop, {
      u: 9,
      v: 4.8,
    });
    group.add(mergeMesh(lobby, lobbyGlass, `meridian:${wing.id}:lobby`));

    // Level 2: entertainment volume, solid with bronze reveals.
    const casino = createAccumulator();
    pushPrism(casino, wing.u0, wing.u1, wing.z0, wing.z1, MERIDIAN_LEVEL_HEIGHTS.lobbyTop, MERIDIAN_LEVEL_HEIGHTS.entertainmentTop, {
      u: 6,
      v: 7.2,
    });
    group.add(mergeMesh(casino, darkStone, `meridian:${wing.id}:entertainment`));

    // Levels 3-8: limestone spandrels with a continuous ribbon window per
    // floor, the residential expression the interiors are planned around.
    const residences = createAccumulator();
    pushPrism(
      residences,
      wing.u0,
      wing.u1,
      wing.z0,
      wing.z1,
      MERIDIAN_LEVEL_HEIGHTS.entertainmentTop,
      Math.min(roof, MERIDIAN_LEVEL_HEIGHTS.residentialTop),
      { u: 4, v: 3.6 }
    );
    group.add(mergeMesh(residences, limestone, `meridian:${wing.id}:residences`));
    const ribbons = createAccumulator();
    const ribbonTop = Math.min(roof, MERIDIAN_LEVEL_HEIGHTS.residentialTop);
    for (let y = MERIDIAN_LEVEL_HEIGHTS.entertainmentTop; y + 1.75 <= ribbonTop - 0.2; y += FLOOR) {
      pushPrism(
        ribbons,
        wing.u0 + 0.5,
        wing.u1 - 0.5,
        wing.z0 - 0.22,
        wing.z0 + 0.08,
        y + 1.05,
        y + 2.8,
        { u: 9, v: 1.3 },
        false
      );
      // East and west returns so the window band wraps the wing.
      pushPrism(
        ribbons,
        wing.u0 - 0.22,
        wing.u0 + 0.08,
        wing.z0 + 1.6,
        wing.z1 - 1.6,
        y + 1.05,
        y + 2.8,
        { u: 9, v: 1.3 },
        false
      );
      pushPrism(
        ribbons,
        wing.u1 - 0.08,
        wing.u1 + 0.22,
        wing.z0 + 1.6,
        wing.z1 - 1.6,
        y + 1.05,
        y + 2.8,
        { u: 9, v: 1.3 },
        false
      );
    }
    group.add(mergeMesh(ribbons, residenceGlass, `meridian:${wing.id}:ribbons`));

    // Lobby glow behind the double-height glazing so the podium reads as a
    // lit interior rather than a blank panel.
    const glow = createAccumulator();
    pushPrism(
      glow,
      wing.u0 + 1.2,
      wing.u1 - 1.2,
      wing.z0 + 0.5,
      wing.z0 + 0.58,
      PAVEMENT + 0.9,
      MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 1.4,
      { u: 3, v: 4 },
      false
    );
    group.add(mergeMesh(glow, lobbyGlow, `meridian:${wing.id}:lobby-glow`));

    // Rooftop volume (only the wing whose roof is above the residential top).
    if (roof > MERIDIAN_LEVEL_HEIGHTS.residentialTop + 0.5) {
      const inset = 2.2;
      const crown = createAccumulator();
      pushPrism(
        crown,
        wing.u0 + inset,
        wing.u1 - inset,
        wing.z0 + inset,
        wing.z1 - inset,
        MERIDIAN_LEVEL_HEIGHTS.residentialTop,
        roof,
        { u: 8, v: 5.2 }
      );
      group.add(mergeMesh(crown, lobbyGlass, `meridian:${wing.id}:roof-volume`));
    }

    // Stone corner piers tie the storeys together and give the wings weight.
    for (const u of [wing.u0, wing.u1 - 1.15]) {
      const pier = createAccumulator();
      pushPrism(pier, u, u + 1.15, wing.z0 - 0.35, wing.z1 + 0.35, PAVEMENT, roof + 0.5, { u: 1.4, v: 4 });
      group.add(mergeMesh(pier, limestone, `meridian:${wing.id}:pier`));
    }

    // Bronze parapet ring (never a solid lid: the roofscape has to read).
    const parapet = createAccumulator();
    const pTop = roof + 0.72;
    const pThick = 0.45;
    pushPrism(parapet, wing.u0 - 0.2, wing.u1 + 0.2, wing.z0 - 0.2, wing.z0 - 0.2 + pThick, roof, pTop, { u: 3, v: 1 }, false);
    pushPrism(parapet, wing.u0 - 0.2, wing.u1 + 0.2, wing.z1 + 0.2 - pThick, wing.z1 + 0.2, roof, pTop, { u: 3, v: 1 }, false);
    pushPrism(parapet, wing.u0 - 0.2, wing.u0 - 0.2 + pThick, wing.z0 + 1, wing.z1 - 1, roof, pTop, { u: 3, v: 1 }, false);
    pushPrism(parapet, wing.u1 + 0.2 - pThick, wing.u1 + 0.2, wing.z0 + 1, wing.z1 - 1, roof, pTop, { u: 3, v: 1 }, false);
    group.add(mergeMesh(parapet, bronze, `meridian:${wing.id}:parapet`));
    const cove = createAccumulator();
    northBand(cove, wing.u0 + 0.6, wing.u1 - 0.6, wing.z0 + 0.05, roof - 0.62, 0.18, 0.3);
    group.add(mergeMesh(cove, accents[wing.id], `meridian:${wing.id}:cove`));

    // A single bronze datum at the top residential floor. Per-floor reveals
    // turned the elevation into a grid; the ribbon windows now carry the
    // rhythm on their own.
    const datum = createAccumulator();
    northBand(
      datum,
      wing.u0 + 1.2,
      wing.u1 - 1.2,
      wing.z0 + 0.02,
      Math.min(roof, MERIDIAN_LEVEL_HEIGHTS.residentialTop) - 0.5,
      0.22,
      0.28
    );
    group.add(mergeMesh(datum, bronze, `meridian:${wing.id}:datum`));

    // Balconies on the residential floors of the atrium wing.
    if (isCentral && !low) {
      const balconies = createAccumulator();
      const balconyU0 = wing.u0 + 4.5;
      const balconyU1 = wing.u1 - 4.5;
      for (let i = 0; i < 3; i += 1) {
        const y = MERIDIAN_LEVEL_HEIGHTS.entertainmentTop + FLOOR * (i * 2 + 1);
        pushPrism(
          balconies,
          balconyU0,
          balconyU1,
          wing.z0 - 1.4,
          wing.z0 + 0.1,
          y,
          y + 0.16,
          { u: 2, v: 1 }
        );
        pushPrism(
          balconies,
          balconyU0,
          balconyU1,
          wing.z0 - 1.4,
          wing.z0 - 1.32,
          y + 0.16,
          y + 1.05,
          { u: 2, v: 1 },
          false
        );
      }
      group.add(mergeMesh(balconies, lobbyGlass, 'meridian:central:balconies'));
    }

    // Wing-specific silhouette moves: the west wing steps back above the sixth
    // floor to a planted terrace, the east wing cantilevers three metres over
    // the pavement for its last two storeys.
    if (wing.id === 'west') {
      const terraceY = MERIDIAN_LEVEL_HEIGHTS.entertainmentTop + FLOOR * 4;
      const step = createAccumulator();
      pushPrism(step, wing.u0, wing.u1, wing.z0, wing.z1, terraceY, terraceY + 0.4, { u: 3, v: 1 });
      pushPrism(step, wing.u0 + 2.6, wing.u1 - 2.6, wing.z0 + 2.4, wing.z1 - 2.4, terraceY + 0.4, roof, { u: 3, v: 4 });
      group.add(mergeMesh(step, limestone, 'meridian:west:setback'));
      const terraceRail = createAccumulator();
      pushPrism(terraceRail, wing.u0, wing.u1, wing.z0 - 0.05, wing.z0 + 0.08, terraceY + 0.4, terraceY + 1.45, { u: 2, v: 1 }, false);
      group.add(mergeMesh(terraceRail, bridgeGlass, 'meridian:west:terrace-rail'));
    }
    if (wing.id === 'east') {
      const cantileverY = MERIDIAN_LEVEL_HEIGHTS.entertainmentTop + FLOOR * 4;
      const cap = createAccumulator();
      pushPrism(cap, wing.u0, wing.u1, wing.z0 - 2.6, wing.z1, cantileverY, roof, { u: 4, v: 4 });
      group.add(mergeMesh(cap, limestone, 'meridian:east:cantilever'));
      const underside = createAccumulator();
      pushPrism(underside, wing.u0, wing.u1, wing.z0 - 2.6, wing.z0, cantileverY - 0.35, cantileverY, { u: 2, v: 1 });
      group.add(mergeMesh(underside, bronze, 'meridian:east:cantilever-underside'));
    }

    // Vertical bronze fins on the north face: a tall, colonnaded rhythm
    // instead of an office slab.
    const fins = createAccumulator();
    const finTop = Math.min(roof, MERIDIAN_LEVEL_HEIGHTS.residentialTop) - 0.1;
    const finSpan = wing.u1 - wing.u0 - 2;
    const finCount = Math.max(3, Math.round(finSpan / 6));
    for (let i = 0; i <= finCount; i += 1) {
      const u = wing.u0 + 1 + (finSpan * i) / finCount;
      pushPrism(fins, u, u + 0.22, wing.z0 - 0.5, wing.z0 + 0.05, MERIDIAN_LEVEL_HEIGHTS.entertainmentTop, finTop, {
        u: 1,
        v: 6,
      });
    }
    group.add(mergeMesh(fins, bronze, `meridian:${wing.id}:fins`));

    const ext = wingExtents(wing);
    obstacles.push({ type: 'box', x: ext.x, z: ext.z, hw: ext.w / 2, hd: ext.d / 2 });
    occluders.push({ u0: wing.u0, u1: wing.u1, z0: wing.z0, z1: wing.z1, y0: 0, y1: roof + 1 });
  }

  // Warm slot windows light the entertainment level so the band between the
  // glazed podium and the residences is not a black gap.
  const slots = createAccumulator();
  for (const wing of wings) {
    const bays = Math.max(3, Math.round((wing.u1 - wing.u0) / 5));
    for (let i = 0; i < bays; i += 1) {
      const u = wing.u0 + 1.6 + ((wing.u1 - wing.u0 - 3.2) * i) / bays;
      pushPrism(
        slots,
        u,
        u + 1.1,
        wing.z0 - 0.12,
        wing.z0 + 0.06,
        MERIDIAN_LEVEL_HEIGHTS.lobbyTop + 2.1,
        MERIDIAN_LEVEL_HEIGHTS.entertainmentTop - 1.4,
        { u: 1, v: 2 },
        false
      );
    }
  }
  group.add(mergeMesh(slots, lobbyGlow, 'meridian:entertainment-slots'));

  // ---- Galleries over the retained streets --------------------------------
  const bridgeSpans: { u0: number; u1: number }[] = [];
  if (west && central) bridgeSpans.push({ u0: west.u1, u1: central.u0 });
  if (central && east) bridgeSpans.push({ u0: central.u1, u1: east.u0 });

  const bridgeZ0 = Math.min(central.z0, west?.z0 ?? east?.z0 ?? central.z0) + 1.2;
  const bridgeZ1 = Math.max(central.z1, west?.z1 ?? east?.z1 ?? central.z1) - 1.2;

  for (const [index, span] of bridgeSpans.entries()) {
    const frames = new THREE.Group();
    frames.name = `meridian:bridge-${index}`;
    const lower = createAccumulator();
    pushPrism(lower, span.u0, span.u1, bridgeZ0, bridgeZ1, MERIDIAN_LEVEL_HEIGHTS.lobbyTop, MERIDIAN_LEVEL_HEIGHTS.entertainmentTop, {
      u: 5,
      v: 7.2,
    });
    group.add(mergeMesh(lower, bridgeGlass, `meridian:bridge-${index}:lower`));

    const upper = createAccumulator();
    pushPrism(upper, span.u0, span.u1, bridgeZ0, bridgeZ1, MERIDIAN_LEVEL_HEIGHTS.residentialTop, MERIDIAN_LEVEL_HEIGHTS.residentialTop + 2.6, {
      u: 5,
      v: 2.6,
    });
    group.add(mergeMesh(upper, bridgeGlass, `meridian:bridge-${index}:sky`));

    // Bronze bands at slab and roof level make the span read as structure.
    for (const y of [
      MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 0.35,
      MERIDIAN_LEVEL_HEIGHTS.entertainmentTop - 0.3,
      MERIDIAN_LEVEL_HEIGHTS.residentialTop - 0.3,
      MERIDIAN_LEVEL_HEIGHTS.residentialTop + 2.55,
    ]) {
      const band = createAccumulator();
      pushPrism(band, span.u0 - 0.3, span.u1 + 0.3, bridgeZ0 - 0.2, bridgeZ1 + 0.2, y, y + 0.34, { u: 3, v: 1 });
      group.add(mergeMesh(band, bronze, `meridian:bridge-${index}:band`));
    }
    // Mullions across the glazed gallery.
    const mullions = createAccumulator();
    const bays = Math.max(3, Math.round((span.u1 - span.u0) / 2.6));
    for (let i = 0; i <= bays; i += 1) {
      const u = span.u0 + ((span.u1 - span.u0) * i) / bays;
      pushPrism(mullions, u, u + 0.18, bridgeZ0 - 0.3, bridgeZ0 + 0.05, MERIDIAN_LEVEL_HEIGHTS.lobbyTop, MERIDIAN_LEVEL_HEIGHTS.entertainmentTop, { u: 1, v: 4 }, false);
    }
    group.add(mergeMesh(mullions, bronze, `meridian:bridge-${index}:mullions`));

    // Portal frames where the street passes beneath the galleries.
    for (const z of [bridgeZ0 - 0.2, bridgeZ1 + 0.2]) {
      for (const u of [span.u0, span.u1 - 0.5]) {
        const leg = createAccumulator();
        pushPrism(leg, u, u + 0.5, z - 0.25, z + 0.25, PAVEMENT, MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 0.3, { u: 1, v: 4 });
        group.add(mergeMesh(leg, limestone, `meridian:bridge-${index}:leg`));
      }
    }
    const soffit = createAccumulator();
    pushPrism(
      soffit,
      span.u0 + 0.4,
      span.u1 - 0.4,
      bridgeZ0 + 1.4,
      bridgeZ1 - 1.4,
      MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 0.12,
      MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 0.04,
      { u: 2, v: 1 },
      false
    );
    group.add(mergeMesh(soffit, accents[index === 0 ? 'west' : 'east'], `meridian:bridge-${index}:soffit`));
    group.add(frames);
  }

  // ---- Arrival portal -----------------------------------------------------
  const doorZ = options.door.z;
  const doorUWorld = options.door.x;
  const portalHalfU = 9.5;
  // The door's world x maps back to a u at the facade z.
  const uAtDoor = doorUWorld - 0.42 * doorZ;

  const portalFrame = new THREE.Group();
  portalFrame.name = 'meridian:portal';
  for (let i = -4; i <= 4; i += 1) {
    // Leave the two central bays clear for the doors.
    if (Math.abs(i) <= 1) continue;
    const u = uAtDoor + i * 2.2 - 0.09;
    const fin = createAccumulator();
    pushPrism(fin, u, u + 0.18, doorZ - 0.55, doorZ + 0.35, PAVEMENT, MERIDIAN_LEVEL_HEIGHTS.lobbyTop + 1.2, {
      u: 1,
      v: 6,
    });
    portalFrame.add(mergeMesh(fin, Math.abs(i) === 2 ? brass : bronze, 'meridian:portal-fin'));
  }
  const lintel = createAccumulator();
  pushPrism(
    lintel,
    uAtDoor - portalHalfU,
    uAtDoor + portalHalfU,
    doorZ - 0.7,
    doorZ + 0.45,
    MERIDIAN_LEVEL_HEIGHTS.lobbyTop,
    MERIDIAN_LEVEL_HEIGHTS.lobbyTop + 0.95,
    { u: 4, v: 1.2 }
  );
  portalFrame.add(mergeMesh(lintel, bronze, 'meridian:portal-lintel'));

  // Cantilevered arrival canopy.
  const canopy = createAccumulator();
  pushPrism(
    canopy,
    uAtDoor - 16,
    uAtDoor + 16,
    doorZ - 4.6,
    doorZ + 0.6,
    MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 3.4,
    MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 3.05,
    { u: 5, v: 1 }
  );
  portalFrame.add(mergeMesh(canopy, darkStone, 'meridian:canopy'));
  const canopyGlow = createAccumulator();
  pushPrism(
    canopyGlow,
    uAtDoor - 11.5,
    uAtDoor + 11.5,
    doorZ - 4.3,
    doorZ - 1.2,
    MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 3.5,
    MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 3.44,
    { u: 4, v: 1 },
    false
  );
  portalFrame.add(mergeMesh(canopyGlow, accents.central, 'meridian:canopy-glow'));
  for (const u of [uAtDoor - 12.4, uAtDoor + 12.4]) {
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.55, MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 3.4, 0.55), bronze);
    column.position.set(uzToWorldX(u, doorZ - 4.0), (MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 3.4) / 2, doorZ - 4.0);
    column.castShadow = true;
    portalFrame.add(column);
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, low ? 8 : 16, low ? 8 : 16),
      new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffdfae, emissiveIntensity: 1.5 })
    );
    lamp.position.set(uzToWorldX(u, doorZ - 4.0), MERIDIAN_LEVEL_HEIGHTS.lobbyTop - 3.7, doorZ - 4.0);
    portalFrame.add(lamp);
  }
  group.add(portalFrame);

  // Entrance signage above the canopy, read from the plaza.
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 2.1),
    new THREE.MeshBasicMaterial({
      map: signTexture('THE MERIDIAN', 'RESIDENCES  ·  RESORT  ·  MARKETPLACE'),
      transparent: false,
      toneMapped: false,
    })
  );
  sign.name = 'meridian:entrance-sign';
  sign.position.set(uzToWorldX(uAtDoor, doorZ), MERIDIAN_LEVEL_HEIGHTS.lobbyTop + 2.4, doorZ - 0.08);
  sign.rotation.y = Math.PI;
  group.add(sign);

  // Vertical blade sign on the east wing, visible down the boulevard.
  if (east) {
    const blade = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 12),
      new THREE.MeshBasicMaterial({
        map: signTexture('M', 'MERIDIAN', 256, 1024),
        side: THREE.DoubleSide,
        toneMapped: false,
      })
    );
    blade.name = 'meridian:blade-sign';
    blade.position.set(uzToWorldX(east.u0 - 0.6, east.z0 + 4), 26, east.z0 + 4);
    group.add(blade);
  }

  // ---- Rooftop resort -----------------------------------------------------
  if (central) {
    const roof = MERIDIAN_LEVEL_HEIGHTS.residentialTop;
    const roofTop = Math.max(central.roof, MERIDIAN_LEVEL_HEIGHTS.roofTop);
    // Lantern over the atrium: a glazed barrel running the depth of the wing.
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(5.4, 5.4, (central.z1 - central.z0) * 0.55, low ? 12 : 24, 1, true, 0, Math.PI),
      lobbyGlass
    );
    lantern.name = 'meridian:atrium-lantern';
    lantern.rotation.x = Math.PI / 2;
    lantern.rotation.z = Math.PI;
    lantern.position.set(uzToWorldX((central.u0 + central.u1) / 2, central.z0 + 2), roofTop, central.z0 + 2);
    group.add(lantern);
    const lanternFrame = new THREE.Mesh(
      new THREE.TorusGeometry(5.45, 0.09, 6, low ? 12 : 28, Math.PI),
      brass
    );
    lanternFrame.rotation.set(0, 0, 0);
    lanternFrame.position.copy(lantern.position);
    lanternFrame.position.y += 0.02;
    group.add(lanternFrame);

    // Pool and deck.
    const poolU0 = central.u0 + 6;
    const poolU1 = central.u1 - 6;
    const poolZ0 = central.z0 + 5.5;
    const poolZ1 = central.z1 - 4.5;
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(poolU1 - poolU0, poolZ1 - poolZ0), water);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(
      uzToWorldX((poolU0 + poolU1) / 2, (poolZ0 + poolZ1) / 2),
      roofTop - 0.55,
      (poolZ0 + poolZ1) / 2
    );
    waterMesh.name = 'meridian:pool';
    group.add(waterMesh);

    const coping = createAccumulator();
    const cU0 = poolU0 - 1.1;
    const cU1 = poolU1 + 1.1;
    const cZ0 = poolZ0 - 1.1;
    const cZ1 = poolZ1 + 1.1;
    const lip = 0.5;
    pushPrism(coping, cU0, cU1, cZ0, poolZ0, roofTop - 0.62, roofTop - 0.3, { u: 2, v: 1 });
    pushPrism(coping, cU0, cU1, poolZ1, cZ1, roofTop - 0.62, roofTop - 0.3, { u: 2, v: 1 });
    pushPrism(coping, cU0, poolU0, poolZ0, poolZ1, roofTop - 0.62, roofTop - 0.3, { u: 2, v: 1 });
    pushPrism(coping, poolU1, cU1, poolZ0, poolZ1, roofTop - 0.62, roofTop - 0.3, { u: 2, v: 1 });
    void lip;
    group.add(mergeMesh(coping, limestone, 'meridian:pool-coping'));

    // Cabanas along the west edge and loungers on the east deck.
    for (let i = 0; i < 4; i += 1) {
      const u = cU0 - 2.4 - i * 3.2;
      const cabana = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 3), bronze);
      frame.position.set(uzToWorldX(u, central.z0 + 8 + i * 2.4), roofTop + 2.1, central.z0 + 8 + i * 2.4);
      cabana.add(frame);
      for (const du of [-0.9, 0.9]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), bronze);
        post.position.set(uzToWorldX(u + du, central.z0 + 8 + i * 2.4), roofTop + 1.1, central.z0 + 8 + i * 2.4);
        cabana.add(post);
      }
      group.add(cabana);
    }
    for (let i = 0; i < 5; i += 1) {
      const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.28, 1.9), limestone);
      lounger.position.set(
        uzToWorldX(poolU1 + 2.6 + (i % 2) * 1.2, poolZ0 + 2 + Math.floor(i / 2) * 2.4),
        roofTop + 0.32,
        poolZ0 + 2 + Math.floor(i / 2) * 2.4
      );
      group.add(lounger);
    }

    // East rooftop restaurant volume and west viewing pavilion.
    if (east) {
      const restaurant = createAccumulator();
      pushPrism(
        restaurant,
        east.u0 + 2,
        east.u1 - 2,
        east.z0 + 3,
        east.z1 - 3,
        east.roof,
        east.roof + 3.4,
        { u: 6, v: 3.4 }
      );
      group.add(mergeMesh(restaurant, lobbyGlass, 'meridian:east:restaurant'));
      const restaurantRoof = createAccumulator();
      pushPrism(
        restaurantRoof,
        east.u0 + 1.4,
        east.u1 - 1.4,
        east.z0 + 2.4,
        east.z1 - 2.4,
        east.roof + 3.4,
        east.roof + 3.9,
        { u: 3, v: 1 }
      );
      group.add(mergeMesh(restaurantRoof, bronze, 'meridian:east:restaurant-roof'));
    }
    if (west) {
      const pergola = new THREE.Group();
      const canopyMat = new THREE.MeshStandardMaterial({
        color: 0xf3e6d0,
        roughness: 0.9,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), canopyMat);
      shade.rotation.x = -Math.PI / 2;
      shade.position.set(uzToWorldX(west.u0 + 10, west.z0 + 10), west.roof + 3.05, west.z0 + 10);
      pergola.add(shade);
      for (const du of [2.2, 17.8]) {
        for (const dz of [6.8, 13.2]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), bronze);
          post.position.set(uzToWorldX(west.u0 + du, west.z0 + dz), west.roof + 1.55, west.z0 + dz);
          pergola.add(post);
        }
      }
      group.add(pergola);
      const terraceSign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 0.8),
        new THREE.MeshBasicMaterial({
          map: signTexture('SKY TERRACE', 'LEVEL 9', 512, 128),
          toneMapped: false,
          side: THREE.DoubleSide,
        })
      );
      terraceSign.position.set(uzToWorldX(west.u1 - 1.6, west.z0 + 6), west.roof + 2.4, west.z0 + 6);
      group.add(terraceSign);
    }
  }

  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = object.name.includes('sign') ? false : true;
    object.receiveShadow = true;
    if (object.name.includes('sign')) {
      (object.material as THREE.Material).transparent = false;
    }
  });

  return { group, obstacles, occluders };
}
