import test from 'node:test';
import assert from 'node:assert/strict';

import { CITY_LANDMARKS } from '../../shared/city-landmarks.mjs';
import { TAXI_DESTINATIONS } from '../../shared/taxi-destinations.mjs';

test('taxi hotel matches city layout door', () => {
  const hotel = TAXI_DESTINATIONS.find((d) => d.id === 'hotel');
  assert.ok(hotel);
  assert.equal(hotel.arrival.x, CITY_LANDMARKS.hotel.arrival.x);
  assert.equal(hotel.arrival.z, CITY_LANDMARKS.hotel.arrival.z);
});

test('node transit re-exports shared taxi destinations', async () => {
  const nodeTransit = await import('../transit.mjs');
  assert.equal(nodeTransit.TAXI_DESTINATIONS, TAXI_DESTINATIONS);
});