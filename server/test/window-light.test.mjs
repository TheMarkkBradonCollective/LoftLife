import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MINIMUM_INTERIOR_AMBIENT,
  SUITE_WINDOWS,
  openingContribution,
  phaseFromMood,
  windowLight,
} from '../../shared/window-light.mjs';

describe('window light follows the day outside the glass', () => {
  it('keeps the same minimum ambient at noon and at midnight', () => {
    const noon = windowLight(0.5);
    const midnight = windowLight(0);
    const morning = windowLight('morning');
    const golden = windowLight('golden');
    const night = windowLight('night');
    for (const sample of [noon, midnight, morning, golden, night]) {
      assert.equal(sample.ambient, MINIMUM_INTERIOR_AMBIENT);
    }
    assert.ok(noon.directIntensity > night.directIntensity * 4);
    assert.ok(morning.isDay);
    assert.ok(golden.isGolden);
    assert.ok(night.isNight);
  });

  it('is warm at golden hour and cool in moonlight', () => {
    const day = windowLight('morning');
    const golden = windowLight('golden');
    const night = windowLight('night');
    const redness = (color) => color[0] - color[2];
    assert.ok(redness(golden.directColor) > redness(day.directColor));
    assert.ok(night.directColor[2] > night.directColor[0]);
    assert.equal(phaseFromMood('evening'), phaseFromMood('golden'));
  });

  it('puts daylight through a window that faces the sun and not through a blank wall', () => {
    const golden = windowLight('golden');
    const west = SUITE_WINDOWS.find((opening) => opening.id === 'west');
    const south = SUITE_WINDOWS.find((opening) => opening.id === 'south');
    const facing = openingContribution(golden, west);
    const glancing = openingContribution(golden, south);
    const wall = openingContribution(golden, { width: 0, height: 2, inward: { x: 1, y: 0, z: 0 } });
    assert.ok(facing.shaft > glancing.shaft);
    assert.equal(wall.shaft, 0);
    assert.equal(wall.skyFill, 0);
    const night = windowLight('night');
    const moon = openingContribution(night, west);
    assert.ok(moon.shaft > 0);
    assert.ok(moon.shaft < facing.shaft);
  });

  it('still gives a shaded window some sky, and none to a room with no glass', () => {
    const noon = windowLight(0.5);
    const shaded = openingContribution(noon, {
      width: 2,
      height: 1.5,
      inward: { x: -1, y: 0, z: 0 },
    });
    assert.equal(shaded.shaft, 0);
    assert.ok(shaded.skyFill > 0);
    const closed = openingContribution(noon, { width: 0, height: 0, inward: { x: 1, y: 0, z: 0 } });
    assert.equal(closed.skyFill, 0);
  });
});
