/**
 * Scheduled LoftLine routes — single source for server, Worker /api/transit, and checks.
 * Stop coordinates use shared street grid (npm run sync:landmarks).
 */
import {
  CITY_U_LINES as U,
  CITY_Z_LINES as Z,
  METRO_LINE_Z,
} from './city-street-lines.mjs';

export const TRANSIT_SLOPE = 0.42;
const SLOPE = TRANSIT_SLOPE;
const M_BUS_OFFSET = 4.4;
const VIADUCT_Z = METRO_LINE_Z;

export const BUS_SPEED = 9;
export const RAIL_SPEED = 16;
export const BUS_DWELL_MS = 4500;
export const RAIL_DWELL_MS = 5500;
export const BUS_SEATS = 6;
export const RAIL_SEATS = 8;

const stop = (id, name, u, z) => ({
  id,
  name,
  x: Math.round((u + SLOPE * z) * 100) / 100,
  z,
});

const LINE_SPECS = [
  {
    id: 'loftline-15',
    label: '15th Street Bus',
    kind: 'bus',
    color: '#39ff14',
    stops: [
      stop('15-l', '15th & L St', U[11], Z[14] - 9.5),
      stop('15-m', '15th & M St', U[12], Z[14] - 9.5),
      stop('15-n', '15th & N St', U[13], Z[14] - 9.5),
      stop('15-p', '15th & P St', U[15], Z[14] - 9.5),
      stop('15-r', '15th & R St', U[17], Z[14] - 9.5),
      stop('15-s', '15th & S St', U[18], Z[14] - 9.5),
    ],
  },
  {
    id: 'loftline-m',
    label: 'M Street Boulevard Bus',
    kind: 'bus',
    color: '#39ff14',
    stops: [
      stop('m-12', 'M St & 12th St', U[12] + M_BUS_OFFSET, Z[11]),
      stop('m-14', 'M St & 14th St', U[12] + M_BUS_OFFSET, Z[13]),
      stop('m-15', 'M St & 15th St', U[12] + M_BUS_OFFSET, Z[14]),
      stop('m-18', 'M St & 18th St', U[12] + M_BUS_OFFSET, Z[17]),
      stop('m-22', 'M St & 22nd St', U[12] + M_BUS_OFFSET, Z[21]),
      stop('m-28', 'M St & 28th St', U[12] + M_BUS_OFFSET, Z[27]),
    ],
  },
  {
    id: 'loftline-loop',
    label: 'Downtown Loop Bus',
    kind: 'bus',
    color: '#22d3ee',
    stops: [
      stop('loop-m12', 'M St & 12th St', U[12], Z[11]),
      stop('loop-m18', 'M St & 18th St', U[12], Z[17]),
      stop('loop-o18', 'O St & 18th St', U[14], Z[17]),
      stop('loop-o12', 'O St & 12th St', U[14], Z[11]),
    ],
  },
  {
    id: 'airport-express',
    label: 'Airport Express Bus',
    kind: 'bus',
    color: '#38bdf8',
    stops: [
      stop('air-central', 'Central Station', U[11], Z[14]),
      stop('air-o15', 'O St & 15th St', U[14], Z[14]),
      stop('air-o20', 'O St & 20th St', U[14], Z[19]),
      stop('air-w20', 'W St & 20th St', U[22], Z[19]),
      stop('air-w28', 'W St & 28th St', U[22], Z[27]),
      stop('air-terminal', 'Airport Terminal', U[23], Z[27]),
    ],
  },
  {
    id: 'rail-green',
    label: 'Green Line · 16th Street Express',
    kind: 'rail',
    color: '#22c55e',
    stops: [
      stop('rail-a', 'A St · 16th Station', U[0], VIADUCT_Z),
      stop('rail-m', 'M St · 16th Station', U[12], VIADUCT_Z),
      stop('rail-q', 'Q St · 16th Station', U[16], VIADUCT_Z),
      stop('rail-u', 'U St · 16th Station', U[20], VIADUCT_Z),
      stop('rail-z', 'Z St · 16th Station', U[25], VIADUCT_Z),
    ],
  },
  {
    id: 'rail-blue',
    label: 'Blue Line · Downtown Crosstown',
    kind: 'rail',
    color: '#3b82f6',
    stops: [
      stop('blue-m', 'M St · 16th Station', U[12], VIADUCT_Z),
      stop('blue-o', 'O St · 16th Station', U[14], VIADUCT_Z),
      stop('blue-p', 'P St · 16th Station', U[15], VIADUCT_Z),
      stop('blue-t', 'T St · 16th Station', U[19], VIADUCT_Z),
      stop('blue-w', 'W St · 16th Station', U[22], VIADUCT_Z),
    ],
  },
];

function withRuntime(line) {
  const bus = line.kind === 'bus';
  return {
    ...line,
    speed: bus ? BUS_SPEED : RAIL_SPEED,
    dwellMs: bus ? BUS_DWELL_MS : RAIL_DWELL_MS,
    seats: bus ? BUS_SEATS : RAIL_SEATS,
    stops: line.stops.map((entry) => ({ ...entry })),
  };
}

export const TRANSIT_LINES = LINE_SPECS.map(withRuntime);