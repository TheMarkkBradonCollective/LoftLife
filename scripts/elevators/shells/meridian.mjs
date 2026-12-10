/**
 * Meridian lift banks — the building's six banks, configured once.
 *
 * The bank list is not hand-authored geometry: it is read from `CORES` in
 * `shared/resort-architecture.mjs`, so a plan change moves the lift and its
 * shell together. Level elevations are accumulated from the plan's own storey
 * heights, so the travel distance is real.
 *
 * Cars per bank follow the core's width: an 8 m bank holds two cars, the 7.2 m
 * garden bank and the 4 m service lift hold one. Seeded capacities are below the
 * absolute limit so a full cab refuses boarding rather than overfilling.
 */

import { CORES, LEVELS } from '../../../shared/resort-architecture.mjs';
import { arrivalShellForLevel, hasShell, shellById } from '../../../shared/meridian-shells.mjs';
import { createCar } from '../core/index.mjs';
import {
  attachShellGeometry,
  doorFacing,
  elevatorShellRecord,
  splitCoreIntoUnits,
  validateElevatorShells,
} from './index.mjs';

/**
 * The building's level list in elevation order. B1 sits at the datum.
 * @returns {Array<{ number: number, label: string, name: string, elevation: number }>}
 */
export function meridianLevels() {
  const ordered = [...LEVELS].sort((a, b) => a.number - b.number);
  let elevation = 0;
  return ordered.map((level) => {
    const entry = {
      number: level.number,
      label: level.number === 0 ? 'LL' : (level.label ?? `L${level.number}`),
      name: level.name,
      elevation: Math.round(elevation * 100) / 100,
    };
    elevation += Number(level.height ?? 0);
    return entry;
  });
}

/** Cars per bank and their seeded capacity. */
export const LIFT_BANK_CONFIG = Object.freeze({
  'lift-atrium-north': { units: 2, capacity: 10 },
  'lift-atrium-south': { units: 2, capacity: 10 },
  // The two residential banks: four cars each (approved plan). Bank A runs
  // Lower Level to Roof, Bank B serves Floor 2 to Floor 9.
  'lift-bank-a': { units: 4, capacity: 10 },
  'lift-bank-b': { units: 4, capacity: 10 },
  'lift-west': { units: 2, capacity: 8 },
  'lift-east': { units: 2, capacity: 8 },
  'lift-rear': { units: 1, capacity: 8 },
  'lift-service': { units: 1, capacity: 6 },
  // Approved Floor 1 banks: four cars each, ten people per car. Bank A runs
  // Lower Level to Roof; Bank B serves L2 to Roof only.
  'lift-bank-a': { units: 4, capacity: 10 },
  'lift-bank-b': { units: 4, capacity: 10 },
});

/**
 * Build the six banks: level list, unit rectangles, cars with spawn points and
 * one shell record per car.
 *
 * @returns {{
 *   levels: Array<{ number: number, label: string, name: string, elevation: number }>,
 *   banks: any[],
 *   cars: any[],
 *   shells: any[],
 *   arrivalShells: Record<number, any>,
 * }}
 */
export function createMeridianElevators() {
  const levels = meridianLevels();
  const arrivalShells = {};
  for (const level of levels) {
    arrivalShells[level.number] = arrivalShellForLevel(level.number);
  }
  const banks = [];
  const cars = [];
  const shells = [];

  for (const [bankId, config] of Object.entries(LIFT_BANK_CONFIG)) {
    const core = CORES[bankId];
    if (!core || core.kind !== 'elevator') continue;
    // The geometry validates the floors a core physically sits on; a bank's
    // full service range is declared in `serviceLevels`.
    const stops = core.serviceLevels ?? core.serves;
    const served = levels.filter((level) => stops.includes(level.number));
    if (served.length < 2) continue;
    const target = arrivalShells[served[0].number]?.centre ?? { x: 0, z: 0 };
    const outward = doorFacing(core, target);
    const units = splitCoreIntoUnits(core, config.units, outward);
    const access =
      core.bank === 'service'
        ? { mode: 'staff', private: true }
        : { mode: 'public', private: false };
    const bank = {
      id: core.id,
      name: core.name,
      kind: 'elevator',
      bank: core.bank,
      core: { id: core.id, name: core.name, x: core.x, z: core.z, w: core.w, d: core.d },
      outward,
      units,
      levels: served.map((level) => level.number),
      capacity: config.capacity,
      access,
    };
    banks.push(bank);

    for (let index = 0; index < units.length; index += 1) {
      const unit = index + 1;
      const car = createCar({
        id: `${bankId}-${unit}`,
        bankId,
        name: `${core.name} · Lift ${unit}`,
        unit,
        levels: served,
        capacity: config.capacity,
        floor: served[0].number,
        mode: 'normal',
      });
      attachShellGeometry(car, {
        unit: units[index],
        outward,
        levels: served.map((level) => level.number),
        arrivalCentres: Object.fromEntries(
          served.map((level) => [level.number, arrivalShells[level.number]?.centre ?? null])
        ),
      });
      car.access = access;
      cars.push(car);
      shells.push(
        elevatorShellRecord(car, {
          core: bank.core,
          unit: units[index],
          arrivalShells,
          access,
        })
      );
    }
  }

  return { levels, banks, cars, shells, arrivalShells };
}

/**
 * Integration gate for this module in the Meridian: shells, cars, plan and the
 * existing registry must agree.
 * @returns {string[]}
 */
export function validateMeridianElevators(built = createMeridianElevators()) {
  const problems = validateElevatorShells(built.shells, built.cars, {
    knownShell: (id) => hasShell(id) || Boolean(shellById(id)),
    // The eight cab shells are in the registry: they are the same shells, so
    // they do not collide with themselves.
    registeredCar: (id) => shellById(id)?.vertical === true,
  });
  const bankIds = new Set(built.banks.map((bank) => bank.id));
  for (const car of built.cars) {
    if (!bankIds.has(car.bankId)) problems.push(`${car.id}: unknown bank ${car.bankId}`);
    for (const level of car.levels) {
      const shell = built.arrivalShells[level.number];
      if (!shell) problems.push(`${car.id}: level ${level.label} has no arrival room`);
    }
    if (!car.levels.some((level) => level.number === car.floor)) {
      problems.push(`${car.id}: rests on an unserved floor`);
    }
  }
  // Every served level of every bank must be reachable by that bank's shells.
  for (const shell of built.shells) {
    const levels = new Set(shell.levels);
    const exitTargets = new Set(shell.exits.map((exit) => exit.to));
    for (const level of levels) {
      const arrival = built.arrivalShells[level];
      if (arrival && !exitTargets.has(arrival.id)) {
        problems.push(`${shell.id}: no exit onto ${arrival.id}`);
      }
    }
  }
  return problems;
}
