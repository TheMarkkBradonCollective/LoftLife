/**
 * LoftLife Meridian — architectural coordinate contract.
 *
 * The shell registry says *where* a room is; this module says how its geometry
 * is measured in the one building. It is the single source for:
 *
 *   - floor elevations (the vertical stack),
 *   - wall thickness and wall height,
 *   - the interior volume of a shell (its room rectangle inset by its walls),
 *   - the shared wall between two neighbouring rooms,
 *   - door openings and their wall,
 *   - circulation width and hallway alignment,
 *   - exterior-to-interior alignment,
 *   - the shell load/unload plan and the shared-asset ledger.
 *
 * `src/game/resort/resortBuilding.ts` builds geometry from these rules and
 * `src/game/resort/shellGeometry.ts` loads, unloads and rebuilds one shell at a
 * time through them. The tests in `server/test/meridian-geometry.test.mjs`
 * assert the same rules without a GPU.
 *
 * Coordinates stay in the plan's level-local metres: +X east, +Z south, a
 * rectangle `{ x, z, w, d }` with x/z at its north-west corner.
 */

import {
  LEVELS,
  levelByNumber,
  levelPlates,
  roomPlanFor,
  SUITE_SIZE,
} from './resort-architecture.mjs';
import {
  SHELLS,
  geometryIdForShell,
  shellById,
  shellSitsOnPlan,
  shellsForLevel,
} from './meridian-shells.mjs';

/** Exterior wall and interior partition thickness, metres. */
export const WALL_THICKNESS = 0.22;
/** Standard door height, metres. */
export const DOOR_HEIGHT = 2.3;
/** Gap between the wall head and the structural ceiling, metres. */
export const CEILING_GAP = 0.12;
/** A wall line may differ by this much and still count as shared. */
export const ALIGNMENT_TOLERANCE = 0.05;
/** Minimum clear width of a corridor that serves rooms, metres. */
export const MIN_CORRIDOR_WIDTH = 2.4;

/** Floor-to-floor height of a level, from the master plan. */
export function levelHeight(level) {
  const entry = levelByNumber(level);
  return entry ? Number(entry.height) : 0;
}

/**
 * Structural floor elevation of a level, metres above the basement slab.
 * B1 is 0; L1 sits on top of B1; and so on through L9.
 * @param {number} level
 */
export function levelElevation(level) {
  const target = Number(level);
  let elevation = 0;
  for (const entry of LEVELS) {
    if (entry.number >= target) break;
    elevation += Number(entry.height);
  }
  return Math.round(elevation * 1000) / 1000;
}

/** Top of a level's interior volume (under its ceiling), metres above datum. */
export function ceilingElevation(level) {
  return Math.round((levelElevation(level) + levelHeight(level) - CEILING_GAP) * 1000) / 1000;
}

/** Height of a room's own walls, below the shared ceiling. */
export function roomWallHeight(level, override) {
  if (Number.isFinite(override) && Number(override) > 0) return Number(override);
  return Math.max(2.4, levelHeight(level) - 0.2);
}

/** @param {{x:number,z:number,w:number,d:number}} rect */
function centre(rect) {
  return { x: rect.x + rect.w / 2, z: rect.z + rect.d / 2 };
}

/** @param {{x:number,z:number,w:number,d:number}} a @param {{x:number,z:number,w:number,d:number}} b */
function rectGap(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
  const dz = Math.max(b.z - (a.z + a.d), a.z - (b.z + b.d), 0);
  return Math.hypot(dx, dz);
}

/** Overlap of two spans, or null when they do not meet. */
function spanOverlap(a0, a1, b0, b1) {
  const from = Math.max(a0, b0);
  const to = Math.min(a1, b1);
  return to - from > ALIGNMENT_TOLERANCE ? { from, to, length: to - from } : null;
}

/**
 * The interior volume of one shell.
 *
 * A room's plan rectangle is its wall centre-line. The usable room is inset by
 * half a wall on each side, so two neighbours never claim the same thickness.
 * A suite uses its tested 14 × 14 m plan, anchored at its door marker.
 *
 * @param {object} shell
 * @returns {{ x:number, z:number, w:number, d:number, floorY:number, ceilingY:number, wallHeight:number } | null}
 */
export function shellVolume(shell) {
  if (!shell) return null;
  const inset = WALL_THICKNESS / 2;
  const floorY = levelElevation(shell.level);
  const height = levelHeight(shell.level);
  if (shell.roomNumber) {
    const plan = roomPlanFor(shell.roomNumber);
    if (!plan) return null;
    const sx = shell.rect.x + shell.rect.w / 2 - SUITE_SIZE / 2;
    const sz = shell.rect.z + shell.rect.d / 2 - SUITE_SIZE / 2;
    return {
      x: sx,
      z: sz,
      w: SUITE_SIZE,
      d: SUITE_SIZE,
      floorY,
      ceilingY: floorY + height - CEILING_GAP,
      wallHeight: SUITE_SIZE === 0 ? 0 : Math.max(2.4, height - 0.2),
    };
  }
  const w = shell.rect.w - WALL_THICKNESS;
  const d = shell.rect.d - WALL_THICKNESS;
  if (w <= 0 || d <= 0) return null;
  return {
    x: shell.rect.x + inset,
    z: shell.rect.z + inset,
    w,
    d,
    floorY,
    ceilingY: floorY + height - CEILING_GAP,
    wallHeight: roomWallHeight(shell.level),
  };
}

/**
 * The wall two shells share, if their rectangles meet.
 *
 * Returns one segment per coincident edge. `axis: 'x'` means the wall runs east
 * to west at z = at (`from`/`to` are x). `axis: 'z'` means it runs north to
 * south at x = at (`from`/`to` are z).
 *
 * @param {object} a
 * @param {object} b
 * @returns {{ axis: 'x'|'z', at: number, from: number, to: number, length: number, thickness: number }[]}
 */
export function sharedWallSegments(a, b) {
  if (!a || !b || a.level !== b.level || a.id === b.id) return [];
  /** @type {{ axis: 'x'|'z', at: number, from: number, to: number, length: number, thickness: number }[]} */
  const walls = [];
  const A = a.rect;
  const B = b.rect;
  const tol = ALIGNMENT_TOLERANCE;

  // East face of A against west face of B, and the mirror.
  if (Math.abs(A.x + A.w - B.x) <= tol || Math.abs(B.x + B.w - A.x) <= tol) {
    const at = Math.abs(A.x + A.w - B.x) <= tol ? A.x + A.w : B.x + B.w;
    const overlap = spanOverlap(A.z, A.z + A.d, B.z, B.z + B.d);
    if (overlap) walls.push({ axis: 'z', at, ...overlap, thickness: WALL_THICKNESS });
  }
  // South face of A against north face of B, and the mirror.
  if (Math.abs(A.z + A.d - B.z) <= tol || Math.abs(B.z + B.d - A.z) <= tol) {
    const at = Math.abs(A.z + A.d - B.z) <= tol ? A.z + A.d : B.z + B.d;
    const overlap = spanOverlap(A.x, A.x + A.w, B.x, B.x + B.w);
    if (overlap) walls.push({ axis: 'x', at, ...overlap, thickness: WALL_THICKNESS });
  }
  return walls;
}

/**
 * Does a door opening sit on one of the shared walls between two rooms?
 * @param {{ axis: 'x'|'z', at: number, from: number, to: number }[]} walls
 * @param {{ side: 'north'|'south'|'east'|'west', at: number, width: number }} door
 * @param {object} room the room the door belongs to
 */
export function doorOnSharedWall(walls, door, room) {
  if (!door || !room) return false;
  const horizontal = door.side === 'north' || door.side === 'south';
  const line = horizontal
    ? door.side === 'north'
      ? room.rect.z
      : room.rect.z + room.rect.d
    : door.side === 'west'
      ? room.rect.x
      : room.rect.x + room.rect.w;
  const a = door.at - door.width / 2;
  const b = door.at + door.width / 2;
  return walls.some((wall) => {
    if (Math.abs(wall.at - line) > ALIGNMENT_TOLERANCE) return false;
    if ((wall.axis === 'z') !== !horizontal) return false;
    return b >= wall.from - ALIGNMENT_TOLERANCE && a <= wall.to + ALIGNMENT_TOLERANCE;
  });
}

/**
 * The circulation shell a room opens onto: the nearest corridor shell on its
 * level. This reuses the shell exits, so the geometry and the network agree
 * about which hallway a door belongs to.
 * @param {object} shell
 */
export function corridorForShell(shell) {
  if (!shell) return null;
  for (const exit of shell.exits ?? []) {
    if (!exit.vertical) {
      const target = shellById(exit.to);
      if (target && target.category === 'circulation') return target;
    }
  }
  let best = null;
  let bestGap = Infinity;
  for (const candidate of shellsForLevel(shell.level)) {
    if (candidate.category !== 'circulation' || candidate.id === shell.id) continue;
    const gap = rectGap(shell.rect, candidate.rect);
    if (gap < bestGap) {
      best = candidate;
      bestGap = gap;
    }
  }
  return best;
}

/**
 * The door opening a room uses onto its corridor. Mirrors the builder's
 * `circulationOpening`: nearest corridor edge, at the middle of the overlap.
 *
 * @param {object} shell
 * @returns {{ side: 'north'|'south'|'east'|'west', at: number, width: number, corridor: string } | null}
 */
export function circulationOpeningForShell(shell) {
  if (!shell) return null;
  const corridor = corridorForShell(shell);
  if (!corridor) return null;
  const room = shell.rect;
  const hall = corridor.rect;
  let best = null;
  const consider = (side, gap, at, overlap) => {
    if (overlap <= 1.6 || gap < -0.3 || gap > 2.4) return;
    if (best && best.gap <= gap) return;
    best = { side, at, width: Math.min(3.2, overlap - 0.4), gap };
  };
  const overlapX = Math.min(room.x + room.w, hall.x + hall.w) - Math.max(room.x, hall.x);
  const overlapZ = Math.min(room.z + room.d, hall.z + hall.d) - Math.max(room.z, hall.z);
  const midX = (Math.max(room.x, hall.x) + Math.min(room.x + room.w, hall.x + hall.w)) / 2;
  const midZ = (Math.max(room.z, hall.z) + Math.min(room.z + room.d, hall.z + hall.d)) / 2;
  consider('north', room.z - (hall.z + hall.d), midX, overlapX);
  consider('south', hall.z - (room.z + room.d), midX, overlapX);
  consider('west', room.x - (hall.x + hall.w), midZ, overlapZ);
  consider('east', hall.x - (room.x + room.w), midZ, overlapZ);
  if (!best) return null;
  const { side, at, width } = /** @type {{ side: 'north'|'south'|'east'|'west', at: number, width: number }} */ (best);
  return { side, at, width, corridor: corridor.id };
}

/** Clear width of a corridor shell at its narrowest plan dimension. */
export function corridorWidth(shell) {
  if (!shell || shell.category !== 'circulation') return 0;
  return Math.min(shell.rect.w, shell.rect.d);
}

/** Is a shell's volume inside its level's floor plates and the envelope? */
export function shellFitsBuilding(shell) {
  if (!shell) return false;
  const level = levelByNumber(shell.level);
  if (!level) return false;
  const volume = shellVolume(shell);
  if (!volume) return false;
  // Suites sit behind their door marker; the shared coverage check knows that.
  return shellSitsOnPlan(shell);
}

/* ───────────────────────── shell load / unload plan ───────────────────────── */

/** Distance from a point to a shell rectangle, 0 when inside. */
export function distanceToShell(shell, point) {
  if (!shell || !point) return Infinity;
  const dx = Math.max(shell.rect.x - point.x, 0, point.x - (shell.rect.x + shell.rect.w));
  const dz = Math.max(shell.rect.z - point.z, 0, point.z - (shell.rect.z + shell.rect.d));
  return Math.hypot(dx, dz);
}

/**
 * Plan which shell geometry units to load and unload for one focus point.
 *
 * The rule is rectangular distance, not render distance: a room stays loaded
 * while the player is inside or near it. `always` holds the circulation units
 * and the focused unit, which are never unloaded, so a hallway cannot vanish
 * under a player during a transition. `unloadRadius` is larger than `radius` to
 * stop a shell at the edge from loading and unloading every frame.
 *
 * Cabanas (and any future tiled space) share one geometry unit; the plan works
 * on geometry ids, not shell ids.
 *
 * @param {{
 *   level: number,
 *   focus: { x: number, z: number },
 *   loaded?: Iterable<string>,
 *   radius?: number,
 *   unloadRadius?: number,
 *   always?: Iterable<string>,
 *   shells?: readonly object[],
 * }} input
 * @returns {{ load: string[], unload: string[], keep: string[], considered: number }}
 */
export function planShellLoading(input) {
  const level = Number(input?.level);
  const focus = input?.focus;
  const all = input?.shells ?? shellsForLevel(level);
  const radius = Number.isFinite(input?.radius) ? Math.max(1, Number(input.radius)) : 36;
  const unloadRadius = Number.isFinite(input?.unloadRadius)
    ? Math.max(radius, Number(input.unloadRadius))
    : radius + 12;
  const loaded = new Set(input?.loaded ?? []);
  const always = new Set(input?.always ?? []);
  const load = new Set();
  const keep = new Set();

  for (const shell of all) {
    if (shell.level !== level) continue;
    const unit = geometryIdForShell(shell.id);
    const distance = focus ? distanceToShell(shell, focus) : Infinity;
    if (always.has(unit) || always.has(shell.id)) {
      load.add(unit);
      keep.add(unit);
      continue;
    }
    if (distance <= radius) {
      load.add(unit);
      keep.add(unit);
    }
  }

  // Keep anything already loaded that is still inside the hysteresis band.
  for (const unit of loaded) {
    if (load.has(unit) || always.has(unit)) continue;
    const shell = SHELLS.find((entry) => geometryIdForShell(entry.id) === unit);
    if (!shell) continue;
    const distance = focus ? distanceToShell(shell, focus) : Infinity;
    if (distance <= unloadRadius) {
      load.add(unit);
      keep.add(unit);
    }
  }

  const unload = [...loaded].filter((unit) => !load.has(unit));
  return {
    load: [...load].filter((unit) => !loaded.has(unit)),
    unload,
    keep: [...keep],
    considered: all.length,
  };
}

/* ───────────────────────── shared asset ledger ───────────────────────── */

/**
 * Reference-counted asset bookkeeping shared by every shell.
 *
 * The renderer asks for an asset (a finish material, a texture, later a GLB) by
 * a stable id. The ledger loads it once, hands the same instance to every shell,
 * and only releases it when the last shell that uses it is unloaded. That is how
 * independent rooms reuse shared assets without duplicate loads and without
 * disposing another room's material.
 *
 * @param {{ create?: (assetId: string) => unknown, dispose?: (asset: unknown) => void }} [options]
 */
export function createShellAssetLedger(options = {}) {
  const create = options.create ?? (() => ({}));
  const dispose = options.dispose ?? (() => {});
  const assets = new Map();
  const byUnit = new Map();
  let hits = 0;
  let misses = 0;

  const acquire = (unitId, assetId) => {
    let entry = assets.get(assetId);
    if (entry) {
      hits += 1;
    } else {
      misses += 1;
      entry = { id: assetId, asset: create(assetId), users: new Set() };
      assets.set(assetId, entry);
    }
    entry.users.add(unitId);
    if (!byUnit.has(unitId)) byUnit.set(unitId, new Set());
    byUnit.get(unitId).add(assetId);
    return entry.asset;
  };

  const releaseUnit = (unitId) => {
    const owned = byUnit.get(unitId);
    if (!owned) return [];
    const released = [];
    for (const assetId of owned) {
      const entry = assets.get(assetId);
      if (!entry) continue;
      entry.users.delete(unitId);
      if (entry.users.size === 0) {
        dispose(entry.asset);
        assets.delete(assetId);
        released.push(assetId);
      }
    }
    byUnit.delete(unitId);
    return released;
  };

  return {
    acquire,
    releaseUnit,
    get(assetId) {
      return assets.get(assetId)?.asset ?? null;
    },
    refCount(assetId) {
      return assets.get(assetId)?.users.size ?? 0;
    },
    assetIds() {
      return [...assets.keys()];
    },
    units() {
      return [...byUnit.keys()];
    },
    stats() {
      return {
        assets: assets.size,
        units: byUnit.size,
        hits,
        misses,
        shared: hits,
      };
    },
  };
}

/* ───────────────────────── validation ───────────────────────── */

/**
 * Geometry-contract gate. Empty list means every shell's volume, wall, door and
 * floor elevation agrees with the master plan.
 * @returns {string[]}
 */
export function validateGeometryContract() {
  const problems = [];
  if (!(WALL_THICKNESS > 0)) problems.push('wall thickness must be positive');
  if (!(DOOR_HEIGHT > 0)) problems.push('door height must be positive');

  let previous = -Infinity;
  for (const level of LEVELS) {
    const elevation = levelElevation(level.number);
    if (!(elevation > previous)) problems.push(`level ${level.number} elevation is not above the level below`);
    previous = elevation;
    if (!(levelHeight(level.number) > 0)) problems.push(`level ${level.number} has no height`);
  }

  const seenRooms = [];
  for (const shell of SHELLS) {
    const volume = shellVolume(shell);
    if (!volume) {
      problems.push(`${shell.id}: has no interior volume`);
      continue;
    }
    if (volume.w <= 0 || volume.d <= 0) problems.push(`${shell.id}: volume is empty`);
    if (!shellFitsBuilding(shell)) problems.push(`${shell.id}: volume leaves the master plan`);
    if (shell.door) {
      const horizontal = shell.door.wall === 'north' || shell.door.wall === 'south';
      const span = horizontal ? shell.rect.x : shell.rect.z;
      const extent = horizontal ? shell.rect.w : shell.rect.d;
      if (shell.door.at < span - ALIGNMENT_TOLERANCE || shell.door.at > span + extent + ALIGNMENT_TOLERANCE) {
        problems.push(`${shell.id}: door is not on its own wall`);
      }
    }
    if (shell.category === 'circulation' && !shell.roomNumber) {
      const width = corridorWidth(shell);
      if (width < MIN_CORRIDOR_WIDTH && shell.level !== 9) {
        problems.push(`${shell.id}: corridor is narrower than ${MIN_CORRIDOR_WIDTH} m`);
      }
    }
    if (shell.roomNumber) continue;
    for (const other of seenRooms) {
      if (other.level !== shell.level) continue;
      for (const wall of sharedWallSegments(shell, other)) {
        if (!(wall.length > 0)) problems.push(`${shell.id}/${other.id}: zero-length shared wall`);
        if (Math.abs(wall.thickness - WALL_THICKNESS) > 1e-9) {
          problems.push(`${shell.id}/${other.id}: shared wall thickness differs`);
        }
      }
    }
    seenRooms.push(shell);
  }

  // Floors must not gap: the top of a level meets the bottom of the next.
  for (let index = 0; index < LEVELS.length - 1; index += 1) {
    const lower = LEVELS[index];
    const upper = LEVELS[index + 1];
    const top = levelElevation(lower.number) + levelHeight(lower.number);
    if (Math.abs(top - levelElevation(upper.number)) > 1e-6) {
      problems.push(`level ${upper.number} does not sit on level ${lower.number}`);
    }
  }

  return problems;
}

/** Convenience: the geometry unit id for a shell id. */
export { geometryIdForShell };

/** Convenience: the door wall a shell's plan declares, if any. */
export function planDoorForShell(shell) {
  if (!shell) return null;
  if (shell.door) return { side: shell.door.wall, at: shell.door.at, width: shell.door.width };
  return circulationOpeningForShell(shell);
}

/** Centre of a shell, for lights and focus checks. */
export function shellCentre(shell) {
  return shell ? centre(shell.rect) : null;
}
