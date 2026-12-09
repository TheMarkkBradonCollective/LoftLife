/**
 * Call panels — the hardware beside the doors, outside the car.
 *
 * Outside there is no destination choice. The player sees a small LoftLife panel
 * with UP and DOWN, the car's current floor and its direction. The panel is
 * transient: it is built when the player taps the call button, and the client
 * closes it after `autoCloseMs`. Nothing here is permanently on screen.
 *
 * Also owns the bank-level panel beside a multi-car bank: one call may be
 * answered by any car of that bank, so the view names the car that took it.
 */

import { displayFloorLabel, levelLabelOf } from '../core/index.mjs';

export const CALL_PANEL_AUTOCLOSE_MS = 3200;

/** @param {any} car @param {number} floor */
function hasFloorAbove(car, floor) {
  return car.levels.some((level) => level.number > floor);
}

/** @param {any} car @param {number} floor */
function hasFloorBelow(car, floor) {
  return car.levels.some((level) => level.number < floor);
}

/**
 * The panel a player sees after tapping a landing call button.
 *
 * @param {ReturnType<import('../multiplayer/index.mjs').createElevatorSystem>} system
 * @param {{ elevatorId: string, floor: number, userId?: string|null }} input
 */
export function callPanelView(system, input) {
  const car = system.car(input?.elevatorId);
  if (!car) return null;
  const floor = Number(input?.floor);
  const here = car.floor === floor && !car.travel;
  const lit = (direction) =>
    car.hallCalls.some((call) => call.floor === floor && call.direction === direction);

  const buttons = [
    {
      action: 'up',
      label: 'Up',
      enabled: hasFloorAbove(car, floor) && car.mode !== 'maintenance',
      lit: lit('up'),
    },
    {
      action: 'down',
      label: 'Down',
      enabled: hasFloorBelow(car, floor) && car.mode !== 'maintenance',
      lit: lit('down'),
    },
  ];

  let notice = 'Choose up or down.';
  if (car.mode === 'maintenance') notice = 'This lift is out of service.';
  else if (here && (car.door === 'open' || car.door === 'opening')) notice = 'Doors are open on this floor.';
  else if (here && car.door === 'closing') notice = 'Doors are closing. Press again to re-open.';
  else if (car.travel) notice = `Lift is moving ${car.direction}.`;

  return {
    device: 'call-panel',
    elevatorId: car.id,
    title: 'LoftLife Lift',
    subtitle: 'Call',
    floor: { number: floor, label: levelLabelOf(car, floor) },
    carFloorLabel: displayFloorLabel(car),
    direction: car.direction,
    door: car.door,
    buttons,
    /** There is no destination list outside. */
    destinations: null,
    notice,
    autoCloseMs: CALL_PANEL_AUTOCLOSE_MS,
  };
}

/**
 * Resolve a press on the landing panel. The button's direction is the only
 * choice; the car decides where it stops.
 *
 * @param {ReturnType<import('../multiplayer/index.mjs').createElevatorSystem>} system
 * @param {{ elevatorId: string, floor: number, direction: 'up'|'down', userId?: string|null }} input
 */
export function pressCall(system, input) {
  return system.call({
    elevatorId: input?.elevatorId,
    floor: input?.floor,
    direction: input?.direction,
    userId: input?.userId,
  });
}

/**
 * The bank panel for a landing served by several cars. It shows each car's
 * current landing and no destination choice, then dispatches to one car.
 *
 * @param {ReturnType<import('../multiplayer/index.mjs').createElevatorSystem>} system
 * @param {{ bankId: string, floor: number }} input
 */
export function bankPanelView(system, input) {
  const cars = system.carsForBank(input?.bankId);
  if (cars.length === 0) return null;
  const floor = Number(input?.floor);
  return {
    device: 'bank-panel',
    bankId: String(input?.bankId ?? ''),
    title: 'LoftLife Lifts',
    floor: { number: floor, label: levelLabelOf(cars[0], floor) },
    cars: cars.map((car) => ({
      elevatorId: car.id,
      name: car.name,
      floorLabel: displayFloorLabel(car),
      direction: car.direction,
      door: car.door,
      occupancy: car.passengers.length,
      capacity: car.capacity,
      here: car.floor === floor && !car.travel,
    })),
    buttons: [
      { action: 'up', label: 'Up', enabled: cars.some((car) => hasFloorAbove(car, floor)) },
      { action: 'down', label: 'Down', enabled: cars.some((car) => hasFloorBelow(car, floor)) },
    ],
    destinations: null,
    autoCloseMs: CALL_PANEL_AUTOCLOSE_MS,
  };
}
