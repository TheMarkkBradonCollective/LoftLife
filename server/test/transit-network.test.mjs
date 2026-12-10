import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TAXI_DESTINATIONS,
  TRANSIT_HUBS,
  TRANSIT_LINES,
  ensureFleet,
  resetTransit,
  transitHubs,
  transitLines,
  vehiclesFor,
} from '../transit.mjs';
import { CITY_TRAVEL_DESTINATIONS } from '../travel.mjs';

test('the transit network is empty until the map is rebuilt', () => {
  assert.deepEqual(TRANSIT_LINES, [], 'no route exists on the empty map');
  assert.deepEqual(TAXI_DESTINATIONS, [], 'no taxi destination exists');
  assert.deepEqual(TRANSIT_HUBS, [], 'no station exists');
  assert.deepEqual(transitLines(), []);
  assert.deepEqual(transitHubs(), []);
  assert.ok(CITY_TRAVEL_DESTINATIONS.length >= 1, 'the hotel remains a destination');
});

test('the ambient fleet is empty and spawns no vehicles', () => {
  resetTransit();
  const instanceId = `empty-${Date.now()}`;
  const fleet = ensureFleet(instanceId);
  assert.equal(fleet.size, 0);
  assert.deepEqual(vehiclesFor(instanceId), []);
});
