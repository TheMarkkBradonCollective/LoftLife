/**
 * Elevator multiplayer — the server-authoritative system.
 *
 * One bank of cars, one reducer, one broadcast snapshot. Every player action is
 * an event against this system; every visual the client draws comes from the
 * snapshot it receives. The module never trusts a client with a floor, a door
 * phase or a passenger count.
 *
 * Guarantees this file is responsible for:
 *
 *   - a player can enter the elevator shell only when the car is at their floor
 *     with the doors open (`canEnterShell`) — never an absent car;
 *   - one passenger entry per account, so a duplicate device cannot fill the cab
 *     twice or break the count;
 *   - capacity is enforced on boarding, and a refusal leaves the player outside;
 *   - only a passenger can press an inside floor button;
 *   - only the authority advances the doors or the travel, so two clients cannot
 *     disagree about either;
 *   - the arrival spawn is the point just outside the doors of the floor the car
 *     actually stopped at;
 *   - `snapshot()` is the whole shared state (floor, direction, door, request
 *     queue, passengers, capacity, availability) and is identical for every
 *     passenger.
 *
 * The system is transport-agnostic. `server/realtime.mjs` would call it from the
 * existing `shell`/pose pipeline and broadcast `snapshot()`; the Cloudflare
 * Durable Object would call the same functions in its own loop.
 */

import { cloneCar, displayFloor, displayFloorLabel, levelLabelOf, touch } from '../core/index.mjs';
import { advanceDoors, beginClosing, beginOpening } from '../doors/index.mjs';
import { advanceTravel, startTravel, travelDuration } from '../movement/index.mjs';
import { alight, board, canBoard, occupantCount, passengerOf, setDestination } from '../capacity/index.mjs';
import {
  addCarCall,
  addHallCall,
  assignHallCall,
  clearCallsAt,
  pickNextFloor,
  serviceOrder,
} from '../routing/index.mjs';

/**
 * @param {{
 *   cars: any[],
 *   now?: () => number,
 *   doorTiming?: { openMs?: number, closeMs?: number, dwellMs?: number },
 *   travelTiming?: { maxSpeed?: number, acceleration?: number },
 * }} options
 */
export function createElevatorSystem(options) {
  const cars = new Map();
  for (const car of options?.cars ?? []) {
    if (!car?.id) throw new Error('every elevator car needs an id');
    if (cars.has(car.id)) throw new Error(`duplicate elevator id: ${car.id}`);
    cars.set(car.id, cloneCar(car));
  }
  if (cars.size === 0) throw new Error('the elevator system needs at least one car');
  const now = typeof options?.now === 'function' ? options.now : () => Date.now();
  const doorTiming = options?.doorTiming ?? {};
  const travelTiming = options?.travelTiming ?? {};

  /** @param {string} id */
  const carById = (id) => cars.get(String(id ?? '')) ?? null;

  /** Every car of a bank, in unit order. */
  const carsForBank = (bankId) =>
    [...cars.values()].filter((car) => car.bankId === String(bankId ?? '')).sort((a, b) => a.unit - b.unit);

  /**
   * Outside call panel: UP or DOWN only, on the floor the player is standing on.
   * The call is dispatched to one car of the bank, which then owns it.
   */
  function call(input) {
    const at = now();
    const floor = Number(input?.floor);
    const direction = input?.direction === 'down' ? 'down' : input?.direction === 'up' ? 'up' : null;
    if (!direction) return { ok: false, code: 'bad_direction', message: 'The call panel has Up and Down only.' };
    if (!Number.isInteger(floor)) return { ok: false, code: 'bad_floor' };
    const pool = input?.elevatorId
      ? [carById(input.elevatorId)].filter(Boolean)
      : carsForBank(input?.bankId);
    if (pool.length === 0) return { ok: false, code: 'elevator_unknown' };
    const served = pool.some((car) => car.levels.some((level) => level.number === floor));
    if (!served) return { ok: false, code: 'not_served', message: 'This lift does not serve that floor.' };

    // A car standing at the landing with the doors closing re-opens instead of
    // adding a queue entry: that is what the landing button does in a real lift.
    const atLanding = pool.find((car) => car.floor === floor && !car.travel);
    if (atLanding) {
      if (atLanding.door === 'open' || atLanding.door === 'opening') {
        return { ok: true, code: 'doors_open', elevatorId: atLanding.id, message: 'The doors are open.' };
      }
      if (atLanding.door === 'closing') {
        beginOpening(atLanding, at);
        return { ok: true, code: 'reopened', elevatorId: atLanding.id };
      }
    }

    const choice = assignHallCall(pool, { floor, direction, bankId: input?.bankId });
    if (!choice) return { ok: false, code: 'elevator_unavailable', message: 'No lift can answer that call.' };
    const added = addHallCall(choice.car, floor, direction, at);
    if (!added.ok && added.code !== 'already_requested') {
      return { ok: false, code: added.code, elevatorId: choice.car.id };
    }
    touch(choice.car, at);
    return {
      ok: true,
      elevatorId: choice.car.id,
      floor,
      direction,
      message: direction === 'up' ? 'Lift called: going up.' : 'Lift called: going down.',
    };
  }

  /**
   * Inside panel: a passenger selects a destination. The request joins the
   * shared stop queue and illuminates on every passenger's panel.
   */
  function pressFloor(input) {
    const at = now();
    const car = carById(input?.elevatorId);
    if (!car) return { ok: false, code: 'elevator_unknown' };
    const userId = String(input?.userId ?? '');
    const passenger = passengerOf(car, userId);
    if (!passenger) return { ok: false, code: 'not_inside', message: 'Press a floor from inside the lift.' };
    // A service lift is staff-only, not unusable: only maintenance blocks it.
    if (car.mode === 'maintenance') return { ok: false, code: 'mode_blocked' };
    const floor = Number(input?.floor);
    const added = addCarCall(car, floor, at);
    if (!added.ok && added.code !== 'already_requested') {
      return { ok: false, code: added.code, message: 'That floor is not served by this lift.' };
    }
    if (floor === car.floor && car.door === 'open') {
      // Already here: the doors stay open and the passenger can step out.
      return { ok: true, code: 'already_here', floor, illuminated: true };
    }
    setDestination(car, userId, floor);
    // The landing call for that floor is now answered by this car's own queue.
    car.hallCalls = car.hallCalls.filter(
      (entry) => !(entry.floor === floor && entry.direction === stepDirection(car, floor))
    );
    touch(car, at);
    return { ok: true, floor, illuminated: true };
  }

  /** @param {any} car @param {number} floor */
  function stepDirection(car, floor) {
    return Number(floor) > car.floor ? 'up' : 'down';
  }

  /** Door-open / door-close buttons beside the inside panel. */
  function requestDoor(input) {
    const at = now();
    const car = carById(input?.elevatorId);
    if (!car) return { ok: false, code: 'elevator_unknown' };
    if (!passengerOf(car, input?.userId)) return { ok: false, code: 'not_inside' };
    if (input?.action === 'open') {
      const opened = beginOpening(car, at);
      return opened.ok ? { ok: true, door: car.door } : { ok: false, code: opened.code };
    }
    if (input?.action === 'close') {
      const closed = beginClosing(car, at);
      return closed.ok ? { ok: true, door: car.door } : { ok: false, code: closed.code };
    }
    return { ok: false, code: 'bad_action' };
  }

  /** May this player enter the elevator shell at this floor right now? */
  function canEnterShell(input) {
    const car = carById(input?.elevatorId);
    if (!car) return { ok: false, code: 'elevator_unknown' };
    const floor = Number(input?.floor);
    if (car.floor !== floor) {
      return { ok: false, code: 'elevator_absent', message: 'The lift is not on this floor.' };
    }
    if (car.travel || car.door !== 'open') {
      return { ok: false, code: 'doors_closed', message: 'Wait for the doors to open.' };
    }
    const allowed = canBoard(car, input?.userId);
    if (!allowed.ok) return { ok: false, code: allowed.code };
    return { ok: true, spawn: car.insideSpawn ?? null };
  }

  /**
   * Enter the shell: the network-location transition is the caller's (it sends
   * the shell id); this records the passenger and returns the inside spawn.
   */
  function enter(input) {
    const car = carById(input?.elevatorId);
    const allowed = canEnterShell(input);
    if (!allowed.ok) return allowed;
    const at = now();
    const boarded = board(car, input?.userId, at, { name: input?.name });
    if (!boarded.ok) return { ok: false, code: boarded.code };
    return { ok: true, shellId: car.shellId, spawn: car.insideSpawn ?? null, occupancy: boarded.occupancy };
  }

  /**
   * Step out. The spawn is just outside the doors on the floor the car is at,
   * which is the only place the doors can be open.
   */
  function exit(input) {
    const car = carById(input?.elevatorId);
    if (!car) return { ok: false, code: 'elevator_unknown' };
    const result = alight(car, input?.userId, now());
    if (!result.ok) return { ok: false, code: result.code };
    const spawn = car.spawns?.[result.floor] ?? null;
    return { ok: true, floor: result.floor, spawn, destination: result.destination };
  }

  /**
   * Advance every car. The caller runs this on a fixed tick; the returned
   * events are what the gateway broadcasts beside the snapshot.
   *
   * @param {number} dtMs
   */
  function step(dtMs) {
    const dt = Math.max(0, Number(dtMs) || 0);
    const at = now();
    const events = [];
    for (const car of cars.values()) {
      if (car.travel) {
        const travelled = advanceTravel(car, dt, at, travelTiming);
        events.push(...travelled.events);
        for (const event of travelled.events) {
          if (event.type !== 'arrived') continue;
          for (const passenger of car.passengers) {
            if (passenger.destination === car.floor) passenger.arrived = true;
          }
          const opened = beginOpening(car, at);
          if (opened.ok) events.push(opened.event);
        }
        continue;
      }
      if (car.door !== 'closed') {
        const doors = advanceDoors(car, dt, doorTiming);
        events.push(...doors.events);
        for (const event of doors.events) {
          if (event.type === 'doors_open') {
            clearCallsAt(car, car.floor);
            touch(car, at);
          }
          if (event.type === 'doors_closed') {
            // "Your floor" is true only while the doors are open there.
            for (const passenger of car.passengers) passenger.arrived = false;
            const next = pickNextFloor(car);
            if (next !== null) {
              const started = startTravel(car, next, at, travelTiming);
              if (started.ok) events.push(started.event);
            }
          }
        }
        continue;
      }
      // Stopped, doors closed.
      const atCurrentFloor = [...car.carCalls, ...car.hallCalls.map((entry) => entry.floor)].includes(car.floor);
      if (atCurrentFloor) {
        const opened = beginOpening(car, at);
        if (opened.ok) events.push(opened.event);
        continue;
      }
      const next = pickNextFloor(car);
      if (next !== null) {
        const started = startTravel(car, next, at, travelTiming);
        if (started.ok) events.push(started.event);
      }
    }
    return { events, snapshots: [...cars.values()].map(snapshot) };
  }

  /**
   * The shared broadcast state. This is the only thing clients may draw.
   * @param {any} carOrId
   */
  function snapshot(carOrId) {
    const car = typeof carOrId === 'string' ? carById(carOrId) : carOrId;
    if (!car) return null;
    return {
      schema: car.schema,
      elevatorId: car.id,
      shellId: car.shellId,
      bankId: car.bankId,
      name: car.name,
      unit: car.unit,
      served: car.levels.map((level) => level.number),
      floor: car.floor,
      floorLabel: levelLabelOf(car, car.floor),
      displayFloor: displayFloor(car),
      displayFloorLabel: displayFloorLabel(car),
      direction: car.direction,
      door: car.door,
      occupancy: occupantCount(car),
      capacity: car.capacity,
      passengers: car.passengers.map((passenger) => ({
        userId: passenger.userId,
        name: passenger.name,
        destination: passenger.destination,
        arrived: passenger.arrived,
      })),
      carCalls: [...car.carCalls],
      hallCalls: car.hallCalls.map((entry) => ({ floor: entry.floor, direction: entry.direction })),
      queue: serviceOrder(car),
      availability: availability(car),
      active: isActive(car),
      revision: car.revision,
      updatedAt: car.updatedAt,
    };
  }

  /** @param {any} car */
  function availability(car) {
    if (car.mode === 'maintenance') return 'maintenance';
    if (car.travel) return 'moving';
    if (car.door === 'open' || car.door === 'opening') return 'boarding';
    if (car.door === 'closing') return 'closing';
    if (requestedFloorsOf(car).length) return 'answering';
    return 'idle';
  }

  /** @param {any} car */
  function requestedFloorsOf(car) {
    return [...new Set([...car.carCalls, ...car.hallCalls.map((entry) => entry.floor)])];
  }

  /** The shell lifecycle: a car with a trip, a request or a passenger stays active. */
  function isActive(car) {
    return Boolean(car.travel) || car.door !== 'closed' || car.passengers.length > 0 || requestedFloorsOf(car).length > 0;
  }

  /**
   * Per-player view: the shared snapshot plus this player's own facts. The
   * inside panel is only usable from inside; the landing panel only from the
   * landing the player reports.
   * @param {{ elevatorId: string, userId?: string|null, floor?: number|null }} input
   */
  function view(input) {
    const car = carById(input?.elevatorId);
    if (!car) return null;
    const base = snapshot(car);
    const passenger = passengerOf(car, input?.userId);
    return {
      ...base,
      device: 'elevator',
      inside: Boolean(passenger),
      myDestination: passenger?.destination ?? null,
      myFloorArrived: Boolean(passenger?.arrived),
      canEnter: canEnterShell({ elevatorId: car.id, floor: input?.floor, userId: input?.userId }).ok,
      canExit: Boolean(passenger) && car.door === 'open' && !car.travel,
      exitSpawn: car.spawns?.[car.floor] ?? null,
      entrySpawn: car.insideSpawn ?? null,
      travelProgress: car.travel ? Math.min(1, car.travel.elapsed / car.travel.duration) : null,
      etrMs: car.travel ? Math.max(0, car.travel.duration - car.travel.elapsed) : 0,
    };
  }

  /** Every car as a snapshot, for the ready payload and the directory. */
  function snapshots() {
    return [...cars.values()].map((car) => snapshot(car));
  }

  /** Cars that should be simulated: everything, always. A bank never sleeps mid-trip. */
  function ids() {
    return [...cars.keys()];
  }

  return {
    call,
    pressFloor,
    requestDoor,
    canEnterShell,
    enter,
    exit,
    step,
    snapshot,
    snapshots,
    view,
    ids,
    car: carById,
    cars: () => [...cars.values()],
    carsForBank,
    travelDuration,
  };
}
