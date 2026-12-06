/**
 * Small, deterministic A* pathfinder for hotel/interior door approaches.
 *
 * Door targets must be reachable through the same walkability predicate used
 * by live movement. Never fall back to a straight-line waypoint: that is what
 * caused door taps to send players into furniture and wall collision.
 */
export function findInteriorPath(start, goal, isWalkable, options = {}) {
  const step = Number.isFinite(options.step) ? Math.max(0.2, options.step) : 0.4;
  const snapRadius = Number.isFinite(options.snapRadius) ? Math.max(step, options.snapRadius) : 2.4;
  const maxExpanded = Number.isFinite(options.maxExpanded) ? options.maxExpanded : 24000;
  if (
    !start || !goal ||
    !Number.isFinite(start.x) || !Number.isFinite(start.z) ||
    !Number.isFinite(goal.x) || !Number.isFinite(goal.z) ||
    typeof isWalkable !== 'function'
  ) return [];

  const toCell = (p) => ({ x: Math.round(p.x / step), z: Math.round(p.z / step) });
  const point = (cell) => ({ x: cell.x * step, z: cell.z * step });
  const key = (cell) => `${cell.x},${cell.z}`;
  const walkCache = new Map();
  const canStand = (cell) => {
    const id = key(cell);
    if (!walkCache.has(id)) {
      const p = point(cell);
      let ok = false;
      try { ok = Boolean(isWalkable(p.x, p.z)); } catch { ok = false; }
      walkCache.set(id, ok);
    }
    return walkCache.get(id);
  };

  function nearestCell(origin, radius) {
    const center = toCell(origin);
    const maxRing = Math.ceil(radius / step);
    let best = null;
    let bestDistance = Infinity;
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const candidate = { x: center.x + dx, z: center.z + dz };
          const p = point(candidate);
          const distance = Math.hypot(p.x - origin.x, p.z - origin.z);
          if (distance > radius + step * 0.75 || distance >= bestDistance) continue;
          if (!canStand(candidate)) continue;
          best = candidate;
          bestDistance = distance;
        }
      }
      if (best && ring * step > bestDistance + step) break;
    }
    return best;
  }

  const startCell = nearestCell(start, snapRadius);
  const goalCell = nearestCell(goal, snapRadius);
  if (!startCell || !goalCell) return [];
  if (startCell.x === goalCell.x && startCell.z === goalCell.z) {
    const end = point(goalCell);
    return Math.hypot(end.x - start.x, end.z - start.z) < 0.08 ? [] : [end];
  }

  const minX = Math.min(startCell.x, goalCell.x) - Math.ceil(10 / step);
  const maxX = Math.max(startCell.x, goalCell.x) + Math.ceil(10 / step);
  const minZ = Math.min(startCell.z, goalCell.z) - Math.ceil(10 / step);
  const maxZ = Math.max(startCell.z, goalCell.z) + Math.ceil(10 / step);
  const inside = (cell) =>
    cell.x >= minX && cell.x <= maxX && cell.z >= minZ && cell.z <= maxZ;

  const directions = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];
  const heuristic = (a, b) => {
    const dx = Math.abs(a.x - b.x);
    const dz = Math.abs(a.z - b.z);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };

  // Binary min-heap avoids repeatedly sorting the open set on large lobbies.
  const heap = [];
  const push = (node) => {
    let i = heap.length;
    heap.push(node);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].f <= node.f) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = node;
  };
  const pop = () => {
    if (!heap.length) return null;
    const first = heap[0];
    const last = heap.pop();
    if (heap.length && last) {
      let i = 0;
      while (true) {
        const left = i * 2 + 1;
        const right = left + 1;
        if (left >= heap.length) break;
        const child = right < heap.length && heap[right].f < heap[left].f ? right : left;
        if (heap[child].f >= last.f) break;
        heap[i] = heap[child];
        i = child;
      }
      heap[i] = last;
    }
    return first;
  };

  const startKey = key(startCell);
  const goalKey = key(goalCell);
  const gScore = new Map([[startKey, 0]]);
  const cameFrom = new Map();
  const closed = new Set();
  push({ cell: startCell, id: startKey, f: heuristic(startCell, goalCell) });
  let expanded = 0;
  let found = false;

  while (heap.length && expanded < maxExpanded) {
    const current = pop();
    if (!current || closed.has(current.id)) continue;
    if (current.id === goalKey) { found = true; break; }
    closed.add(current.id);
    expanded++;

    for (const [dx, dz, cost] of directions) {
      const next = { x: current.cell.x + dx, z: current.cell.z + dz };
      if (!inside(next) || !canStand(next)) continue;
      if (dx !== 0 && dz !== 0) {
        if (
          !canStand({ x: current.cell.x + dx, z: current.cell.z }) ||
          !canStand({ x: current.cell.x, z: current.cell.z + dz })
        ) continue;
      }
      const id = key(next);
      if (closed.has(id)) continue;
      const tentative = (gScore.get(current.id) ?? Infinity) + cost;
      if (tentative >= (gScore.get(id) ?? Infinity)) continue;
      cameFrom.set(id, current.id);
      gScore.set(id, tentative);
      push({ cell: next, id, f: tentative + heuristic(next, goalCell) });
    }
  }

  if (!found) return [];
  const cells = [];
  let cursor = goalKey;
  while (cursor !== startKey) {
    const [x, z] = cursor.split(',').map(Number);
    cells.push({ x, z });
    cursor = cameFrom.get(cursor);
    if (!cursor) return [];
  }
  cells.reverse();

  // Greedy line-of-sight smoothing keeps the route readable and avoids dozens
  // of tiny stop/start corrections while preserving collision clearance.
  const segmentClear = (from, to) => {
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    const samples = Math.max(1, Math.ceil(distance / (step * 0.45)));
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      if (!isWalkable(
        from.x + (to.x - from.x) * t,
        from.z + (to.z - from.z) * t
      )) return false;
    }
    return true;
  };
  // The live controller applies collision one axis at a time (X, then Z), so a
  // shortcut must survive BOTH the straight line the avatar actually walks and
  // at least one axis order around a corner. Testing only the L routes let the
  // smoothed route clip a corner: the avatar then slid along the obstacle
  // forever without reaching the waypoint, which is how a door tap could leave
  // the player stuck against a counter or a wall pier.
  const lineClear = (from, to) => {
    if (!segmentClear(from, to)) return false;
    const xFirst = { x: to.x, z: from.z };
    const zFirst = { x: from.x, z: to.z };
    return (
      (segmentClear(from, xFirst) && segmentClear(xFirst, to)) ||
      (segmentClear(from, zFirst) && segmentClear(zFirst, to))
    );
  };
  const raw = cells.map(point);
  const result = [];
  let anchor = point(startCell);
  let index = 0;
  while (index < raw.length) {
    let farthest = index;
    for (let candidate = index + 1; candidate < raw.length; candidate++) {
      if (!lineClear(anchor, raw[candidate])) break;
      farthest = candidate;
    }
    const next = raw[farthest];
    result.push(next);
    anchor = next;
    index = farthest + 1;
  }
  return result;
}
