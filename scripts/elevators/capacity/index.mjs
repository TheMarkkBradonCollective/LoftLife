/**
 * Elevator capacity — one passenger registry per car.
 *
 * There is no second player list. A passenger entry is a projection of the
 * player's connection on the gateway: `userId` is unique inside a car, so two
 * devices signed into one account are one passenger, not two. Boarding is
 * refused above the configured capacity, and the refusal leaves the player
 * outside the doors with the car still in service.
 */

import { CAPACITY_LIMITS, clampCapacity, touch } from '../core/index.mjs';

export const BOARD_CODES = Object.freeze({
  unknown: 'elevator_unknown',
  absent: 'elevator_absent',
  full: 'elevator_full',
  inside: 'already_inside',
  outside: 'not_inside',
  mode: 'mode_blocked',
});

/** @param {any} car */
export function occupantCount(car) {
  return new Set((car?.passengers ?? []).map((passenger) => String(passenger.userId))).size;
}

/** @param {any} car @param {string} userId */
export function passengerOf(car, userId) {
  const key = String(userId ?? '');
  return (car?.passengers ?? []).find((passenger) => passenger.userId === key) ?? null;
}

/** @param {any} car */
export function isFull(car) {
  return occupantCount(car) >= Number(car?.capacity ?? CAPACITY_LIMITS.default);
}

/** @param {any} car @param {string|null} userId */
export function canBoard(car, userId) {
  if (!car) return { ok: false, code: BOARD_CODES.unknown };
  const key = String(userId ?? '').trim();
  if (!key) return { ok: false, code: 'bad_passenger' };
  if (car.mode === 'maintenance') return { ok: false, code: BOARD_CODES.mode };
  if (car.door !== 'open' || car.travel) return { ok: false, code: BOARD_CODES.absent };
  if (passengerOf(car, key)) return { ok: false, code: BOARD_CODES.inside };
  if (isFull(car)) return { ok: false, code: BOARD_CODES.full };
  return { ok: true };
}

/**
 * Add a passenger. The caller has already checked the car is at the player's
 * floor with the doors open; this function owns the capacity and duplicate
 * rules.
 *
 * @param {any} car @param {string} userId @param {number} at
 * @param {{ name?: string, destination?: number|null }} [details]
 */
export function board(car, userId, at = 0, details = {}) {
  const allowed = canBoard(car, userId);
  if (!allowed.ok) return allowed;
  const key = String(userId).trim();
  car.passengers.push({
    userId: key,
    name: String(details.name ?? key),
    destination: Number.isInteger(details.destination) ? Number(details.destination) : null,
    arrived: false,
    since: at,
  });
  touch(car, at);
  return { ok: true, occupancy: occupantCount(car), capacity: car.capacity };
}

/**
 * Remove a passenger. Returns the floor the player steps out onto, so the
 * caller can build the exit spawn from the same door.
 * @param {any} car @param {string} userId @param {number} at
 */
export function alight(car, userId, at = 0) {
  if (!car) return { ok: false, code: BOARD_CODES.unknown };
  const key = String(userId ?? '').trim();
  const index = (car.passengers ?? []).findIndex((passenger) => passenger.userId === key);
  if (index < 0) return { ok: false, code: BOARD_CODES.outside };
  if (car.door !== 'open') return { ok: false, code: BOARD_CODES.absent };
  const [passenger] = car.passengers.splice(index, 1);
  touch(car, at);
  return {
    ok: true,
    floor: car.floor,
    destination: passenger.destination ?? null,
    occupancy: occupantCount(car),
  };
}

/**
 * Record a passenger's chosen floor. The destination is what lets the car
 * announce "this is your floor" and what the exit spawn uses afterwards.
 * @param {any} car @param {string} userId @param {number} floor
 */
export function setDestination(car, userId, floor) {
  const passenger = passengerOf(car, userId);
  if (!passenger) return { ok: false, code: BOARD_CODES.outside };
  passenger.destination = Number(floor);
  passenger.arrived = false;
  return { ok: true };
}

/** @param {any} car @param {number} capacity */
export function setCapacity(car, capacity) {
  if (!car) return { ok: false, code: BOARD_CODES.unknown };
  const next = clampCapacity(capacity);
  if (next < occupantCount(car)) return { ok: false, code: 'capacity_below_occupancy' };
  car.capacity = next;
  return { ok: true, capacity: next };
}
