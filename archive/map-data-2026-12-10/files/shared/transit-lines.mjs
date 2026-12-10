/**
 * Scheduled LoftLine routes — single source for server, Worker /api/transit, and checks.
 * Boarding pads sit on the sidewalk. Vehicles dwell in the outer lane and follow
 * the street grid between stops (npm run sync:landmarks keeps the centre lines).
 */
import { airportTerminalStop, buildAirportCampus } from './airport-campus.mjs';
import { CITY_U_LINES as U, CITY_Z_LINES as Z } from './city-street-lines.mjs';
import { TRANSIT_SLOPE, curbStop, halfWidthU, halfWidthZ, railStop, worldFromUZ } from './transit-curb.mjs';

export { TRANSIT_SLOPE };

export const BUS_SPEED = 9;
export const RAIL_SPEED = 16;
export const BUS_DWELL_MS = 4500;
export const RAIL_DWELL_MS = 5500;
export const BUS_SEATS = 6;
export const RAIL_SEATS = 8;

const LINE_SPECS = [
  {
    id: 'loftline-15',
    label: '15th Street Bus',
    kind: 'bus',
    color: '#39ff14',
    stops: [
      curbStop('15-l', '15th & L St', 11, 14, 'z', -1, -1),
      curbStop('15-m', '15th & M St', 12, 14, 'z', -1, 1),
      curbStop('15-n', '15th & N St', 13, 14, 'z', -1, 1),
      curbStop('15-p', '15th & P St', 15, 14, 'z', -1, 1),
      curbStop('15-r', '15th & R St', 17, 14, 'z', -1, 1),
      curbStop('15-s', '15th & S St', 18, 14, 'z', -1, 1),
    ],
  },
  {
    id: 'loftline-m',
    label: 'M Street Boulevard Bus',
    kind: 'bus',
    color: '#39ff14',
    stops: [
      curbStop('m-12', 'M St & 12th St', 12, 11, 'u', 1, -1),
      curbStop('m-14', 'M St & 14th St', 12, 13, 'u', 1, 1),
      curbStop('m-15', 'M St & 15th St', 12, 14, 'u', 1, 1),
      curbStop('m-18', 'M St & 18th St', 12, 17, 'u', 1, 1),
      curbStop('m-22', 'M St & 22nd St', 12, 21, 'u', 1, 1),
      curbStop('m-28', 'M St & 28th St', 12, 27, 'u', 1, 1),
    ],
  },
  {
    id: 'loftline-loop',
    label: 'Downtown Loop Bus',
    kind: 'bus',
    color: '#22d3ee',
    stops: [
      curbStop('loop-m12', 'M St & 12th St', 12, 11, 'u', -1, 1),
      curbStop('loop-m18', 'M St & 18th St', 12, 17, 'u', -1, 1),
      curbStop('loop-o18', 'O St & 18th St', 14, 17, 'u', 1, -1),
      curbStop('loop-o12', 'O St & 12th St', 14, 11, 'u', 1, -1),
    ],
  },
  {
    id: 'airport-express',
    label: 'Airport Express Bus',
    kind: 'bus',
    color: '#38bdf8',
    stops: [
      curbStop('air-central', 'Central Station', 12, 15, 'z', 1, 1),
      curbStop('air-o15', 'O St & 15th St', 14, 14, 'u', 1, 1),
      curbStop('air-o20', 'O St & 20th St', 14, 19, 'u', 1, 1),
      curbStop('air-w20', 'W St & 20th St', 22, 19, 'u', 1, -1),
      // The streets inside the Meridian precinct (S–Z × 26th–30th) are
      // retired, so the express serves the forecourt on 26th St and runs round
      // the precinct on Z St and 30th St to reach the terminal.
      curbStop('air-meridian', 'The Meridian · 26th St', 22, 25, 'z', 1, -1),
      curbStop('air-z26', 'Z St & 26th St', 25, 25, 'u', -1, 1),
      curbStop('air-x30', 'X St & 30th St', 23, 29, 'z', -1, -1),
      airportTerminalStop(
        buildAirportCampus(
          U,
          Z,
          U.map((_, index) => halfWidthU(index)),
          Z.map((_, index) => halfWidthZ(index))
        )
      ),
      curbStop('air-r30', 'R St & 30th St', 17, 29, 'z', 1, 1),
    ],
  },
  {
    id: 'rail-green',
    label: 'Green Line · 16th Street Express',
    kind: 'rail',
    color: '#22c55e',
    stops: [
      railStop('rail-a', 'A St · 16th Station', 0, 1),
      railStop('rail-m', 'M St · 16th Station', 12, 1),
      railStop('rail-q', 'Q St · 16th Station', 16, 1),
      railStop('rail-u', 'U St · 16th Station', 20, 1),
      railStop('rail-z', 'Z St · 16th Station', 25, 1),
    ],
  },
  {
    id: 'rail-blue',
    label: 'Blue Line · Downtown Crosstown',
    kind: 'rail',
    color: '#3b82f6',
    stops: [
      railStop('blue-m', 'M St · 16th Station', 12, -1),
      railStop('blue-o', 'O St · 16th Station', 14, -1),
      railStop('blue-p', 'P St · 16th Station', 15, -1),
      railStop('blue-t', 'T St · 16th Station', 19, -1),
      railStop('blue-w', 'W St · 16th Station', 22, -1),
    ],
  },
];

function withRuntime(line) {
  const bus = line.kind === 'bus';
  return {
    ...line,
    speed: bus ? BUS_SPEED : RAIL_SPEED,
    dwellMs: bus ? BUS_DWELL_MS : RAIL_DWELL_MS,
    seats: bus ? BUS_SEATS : RAIL_SEATS,
    stops: line.stops.map((entry) => ({ ...entry })),
  };
}

export const TRANSIT_LINES = LINE_SPECS.map(withRuntime);

function hypot(a, b) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function nearestLine(value, lines) {
  let best = lines[0];
  let gap = Math.abs(value - lines[0]);
  for (const entry of lines) {
    const next = Math.abs(value - entry);
    if (next < gap) {
      best = entry;
      gap = next;
    }
  }
  return best;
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

/** Lane polyline from one stop to the next, staying on the road grid. */
export function legPoints(from, to) {
  const start = { x: from.laneX, z: from.laneZ };
  const end = { x: to.laneX, z: to.laneZ };
  const sameU = Math.abs(from.laneU - to.laneU) < 3;
  const sameZ = Math.abs(from.laneRoadZ - to.laneRoadZ) < 3;
  if (sameU || sameZ) return dedupe([start, end]);

  let corners;
  if (from.axis === 'u' && to.axis === 'u') {
    const z = nearestLine(from.laneRoadZ, Z);
    corners = [worldFromUZ(from.laneU, z), worldFromUZ(to.laneU, z)];
  } else if (from.axis === 'z' && to.axis === 'z') {
    const u = nearestLine(from.laneU, U);
    corners = [worldFromUZ(u, from.laneRoadZ), worldFromUZ(u, to.laneRoadZ)];
  } else {
    const u = from.axis === 'u' ? from.laneU : to.laneU;
    const z = from.axis === 'z' ? from.laneRoadZ : to.laneRoadZ;
    corners = [worldFromUZ(u, z)];
  }
  return dedupe([start, ...corners, end]);
}

function legsOf(line) {
  return line.stops.map((stop, index) => {
    const next = line.stops[(index + 1) % line.stops.length];
    const points = legPoints(stop, next);
    let distance = 0;
    for (let i = 1; i < points.length; i += 1) distance += hypot(points[i - 1], points[i]);
    return { points, distance };
  });
}

const legCache = new WeakMap();

function legs(line) {
  let cached = legCache.get(line);
  if (!cached) {
    cached = legsOf(line);
    legCache.set(line, cached);
  }
  return cached;
}

export function routeDurationMs(line) {
  const dwell = line.dwellMs ?? (line.kind === 'rail' ? RAIL_DWELL_MS : BUS_DWELL_MS);
  const speed = line.speed ?? (line.kind === 'rail' ? RAIL_SPEED : BUS_SPEED);
  let total = line.stops.length * dwell;
  for (const leg of legs(line)) total += (leg.distance / speed) * 1000;
  return total;
}

function pointAlong(points, distance) {
  let left = distance;
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const to = points[i];
    const span = hypot(from, to);
    if (left <= span || i === points.length - 1) {
      const t = span === 0 ? 1 : Math.min(1, left / span);
      return {
        x: from.x + (to.x - from.x) * t,
        z: from.z + (to.z - from.z) * t,
        heading: Math.atan2(to.x - from.x, to.z - from.z),
      };
    }
    left -= span;
  }
  const last = points[points.length - 1];
  return { x: last.x, z: last.z, heading: 0 };
}

/**
 * Deterministic pose of a scheduled bus or train.
 * Dwell is in the travel lane beside the stop, never on the sidewalk pad.
 */
export function scheduledPosition(line, startStop, elapsedMs) {
  const stops = line.stops;
  const n = stops.length;
  const dwell = line.dwellMs ?? (line.kind === 'rail' ? RAIL_DWELL_MS : BUS_DWELL_MS);
  const speed = line.speed ?? (line.kind === 'rail' ? RAIL_SPEED : BUS_SPEED);
  const route = legs(line);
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
    const leg = route[index];
    const legMs = (leg.distance / speed) * 1000;
    if (remaining < legMs || step === n - 1) {
      const along = pointAlong(leg.points, (remaining / Math.max(legMs, 1)) * leg.distance);
      return {
        x: along.x,
        z: along.z,
        heading: along.heading,
        stopIndex: (index + 1) % n,
        dwelling: false,
      };
    }
    remaining -= legMs;
  }

  const pad = stops[origin];
  return { x: pad.laneX, z: pad.laneZ, heading: pad.yaw ?? 0, stopIndex: origin, dwelling: true };
}
