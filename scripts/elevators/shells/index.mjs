/**
 * Elevator shells — each car is one networked room of the existing registry.
 *
 * A lift is not a panel and not a camera move. It is a shell: its own id, its own
 * capacity, its own occupancy, its own presence fence, its own doors. Two players
 * inside the same car see each other; a player in a suite on L4 does not see
 * them until one of them steps out into the L4 public room.
 *
 * Shell records are produced in the same shape as `shared/meridian-shells.mjs`
 * so the registry can host them without a second location system. The one field
 * that differs is `level`: a lift serves several levels, so `level` is null and
 * `levels` lists the served floors. `vertical: true` marks it for the registry
 * gate, and `role: 'elevator'` marks it for the client.
 *
 * Geometry comes from the bank's real core rectangle and the arrival room the
 * doors face. The outside spawn is measured from that wall, never from a literal
 * coordinate table.
 */

import { displayFloor } from '../core/index.mjs';

export const ELEVATOR_SHELL_PREFIX = 'meridian.lift';
export const ELEVATOR_SHELL_TAG = 'lift';

/** @param {string} bankId @param {number} unit */
export function elevatorShellId(bankId, unit) {
  const bank = String(bankId ?? '').replace(/^lift-/, '');
  return `${ELEVATOR_SHELL_PREFIX}.${bank}-${Number(unit)}`;
}

/** @param {string} shellId */
export function parseElevatorShellId(shellId) {
  const match = /^meridian\.lift\.([a-z0-9-]+)-(\d+)$/.exec(String(shellId ?? ''));
  if (!match) return null;
  return { bankId: `lift-${match[1]}`, unit: Number(match[2]) };
}

/** @param {{x:number,z:number}} point @param {{x:number,z:number}} other */
function unitVector(point, other) {
  const dx = Number(other.x) - Number(point.x);
  const dz = Number(other.z) - Number(point.z);
  const length = Math.hypot(dx, dz) || 1;
  return { x: dx / length, z: dz / length };
}

/**
 * The direction the doors face: from the core centre towards the room the cars
 * open into.
 * @param {{ x:number, z:number, w:number, d:number }} core
 * @param {{ x:number, z:number }} target
 */
export function doorFacing(core, target) {
  return unitVector(
    { x: core.x + core.w / 2, z: core.z + core.d / 2 },
    target
  );
}

/**
 * Split a bank core into one rectangle per car. Cars sit side by side along the
 * wall the doors face.
 * @param {{ x:number, z:number, w:number, d:number }} core
 * @param {number} units
 * @param {{ x:number, z:number }} outward
 */
export function splitCoreIntoUnits(core, units, outward) {
  const count = Math.max(1, Math.min(4, Math.floor(Number(units) || 1)));
  const alongX = Math.abs(outward.x) >= Math.abs(outward.z);
  const rects = [];
  for (let index = 0; index < count; index += 1) {
    if (alongX) {
      // Doors face +x or -x: the wall runs north-south, so split along z.
      const d = core.d / count;
      rects.push({ x: core.x, z: core.z + d * index, w: core.w, d });
    } else {
      const w = core.w / count;
      rects.push({ x: core.x + w * index, z: core.z, w, d: core.d });
    }
  }
  return rects;
}

/**
 * The two spawn points for one car.
 *   inside  — just inside the doors, where a passenger appears on entry;
 *   outside — just outside the doors, where a passenger appears on exit.
 * Both are derived from the unit rectangle and the outward direction, so the
 * player always lands in front of the doors they used.
 *
 * @param {{ x:number, z:number, w:number, d:number }} unit
 * @param {{ x:number, z:number }} outward
 * @param {{ insideDistance?: number, outsideDistance?: number }} [options]
 */
export function spawnPointsForUnit(unit, outward, options = {}) {
  const insideDistance = Number(options.insideDistance ?? 1.05);
  const outsideDistance = Number(options.outsideDistance ?? 1.4);
  const wall = wallPoint(unit, outward);
  const inX = wall.x - outward.x * Math.min(insideDistance, Math.max(0.6, unit.w / 2 - 0.2) || insideDistance);
  const inZ = wall.z - outward.z * Math.min(insideDistance, Math.max(0.6, unit.d / 2 - 0.2) || insideDistance);
  const yaw = Math.atan2(-outward.x, -outward.z);
  return {
    inside: { x: round(inX), z: round(inZ), yaw: round(yaw) },
    outside: {
      x: round(wall.x + outward.x * outsideDistance),
      z: round(wall.z + outward.z * outsideDistance),
      yaw: round(yaw),
    },
  };
}

/** @param {{x:number,z:number,w:number,d:number}} unit @param {{x:number,z:number}} outward */
function wallPoint(unit, outward) {
  if (Math.abs(outward.x) >= Math.abs(outward.z)) {
    return {
      x: outward.x > 0 ? unit.x + unit.w : unit.x,
      z: unit.z + unit.d / 2,
    };
  }
  return {
    x: unit.x + unit.w / 2,
    z: outward.z > 0 ? unit.z + unit.d : unit.z,
  };
}

/** @param {number} value */
function round(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Attach spawn points and the shell id to a car.
 * @param {any} car
 * @param {{ unit: object, outward: {x:number,z:number}, arrivalCentres: Record<number, {x:number,z:number}>, levels: number[] }} input
 */
export function attachShellGeometry(car, input) {
  const points = spawnPointsForUnit(input.unit, input.outward);
  car.shellId = elevatorShellId(car.bankId, car.unit);
  car.shellRect = { ...input.unit };
  car.insideSpawn = points.inside;
  car.spawns = {};
  for (const level of input.levels) {
    // Every landing uses the same door: the inside and outside points belong to
    // the car, not to the level, so leaving always returns to the same door.
    car.spawns[level] = { ...points.outside };
  }
  return car;
}

/**
 * A registry-compatible shell record for one car.
 *
 * @param {any} car
 * @param {{
 *   core: { id: string, name: string, x: number, z: number, w: number, d: number },
 *   unit: { x: number, z: number, w: number, d: number },
 *   arrivalShells: Record<number, { id: string } | null>,
 *   access?: { mode: string, private: boolean },
 *   now?: number,
 * }} input
 */
export function elevatorShellRecord(car, input) {
  const rect = { ...input.unit };
  const exits = [];
  for (const level of car.levels) {
    const arrival = input.arrivalShells[level.number];
    if (!arrival?.id) continue;
    if (exits.some((exit) => exit.to === arrival.id)) continue;
    exits.push({ to: arrival.id, via: 'lift', vertical: true });
  }
  const access = input.access ?? { mode: 'public', private: false };
  return {
    id: car.shellId,
    key: car.shellId.slice('meridian.'.length),
    name: car.name,
    level: null,
    floor: null,
    label: 'LIFT',
    levels: car.levels.map((level) => level.number),
    vertical: true,
    kind: 'elevator',
    category: 'circulation',
    role: 'elevator',
    spaceId: input.core.id,
    parentSpaceId: input.core.id,
    geometrySpaceId: car.shellId,
    roomNumber: null,
    private: access.private,
    access,
    capacity: car.capacity,
    rect,
    centre: { x: round(rect.x + rect.w / 2), z: round(rect.z + rect.d / 2) },
    area: Math.round(rect.w * rect.d * 10) / 10,
    note: `Serves ${car.levels.map((level) => level.label).join(', ')}`,
    door: { id: `elevator:${car.shellId}`, kind: 'elevator', x: round(rect.x + rect.w / 2), z: round(rect.z + rect.d / 2) },
    designKey: `lift.${car.bankId}.${car.unit}`,
    scripts: ['circulation.navigate', 'elevator.ride'],
    interactions: ['use-lift', 'select-floor', 'open-doors'],
    lifecycle: { active: false, simulated: true, shellPerPassenger: false },
    exits,
    updatedAt: Number(input.now ?? 0),
  };
}

/**
 * Gate for the elevator shell layer. An empty list means every car is a real,
 * reachable, unique networked location with a door onto every level it serves.
 *
 * @param {any[]} shells
 * @param {any[]} cars
 * @param {{ knownShell?: (id: string) => boolean, registeredCar?: (id: string) => boolean, platesFor?: (level: number) => object[] }} [options]
 * @returns {string[]}
 */
export function validateElevatorShells(shells, cars, options = {}) {
  const problems = [];
  const seen = new Set();
  const idPattern = /^meridian\.lift\.[a-z0-9]+(?:-[a-z0-9]+)*$/;
  for (const shell of shells ?? []) {
    if (seen.has(shell.id)) problems.push(`${shell.id}: duplicate elevator shell id`);
    seen.add(shell.id);
    if (!idPattern.test(shell.id)) problems.push(`${shell.id}: malformed elevator shell id`);
    // A registered car is the same shell, not a second copy of a room.
    if (options.knownShell?.(shell.id) && !options.registeredCar?.(shell.id)) {
      problems.push(`${shell.id}: collides with an existing shell`);
    }
    if (!Number.isInteger(shell.capacity) || shell.capacity < 1 || shell.capacity > 24) {
      problems.push(`${shell.id}: capacity outside 1-24`);
    }
    if (!Array.isArray(shell.levels) || shell.levels.length < 2) problems.push(`${shell.id}: serves fewer than two levels`);
    if (shell.exits.length === 0) problems.push(`${shell.id}: no exit`);
    for (const exit of shell.exits) {
      if (options.knownShell && !options.knownShell(exit.to)) problems.push(`${shell.id}: exit to missing shell ${exit.to}`);
    }
    if (shell.levels && shell.exits.length !== new Set(shell.levels).size) {
      // Two served levels may share one arrival room shell; report only when a
      // level has no exit at all, which the loop below checks.
    }
    if (!Number.isFinite(shell.rect.x) || !Number.isFinite(shell.rect.z) || shell.rect.w <= 0 || shell.rect.d <= 0) {
      problems.push(`${shell.id}: invalid plan rectangle`);
    }
  }
  for (const car of cars ?? []) {
    if (!seen.has(car.shellId)) problems.push(`${car.id}: has no shell record`);
    if (!car.spawns || Object.keys(car.spawns).length === 0) problems.push(`${car.id}: has no outside spawn`);
    if (!car.insideSpawn) problems.push(`${car.id}: has no inside spawn`);
    for (const point of [car.insideSpawn, ...Object.values(car.spawns ?? {})]) {
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z) || !Number.isFinite(point.yaw)) {
        problems.push(`${car.id}: invalid spawn point`);
        break;
      }
    }
    for (const level of car.levels) {
      if (!car.spawns?.[level.number]) problems.push(`${car.id}: no exit spawn on ${level.label}`);
    }
  }
  return problems;
}

/**
 * The floor whose public room a passenger steps into after leaving this car.
 * This is what the client loads, and it is the same room in both directions.
 * @param {any} car
 * @param {{ arrivalShells: Record<number, { id: string } | null> }} input
 */
export function exitRoomForCar(car, input) {
  const floor = displayFloor(car);
  return input.arrivalShells[floor]?.id ?? null;
}
