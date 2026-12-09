/**
 * Elevator doors — one state machine, four phases.
 *
 * Doors are part of the *shell*, not the passenger: every player in the car and
 * every player waiting on the landing sees the same leaf. Only the authority
 * advances a phase; a client may request `open` or `close`, and the request is
 * accepted only when the car is stationary at a landed floor.
 *
 * `closed -> opening -> open -> closing -> closed`
 *
 * While `open`, the dwell timer runs. Starting to close is refused by the
 * authority if a passenger is still boarding; the movement module cannot start
 * until the phase is `closed`, so a car never travels with the doors open.
 */

import { touch } from '../core/index.mjs';

export const DOOR_TIMING = Object.freeze({
  /** Leaf travel time, each way. */
  openMs: 900,
  closeMs: 900,
  /** How long the doors stay fully open without a new request. */
  dwellMs: 4200,
});

/** @param {any} car */
export function isDoorOpen(car) {
  return car?.door === 'open';
}

/** @param {any} car */
export function isDoorMoving(car) {
  return car?.door === 'opening' || car?.door === 'closing';
}

/** A car can open its doors only when it is stopped at a landing. */
export function canOpen(car) {
  return Boolean(car) && !car.travel && (car.door === 'closed' || car.door === 'closing');
}

/**
 * Begin opening. Allowed from `closed` (a call at this floor, or the door-open
 * button) and from `closing` (a door sensor re-open).
 *
 * @param {any} car @param {number} at
 * @returns {{ ok: boolean, code?: string, event?: object }}
 */
export function beginOpening(car, at = 0) {
  if (!car) return { ok: false, code: 'elevator_unknown' };
  if (car.travel) return { ok: false, code: 'elevator_moving' };
  if (car.mode === 'maintenance') return { ok: false, code: 'mode_blocked' };
  if (!canOpen(car)) return { ok: false, code: 'doors_busy' };
  car.door = 'opening';
  car.doorTimer = DOOR_TIMING.openMs;
  car.direction = 'idle';
  touch(car, at);
  return {
    ok: true,
    event: { type: 'doors_opening', elevatorId: car.id, floor: car.floor },
  };
}

/**
 * Begin closing. Refused while a boarding is in progress is the caller's job;
 * the phase itself only needs the doors to be open.
 * @param {any} car @param {number} at
 */
export function beginClosing(car, at = 0) {
  if (!car) return { ok: false, code: 'elevator_unknown' };
  if (car.door !== 'open') return { ok: false, code: 'doors_busy' };
  car.door = 'closing';
  car.doorTimer = DOOR_TIMING.closeMs;
  touch(car, at);
  return { ok: true, event: { type: 'doors_closing', elevatorId: car.id, floor: car.floor } };
}

/**
 * Advance the door phase by `dt` milliseconds.
 *
 * @param {any} car
 * @param {number} dt
 * @param {{ openMs?: number, closeMs?: number, dwellMs?: number }} [timing]
 * @returns {{ events: object[] }}
 */
export function advanceDoors(car, dt, timing = {}) {
  const openMs = Number(timing.openMs ?? DOOR_TIMING.openMs);
  const closeMs = Number(timing.closeMs ?? DOOR_TIMING.closeMs);
  const dwellMs = Number(timing.dwellMs ?? DOOR_TIMING.dwellMs);
  const events = [];
  if (!car || (car.door !== 'opening' && car.door !== 'open' && car.door !== 'closing')) {
    return { events };
  }
  const step = Math.max(0, Number(dt) || 0);
  let remaining = step;
  // A large tick may cross more than one phase; loop so a 5 s server tick and a
  // 16 ms client prediction land on the same phase.
  while (remaining > 0 && car.door !== 'closed') {
    const used = Math.min(remaining, Math.max(0, car.doorTimer));
    car.doorTimer = Math.max(0, car.doorTimer - used);
    remaining -= used;
    if (car.doorTimer > 0) break;
    if (car.door === 'opening') {
      car.door = 'open';
      car.doorTimer = dwellMs;
      events.push({ type: 'doors_open', elevatorId: car.id, floor: car.floor });
      continue;
    }
    if (car.door === 'open') {
      car.door = 'closing';
      car.doorTimer = closeMs;
      events.push({ type: 'doors_closing', elevatorId: car.id, floor: car.floor });
      continue;
    }
    // closing completed
    car.door = 'closed';
    car.doorTimer = 0;
    events.push({ type: 'doors_closed', elevatorId: car.id, floor: car.floor });
    break;
  }
  return { events };
}
