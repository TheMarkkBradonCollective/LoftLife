import * as THREE from 'three';

/**
 * The Meridian Atrium and Grand Arrival Hall (Level 1).
 *
 * The plan's atrium is a triple-height, skylit hall, 36 × 36 m at the crossing
 * of the plus footprint. This module dresses that volume: a warm travertine
 * floor with bronze inlay, a bronze medallion, four broad wing portals, the two
 * lift portals, olive trees, directory totem, and the upper gallery rings with
 * glass balustrades and the glazed skylight. Furniture for the open atrium
 * rooms comes from the plan through the normal room finish path.
 *
 * Everything above the Level 1 ceiling line is returned in `upper` so the
 * interior occlusion fades it with the ceilings for the isometric camera; the
 * first-person camera stands under it and sees the full height.
 */

type Blocker = { x: number; z: number; hw: number; hd: number };
type Seat = { id: string; label: string; x: number; z: number; y?: number; yaw: number; kind: 'sofa' | 'chair' | 'lounger' | 'bench' };
type Anchor = { id: string; label: string; hint: string; x: number; z: number; range?: number };

export const MERIDIAN_ATRIUM = { x: -18, z: -18, w: 36, d: 36 } as const;
/** Retained for compatibility; the approved plan marks open rooms with `open`. */
export const MERIDIAN_OPEN_LOBBY_ROOMS = new Set<string>([]);
/** Concourses whose generic bench-and-planter dressing the atrium replaces. */
export const MERIDIAN_DRESSED_HALLS = new Set(['grand-atrium']);

const L1_TOP = 9.6;
const L2_TOP = L1_TOP + 7.2;
const L3_TOP = L2_TOP + 3.6;
const SKY_RIDGE = L3_TOP + 3.4;

function std(color: number, options: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...options });
}

export const M = {
  travertine: std(0xa8967a, { roughness: 0.62 }),
  travertineDark: std(0x8a7860, { roughness: 0.6 }),
  runner: std(0x7b604a, { roughness: 0.55 }),
  limestone: std(0xc4b296, { roughness: 0.72 }),
  limestoneWarm: std(0xb39c7c, { roughness: 0.74 }),
  bronze: std(0x8c6634, { roughness: 0.32, metalness: 0.75 }),
  bronzeDark: std(0x5e4524, { roughness: 0.38, metalness: 0.7 }),
  walnut: std(0x4e3320, { roughness: 0.5 }),
  leather: std(0x8a5a38, { roughness: 0.58 }),
  linen: std(0xd9ccb5, { roughness: 0.9 }),
  rug: std(0x6f5a4a, { roughness: 0.95 }),
  soil: std(0x2e241b, { roughness: 1 }),
  bark: std(0x5a4a3a, { roughness: 0.95 }),
  olive: std(0x6f7f55, { roughness: 0.85, flatShading: true }),
  oliveLight: std(0x8b9967, { roughness: 0.85, flatShading: true }),
  water: new THREE.MeshStandardMaterial({ color: 0x2f5f62, roughness: 0.08, metalness: 0.35 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xa9c4cc, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
  skyGlass: new THREE.MeshStandardMaterial({ color: 0xd6ebf5, emissive: 0x9fc9e0, emissiveIntensity: 0.55, roughness: 0.15, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  shopGlow: new THREE.MeshStandardMaterial({ color: 0x3a2a1c, emissive: 0xd8954f, emissiveIntensity: 0.7, roughness: 0.4 }),
  shopGlass: new THREE.MeshStandardMaterial({ color: 0x1f2a30, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.4, depthWrite: false }),
  cove: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb764, emissiveIntensity: 1.2 }),
  pinkLine: new THREE.MeshStandardMaterial({ color: 0xffc2dc, emissive: 0xff7fb5, emissiveIntensity: 1.0 }),
  blueLine: new THREE.MeshStandardMaterial({ color: 0xbfe2ff, emissive: 0x6fb6ff, emissiveIntensity: 1.0 }),
  soffit: std(0xcdbda2, { roughness: 0.9, side: THREE.DoubleSide }),
};

const boxGeo = new THREE.BoxGeometry(1, 1, 1);

export function block(parent: THREE.Object3D, mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
  const mesh = new THREE.Mesh(boxGeo, mat);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y + h / 2, z);
  mesh.rotation.y = ry;
  mesh.castShadow = h > 0.3;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function flat(parent: THREE.Object3D, mat: THREE.Material, w: number, d: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

type Box2 = { x0: number; z0: number; x1: number; z1: number };

/** A rectangular ring slab (outer rect minus inner rect) at height y. */
export function ringSlabGeometry(outer: Box2, inner: Box2) {
  const shape = new THREE.Shape();
  shape.moveTo(outer.x0, outer.z0);
  shape.lineTo(outer.x1, outer.z0);
  shape.lineTo(outer.x1, outer.z1);
  shape.lineTo(outer.x0, outer.z1);
  shape.lineTo(outer.x0, outer.z0);
  const hole = new THREE.Path();
  hole.moveTo(inner.x0, inner.z0);
  hole.lineTo(inner.x0, inner.z1);
  hole.lineTo(inner.x1, inner.z1);
  hole.lineTo(inner.x1, inner.z0);
  hole.lineTo(inner.x0, inner.z0);
  shape.holes.push(hole);
  return new THREE.ShapeGeometry(shape);
}

function ringSlab(parent: THREE.Object3D, mat: THREE.Material, outer: Box2, inner: Box2, y: number) {
  const mesh = new THREE.Mesh(ringSlabGeometry(outer, inner), mat);
  // The shape is drawn in x/y; a +90° turn about x maps shape y to world z.
  mesh.rotation.x = Math.PI / 2;
  mesh.position.y = y;
  parent.add(mesh);
  return mesh;
}

export function signTexture(lines: { text: string; size: number; color: string; weight?: string }[], width: number, height: number) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#2a2119';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#b8894a';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  const total = lines.reduce((sum, line) => sum + line.size * 1.25, 0);
  // Shrink the type when the board is short, so no line falls off the canvas.
  const fit = total > height - 24 ? (height - 24) / total : 1;
  let y = (height - total * fit) / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const line of lines) {
    ctx.font = `${line.weight ?? '600'} ${Math.max(10, Math.round(line.size * fit))}px Georgia, 'Times New Roman', serif`;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, width / 2, y);
    y += line.size * 1.25 * fit;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function sign(parent: THREE.Object3D, lines: Parameters<typeof signTexture>[0], w: number, h: number, x: number, y: number, z: number, ry: number) {
  const texture = signTexture(lines, 1024, Math.max(128, Math.round((1024 * h) / w)));
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    texture
      ? new THREE.MeshStandardMaterial({ map: texture, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.55, roughness: 0.5 })
      : M.bronzeDark
  );
  face.position.set(x, y, z);
  face.rotation.y = ry;
  parent.add(face);
  return face;
}

export function oliveTree(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.26 * scale, 2.6 * scale, 7), M.bark);
  trunk.position.y = 1.3 * scale;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  g.add(trunk);
  for (const [bx, bz, lean] of [[0.5, 0.2, -0.5], [-0.45, -0.25, 0.55], [0.1, -0.5, 0.4]] as const) {
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * scale, 0.12 * scale, 1.5 * scale, 6), M.bark);
    branch.position.set(bx * scale * 0.6, 2.7 * scale, bz * scale * 0.6);
    branch.rotation.set(bz * lean, 0, lean);
    g.add(branch);
  }
  const blobs: [number, number, number, number, THREE.Material][] = [
    [0, 3.6, 0, 1.35, M.olive],
    [0.95, 3.35, 0.35, 0.95, M.oliveLight],
    [-0.9, 3.4, -0.3, 1.0, M.olive],
    [0.2, 3.25, -1.0, 0.85, M.oliveLight],
    [-0.3, 4.2, 0.55, 0.8, M.oliveLight],
  ];
  for (const [x, y, z, r, mat] of blobs) {
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 1), mat);
    blob.position.set(x * scale, y * scale, z * scale);
    blob.scale.y = 0.72;
    blob.castShadow = true;
    g.add(blob);
  }
  return g;
}

export function sofa(parent: THREE.Object3D, x: number, z: number, ry: number, mat: THREE.Material, length = 2.4) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  block(g, mat, length, 0.42, 0.95, 0, 0, 0);
  block(g, mat, length, 0.5, 0.22, 0, 0.42, -0.37);
  for (const side of [-1, 1]) block(g, mat, 0.2, 0.3, 0.95, side * (length / 2 - 0.1), 0.42, 0);
  block(g, M.linen, length - 0.5, 0.12, 0.66, 0, 0.42, 0.06);
  parent.add(g);
  return g;
}

/** Hall rectangles of the four approved wings, in plan metres. */
const WING_HALLS: Record<string, { x: number; z: number; w: number; d: number }> = {
  west: { x: -62, z: -18, w: 44, d: 36 },
  east: { x: 18, z: -18, w: 44, d: 36 },
  north: { x: -18, z: -62, w: 36, d: 44 },
  south: { x: -18, z: 18, w: 36, d: 44 },
};

/**
 * Dress one wing concourse: a warm cove line down both long walls, a framed
 * end wall and planting in the far corners. The centre of the hall stays
 * clear for circulation; seating islands come from the concourse finish.
 */
export function dressMeridianWingHall(
  parent: THREE.Object3D,
  blockers: Blocker[],
  wing: { id: string; name: string; direction: string }
) {
  const r = WING_HALLS[wing.direction];
  if (!r) return;
  const horizontal = wing.direction === 'west' || wing.direction === 'east';
  const cx = r.x + r.w / 2;
  const cz = r.z + r.d / 2;
  const len = horizontal ? r.w : r.d;
  const wid = horizontal ? r.d : r.w;

  for (const side of [-1, 1]) {
    const off = side * (wid / 2 - 0.3);
    block(
      parent,
      M.cove,
      horizontal ? len - 2 : 0.08,
      0.06,
      horizontal ? 0.08 : len - 2,
      cx + (horizontal ? 0 : off),
      4.35,
      cz + (horizontal ? off : 0)
    );
  }

  const farEnd =
    wing.direction === 'west' ? r.x : wing.direction === 'east' ? r.x + r.w : wing.direction === 'north' ? r.z : r.z + r.d;
  const inward = wing.direction === 'west' || wing.direction === 'north' ? 1 : -1;
  const fx = horizontal ? farEnd + inward * 0.4 : cx;
  const fz = horizontal ? cz : farEnd + inward * 0.4;

  // Bronze end-wall frame around the concourse name panel.
  for (const side of [-1, 1]) {
    const px = horizontal ? fx : cx + side * 3.5;
    const pz = horizontal ? cz + side * 3.5 : fz;
    block(parent, M.bronzeDark, 0.26, 4.3, 0.26, px, 0, pz);
    blockers.push({ x: px, z: pz, hw: 0.2, hd: 0.2 });
  }
  block(
    parent,
    M.bronzeDark,
    horizontal ? 0.26 : 7.3,
    0.3,
    horizontal ? 7.3 : 0.26,
    fx,
    4.3,
    fz
  );
  block(
    parent,
    M.cove,
    horizontal ? 0.1 : 6.8,
    0.06,
    horizontal ? 6.8 : 0.1,
    fx + (horizontal ? inward * 0.1 : 0),
    4.18,
    fz + (horizontal ? 0 : inward * 0.1)
  );

  for (const side of [-1, 1]) {
    const px = horizontal ? fx + inward * 2.0 : cx + side * (wid / 2 - 2.4);
    const pz = horizontal ? cz + side * (wid / 2 - 2.4) : fz + inward * 2.0;
    planterBed(parent, 2.2, 1.2, px, pz);
    blockers.push({ x: px, z: pz, hw: 1.1, hd: 0.6 });
  }
}

export function planterBed(parent: THREE.Object3D, w: number, d: number, x: number, z: number) {
  block(parent, M.limestoneWarm, w, 0.82, d, x, 0, z);
  block(parent, M.bronze, w + 0.06, 0.05, d + 0.06, x, 0.82, z);
  flat(parent, M.soil, w - 0.3, d - 0.3, x, 0.88, z);
  const shrubs = Math.max(2, Math.round((w * d) / 3));
  for (let i = 0; i < shrubs; i += 1) {
    const t = (i + 0.5) / shrubs;
    const along = w >= d;
    const sx = along ? x - w / 2 + 0.6 + (w - 1.2) * t : x + ((i % 2) - 0.5) * (w * 0.3);
    const sz = along ? z + ((i % 2) - 0.5) * (d * 0.3) : z - d / 2 + 0.6 + (d - 1.2) * t;
    const shrub = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), i % 2 ? M.olive : M.oliveLight);
    shrub.position.set(sx, 1.15, sz);
    shrub.scale.y = 0.7;
    parent.add(shrub);
  }
}

/**
 * The interior occlusion fades a registered object by writing its materials'
 * opacity. Shared materials would fade the floor-level pieces too, so anything
 * registered for fading gets its own material instances.
 */
export function isolateMaterials(root: THREE.Object3D) {
  const copies = new Map<THREE.Material, THREE.Material>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const swap = (material: THREE.Material) => {
      let copy = copies.get(material);
      if (!copy) {
        copy = material.clone();
        copies.set(material, copy);
      }
      return copy;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return root;
}

export function buildMeridianAtrium() {
  const ground = new THREE.Group();
  ground.name = 'meridian-atrium';
  const upper = new THREE.Group();
  upper.name = 'meridian-atrium-upper';
  const blockers: Blocker[] = [];
  const seats: Seat[] = [];
  const anchors: Anchor[] = [];
  const A = MERIDIAN_ATRIUM;
  const ax0 = A.x;
  const ax1 = A.x + A.w;
  const az0 = A.z;
  const az1 = A.z + A.d;
  const acx = (ax0 + ax1) / 2;
  const acz = (az0 + az1) / 2;

  /* Floor: travertine field, bronze inlay border and a six-metre grid. */
  flat(ground, M.travertine, A.w - 0.6, A.d - 0.6, acx, 0.004, acz);
  for (const [w, d, x, z] of [
    [A.w - 0.6, 0.22, acx, az0 + 0.3],
    [A.w - 0.6, 0.22, acx, az1 - 0.3],
    [0.22, A.d - 0.6, ax0 + 0.3, acz],
    [0.22, A.d - 0.6, ax1 - 0.3, acz],
  ] as const) {
    flat(ground, M.bronze, w, d, x, 0.007, z);
  }
  for (let gx = ax0 + 6; gx < ax1 - 1; gx += 6) flat(ground, M.travertineDark, 0.08, A.d - 0.6, gx, 0.006, acz);
  for (let gz = az0 + 6; gz < az1 - 1; gz += 6) flat(ground, M.travertineDark, A.w - 0.6, 0.08, acx, 0.006, gz);

  /* Arrival runner from the Lifestyle Wing opening to the lift lobby. */
  flat(ground, M.runner, 5.2, 31, 0, 0.005, 1.5);
  flat(ground, M.bronze, 0.14, 31, -2.67, 0.008, 1.5);
  flat(ground, M.bronze, 0.14, 31, 2.67, 0.008, 1.5);

  /* Bronze medallion at the crossing of the four wings. */
  const medallion = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.14, 10, 72), M.bronze);
  medallion.rotation.x = Math.PI / 2;
  medallion.position.set(0, 0.03, 8.5);
  ground.add(medallion);
  const medallionCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.05, 40), M.bronzeDark);
  medallionCore.position.set(0, 0.02, 8.5);
  ground.add(medallionCore);

  /* Four broad wing portals: the wall-integrated openings of the approved plan. */
  const portal = (
    x: number,
    z: number,
    along: 'x' | 'z',
    face: number,
    title: string,
    subtitle: string
  ) => {
    const frame = new THREE.Group();
    frame.position.set(x, 0, z);
    frame.rotation.y = face;
    ground.add(frame);
    for (const side of [-1, 1]) {
      const px = along === 'x' ? side * 5.8 : 0;
      const pz = along === 'x' ? 0 : side * 5.8;
      block(frame, M.bronzeDark, 0.7, 5.8, 0.7, px, 0, pz);
      block(frame, M.bronze, 0.8, 0.1, 0.8, px, 5.8, pz);
      blockers.push({
        x: x + Math.cos(face) * px - Math.sin(face) * pz,
        z: z + Math.sin(face) * px + Math.cos(face) * pz,
        hw: 0.5,
        hd: 0.5,
      });
    }
    block(frame, M.bronzeDark, along === 'x' ? 12.4 : 0.6, 0.9, along === 'x' ? 0.6 : 12.4, 0, 5.8, 0);
    block(frame, M.cove, along === 'x' ? 11.6 : 0.08, 0.06, along === 'x' ? 0.08 : 11.6, 0, 5.32, 0);
    // Bronze threshold inlay marks the open mouth; there is no door leaf.
    block(frame, M.bronzeDark, along === 'x' ? 11.6 : 0.9, 0.02, along === 'x' ? 0.9 : 11.6, 0, 0.002, 0);
    sign(
      frame,
      [
        { text: title, size: 78, color: '#e9c98f' },
        { text: subtitle, size: 34, color: '#d9ccb5', weight: '400' },
      ],
      6.0,
      1.15,
      0,
      5.9,
      0.36,
      0
    );
  };
  portal(0, az0, 'x', 0, 'ENTERTAINMENT WING', 'Arcade · Karaoke · Cinema · Live Stage');
  portal(0, az1, 'x', Math.PI, 'LIFESTYLE WING', 'Home · Concept · Books · Wellness');
  portal(ax0, 0, 'z', Math.PI / 2, 'FASHION WING', 'Boutiques · Shoes · Beauty · Salon');
  portal(ax1, 0, 'z', -Math.PI / 2, 'DINING WING', 'Grill · Café · Patisserie · Food Court');

  /* Lift portals. Bank A is back-to-back with the front desk; Bank B faces it. */
  const liftPortal = (z: number, face: number, title: string, subtitle: string) => {
    for (const side of [-1, 1]) {
      block(ground, M.bronzeDark, 0.55, 5.4, 0.55, side * 6.1, 0, z);
      blockers.push({ x: side * 6.1, z, hw: 0.4, hd: 0.4 });
    }
    block(ground, M.bronzeDark, 12.8, 0.7, 0.55, 0, 5.4, z);
    block(ground, M.cove, 11.8, 0.06, 0.08, 0, 5.02, z + (face === 0 ? 0.3 : -0.3));
    sign(
      ground,
      [
        { text: title, size: 68, color: '#e9c98f' },
        { text: subtitle, size: 32, color: '#d9ccb5', weight: '400' },
      ],
      5.6,
      1.0,
      0,
      5.5,
      z + (face === 0 ? 0.34 : -0.34),
      face
    );
  };
  liftPortal(-14.7, 0, 'LIFT BANK A', 'Lower Level · L2–L9 · Roof · 4 cars');
  liftPortal(14.7, Math.PI, 'LIFT BANK B', 'L2–L9 · Roof · 4 cars');

  /* Directory totem beside the arrival runner. */
  block(ground, M.bronzeDark, 1.4, 2.6, 0.3, -13.6, 0, 11.4);
  sign(
    ground,
    [
      { text: 'GRAND CENTRAL ATRIUM', size: 60, color: '#e9c98f' },
      { text: 'Fashion Wing · west', size: 32, color: '#d9ccb5', weight: '400' },
      { text: 'Dining Wing · east', size: 32, color: '#d9ccb5', weight: '400' },
      { text: 'Entertainment Wing · north', size: 32, color: '#d9ccb5', weight: '400' },
      { text: 'Lifestyle Wing · south', size: 32, color: '#d9ccb5', weight: '400' },
    ],
    1.25,
    2.2,
    -13.6,
    1.4,
    11.58,
    0
  );
  blockers.push({ x: -13.6, z: 11.4, hw: 0.8, hd: 0.25 });

  /* Olive trees at the two open corners of the atrium. */
  for (const [x, z] of [[14, 11.5], [-14, 6.5]] as const) {
    planterBed(ground, 3.6, 3.6, x, z);
    const tree = oliveTree(1.25);
    tree.position.set(x, 0.84, z);
    tree.rotation.y = x * 0.37 + z;
    ground.add(tree);
    blockers.push({ x, z, hw: 1.9, hd: 1.9 });
  }

  /* Open desk and lounge anchors: the furniture itself comes from the plan rooms. */
  anchors.push(
    { id: 'lobby-reception', label: 'Check Out', hint: 'Check out at reception to leave The Meridian', x: 0, z: -10.4, range: 3.2 },
    { id: 'lobby-concierge', label: 'Concierge & Journey Desk', hint: 'Plan a trip into the City', x: -12.4, z: -10.4, range: 3.0 },
    { id: 'lobby-atrium-bar', label: 'Atrium Bar & Coffee', hint: 'Order a drink or a coffee', x: 11.5, z: 3.0, range: 2.8 },
    { id: 'lobby-atrium-stage', label: 'Atrium Stage', hint: 'See what is on at the stage', x: -12.4, z: 4.4, range: 3.0 }
  );

  /* Columns at the void: limestone below the L1 ceiling, carried up above it. */
  const columns: [number, number][] = [[ax0, az0], [ax1, az0], [ax0, az1], [ax1, az1], [ax0, -1], [ax1, -1]];
  for (const [x, z] of columns) {
    block(ground, M.limestone, 1.2, L1_TOP, 1.2, x, 0, z);
    block(ground, M.bronze, 1.26, 0.25, 1.26, x, 0, z);
    block(upper, M.limestone, 1.2, L3_TOP - L1_TOP, 1.2, x, L1_TOP, z);
    blockers.push({ x, z, hw: 0.65, hd: 0.65 });
  }

  /* Upper galleries: L2 and L3 rings round the void. */
  const inner = { x0: ax0, z0: az0, x1: ax1, z1: az1 };
  const setback = 6;
  const outer = { x0: ax0 - setback, z0: az0 - setback, x1: ax1 + setback, z1: az1 + setback };
  for (const [deck, ceilingY] of [[L1_TOP, L2_TOP], [L2_TOP, L3_TOP]] as const) {
    const fasciaH = 0.7;
    for (const [w, d, x, z] of [
      [A.w + 0.5, 0.4, 0, az0],
      [A.w + 0.5, 0.4, 0, az1],
      [0.4, A.d + 0.5, ax0, acz],
      [0.4, A.d + 0.5, ax1, acz],
    ] as const) {
      block(upper, M.limestone, w, fasciaH, d, x, deck - fasciaH + 0.25, z);
      block(upper, M.bronze, w + 0.04, 0.06, d + 0.04, x, deck + 0.22, z);
    }
    const coveY = deck - fasciaH + 0.2;
    block(upper, deck === L1_TOP ? M.pinkLine : M.cove, A.w, 0.06, 0.08, 0, coveY, az0 + 0.24);
    block(upper, deck === L1_TOP ? M.blueLine : M.cove, A.w, 0.06, 0.08, 0, coveY, az1 - 0.24);
    block(upper, M.cove, 0.08, 0.06, A.d, ax0 + 0.24, coveY, acz);
    block(upper, M.cove, 0.08, 0.06, A.d, ax1 - 0.24, coveY, acz);
    ringSlab(upper, M.soffit, outer, inner, deck + 0.25);
    ringSlab(upper, M.soffit, outer, inner, deck - fasciaH + 0.25);
    for (const [w, d, x, z] of [
      [A.w, 0.05, 0, az0 - 0.3],
      [A.w, 0.05, 0, az1 + 0.3],
      [0.05, A.d, ax0 - 0.3, acz],
      [0.05, A.d, ax1 + 0.3, acz],
    ] as const) {
      block(upper, M.glass, w, 1.05, d, x, deck + 0.25, z);
      block(upper, M.bronze, Math.max(w, 0.09), 0.07, Math.max(d, 0.09), x, deck + 1.3, z);
    }
    // Lit storefronts round the gallery, behind the walkway.
    const shopH = ceilingY - deck - 0.6;
    const wall = (len: number, x: number, z: number, along: 'x' | 'z') => {
      const bays = Math.max(2, Math.round(len / 5));
      for (let i = 0; i < bays; i += 1) {
        const t = -len / 2 + (len / bays) * (i + 0.5);
        const bx = along === 'x' ? x + t : x;
        const bz = along === 'x' ? z : z + t;
        const bw = len / bays - 0.5;
        block(upper, M.shopGlow, along === 'x' ? bw : 0.1, shopH - 0.4, along === 'x' ? 0.1 : bw, bx, deck + 0.25, bz);
        block(upper, M.shopGlass, along === 'x' ? bw : 0.06, shopH - 0.4, along === 'x' ? 0.06 : bw, bx + (along === 'z' ? Math.sign(-x) * 0.12 : 0), deck + 0.25, bz + (along === 'x' ? Math.sign(-z) * 0.12 : 0));
        block(upper, M.limestone, along === 'x' ? 0.5 : 0.3, shopH, along === 'x' ? 0.3 : 0.5, along === 'x' ? bx + bw / 2 + 0.25 : bx, deck + 0.25, along === 'x' ? bz : bz + bw / 2 + 0.25);
      }
      block(upper, M.limestoneWarm, along === 'x' ? len : 0.3, 0.6, along === 'x' ? 0.3 : len, x, ceilingY - 0.6, z);
    };
    wall(outer.x1 - outer.x0, 0, outer.z0, 'x');
    wall(outer.x1 - outer.x0, 0, outer.z1, 'x');
    wall(outer.z1 - outer.z0, outer.x0, (outer.z0 + outer.z1) / 2, 'z');
    wall(outer.z1 - outer.z0, outer.x1, (outer.z0 + outer.z1) / 2, 'z');
  }
  // Hanging atrium sign under the L2 slab edge, facing the arrival hall.
  sign(
    upper,
    [{ text: 'LOFTLIFE MERIDIAN', size: 110, color: '#ecd3a2' }, { text: 'THE ATRIUM', size: 46, color: '#d9ccb5', weight: '400' }],
    11,
    2.2,
    0,
    L1_TOP - 1.45,
    az1 + 0.34,
    0
  );

  /* Skylight: a glazed hipped lantern over the void with bronze mullions. */
  ringSlab(upper, M.soffit, outer, inner, L3_TOP);
  const cx = 0;
  const hw = A.w / 2;
  const hd = A.d / 2;
  const ridgeHalf = hw - hd;
  const verts = [
    [cx - hw, L3_TOP, acz - hd], [cx + hw, L3_TOP, acz - hd], [cx + hw, L3_TOP, acz + hd], [cx - hw, L3_TOP, acz + hd],
    [cx - ridgeHalf, SKY_RIDGE, acz], [cx + ridgeHalf, SKY_RIDGE, acz],
  ];
  const faces = [[0, 1, 5], [0, 5, 4], [2, 3, 4], [2, 4, 5], [1, 2, 5], [3, 0, 4]];
  const positions: number[] = [];
  for (const f of faces) for (const i of f) positions.push(...verts[i]);
  const skyGeo = new THREE.BufferGeometry();
  skyGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  skyGeo.computeVertexNormals();
  const sky = new THREE.Mesh(skyGeo, M.skyGlass);
  sky.name = 'atrium-skylight';
  upper.add(sky);
  const rafter = (a: number[], b: number[]) => {
    const start = new THREE.Vector3(a[0], a[1], a[2]);
    const end = new THREE.Vector3(b[0], b[1], b[2]);
    const mesh = new THREE.Mesh(boxGeo, M.bronzeDark);
    mesh.scale.set(0.14, 0.14, start.distanceTo(end));
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.lookAt(end);
    upper.add(mesh);
  };
  for (let i = 0; i <= 8; i += 1) {
    const x = cx - ridgeHalf + (2 * ridgeHalf * i) / 8;
    rafter([x, L3_TOP, acz - hd], [x, SKY_RIDGE, acz]);
    rafter([x, L3_TOP, acz + hd], [x, SKY_RIDGE, acz]);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 4; i += 1) {
      const z = acz - hd + (2 * hd * i) / 4;
      rafter([cx + s * hw, L3_TOP, z], [cx + s * ridgeHalf, SKY_RIDGE, acz]);
    }
  }
  rafter(verts[4], verts[5]);
  for (const t of [0.33, 0.66]) {
    const y = L3_TOP + (SKY_RIDGE - L3_TOP) * t;
    const ix = hw - (hw - ridgeHalf) * t;
    const iz = hd * (1 - t);
    rafter([cx - ix, y, acz - iz], [cx + ix, y, acz - iz]);
    rafter([cx - ix, y, acz + iz], [cx + ix, y, acz + iz]);
    rafter([cx - ix, y, acz - iz], [cx - ix, y, acz + iz]);
    rafter([cx + ix, y, acz - iz], [cx + ix, y, acz + iz]);
  }

  isolateMaterials(upper);
  return { ground, upper, blockers, seats, anchors };
}
