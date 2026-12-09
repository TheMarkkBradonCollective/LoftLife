/**
 * Elevator movement — real travel between two landings.
 *
 * The car accelerates, cruises and decelerates over the real vertical distance
 * between the two floor elevations, so a B1 -> L1 trip (5.0 m) and an L1 -> L9
 * trip (38.4 m) do not take the same time. The profile is trapezoidal; there is
 * no teleport and no fixed "animation length".
 *
 * Travelling is not a client effect. The authority stores `travel` on the car,
 * advances it, and broadcasts the car's floor, direction and door state. A
 * client that renders the cab moving is showing the server's position.
 */

import { levelFor, touch } from '../core/index.mjs';

export const TRAVEL = Object.freeze({
  /** Metres per second at cruise. */
  maxSpeed: 2.2,
  /** Metres per second squared. */
  acceleration: 1.1,
  /** Shortest accepted trip, so a one-storey hop is still readable. */
  minDurationMs: 900,
});

/**
 * Duration of a trip over `distance` metres under the profile.
 * @param {number} distance @param {{ maxSpeed?: number, acceleration?: number }} [timing]
 */
export function travelDuration(distance, timing = {}) {
  const d = Math.abs(Number(distance) || 0);
  const v = Number(timing.maxSpeed ?? TRAVEL.maxSpeed);
  const a = Number(timing.acceleration ?? TRAVEL.acceleration);
  if (d === 0) return TRAVEL.minDurationMs;
  const accelDistance = (v * v) / (2 * a);
  const seconds = d >= 2 * accelDistance ? d / v + v / a : 2 * Math.sqrt(d / a);
  return Math.max(TRAVEL.minDurationMs, Math.round(seconds * 1000));
}

/**
 * Distance covered at time `t` of a trip of length `distance`.
 * @param {number} distance @param {number} elapsedSeconds @param {number} durationSeconds
 */
export function distanceAt(distance, elapsedSeconds, durationSeconds, timing = {}) {
  const d = Math.abs(Number(distance) || 0);
  const t = Math.min(durationSeconds, Math.max(0, elapsedSeconds));
  if (d === 0) return 0;
  const v = Number(timing.maxSpeed ?? TRAVEL.maxSpeed);
  const a = Number(timing.acceleration ?? TRAVEL.acceleration);
  const accelDistance = (v * v) / (2 * a);
  if (d < 2 * accelDistance) {
    const half = Math.sqrt(d / a);
    if (t <= half) return 0.5 * a * t * t;
    const remaining = Math.max(0, 2 * half - t);
    return d - 0.5 * a * remaining * remaining;
  }
  const tAccel = v / a;
  if (t <= tAccel) return 0.5 * a * t * t;
  if (t <= durationSeconds - tAccel) return accelDistance + v * (t - tAccel);
  const remaining = Math.max(0, durationSeconds - t);
  return d - 0.5 * a * remaining * remaining;
}

/**
 * Start a trip. Refused unless the car is stationary, the doors are fully
 * closed and the destination is a different served floor.
 *
 * @param {any} car @param {number} toFloor @param {number} at
 * @param {{ maxSpeed?: number, acceleration?: number, minDurationMs?: number }} [timing]
 */
export function startTravel(car, toFloor, at = 0, timing = {}) {
  if (!car) return { ok: false, code: 'elevator_unknown' };
  if (car.travel) return { ok: false, code: 'elevator_moving' };
  const target = levelFor(car.levels, toFloor);
  if (!target) return { ok: false, code: 'not_served' };
  if (target.number === car.floor) return { ok: false, code: 'already_there' };
  if (car.door !== 'closed') return { ok: false, code: 'doors_open' };
  const from = levelFor(car.levels, car.floor);
  const distance = target.elevation - from.elevation;
  const duration = travelDuration(distance, timing);
  const direction = distance > 0 ? 'up' : 'down';
  car.travel = {
    fromFloor: from.number,
    toFloor: target.number,
    fromElevation: from.elevation,
    toElevation: target.elevation,
    distance,
    duration,
    elapsed: 0,
    direction,
  };
  car.direction = direction;
  touch(car, at);
  return {
    ok: true,
    event: {
      type: 'departed',
      elevatorId: car.id,
      from: from.number,
      to: target.number,
      direction,
      durationMs: duration,
    },
  };
}

/**
 * Advance an in-flight car. Arrival snaps the car onto the landing, clears the
 * trip and sets the direction back to idle; the caller then opens the doors.
 *
 * @param {any} car @param {number} dt @param {number} at
 * @param {{ maxSpeed?: number, acceleration?: number }} [timing]
 * @returns {{ events: object[] }}
 */
export function advanceTravel(car, dt, at = 0, timing = {}) {
  const events = [];
  if (!car?.travel) return { events };
  const trip = car.travel;
  trip.elapsed = Math.min(trip.duration, trip.elapsed + Math.max(0, Number(dt) || 0));
  const covered = distanceAt(trip.distance, trip.elapsed / 1000, trip.duration / 1000, timing);
  car.elevation = trip.fromElevation + Math.sign(trip.distance) * covered;
  if (trip.elapsed >= trip.duration) {
    car.floor = trip.toFloor;
    car.elevation = trip.toElevation;
    car.travel = null;
    car.direction = 'idle';
    touch(car, at);
    events.push({
      type: 'arrived',
      elevatorId: car.id,
      floor: car.floor,
      from: trip.fromFloor,
    });
  }
  return { events };
}
