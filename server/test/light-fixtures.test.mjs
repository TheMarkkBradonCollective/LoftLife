import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  findSurfaceHost,
  fixtureFields,
  fixtureRole,
  isLightFixture,
  lightBudget,
  fixtureApplies,
  lightZoneId,
  lightZoneVisible,
  sanitizeFixtureMessage,
  selectActiveLights,
  surfacePlacementError,
} from '../../shared/light-fixtures.mjs';

const SIZES = {
  world_light_table_ceramic: { size: [1, 1] },
  world_light_desk_black: { size: [1, 1] },
  world_light_floor_shade: { size: [1, 1] },
  essentials_nightstand_oak: { size: [1, 1] },
  world_coffee_table_oak: { size: [2, 1] },
  essentials_desk: { size: [2, 1] },
  essentials_dresser: { size: [2, 1] },
  essentials_bed_black: { size: [2, 2] },
};

const sizeOf = (id) => SIZES[id];

describe('lamp placement', () => {
  const nightstand = { uid: 'stand', catalogId: 'essentials_nightstand_oak', gx: 0, gz: 0, rot: 0 };
  const table = { uid: 'table', catalogId: 'world_coffee_table_oak', gx: 4, gz: 4, rot: 0 };
  const bed = { uid: 'bed', catalogId: 'essentials_bed_black', gx: 8, gz: 8, rot: 0 };

  it('puts a table lamp on a nightstand and refuses the floor or the bed', () => {
    const items = [nightstand, table, bed];
    const onStand = { uid: 'lamp', catalogId: 'world_light_table_ceramic', gx: 0, gz: 0, rot: 0 };
    const onTable = { uid: 'lamp', catalogId: 'world_light_table_ceramic', gx: 4, gz: 4, rot: 0 };
    const onFloor = { uid: 'lamp', catalogId: 'world_light_table_ceramic', gx: 2, gz: 2, rot: 0 };
    const onBed = { uid: 'lamp', catalogId: 'world_light_table_ceramic', gx: 8, gz: 8, rot: 0 };
    assert.equal(surfacePlacementError(onStand, items, sizeOf), null);
    assert.equal(findSurfaceHost(onStand, items, sizeOf).item.uid, 'stand');
    assert.equal(surfacePlacementError(onTable, items, sizeOf), null);
    assert.match(surfacePlacementError(onFloor, items, sizeOf), /table, desk, nightstand/i);
    assert.match(surfacePlacementError(onBed, items, sizeOf), /table, desk, nightstand/i);
  });

  it('refuses a lamp wider than the surface it overlaps', () => {
    const wide = { uid: 'lamp', catalogId: 'world_light_desk_black', gx: 0, gz: 0, rot: 0 };
    const sizes = { ...SIZES, world_light_desk_black: { size: [2, 1] } };
    assert.match(surfacePlacementError(wide, [nightstand], (id) => sizes[id]), /large enough/i);
    const desk = { uid: 'desk', catalogId: 'essentials_desk', gx: 0, gz: 0, rot: 0 };
    assert.equal(surfacePlacementError(wide, [desk], (id) => sizes[id]), null);
  });

  it('does not ask a floor lamp or a wall sconce for a table', () => {
    const floor = { catalogId: 'world_light_floor_shade', gx: 1, gz: 1, rot: 0 };
    assert.equal(surfacePlacementError(floor, [], sizeOf), null);
    assert.equal(fixtureRole('wall_sconce'), 'wall');
    assert.equal(fixtureRole('pendant_dome'), 'ceiling');
    assert.equal(fixtureRole('string_lights'), 'wall');
    assert.equal(isLightFixture('essentials_bed_black'), false);
  });
});

describe('fixture state', () => {
  it('keeps brightness and color and drops anything else', () => {
    assert.deepEqual(fixtureFields({ brightness: 2, colorTemp: 'cool', mediaUrl: 'nope' }), {
      brightness: 1,
      colorTemp: 'cool',
    });
    assert.deepEqual(fixtureFields({ brightness: 0, colorTemp: 'hot' }), { brightness: 0.15 });
  });

  it('keeps the nearest lights inside the phone budget', () => {
    const budget = lightBudget('low');
    assert.equal(budget.dynamicLights, 2);
    assert.equal(budget.shadowCasters, 0);
    assert.equal(budget.mirrors, 0);
    const picked = selectActiveLights(
      [
        { id: 'far', distance: 9 },
        { id: 'near', distance: 1 },
        { id: 'window', distance: 4, importance: 2 },
      ],
      budget.dynamicLights
    );
    assert.deepEqual(picked.active, ['window', 'near']);
    assert.deepEqual(picked.emissiveOnly, ['far']);
    assert.equal(lightBudget('high').mirrors, 2);
  });

  it('tags a lamp with its zone and room so suites do not share a switch', () => {
    const suite = lightZoneId('room', '402');
    const bath = lightZoneId('room', '402', 'bath');
    const other = lightZoneId('room', '510');
    assert.equal(suite, 'city/hotel/suite#402');
    assert.equal(bath, 'city/hotel/suite/bath#402');
    assert.equal(lightZoneVisible(suite, bath), false);
    assert.equal(lightZoneVisible(bath, bath), true);
    assert.equal(lightZoneVisible(suite, other), true);
    assert.equal(fixtureApplies(suite, suite), true);
    assert.equal(fixtureApplies(suite, other), false);
    const message = sanitizeFixtureMessage({
      zoneId: suite,
      uid: 'g-lamp-l',
      active: false,
      brightness: 0.4,
      colorTemp: 'neutral',
      extra: true,
    });
    assert.equal(message.active, false);
    assert.equal(message.colorTemp, 'neutral');
    assert.equal('extra' in message, false);
  });
});
