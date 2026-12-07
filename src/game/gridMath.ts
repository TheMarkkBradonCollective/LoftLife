import { getCatalogItem, GRID_SIZE } from './catalog';
import { SUITE_BATHROOM } from './bathroomLayout';
import { SUITE_CLOSET_BLOCK } from './suiteFixtures';
import {
  SUITE_DOOR_HALF_OPENING,
  SUITE_DOOR_WALL_X,
  SUITE_DOOR_Z,
} from '../../shared/hotel-door-geometry.mjs';
import { levelElevation } from '../../shared/building.mjs';
import type { PlacedItem } from './types';
import {
  normalizeWallSide,
  wallAllowsPlacement,
  wallAxis,
  wallItemTransform,
} from '../../shared/room-walls.mjs';
import type { WallSide } from './types';
import { findSurfaceHost, fixtureRole, isLampOnHost } from '../../shared/light-fixtures.mjs';
import { displayRotation, orientFloorItemAgainstWall } from '../../shared/furniture-facing.mjs';
import { seatSpecsForAsset } from '../../shared/interaction-config.mjs';

// The persistence contract stores integer cell coordinates (0..GRID_SIZE - size).
// Snapping must therefore match those cells: half steps round-tripped locally but
// were rejected by the server on save.
export const SNAP_STEP = 1;

export function snapGrid(val: number): number {
  return Math.round(val / SNAP_STEP) * SNAP_STEP;
}

function skipsWallFacing(catalogId: string): boolean {
  const role = fixtureRole(catalogId);
  // Table lamps stay on the host the player set them on. Ceiling pendants
  // have no wall to face.
  return role === 'surface' || role === 'ceiling';
}

/** Rotation that shows a floor piece's +Z front to the room when it is flush to a wall. */
export function roomFacingRotation(placed: Pick<PlacedItem, 'catalogId' | 'gx' | 'gz' | 'rot'>): 0 | 1 | 2 | 3 {
  const cat = getCatalogItem(placed.catalogId);
  if (!cat || cat.layer !== 'floor' || skipsWallFacing(placed.catalogId)) return placed.rot;
  return displayRotation(placed.gx, placed.gz, cat.size, placed.rot, GRID_SIZE) as 0 | 1 | 2 | 3;
}

/**
 * Drop or drag a floor piece: if it lands flush to a wall, face it into the
 * room and keep that edge against the wall.
 */
export function orientAgainstWall(
  gx: number,
  gz: number,
  catalogId: string,
  rot: 0 | 1 | 2 | 3
): { gx: number; gz: number; rot: 0 | 1 | 2 | 3 } {
  const cat = getCatalogItem(catalogId);
  if (!cat || cat.layer !== 'floor' || skipsWallFacing(catalogId)) return { gx, gz, rot };
  const next = orientFloorItemAgainstWall(gx, gz, cat.size, rot, GRID_SIZE);
  return { gx: next.gx, gz: next.gz, rot: next.rot as 0 | 1 | 2 | 3 };
}

export function getEffectiveSize(
  catalogId: string,
  rot: 0 | 1 | 2 | 3
): [number, number] {
  const item = getCatalogItem(catalogId);
  if (!item) return [1, 1];
  return rot % 2 === 0 ? [item.size[0], item.size[1]] : [item.size[1], item.size[0]];
}

export function gridToWorldCenter(
  gx: number,
  gz: number,
  ew: number,
  ed: number
): { x: number; z: number } {
  return {
    x: -GRID_SIZE / 2 + gx + ew / 2,
    z: -GRID_SIZE / 2 + gz + ed / 2,
  };
}

export function getItemWorldTransform(
  placed: PlacedItem,
  items: PlacedItem[] = []
): {
  x: number;
  y: number;
  z: number;
  rotY: number;
} {
  const cat = getCatalogItem(placed.catalogId);
  if (!cat) return { x: 0, y: 0, z: 0, rotY: 0 };
  const elevation = levelElevation(placed.level ?? 0);

  if (cat.layer === 'wall') {
    const wall = normalizeWallSide(placed.wall) as WallSide;
    const along = wallAxis(wall) === 'x' ? placed.gx : placed.gz;
    const transform = wallItemTransform({
      wall,
      start: along,
      span: cat.size[0],
      height: cat.wallHeight ?? 1.85,
      gridSize: GRID_SIZE,
    });
    return { ...transform, y: transform.y + elevation };
  }

  const rot = roomFacingRotation(placed);
  const [ew, ed] = getEffectiveSize(placed.catalogId, rot);
  const { x, z } = gridToWorldCenter(placed.gx, placed.gz, ew, ed);
  let y = (cat.layer === 'rug' ? 0.02 : 0) + elevation;
  if (fixtureRole(placed.catalogId) === 'surface') {
    const host = findSurfaceHost(placed, items, (id: string) => getCatalogItem(id));
    if (host) y += host.top;
  }
  return {
    x,
    y,
    z,
    rotY: (rot * Math.PI) / 2,
  };
}

export function isValidPlacement(
  candidate: Omit<PlacedItem, 'uid'> & { uid?: string },
  existingItems: PlacedItem[]
): boolean {
  const cat = getCatalogItem(candidate.catalogId);
  if (!cat) return false;

  if (cat.layer === 'wall') {
    const span = cat.size[0];
    const wall = normalizeWallSide(candidate.wall) as WallSide;
    const onX = wallAxis(wall) === 'x';
    const start = onX ? candidate.gx : candidate.gz;
    // Window openings (west + south) and the west suite door reject overlap.
    if (!wallAllowsPlacement(wall, start, span, GRID_SIZE)) return false;
    return !existingItems.some((other) => {
      if (other.uid === candidate.uid) return false;
      const otherCat = getCatalogItem(other.catalogId);
      if (!otherCat || otherCat.layer !== 'wall') return false;
      if (normalizeWallSide(other.wall) !== wall) return false;
      const otherStart = onX ? other.gx : other.gz;
      return start < otherStart + otherCat.size[0] - 0.01 && start + span > otherStart + 0.01;
    });
  }

  const [ew, ed] = getEffectiveSize(candidate.catalogId, candidate.rot);
  if (
    candidate.gx < -0.001 ||
    candidate.gz < -0.001 ||
    candidate.gx + ew > GRID_SIZE + 0.001 ||
    candidate.gz + ed > GRID_SIZE + 0.001
  ) {
    return false;
  }

  const role = fixtureRole(candidate.catalogId);
  if (role === 'surface') {
    const host = findSurfaceHost(candidate, existingItems, (id: string) => getCatalogItem(id));
    if (!host) return false;
  }
  // A pendant hangs. It does not take a floor cell away from the furniture under it.
  if (role === 'ceiling') return true;

  // Rugs only collide with other rugs; floor items only collide with other floor items.
  // A table lamp may occupy the same cells as the table it sits on.
  const eps = 0.02;
  const lampRect = { gx: candidate.gx, gz: candidate.gz, w: ew, d: ed, x1: candidate.gx + ew, z1: candidate.gz + ed };
  return !existingItems.some((other) => {
    if (other.uid === candidate.uid) return false;
    const otherCat = getCatalogItem(other.catalogId);
    if (!otherCat || otherCat.layer !== cat.layer) return false;
    const [ow, od] = getEffectiveSize(other.catalogId, other.rot);
    const hostRect = { gx: other.gx, gz: other.gz, w: ow, d: od, x1: other.gx + ow, z1: other.gz + od };
    if (isLampOnHost(candidate.catalogId, other.catalogId, lampRect, hostRect)) return false;
    return (
      candidate.gx < other.gx + ow - eps &&
      candidate.gx + ew > other.gx + eps &&
      candidate.gz < other.gz + od - eps &&
      candidate.gz + ed > other.gz + eps
    );
  });
}

function rotateLocalXZ(lx: number, lz: number, rot: 0 | 1 | 2 | 3): [number, number] {
  const a = (rot * Math.PI) / 2;
  const c = Math.round(Math.cos(a));
  const s = Math.round(Math.sin(a));
  return [lx * c + lz * s, -lx * s + lz * c];
}

export interface SeatWorldInfo {
  /** Stable seat point id inside the asset ('left', 'bench-middle', ...). */
  slot: string;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
  animation: 'sit' | 'lie';
}

/**
 * Every seat point a placed asset provides, in world space.
 *
 * The points come from `shared/interaction-config.mjs`, which is the single
 * place an asset declares its seating (a sofa has several points, a bed one).
 * Items with no explicit definition fall back to the catalog's single
 * `seatOffset`/`seatApproach`, so existing and imported furniture behaves as
 * before. Rotation uses the same facing maths as placement and collision, so a
 * rotated sofa's cushions and approach points stay aligned with its mesh.
 */
export function getSeatWorldInfos(placed: PlacedItem): SeatWorldInfo[] {
  const cat = getCatalogItem(placed.catalogId);
  if (!cat || !cat.sittable) return [];
  const specs = seatSpecsForAsset(placed.catalogId, {
    sittable: cat.sittable,
    seatOffset: cat.seatOffset,
    seatApproach: cat.seatApproach,
  }) as Array<{
    id: string;
    offset: [number, number, number];
    approach: [number, number];
    facingOffset: number;
    animation: 'sit' | 'lie' | null;
  }>;
  if (specs.length === 0) return [];

  const t = getItemWorldTransform(placed);
  const rot = roomFacingRotation(placed);
  const elevation = levelElevation(placed.level ?? 0);
  return specs.map((spec) => {
    const [sx, sz] = rotateLocalXZ(spec.offset[0], spec.offset[2], rot);
    const [ax, az] = rotateLocalXZ(spec.approach[0], spec.approach[1], rot);
    return {
      slot: spec.id,
      seatPos: { x: t.x + sx, y: spec.offset[1] + elevation, z: t.z + sz },
      approachPos: {
        x: Math.max(-GRID_SIZE / 2 + 0.4, Math.min(GRID_SIZE / 2 - 0.4, t.x + ax)),
        z: Math.max(-GRID_SIZE / 2 + 0.4, Math.min(GRID_SIZE / 2 - 0.4, t.z + az)),
      },
      facingYaw: t.rotY + (spec.facingOffset ?? 0),
      animation: spec.animation === 'lie' ? 'lie' : 'sit',
    };
  });
}

/** First seat point of an asset; kept for callers that need one seat only. */
export function getSeatWorldInfo(placed: PlacedItem): SeatWorldInfo | null {
  return getSeatWorldInfos(placed)[0] ?? null;
}

// ---------------------------------------------------------------------------
// 0.5m Sub-Grid Collision & A* Pathfinding
// ---------------------------------------------------------------------------
const SUB = 2; // 2 cells per meter => 28 x 28 nav grid
const NAV_SIZE = GRID_SIZE * SUB;

export function buildNavGrid(items: PlacedItem[]): Uint8Array {
  const grid = new Uint8Array(NAV_SIZE * NAV_SIZE); // 0 = walkable, 1 = blocked
  for (const item of items) {
    const cat = getCatalogItem(item.catalogId);
    if (!cat || cat.layer !== 'floor' || cat.walkable) continue;
    const [ew, ed] = getEffectiveSize(item.catalogId, item.rot);
    const minX = Math.max(0, Math.round(item.gx * SUB));
    const maxX = Math.min(NAV_SIZE - 1, Math.round((item.gx + ew) * SUB) - 1);
    const minZ = Math.max(0, Math.round(item.gz * SUB));
    const maxZ = Math.min(NAV_SIZE - 1, Math.round((item.gz + ed) * SUB) - 1);
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        grid[z * NAV_SIZE + x] = 1;
      }
    }
  }
  stampBathroom(grid);
  return grid;
}

function stampBathroom(grid: Uint8Array) {
  for (const block of [...SUITE_BATHROOM.blocks, SUITE_CLOSET_BLOCK]) {
    const minX = Math.max(0, Math.floor((block.x - block.hw + GRID_SIZE / 2) * SUB));
    const maxX = Math.min(NAV_SIZE - 1, Math.floor((block.x + block.hw + GRID_SIZE / 2) * SUB));
    const minZ = Math.max(0, Math.floor((block.z - block.hd + GRID_SIZE / 2) * SUB));
    const maxZ = Math.min(NAV_SIZE - 1, Math.floor((block.z + block.hd + GRID_SIZE / 2) * SUB));
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) grid[z * NAV_SIZE + x] = 1;
    }
  }
}

export function worldToNavCell(x: number, z: number): [number, number] {
  const nx = Math.max(0, Math.min(NAV_SIZE - 1, Math.floor((x + GRID_SIZE / 2) * SUB)));
  const nz = Math.max(0, Math.min(NAV_SIZE - 1, Math.floor((z + GRID_SIZE / 2) * SUB)));
  return [nx, nz];
}

export function navCellToWorld(nx: number, nz: number): { x: number; z: number } {
  return {
    x: -GRID_SIZE / 2 + (nx + 0.5) / SUB,
    z: -GRID_SIZE / 2 + (nz + 0.5) / SUB,
  };
}

export function isWorldPosWalkable(
  x: number,
  z: number,
  items: PlacedItem[],
  radius = 0.25,
  doorUnlocked = false,
  bathroomDoorOpen = true
): boolean {
  const half = GRID_SIZE / 2 - radius;
  // The suite doorway is a threshold pocket cut through the west wall at the
  // generated opening, not a floating rectangle. Its half-width is the real
  // opening minus the body radius, so a player can never clip a jamb, and its
  // depth spans the wall face so the exit trigger is always physically
  // reachable from inside the room.
  const doorwayHalfWidth = Math.max(0.24, SUITE_DOOR_HALF_OPENING - radius * 0.6);
  const inDoorwayCorridor =
    doorUnlocked &&
    Math.abs(z - SUITE_DOOR_Z) <= doorwayHalfWidth &&
    x >= SUITE_DOOR_WALL_X - 0.3 &&
    x <= SUITE_DOOR_WALL_X + 0.52;
  if (!inDoorwayCorridor && (x < -half || x > half || z < -half || z > half)) {
    return false;
  }

  // The bathroom doorway is a real door: a closed leaf is solid collision at
  // the opening instead of an always-open gap.
  if (!bathroomDoorOpen) {
    const plan = SUITE_BATHROOM;
    const gapX = Math.abs(x - plan.door.x) < plan.doorWidth / 2 + radius * 0.35;
    const gapZ = Math.abs(z - plan.door.z) < plan.doorWidth / 2 + radius * 0.35;
    const wallX = Math.abs(x - plan.door.x) < 0.13 + radius * 0.7;
    const wallZ = Math.abs(z - plan.door.z) < 0.13 + radius * 0.7;
    const blocked =
      plan.doorAxis === 'x' ? gapX && wallZ : gapZ && wallX;
    if (blocked) return false;
  }

  for (const item of items) {
    const cat = getCatalogItem(item.catalogId);
    if (!cat || cat.layer !== 'floor' || cat.walkable) continue;
    const [ew, ed] = getEffectiveSize(item.catalogId, item.rot);
    const minX = -GRID_SIZE / 2 + item.gx - radius * 0.65;
    const maxX = -GRID_SIZE / 2 + item.gx + ew + radius * 0.65;
    const minZ = -GRID_SIZE / 2 + item.gz - radius * 0.65;
    const maxZ = -GRID_SIZE / 2 + item.gz + ed + radius * 0.65;
    if (x > minX && x < maxX && z > minZ && z < maxZ) {
      return false;
    }
  }
  for (const block of [...SUITE_BATHROOM.blocks, SUITE_CLOSET_BLOCK]) {
    if (Math.abs(x - block.x) < block.hw + radius * 0.65 && Math.abs(z - block.z) < block.hd + radius * 0.65) {
      return false;
    }
  }
  return true;
}

export function findPath(
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
  items: PlacedItem[]
): { x: number; z: number }[] {
  const nav = buildNavGrid(items);
  const [sx, sz] = worldToNavCell(startX, startZ);
  let [gx, gz] = worldToNavCell(goalX, goalZ);

  if (nav[gz * NAV_SIZE + gx] === 1) {
    let bestDist = Infinity;
    let best: [number, number] | null = null;
    for (let dz = -3; dz <= 3; dz++) {
      for (let dx = -3; dx <= 3; dx++) {
        const cx = gx + dx;
        const cz = gz + dz;
        if (cx >= 0 && cx < NAV_SIZE && cz >= 0 && cz < NAV_SIZE && nav[cz * NAV_SIZE + cx] === 0) {
          const d = dx * dx + dz * dz;
          if (d < bestDist) {
            bestDist = d;
            best = [cx, cz];
          }
        }
      }
    }
    if (!best) return [];
    gx = best[0];
    gz = best[1];
  }

  nav[sz * NAV_SIZE + sx] = 0;

  const total = NAV_SIZE * NAV_SIZE;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int16Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const open: number[] = [];

  const startIdx = sz * NAV_SIZE + sx;
  const goalIdx = gz * NAV_SIZE + gx;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gx - sx, gz - sz);
  open.push(startIdx);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];

  while (open.length > 0) {
    let bestOpenIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestOpenIdx]]) bestOpenIdx = i;
    }
    const curr = open.splice(bestOpenIdx, 1)[0];
    if (curr === goalIdx) {
      const cells: [number, number][] = [];
      let p = curr;
      while (p !== -1 && p !== startIdx) {
        cells.push([p % NAV_SIZE, Math.floor(p / NAV_SIZE)]);
        p = cameFrom[p];
      }
      cells.reverse();
      const waypoints = cells.map(([cx, cz]) => navCellToWorld(cx, cz));
      if (waypoints.length > 0 && isWorldPosWalkable(goalX, goalZ, items, 0.22)) {
        waypoints[waypoints.length - 1] = { x: goalX, z: goalZ };
      }
      return waypoints;
    }

    closed[curr] = 1;
    const cx = curr % NAV_SIZE;
    const cz = Math.floor(curr / NAV_SIZE);

    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= NAV_SIZE || nz < 0 || nz >= NAV_SIZE) continue;
      const nIdx = nz * NAV_SIZE + nx;
      if (closed[nIdx] || nav[nIdx] === 1) continue;
      if (dx !== 0 && dz !== 0) {
        if (nav[cz * NAV_SIZE + nx] === 1 || nav[nz * NAV_SIZE + cx] === 1) continue;
      }
      const tentative = gScore[curr] + cost;
      if (tentative < gScore[nIdx]) {
        cameFrom[nIdx] = curr;
        gScore[nIdx] = tentative;
        fScore[nIdx] = tentative + Math.hypot(gx - nx, gz - nz);
        if (!open.includes(nIdx)) open.push(nIdx);
      }
    }
  }

  return [];
}
