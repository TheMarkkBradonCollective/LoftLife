/**
 * Elevator core — identity, level model, car state.
 *
 * This module owns no timing and no network. It defines what a car *is* so the
 * movement, doors, routing, capacity and multiplayer modules can share one
 * state shape. Nothing in the folder imports a Meridian-only module: a bank is
 * configured with a level list, so the same core serves hotels, apartments,
 * offices, shops and the other LoftLife buildings.
 *
 * A served level is `{ number, label, name, elevation }`, where `elevation` is
 * the floor's height in metres above the building datum. Unequal storey heights
 * are therefore handled by real distance, not by a floor count.
 *
 * State is plain JSON: it round-trips through `JSON.parse(JSON.stringify())`
 * unchanged, so the Node gateway, the Durable Object and the tests can exchange
 * it without a serialiser.
 */

export const ELEVATOR_SCHEMA_VERSION = 1;

export const DIRECTIONS = Object.freeze(['up', 'down', 'idle']);
export const DOOR_PHASES = Object.freeze(['closed', 'opening', 'open', 'closing']);
export const MODES = Object.freeze(['normal', 'service', 'maintenance']);

export const CAPACITY_LIMITS = Object.freeze({ min: 1, max: 24, default: 8 });
export const MAX_UNITS_PER_BANK = 4;

/** @param {unknown} value */
function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Validate and sort a level list. Throws on an unusable list: a car cannot
 * travel a level list with a duplicate or decreasing elevation.
 *
 * @param {Array<{ number: number, elevation: number, label?: string, name?: string }>} input
 * @returns {Array<{ number: number, label: string, name: string, elevation: number }>}
 */
export function normalizeLevels(input) {
  if (!Array.isArray(input) || input.length < 2) {
    throw new Error('an elevator needs at least two served levels');
  }
  const seen = new Set();
  const levels = input.map((entry) => {
    const number = finiteNumber(entry?.number);
    const elevation = finiteNumber(entry?.elevation);
    if (!Number.isInteger(number) || number < 0 || number > 99) {
      throw new Error(`invalid level number: ${String(entry?.number)}`);
    }
    if (elevation === null) throw new Error(`level ${number} has no elevation`);
    if (seen.has(number)) throw new Error(`duplicate level ${number}`);
    seen.add(number);
    return {
      number,
      elevation,
      label: String(entry?.label ?? defaultLevelLabel(number)),
      name: String(entry?.name ?? `Level ${number}`),
    };
  });
  levels.sort((a, b) => a.elevation - b.elevation);
  for (let i = 1; i < levels.length; i += 1) {
    if (levels[i].elevation <= levels[i - 1].elevation) {
      throw new Error('level elevations must increase with level order');
    }
  }
  return levels;
}

/** @param {number} number */
export function defaultLevelLabel(number) {
  return Number(number) === 0 ? 'B1' : `L${number}`;
}

/**
 * @param {Array<{ number: number }>} levels
 * @param {unknown} floor
 * @returns {{ number: number, elevation: number, label: string, name: string } | null}
 */
export function levelFor(levels, floor) {
  const number = Number(floor);
  if (!Number.isInteger(number)) return null;
  return levels.find((level) => level.number === number) ?? null;
}

/** @param {Array<{ number: number }>} levels @param {number} floor */
export function isServed(levels, floor) {
  return Boolean(levelFor(levels, floor));
}

/** Served floors in ascending elevation order. */
export function servoOrder(levels) {
  return levels.map((level) => level.number);
}

/** The next served floor above (or null). */
export function floorAbove(levels, floor) {
  const index = levels.findIndex((level) => level.number === Number(floor));
  if (index < 0 || index + 1 >= levels.length) return null;
  return levels[index + 1];
}

/** The next served floor below (or null). */
export function floorBelow(levels, floor) {
  const index = levels.findIndex((level) => level.number === Number(floor));
  if (index <= 0) return null;
  return levels[index - 1];
}

/**
 * Create one car. The car starts stationary at `floor` with the doors closed,
 * which is the state a real car rests in after a completed trip.
 *
 * @param {{
 *   id: string, bankId: string, name: string, unit: number,
 *   levels: Array<{ number: number, elevation: number, label?: string, name?: string }>,
 *   capacity?: number, floor?: number, mode?: string, shellId?: string, now?: number
 * }} input
 */
export function createCar(input) {
  const levels = normalizeLevels(input?.levels);
  const id = String(input?.id ?? '').trim();
  if (!id) throw new Error('an elevator car needs an id');
  const unit = Number(input?.unit ?? 1);
  if (!Number.isInteger(unit) || unit < 1 || unit > MAX_UNITS_PER_BANK) {
    throw new Error(`invalid car unit: ${String(input?.unit)}`);
  }
  const requestedFloor = Number.isInteger(Number(input?.floor)) ? Number(input.floor) : levels[0].number;
  const start = levelFor(levels, requestedFloor);
  if (!start) throw new Error(`elevator ${id} starts at an unserved floor: ${requestedFloor}`);
  const capacity = clampCapacity(input?.capacity);
  const mode = MODES.includes(String(input?.mode)) ? String(input.mode) : 'normal';
  return {
    schema: ELEVATOR_SCHEMA_VERSION,
    id,
    bankId: String(input?.bankId ?? ''),
    shellId: String(input?.shellId ?? `meridian.lift.${String(input?.bankId ?? 'bank')}-${unit}`),
    name: String(input?.name ?? id),
    unit,
    levels,
    capacity,
    mode,
    floor: start.number,
    elevation: start.elevation,
    direction: 'idle',
    door: 'closed',
    doorTimer: 0,
    travel: null,
    passengers: [],
    carCalls: [],
    hallCalls: [],
    /** Outside-door spawn per served level and the just-inside point. Set by shells/. */
    spawns: {},
    insideSpawn: null,
    revision: 0,
    updatedAt: Number.isFinite(input?.now) ? Number(input.now) : 0,
  };
}

/** @param {unknown} value */
export function clampCapacity(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return CAPACITY_LIMITS.default;
  return Math.min(CAPACITY_LIMITS.max, Math.max(CAPACITY_LIMITS.min, Math.floor(n)));
}

/** Copy a car so an operation can be previewed or queued without mutating live state. */
export function cloneCar(car) {
  return {
    ...car,
    levels: car.levels.map((level) => ({ ...level })),
    passengers: car.passengers.map((passenger) => ({ ...passenger })),
    carCalls: [...car.carCalls],
    hallCalls: car.hallCalls.map((call) => ({ ...call })),
    travel: car.travel ? { ...car.travel } : null,
    spawns: Object.fromEntries(
      Object.entries(car.spawns ?? {}).map(([floor, point]) => [floor, { ...point }])
    ),
    insideSpawn: car.insideSpawn ? { ...car.insideSpawn } : null,
  };
}

/**
 * The floor the indicator shows. While the car moves it is the highest served
 * floor at or below the car's current elevation, so the number changes as the
 * car passes a landing rather than only on arrival.
 *
 * @param {{ floor: number, elevation: number, levels: Array<{ number: number, elevation: number, label: string }>, travel: object|null }} car
 */
export function displayFloor(car) {
  if (!car?.travel) return Number(car?.floor ?? 0);
  let shown = car.levels[0]?.number ?? 0;
  for (const level of car.levels) {
    if (car.elevation + 0.001 >= level.elevation) shown = level.number;
  }
  return shown;
}

/** @param {any} car @param {number} floor */
export function levelLabelOf(car, floor) {
  return levelFor(car?.levels ?? [], floor)?.label ?? String(floor);
}

/** @param {any} car */
export function displayFloorLabel(car) {
  return levelLabelOf(car, displayFloor(car));
}

/**
 * Where the car is between two landings, 0..1. Used by the interface for the
 * shaft indicator; null when stationary.
 * @param {any} car
 */
export function travelProgress(car) {
  if (!car?.travel || !car.travel.duration) return null;
  return Math.min(1, Math.max(0, car.travel.elapsed / car.travel.duration));
}

/** @param {any} car @param {number} at */
export function touch(car, at) {
  car.updatedAt = at;
  car.revision += 1;
  return car;
}
