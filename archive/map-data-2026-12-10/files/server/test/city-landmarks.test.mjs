import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CITY_LANDMARKS } from '../../shared/city-landmarks.mjs';
import { TAXI_DESTINATIONS } from '../../shared/taxi-destinations.mjs';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-city-sync-'));
const bundle = (entry, name) => {
  const out = join(dir, name);
  execFileSync(
    'npx',
    ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  return out;
};

let layout;
try {
  layout = await import(bundle('src/game/cityLayout.ts', 'layout.mjs'));
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

const { CITY_LAYOUT } = layout;

function near(a, b, eps = 0.02) {
  return Math.abs(a - b) <= eps;
}

test('taxi hotel matches city layout door', () => {
  const hotel = TAXI_DESTINATIONS.find((d) => d.id === 'hotel');
  assert.ok(hotel);
  assert.equal(hotel.arrival.x, CITY_LANDMARKS.hotel.arrival.x);
  assert.equal(hotel.arrival.z, CITY_LANDMARKS.hotel.arrival.z);
});

test('airport and clothing store landmarks match city layout', () => {
  assert.ok(near(CITY_LANDMARKS.airport.x, CITY_LAYOUT.airportDoorPos.x));
  assert.ok(near(CITY_LANDMARKS.airport.z, CITY_LAYOUT.airportDoorPos.z));
  assert.ok(near(CITY_LANDMARKS.airport.arrival.x, CITY_LAYOUT.airportArrivalPos.x));
  assert.ok(near(CITY_LANDMARKS.airport.arrival.z, CITY_LAYOUT.airportArrivalPos.z));

  assert.ok(near(CITY_LANDMARKS.clothingStore.x, CITY_LAYOUT.clothingStoreDoorPos.x));
  assert.ok(near(CITY_LANDMARKS.clothingStore.z, CITY_LAYOUT.clothingStoreDoorPos.z));
  assert.ok(near(CITY_LANDMARKS.clothingStore.arrival.x, CITY_LAYOUT.clothingStoreArrivalPos.x));
  assert.ok(near(CITY_LANDMARKS.clothingStore.arrival.z, CITY_LAYOUT.clothingStoreArrivalPos.z));
});

test('every taxi row reuses shared landmark arrivals', () => {
  const byKey = {
    plaza: 'plaza',
    hotel: 'hotel',
    airport: 'airport',
    'clothing-store': 'clothingStore',
    'community-center': 'communityCenter',
    cafe: 'cafe',
    library: 'library',
    cinema: 'cinema',
    'event-hall': 'eventHall',
    nightclub: 'nightclub',
    bar: 'bar',
    'toke-lounge': 'tokeLounge',
    market: 'market',
    restaurant: 'restaurant',
    'med-deck': 'medDeck',
  };
  for (const dest of TAXI_DESTINATIONS) {
    const key = byKey[dest.id];
    assert.ok(key, `missing taxi mapping for ${dest.id}`);
    const lm = CITY_LANDMARKS[key];
    const expectedArrival = lm.arrival ?? { x: lm.x, z: lm.z };
    assert.equal(dest.arrival.x, expectedArrival.x, dest.id);
    assert.equal(dest.arrival.z, expectedArrival.z, dest.id);
  }
});

test('node transit re-exports shared taxi destinations', async () => {
  const nodeTransit = await import('../transit.mjs');
  assert.equal(nodeTransit.TAXI_DESTINATIONS, TAXI_DESTINATIONS);
});