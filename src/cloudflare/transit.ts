/**
 * Edge-side transit data. Must stay in step with server/transit.mjs: the cloud
 * gateway and the local API expose the same routes, taxi destinations, hub and
 * city travel destinations. Vehicle simulation remains server/edge-authoritative.
 */
import { TAXI_DESTINATIONS } from '../../shared/taxi-destinations.mjs';
import { TRANSIT_HUBS } from '../../shared/transit-hubs.mjs';
import { TRANSIT_LINES as SHARED_TRANSIT_LINES, TRANSIT_SLOPE } from '../../shared/transit-lines.mjs';
import { CITY_U_LINES, CITY_Z_LINES } from '../../shared/city-street-lines.mjs';

export { TAXI_DESTINATIONS, TRANSIT_HUBS };

const SLOPE = TRANSIT_SLOPE;

export interface TransitStop {
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface TransitLine {
  id: string;
  label: string;
  kind: 'bus' | 'rail';
  color: string;
  speed: number;
  dwellMs: number;
  seats: number;
  stops: TransitStop[];
}

export interface TaxiDestination {
  id: string;
  label: string;
  x: number;
  z: number;
  arrival: { x: number; z: number };
}

export interface CityTravelDestination {
  id: string;
  label: string;
  kind: 'city';
  location: string;
  spawn?: { x: number; z: number; yaw?: number };
  blurb: string;
}

export interface WorldTravelDestination {
  id: string;
  label: string;
  kind: 'world';
  location: 'world';
  worldId: string;
  access?: string;
  blurb?: string;
}

export type TravelDestination = CityTravelDestination | WorldTravelDestination;

export const TRANSIT_LINES = SHARED_TRANSIT_LINES as TransitLine[];

import { CITY_LANDMARKS } from '../../shared/city-landmarks.mjs';

export const CITY_TRAVEL_DESTINATIONS: CityTravelDestination[] = [
  {
    id: 'city-plaza',
    label: 'LoftLife Plaza',
    kind: 'city',
    location: 'world',
    spawn: { x: CITY_LANDMARKS.plaza.arrival.x, z: CITY_LANDMARKS.plaza.arrival.z, yaw: Math.PI },
    blurb: 'The downtown civic plaza and LoftLife Tower.',
  },
  {
    id: 'city-hotel',
    label: 'Grand Hotel Lobby',
    kind: 'city',
    location: 'lobby',
    blurb: "LoftLife's seven-floor flagship hotel.",
  },
  {
    id: 'city-airport',
    label: 'TheCity International Airport',
    kind: 'city',
    location: 'airport',
    blurb: 'Terminal 1, Concourse A and B.',
  },
  {
    id: 'city-threads',
    label: 'LoftLife Threads',
    kind: 'city',
    location: 'clothing_store',
    blurb: 'Clothing and accessories in the Main City.',
  },
];

export const TAXI_SPEED = 12;
export const TAXI_SEATS = 3;
export const TAXI_LOOP = [
  { x: 0, z: 0 },
  { x: SLOPE * 34, z: 34 },
  { x: 73 + SLOPE * 34, z: 34 },
  { x: 73, z: 0 },
];

const ROAD_U = CITY_U_LINES as unknown as number[];
const ROAD_Z = CITY_Z_LINES as unknown as number[];

function segmentDistance(a: { x: number; z: number }, b: { x: number; z: number }) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export function routeDuration(line: TransitLine): number {
  let total = line.stops.length * line.dwellMs;
  for (let i = 0; i < line.stops.length; i++) {
    const next = line.stops[(i + 1) % line.stops.length];
    total += (segmentDistance(line.stops[i], next) / line.speed) * 1000;
  }
  return total;
}

export function taxiLoopPoint(distance: number) {
  const segments = TAXI_LOOP.map((from, index) => {
    const to = TAXI_LOOP[(index + 1) % TAXI_LOOP.length];
    return { from, to, length: segmentDistance(from, to) };
  });
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  let at = ((distance % total) + total) % total;
  for (const segment of segments) {
    if (at <= segment.length) {
      const t = segment.length === 0 ? 1 : at / segment.length;
      return {
        x: segment.from.x + (segment.to.x - segment.from.x) * t,
        z: segment.from.z + (segment.to.z - segment.from.z) * t,
        heading: Math.atan2(segment.to.x - segment.from.x, segment.to.z - segment.from.z),
        total,
      };
    }
    at -= segment.length;
  }
  return { ...TAXI_LOOP[0], heading: 0, total };
}

function nearest(value: number, list: number[]) {
  let best = list[0];
  let gap = Math.abs(value - list[0]);
  for (const entry of list) {
    if (Math.abs(value - entry) < gap) {
      best = entry;
      gap = Math.abs(value - entry);
    }
  }
  return best;
}

function roadPoint(u: number, z: number) {
  return { x: u + SLOPE * z, z };
}

export function taxiPath(
  from: { x: number; z: number },
  destination: TaxiDestination
): Array<{ x: number; z: number }> {
  const fromU = from.x - SLOPE * from.z;
  const nearU = nearest(fromU, ROAD_U);
  const nearZ = nearest(from.z, ROAD_Z);
  const destU = nearest(destination.x - SLOPE * destination.z, ROAD_U);
  const destZ = nearest(destination.z, ROAD_Z);
  const points = [
    { x: from.x, z: from.z },
    roadPoint(nearU, nearZ),
    roadPoint(destU, nearZ),
    roadPoint(destU, destZ),
    { x: destination.arrival.x, z: destination.arrival.z },
  ];
  const cleaned: Array<{ x: number; z: number }> = [];
  for (const point of points) {
    const previous = cleaned[cleaned.length - 1];
    if (previous && segmentDistance(point, previous) < 0.4) continue;
    cleaned.push(point);
  }
  return cleaned;
}

export function pathPointAt(path: Array<{ x: number; z: number }>, distance: number) {
  let left = distance;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    const length = segmentDistance(from, to);
    if (left <= length) {
      const t = length === 0 ? 1 : left / length;
      return {
        x: from.x + (to.x - from.x) * t,
        z: from.z + (to.z - from.z) * t,
        heading: Math.atan2(to.x - from.x, to.z - from.z),
      };
    }
    left -= length;
  }
  const last = path[path.length - 1] ?? { x: 0, z: 0 };
  const previous = path[path.length - 2] ?? last;
  return {
    x: last.x,
    z: last.z,
    heading: Math.atan2(last.x - previous.x, last.z - previous.z),
  };
}

export function pathLength(path: Array<{ x: number; z: number }>) {
  return path.reduce(
    (total, point, index) =>
      index === 0 ? 0 : total + segmentDistance(path[index - 1], point),
    0
  );
}

export function handleTransitRoute(request: Request): Response | null {
  if (new URL(request.url).pathname !== '/api/transit' || request.method !== 'GET') return null;
  return new Response(
    JSON.stringify({
      lines: TRANSIT_LINES.map((line) => ({
        id: line.id,
        label: line.label,
        kind: line.kind,
        color: line.color,
        stops: line.stops,
      })),
      taxis: [],
      hubs: TRANSIT_HUBS,
    }),
    { headers: { 'content-type': 'application/json', 'cache-control': 'public,max-age=300' } }
  );
}

export function cityTravelDestinations() {
  return CITY_TRAVEL_DESTINATIONS.map((entry) => ({ ...entry, spawn: entry.spawn ? { ...entry.spawn } : undefined }));
}
