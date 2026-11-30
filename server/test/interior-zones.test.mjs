import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUITE_BATH_ZONE,
  boundariesBetween,
  getAudioOcclusion,
  resolveInteriorZone,
  zoneForLocation,
} from '../../shared/interior-zones.mjs';

const ZONES = [SUITE_BATH_ZONE];

test('walking into the suite bathroom switches the zone, and stepping out returns', () => {
  const outside = resolveInteriorZone(null, 0, 0, ZONES, 'city/hotel/suite');
  assert.equal(outside, 'city/hotel/suite');

  const doorway = resolveInteriorZone(
    'city/hotel/suite',
    SUITE_BATH_ZONE.door ? 5 : (SUITE_BATH_ZONE.minX + SUITE_BATH_ZONE.maxX) / 2,
    SUITE_BATH_ZONE.maxZ + 0.05,
    ZONES,
    'city/hotel/suite'
  );
  assert.equal(doorway, 'city/hotel/suite');

  const inside = resolveInteriorZone(
    'city/hotel/suite',
    (SUITE_BATH_ZONE.minX + SUITE_BATH_ZONE.maxX) / 2,
    (SUITE_BATH_ZONE.minZ + SUITE_BATH_ZONE.maxZ) / 2,
    ZONES,
    'city/hotel/suite'
  );
  assert.equal(inside, SUITE_BATH_ZONE.id);

  const still = resolveInteriorZone(
    SUITE_BATH_ZONE.id,
    SUITE_BATH_ZONE.maxX - 0.05,
    (SUITE_BATH_ZONE.minZ + SUITE_BATH_ZONE.maxZ) / 2,
    ZONES,
    'city/hotel/suite'
  );
  assert.equal(still, SUITE_BATH_ZONE.id);

  const left = resolveInteriorZone(
    SUITE_BATH_ZONE.id,
    (SUITE_BATH_ZONE.minX + SUITE_BATH_ZONE.maxX) / 2,
    SUITE_BATH_ZONE.maxZ + 0.4,
    ZONES,
    'city/hotel/suite'
  );
  assert.equal(left, 'city/hotel/suite');
});

test('each wall between zones muffles and low-passes, and the same room stays open', () => {
  assert.equal(boundariesBetween('city/hotel/suite', 'city/hotel/suite'), 0);
  assert.equal(boundariesBetween('city/hotel/suite/bath', 'city/hotel/suite'), 1);
  assert.equal(boundariesBetween('city/hotel/suite/bath', 'city'), 3);
  assert.equal(zoneForLocation('room', 'bath'), 'city/hotel/suite/bath');

  const open = getAudioOcclusion('city/hotel/suite', 'city/hotel/suite', 2);
  const oneWall = getAudioOcclusion('city/hotel/suite/bath', 'city/hotel/suite', 2);
  const threeWalls = getAudioOcclusion('city/hotel/suite/bath', 'city', 8);
  assert.equal(open.walls, 0);
  assert.ok(open.lowpassHz >= 12000);
  assert.ok(oneWall.gain < open.gain);
  assert.ok(oneWall.lowpassHz < open.lowpassHz);
  assert.ok(threeWalls.gain < oneWall.gain);
  assert.ok(threeWalls.lowpassHz < oneWall.lowpassHz);
  assert.ok(threeWalls.gain > 0, 'a walled player stays audible');
  assert.ok(oneWall.gain <= 1 && oneWall.gain >= 0);
});
