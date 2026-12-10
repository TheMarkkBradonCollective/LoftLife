/**
 * Elevator acceptance tests.
 *
 * These are behavioural tests against the module's own public API: call, wait,
 * ride, board, capacity, exit and the shared snapshot. They do not need a
 * browser, a server or a database. `npm run check:elevators` runs this folder.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CAPACITY_LIMITS,
  createCar,
  displayFloor,
  normalizeLevels,
} from '../core/index.mjs';
import { DOOR_TIMING, advanceDoors, beginClosing, beginOpening } from '../doors/index.mjs';
import { distanceAt, startTravel, travelDuration } from '../movement/index.mjs';
import { addCarCall, addHallCall, assignHallCall, pickNextFloor, serviceOrder } from '../routing/index.mjs';
import { createElevatorSystem } from '../multiplayer/index.mjs';
import { callPanelView, pressCall, bankPanelView } from '../call-panels/index.mjs';
import { floorPanelView, indicatorView, pressDoorButton, pressFloorButton } from '../floor-panels/index.mjs';
import { ELEVATOR_BRAND, accessibilityLabel, hardwareSpec, paletteIsValid } from '../interface/index.mjs';
import {
  createMeridianElevators,
  validateMeridianElevators,
} from '../shells/meridian.mjs';
import { elevatorShellId, parseElevatorShellId, spawnPointsForUnit } from '../shells/index.mjs';
import { hasShell, shellById } from '../../../shared/meridian-shells.mjs';

const LEVELS = [
  { number: 0, label: 'LL', name: 'Lower Level', elevation: 0 },
  { number: 1, label: 'L1', name: 'Lobby', elevation: 5 },
  { number: 2, label: 'L2', name: 'Entertainment', elevation: 14.6 },
  { number: 3, label: 'L3', name: 'Residences', elevation: 21.8 },
];

/** A car with a fast, deterministic profile for tests. */
function testCar(overrides = {}) {
  return createCar({
    id: 'test-car-1',
    bankId: 'bank-a',
    name: 'Test Lift 1',
    unit: 1,
    levels: LEVELS,
    capacity: 3,
    floor: 0,
    ...overrides,
  });
}

function testSystem(car = testCar()) {
  car.insideSpawn = { x: 0, z: 0, yaw: 0 };
  car.spawns = Object.fromEntries(LEVELS.map((level) => [level.number, { x: level.number, z: 2, yaw: 0 }]));
  let clock = 1000;
  const system = createElevatorSystem({
    cars: [car],
    now: () => (clock += 1),
    doorTiming: { openMs: 100, closeMs: 100, dwellMs: 300 },
    travelTiming: { maxSpeed: 20, acceleration: 20 },
  });
  // The system owns a clone; tests must assert on the live car, not the fixture.
  return { system, car: system.car(car.id) };
}

/** Run the system until `predicate` holds or the budget runs out. */
function runUntil(system, predicate, budgetMs = 60_000, tick = 50) {
  let elapsed = 0;
  while (elapsed < budgetMs) {
    system.step(tick);
    elapsed += tick;
    if (predicate()) return elapsed;
  }
  throw new Error('the elevator did not reach the expected state');
}

/* ───────────────────────────── core and movement ───────────────────────────── */

test('core: level lists are validated, sorted and reject duplicates', () => {
  const levels = normalizeLevels([...LEVELS].reverse());
  assert.deepEqual(levels.map((level) => level.number), [0, 1, 2, 3]);
  assert.equal(levels[0].elevation, 0);
  assert.throws(() => normalizeLevels([LEVELS[0], { ...LEVELS[0] }]), /duplicate/i);
  assert.throws(() => normalizeLevels([{ number: 1, elevation: 5 }]), /two served levels/i);
});

test('core: capacity is clamped into the supported range', () => {
  const wide = createCar({
    id: 'wide',
    bankId: 'bank-a',
    name: 'Wide',
    unit: 1,
    levels: LEVELS,
    capacity: 900,
  });
  assert.equal(wide.capacity, CAPACITY_LIMITS.max);
  const tiny = createCar({
    id: 'tiny',
    bankId: 'bank-a',
    name: 'Tiny',
    unit: 1,
    levels: LEVELS,
    capacity: 0,
  });
  assert.equal(tiny.capacity, CAPACITY_LIMITS.min);
});

test('movement: a longer trip takes longer, and the floor indicator changes in transit', () => {
  const short = travelDuration(3);
  const long = travelDuration(30);
  assert.ok(long > short, 'a longer trip must take longer');
  assert.ok(short >= 900, 'a one-storey hop keeps a readable minimum');

  const car = testCar();
  const started = startTravel(car, 3, 0, { maxSpeed: 20, acceleration: 20 });
  assert.equal(started.ok, true);
  assert.equal(car.travel.toFloor, 3);
  assert.equal(displayFloor(car), 0, 'the indicator starts on the departure floor');

  // Four-fifths of the way up, the indicator has passed L2 but not reached L3.
  car.travel.elapsed = car.travel.duration * 0.8;
  car.elevation = car.travel.fromElevation + car.travel.distance * 0.8;
  assert.equal(displayFloor(car), 2);
  // distanceAt is monotonic and lands exactly on the destination.
  const duration = travelDuration(10) / 1000;
  assert.equal(distanceAt(10, 0, duration), 0);
  assert.ok(Math.abs(distanceAt(10, duration, duration) - 10) < 1e-9);
  assert.ok(distanceAt(10, duration / 2, duration) > 0);
});

test('movement: the car cannot depart with the doors open', () => {
  const car = testCar();
  beginOpening(car, 0);
  car.door = 'open';
  car.doorTimer = 500;
  const refused = startTravel(car, 2, 0);
  assert.equal(refused.ok, false);
  assert.equal(refused.code, 'doors_open');
});

test('doors: phases advance through opening, dwell and closing', () => {
  const car = testCar();
  const opening = beginOpening(car, 0);
  assert.equal(opening.ok, true);
  assert.equal(car.door, 'opening');
  let events = [];
  events.push(...advanceDoors(car, DOOR_TIMING.openMs, {}).events);
  assert.equal(car.door, 'open');
  assert.ok(events.some((event) => event.type === 'doors_open'));
  events = advanceDoors(car, DOOR_TIMING.dwellMs, {}).events;
  assert.equal(car.door, 'closing');
  events.push(...advanceDoors(car, DOOR_TIMING.closeMs, {}).events);
  assert.equal(car.door, 'closed');
  assert.ok(events.some((event) => event.type === 'doors_closed'));
  assert.equal(beginClosing(car, 0).ok, false, 'closed doors cannot close again');
});

test('doors: a large tick crosses several phases without losing an event', () => {
  const car = testCar();
  beginOpening(car, 0);
  const events = advanceDoors(car, 20_000, {}).events;
  assert.equal(car.door, 'closed');
  const types = events.map((event) => event.type);
  assert.deepEqual(types, ['doors_open', 'doors_closing', 'doors_closed']);
});

/* ───────────────────────────── routing ───────────────────────────── */

test('routing: the car keeps direction, serves the nearest stop, then reverses', () => {
  const car = testCar({ floor: 1 });
  car.direction = 'up';
  addCarCall(car, 3);
  addHallCall(car, 0, 'down');
  assert.equal(pickNextFloor(car), 3, 'up first, nearest in the current direction');
  car.floor = 3;
  car.direction = 'up';
  assert.equal(pickNextFloor(car), 0, 'then reverse for the remaining call');
  assert.equal(pickNextFloor(testCar({ floor: 1 })), null, 'an idle car with no call travels nowhere');
});

test('routing: the service order is shared and stable', () => {
  const car = testCar({ floor: 0 });
  addCarCall(car, 3);
  addCarCall(car, 1);
  addHallCall(car, 2, 'up');
  assert.deepEqual(serviceOrder(car), [1, 2, 3]);
});

test('routing: one bank call is answered by exactly one car', () => {
  const a = testCar({ id: 'a', floor: 0 });
  const b = testCar({ id: 'b', floor: 2 });
  const chosen = assignHallCall([a, b], { floor: 2, direction: 'down' });
  assert.equal(chosen.car.id, 'b', 'the car already at the landing wins');
  const far = assignHallCall([a, b], { floor: 1, direction: 'up' });
  assert.equal(far.car.id, 'a', 'the nearer idle car takes a new call');
});

test('routing: a full car never takes a new landing call', () => {
  const full = testCar({ capacity: 1 });
  full.passengers = [{ userId: 'p1', destination: 1, arrived: false }];
  const spare = testCar({ id: 'spare', floor: 0, capacity: 2 });
  const chosen = assignHallCall([full, spare], { floor: 1, direction: 'up' });
  assert.equal(chosen.car.id, 'spare');
});

/* ───────────────────────────── panels ───────────────────────────── */

test('call panel: up and down only, with no destination choice', () => {
  const { system, car } = testSystem();
  const view = callPanelView(system, { elevatorId: car.id, floor: 1 });
  assert.equal(view.buttons.length, 2);
  assert.deepEqual(view.buttons.map((button) => button.action), ['up', 'down']);
  assert.equal(view.destinations, null);
  assert.ok(view.autoCloseMs > 0, 'the panel is transient');
  assert.equal(view.buttons[1].enabled, true, 'a floor below makes Down usable');
  assert.equal(view.buttons[0].enabled, true, 'a floor above makes Up usable');
});

test('call panel: a press adds exactly one hall call in that direction', () => {
  const { system, car } = testSystem();
  const result = pressCall(system, { elevatorId: car.id, floor: 1, direction: 'up' });
  assert.equal(result.ok, true);
  assert.equal(car.hallCalls.length, 1);
  assert.equal(car.hallCalls[0].floor, 1);
  assert.equal(car.hallCalls[0].direction, 'up');
  assert.equal(pressCall(system, { elevatorId: car.id, floor: 1, direction: 'sideways' }).ok, false);
});

test('inside panel: destination buttons light for the shared queue and hide outside', () => {
  const { system, car } = testSystem();
  const outside = floorPanelView(system, { elevatorId: car.id, userId: 'p1' });
  assert.equal(outside.inside, false);
  assert.ok(outside.floors.every((floor) => !floor.enabled));

  car.door = 'open';
  car.doorTimer = 500;
  system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  pressFloorButton(system, { elevatorId: car.id, userId: 'p1', floor: 3 });
  const inside = floorPanelView(system, { elevatorId: car.id, userId: 'p1' });
  assert.equal(inside.inside, true);
  assert.equal(inside.floors.find((floor) => floor.number === 3).illuminated, true);
  assert.equal(inside.doorControls.length, 2);
  assert.deepEqual(inside.indicators.floorLabel, 'LL');

  // The indicator is the same data for everyone.
  assert.equal(indicatorView(system, { elevatorId: car.id }).floorLabel, 'LL');
});

/* ───────────────────────────── full ride ───────────────────────────── */

test('ride: call, wait, board, select, travel, arrive and exit through the same door', () => {
  const { system, car } = testSystem();
  const called = pressCall(system, { elevatorId: car.id, floor: 1, direction: 'up' });
  assert.equal(called.ok, true);

  // The car travels from B1 to L1 and opens.
  runUntil(system, () => car.floor === 1 && car.door === 'open');
  assert.equal(car.direction, 'idle');

  const entered = system.enter({ elevatorId: car.id, userId: 'p1', floor: 1 });
  assert.equal(entered.ok, true, JSON.stringify(entered));
  assert.deepEqual(entered.spawn, car.insideSpawn);
  assert.equal(system.snapshot(car).occupancy, 1);

  const pressed = system.pressFloor({ elevatorId: car.id, floor: 3, userId: 'p1' });
  assert.equal(pressed.ok, true);
  assert.equal(car.carCalls.includes(3), true);

  // Doors close before movement; the car travels and stops at L3.
  runUntil(system, () => car.floor === 3 && car.door === 'open', 120_000);
  const view = system.view({ elevatorId: car.id, userId: 'p1', floor: 3 });
  assert.equal(view.myFloorArrived, true);
  assert.equal(view.canExit, true);
  assert.equal(car.travel, null, 'the car is not still travelling when the doors open');

  const exited = system.exit({ elevatorId: car.id, userId: 'p1' });
  assert.equal(exited.ok, true);
  assert.equal(exited.floor, 3);
  assert.deepEqual(exited.spawn, car.spawns[3], 'exit spawn is just outside the same doors');
  assert.equal(system.snapshot(car).occupancy, 0);
});

test('ride: two passengers select different floors and the car serves both', () => {
  const { system, car } = testSystem();
  car.door = 'open';
  car.doorTimer = 100;
  system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  system.enter({ elevatorId: car.id, userId: 'p2', floor: 0 });
  assert.equal(system.snapshot(car).occupancy, 2);

  system.pressFloor({ elevatorId: car.id, floor: 3, userId: 'p1' });
  system.pressFloor({ elevatorId: car.id, floor: 1, userId: 'p2' });
  assert.deepEqual(serviceOrder(car), [1, 3]);

  // The lower requested floor is served first, then the higher one.
  runUntil(system, () => car.floor === 1 && car.door === 'open');
  assert.equal(car.floor, 1);
  runUntil(system, () => car.floor === 3 && car.door === 'open', 120_000);
  const snapshot = system.snapshot(car);
  assert.equal(snapshot.floor, 3);
  assert.equal(snapshot.passengers.find((passenger) => passenger.userId === 'p2').arrived, false);
});

test('ride: the doors open automatically and calls clear on arrival', () => {
  const { system, car } = testSystem();
  pressCall(system, { elevatorId: car.id, floor: 1, direction: 'up' });
  runUntil(system, () => car.floor === 1 && car.door === 'open');
  assert.deepEqual(car.hallCalls, [], 'the answered landing call is cleared');
});

/* ───────────────────────────── refusals ───────────────────────────── */

test('capacity: boarding stops at the configured limit', () => {
  const { system, car } = testSystem();
  car.door = 'open';
  car.doorTimer = 100;
  for (const userId of ['p1', 'p2', 'p3']) {
    assert.equal(system.enter({ elevatorId: car.id, userId, floor: 0 }).ok, true);
  }
  const refused = system.enter({ elevatorId: car.id, userId: 'p4', floor: 0 });
  assert.equal(refused.ok, false);
  assert.equal(refused.code, 'elevator_full');
  assert.equal(system.snapshot(car).occupancy, 3);
});

test('capacity: a duplicate account is one passenger, not two', () => {
  const { system, car } = testSystem();
  car.door = 'open';
  car.doorTimer = 100;
  assert.equal(system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 }).ok, true);
  const again = system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  assert.equal(again.ok, false);
  assert.equal(again.code, 'already_inside');
  assert.equal(system.snapshot(car).occupancy, 1);
});

test('refusal: an absent or closed lift cannot be entered', () => {
  const { system, car } = testSystem();
  const wrongFloor = system.canEnterShell({ elevatorId: car.id, floor: 2, userId: 'p1' });
  assert.equal(wrongFloor.ok, false);
  assert.equal(wrongFloor.code, 'elevator_absent');

  const closed = system.canEnterShell({ elevatorId: car.id, floor: 0, userId: 'p1' });
  assert.equal(closed.ok, false);
  assert.equal(closed.code, 'doors_closed');
});

test('refusal: an outside player cannot press a destination', () => {
  const { system, car } = testSystem();
  const result = system.pressFloor({ elevatorId: car.id, floor: 3, userId: 'p1' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'not_inside');
  assert.deepEqual(car.carCalls, []);
});

test('refusal: an unserved floor is not a destination', () => {
  const { system, car } = testSystem();
  car.door = 'open';
  car.doorTimer = 100;
  system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  const result = system.pressFloor({ elevatorId: car.id, floor: 7, userId: 'p1' });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'not_served');
});

/* ───────────────────────────── shared state ───────────────────────────── */

test('multiplayer: every passenger sees the same floor, door and queue', () => {
  const { system, car } = testSystem();
  car.door = 'open';
  car.doorTimer = 100;
  system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  system.enter({ elevatorId: car.id, userId: 'p2', floor: 0 });
  system.pressFloor({ elevatorId: car.id, floor: 2, userId: 'p1' });
  const a = system.view({ elevatorId: car.id, userId: 'p1' });
  const b = system.view({ elevatorId: car.id, userId: 'p2' });
  assert.equal(a.floor, b.floor);
  assert.equal(a.door, b.door);
  assert.deepEqual(a.queue, b.queue);
  assert.deepEqual(a.passengers.map((p) => p.userId), ['p1', 'p2']);
  assert.equal(a.capacity, b.capacity);
});

test('multiplayer: the shell stays active while operating and returns to idle', () => {
  const { system, car } = testSystem();
  assert.equal(system.snapshot(car).active, false);
  pressCall(system, { elevatorId: car.id, floor: 2, direction: 'up' });
  assert.equal(system.snapshot(car).active, true);
  assert.equal(system.snapshot(car).availability !== 'idle', true);
  runUntil(system, () => car.floor === 2 && car.door === 'open', 120_000);
  runUntil(system, () => car.door === 'closed', 120_000);
  assert.equal(system.snapshot(car).active, false);
});

test('multiplayer: a refused transition keeps the player outside and the car intact', () => {
  const { system, car } = testSystem();
  car.door = 'open';
  car.doorTimer = 100;
  system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  const full = system.enter({ elevatorId: car.id, userId: 'p2', floor: 0 });
  assert.equal(full.ok, true);
  assert.equal(system.enter({ elevatorId: car.id, userId: 'p3', floor: 0 }).ok, true);
  const refused = system.enter({ elevatorId: car.id, userId: 'p4', floor: 0 });
  assert.equal(refused.ok, false);
  assert.equal(system.car(car.id).floor, 0, 'a refusal never moves the car');
  assert.equal(system.snapshot(car).occupancy, 3);
});

test('multiplayer: door buttons are inside-only and cannot desync the phase', () => {
  const { system, car } = testSystem();
  assert.equal(system.requestDoor({ elevatorId: car.id, userId: 'p1', action: 'open' }).code, 'not_inside');
  car.door = 'open';
  car.doorTimer = 100;
  system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  pressDoorButton(system, { elevatorId: car.id, userId: 'p1', action: 'close' });
  assert.equal(car.door, 'closing');
  const reopen = pressDoorButton(system, { elevatorId: car.id, userId: 'p1', action: 'open' });
  assert.equal(reopen.ok, true);
  assert.equal(car.door, 'opening');
});

test('multiplayer: a client cannot move the car by pressing while it travels', () => {
  const { system, car } = testSystem();
  car.door = 'open';
  car.doorTimer = 100;
  system.enter({ elevatorId: car.id, userId: 'p1', floor: 0 });
  system.pressFloor({ elevatorId: car.id, floor: 3, userId: 'p1' });
  runUntil(system, () => Boolean(car.travel));
  const floorDuringTravel = car.floor;
  const pressed = system.pressFloor({ elevatorId: car.id, floor: 0, userId: 'p1' });
  assert.equal(pressed.ok, true, 'a request is queued, not executed');
  assert.equal(car.floor, floorDuringTravel, 'the car is still on its way');
  assert.equal(car.door, 'closed', 'doors never open in transit');
});

/* ───────────────────────────── Meridian shells ───────────────────────────── */

test('shells: every Meridian car is one unique networked shell with doors on every level', () => {
  const built = createMeridianElevators();
  assert.equal(built.banks.length, 5, 'two atrium banks, the service lift and Banks A and B');
  assert.equal(built.cars.length, 13, 'two cars per atrium bank, one service car, four per residential bank');
  assert.equal(built.shells.length, built.cars.length);
  assert.equal(new Set(built.shells.map((shell) => shell.id)).size, built.shells.length);
  for (const shell of built.shells) {
    assert.match(shell.id, /^meridian\.lift\.[a-z0-9-]+$/);
    assert.equal(shell.vertical, true);
    assert.equal(shell.role, 'elevator');
    assert.equal(shell.level, null);
    assert.ok(shell.levels.length >= 2);
    assert.ok(shell.exits.length >= 2, `${shell.id} must open onto its levels`);
    assert.ok(shell.capacity >= 1 && shell.capacity <= 24);
    if (hasShell(shell.id)) {
      // The Meridian banks share one registry: a registered car is a vertical
      // shell with ten seats, never a second copy of a room.
      const registered = shellById(shell.id);
      assert.equal(registered.vertical, true, `${shell.id} is vertical in the registry`);
      assert.equal(registered.capacity, 10, `${shell.id} holds ten passengers`);
      assert.equal(registered.access.mode, 'public');
    }
  }
  assert.deepEqual(validateMeridianElevators(built), []);
});

test('shells: the banks serve the levels the master plan says', () => {
  const built = createMeridianElevators();
  const byId = Object.fromEntries(built.banks.map((bank) => [bank.id, bank]));
  // The two atrium banks link the Lower Level, the lobby and L2; the service
  // lift is a staff shuttle between the Lower Level and L2 only.
  assert.deepEqual(byId['lift-atrium-north'].levels, [0, 1, 2]);
  assert.deepEqual(byId['lift-atrium-south'].levels, [0, 1, 2]);
  assert.deepEqual(byId['lift-service'].levels, [0, 2]);
  assert.deepEqual(byId['lift-bank-a'].levels, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(byId['lift-bank-b'].levels, [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(byId['lift-bank-a'].units.length, 4, 'Bank A has four cars');
  assert.equal(byId['lift-bank-b'].units.length, 4, 'Bank B has four cars');
  assert.equal(byId['lift-bank-a'].capacity, 10);
  assert.equal(byId['lift-bank-b'].capacity, 10);
  assert.deepEqual(
    built.levels.map((level) => level.label),
    ['LL', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'L9', 'R']
  );
  assert.equal(built.levels[1].elevation, 5, 'L1 sits above the 5 m basement');
  assert.equal(built.levels[2].elevation, 14.6, 'L2 sits above the 9.6 m lobby');
});

test('shells: the service lift is staff-only and the public banks are not', () => {
  const built = createMeridianElevators();
  const service = built.shells.filter((shell) => shell.spaceId === 'lift-service');
  assert.equal(service.length, 1);
  assert.equal(service[0].access.mode, 'staff');
  assert.equal(service[0].private, true);
  const publicShell = built.shells.find((shell) => shell.spaceId === 'lift-atrium-north');
  assert.equal(publicShell.access.mode, 'public');
  assert.equal(publicShell.private, false);
});

test('shells: the outside spawn is just outside the doors, on every served level', () => {
  const built = createMeridianElevators();
  for (const car of built.cars) {
    const distance = Math.hypot(
      car.spawns[car.floor].x - car.insideSpawn.x,
      car.spawns[car.floor].z - car.insideSpawn.z
    );
    assert.ok(distance > 1.5 && distance < 4, `${car.id} doors must separate the two spawns`);
    for (const level of car.levels) {
      assert.deepEqual(car.spawns[level.number], car.spawns[car.floor], 'the same door on every floor');
    }
  }
});

test('shells: a lift id round-trips and units tile a bank without overlap', () => {
  const id = elevatorShellId('lift-west', 2);
  assert.equal(id, 'meridian.lift.west-2');
  assert.deepEqual(parseElevatorShellId(id), { bankId: 'lift-west', unit: 2 });
  assert.equal(parseElevatorShellId('meridian.l1.arrival-hall'), null);

  const built = createMeridianElevators();
  for (const bank of built.banks) {
    for (let i = 0; i < bank.units.length; i += 1) {
      for (let j = i + 1; j < bank.units.length; j += 1) {
        const a = bank.units[i];
        const b = bank.units[j];
        const overlap = a.x + a.w > b.x + 0.001 && b.x + b.w > a.x + 0.001 && a.z + a.d > b.z + 0.001 && b.z + b.d > a.z + 0.001;
        assert.equal(overlap, false, `${bank.id} units ${i + 1} and ${j + 1} overlap`);
      }
    }
    const total = bank.units.reduce((sum, unit) => sum + unit.w * unit.d, 0);
    assert.ok(Math.abs(total - bank.core.w * bank.core.d) < 0.001, `${bank.id} units must fill the core`);
  }
});

test('shells: spawn points derive from the wall, not from a literal table', () => {
  const unit = { x: 0, z: 0, w: 4, d: 3 };
  const points = spawnPointsForUnit(unit, { x: 0, z: 1 });
  assert.equal(points.outside.z, 4.4, 'the outside point is 1.4 m from the +z wall');
  assert.equal(points.inside.z, 1.95);
  assert.ok(points.outside.x === unit.x + unit.w / 2);
  const side = spawnPointsForUnit(unit, { x: -1, z: 0 });
  assert.equal(side.outside.x, -1.4);
});

test('interface: the hardware is branded, sized and always transient', () => {
  assert.equal(paletteIsValid(), true);
  assert.equal(ELEVATOR_BRAND.name, 'LoftLife');
  const car = testCar();
  const hardware = hardwareSpec(car);
  assert.ok(hardware.inside.controls.some((control) => control.action === 'door-open'));
  assert.equal(hardware.inside.controls.filter((control) => control.action === 'floor').length, LEVELS.length);
  assert.equal(hardware.landing.controls.length, 2, 'up and down only outside');
  assert.ok(hardware.inside.widthMm >= 200, 'the plate is real hardware, not a game button');
  const label = accessibilityLabel({
    floorLabel: 'L3',
    direction: 'up',
    door: 'open',
    occupancy: 2,
    capacity: 8,
  });
  assert.match(label, /Lift at L3/);
  assert.match(label, /2 of 8/);
});

test('interface: a bank panel lists cars but still offers no destination', () => {
  const built = createMeridianElevators();
  const system = createElevatorSystem({ cars: built.cars, now: () => 1 });
  const view = bankPanelView(system, { bankId: 'lift-atrium-north', floor: 1 });
  assert.equal(view.cars.length, 2);
  assert.equal(view.destinations, null);
  assert.deepEqual(view.buttons.map((button) => button.action), ['up', 'down']);
});
