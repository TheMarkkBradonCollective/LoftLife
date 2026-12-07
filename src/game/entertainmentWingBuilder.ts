import * as THREE from 'three';
import type { AmenityAnchor, AmenityInterior, AmenitySeat } from './amenityInterior';

/**
 * The Level 2 entertainment wing of the Niagara Loft Resort.
 *
 * A 44 m × 30 m hall reached from the casino's north doorway. A four-metre
 * promenade runs from the entrance to the back of the floor, with a cross
 * corridor and a side corridor serving the smaller rooms:
 *
 *   east:  Grand Theatre, Arcade, Sports Bar & Grill, Coat Check
 *   west:  Afterglow dance floor and DJ booth, Sky Lounge, three VIP gaming
 *          rooms, two karaoke rooms and restrooms
 *
 * Every room has a door onto a corridor, every corridor joins the promenade,
 * and the collision rectangles mirror the walls and furniture so no room can
 * ship sealed and no cabinet can be walked through. The module supplies only
 * geometry, seats, anchors, walkability and animation; the renderer owns the
 * camera, lighting, avatar and the exit threshold back to the casino.
 */

const HALF_X = 22;
const HALF_Z = 15;
const WALL_H = 5.0;
const WALL_T = 0.22;
const ENTRY_HALF = 1.7;
const DOOR_H = 2.35;

const WALNUT = 0x3a2418;
const BRASS = 0xc9a24a;
const CREAM = 0xefe6d8;
const CHARCOAL = 0x17151b;
const BURGUNDY = 0x5a1a2a;
const TEAL = 0x2bb3a3;
const NEON_PINK = 0xff4f9a;
const FELT = 0x1f6b4a;

type Side = 'north' | 'south' | 'east' | 'west';

function box(w: number, h: number, d: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

function add<T extends THREE.Object3D>(
  parent: THREE.Object3D,
  object: T,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): T {
  object.position.set(x, y, z);
  object.rotation.set(rx, ry, rz);
  parent.add(object);
  return object;
}

function cast<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function canvasTexture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 256, h = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function signTexture(label: string, sub: string, fg: string, bg: string, accent: string, width = 512) {
  return canvasTexture(
    (ctx, w, h) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = fg;
      ctx.font = `bold ${Math.round(w / 11)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(label, w / 2, h * 0.48);
      ctx.fillStyle = accent;
      ctx.font = `600 ${Math.round(w / 24)}px sans-serif`;
      ctx.fillText(sub, w / 2, h * 0.79);
    },
    width,
    128
  );
}

function carpetTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#2a1119';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(43,179,163,0.28)';
    ctx.lineWidth = 2;
    for (let i = -w; i < w * 2; i += 48) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + w, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + w, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
    for (let y = 16; y < h; y += 48) {
      for (let x = 16; x < w; x += 48) {
        ctx.fillStyle = 'rgba(201,162,74,0.55)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function danceFloorTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#120f1c';
    ctx.fillRect(0, 0, w, h);
    const cell = 32;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const lit = (x / cell + y / cell) % 3 === 0;
        ctx.fillStyle = lit ? 'rgba(43,179,163,0.22)' : 'rgba(255,79,154,0.12)';
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        ctx.strokeStyle = lit ? 'rgba(43,179,163,0.6)' : 'rgba(255,79,154,0.38)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }
  });
}

function skylineTexture() {
  return canvasTexture(
    (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#050914');
      sky.addColorStop(0.65, '#0d2233');
      sky.addColorStop(1, '#16323f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(239,230,216,0.85)';
      ctx.beginPath();
      ctx.arc(w * 0.76, h * 0.2, 18, 0, Math.PI * 2);
      ctx.fill();
      let x = 0;
      let seed = 7;
      while (x < w) {
        const bw = 18 + (seed % 26);
        const bh = 40 + ((seed * 13) % 110);
        seed += 11;
        ctx.fillStyle = '#0a131a';
        ctx.fillRect(x, h - bh, bw, bh);
        ctx.fillStyle = 'rgba(255,214,140,0.65)';
        for (let wy = h - bh + 8; wy < h - 8; wy += 14) {
          for (let wx = x + 4; wx < x + bw - 4; wx += 10) {
            if ((wx + wy) % 3 !== 0) ctx.fillRect(wx, wy, 3, 5);
          }
        }
        ctx.fillStyle = 'rgba(43,179,163,0.5)';
        ctx.fillRect(x + 2, h - 4, bw - 4, 3);
        x += bw + 5;
      }
    },
    1024,
    512
  );
}

export interface EntertainmentWingSpace {
  id: string;
  name: string;
  kind: 'amenity' | 'service' | 'circulation';
  x: number;
  z: number;
  w: number;
  d: number;
}

/** Rectangles in the wing's local metres, shared with the directory plan. */
export const ENTERTAINMENT_WING_SPACES: EntertainmentWingSpace[] = [
  { id: 'arcade', name: 'Arcade', kind: 'amenity', x: 12, z: -1.5, w: 20, d: 8 },
  { id: 'theatre', name: 'Grand Theatre', kind: 'amenity', x: 12, z: -10.25, w: 20, d: 9.5 },
  { id: 'sports-bar', name: 'Sports Bar & Grill', kind: 'amenity', x: 12, z: 8.25, w: 20, d: 7.5 },
  { id: 'coat-check', name: 'Coat Check', kind: 'service', x: 4.25, z: 13.5, w: 4.5, d: 3 },
  { id: 'sky-lounge', name: 'Sky Lounge', kind: 'amenity', x: -12, z: -1.25, w: 20, d: 7.5 },
  { id: 'dance-floor', name: 'Afterglow Dance Floor', kind: 'amenity', x: -12, z: -10, w: 20, d: 10 },
  { id: 'vip-1', name: 'VIP Room One', kind: 'amenity', x: -18.5, z: 7, w: 7, d: 5 },
  { id: 'vip-2', name: 'VIP Room Two', kind: 'amenity', x: -11.5, z: 7, w: 7, d: 5 },
  { id: 'vip-3', name: 'VIP Room Three', kind: 'amenity', x: -5, z: 7, w: 6, d: 5 },
  { id: 'karaoke-1', name: 'Karaoke Room One', kind: 'amenity', x: -18.5, z: 13.25, w: 7, d: 3.5 },
  { id: 'karaoke-2', name: 'Karaoke Room Two', kind: 'amenity', x: -11.5, z: 13.25, w: 7, d: 3.5 },
  { id: 'restrooms', name: 'Restrooms', kind: 'service', x: -5, z: 13.25, w: 6, d: 3.5 },
  { id: 'promenade', name: 'Entertainment Promenade', kind: 'circulation', x: 0, z: 0, w: 4, d: 30 },
  { id: 'cross-corridor', name: 'Cross Corridor', kind: 'circulation', x: 0, z: 3.5, w: 44, d: 2 },
  { id: 'side-corridor', name: 'West Service Corridor', kind: 'circulation', x: -12, z: 10.5, w: 20, d: 2 },
];

/** Inclusive ranges minus doorway gaps. */
function subtractGaps(start: number, end: number, gaps: [number, number][]) {
  const runs: [number, number][] = [];
  let cursor = start;
  for (const [a, b] of [...gaps].sort((one, two) => one[0] - two[0])) {
    if (a > cursor) runs.push([cursor, Math.min(a, end)]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < end) runs.push([cursor, end]);
  return runs;
}

export function buildEntertainmentWing(): AmenityInterior {
  const group = new THREE.Group();
  group.name = 'entertainment-wing';

  const cutWalls: Record<Side, THREE.Object3D[]> = { north: [], south: [], east: [], west: [] };
  const blockers: { x: number; z: number; hw: number; hd: number }[] = [];
  const block = (x: number, z: number, hw: number, hd: number) => blockers.push({ x, z, hw, hd });

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2a1d22, roughness: 0.82 });
  const creamMat = new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.78 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: WALNUT, roughness: 0.52 });
  const brassMat = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.26, metalness: 0.82 });
  const charcoalMat = new THREE.MeshStandardMaterial({ color: CHARCOAL, roughness: 0.62 });
  const burgundyMat = new THREE.MeshStandardMaterial({ color: BURGUNDY, roughness: 0.72 });
  const feltMat = new THREE.MeshStandardMaterial({ color: FELT, roughness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x181d20, roughness: 0.35, metalness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcde6ee,
    roughness: 0.08,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0x8fa9b0, roughness: 0.06, metalness: 0.92 });
  const tealMat = new THREE.MeshStandardMaterial({ color: TEAL, roughness: 0.45, metalness: 0.15 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x1b2a44,
    emissive: 0x2f6fff,
    emissiveIntensity: 0.9,
    roughness: 0.35,
  });
  const neonMats: THREE.MeshStandardMaterial[] = [];
  const neon = (color: number) => {
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    neonMats.push(material);
    return material;
  };
  const neonTeal = neon(TEAL);
  const neonPink = neon(NEON_PINK);
  const neonBrass = neon(0xe0b45a);

  // ── Floor, plinth and invisible click plane ──────────────────────────────
  const floorMat = new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  add(group, box(HALF_X * 2 + 0.9, 0.42, HALF_Z * 2 + 0.9, new THREE.MeshStandardMaterial({ color: 0x141316, roughness: 0.92 })), 0, -0.22, 0);

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.012;
  group.add(groundRaycastPlane);

  // Promenade and corridor inlays.
  add(group, box(4, 0.015, 30, new THREE.MeshStandardMaterial({ color: 0x202a2a, roughness: 0.55 })), 0, 0.008, 0);
  add(group, box(44, 0.015, 2, new THREE.MeshStandardMaterial({ color: 0x202a2a, roughness: 0.55 })), 0, 0.009, 3.5);
  add(group, box(20, 0.015, 2, new THREE.MeshStandardMaterial({ color: 0x202a2a, roughness: 0.55 })), -12, 0.009, 10.5);
  for (const x of [-1.7, 1.7]) {
    add(group, box(0.05, 0.02, 29.4, brassMat), x, 0.03, 0);
  }

  // ── Wall helpers ─────────────────────────────────────────────────────────
  function wallX(z: number, x0: number, x1: number, gaps: [number, number][] = []) {
    const side: Side = z > 0 ? 'south' : 'north';
    for (const [a, b] of subtractGaps(x0, x1, gaps)) {
      const mesh = cast(box(b - a, WALL_H, WALL_T, wallMat));
      cutWalls[side].push(add(group, mesh, (a + b) / 2, WALL_H / 2, z));
      block((a + b) / 2, z, (b - a) / 2, WALL_T / 2);
      add(group, box(b - a, 0.12, WALL_T + 0.06, walnutMat), (a + b) / 2, 0.06, z);
    }
    for (const [a, b] of gaps) {
      cutWalls[side].push(add(group, box(b - a, WALL_H - DOOR_H, WALL_T, wallMat), (a + b) / 2, DOOR_H + (WALL_H - DOOR_H) / 2, z));
      for (const x of [a, b]) add(group, box(0.09, DOOR_H, 0.12, brassMat), x, DOOR_H / 2, z);
      add(group, box(b - a + 0.18, 0.1, 0.14, brassMat), (a + b) / 2, DOOR_H, z);
    }
  }

  function wallZ(x: number, z0: number, z1: number, gaps: [number, number][] = []) {
    const side: Side = x > 0 ? 'east' : 'west';
    for (const [a, b] of subtractGaps(z0, z1, gaps)) {
      const mesh = cast(box(WALL_T, WALL_H, b - a, wallMat));
      cutWalls[side].push(add(group, mesh, x, WALL_H / 2, (a + b) / 2));
      block(x, (a + b) / 2, WALL_T / 2, (b - a) / 2);
      add(group, box(WALL_T + 0.06, 0.12, b - a, walnutMat), x, 0.06, (a + b) / 2);
    }
    for (const [a, b] of gaps) {
      cutWalls[side].push(add(group, box(WALL_T, WALL_H - DOOR_H, b - a, wallMat), x, DOOR_H + (WALL_H - DOOR_H) / 2, (a + b) / 2));
      for (const z of [a, b]) add(group, box(0.12, DOOR_H, 0.09, brassMat), x, DOOR_H / 2, z);
      add(group, box(0.14, 0.1, b - a + 0.18, brassMat), x, DOOR_H, (a + b) / 2);
    }
  }

  // ── Shell ────────────────────────────────────────────────────────────────
  wallX(-HALF_Z, -HALF_X, HALF_X);
  wallZ(HALF_X, -HALF_Z, HALF_Z);
  wallX(HALF_Z, -HALF_X, -ENTRY_HALF);
  wallX(HALF_Z, ENTRY_HALF, HALF_X);
  cutWalls.south.push(add(group, box(ENTRY_HALF * 2 + 0.4, WALL_H - 3.3, WALL_T, wallMat), 0, 3.3 + (WALL_H - 3.3) / 2, HALF_Z));

  // West wall: solid at the ends, a glazed window wall along the sky lounge.
  wallZ(-HALF_X, -HALF_Z, -5);
  wallZ(-HALF_X, 2.5, HALF_Z);
  add(group, cast(box(WALL_T, 0.95, 7.5, wallMat)), -HALF_X, 0.475, -1.25);
  block(-HALF_X, -1.25, WALL_T / 2, 3.75);
  add(group, box(WALL_T, 0.9, 7.5, wallMat), -HALF_X, WALL_H - 0.45, -1.25);
  cutWalls.west.push(add(group, new THREE.Mesh(new THREE.PlaneGeometry(7.42, 3.6), glassMat), -HALF_X + 0.02, 2.75, -1.25, 0, Math.PI / 2));
  for (const z of [-5, -3, -1, 1, 2.48]) {
    add(group, box(0.1, 3.7, 0.1, brassMat), -HALF_X + 0.05, 2.7, z);
  }

  // Skyline backdrop beyond the glass.
  const skyline = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 15),
    new THREE.MeshBasicMaterial({ map: skylineTexture(), toneMapped: false })
  );
  add(group, skyline, -HALF_X - 2.6, 4.0, -1.25, 0, Math.PI / 2);

  // Entrance doors.
  const doorPivots: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx * ENTRY_HALF, 0, HALF_Z - 0.12);
    add(pivot, box(ENTRY_HALF, 3.1, 0.07, glassMat), -sx * ENTRY_HALF / 2, 1.55, 0);
    add(pivot, box(ENTRY_HALF, 0.1, 0.1, brassMat), -sx * ENTRY_HALF / 2, 3.12, 0);
    add(pivot, box(0.06, 0.7, 0.1, brassMat), -sx * (ENTRY_HALF - 0.14), 1.15, 0.1);
    group.add(pivot);
    doorPivots.push(pivot);
  }
  const entrySign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 1.25),
    new THREE.MeshBasicMaterial({ map: signTexture('ENTERTAINMENT', 'LEVEL 2 · ARCADE · THEATRE · LOUNGE', '#f7f2e6', '#160d16', '#c9a24a', 640), transparent: true })
  );
  add(group, entrySign, 0, 3.9, HALF_Z - 0.2, 0, Math.PI);

  // ── Interior partitions ──────────────────────────────────────────────────
  wallX(-5.5, 2, HALF_X); // theatre / arcade
  wallX(-5, -HALF_X, -2, [[-12, -10]]); // dance floor / sky lounge
  wallX(2.5, -HALF_X, -2, [[-11, -9]]); // sky lounge / cross corridor
  wallX(2.5, 2, HALF_X, [[6, 8]]); // arcade / cross corridor
  wallX(4.5, -HALF_X, -2, [[-19.5, -17.5], [-12, -10], [-5, -3]]); // VIP north wall
  wallX(4.5, 2, HALF_X, [[11, 13]]); // sports bar / cross corridor
  wallX(9.5, -HALF_X, -2); // VIP south wall
  wallX(11.5, -HALF_X, -2, [[-19.5, -17.5], [-12, -10], [-5, -3]]); // karaoke corridor
  wallX(12, 2, 6.5); // coat check north wall
  wallZ(-2, -HALF_Z, -5, [[-11, -9]]); // dance floor / promenade
  wallZ(-2, -5, 2.5, [[-1, 1]]); // sky lounge / promenade
  wallZ(-2, 4.5, 9.5); // VIP 3 / promenade
  wallZ(-2, 11.5, HALF_Z); // restrooms / promenade
  wallZ(2, -HALF_Z, -5.5, [[-9.5, -7.5]]); // theatre / promenade
  wallZ(2, -5.5, 2.5, [[-1, 1]]); // arcade / promenade
  wallZ(2, 4.5, 12, [[8, 10]]); // sports bar / promenade
  wallZ(2, 12, HALF_Z, [[12.9, 14.7]]); // coat check / promenade
  wallZ(6.5, 12, HALF_Z); // coat check east wall
  wallZ(-15, 4.5, 9.5); // VIP 1 / VIP 2
  wallZ(-15, 11.5, HALF_Z); // karaoke 1 / karaoke 2
  wallZ(-8, 4.5, 9.5); // VIP 2 / VIP 3
  wallZ(-8, 11.5, HALF_Z); // karaoke 2 / restrooms

  // ── Shared furniture helpers ─────────────────────────────────────────────
  const sign = (label: string, sub: string, x: number, y: number, z: number, ry: number, accent: string, width = 384) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width / 190, 0.72),
      new THREE.MeshBasicMaterial({ map: signTexture(label, sub, '#f8f3e7', '#140d14', accent, width), transparent: true })
    );
    add(group, mesh, x, y, z, 0, ry);
    return mesh;
  };

  const plant = (x: number, z: number) => {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.6, 14), stoneMat), x, 0.3, z);
    add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshStandardMaterial({ color: 0x2f5d48, roughness: 0.85 })), x, 1.0, z);
    add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), new THREE.MeshStandardMaterial({ color: 0x3b7258, roughness: 0.85 })), x + 0.18, 1.26, z - 0.1);
    block(x, z, 0.4, 0.4);
  };

  const chair = (x: number, z: number, yaw: number, material: THREE.Material, seatY = 0.45) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    add(g, cast(box(0.5, 0.1, 0.48, material)), 0, seatY, 0);
    add(g, box(0.5, 0.62, 0.1, material), 0, seatY + 0.32, -0.24);
    for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]] as const) {
      add(g, box(0.05, seatY, 0.05, charcoalMat), lx, seatY / 2, lz);
    }
    group.add(g);
  };

  const sofa = (x: number, z: number, yaw: number, length: number, material: THREE.Material) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    add(g, cast(box(length, 0.4, 0.9, material)), 0, 0.36, 0);
    add(g, box(length, 0.62, 0.18, material), 0, 0.66, -0.38);
    add(g, box(0.16, 0.5, 0.86, material), -length / 2 + 0.08, 0.58, 0);
    add(g, box(0.16, 0.5, 0.86, material), length / 2 - 0.08, 0.58, 0);
    group.add(g);
  };

  const roundTable = (x: number, z: number, radius: number, height: number, material: THREE.Material, felt = false) => {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.09, 24), felt ? feltMat : material), x, height, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, height, 14), brassMat), x, height / 2, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.7, radius * 0.7, 0.05, 20), charcoalMat), x, 0.04, z);
  };

  const chipStack = (x: number, y: number, z: number, seed: number) => {
    const colors = [0xd23b45, 0x2f6fca, 0x2f8f5c, 0xe0b45a];
    for (let i = 0; i < 3; i += 1) {
      add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.035, 12), new THREE.MeshStandardMaterial({ color: colors[(seed + i) % colors.length], roughness: 0.55 })), x, y + 0.05 + i * 0.04, z);
    }
  };

  // ── Arcade (east, z −5.5 … 2.5) ──────────────────────────────────────────
  const arcadeScreenMats: THREE.MeshStandardMaterial[] = [];
  const arcadeCabinet = (x: number, z: number, yaw: number, tint: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    add(g, cast(box(0.8, 1.85, 0.72, charcoalMat)), 0, 0.925, 0);
    add(g, box(0.82, 0.18, 0.74, walnutMat), 0, 1.86, 0);
    const marquee = new THREE.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 1.3, roughness: 0.4 });
    neonMats.push(marquee);
    add(g, box(0.7, 0.24, 0.04, marquee), 0, 1.66, 0.38);
    const screen = new THREE.MeshStandardMaterial({ color: 0x101828, emissive: tint, emissiveIntensity: 1.1, roughness: 0.3 });
    arcadeScreenMats.push(screen);
    add(g, box(0.56, 0.44, 0.02, screen), 0, 1.34, 0.365);
    add(g, box(0.66, 0.09, 0.3, brassMat), 0, 1.05, 0.4);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8), neonPink), -0.16, 1.14, 0.46, Math.PI / 2);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8), neonTeal), 0.16, 1.14, 0.46, Math.PI / 2);
    group.add(g);
    block(x, z, 0.45, 0.45);
  };
  const cabinetTints = [0xff4f9a, 0x2bb3a3, 0xffc247, 0x7d5cff, 0xff6b3d, 0x3cd4ff];
  for (let i = 0; i < 8; i += 1) arcadeCabinet(4.6 + i * 2.25, -4.82, 0, cabinetTints[i % cabinetTints.length]);
  for (let i = 0; i < 4; i += 1) arcadeCabinet(21.35, -3.6 + i * 1.45, -Math.PI / 2, cabinetTints[(i + 2) % cabinetTints.length]);

  // Air hockey.
  add(group, cast(box(1.35, 0.16, 2.15, new THREE.MeshStandardMaterial({ color: 0x18262c, roughness: 0.35 }))), 11.4, 0.82, -1.1);
  add(group, box(1.45, 0.06, 2.25, tealMat), 11.4, 0.92, -1.1);
  for (const [lx, lz] of [[-0.55, -0.9], [0.55, -0.9], [-0.55, 0.9], [0.55, 0.9]] as const) {
    add(group, box(0.08, 0.8, 0.08, brassMat), 11.4 + lx, 0.4, -1.1 + lz);
  }
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14), neonPink), 11.05, 0.99, -1.4);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14), neonTeal), 11.75, 0.99, -0.8);
  block(11.4, -1.1, 0.75, 1.15);

  // Prize counter on the south wall, clear of the corridor door.
  add(group, cast(box(4.2, 1.05, 0.72, walnutMat)), 14, 0.525, 2.05);
  add(group, box(4.35, 0.08, 0.86, brassMat), 14, 1.12, 2.05);
  add(group, box(4.2, 1.5, 0.12, new THREE.MeshStandardMaterial({ color: 0x1d2b31, roughness: 0.6 })), 14, 2.0, 2.38);
  for (let i = 0; i < 7; i += 1) {
    add(group, new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: cabinetTints[i % cabinetTints.length], roughness: 0.5 })), 12.4 + i * 0.55, 1.3, 1.95);
  }
  block(14, 2.05, 2.15, 0.45);

  // Credit kiosk beside the promenade door.
  add(group, cast(box(0.66, 1.6, 0.5, charcoalMat)), 3.55, 0.8, 1.9);
  add(group, box(0.46, 0.34, 0.03, screenMat), 3.55, 1.24, 1.64);
  add(group, box(0.3, 0.08, 0.02, brassMat), 3.55, 0.98, 1.64);
  add(group, box(0.2, 0.02, 0.02, neonTeal), 3.55, 1.5, 1.65);
  block(3.55, 1.9, 0.4, 0.3);
  sign('ARCADE', 'PLAY · PRIZES · CREDITS', 2.12, 3.4, -1.0, Math.PI / 2, '#ff4f9a', 320);

  // ── Grand Theatre (east, z −15 … −5.5) ──────────────────────────────────
  add(group, cast(box(14, 0.55, 2.4, walnutMat)), 12, 0.275, -13.55);
  add(group, box(14.2, 0.08, 2.5, burgundyMat), 12, 0.58, -13.55);
  block(12, -13.55, 7.0, 1.2);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(12.6, 4.1),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(
        (ctx, w, h) => {
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#07101c');
          grad.addColorStop(0.5, '#0c2a3a');
          grad.addColorStop(1, '#2a0f1c');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = 'rgba(239,230,216,0.92)';
          ctx.font = 'bold 54px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('NIAGARA NIGHTS', w / 2, h * 0.46);
          ctx.fillStyle = '#c9a24a';
          ctx.font = '600 24px sans-serif';
          ctx.fillText('A LOFTLIFE PICTURE · TONIGHT 8:00', w / 2, h * 0.62);
          ctx.strokeStyle = 'rgba(43,179,163,0.55)';
          ctx.lineWidth = 4;
          ctx.strokeRect(18, 18, w - 36, h - 36);
        },
        1024,
        384
      ),
      toneMapped: false,
    })
  );
  add(group, screen, 12, 3.3, -14.82);
  for (const sx of [-1, 1]) {
    add(group, box(2.2, 4.2, 0.22, burgundyMat), 12 + sx * 7.4, 2.4, -14.55);
    add(group, box(0.1, 4.0, 0.1, brassMat), 12 + sx * 6.3, 2.2, -14.4);
  }
  const theatreSeatRows = [-10.7, -9.3, -7.9, -6.5];
  const theatreSeats: AmenitySeat[] = [];
  for (let row = 0; row < theatreSeatRows.length; row += 1) {
    for (let i = 0; i < 10; i += 1) {
      const left = i < 5;
      const x = left ? 4.0 + (i % 5) * 1.05 : 15.3 + (i - 5) * 1.05;
      const z = theatreSeatRows[row];
      chair(x, z, 0, burgundyMat, 0.46);
      theatreSeats.push({
        id: `theatre_${row + 1}_${i + 1}`,
        label: 'Theatre Seat',
        seatPos: { x, y: 0.47, z },
        approachPos: { x, z: z + 0.68 },
        facingYaw: 0,
      });
    }
  }
  // Box office just inside the theatre door.
  add(group, cast(box(2.5, 1.02, 0.62, walnutMat)), 4.2, 0.51, -6.25);
  add(group, box(2.65, 0.08, 0.76, brassMat), 4.2, 1.06, -6.25);
  add(group, box(1.1, 0.5, 0.04, screenMat), 5.35, 1.6, -6.45);
  block(4.2, -6.25, 1.3, 0.42);
  sign('GRAND THEATRE', 'SCREEN ONE · 40 SEATS', 2.1, 3.6, -8.5, Math.PI / 2, '#c9a24a', 448);
  sign('BOX OFFICE', 'TICKETS · SHOWTIMES', 5.35, 1.95, -6.42, 0, '#2bb3a3', 320);

  // ── Sports Bar & Grill (east, z 4.5 … 12) ────────────────────────────────
  add(group, cast(box(0.86, 1.12, 6.8, walnutMat)), 20.7, 0.56, 8.4);
  add(group, box(1.05, 0.09, 7.0, stoneMat), 20.7, 1.16, 8.4);
  add(group, box(0.06, 0.06, 6.6, brassMat), 20.26, 0.3, 8.4);
  add(group, cast(box(0.46, 3.0, 6.6, walnutMat)), 21.65, 1.5, 8.4);
  for (let shelf = 0; shelf < 4; shelf += 1) {
    add(group, box(0.5, 0.05, 6.0, brassMat), 21.55, 1.25 + shelf * 0.5, 8.4);
    for (let i = 0; i < 10; i += 1) {
      add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.34, 8), new THREE.MeshStandardMaterial({ color: [0x2f6b4a, 0x7a262c, 0xc9a24a, 0x2f4f7a][(i + shelf) % 4], roughness: 0.5 })), 21.42, 1.47 + shelf * 0.5, 5.7 + i * 0.58);
    }
  }
  block(20.7, 8.4, 0.62, 3.5);
  const barScreen = (z: number) => {
    add(group, box(0.08, 1.05, 1.7, charcoalMat), 21.72, 3.6, z);
    add(group, new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.9), new THREE.MeshBasicMaterial({ map: canvasTexture((ctx, w, h) => {
      ctx.fillStyle = '#0d2a22';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#6ee7a8';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.strokeRect(w * 0.5, 8, 1, h - 16);
      ctx.beginPath();
      ctx.arc(w * 0.25, h * 0.5, h * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w * 0.75, h * 0.5, h * 0.16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f2f6f3';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NIAGARA 2 — 1 LOFT', w / 2, 34);
    }, 256, 160), toneMapped: false })), 21.66, 3.6, z, 0, -Math.PI / 2);
  };
  barScreen(6.2);
  barScreen(8.2);
  barScreen(10.2);
  for (let i = 0; i < 8; i += 1) {
    const z = 5.3 + i * 0.86;
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.64, 10), brassMat), 19.65, 0.32, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 12), burgundyMat), 19.65, 0.71, z);
    add(group, box(0.34, 0.4, 0.06, burgundyMat), 19.65, 1.0, z + 0.18);
  }
  // Hi-top tables, one stool each, clear of both doors.
  const sportsSeats: AmenitySeat[] = [];
  for (let i = 0; i < 4; i += 1) {
    const x = 8.4 + i * 3.0;
    roundTable(x, 13.25, 0.62, 1.0, walnutMat);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), brassMat), x, 0.03, 13.25);
    block(x, 13.25, 0.68, 0.68);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.66, 10), brassMat), x, 0.33, 12.45);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.13, 12), burgundyMat), x, 0.72, 12.45);
    sportsSeats.push({
      id: `sports_table_${i + 1}`,
      label: 'Bar Table Stool',
      seatPos: { x, y: 0.76, z: 12.45 },
      approachPos: { x, z: 11.8 },
      facingYaw: Math.PI,
    });
  }
  for (let i = 0; i < 8; i += 1) {
    const z = 5.3 + i * 0.86;
    sportsSeats.push({
      id: `sports_bar_${i + 1}`,
      label: 'Sports Bar Stool',
      seatPos: { x: 19.65, y: 0.77, z },
      approachPos: { x: 18.8, z },
      facingYaw: Math.PI / 2,
    });
  }
  sign('SPORTS BAR & GRILL', 'GAME NIGHT · LOCAL CRAFT', 17.4, 3.3, 4.62, 0, '#2bb3a3', 512);
  const tvWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 0.9), new THREE.MeshBasicMaterial({ color: 0x121a1e }));
  add(group, tvWall, 21.75, 4.5, 8.4, 0, -Math.PI / 2);

  // ── Coat check (east, z 12 … 15) ────────────────────────────────────────
  add(group, cast(box(2.6, 1.05, 0.6, walnutMat)), 4.35, 0.525, 12.7);
  add(group, box(2.75, 0.08, 0.74, brassMat), 4.35, 1.1, 12.7);
  add(group, box(0.05, 0.05, 2.1, brassMat), 6.28, 1.95, 13.6, 0, Math.PI / 2);
  for (let i = 0; i < 7; i += 1) {
    add(group, box(0.16, 0.72, 0.24, new THREE.MeshStandardMaterial({ color: [0x253347, 0x5a1a2a, 0x30402f][i % 3], roughness: 0.85 })), 6.18, 1.5, 12.9 + i * 0.22);
  }
  block(4.35, 12.7, 1.3, 0.42);
  block(6.2, 13.7, 0.25, 1.0);
  sign('COAT CHECK', 'COMPLIMENTARY', 4.35, 2.35, 13.0, 0, '#c9a24a', 256);

  // ── Sky Lounge (west, z −5 … 2.5) ───────────────────────────────────────
  const skySeats: AmenitySeat[] = [];
  const sofaZ = [-3.3, -0.9, 1.5];
  for (let i = 0; i < sofaZ.length; i += 1) {
    const z = sofaZ[i];
    sofa(-20.4, z, -Math.PI / 2, 2.5, new THREE.MeshStandardMaterial({ color: 0x233b3a, roughness: 0.9 }));
    block(-20.4, z, 0.5, 1.25);
    roundTable(-18.1, z, 0.36, 0.55, brassMat);
    block(-18.1, z, 0.4, 0.4);
    for (const offset of [-0.55, 0.55]) {
      skySeats.push({
        id: `sky_sofa_${i + 1}_${offset < 0 ? 'a' : 'b'}`,
        label: 'Sky Lounge Sofa',
        seatPos: { x: -20.2, y: 0.56, z: z + offset },
        approachPos: { x: -19.05, z: z + offset },
        facingYaw: -Math.PI / 2,
      });
    }
  }
  add(group, cast(box(1.2, 1.05, 2.0, walnutMat)), -3.4, 0.525, 1.4);
  add(group, box(1.32, 0.08, 2.15, brassMat), -3.4, 1.12, 1.4);
  for (let i = 0; i < 5; i += 1) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 8), new THREE.MeshStandardMaterial({ color: [0x2f6b4a, 0x7a262c, 0xc9a24a][i % 3], roughness: 0.5 })), -3.4 + (i % 2) * 0.24, 1.28, 0.7 + Math.floor(i / 2) * 0.4);
  }
  block(-3.4, 1.4, 0.7, 1.1);
  sign('SKY LOUNGE', 'NIAGARA FALLS VIEW', -2.14, 3.3, -0.5, -Math.PI / 2, '#2bb3a3', 384);
  plant(-3.0, -4.2);

  // ── Afterglow dance floor and DJ (west, z −15 … −5) ─────────────────────
  const danceFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 7.2),
    new THREE.MeshStandardMaterial({ map: danceFloorTexture(), roughness: 0.35, metalness: 0.2 })
  );
  danceFloor.rotation.x = -Math.PI / 2;
  danceFloor.position.set(-12, 0.02, -10.1);
  group.add(danceFloor);
  add(group, cast(box(6.2, 0.95, 1.15, charcoalMat)), -12, 0.475, -14.2);
  add(group, box(6.3, 0.08, 1.25, brassMat), -12, 0.98, -14.2);
  for (let i = 0; i < 5; i += 1) {
    add(group, box(0.32, 0.28, 0.04, neonTeal), -13.0 + i * 0.5, 0.62, -13.61);
  }
  add(group, box(2.2, 1.1, 0.3, charcoalMat), -12, 1.7, -14.55);
  add(group, new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.9), new THREE.MeshBasicMaterial({ map: canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#0c1f24';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2bb3a3';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i += 1) {
      const bh = 12 + ((i * 17) % 48);
      ctx.strokeRect(10 + i * 12, h - 10 - bh, 8, bh);
    }
    ctx.fillStyle = '#ff4f9a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AFTERGLOW', w / 2, 26);
  }, 256, 128), toneMapped: false })), -12, 1.7, -14.38);
  block(-12, -14.2, 3.2, 0.7);
  for (const sx of [-1, 1]) {
    add(group, cast(box(0.6, 2.6, 0.6, charcoalMat)), -12 + sx * 5.2, 1.3, -13.3);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.3, 12), neonPink), -12 + sx * 5.2, 2.7, -13.3);
    block(-12 + sx * 5.2, -13.3, 0.4, 0.4);
    add(group, box(0.5, 0.55, 0.5, new THREE.MeshStandardMaterial({ color: 0x2a2233, roughness: 0.9 })), -19.4, 0.3, -6.2);
    block(-19.4, -6.2, 0.32, 0.32);
    add(group, box(0.5, 0.55, 0.5, new THREE.MeshStandardMaterial({ color: 0x2a2233, roughness: 0.9 })), -4.6, 0.3, -6.2);
    block(-4.6, -6.2, 0.32, 0.32);
  }
  const discoBall = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 1),
    new THREE.MeshStandardMaterial({ color: 0xbfc7cc, roughness: 0.1, metalness: 0.95 })
  );
  add(group, discoBall, -12, 4.25, -10);
  add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.65, 6), brassMat), -12, 4.75, -10);
  sign('AFTERGLOW', 'DANCE FLOOR · DJ NIGHTLY', -2.14, 3.3, -10, -Math.PI / 2, '#ff4f9a', 384);

  // ── VIP gaming rooms ─────────────────────────────────────────────────────
  const vipSeats: AmenitySeat[] = [];
  const vipRoom = (cx: number, name: string, accent: string, number: number, westWall: number) => {
    roundTable(cx, 7.0, 1.02, 0.95, walnutMat, true);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.08, 0.12, 24), new THREE.MeshStandardMaterial({ color: 0x26121a, roughness: 0.6 })), cx, 1.02, 7.0);
    block(cx, 7.0, 1.2, 1.2);
    // Six chairs: two north, two south, one each side.
    const spots: { x: number; z: number; yaw: number; ax: number; az: number }[] = [
      { x: cx - 0.9, z: 5.6, yaw: Math.PI, ax: cx - 0.9, az: 5.0 },
      { x: cx + 0.9, z: 5.6, yaw: Math.PI, ax: cx + 0.9, az: 5.0 },
      { x: cx - 0.9, z: 8.4, yaw: 0, ax: cx - 0.9, az: 8.98 },
      { x: cx + 0.9, z: 8.4, yaw: 0, ax: cx + 0.9, az: 8.98 },
      { x: cx - 1.55, z: 7.0, yaw: Math.PI / 2, ax: cx - 2.2, az: 7.0 },
      { x: cx + 1.55, z: 7.0, yaw: -Math.PI / 2, ax: cx + 2.2, az: 7.0 },
    ];
    spots.forEach((spot, index) => {
      chair(spot.x, spot.z, spot.yaw, burgundyMat);
      vipSeats.push({
        id: `vip_${number}_${index + 1}`,
        label: `${name} Chair`,
        seatPos: { x: spot.x, y: 0.46, z: spot.z },
        approachPos: { x: spot.ax, z: spot.az },
        facingYaw: spot.yaw,
      });
      chipStack(cx + (index % 3 - 1) * 0.45, 1.12, 7.0 + (index % 2) * 0.3, index);
    });
    // Sideboard against the west wall, clear of the side chair's approach.
    const sideX = westWall + 0.3;
    add(group, cast(box(0.42, 0.9, 2.6, walnutMat)), sideX, 0.45, 7.0);
    add(group, box(0.56, 0.06, 2.72, brassMat), sideX, 0.92, 7.0);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 12), brassMat), sideX, 1.2, 6.1);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.24, 14), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.45 })), sideX, 1.1, 7.9);
    block(sideX, 7.0, 0.25, 1.35);
    const sconce = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.2, roughness: 0.4 });
    add(group, box(0.4, 0.16, 0.08, sconce), cx - 2.0, 3.1, 9.42);
    add(group, box(0.4, 0.16, 0.08, sconce), cx + 2.0, 3.1, 9.42);
    sign(name.toUpperCase(), `PRIVATE GAMING · TABLE ${number}`, cx, 3.3, 4.63, 0, accent, 352);
  };
  vipRoom(-18.5, 'VIP One', '#c9a24a', 1, -HALF_X);
  vipRoom(-11.5, 'VIP Two', '#2bb3a3', 2, -15);
  vipRoom(-5, 'VIP Three', '#ff4f9a', 3, -8);

  // ── Karaoke rooms + restrooms (west, z 11.5 … 15) ────────────────────────
  const karaokeSeats: AmenitySeat[] = [];
  const karaokeRoom = (cx: number, name: string, accent: string, number: number) => {
    add(group, box(4.2, 0.04, 0.06, new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.1 })), cx, 4.1, 11.62);
    sofa(cx, 14.45, 0, 4.0, new THREE.MeshStandardMaterial({ color: 0x2c1a2a, roughness: 0.9 }));
    block(cx, 14.45, 2.0, 0.45);
    roundTable(cx, 12.55, 0.5, 0.62, walnutMat);
    block(cx, 12.55, 0.55, 0.55);
    for (let i = 0; i < 4; i += 1) {
      const x = cx - 1.5 + i * 1.0;
      karaokeSeats.push({
        id: `karaoke_${number}_${i + 1}`,
        label: `${name} Sofa`,
        seatPos: { x, y: 0.55, z: 14.38 },
        approachPos: { x, z: 13.55 },
        facingYaw: 0,
      });
    }
    add(group, box(0.9, 0.42, 0.42, charcoalMat), cx - 1.6, 0.21, 12.0);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.6, 12), brassMat), cx - 1.6, 0.72, 12.0);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.22, 12), new THREE.MeshStandardMaterial({ color: 0x2b3a47, roughness: 0.3 })), cx - 1.6, 1.13, 12.0);
    block(cx - 1.6, 12.0, 0.55, 0.3);
    const monitor = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 1.35),
      new THREE.MeshBasicMaterial({ map: canvasTexture((ctx, w, h) => {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#1a0a2a');
        grad.addColorStop(1, '#0a2026');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#f3eadb';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SING', w / 2, h * 0.42);
        ctx.fillStyle = accent;
        ctx.font = '600 20px sans-serif';
        ctx.fillText('NEXT UP: YOU', w / 2, h * 0.63);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4;
        ctx.strokeRect(8, 8, w - 16, h - 16);
      }, 384, 216), toneMapped: false })
    );
    add(group, monitor, cx, 2.5, 14.86, 0, Math.PI);
    add(group, box(2.7, 0.09, 0.12, brassMat), cx, 3.3, 14.82);
    sign(name.toUpperCase(), 'PRIVATE KARAOKE ROOM', cx, 3.55, 11.62, 0, accent, 384);
  };
  karaokeRoom(-18.5, 'Karaoke One', '#2bb3a3', 1);
  karaokeRoom(-11.5, 'Karaoke Two', '#ff4f9a', 2);

  // Restrooms: two stalls, vanity, mirror.
  for (const [z, sx] of [[14.3, -6.2], [14.3, -4.6]] as const) {
    add(group, cast(box(1.3, 2.05, 0.08, new THREE.MeshStandardMaterial({ color: 0x6c7c78, roughness: 0.6 }))), sx + 0.55, 1.02, z + 0.6);
    add(group, box(1.3, 2.0, 0.06, new THREE.MeshStandardMaterial({ color: 0x87938e, roughness: 0.5 })), sx + 0.55, 1.0, z + 0.45, 0, 0.3);
    block(sx + 0.55, z + 0.5, 0.65, 0.25);
  }
  // Vanity on the west wall, clear of the doorway.
  add(group, cast(box(0.55, 0.82, 2.8, walnutMat)), -7.6, 0.41, 12.6);
  add(group, box(0.66, 0.06, 2.9, creamMat), -7.6, 0.85, 12.6);
  add(group, box(0.04, 0.8, 2.6, mirrorMat), -7.86, 1.7, 12.6);
  for (const z of [11.8, 12.6, 13.4]) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.09, 14), creamMat), -7.6, 0.92, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 8), brassMat), -7.74, 1.05, z);
  }
  block(-7.6, 12.6, 0.33, 1.45);
  sign('RESTROOMS', 'WEST CORRIDOR', -2.14, 3.1, 13.25, -Math.PI / 2, '#c9a24a', 224);

  // ── Promenade dressing ───────────────────────────────────────────────────
  plant(-1.6, 5.4);
  plant(1.6, 6.6);
  plant(-1.6, -6.2);
  plant(1.6, -12.6);
  for (const z of [-3, 0, 7]) {
    add(group, box(0.3, 0.05, 0.06, neonTeal), -1.86, 3.2, z);
    add(group, box(0.3, 0.05, 0.06, neonTeal), 1.86, 3.2, z);
  }
  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 1.2),
    new THREE.MeshBasicMaterial({ map: signTexture('TONIGHT', 'ARCADE · 24H  THEATRE 8PM  DJ 10PM', '#f7f2e6', '#160d16', '#2bb3a3', 448), transparent: true })
  );
  add(group, menuBoard, 0, 3.1, 14.86, 0, Math.PI);

  // ── Ceiling and light coves ──────────────────────────────────────────────
  const ceiling = box(43.9, 0.12, 29.9, new THREE.MeshStandardMaterial({ color: 0x181319, roughness: 0.9 }));
  ceiling.name = 'ceiling';
  add(group, ceiling, 0, WALL_H - 0.06, 0);
  for (const z of [-12.5, -7.5, -1.5, 5.5, 11]) {
    add(group, box(40, 0.05, 0.28, neonBrass), 0, WALL_H - 0.16, z);
  }
  for (const [x, z] of [[-12, -10], [12, -10], [12, -1], [-12, 0], [0, 3.5], [0, 8.5], [-11.5, 13.2]] as const) {
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.38, 0.16, 16), new THREE.MeshStandardMaterial({ color: 0x2a2228, roughness: 0.6 })), x, WALL_H - 0.22, z);
    add(group, new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16), neonTeal), x, WALL_H - 0.31, z);
  }

  // ── Collision ────────────────────────────────────────────────────────────
  const WALL_INSET = 0.4;
  function isWalkable(x: number, z: number, radius = 0.28) {
    // The doorway strip stays walkable so the player can step out to the casino.
    if (Math.abs(x) < ENTRY_HALF + 0.22 && z >= HALF_Z - 0.92 && z <= HALF_Z + 0.4) return true;
    if (
      x < -HALF_X + WALL_INSET + radius ||
      x > HALF_X - WALL_INSET - radius ||
      z < -HALF_Z + WALL_INSET + radius ||
      z > HALF_Z - WALL_INSET - radius
    ) {
      return false;
    }
    for (const blocker of blockers) {
      if (Math.abs(x - blocker.x) < blocker.hw + radius && Math.abs(z - blocker.z) < blocker.hd + radius) {
        return false;
      }
    }
    return true;
  }

  const anchors: AmenityAnchor[] = [
    {
      id: 'arcade-play',
      label: 'Play the Arcade',
      hint: 'Arcade · Twelve cabinets, air hockey and a prize counter — credits load at the kiosk by the door',
      x: 12,
      z: -3.4,
      range: 3.0,
    },
    {
      id: 'arcade-credits',
      label: 'Buy Arcade Credits',
      hint: 'Arcade kiosk · Load a card and the cabinets and air hockey table light up for play',
      x: 3.9,
      z: 1.2,
      range: 2.3,
    },
    {
      id: 'theatre-box',
      label: 'Visit the Theatre Box Office',
      hint: 'Grand Theatre · Screen One seats forty — tonight’s picture is Niagara Nights at eight',
      x: 4.2,
      z: -7.0,
      range: 2.3,
    },
    {
      id: 'vip-book',
      label: 'Book a VIP Gaming Room',
      hint: 'VIP rooms · Three private tables off the cross corridor, each with its own host and sideboard',
      x: -11.5,
      z: 3.5,
      range: 2.6,
    },
    {
      id: 'bar',
      label: 'Order at the Sports Bar',
      hint: 'Sports Bar & Grill · Local craft on tap, the game on three screens and a kitchen until late',
      x: 19.0,
      z: 9.4,
      range: 2.6,
    },
    {
      id: 'sky-lounge',
      label: 'Reserve the Sky Lounge',
      hint: 'Sky Lounge · Sofas face the falls through a full-height window wall — cocktails from the cart',
      x: -17.4,
      z: -0.4,
      range: 2.8,
    },
    {
      id: 'karaoke',
      label: 'Request a Song at Karaoke',
      hint: 'Karaoke · Two private rooms with a four-thousand-song book — the queue runs from the west corridor',
      x: -11.5,
      z: 10.5,
      range: 2.4,
    },
    {
      id: 'coat-check',
      label: 'Check Your Coat',
      hint: 'Coat check · Leave your coat and bag here before the theatre or the dance floor',
      x: 1.4,
      z: 13.6,
      range: 2.4,
    },
    {
      id: 'dance-floor',
      label: 'Take the Dance Floor',
      hint: 'Afterglow · The DJ booth runs until two, with the mirror ball over the light-up floor',
      x: -12,
      z: -8.4,
      range: 2.8,
    },
  ];

  const seats: AmenitySeat[] = [...theatreSeats, ...sportsSeats, ...skySeats, ...vipSeats, ...karaokeSeats];

  function update(_elapsed: number, delta: number, px: number, pz: number) {
    const near = Math.hypot(px, pz - HALF_Z) < 3.0;
    const angle = near ? 1.2 : 0;
    const k = 1 - Math.exp(-9 * delta);
    doorPivots[0].rotation.y = THREE.MathUtils.lerp(doorPivots[0].rotation.y, angle, k);
    doorPivots[1].rotation.y = THREE.MathUtils.lerp(doorPivots[1].rotation.y, -angle, k);
    discoBall.rotation.y += delta * 0.7;
    discoBall.rotation.x += delta * 0.15;
    const pulse = 1.25 + Math.sin(_elapsed * 2.2) * 0.28;
    for (const material of neonMats) material.emissiveIntensity = pulse;
    for (let i = 0; i < arcadeScreenMats.length; i += 1) {
      arcadeScreenMats[i].emissiveIntensity = 0.95 + Math.sin(_elapsed * (1.8 + i * 0.12) + i) * 0.25;
    }
    screenMat.emissiveIntensity = 0.8 + Math.sin(_elapsed * 1.4) * 0.1;
  }

  return {
    group,
    groundRaycastPlane,
    entrancePos: { x: 0, z: HALF_Z - 0.9 },
    exitTo: 'casino',
    exitLine: HALF_Z - 0.45,
    exitHalfWidth: 1.75,
    seats,
    anchors,
    update,
    isWalkable,
    setWallCutaway: (cut: { north: boolean; south: boolean; east: boolean; west: boolean }) => {
      for (const side of ['north', 'south', 'east', 'west'] as const) {
        for (const mesh of cutWalls[side]) mesh.visible = !cut[side];
      }
    },
  };
}
