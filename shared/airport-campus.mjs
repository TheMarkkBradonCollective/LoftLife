/**
 * TheCity International Airport, south of 30th Street.
 *
 * The airfield runs the full length of the lettered avenues (A–Z), past the
 * last numbered street, and stays west of the river. The terminal doors face
 * north, toward a drop-off road that continues an avenue south from 30th.
 * Both the city layout and the Airport Express stop read these numbers.
 */

const SLOPE = 0.42;

function worldFromUZ(u, z) {
  return {
    x: Math.round((u + SLOPE * z) * 100) / 100,
    z: Math.round(z * 100) / 100,
  };
}

/**
 * @param {number[]} uLines lettered avenue centre lines, A through Z
 * @param {number[]} zLines numbered street centre lines, 1st through 30th
 * @param {number[]} uHalfWidths
 * @param {number[]} zHalfWidths
 */
export function buildAirportCampus(uLines, zLines, uHalfWidths, zHalfWidths) {
  const u0 = uLines[0] - uHalfWidths[0] - 2;
  const u1 = uLines[uLines.length - 1] + uHalfWidths[uHalfWidths.length - 1] + 2;
  const southCurb = zLines[zLines.length - 1] + zHalfWidths[zHalfWidths.length - 1];
  const z0 = southCurb + 8;
  const z1 = z0 + 300;
  const termHalfU = 78;
  const eastClearance = termHalfU + 46;
  const avenues = [20, 16, 12, 8];
  let accessIndex = 12;
  for (const index of avenues) {
    const avenueU = uLines[index];
    if (avenueU - termHalfU > u0 + 20 && avenueU + eastClearance < u1 - 4) {
      accessIndex = index;
      break;
    }
  }
  const accessU = uLines[accessIndex];
  const roadHalf = 6;
  const termZ0 = z0 + 42;
  const termZ1 = termZ0 + 46;
  const terminal = {
    u0: accessU - termHalfU,
    u1: accessU + termHalfU,
    z0: termZ0,
    z1: termZ1,
  };
  const runway = {
    u0: u0 + 28,
    u1: u1 - 28,
    z: z1 - 48,
    half: 23,
  };
  const taxiway = {
    u0: runway.u0 + 12,
    u1: runway.u1 - 12,
    z: runway.z - 42,
    half: 11,
  };
  const apron = {
    u0: terminal.u0 - 36,
    u1: terminal.u1 + 28,
    z0: terminal.z1 + 6,
    z1: taxiway.z - taxiway.half - 8,
  };
  const tower = {
    u0: terminal.u1 + 14,
    u1: terminal.u1 + 28,
    z0: terminal.z0 + 6,
    z1: terminal.z0 + 20,
  };
  const hangars = [
    { u0: u0 + 40, u1: u0 + 108, z0: apron.z0 + 4, z1: apron.z0 + 36 },
    { u0: u0 + 116, u1: u0 + 176, z0: apron.z0 + 4, z1: apron.z0 + 32 },
  ];
  const parking = {
    u0: terminal.u0 - 86,
    u1: accessU - roadHalf - 5,
    z0: z0 + 10,
    z1: terminal.z0 - 8,
  };
  const doorU = accessU;
  const doorZ = termZ0;
  const arrival = worldFromUZ(accessU + roadHalf + 1.6, doorZ - 9);
  const door = worldFromUZ(doorU, doorZ);
  const center = worldFromUZ((u0 + u1) / 2, (z0 + z1) / 2);
  const entrance = worldFromUZ(doorU, doorZ - 5);

  return {
    u0,
    u1,
    z0,
    z1,
    southCurb,
    accessIndex,
    accessU,
    roadHalf,
    gateHalf: roadHalf + 3.2,
    terminal,
    doorU,
    doorZ,
    door,
    arrival,
    center,
    entrance,
    runway,
    taxiway,
    apron,
    tower,
    hangars,
    parking,
    solids: [tower, ...hangars],
  };
}

/** Boarding pad on the Y Street access-road sidewalk, just north of the doors. */
export function airportTerminalStop(campus) {
  const boardU = campus.accessU + campus.roadHalf + 1.6;
  const boardZ = campus.doorZ - 7;
  const laneU = campus.accessU + (campus.roadHalf - 1.65);
  const laneZ = boardZ;
  const board = worldFromUZ(boardU, boardZ);
  const lane = worldFromUZ(laneU, laneZ);
  return {
    id: 'air-terminal',
    name: 'Airport Terminal',
    x: board.x,
    z: board.z,
    yaw: -Math.PI / 2,
    laneX: lane.x,
    laneZ: lane.z,
    laneU,
    laneRoadZ: laneZ,
    axis: 'u',
  };
}

/** True when a walker is inside the fence, the terminal, or another solid. */
export function airportCampusBlocks(campus, u, z, radius = 0.28) {
  if (!campus) return false;
  if (u < campus.u0 - radius || u > campus.u1 + radius || z < campus.z0 - radius || z > campus.z1 + radius) {
    return false;
  }
  const fence = 1.15;
  const onNorth = z < campus.z0 + fence;
  const onSouth = z > campus.z1 - fence;
  const onWest = u < campus.u0 + fence;
  const onEast = u > campus.u1 - fence;
  const inGate = onNorth && Math.abs(u - campus.accessU) < campus.gateHalf;
  if ((onNorth || onSouth || onWest || onEast) && !inGate) return true;

  const terminal = campus.terminal;
  const inTerminal =
    u > terminal.u0 - radius &&
    u < terminal.u1 + radius &&
    z > terminal.z0 - radius &&
    z < terminal.z1 + radius;
  const inDoor = Math.abs(u - campus.doorU) < 2.4 && z > campus.doorZ - 2.6 && z < campus.doorZ + 1.4;
  if (inTerminal && !inDoor) return true;

  for (const box of campus.solids) {
    if (u > box.u0 - radius && u < box.u1 + radius && z > box.z0 - radius && z < box.z1 + radius) return true;
  }
  return false;
}
