#!/usr/bin/env node
/**
 * Writes shared/city-landmarks.mjs from cityLayout + venue arrival points.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'loftlife-landmarks-'));
const bundle = (entry, name) => {
  const out = join(dir, name);
  execFileSync(
    'npx',
    ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'inherit', cwd: root }
  );
  return out;
};

let CITY_LAYOUT;
let CITY_VENUES;
let M_STREET_INDEX;
let FIFTEENTH_STREET_INDEX;
try {
  const layoutMod = await import(bundle('src/game/cityLayout.ts', 'layout.mjs'));
  CITY_LAYOUT = layoutMod.CITY_LAYOUT;
  M_STREET_INDEX = layoutMod.M_STREET_INDEX;
  FIFTEENTH_STREET_INDEX = layoutMod.FIFTEENTH_STREET_INDEX;
  CITY_VENUES = (await import(bundle('src/game/venues.ts', 'venues.mjs'))).CITY_VENUES;
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

const loftDoor = CITY_LAYOUT.loftDoorPos;
// The porch faces north: arrivals stand in the forecourt, clear of the portal props.
const hotelArrival = { x: loftDoor.x, z: loftDoor.z - 4.2 };
const plaza = CITY_LAYOUT.loftCenter;
const plazaArrival = { x: plaza.x, z: plaza.z + 4.2 };

const venueLines = CITY_VENUES.map((v) => {
  const key = v.id === 'med_deck' ? 'medDeck' : v.id.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  return `  ${key}: { x: ${r(v.doorPos.x)}, z: ${r(v.doorPos.z)}, arrival: { x: ${r(v.arrivalPos.x)}, z: ${r(v.arrivalPos.z)} } },`;
}).join('\n');

const body = `/**
 * Landmark coordinates for transit and travel — generated from cityLayout + venues.
 * Regenerate: npm run sync:landmarks
 */
export const CITY_LANDMARKS = Object.freeze({
  plaza: { x: ${r(plaza.x)}, z: ${r(plaza.z)}, arrival: { x: ${r(plazaArrival.x)}, z: ${r(plazaArrival.z)} } },
  hotel: { x: ${r(loftDoor.x)}, z: ${r(loftDoor.z)}, arrival: { x: ${r(hotelArrival.x)}, z: ${r(hotelArrival.z)} } },
  airport: {
    x: ${r(CITY_LAYOUT.airportDoorPos.x)},
    z: ${r(CITY_LAYOUT.airportDoorPos.z)},
    arrival: { x: ${r(CITY_LAYOUT.airportArrivalPos.x)}, z: ${r(CITY_LAYOUT.airportArrivalPos.z)} },
  },
  clothingStore: {
    x: ${r(CITY_LAYOUT.clothingStoreDoorPos.x)},
    z: ${r(CITY_LAYOUT.clothingStoreDoorPos.z)},
    arrival: { x: ${r(CITY_LAYOUT.clothingStoreArrivalPos.x)}, z: ${r(CITY_LAYOUT.clothingStoreArrivalPos.z)} },
  },
  centralStation: {
    x: ${r(plaza.x - 6)},
    z: ${r(CITY_LAYOUT.metroLineZ - 2.5)},
  },
${venueLines}
});
`;

function r(n) {
  return Math.round(n * 1000) / 1000;
}

writeFileSync(join(root, 'shared/city-landmarks.mjs'), body);

const streetBody = `/**
 * Street centre lines from cityLayout — regenerate: npm run sync:landmarks
 */
export const CITY_U_LINES = Object.freeze(${JSON.stringify(CITY_LAYOUT.uLines)});
export const CITY_Z_LINES = Object.freeze(${JSON.stringify(CITY_LAYOUT.zLines)});
export const METRO_LINE_Z = ${r(CITY_LAYOUT.metroLineZ)};
export const M_STREET_U = ${r(CITY_LAYOUT.uLines[M_STREET_INDEX])};
export const FIFTEENTH_STREET_Z = ${r(CITY_LAYOUT.zLines[FIFTEENTH_STREET_INDEX])};
`;
writeFileSync(join(root, 'shared/city-street-lines.mjs'), streetBody);
console.log('Wrote shared/city-landmarks.mjs');
console.log('Wrote shared/city-street-lines.mjs');