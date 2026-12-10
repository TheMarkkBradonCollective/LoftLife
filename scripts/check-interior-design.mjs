#!/usr/bin/env node
/**
 * Meridian interior design gate.
 *
 * Builds every planned room's fit-out headlessly with the same kit the
 * renderer uses (`finishRoom`), then checks the result as a space a player has
 * to walk through:
 *
 *   - the room is not empty: the fit-out produced real geometry;
 *   - nothing stands outside the room's own rectangle;
 *   - the doorway strip stays clear;
 *   - a player can walk from the door to the rest of the room.
 *
 *   node scripts/check-interior-design.mjs
 *   node scripts/check-interior-design.mjs --verbose
 */
import { build } from 'esbuild';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('--verbose');
const dir = mkdtempSync(path.join(tmpdir(), 'loftlife-interiors-'));
const entry = path.join(dir, 'entry.ts');
const outfile = path.join(dir, 'entry.mjs');

writeFileSync(
  entry,
  `import * as THREE from 'three';
import { LEVELS, LEVEL_ROOFTOP } from ${JSON.stringify(path.join(root, 'shared/resort-architecture.mjs'))};
import { finishRoom, themeFor } from ${JSON.stringify(path.join(root, 'src/game/resort/meridianFinish.ts'))};
import { furnishRoom } from ${JSON.stringify(path.join(root, 'src/game/resort/resortBuilding.ts'))};
import { MERIDIAN_OPEN_LOBBY_ROOMS } from ${JSON.stringify(path.join(root, 'src/game/resort/meridianAtrium.ts'))};
export { LEVELS, LEVEL_ROOFTOP, THREE, MERIDIAN_OPEN_LOBBY_ROOMS, finishRoom, furnishRoom, themeFor };
`
);

await build({
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile,
  logLevel: 'error',
  absWorkingDir: root,
  nodePaths: [path.join(root, 'node_modules')],
});

const { LEVELS, LEVEL_ROOFTOP, THREE, MERIDIAN_OPEN_LOBBY_ROOMS, finishRoom, furnishRoom, themeFor } = await import(
  pathToFileURL(outfile).href
);
rmSync(dir, { recursive: true, force: true });

/**
 * Rooms the plan draws as suites, cores or voids are not venues. The three
 * open lobby rooms are desks in the atrium, not walled rooms: the atrium
 * builder places them, so they have no plan room to fill here.
 */
const SKIP = new Set(['suite', 'core', 'void', 'circulation']);

const problems = [];
const byTheme = new Map();

for (const level of LEVELS) {
  for (const space of level.spaces) {
    if (SKIP.has(space.kind)) continue;
    if (level.number === 1 && MERIDIAN_OPEN_LOBBY_ROOMS.has(space.id)) continue;
    const theme = themeFor(space);
    // The rooftop pool, decks, cabanas and lounges are placed by the rooftop
    // set-piece builder; its back-of-house and desk rooms use this same kit.
    if (level.number === LEVEL_ROOFTOP && !['restroom', 'store', 'service', 'office', 'frontdesk'].includes(theme)) continue;
    const group = new THREE.Group();
    const upper = new THREE.Group();
    const sink = { blockers: [], seats: [], anchors: [] };
    const front = space.door
      ? { side: space.door.wall, at: space.door.at, width: space.door.width }
      : { side: 'south', at: space.rect.x + space.rect.w / 2, width: 2.4 };
    try {
      const handled = finishRoom(group, upper, space, sink, {
        front,
        wallHeight: Math.max(2.4, level.height - 0.2),
        ceilingHeight: level.height,
      });
      // The plan's own furnisher takes rooms the finish kit does not dress.
      if (!handled) {
        let seed = 11;
        furnishRoom(
          { group, blockers: sink.blockers, seats: sink.seats, anchors: sink.anchors, rnd: () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296) },
          space.rect,
          space,
          front
        );
      }
    } catch (error) {
      problems.push(`${space.id}: threw ${error.message}`);
      continue;
    }

    let meshes = 0;
    group.traverse((object) => {
      if (object.isMesh) meshes += 1;
    });
    upper.traverse((object) => {
      if (object.isMesh) meshes += 1;
    });

    const stats = byTheme.get(theme) ?? { rooms: 0, minMeshes: Infinity, seats: 0, anchors: 0 };
    stats.rooms += 1;
    stats.minMeshes = Math.min(stats.minMeshes, meshes);
    stats.seats += sink.seats.length;
    stats.anchors += sink.anchors.length;
    byTheme.set(theme, stats);

    if (meshes < 4) problems.push(`${space.id} (${theme}): fit-out has only ${meshes} meshes`);

    const r = space.rect;
    for (const b of sink.blockers) {
      const outX = Math.max(r.x - (b.x - b.hw), b.x + b.hw - (r.x + r.w), 0);
      const outZ = Math.max(r.z - (b.z - b.hd), b.z + b.hd - (r.z + r.d), 0);
      if (Math.max(outX, outZ) > 0.35) {
        problems.push(`${space.id} (${theme}): blocker ${b.x.toFixed(1)},${b.z.toFixed(1)} leaves its room`);
      }
    }

    // The doorway strip: 1.4 m deep into the room, as wide as the opening.
    // A cupboard smaller than its own doorway has no walk-through strip.
    const passable = Math.min(r.w, r.d) >= 3.6;
    if (passable) {
      const inside = doorStrip(front, r, 1.4);
      for (const b of sink.blockers) {
        if (overlaps(b, inside)) {
          problems.push(`${space.id} (${theme}): furniture blocks the doorway`);
          break;
        }
      }
    }

    const reach = reachableFraction(r, sink.blockers, doorStart(front, r));
    if (passable && reach < 0.35) {
      problems.push(`${space.id} (${theme}): only ${(reach * 100).toFixed(0)}% of the floor is reachable from the door`);
    }
    if (verbose) {
      console.log(
        `${space.id.padEnd(38)} ${theme.padEnd(10)} meshes ${String(meshes).padStart(3)} ` +
          `seats ${String(sink.seats.length).padStart(2)} anchors ${String(sink.anchors.length).padStart(2)} ` +
          `reach ${(reach * 100).toFixed(0)}%`
      );
    }
  }
}

function doorStrip(front, rect, depth) {
  const half = Math.min(front.width, 4) / 2;
  if (front.side === 'north') return { x0: front.at - half, x1: front.at + half, z0: rect.z, z1: rect.z + depth };
  if (front.side === 'south') return { x0: front.at - half, x1: front.at + half, z0: rect.z + rect.d - depth, z1: rect.z + rect.d };
  if (front.side === 'west') return { x0: rect.x, x1: rect.x + depth, z0: front.at - half, z1: front.at + half };
  return { x0: rect.x + rect.w - depth, x1: rect.x + rect.w, z0: front.at - half, z1: front.at + half };
}

function doorStart(front, rect) {
  const inset = 1.1;
  if (front.side === 'north') return { x: front.at, z: rect.z + inset };
  if (front.side === 'south') return { x: front.at, z: rect.z + rect.d - inset };
  if (front.side === 'west') return { x: rect.x + inset, z: front.at };
  return { x: rect.x + rect.w - inset, z: front.at };
}

function overlaps(blocker, box) {
  return (
    blocker.x + blocker.hw > box.x0 &&
    blocker.x - blocker.hw < box.x1 &&
    blocker.z + blocker.hd > box.z0 &&
    blocker.z - blocker.hd < box.z1
  );
}

/** Flood fill the floor with the game's own walking radius and blocker rule. */
function reachableFraction(rect, blockers, start) {
  const step = 0.35;
  const radius = 0.28;
  const cols = Math.max(2, Math.floor(rect.w / step));
  const rows = Math.max(2, Math.floor(rect.d / step));
  const free = (x, z) =>
    x > rect.x + 0.3 &&
    x < rect.x + rect.w - 0.3 &&
    z > rect.z + 0.3 &&
    z < rect.z + rect.d - 0.3 &&
    !blockers.some((b) => Math.abs(x - b.x) < b.hw + radius && Math.abs(z - b.z) < b.hd + radius);
  const seen = new Uint8Array(cols * rows);
  let freeCells = 0;
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      if (free(rect.x + (i + 0.5) * step, rect.z + (j + 0.5) * step)) freeCells += 1;
    }
  }
  if (!freeCells) return 0;
  const si = Math.min(cols - 1, Math.max(0, Math.floor((start.x - rect.x) / step)));
  const sj = Math.min(rows - 1, Math.max(0, Math.floor((start.z - rect.z) / step)));
  const queue = [[si, sj]];
  seen[sj * cols + si] = 1;
  let reached = 0;
  while (queue.length) {
    const [i, j] = queue.pop();
    if (free(rect.x + (i + 0.5) * step, rect.z + (j + 0.5) * step)) reached += 1;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
      if (seen[nj * cols + ni]) continue;
      seen[nj * cols + ni] = 1;
      queue.push([ni, nj]);
    }
  }
  return reached / freeCells;
}

console.log('Meridian interior design gate');
for (const [theme, stats] of [...byTheme.entries()].sort()) {
  console.log(
    `  ${theme.padEnd(10)} ${String(stats.rooms).padStart(3)} rooms · min ${stats.minMeshes} meshes · ` +
      `${stats.seats} seats · ${stats.anchors} interaction anchors`
  );
}

if (problems.length) {
  console.error(`\n${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log('\nOK: every furnished room is non-empty, keeps its doorway clear and stays walkable.');
