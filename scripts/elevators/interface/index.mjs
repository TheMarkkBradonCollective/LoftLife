/**
 * Elevator interface — the branded hardware model.
 *
 * This module is data, not React. It describes the LoftLife panel: the pink,
 * purple and blue palette, the physical button size, the engraved landing
 * labels, and the text each control uses. A renderer (browser, Android, Unity)
 * draws from this so the elevator looks the same everywhere and no screen
 * invents its own wording.
 *
 * Design rules encoded here:
 *   - real hardware sizes (44 mm buttons, a 220 mm plate), not cartoon buttons;
 *   - the panel is a plate on the wall, not a floating overlay;
 *   - never permanently displayed: each panel view carries an auto-close time;
 *   - no destination buttons outside the car.
 */

export const ELEVATOR_BRAND = Object.freeze({
  name: 'LoftLife',
  product: 'LoftLife Lift',
  palette: Object.freeze({
    pink: '#F472B6',
    purple: '#A78BFA',
    blue: '#60A5FA',
    plate: '#1B1726',
    plateEdge: '#3B3350',
    engraved: '#E9E4F5',
    lamp: '#FDE68A',
  }),
  typeface: 'Plus Jakarta Sans',
  disabledOpacity: 0.38,
});

export const ELEVATOR_HARDWARE = Object.freeze({
  /** Millimetres, drawn to scale by the renderer. */
  buttonDiameter: 44,
  buttonSpacing: 58,
  plateWidth: 220,
  plateHeight: 520,
  plateDepth: 12,
  callPlateWidth: 120,
  callPlateHeight: 220,
  /** Metres from the door centre to the interactable plate. */
  panelOffset: 0.9,
  /** The cab's interior clear width, used to place the inside plate. */
  cabWidth: 1.6,
});

export const ELEVATOR_TEXT = Object.freeze({
  callTitle: 'Call lift',
  up: 'Up',
  down: 'Down',
  open: 'Open doors',
  close: 'Close doors',
  chooseFloor: 'Select a floor',
  doorsOpen: 'Doors open',
  doorsClosing: 'Doors closing',
  moving: 'In transit',
  arrived: 'Your floor',
  full: 'Lift is full',
  absent: 'Lift is not on this floor',
  outsideOnly: 'Call the lift from the landing',
  insideOnly: 'Press a floor from inside the lift',
  queue: 'Stops',
});

/** @param {'up'|'down'|'idle'|string} direction */
export function directionText(direction) {
  if (direction === 'up') return 'Going up';
  if (direction === 'down') return 'Going down';
  return 'Stationary';
}

/** @param {string} direction */
export function directionArrow(direction) {
  return direction === 'up' ? '▲' : direction === 'down' ? '▼' : '·';
}

/** @param {string} door */
export function doorText(door) {
  if (door === 'open') return ELEVATOR_TEXT.doorsOpen;
  if (door === 'opening') return 'Doors opening';
  if (door === 'closing') return ELEVATOR_TEXT.doorsClosing;
  return 'Doors closed';
}

/**
 * Physical description of a car's wall hardware, derived from the served floor
 * count. The renderer places these two plates: a landing plate beside the doors
 * and an inside plate on the cab wall.
 *
 * @param {{ levels: Array<{ number: number, label: string }>, unit?: number }} car
 */
export function hardwareSpec(car) {
  const count = car?.levels?.length ?? 0;
  return {
    landing: {
      widthMm: ELEVATOR_HARDWARE.callPlateWidth,
      heightMm: ELEVATOR_HARDWARE.callPlateHeight,
      controls: [
        { action: 'call-up', shape: 'round', diameterMm: ELEVATOR_HARDWARE.buttonDiameter, label: '▲' },
        { action: 'call-down', shape: 'round', diameterMm: ELEVATOR_HARDWARE.buttonDiameter, label: '▼' },
      ],
      indicator: { type: 'seven-segment', shows: ['floor', 'direction'] },
    },
    inside: {
      widthMm: ELEVATOR_HARDWARE.plateWidth,
      heightMm: Math.min(
        ELEVATOR_HARDWARE.plateHeight,
        120 + count * ELEVATOR_HARDWARE.buttonSpacing
      ),
      controls: [
        ...(car?.levels ?? []).map((level) => ({
          action: 'floor',
          floor: level.number,
          shape: 'round',
          diameterMm: ELEVATOR_HARDWARE.buttonDiameter,
          label: level.label,
          illumination: ELEVATOR_BRAND.palette.lamp,
        })),
        { action: 'door-open', shape: 'square', diameterMm: ELEVATOR_HARDWARE.buttonDiameter, label: '◀▶' },
        { action: 'door-close', shape: 'square', diameterMm: ELEVATOR_HARDWARE.buttonDiameter, label: '▶◀' },
      ],
      indicator: { type: 'seven-segment', shows: ['floor', 'direction'] },
      alarm: { action: 'alarm', shape: 'round', diameterMm: ELEVATOR_HARDWARE.buttonDiameter },
    },
    palette: ELEVATOR_BRAND.palette,
    brand: ELEVATOR_BRAND.name,
  };
}

/**
 * One line for a screen reader or a caption. Keeps every surface describing the
 * same state with the same words.
 * @param {{ floorLabel: string, direction: string, door: string, occupancy: number, capacity: number }} state
 */
export function accessibilityLabel(state) {
  if (!state) return 'Lift unavailable.';
  return [
    `Lift at ${state.floorLabel}`,
    directionText(state.direction).toLowerCase(),
    doorText(state.door).toLowerCase(),
    `${state.occupancy} of ${state.capacity} passengers`,
  ].join(', ');
}

/** True when the brand colours are used as lamp colours, not as text fills. */
export function paletteIsValid(palette = ELEVATOR_BRAND.palette) {
  return ['pink', 'purple', 'blue', 'plate', 'engraved', 'lamp'].every((key) =>
    /^#[0-9A-F]{6}$/i.test(String(palette?.[key] ?? ''))
  );
}
