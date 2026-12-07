import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VEHICLE_HUD_FIELDS,
  resolveVehicleHud,
  speedFromMotion,
  vehicleKindInfo,
} from '../../shared/vehicle-hud.mjs';

const bus = {
  id: 'bus-1',
  kind: 'bus',
  label: 'Line 2 Bus',
  lineLabel: 'Line 2 · Riverside',
  destinationLabel: 'Airport',
  seats: 12,
  riders: [{ userId: 'a', handle: 'dre', seat: 0 }],
};

test('the vehicle HUD is hidden while walking', () => {
  assert.equal(resolveVehicleHud({ riding: false, vehicle: bus }), null);
  assert.equal(resolveVehicleHud({}), null);
  assert.equal(resolveVehicleHud({ riding: true, vehicle: null }), null);
});

test('riding a real vehicle produces the HUD with only measured values', () => {
  const hud = resolveVehicleHud({ riding: true, vehicle: bus, speedKph: 31.6 });
  assert.ok(hud);
  assert.equal(hud.kind, 'bus');
  assert.equal(hud.kindLabel, 'Bus');
  assert.equal(hud.mode, 'transit');
  assert.equal(hud.label, 'Line 2 Bus');
  assert.equal(hud.line, 'Line 2 · Riverside');
  assert.equal(hud.destination, 'Airport');
  assert.deepEqual(hud.occupancy, { used: 1, total: 12 });
  assert.deepEqual(hud.fields, { speed: 32 });
  // Nothing was invented for fields the vehicle does not report.
  for (const field of ['fuel', 'engine', 'seatbelt', 'indicators', 'condition', 'gear']) {
    assert.equal(field in hud.fields, false, field);
  }
});

test('future vehicle fields light up from real data', () => {
  const hud = resolveVehicleHud({
    riding: true,
    vehicle: {
      kind: 'car',
      label: 'Coupe',
      fuel: 42.6,
      engineOn: true,
      seatbelt: false,
      indicators: 'left',
      condition: 118,
      gear: 'D',
    },
  });
  assert.equal(hud.mode, 'driving');
  assert.deepEqual(hud.fields, {
    fuel: 43,
    engine: true,
    seatbelt: false,
    indicators: 'left',
    condition: 100,
    gear: 'D',
  });
  assert.ok(VEHICLE_HUD_FIELDS.every((field) => typeof field === 'string'));
});

test('speed is ignored when it is not a real measurement', () => {
  const hud = resolveVehicleHud({ riding: true, vehicle: bus, speedKph: Number.NaN });
  assert.equal('speed' in hud.fields, false);
  assert.equal('speed' in resolveVehicleHud({ riding: true, vehicle: bus, speedKph: -4 }).fields, false);
});

test('occupancy is omitted when the vehicle has no seat data', () => {
  const hud = resolveVehicleHud({ riding: true, vehicle: { kind: 'taxi', label: 'Taxi' } });
  assert.equal(hud.occupancy, null);
  assert.equal(hud.line, null);
  assert.equal(hud.destination, null);
});

test('unknown vehicle kinds still render honestly', () => {
  const info = vehicleKindInfo('hoverboard');
  assert.equal(info.label, 'Vehicle');
  const hud = resolveVehicleHud({ riding: true, vehicle: { kind: 'hoverboard' } });
  assert.equal(hud.kind, 'hoverboard');
  assert.equal(hud.label, 'Vehicle');
});

test('speed is derived from real motion', () => {
  assert.equal(speedFromMotion(10, 1), 36);
  assert.equal(speedFromMotion(-10, 0.5), 72);
  assert.equal(speedFromMotion(10, 0), 0);
  assert.equal(speedFromMotion(Number.NaN, 1), 0);
});
