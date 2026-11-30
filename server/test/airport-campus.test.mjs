import assert from 'node:assert/strict';
import test from 'node:test';
import { airportCampusBlocks, airportTerminalStop, buildAirportCampus } from '../../shared/airport-campus.mjs';

function lines(count, step) {
  return Array.from({ length: count }, (_, i) => i * step);
}

const uLines = lines(26, 42);
const zLines = lines(30, 36);
const uHalf = uLines.map((_, i) => (i === 12 ? 14.4 : i % 4 === 0 ? 7 : 5.6));
const zHalf = zLines.map((_, j) => (j % 5 === 0 ? 7 : j % 4 === 2 ? 4.6 : 5.6));
const campus = buildAirportCampus(uLines, zLines, uHalf, zHalf);

test('the airfield spans the lettered avenues south of the last street', () => {
  const southCurb = zLines[29] + zHalf[29];
  assert.ok(campus.z0 > southCurb, 'the fence starts past 30th Street');
  assert.ok(campus.u0 <= uLines[0] - uHalf[0], 'the fence reaches past A Street');
  assert.ok(campus.u1 >= uLines[25] + uHalf[25], 'the fence reaches past Z Street');
  assert.ok(campus.runway.u1 - campus.runway.u0 >= 900, 'the runway runs the length of the streets');
  assert.equal(campus.doorZ, campus.terminal.z0);
  assert.ok(campus.doorU > campus.terminal.u0 && campus.doorU < campus.terminal.u1);
  assert.ok(campus.arrival.z < campus.door.z, 'the drop-off is on the city side of the doors');
});

test('the fence, gate and terminal door agree about where you can walk', () => {
  assert.equal(airportCampusBlocks(campus, campus.u0 + 0.2, campus.z0 + 40), true);
  assert.equal(airportCampusBlocks(campus, campus.accessU, campus.z0 + 0.4), false);
  assert.equal(airportCampusBlocks(campus, campus.doorU, campus.doorZ - 0.4), false);
  assert.equal(airportCampusBlocks(campus, campus.doorU, campus.terminal.z0 + 8), true);
  assert.ok(campus.tower.u1 < campus.u1 - 2, 'the tower stays inside the fence');
  assert.ok(campus.terminal.u0 > campus.u0 + 2, 'the terminal stays inside the fence');
  assert.equal(airportCampusBlocks(campus, campus.tower.u0 + 2, campus.tower.z0 + 2), true);
});

test('the express stop boards on the access-road sidewalk', () => {
  const stop = airportTerminalStop(campus);
  const boardU = stop.x - 0.42 * stop.z;
  const fromCurb = Math.abs(boardU - campus.accessU) - campus.roadHalf;
  assert.ok(fromCurb >= 0.6 && fromCurb <= 3.2);
  assert.ok(stop.z > campus.z0 && stop.z < campus.terminal.z0);
  assert.equal(stop.id, 'air-terminal');
});
