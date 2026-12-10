// City master-plan invariants.
//
// Bundles the layout + venue modules with esbuild (the same tool the CI build
// uses) and asserts the properties the world redesign relies on:
//
//   • street hierarchy — M Street is a real 8-lane boulevard, avenues are wider
//     than streets, residential streets are the narrowest;
//   • district plan — every block belongs to a district, all districts exist,
//     and landmarks sit in the district that gives them context;
//   • destinations — one per block, inside their block, plausible massing,
//     doors on the facade, arrivals on the sidewalk;
//   • footprints — buildings stay inside their blocks and clear of venues;
//   • transit — boarding pads sit on the sidewalk, vehicles dwell in the lane,
//     rail stays on the 16th Street viaduct, and the taxi grid matches the streets.
//
// Run with: npm run check:city

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-city-'));
const bundle = (entry, name) => {
  const out = join(dir, name);
  execFileSync(
    'npx',
    ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'inherit' }
  );
  return out;
};

let venues;
let layout;
try {
  venues = await import(bundle('src/game/venues.ts', 'venues.mjs'));
  layout = await import(bundle('src/game/cityLayout.ts', 'layout.mjs'));
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

const { CITY_VENUES } = venues;
const { CITY_LAYOUT, CITY_DISTRICTS, M_STREET_INDEX, STREET_HIERARCHY, VENUE_BLOCKS } = layout;
const CITY_SLOPE = 0.42;
const problems = [];
const note = (message) => problems.push(message);

// ── Street hierarchy ────────────────────────────────────────────────────────
const boulevard = STREET_HIERARCHY.boulevard;
const avenue = STREET_HIERARCHY.avenue;
const street = STREET_HIERARCHY.street;
const residential = STREET_HIERARCHY.residential;

if (boulevard.lanes !== 8) note(`M Street must be 8 lanes, found ${boulevard.lanes}`);
if (boulevard.width < 26) note(`M Street carriageway is too narrow: ${boulevard.width}m`);
if (boulevard.median <= 0) note('M Street has no planted median');
if (!(boulevard.width > avenue.width && avenue.width > street.width && street.width > residential.width)) {
  note('street hierarchy widths are not ordered boulevard > avenue > street > residential');
}
if (CITY_LAYOUT.uClasses[M_STREET_INDEX] !== 'boulevard') {
  note(`M Street class is "${CITY_LAYOUT.uClasses[M_STREET_INDEX]}"`);
}
if (CITY_LAYOUT.uHalfWidths[M_STREET_INDEX] * 2 !== boulevard.width) {
  note('M Street half-width does not match its carriageway width');
}
if (CITY_LAYOUT.uLines.length !== 26) note(`lettered streets changed: ${CITY_LAYOUT.uLines.length}`);
if (CITY_LAYOUT.zLines.length !== 30) note(`numbered streets changed: ${CITY_LAYOUT.zLines.length}`);
for (let i = 1; i < CITY_LAYOUT.zLines.length; i += 1) {
  if (!(CITY_LAYOUT.zLines[i] > CITY_LAYOUT.zLines[i - 1])) note(`numbered street order broken at ${i}`);
}
for (let i = 1; i < CITY_LAYOUT.uLines.length; i += 1) {
  if (!(CITY_LAYOUT.uLines[i] > CITY_LAYOUT.uLines[i - 1])) note(`lettered street order broken at ${i}`);
}
const allClasses = new Set([...CITY_LAYOUT.uClasses, ...CITY_LAYOUT.zClasses]);
for (const cls of ['boulevard', 'avenue', 'street', 'residential']) {
  if (!allClasses.has(cls)) note(`street class "${cls}" is never used`);
}

// ── District plan ──────────────────────────────────────────────────────────
const districtIds = new Set(CITY_DISTRICTS.map((d) => d.id));
if (CITY_DISTRICTS.length < 12) note(`only ${CITY_DISTRICTS.length} districts defined`);
const usedDistricts = new Set(CITY_LAYOUT.blocks.map((b) => b.district));
for (const id of usedDistricts) {
  if (!districtIds.has(id)) note(`block references undefined district "${id}"`);
}
for (const district of CITY_DISTRICTS) {
  const count = CITY_LAYOUT.blocks.filter((b) => b.district === district.id).length;
  if (district.id !== 'parks' && count === 0) note(`district "${district.id}" has no blocks`);
  if (district.sidewalk < 2) note(`district "${district.id}" has an implausibly narrow sidewalk`);
}

// Block dimensions must stay buildable after sidewalk + setback.
for (const blk of CITY_LAYOUT.blocks) {
  const usableU = blk.uMax - blk.uMin - (blk.sidewalk + blk.setback) * 2;
  const usableZ = blk.zMax - blk.zMin - (blk.sidewalk + blk.setback) * 2;
  if (blk.kind === 'building' && (usableU < 4 || usableZ < 4)) {
    note(`block ${blk.col},${blk.row} has no buildable footprint after setbacks`);
  }
}

// ── Destinations ───────────────────────────────────────────────────────────
const ids = new Set();
const blockKeys = new Set();
for (const v of CITY_VENUES) {
  const at = (msg) => note(`${v.id}: ${msg}`);

  if (ids.has(v.id)) at('duplicate id');
  ids.add(v.id);

  const blockKey = `${v.block.col},${v.block.row}`;
  if (blockKeys.has(blockKey)) at(`shares block ${blockKey} with another venue`);
  blockKeys.add(blockKey);

  if (VENUE_BLOCKS[blockKey] !== v.id) at('layout venue map does not point at this destination');
  if (v.block.kind !== 'venue') at(`block kind is "${v.block.kind}", expected "venue"`);
  if (v.block.venueId !== v.id) at('block venueId does not match the destination');
  if (!(v.u0 > v.block.uMin && v.u1 < v.block.uMax && v.z0 > v.block.zMin && v.z1 < v.block.zMax)) {
    at('shell does not fit inside its block');
  }
  if (v.u0 < v.block.uMin + v.block.sidewalk) at('shell intrudes into the sidewalk');
  if (!(v.iu0 > v.u0 && v.iu1 > v.iu0 && v.iz0 > v.z0 && v.iz1 > v.iz0)) at('interior footprint is inverted');

  if (v.doorSide === 'north' || v.doorSide === 'south') {
    if (v.doorU < v.u0 + 1 || v.doorU > v.u1 - 1) at('door is not on the facade');
  } else if (v.doorZ < v.z0 + 1 || v.doorZ > v.z1 - 1) {
    at('door is not on the facade');
  }

  const arrivalU = v.arrivalPos.x - CITY_SLOPE * v.arrivalPos.z;
  const insideShell =
    arrivalU > v.u0 && arrivalU < v.u1 && v.arrivalPos.z > v.z0 && v.arrivalPos.z < v.z1;
  if (insideShell) at('arrival point lands inside the shell');
  const insideBlock =
    arrivalU > v.block.uMin && arrivalU < v.block.uMax &&
    v.arrivalPos.z > v.block.zMin && v.arrivalPos.z < v.block.zMax;
  if (!insideBlock) at('arrival point is outside its block (in a traffic lane)');

  if (v.height < 6 || v.height > 28) at(`implausible parapet height ${v.height}`);
  if (v.ceiling < 3.6) at(`ceiling too low for a walkable room (${v.ceiling})`);
  if (v.ceiling >= v.height) at('ceiling is at or above the parapet');
  if (v.doorWidth < 1.6 || v.doorWidth > v.u1 - v.u0) at(`implausible door width ${v.doorWidth}`);
}

// Every venue shell must be clear of every other venue shell.
for (let i = 0; i < CITY_VENUES.length; i += 1) {
  for (let j = i + 1; j < CITY_VENUES.length; j += 1) {
    const a = CITY_VENUES[i];
    const b = CITY_VENUES[j];
    const overlap =
      a.u0 < b.u1 && a.u1 > b.u0 && a.z0 < b.z1 && a.z1 > b.z0;
    if (overlap) note(`venue shells overlap: ${a.id} / ${b.id}`);
  }
}

// Landmarks must exist and sit in the right district.
const kindCounts = CITY_LAYOUT.blocks.reduce(
  (acc, b) => ({ ...acc, [b.kind]: (acc[b.kind] || 0) + 1 }),
  {}
);
for (const kind of ['loft_hotel', 'loft_plaza', 'clothing_store', 'promenade', 'parking', 'plaza']) {
  if (!kindCounts[kind]) note(`reserved landmark "${kind}" is missing from the layout`);
}
if (kindCounts.airport) note('the airport must not occupy in-grid blocks');
const blockAt = (col, row) => CITY_LAYOUT.blocks.find((b) => b.col === col && b.row === row);
const districtExpectations = {
  '11,13': 'civic',
  '12,13': 'civic',
  '11,15': 'civic',
  '10,9': 'arts',
  '11,9': 'arts',
  '14,17': 'retail',
  '16,18': 'retail',
  '15,11': 'entertainment',
  '16,12': 'entertainment',
  '14,12': 'entertainment',
  '19,17': 'medical',
  '13,18': 'retail',
  '22,27': 'transport',
};
for (const [key, district] of Object.entries(districtExpectations)) {
  const [col, row] = key.split(',').map(Number);
  const blk = blockAt(col, row);
  if (!blk) {
    note(`landmark block ${key} is missing`);
    continue;
  }
  if (blk.district !== district) note(`block ${key} is in "${blk.district}", expected "${district}"`);
}

// The airfield is south of 30th Street and runs the full length of A–Z.
const campus = CITY_LAYOUT.airportCampus;
const southCurb = CITY_LAYOUT.zLines[29] + CITY_LAYOUT.zHalfWidths[29];
if (!(campus.z0 > southCurb)) note('airport overlaps 30th Street');
if (!(campus.u0 <= CITY_LAYOUT.uLines[0] - CITY_LAYOUT.uHalfWidths[0])) note('airport does not reach past A Street');
if (!(campus.u1 >= CITY_LAYOUT.uLines[25] + CITY_LAYOUT.uHalfWidths[25])) note('airport does not reach past Z Street');
if (!(campus.u1 < CITY_LAYOUT.waterfront.uEdge)) note('airport overlaps the river');
if (!(campus.runway.u1 - campus.runway.u0 >= 900)) note('runway is shorter than the street length');
if (!(campus.doorZ === campus.terminal.z0 && campus.doorU > campus.terminal.u0 && campus.doorU < campus.terminal.u1)) {
  note('airport doors are not on the north face of the terminal');
}
for (const block of CITY_LAYOUT.blocks) {
  const overlap =
    block.uMax > campus.u0 && block.uMin < campus.u1 && block.zMax > campus.z0 && block.zMin < campus.z1;
  if (overlap) note(`airport overlaps block ${block.col},${block.row}`);
}
for (const key of ['24,27', '23,28', '24,28']) {
  const [col, row] = key.split(',').map(Number);
  const former = blockAt(col, row);
  if (!former) note(`former airport block ${key} is missing`);
  // These blocks once held the airport. They stay ordinary transport city
  // fabric, except where the approved Meridian parcel (G1) now covers them.
  else if (former.district !== 'transport' || !(former.kind === 'building' || former.kind === 'loft_hotel')) {
    note(`former airport block ${key} is ${former?.kind} in ${former?.district}`);
  }
}
const airportDistrict = CITY_DISTRICTS.find((d) => d.id === 'transport');
if (!airportDistrict || airportDistrict.bounds.col0 > 21) note('transport district does not keep the hotel approach');

// ── The Meridian precinct (G1 / M1) ──────────────────────────────────────
// The whole 212 × 144 m building stands on its approved parcel: every block of
// the precinct is the hotel site, the envelope sits inside it clear of the
// airport campus, and the arrival doors face the forecourt.
{
  const mp = CITY_LAYOUT.meridianPrecinct;
  const env = CITY_LAYOUT.meridianEnvelope;
  if (!mp || !env) note('the Meridian precinct or envelope is missing from the layout');
  else {
    if (env.w !== 212 || env.d !== 144) note(`Meridian envelope is ${env.w} × ${env.d} m, not 212 × 144 m`);
    const corners = [
      [env.x, env.z],
      [env.x + env.w, env.z],
      [env.x, env.z + env.d],
      [env.x + env.w, env.z + env.d],
    ];
    for (const [x, z] of corners) {
      const u = x - 0.42 * z;
      if (!(u >= mp.uMin - 0.05 && u <= mp.uMax + 0.05 && z >= mp.zMin - 0.05 && z <= mp.zMax + 0.05)) {
        note(`Meridian envelope corner (${x.toFixed(1)}, ${z.toFixed(1)}) is outside its precinct`);
      }
    }
    if (env.z + env.d > campus.z0) note('Meridian envelope reaches into the airport campus');
    const hotelBlocks = CITY_LAYOUT.blocks.filter((b) => b.kind === 'loft_hotel');
    for (const b of hotelBlocks) {
      if (b.uMin < mp.uMin - 0.01 || b.uMax > mp.uMax + 0.01 || b.zMin < mp.zMin - 0.01 || b.zMax > mp.zMax + 0.01) {
        note(`hotel block ${b.col},${b.row} lies outside the Meridian precinct`);
      }
    }
    for (const b of CITY_LAYOUT.blocks) {
      if (b.kind === 'loft_hotel') continue;
      const inside = b.uMin > mp.uMin - 0.01 && b.uMax < mp.uMax + 0.01 && b.zMin > mp.zMin - 0.01 && b.zMax < mp.zMax + 0.01;
      if (inside) note(`block ${b.col},${b.row} (${b.kind}) sits inside the Meridian precinct`);
    }
    const door = CITY_LAYOUT.loftDoorPos;
    if (!(Math.abs(door.z - (env.z + 18 + 0.2)) < 0.5 && door.x > env.x && door.x < env.x + env.w)) {
      note('Meridian arrival doors are not on the arrival hall face');
    }
    for (const sig of CITY_LAYOUT.signalIntersections) {
      if (sig.u > mp.uMin + 1 && sig.u < mp.uMax - 1 && sig.z > mp.zMin + 1 && sig.z < mp.zMax - 1) {
        note(`signal ${sig.col},${sig.row} stands on a retired street inside the precinct`);
      }
    }
  }
}

// ── Security of the world edge ────────────────────────────────────────────
if (!(CITY_LAYOUT.waterfront.uEdge > CITY_LAYOUT.bounds.uMax)) {
  note('river overlaps the walkable east edge');
}
if (!(CITY_LAYOUT.bounds.uMax > CITY_LAYOUT.uLines[25])) note('east bounds do not include Z Street');

// ── Transit geometry ──────────────────────────────────────────────────────
const { CITY_U_LINES: roadU, CITY_Z_LINES: roadZ } = await import(
  new URL('../shared/city-street-lines.mjs', import.meta.url)
);
if (!roadU?.length || !roadZ?.length) {
  note('run npm run sync:landmarks to generate city-street-lines.mjs');
} else {
  const close = (a, b) => Math.abs(a - b) < 0.35;
  if (roadU.length !== CITY_LAYOUT.uLines.length) note(`ROAD_U has ${roadU.length} entries, layout has 26`);
  if (roadZ.length !== CITY_LAYOUT.zLines.length) note(`ROAD_Z has ${roadZ.length} entries, layout has 30`);
  CITY_LAYOUT.uLines.forEach((u, i) => {
    if (roadU[i] !== undefined && !close(roadU[i], u)) note(`ROAD_U[${i}] is ${roadU[i]}, layout ${u.toFixed(2)}`);
  });
  CITY_LAYOUT.zLines.forEach((z, i) => {
    if (roadZ[i] !== undefined && !close(roadZ[i], z)) note(`ROAD_Z[${i}] is ${roadZ[i]}, layout ${z.toFixed(2)}`);
  });

  const transit = await import(bundle('server/transit.mjs', 'transit.mjs'));
  const { halfWidthU, halfWidthZ } = await import(
    new URL('../shared/transit-curb.mjs', import.meta.url)
  );
  const insideCarriageway = (u, z) => {
    for (let i = 0; i < roadU.length; i += 1) {
      if (Math.abs(u - roadU[i]) <= halfWidthU(i) - 0.4) return 'u';
    }
    for (let j = 0; j < roadZ.length; j += 1) {
      if (Math.abs(z - roadZ[j]) <= halfWidthZ(j) - 0.4) return 'z';
    }
    return null;
  };
  for (const line of transit.TRANSIT_LINES) {
    for (const stop of line.stops) {
      if (stop.id === 'air-terminal') {
        const boardU = stop.x - CITY_SLOPE * stop.z;
        const laneU = stop.laneX - CITY_SLOPE * stop.laneZ;
        const fromCurb = Math.abs(boardU - campus.accessU) - campus.roadHalf;
        const laneInset = campus.roadHalf - Math.abs(laneU - campus.accessU);
        if (!(fromCurb >= 0.6 && fromCurb <= 3.2)) note(`${line.id} terminal stop is not on the access-road sidewalk`);
        if (!(laneInset >= 0.4)) note(`${line.id} terminal stop dwells outside the access road`);
        if (!(stop.z > campus.z0 && stop.z < campus.terminal.z0)) note(`${line.id} terminal stop is not at the drop-off`);
        if (Math.hypot(stop.x - stop.laneX, stop.z - stop.laneZ) > 8) {
          note(`${line.id} terminal boarding pad is too far from the lane`);
        }
        continue;
      }
      const boardU = stop.x - CITY_SLOPE * stop.z;
      const laneU = stop.laneX - CITY_SLOPE * stop.laneZ;
      const laneOnRoad = insideCarriageway(laneU, stop.laneZ);
      if (!laneOnRoad) {
        note(`${line.id} stop "${stop.name}" dwells outside the carriageway`);
      }
      let onSidewalk = false;
      if (stop.axis === 'u') {
        const index = roadU.findIndex((value) => Math.abs(value - stop.laneU) < halfWidthU(12));
        const street = index >= 0 ? index : roadU.findIndex((value) => Math.abs(boardU - value) < 20);
        if (street >= 0) {
          const fromCurb = Math.abs(boardU - roadU[street]) - halfWidthU(street);
          onSidewalk = fromCurb >= 0.6 && fromCurb <= 3.2;
        }
      } else {
        const street = roadZ.findIndex((value) => Math.abs(stop.laneRoadZ - value) < 12 || Math.abs(stop.z - value) < 12);
        if (street >= 0) {
          const fromCurb = Math.abs(stop.z - roadZ[street]) - halfWidthZ(street);
          onSidewalk = fromCurb >= 0.6 && fromCurb <= 3.2;
        }
      }
      if (!onSidewalk) note(`${line.id} stop "${stop.name}" is not on the sidewalk`);
      if (Math.hypot(stop.x - stop.laneX, stop.z - stop.laneZ) > 8) {
        note(`${line.id} stop "${stop.name}" boarding pad is too far from the lane`);
      }
      if (line.kind === 'rail' && !close(stop.laneZ, CITY_LAYOUT.metroLineZ)) {
        note(`${line.id} rail stop "${stop.name}" leaves the 16th Street viaduct`);
      }
      const block = CITY_LAYOUT.blocks.find(
        (entry) =>
          boardU > entry.uMin + entry.sidewalk + 0.3 &&
          boardU < entry.uMax - entry.sidewalk - 0.3 &&
          stop.z > entry.zMin + entry.sidewalk + 0.3 &&
          stop.z < entry.zMax - entry.sidewalk - 0.3
      );
      if (block && block.kind === 'building') {
        note(`${line.id} stop "${stop.name}" sits inside a building footprint`);
      }
      if (stop.x < CITY_LAYOUT.bounds.uMin - 30 || stop.z < CITY_LAYOUT.bounds.zMin - 30) {
        note(`${line.id} stop "${stop.name}" is outside the city`);
      }
    }
  }
  for (const destination of transit.TAXI_DESTINATIONS) {
    const u = destination.arrival.x - CITY_SLOPE * destination.arrival.z;
    if (u < CITY_LAYOUT.bounds.uMin || u > CITY_LAYOUT.bounds.uMax) {
      note(`taxi destination "${destination.id}" is outside the city`);
    }
    const inVenue = CITY_VENUES.find(
      (v) =>
        u > v.u0 && u < v.u1 && destination.arrival.z > v.z0 && destination.arrival.z < v.z1
    );
    if (inVenue) note(`taxi destination "${destination.id}" drops off inside ${inVenue.id}`);
  }
  if (!transit.TAXI_DESTINATIONS.some((entry) => entry.id === 'airport')) {
    note('no taxi destination serves the airport');
  }
  if (!transit.TRANSIT_LINES.some((line) => line.id === 'airport-express')) {
    note('no airport transit service is defined');
  }
}

const summary = CITY_VENUES.map(
  (v) => `${v.id} "${v.sign}" h${v.height}m in ${v.district} on block ${v.block.col},${v.block.row}`
);

if (problems.length) {
  console.error('City master-plan check FAILED');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

console.log(
  `City master-plan check passed (${CITY_VENUES.length} destinations, ${CITY_DISTRICTS.length} districts, ${CITY_LAYOUT.blocks.length} blocks)`
);
for (const line of summary) console.log(`  - ${line}`);
