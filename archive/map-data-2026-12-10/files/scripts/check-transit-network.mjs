// Transit network invariants + a cheap performance measurement.
//
// Bundles the server transit/travel modules with esbuild (the same tool CI
// uses) and checks that the city really has multiple bus routes, multiple
// light-rail lines, an autonomous taxi fleet with no driver seats, valid
// destinations, and a server-side tick that stays cheap.
//
// Run with: npm run check:transit

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { legPoints } from '../shared/transit-lines.mjs';
import { inMeridianPrecinct } from '../shared/meridian-parcel.mjs';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-transit-'));
const bundle = (entry, name) => {
  const out = join(dir, name);
  execFileSync(
    'npx',
    ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'inherit' }
  );
  return out;
};

let transit;
let travel;
try {
  transit = await import(bundle('server/transit.mjs', 'transit.mjs'));
  travel = await import(bundle('server/travel.mjs', 'travel.mjs'));
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

const problems = [];
const check = (condition, message) => {
  if (!condition) problems.push(message);
};

const lines = transit.TRANSIT_LINES;
const buses = lines.filter((line) => line.kind === 'bus');
const rails = lines.filter((line) => line.kind === 'rail');
check(buses.length >= 3, `expected at least 3 bus routes, found ${buses.length}`);
check(rails.length >= 2, `expected at least 2 light-rail lines, found ${rails.length}`);
check(rails.every((line) => line.stops.length >= 5), 'each rail line needs at least 5 stations');
check(new Set(lines.map((line) => line.id)).size === lines.length, 'line ids must be unique');
check(transit.TRANSIT_HUBS.length >= 1, 'an intercity rail hub is required');
check(travel.CITY_TRAVEL_DESTINATIONS.length >= 4, 'intercity travel needs city destinations');

const stopKeys = new Set();
for (const line of lines) {
  check(line.stops.length === 0 || line.stops.every((stop) => stop.id), `${line.id} has an unnamed stop`);
  for (const stop of line.stops) {
    const key = `${line.id}:${stop.id}`;
    check(!stopKeys.has(key), `duplicate stop ${key}`);
    stopKeys.add(key);
    check(Number.isFinite(stop.x) && Number.isFinite(stop.z), `${key} has no coordinates`);
  }
}
// The streets inside the Meridian precinct are retired: no bus leg and no
// stop may run through the building.
for (const line of buses) {
  line.stops.forEach((stop, index) => {
    // Boarding pads may stand on the precinct's own kerb; the bus stays in the street.
    check(!inMeridianPrecinct(stop.laneX, stop.laneZ, -0.5), `${line.id}:${stop.id} dwells inside the Meridian precinct`);
    const next = line.stops[(index + 1) % line.stops.length];
    const points = legPoints(stop, next);
    for (let k = 1; k < points.length; k += 1) {
      for (let f = 0; f <= 1; f += 0.02) {
        const x = points[k - 1].x + (points[k].x - points[k - 1].x) * f;
        const z = points[k - 1].z + (points[k].z - points[k - 1].z) * f;
        if (inMeridianPrecinct(x, z, -0.5)) {
          problems.push(`${line.id}: ${stop.id} → ${next.id} drives through the Meridian precinct`);
          return;
        }
      }
    }
  });
}
transit.resetTransit();
const fleet = transit.ensureFleet('check-city');
const taxis = [...fleet.values()].filter((vehicle) => vehicle.kind === 'taxi');
check(taxis.length === 0, `expected no autonomous taxis, found ${taxis.length}`);

const started = Date.now();
let previous = started;
for (let i = 0; i < 900; i++) {
  const now = started + i * 100;
  transit.stepTransit(now, previous, () => []);
  previous = now;
}
const elapsed = Date.now() - started;
check(elapsed < 2_000, `fleet update is too slow: ${elapsed} ms for 900 ticks`);

const vehicles = transit.vehiclesFor('check-city', started + 60_000);
const kinds = new Set(vehicles.map((vehicle) => vehicle.kind));
for (const kind of ['bus', 'rail']) check(kinds.has(kind), `scheduled fleet is missing ${kind}`);
check(!kinds.has('taxi'), 'the active fleet must not contain autonomous cars');
transit.resetTransit();

if (problems.length) {
  console.error('Transit network check failed:');
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}

console.log('Transit network OK');
console.log(`  bus routes:  ${buses.length} (${buses.map((line) => line.id).join(', ')})`);
console.log(`  rail lines:  ${rails.length} (${rails.map((line) => line.id).join(', ')})`);
console.log(`  stations:    ${rails.reduce((total, line) => total + line.stops.length, 0)}`);
console.log('  AI cars:     disabled');
console.log(`  intercity:   ${travel.CITY_TRAVEL_DESTINATIONS.length} city destinations`);
console.log(`  fleet tick:  ${elapsed} ms for 900 ticks (90 s simulated, scheduled fleet)`);
