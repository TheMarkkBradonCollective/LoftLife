/**
 * Scheduled FRIENDR Line routes.
 *
 * The city map has been deleted and archived under
 * `archive/map-data-2026-12-10/`. There are no routes or stops until it is
 * rebuilt. The constants and helpers stay so the server, Worker and client
 * keep their contract.
 */

export const TRANSIT_SLOPE = 0.42;

export const BUS_SPEED = 9;
export const RAIL_SPEED = 16;
export const BUS_DWELL_MS = 4500;
export const RAIL_DWELL_MS = 5500;
export const BUS_SEATS = 6;
export const RAIL_SEATS = 8;

export const TRANSIT_LINES = [];

function hypot(a, b) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function dedupe(points) {
  const out = [];
  for (const point of points) {
    const previous = out[out.length - 1];
    if (previous && hypot(previous, point) < 0.35) continue;
    out.push(point);
  }
  return out;
}

/** Lane polyline from one stop to the next. No grid exists, so it is a straight leg. */
export function legPoints(from, to) {
  const start = { x: from.laneX, z: from.laneZ };
  const end = { x: to.laneX, z: to.laneZ };
  return dedupe([start, end]);
}

export function routeDurationMs(line) {
  const dwell = line.dwellMs ?? (line.kind === 'rail' ? RAIL_DWELL_MS : BUS_DWELL_MS);
  const speed = line.speed ?? (line.kind === 'rail' ? RAIL_SPEED : BUS_SPEED);
  let total = line.stops.length * dwell;
  for (let i = 0; i < line.stops.length; i += 1) {
    const from = line.stops[i];
    const to = line.stops[(i + 1) % line.stops.length];
    total += (hypot(from, to) / speed) * 1000;
  }
  return total;
}

/** Deterministic pose of a scheduled bus or train. */
export function scheduledPosition(line, startStop, elapsedMs) {
  const stops = line.stops;
  if (stops.length === 0) {
    return { x: 0, z: 0, heading: 0, stopIndex: 0, dwelling: true };
  }
  const n = stops.length;
  const dwell = line.dwellMs ?? (line.kind === 'rail' ? RAIL_DWELL_MS : BUS_DWELL_MS);
  const speed = line.speed ?? (line.kind === 'rail' ? RAIL_SPEED : BUS_SPEED);
  const duration = routeDurationMs(line);
  let remaining = duration <= 0 ? 0 : ((Math.max(0, elapsedMs) % duration) + duration) % duration;
  const origin = startStop % n;

  for (let step = 0; step < n; step += 1) {
    const index = (origin + step) % n;
    const pad = stops[index];
    if (remaining < dwell) {
      return {
        x: pad.laneX,
        z: pad.laneZ,
        heading: pad.yaw ?? 0,
        stopIndex: index,
        dwelling: true,
      };
    }
    remaining -= dwell;
    const next = stops[(index + 1) % n];
    const legDistance = hypot(pad, next);
    const legMs = (legDistance / speed) * 1000;
    if (remaining < legMs || step === n - 1) {
      const t = legMs <= 0 ? 1 : Math.min(1, remaining / legMs);
      return {
        x: pad.laneX + (next.laneX - pad.laneX) * t,
        z: pad.laneZ + (next.laneZ - pad.laneZ) * t,
        heading: Math.atan2(next.laneX - pad.laneX, next.laneZ - pad.laneZ),
        stopIndex: (index + 1) % n,
        dwelling: false,
      };
    }
    remaining -= legMs;
  }

  const pad = stops[origin];
  return { x: pad.laneX, z: pad.laneZ, heading: pad.yaw ?? 0, stopIndex: origin, dwelling: true };
}
