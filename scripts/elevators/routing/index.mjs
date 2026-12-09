/**
 * Elevator routing — one shared stop queue per car, plus bank dispatch.
 *
 * The control is directional collective: the car keeps its direction while
 * there is any request ahead of it, serves the nearest one, and reverses only
 * when nothing remains in front. Car calls (pressed inside) and hall calls
 * (pressed on a landing) go into the same queue, which is why every passenger
 * sees the same stop order.
 *
 * Requests are data on the car, not timers on a client. `assignHallCall` picks
 * one car from a bank so two cars do not answer the same landing; the chosen
 * car owns the call until it opens its doors there.
 */

import { levelFor, levelLabelOf } from '../core/index.mjs';
import { occupantCount } from '../capacity/index.mjs';

/** @param {any} car @param {number} floor */
function servir(car, floor) {
  return Boolean(levelFor(car.levels ?? [], floor));
}

/** @param {any} car @param {number} floor @param {number} at */
export function addCarCall(car, floor, at = 0) {
  if (!car) return { ok: false, code: 'elevator_unknown' };
  if (!servir(car, floor)) return { ok: false, code: 'not_served' };
  const number = Number(floor);
  if (car.carCalls.includes(number)) return { ok: false, code: 'already_requested' };
  car.carCalls.push(number);
  car.carCalls.sort((a, b) => a - b);
  car.updatedAt = at;
  return { ok: true, floor: number };
}

/**
 * @param {any} car @param {number} floor
 * @param {'up'|'down'} direction @param {number} at
 */
export function addHallCall(car, floor, direction, at = 0) {
  if (!car) return { ok: false, code: 'elevator_unknown' };
  if (!servir(car, floor)) return { ok: false, code: 'not_served' };
  if (direction !== 'up' && direction !== 'down') return { ok: false, code: 'bad_direction' };
  const number = Number(floor);
  const existing = car.hallCalls.find(
    (call) => call.floor === number && call.direction === direction
  );
  if (existing) return { ok: false, code: 'already_requested', call: existing };
  const call = { floor: number, direction, at };
  car.hallCalls.push(call);
  car.updatedAt = at;
  return { ok: true, call };
}

/** @param {any} car */
export function requestedFloors(car) {
  const floors = new Set();
  for (const floor of car?.carCalls ?? []) floors.add(Number(floor));
  for (const call of car?.hallCalls ?? []) floors.add(Number(call.floor));
  return [...floors].sort((a, b) => a - b);
}

/**
 * Remove every call at a floor. Used when the doors open there: the landing's
 * call has been answered, and the car call has arrived.
 * @param {any} car @param {number} floor
 */
export function clearCallsAt(car, floor) {
  const number = Number(floor);
  const before = requestedFloors(car).length;
  car.carCalls = car.carCalls.filter((entry) => entry !== number);
  car.hallCalls = car.hallCalls.filter((call) => call.floor !== number);
  return before !== requestedFloors(car).length;
}

/**
 * The next floor this car should serve, or null when it is free.
 * Current floor is excluded: if a call exists there it is served by opening the
 * doors, not by travelling to it.
 * @param {any} car
 */
export function pickNextFloor(car) {
  if (!car) return null;
  const floors = requestedFloors(car).filter((floor) => floor !== car.floor);
  if (floors.length === 0) return null;
  const above = floors.filter((floor) => floor > car.floor);
  const below = floors.filter((floor) => floor < car.floor);
  if (car.direction === 'up') {
    if (above.length) return Math.min(...above);
    return Math.max(...below);
  }
  if (car.direction === 'down') {
    if (below.length) return Math.max(...below);
    return Math.min(...above);
  }
  // Idle: nearest landing. A tie prefers the lower floor so the result is stable.
  let best = floors[0];
  for (const floor of floors) {
    const distance = Math.abs(floor - car.floor);
    const bestDistance = Math.abs(best - car.floor);
    if (distance < bestDistance || (distance === bestDistance && floor < best)) best = floor;
  }
  return best;
}

/**
 * The order the car will stop at, for the inside panel and the directory.
 * @param {any} car
 * @returns {number[]}
 */
export function serviceOrder(car) {
  if (!car) return [];
  const pending = requestedFloors(car).filter((floor) => floor !== car.floor);
  let floor = car.floor;
  let direction = car.direction;
  const order = [];
  while (pending.length) {
    const above = pending.filter((entry) => entry > floor);
    const below = pending.filter((entry) => entry < floor);
    let next = null;
    if (direction === 'up') {
      next = above.length ? Math.min(...above) : below.length ? Math.max(...below) : null;
    } else if (direction === 'down') {
      next = below.length ? Math.max(...below) : above.length ? Math.min(...above) : null;
    } else {
      next = pending.reduce((best, entry) =>
        Math.abs(entry - floor) < Math.abs(best - floor) ? entry : best
      );
    }
    if (next === null) break;
    order.push(next);
    pending.splice(pending.indexOf(next), 1);
    if (next > floor) direction = 'up';
    else if (next < floor) direction = 'down';
    floor = next;
  }
  return order;
}

/**
 * Choose the car that should answer a landing call.
 *
 * A car already at the landing wins. Otherwise an idle car beats a moving one,
 * a car already travelling towards the landing beats one travelling away, and
 * the nearest such car wins. A full car never takes a new call.
 *
 * @param {any[]} cars
 * @param {{ floor: number, direction: 'up'|'down', bankId?: string }} request
 * @returns {{ car: any, score: number } | null}
 */
export function assignHallCall(cars, request) {
  const floor = Number(request?.floor);
  const direction = request?.direction === 'down' ? 'down' : 'up';
  let best = null;
  for (const car of cars ?? []) {
    if (!car) continue;
    if (request?.bankId && car.bankId !== request.bankId) continue;
    if (!servir(car, floor)) continue;
    if (car.mode === 'maintenance') continue;
    if (occupantCount(car) >= car.capacity) continue;
    // Distance in landings, not in metres: dispatch only needs an ordering.
    const distance = Math.abs(Number(car.floor) - floor);
    let score = distance;
    if (car.floor === floor && !car.travel) score = -1;
    else if (car.direction === 'idle') score += 1;
    else {
      const towards = direction === 'up' ? floor > car.floor : floor < car.floor;
      score += towards && car.direction === direction ? 0 : 6;
    }
    if (!best || score < best.score) best = { car, score };
  }
  return best;
}

/** Human-readable destination list for logs and docs. */
export function describeStops(car) {
  return serviceOrder(car).map((floor) => levelLabelOf(car, floor));
}
