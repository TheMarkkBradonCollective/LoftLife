/**
 * Validates a furnished suite against the real room shell: the #67 bathroom,
 * the built-in closet, the suite door and the bathroom door.
 *
 * Floor furniture must not overlap, must not intersect those fixtures, and
 * must sit flush to a wall (or, for a chair, flush to another piece) so there
 * is no walkable gap behind it. A flood fill must still reach both doors.
 */
import { GRID_SIZE, getCatalogItem } from './catalog';
import { SUITE_BATHROOM } from './bathroomLayout';
import { getEffectiveSize } from './gridMath';
import { SUITE_CLOSET_BLOCK } from './suiteFixtures';
import type { PlacedItem } from './types';
import { fixtureRole, isLampOnHost } from '../../shared/light-fixtures.mjs';

export interface LayoutIssue {
  code: 'overlap' | 'bathroom' | 'closet' | 'door' | 'flush' | 'unreachable' | 'unknown';
  message: string;
}

interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const HALF = GRID_SIZE / 2;

function rectsOverlap(a: Rect, b: Rect, pad = 0.02): boolean {
  return a.x0 < b.x1 - pad && a.x1 > b.x0 + pad && a.z0 < b.z1 - pad && a.z1 > b.z0 + pad;
}

function itemRect(item: PlacedItem): Rect | null {
  const cat = getCatalogItem(item.catalogId);
  if (!cat || cat.layer === 'wall' || cat.layer === 'rug' || cat.walkable) return null;
  if (fixtureRole(item.catalogId) === 'ceiling') return null;
  const [ew, ed] = getEffectiveSize(item.catalogId, item.rot);
  const x0 = -HALF + item.gx;
  const z0 = -HALF + item.gz;
  return { x0, z0, x1: x0 + ew, z1: z0 + ed };
}

function fixtureRect(x: number, z: number, hw: number, hd: number): Rect {
  return { x0: x - hw, z0: z - hd, x1: x + hw, z1: z + hd };
}

const BATHROOM_RECT: Rect = {
  x0: 3.25,
  z0: -6.72,
  x1: 6.85,
  z1: -3.15,
};

const CLOSET_RECT = fixtureRect(
  SUITE_CLOSET_BLOCK.x,
  SUITE_CLOSET_BLOCK.z,
  SUITE_CLOSET_BLOCK.hw,
  SUITE_CLOSET_BLOCK.hd
);

/** Just inside the west suite door (z = 5). */
const SUITE_DOOR: Rect = { x0: -6.95, z0: 4.45, x1: -5.7, z1: 5.55 };
/** Just outside the bathroom door, on the room side of the north opening. */
const BATH_DOOR: Rect = { x0: 4.45, z0: -3.2, x1: 5.65, z1: -2.15 };

function gapToWall(rect: Rect): number {
  return Math.min(rect.x0 + HALF, HALF - rect.x1, rect.z0 + HALF, HALF - rect.z1);
}

function gapBetween(a: Rect, b: Rect): number {
  const dx = Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
  const dz = Math.max(0, Math.max(a.z0, b.z0) - Math.min(a.z1, b.z1));
  return Math.hypot(dx, dz);
}

function cellBlocked(items: Rect[], gx: number, gz: number): boolean {
  const cell: Rect = { x0: -HALF + gx, z0: -HALF + gz, x1: -HALF + gx + 1, z1: -HALF + gz + 1 };
  if (rectsOverlap(cell, BATHROOM_RECT, 0)) return true;
  if (rectsOverlap(cell, CLOSET_RECT, 0)) return true;
  return items.some((rect) => rectsOverlap(cell, rect, 0.05));
}

function reachable(items: Rect[], target: Rect): boolean {
  const blocked = Array.from({ length: GRID_SIZE }, (_, gz) =>
    Array.from({ length: GRID_SIZE }, (_, gx) => cellBlocked(items, gx, gz))
  );
  const startX = 7;
  const startZ = 7;
  if (blocked[startZ][startX]) return false;
  const seen = new Set<string>();
  const queue: Array<[number, number]> = [[startX, startZ]];
  seen.add(`${startX},${startZ}`);
  let found = false;
  while (queue.length) {
    const [gx, gz] = queue.shift()!;
    const cell: Rect = { x0: -HALF + gx, z0: -HALF + gz, x1: -HALF + gx + 1, z1: -HALF + gz + 1 };
    if (rectsOverlap(cell, target, 0.05)) found = true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = gx + dx;
      const nz = gz + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
      const key = `${nx},${nz}`;
      if (seen.has(key) || blocked[nz][nx]) continue;
      seen.add(key);
      queue.push([nx, nz]);
    }
  }
  return found;
}

function gridFootprint(item: PlacedItem) {
  const [ew, ed] = getEffectiveSize(item.catalogId, item.rot);
  return { gx: item.gx, gz: item.gz, w: ew, d: ed, x1: item.gx + ew, z1: item.gz + ed };
}

function lampOnHost(lamp: PlacedItem, host: PlacedItem) {
  return isLampOnHost(lamp.catalogId, host.catalogId, gridFootprint(lamp), gridFootprint(host));
}

export function validateRoomLayout(items: PlacedItem[]): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const placed: Array<{ item: PlacedItem; rect: Rect }> = [];
  for (const item of items) {
    if (!getCatalogItem(item.catalogId)) {
      issues.push({ code: 'unknown', message: `${item.uid} uses unknown catalog id ${item.catalogId}` });
      continue;
    }
    const rect = itemRect(item);
    if (!rect) continue;
    placed.push({ item, rect });
  }

  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      if (
        lampOnHost(placed[i].item, placed[j].item) ||
        lampOnHost(placed[j].item, placed[i].item)
      ) {
        continue;
      }
      if (rectsOverlap(placed[i].rect, placed[j].rect)) {
        issues.push({
          code: 'overlap',
          message: `${placed[i].item.catalogId} overlaps ${placed[j].item.catalogId}`,
        });
      }
    }
    const { item, rect } = placed[i];
    if (rectsOverlap(rect, BATHROOM_RECT)) {
      issues.push({ code: 'bathroom', message: `${item.catalogId} intersects the bathroom` });
    }
    if (rectsOverlap(rect, CLOSET_RECT)) {
      issues.push({ code: 'closet', message: `${item.catalogId} intersects the closet` });
    }
    if (rectsOverlap(rect, SUITE_DOOR) || rectsOverlap(rect, BATH_DOOR)) {
      issues.push({ code: 'door', message: `${item.catalogId} blocks a doorway` });
    }
    const sittable = Boolean(getCatalogItem(item.catalogId)?.sittable);
    const againstWall = gapToWall(rect) <= 0.08;
    const againstPiece = placed.some(
      (other, index) => index !== i && gapBetween(rect, other.rect) <= 0.08
    );
    const onHost = placed.some((other, index) => index !== i && lampOnHost(item, other.item));
    if (!againstWall && !(sittable && againstPiece) && !onHost) {
      issues.push({
        code: 'flush',
        message: `${item.catalogId} is not flush to a wall or another piece`,
      });
    }
  }

  const rects = placed.map((entry) => entry.rect);
  if (!reachable(rects, SUITE_DOOR)) {
    issues.push({ code: 'unreachable', message: 'the suite door cannot be reached' });
  }
  if (!reachable(rects, BATH_DOOR)) {
    issues.push({ code: 'unreachable', message: 'the bathroom door cannot be reached' });
  }
  return issues;
}
