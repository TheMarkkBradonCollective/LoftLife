import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CITY_U_LINES, CITY_Z_LINES, METRO_LINE_Z } from '../../shared/city-street-lines.mjs';
import { halfWidthU, halfWidthZ } from '../../shared/transit-curb.mjs';
import { TRANSIT_LINES, legPoints, scheduledPosition } from '../../shared/transit-lines.mjs';

const SLOPE = 0.42;

function boardU(stop) {
  return stop.x - SLOPE * stop.z;
}

function laneU(stop) {
  return stop.laneX - SLOPE * stop.laneZ;
}

function onCarriageway(u, z) {
  for (let i = 0; i < CITY_U_LINES.length; i += 1) {
    if (Math.abs(u - CITY_U_LINES[i]) <= halfWidthU(i) - 0.35) return true;
  }
  for (let j = 0; j < CITY_Z_LINES.length; j += 1) {
    if (Math.abs(z - CITY_Z_LINES[j]) <= halfWidthZ(j) - 0.35) return true;
  }
  return false;
}

test('boarding pads sit on the sidewalk and vehicles dwell in the lane', () => {
  for (const line of TRANSIT_LINES) {
    for (const stop of line.stops) {
      const u = boardU(stop);
      assert.equal(onCarriageway(u, stop.z), false, `${line.id} ${stop.id} pad is in the road`);
      assert.equal(onCarriageway(laneU(stop), stop.laneZ), true, `${line.id} ${stop.id} lane left the road`);
      const walk = Math.hypot(stop.x - stop.laneX, stop.z - stop.laneZ);
      assert.ok(walk > 1.5 && walk < 8, `${line.id} ${stop.id} pad is ${walk.toFixed(2)} m from the lane`);
      if (line.kind === 'rail') {
        assert.ok(Math.abs(stop.laneZ - METRO_LINE_Z) < 0.05, `${stop.id} left the viaduct`);
        assert.ok(Math.abs(stop.z - METRO_LINE_Z) > halfWidthZ(15), `${stop.id} platform is on the tracks`);
      }
    }
  }
});

test('a scheduled vehicle dwells in the lane, not on the sidewalk', () => {
  for (const line of TRANSIT_LINES) {
    const at = scheduledPosition(line, 0, 0);
    const stop = line.stops[0];
    assert.equal(at.dwelling, true);
    assert.equal(at.x, stop.laneX);
    assert.equal(at.z, stop.laneZ);
    assert.notEqual(at.x, stop.x);
  }
});

test('turns stay on the street grid instead of cutting the block', () => {
  const express = TRANSIT_LINES.find((line) => line.id === 'airport-express');
  assert.ok(express);
  const points = legPoints(express.stops[0], express.stops[1]);
  assert.ok(points.length >= 3, 'a turn inserts a corner');
  for (const point of points) {
    const u = point.x - SLOPE * point.z;
    assert.equal(onCarriageway(u, point.z), true, `corner ${point.x},${point.z} left the road`);
  }
});

const dir = mkdtempSync(join(tmpdir(), 'loftlife-map-label-'));
let layout;
try {
  const out = join(dir, 'layout.mjs');
  execFileSync(
    'npx',
    ['esbuild', 'src/game/cityLayout.ts', '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  layout = await import(out);
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

test('the origin reads as M Street and 15th Street', () => {
  const label = layout.getCityLocationLabel(0, 0);
  assert.match(label, /M St & 15th St/);
});

test('the hotel precinct names the hotel and its forecourt address', () => {
  // The Meridian stands on the S–Z × 26th–30th precinct with its streets
  // retired; anywhere on the site reads as the building at its arrival address.
  const { hotelCenter, loftDoorPos } = layout.CITY_LAYOUT;
  for (const point of [hotelCenter, { x: loftDoorPos.x, z: loftDoorPos.z - 6 }]) {
    const label = layout.getCityLocationLabel(point.x, point.z);
    assert.match(label, /Meridian/);
    assert.match(label, /26th St/);
    assert.match(label, /W St/);
  }
});

test('the minimap shelters use the rideable sidewalk pads', () => {
  const pads = TRANSIT_LINES.filter((line) => line.kind === 'bus').flatMap((line) => line.stops);
  for (const stop of layout.CITY_LAYOUT.busStops) {
    assert.ok(
      pads.some((pad) => pad.x === stop.x && pad.z === stop.z),
      `${stop.streetLabel} is not a rideable stop`
    );
  }
});
