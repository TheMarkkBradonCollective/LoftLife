/**
 * Fixture layout for a real bathroom.
 *
 * Procedural boxes follow the Kenney CC0 furniture kit already in
 * public/models/kenney/furniture (toilet, bathroomSink, bathroomMirror,
 * shower, bathtub). Those GLBs are CC0 — see public/models/kenney/LICENSE.txt.
 * Interiors are built synchronously and several of them merge into a handful
 * of draw calls, so the fixtures are geometry rather than a late GLB load.
 */

export type BathMat =
  | 'floor'
  | 'wall'
  | 'ceramic'
  | 'chrome'
  | 'wood'
  | 'glass'
  | 'mirror'
  | 'light'
  | 'towel'
  | 'door'
  | 'stall';

export type BathPart =
  | { kind: 'box'; mat: BathMat; w: number; h: number; d: number; x: number; y: number; z: number }
  | { kind: 'cyl'; mat: BathMat; r: number; h: number; x: number; y: number; z: number };

export interface BathBlock {
  x: number;
  z: number;
  hw: number;
  hd: number;
}

export interface BathroomPlan {
  parts: BathPart[];
  blocks: BathBlock[];
  /** Where the player stands to use the mirror. */
  mirror: { x: number; z: number };
  door: { x: number; z: number };
  /** Clear opening width of the doorway, metres. */
  doorWidth: number;
  /** Wall axis the doorway sits in: 'x' for north/south walls, 'z' for east/west. */
  doorAxis: 'x' | 'z';
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  ceiling: number;
}

export interface BathroomOptions {
  kind: 'private' | 'public';
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  /** Which wall has the doorway. */
  door: 'n' | 's' | 'e' | 'w';
  /**
   * Park a decorative leaf beside the opening. Off for bathrooms that get a
   * real hinged door from the universal door system.
   */
  doorLeaf?: boolean;
}

const WALL_H = 2.35;
const THICK = 0.1;
const DOOR_W = 0.92;

function box(parts: BathPart[], mat: BathMat, w: number, h: number, d: number, x: number, y: number, z: number) {
  parts.push({ kind: 'box', mat, w, h, d, x, y, z });
}

function cyl(parts: BathPart[], mat: BathMat, r: number, h: number, x: number, y: number, z: number) {
  parts.push({ kind: 'cyl', mat, r, h, x, y, z });
}

function block(blocks: BathBlock[], x: number, z: number, hw: number, hd: number) {
  if (hw < 0.04 || hd < 0.04) return;
  blocks.push({ x, z, hw, hd });
}

function addWall(
  parts: BathPart[],
  blocks: BathBlock[],
  axis: 'x' | 'z',
  fixed: number,
  from: number,
  to: number,
  gap: { at: number; width: number } | null,
  mat: BathMat,
  parkLeaf = true
) {
  const span = (a: number, b: number) => {
    if (b - a < 0.08) return;
    const mid = (a + b) / 2;
    const length = b - a;
    if (axis === 'x') {
      box(parts, mat, length, WALL_H, THICK, mid, WALL_H / 2, fixed);
      block(blocks, mid, fixed, length / 2, THICK / 2 + 0.04);
    } else {
      box(parts, mat, THICK, WALL_H, length, fixed, WALL_H / 2, mid);
      block(blocks, fixed, mid, THICK / 2 + 0.04, length / 2);
    }
  };
  if (!gap) {
    span(from, to);
    return;
  }
  const half = gap.width / 2;
  span(from, gap.at - half);
  span(gap.at + half, to);
      // Lintel above the opening. A parked decorative leaf is only used where
    // no interactive door is installed.
  if (axis === 'x') {
    box(parts, mat, to - from, 0.28, THICK, (from + to) / 2, WALL_H - 0.14, fixed);
    if (parkLeaf) box(parts, 'door', 0.46, 2.02, 0.06, gap.at - half - 0.28, 1.02, fixed);
  } else {
    box(parts, mat, THICK, 0.28, to - from, fixed, WALL_H - 0.14, (from + to) / 2);
    if (parkLeaf) box(parts, 'door', 0.06, 2.02, 0.46, fixed, 1.02, gap.at - half - 0.28);
  }
}

function toilet(parts: BathPart[], blocks: BathBlock[], x: number, z: number) {
  box(parts, 'ceramic', 0.42, 0.38, 0.52, x, 0.28, z);
  box(parts, 'ceramic', 0.4, 0.08, 0.46, x, 0.5, z);
  box(parts, 'ceramic', 0.36, 0.42, 0.16, x, 0.62, z - 0.2);
  cyl(parts, 'chrome', 0.03, 0.22, x + 0.16, 0.55, z + 0.22);
  block(blocks, x, z, 0.24, 0.3);
}

function vanity(parts: BathPart[], x: number, z: number, wide: boolean) {
  const w = wide ? 1.7 : 1.15;
  box(parts, 'wood', w, 0.78, 0.48, x, 0.4, z);
  box(parts, 'ceramic', w + 0.08, 0.06, 0.54, x, 0.82, z);
  const basins = wide ? [-0.38, 0.38] : [0];
  for (const dx of basins) {
    cyl(parts, 'ceramic', 0.16, 0.08, x + dx, 0.9, z);
    cyl(parts, 'chrome', 0.015, 0.22, x + dx, 1.08, z - 0.12);
  }
  box(parts, 'chrome', w * 0.72, 0.06, 0.05, x, 1.15, z - 0.22);
  box(parts, 'mirror', w * 0.78, 0.7, 0.04, x, 1.55, z - 0.22);
}

function shower(parts: BathPart[], blocks: BathBlock[], x: number, z: number) {
  box(parts, 'floor', 0.9, 0.04, 0.9, x, 0.04, z);
  box(parts, 'glass', 0.9, 1.9, 0.03, x, 1.05, z + 0.44);
  box(parts, 'chrome', 0.04, 1.7, 0.04, x - 0.38, 1.0, z - 0.38);
  cyl(parts, 'chrome', 0.08, 0.04, x - 0.2, 1.85, z - 0.2);
  block(blocks, x, z, 0.42, 0.42);
}

function tub(parts: BathPart[], blocks: BathBlock[], x: number, z: number) {
  box(parts, 'ceramic', 1.5, 0.48, 0.72, x, 0.28, z);
  box(parts, 'glass', 1.28, 0.06, 0.5, x, 0.5, z);
  cyl(parts, 'chrome', 0.02, 0.35, x - 0.55, 0.7, z - 0.2);
  block(blocks, x, z, 0.78, 0.4);
}

export function bathroomLayout(options: BathroomOptions): BathroomPlan {
  const { kind, minX, minZ, maxX, maxZ, door } = options;
  const parts: BathPart[] = [];
  const blocks: BathBlock[] = [];
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  box(parts, 'floor', width, 0.03, depth, cx, 0.015, cz);
  box(parts, 'light', 0.55, 0.06, 0.28, cx, 2.28, cz);

  const doorAt =
    door === 'n' || door === 's' ? cx : cz;
  const gap = { at: doorAt, width: DOOR_W };
  const parkLeaf = options.doorLeaf !== false;
  addWall(parts, blocks, 'x', minZ, minX, maxX, door === 's' ? gap : null, 'wall', parkLeaf);
  addWall(parts, blocks, 'x', maxZ, minX, maxX, door === 'n' ? gap : null, 'wall', parkLeaf);
  addWall(parts, blocks, 'z', minX, minZ, maxZ, door === 'w' ? gap : null, 'wall', parkLeaf);
  addWall(parts, blocks, 'z', maxX, minZ, maxZ, door === 'e' ? gap : null, 'wall', parkLeaf);
  const doorAxis: 'x' | 'z' = door === 'n' || door === 's' ? 'x' : 'z';

  const doorPoint = {
    x: door === 'w' ? minX : door === 'e' ? maxX : cx,
    z: door === 's' ? minZ : door === 'n' ? maxZ : cz,
  };

  if (kind === 'private') {
    const toiletX = minX + 0.55;
    const toiletZ = door === 's' ? maxZ - 0.6 : minZ + 0.62;
    toilet(parts, blocks, toiletX, toiletZ);
    const sinkX = cx + 0.15;
    const sinkZ = door === 'n' || door === 's' ? (door === 'n' ? minZ + 0.4 : maxZ - 0.4) : cz;
    vanity(parts, sinkX, sinkZ, width >= 3.2);
    const fitShower = width >= 3.1 && depth >= 2.8;
    const fitTub = !fitShower && width >= 2.8 && depth >= 2.4;
    if (fitShower) shower(parts, blocks, maxX - 0.62, door === 'n' ? minZ + 0.7 : maxZ - 0.7);
    else if (fitTub) tub(parts, blocks, maxX - 0.9, cz);
    box(parts, 'towel', 0.46, 0.06, 0.08, maxX - 0.2, 1.35, cz);
    const mirror = { x: sinkX, z: sinkZ + (door === 'n' ? 0.85 : door === 's' ? -0.85 : 0.7) };
    return { parts, blocks, mirror, door: doorPoint, doorWidth: DOOR_W, doorAxis, bounds: { minX, minZ, maxX, maxZ }, ceiling: WALL_H };
  }

  const stalls = width >= 3.6 ? 2 : 1;
  const stallW = Math.min(1.15, (width - 0.5) / stalls);
  for (let i = 0; i < stalls; i += 1) {
    const sx = minX + 0.55 + i * stallW;
    const sz = door === 's' ? maxZ - 0.7 : minZ + 0.72;
    toilet(parts, blocks, sx, sz);
    if (i > 0) {
      box(parts, 'stall', 0.04, 1.85, 1.05, sx - stallW / 2, 1.05, sz);
      block(blocks, sx - stallW / 2, sz, 0.06, 0.5);
    }
  }
  const sinkZ = door === 'n' ? maxZ - 0.45 : door === 's' ? minZ + 0.45 : cz;
  const sinkX = door === 'e' || door === 'w' ? (door === 'e' ? minX + 0.45 : maxX - 0.45) : maxX - 0.85;
  vanity(parts, door === 'e' || door === 'w' ? sinkX : cx + width * 0.18, door === 'e' || door === 'w' ? cz : sinkZ, true);
  box(parts, 'towel', 0.5, 0.06, 0.08, minX + 0.16, 1.4, cz);
  const mirror = {
    x: door === 'e' || door === 'w' ? sinkX + (door === 'e' ? 0.7 : -0.7) : cx + width * 0.18,
    z: door === 'e' || door === 'w' ? cz : sinkZ + (door === 'n' ? -0.75 : 0.75),
  };
  return { parts, blocks, mirror, door: doorPoint, doorWidth: DOOR_W, doorAxis, bounds: { minX, minZ, maxX, maxZ }, ceiling: WALL_H };
}

/** Personal suite bathroom, south-east corner of the 14 m room. */
export const SUITE_BATHROOM = bathroomLayout({
  kind: 'private',
  minX: 3.25,
  minZ: -6.72,
  maxX: 6.85,
  maxZ: -3.15,
  door: 'n',
});
