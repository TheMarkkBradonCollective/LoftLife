/**
 * Floor panels — the button plate inside the car.
 *
 * The inside panel is per player: it opens on that player's own screen when
 * they tap the physical plate, shows the served floors, and closes after
 * `autoCloseMs`. It is never a permanent overlay. Selecting a floor adds a car
 * call to the shared queue and lights the button for every passenger, which is
 * what makes "the same buttons are lit" true for everyone.
 */

import { displayFloorLabel, levelLabelOf } from '../core/index.mjs';
import { passengerOf } from '../capacity/index.mjs';

export const FLOOR_PANEL_AUTOCLOSE_MS = 5000;

/**
 * @param {ReturnType<import('../multiplayer/index.mjs').createElevatorSystem>} system
 * @param {{ elevatorId: string, userId: string }} input
 */
export function floorPanelView(system, input) {
  const car = system.car(input?.elevatorId);
  if (!car) return null;
  const passenger = passengerOf(car, input?.userId);
  const inside = Boolean(passenger);
  const floors = car.levels.map((level) => ({
    number: level.number,
    label: level.label,
    name: level.name,
    current: level.number === car.floor,
    illuminated: car.carCalls.includes(level.number),
    myDestination: passenger?.destination === level.number,
    enabled: inside && car.mode !== 'maintenance',
  }));
  return {
    device: 'floor-panel',
    elevatorId: car.id,
    title: 'LoftLife Lift',
    subtitle: car.name,
    inside,
    floors,
    indicators: {
      floorLabel: displayFloorLabel(car),
      floorNumber: car.floor,
      direction: car.direction,
      directionLabel: car.direction === 'up' ? 'Going up' : car.direction === 'down' ? 'Going down' : 'Stationary',
      door: car.door,
    },
    doorControls: [
      { action: 'open', label: 'Open doors', enabled: inside && !car.travel && car.door !== 'open' },
      { action: 'close', label: 'Close doors', enabled: inside && car.door === 'open' },
    ],
    notice: inside ? 'Select a floor.' : 'Press a floor from inside the lift.',
    autoCloseMs: FLOOR_PANEL_AUTOCLOSE_MS,
  };
}

/**
 * @param {ReturnType<import('../multiplayer/index.mjs').createElevatorSystem>} system
 * @param {{ elevatorId: string, userId: string, floor: number }} input
 */
export function pressFloorButton(system, input) {
  return system.pressFloor(input);
}

/**
 * @param {ReturnType<import('../multiplayer/index.mjs').createElevatorSystem>} system
 * @param {{ elevatorId: string, userId: string, action: 'open'|'close' }} input
 */
export function pressDoorButton(system, input) {
  return system.requestDoor(input);
}

/**
 * The above-door indicator. Same data for every player on the landing and in
 * the car: current floor and direction, from the shared snapshot.
 * @param {ReturnType<import('../multiplayer/index.mjs').createElevatorSystem>} system
 * @param {{ elevatorId: string }} input
 */
export function indicatorView(system, input) {
  const car = system.car(input?.elevatorId);
  if (!car) return null;
  return {
    elevatorId: car.id,
    floorLabel: displayFloorLabel(car),
    floorLabelOfDestination: levelLabelOf(car, car.floor),
    direction: car.direction,
    arrow: car.direction === 'up' ? '▲' : car.direction === 'down' ? '▼' : '·',
    door: car.door,
  };
}
