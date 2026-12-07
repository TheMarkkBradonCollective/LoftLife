import * as THREE from 'three';
import type { HotelLobbyHandles, HotelSeat } from './hotelBuilder';
import {
  createWallCutaway,
  registerBoxWallCutaway,
  registerLocalOccluders,
} from './wallCutaway';
import { createLobbyTelevision } from './mediaProps';
import { bathroomLayout } from './bathroomLayout';
import { bathroomGroup } from './bathroomMeshes';
import { createDoorRig, doorsBlockPoint, type DoorRig } from './doorRig';
import { buildInteriorCeiling } from './interiorOcclusion';
import {
  LOBBY_AMENITY_DOOR_X,
  LOBBY_EAST_DOOR_Z,
  LOBBY_RESTROOM_DOOR_Z,
  lobbyDoorStandPoint,
  restroomStandPoint,
} from '../../shared/hotel-door-geometry.mjs';

/**
 * The Niagara Loft Casino & Hotel lobby.
 *
 * A 48 m × 32 m double-height arrival hall (x −24..24, z −16..16) with a 6.3 m
 * ceiling. Reception and concierge run along the west wall, three brass
 * elevators stand on the north wall, the main entrance is on the south wall and
 * the east wall carries the four amenity doors: the casino gaming floor, the
 * food court, the gift & clothing boutique and the back-of-house offices. Two
 * lounge clusters, a business nook and the public restrooms fill the room so
 * every part of the floor plan has a purpose.
 *
 * Door centres come from shared/hotel-door-geometry.mjs, which the shared door
 * domain also reads, so the drawn leaf and the interaction zone cannot drift.
 */

const HALF_X = 24;
const HALF_Z = 16;
const WALL_H = 6.35;
const CEILING_H = WALL_H - 0.04;

/** East-wall amenity doors. `z` is the door centre on x = HALF_X. */
export const LOBBY_AMENITY_DOORS = [
  {
    id: 'lobby:casino',
    z: LOBBY_EAST_DOOR_Z['lobby:casino'],
    label: 'NIAGARA LOFT CASINO',
    sub: 'GAMING FLOOR · OPEN 24 HOURS',
    accent: '#d4af5a',
  },
  {
    id: 'lobby:food-court',
    z: LOBBY_EAST_DOOR_Z['lobby:food-court'],
    label: 'THE FALLS FOOD COURT',
    sub: 'FIVE RESTAURANTS · SHARED SEATING',
    accent: '#e07a3f',
  },
  {
    id: 'lobby:boutique',
    z: LOBBY_EAST_DOOR_Z['lobby:boutique'],
    label: 'THE LOFT BOUTIQUE',
    sub: 'GIFTS · CLOTHING',
    accent: '#c084fc',
  },
  {
    id: 'lobby:offices',
    z: LOBBY_EAST_DOOR_Z['lobby:offices'],
    label: 'CASINO OFFICES',
    sub: 'BACK OF HOUSE · STAFF ONLY',
    accent: '#8aa4b8',
  },
  {
    id: 'lobby:resort-wing',
    z: LOBBY_EAST_DOOR_Z['lobby:resort-wing'],
    label: 'RESORT AMENITIES',
    sub: 'FITNESS · SPA · SALON · LAUNDRY',
    accent: '#8fb79a',
  },
] as const;

/** Lobby restroom footprint (south-east corner). */
export const LOBBY_RESTROOM = { minX: 19.15, minZ: 12.9, maxX: 23.55, maxZ: 15.55 } as const;

function createMarbleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efe8dc';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const dark = (x + y) % 2 === 1;
      ctx.fillStyle = dark ? '#dfd4c2' : '#f4efe5';
      ctx.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
      ctx.strokeStyle = 'rgba(130, 115, 96, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x * 128 + 12, y * 128 + 24);
      ctx.bezierCurveTo(
        x * 128 + 56,
        y * 128 + 42,
        x * 128 + 70,
        y * 128 + 86,
        x * 128 + 114,
        y * 128 + 104
      );
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSignCanvasTexture(
  topText: string,
  subText: string,
  bgColor: string,
  borderColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 384, 128);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 372, 116);
  ctx.fillStyle = '#f7f2e8';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topText, 192, 56);
  ctx.fillStyle = borderColor;
  ctx.font = '600 22px sans-serif';
  ctx.fillText(subText, 192, 96);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function addCast<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cushion(
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number
) {
  const mesh = addCast(new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), mat));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A deep, velvet lobby sofa (2 m). Faces local +Z. */
function buildLobbySofa(): THREE.Group {
  const g = new THREE.Group();
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x265445, roughness: 0.62 });
  const pipedMat = new THREE.MeshStandardMaterial({ color: 0x1b3d32, roughness: 0.7 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af5a,
    roughness: 0.25,
    metalness: 0.85,
  });
  const rail = addCast(new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 0.62), pipedMat));
  rail.position.set(0, 0.2, 0);
  g.add(rail);
  for (const lx of [-0.86, 0.86]) {
    for (const lz of [-0.26, 0.26]) {
      const leg = addCast(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.045, 0.2, 8), brassMat));
      leg.position.set(lx, 0.1, lz);
      g.add(leg);
    }
    const arm = addCast(new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.62, 4, 8), velvetMat));
    arm.rotation.x = Math.PI / 2;
    arm.position.set(lx, 0.48, 0.02);
    g.add(arm);
  }
  for (const lx of [-0.46, 0.46]) {
    g.add(cushion(velvetMat, 0.82, 0.28, 0.72, lx, 0.36, 0.04));
  }
  const back = addCast(new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.46, 0.14), velvetMat));
  back.position.set(0, 0.72, -0.3);
  back.rotation.x = -0.22;
  g.add(back);
  const bolster = addCast(new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 1.5, 4, 8), pipedMat));
  bolster.rotation.z = Math.PI / 2;
  bolster.position.set(0, 0.58, -0.22);
  g.add(bolster);
  return g;
}

/** A rounded club chair. Faces local +Z. */
function buildLobbyChair(): THREE.Group {
  const g = new THREE.Group();
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0x2f5d4d, roughness: 0.64 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af5a,
    roughness: 0.25,
    metalness: 0.85,
  });
  const seat = cushion(velvetMat, 0.72, 0.26, 0.68, 0, 0.38, 0.02);
  g.add(seat);
  const back = addCast(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), velvetMat));
  back.scale.set(1.15, 1.15, 0.42);
  back.position.set(0, 0.7, -0.26);
  back.rotation.x = -0.2;
  g.add(back);
  for (const lx of [-0.34, 0.34]) {
    const arm = addCast(new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.42, 3, 8), velvetMat));
    arm.rotation.x = Math.PI / 2;
    arm.position.set(lx, 0.48, 0.02);
    g.add(arm);
    for (const lz of [-0.24, 0.22]) {
      const leg = addCast(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.28, 8), brassMat));
      leg.position.set(lx, 0.14, lz);
      g.add(leg);
    }
  }
  return g;
}

function addWainscot(
  group: THREE.Group,
  width: number,
  x: number,
  z: number,
  material: THREE.Material,
  alongZ = false
) {
  const panel = new THREE.Mesh(
    alongZ ? new THREE.BoxGeometry(0.06, 1.3, width) : new THREE.BoxGeometry(width, 1.3, 0.06),
    material
  );
  panel.position.set(x, 0.65, z);
  group.add(panel);
  const cap = new THREE.Mesh(
    alongZ ? new THREE.BoxGeometry(0.11, 0.07, width) : new THREE.BoxGeometry(width, 0.07, 0.11),
    new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.3, metalness: 0.6 })
  );
  cap.position.set(x, 1.32, z);
  group.add(cap);
}

function signPanel(
  group: THREE.Group,
  label: string,
  sub: string,
  x: number,
  y: number,
  z: number,
  anisotropy: number,
  rotationY: number,
  accent = '#39ff14'
) {
  const texture = createSignCanvasTexture(label, sub, '#101820', accent, anisotropy);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.55, 0.06),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.35 })
  );
  sign.position.set(x, y, z);
  sign.rotation.y = rotationY;
  group.add(sign);
}

export function buildHotelLobby(maxAnisotropy: number): HotelLobbyHandles {
  const lobbyGroup = new THREE.Group();

  // ── Floor, slab and navigation plane ────────────────────────────────────
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(HALF_X * 2 + 0.8, 0.4, HALF_Z * 2 + 0.8),
    new THREE.MeshStandardMaterial({ color: 0x20232b, roughness: 0.7 })
  );
  slab.position.set(0, -0.21, 0);
  lobbyGroup.add(slab);

  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshStandardMaterial({
      map: createMarbleTexture(maxAnisotropy),
      roughness: 0.24,
      metalness: 0.06,
    })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  lobbyGroup.add(floorMesh);

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  lobbyGroup.add(groundRaycastPlane);

  // ── Materials ───────────────────────────────────────────────────────────
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xebe3d5, roughness: 0.74 });
  const limestoneMat = new THREE.MeshStandardMaterial({ color: 0xd8cdbb, roughness: 0.66 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x4b3120, roughness: 0.45 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af5a,
    roughness: 0.22,
    metalness: 0.86,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff2ff,
    roughness: 0.1,
    transparent: true,
    opacity: 0.4,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffcf7a,
    emissiveIntensity: 1.5,
  });

  // ── South wall: the main entrance stays exactly where it was ────────────
  for (const [x0, x1] of [
    [-HALF_X, -2.7],
    [2.7, HALF_X],
  ] as const) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, WALL_H, 0.26), wallMat);
    seg.position.set((x0 + x1) / 2, WALL_H / 2, HALF_Z + 0.13);
    seg.castShadow = true;
    seg.receiveShadow = true;
    lobbyGroup.add(seg);
    addWainscot(lobbyGroup, x1 - x0, (x0 + x1) / 2, HALF_Z - 0.02, walnutMat);
  }
  // Tall glazed panels either side of the doors, with brass mullions.
  for (const [x0, x1] of [
    [5.2, 11.0],
    [-11.0, -5.2],
    [14.0, 20.0],
    [-20.0, -14.0],
  ] as const) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, 3.6), glassMat);
    pane.position.set((x0 + x1) / 2, 3.15, HALF_Z - 0.16);
    pane.rotation.y = Math.PI;
    lobbyGroup.add(pane);
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 3) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.4, 0.14), brassMat);
      mullion.position.set(x, 2.6, HALF_Z - 0.14);
      lobbyGroup.add(mullion);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.2, 0.16, 0.22), limestoneMat);
    sill.position.set((x0 + x1) / 2, 1.24, HALF_Z - 0.14);
    lobbyGroup.add(sill);
  }
  const entranceHeader = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.9, 0.28), wallMat);
  entranceHeader.position.set(0, 4.8, HALF_Z + 0.13);
  lobbyGroup.add(entranceHeader);

  // ── North wall: three-car elevator bank ─────────────────────────────────
  const elevators = [-6.5, 0, 6.5];
  const elevHalf = 1.3;
  let cursor = -HALF_X - 0.13;
  for (const ex of elevators) {
    const x0 = cursor;
    const x1 = ex - elevHalf;
    if (x1 > x0) {
      const w = x1 - x0;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, 0.26), wallMat);
      seg.position.set((x0 + x1) / 2, WALL_H / 2, -HALF_Z - 0.13);
      seg.castShadow = true;
      seg.receiveShadow = true;
      lobbyGroup.add(seg);
      addWainscot(lobbyGroup, w, (x0 + x1) / 2, -HALF_Z + 0.02, walnutMat);
    }
    cursor = ex + elevHalf;
  }
  {
    const w = HALF_X + 0.13 - cursor;
    if (w > 0) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, 0.26), wallMat);
      seg.position.set(cursor + w / 2, WALL_H / 2, -HALF_Z - 0.13);
      seg.castShadow = true;
      seg.receiveShadow = true;
      lobbyGroup.add(seg);
      addWainscot(lobbyGroup, w, cursor + w / 2, -HALF_Z + 0.02, walnutMat);
    }
  }
  const elevHeader = new THREE.Mesh(new THREE.BoxGeometry(elevators.length * 7.4, 2.2, 0.26), wallMat);
  elevHeader.position.set(0, 5.25, -HALF_Z - 0.13);
  lobbyGroup.add(elevHeader);

  // ── West wall: reception backdrop and glazed upper band ──────────────────
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.26, WALL_H, HALF_Z * 2 + 0.4), wallMat);
  westWall.position.set(-HALF_X - 0.13, WALL_H / 2, 0);
  westWall.castShadow = true;
  westWall.receiveShadow = true;
  lobbyGroup.add(westWall);
  const westGlass = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 7.4), glassMat);
  westGlass.rotation.y = Math.PI / 2;
  westGlass.position.set(-HALF_X - 0.26, 4.6, 8.4);
  lobbyGroup.add(westGlass);
  for (const z of [6.0, 8.4, 10.8]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 8.2, 0.08), brassMat);
    mullion.position.set(-HALF_X - 0.24, 4.5, z);
    lobbyGroup.add(mullion);
  }
  addWainscot(lobbyGroup, HALF_Z * 2, -HALF_X + 0.02, 0, walnutMat, true);

  // ── East wall: casino, food court, boutique and offices doors ────────────
  const doorZs = LOBBY_AMENITY_DOORS.map((door) => door.z);
  const runs: [number, number][] = [];
  let eastCursor = -HALF_Z;
  for (const z of doorZs) {
    runs.push([eastCursor, z - 1.15]);
    eastCursor = z + 1.15;
  }
  runs.push([eastCursor, HALF_Z]);
  for (const [z0, z1] of runs) {
    if (z1 <= z0) continue;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.26, WALL_H, z1 - z0), wallMat);
    seg.position.set(HALF_X + 0.13, WALL_H / 2, (z0 + z1) / 2);
    seg.castShadow = true;
    seg.receiveShadow = true;
    lobbyGroup.add(seg);
  }
  addWainscot(lobbyGroup, HALF_Z * 2, HALF_X - 0.02, 0, walnutMat, true);

  // ── Structural limestone columns ────────────────────────────────────────
  const columns: [number, number][] = [
    [-9.4, -6.2],
    [-9.4, 6.2],
    [9.4, -6.2],
    [9.4, 6.2],
    [-17, -13.4],
    [-17, 12.4],
  ];
  for (const [cx, cz] of columns) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 1.15), limestoneMat);
    base.position.set(cx, 0.275, cz);
    lobbyGroup.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.43, 5.35, 16), limestoneMat);
    shaft.position.set(cx, 3.2, cz);
    shaft.castShadow = true;
    lobbyGroup.add(shaft);
    const capital = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.26, 0.95), brassMat);
    capital.position.set(cx, 5.95, cz);
    lobbyGroup.add(capital);
  }

  // ── Floor finishes ──────────────────────────────────────────────────────
  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.02, 29.4),
    new THREE.MeshStandardMaterial({
      color: 0x7a262c,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  runner.position.set(0, 0.012, -0.4);
  runner.receiveShadow = true;
  lobbyGroup.add(runner);

  // Brass compass rose at the centre of the hall.
  const rose = new THREE.Mesh(
    new THREE.CylinderGeometry(3.5, 3.5, 0.03, 48),
    new THREE.MeshStandardMaterial({ color: 0xd8d0bf, roughness: 0.2, metalness: 0.35 })
  );
  rose.position.set(0, 0.02, 0.2);
  lobbyGroup.add(rose);
  const roseRing = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.08, 8, 64), brassMat);
  roseRing.rotation.x = Math.PI / 2;
  roseRing.position.set(0, 0.045, 0.2);
  lobbyGroup.add(roseRing);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, 2.6), brassMat);
    ray.position.set(Math.sin(angle) * 1.9, 0.04, 0.2 + Math.cos(angle) * 1.9);
    ray.rotation.y = angle;
    lobbyGroup.add(ray);
  }

  // ── Main entrance (south) ───────────────────────────────────────────────
  const streetDoorGroup = new THREE.Group();
  streetDoorGroup.position.set(0, 0, HALF_Z);
  streetDoorGroup.userData.isLobbyStreetDoor = true;
  for (const sx of [-2.55, 2.55]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 4.1, 0.46), walnutMat);
    col.position.set(sx, 2.05, 0);
    streetDoorGroup.add(col);
    const capital = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.58), brassMat);
    capital.position.set(sx, 4.16, 0);
    streetDoorGroup.add(capital);
  }
  const transom = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.38, 0.5), walnutMat);
  transom.position.set(0, 4.0, 0);
  streetDoorGroup.add(transom);
  const exitSignTex = createSignCanvasTexture(
    'MAIN ENTRANCE',
    'M ST & 15TH · MAIN STREET',
    '#0b100e',
    '#39ff14',
    maxAnisotropy
  );
  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.55, 0.08),
    new THREE.MeshStandardMaterial({ map: exitSignTex, roughness: 0.35 })
  );
  exitSign.position.set(0, 4.72, -0.28);
  streetDoorGroup.add(exitSign);

  const streetDoorLeftPivot = new THREE.Group();
  streetDoorLeftPivot.position.set(-2.35, 0, 0);
  const slFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.4, 0.08), walnutMat);
  slFrame.position.set(1.15, 1.7, 0);
  streetDoorLeftPivot.add(slFrame);
  const slGlass = new THREE.Mesh(new THREE.BoxGeometry(1.86, 2.86, 0.1), glassMat);
  slGlass.position.set(1.15, 1.72, 0);
  streetDoorLeftPivot.add(slGlass);
  streetDoorGroup.add(streetDoorLeftPivot);

  const streetDoorRightPivot = new THREE.Group();
  streetDoorRightPivot.position.set(2.35, 0, 0);
  const srFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.4, 0.08), walnutMat);
  srFrame.position.set(-1.15, 1.7, 0);
  streetDoorRightPivot.add(srFrame);
  const srGlass = new THREE.Mesh(new THREE.BoxGeometry(1.86, 2.86, 0.1), glassMat);
  srGlass.position.set(-1.15, 1.72, 0);
  streetDoorRightPivot.add(srGlass);
  streetDoorGroup.add(streetDoorRightPivot);
  lobbyGroup.add(streetDoorGroup);

  // ── Elevator bank (north) ───────────────────────────────────────────────
  let elevatorGroup = new THREE.Group();
  let elevLeftDoor: THREE.Mesh | null = null;
  let elevRightDoor: THREE.Mesh | null = null;
  const elevatorGroups: THREE.Group[] = [];
  elevators.forEach((ex, index) => {
    const group = new THREE.Group();
    group.position.set(ex, 0, -HALF_Z);
    group.userData.isElevator = index === 1;
    group.userData.elevatorIndex = index;

    const back = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 3.1, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0x3b2c20,
        emissive: 0xffd28a,
        emissiveIntensity: 0.18,
        roughness: 0.4,
      })
    );
    back.position.set(0, 1.55, -0.8);
    group.add(back);
    for (const jx of [-1.14, 1.14]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 0.32), brassMat);
      jamb.position.set(jx, 1.6, 0.04);
      group.add(jamb);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.26, 0.34), brassMat);
    top.position.set(0, 3.14, 0.04);
    group.add(top);
    const left = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.9, 0.08), brassMat);
    left.position.set(-0.52, 1.45, 0.02);
    group.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.9, 0.08), brassMat);
    right.position.set(0.52, 1.45, 0.02);
    group.add(right);
    const indicator = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.32, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x39ff14,
        emissive: 0x39ff14,
        emissiveIntensity: 1.2,
      })
    );
    indicator.position.set(0, 3.5, 0.12);
    group.add(indicator);
    if (index === 1) {
      elevatorGroup = group;
      elevLeftDoor = left;
      elevRightDoor = right;
    }
    elevatorGroups.push(group);
    lobbyGroup.add(group);
  });

  const elevSignTex = createSignCanvasTexture(
    'ELEVATORS',
    'LEVELS 1–9 · SUITES 3–8',
    '#0b100e',
    '#39ff14',
    maxAnisotropy
  );
  const elevSign = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 0.7, 0.08),
    new THREE.MeshStandardMaterial({ map: elevSignTex, roughness: 0.3 })
  );
  elevSign.position.set(0, 4.0, -HALF_Z + 0.14);
  lobbyGroup.add(elevSign);

  const callPlate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.06), brassMat);
  callPlate.position.set(1.52, 1.24, -HALF_Z + 0.16);
  lobbyGroup.add(callPlate);
  const callBtn = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0x39ff14,
      emissive: 0x39ff14,
      emissiveIntensity: 1.6,
    })
  );
  callBtn.position.set(1.52, 1.24, -HALF_Z + 0.2);
  lobbyGroup.add(callBtn);

  // ── Reception (west) ────────────────────────────────────────────────────
  const desk = new THREE.Group();
  desk.position.set(-21.2, 0, -1.0);
  const deskBase = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.0, 10.2), walnutMat);
  deskBase.position.y = 0.5;
  deskBase.castShadow = true;
  desk.add(deskBase);
  for (const sz of [-4.9, -1.6, 1.6, 4.9]) {
    for (const sx of [-0.4, 0.4]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 1.06, 10), walnutMat);
      leg.position.set(sx, 0.52, sz);
      leg.castShadow = true;
      desk.add(leg);
    }
  }
  const deskTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.09, 10.7),
    new THREE.MeshStandardMaterial({ color: 0xf0e9dc, roughness: 0.22 })
  );
  deskTop.position.y = 1.12;
  desk.add(deskTop);
  for (const sz of [-3.4, 0, 3.4]) {
    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.42, 0.66),
      new THREE.MeshStandardMaterial({ color: 0x101720, roughness: 0.35 })
    );
    monitor.position.set(0.3, 1.45, sz);
    desk.add(monitor);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x2a6f9e, emissive: 0x1d5c86, emissiveIntensity: 0.6 })
    );
    screen.rotation.y = -Math.PI / 2;
    screen.position.set(0.24, 1.46, sz);
    desk.add(screen);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.17, 12), bulbMat);
    lamp.position.set(-0.14, 1.38, sz);
    desk.add(lamp);
    const terminal = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.06, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x151a1f })
    );
    terminal.position.set(0.32, 1.19, sz - 0.6);
    desk.add(terminal);
  }
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.12, 0.1, 12), brassMat);
  bell.position.set(0.32, 1.22, 4.4);
  desk.add(bell);
  lobbyGroup.add(desk);

  const cubby = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.1, 9.4), walnutMat);
  cubby.position.set(-23.55, 2.4, -1.0);
  lobbyGroup.add(cubby);
  for (let i = 0; i < 40; i++) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.3, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x2a1d13, roughness: 0.6 })
    );
    slot.position.set(-23.38, 1.45 + row * 0.42, -4.9 + col * 0.87);
    lobbyGroup.add(slot);
  }
  const crest = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.3, metalness: 0.55 })
  );
  crest.rotation.y = Math.PI / 2;
  crest.position.set(-23.36, 4.65, -1.0);
  lobbyGroup.add(crest);

  // Concierge desk on the north-west run.
  const concierge = new THREE.Group();
  concierge.position.set(-21.4, 0, -11.6);
  const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.0, 4.2), walnutMat);
  cBody.position.y = 0.5;
  cBody.castShadow = true;
  concierge.add(cBody);
  const cTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.08, 4.6),
    new THREE.MeshStandardMaterial({ color: 0xefe8dc, roughness: 0.2 })
  );
  cTop.position.y = 1.1;
  concierge.add(cTop);
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x2f6b8a, roughness: 0.35, metalness: 0.25 })
  );
  globe.position.set(-0.1, 1.52, -1.4);
  concierge.add(globe);
  const scale = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.46), brassMat);
  scale.position.set(0, 1.18, 1.3);
  concierge.add(scale);
  lobbyGroup.add(concierge);
  signPanel(lobbyGroup, 'RECEPTION', 'CHECK-IN · KEYS', -23.3, 4.4, 0.6, maxAnisotropy, Math.PI / 2, '#d49a45');
  signPanel(lobbyGroup, 'CONCIERGE', 'TOURS · TICKETS', -23.3, 3.7, -11.6, maxAnisotropy, Math.PI / 2, '#d49a45');

  // ── Business centre (south-west) ────────────────────────────────────────
  for (const [x, z] of [
    [-20.2, 9.6],
    [-16.6, 9.6],
  ] as const) {
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.1), walnutMat);
    deskTop.position.set(x, 0.74, z);
    lobbyGroup.add(deskTop);
    for (const lx of [-1.1, 1.1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.7, 0.95), brassMat);
      leg.position.set(x + lx, 0.37, z);
      lobbyGroup.add(leg);
    }
    const chair = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.08, 0.56),
      new THREE.MeshStandardMaterial({ color: 0x2f3a44 })
    );
    chair.position.set(x, 0.46, z + 1.0);
    lobbyGroup.add(chair);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x1d5c86, emissive: 0x1d5c86, emissiveIntensity: 0.5 })
    );
    screen.position.set(x, 1.06, z - 0.5);
    screen.rotation.y = Math.PI;
    lobbyGroup.add(screen);
  }
  signPanel(lobbyGroup, 'BUSINESS CENTRE', 'PRINT · MEETINGS', -18.4, 3.6, 15.7, maxAnisotropy, Math.PI, '#38bdf8');

  // ── Fireside lounge (north-east) ────────────────────────────────────────
  const fireplace = new THREE.Group();
  fireplace.position.set(22.9, 0, -7);
  const mantel = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.3, 4.0), limestoneMat);
  mantel.position.y = 1.15;
  fireplace.add(mantel);
  const fireBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.95, 2.1),
    new THREE.MeshStandardMaterial({
      color: 0xff9a3c,
      emissive: 0xff7a1e,
      emissiveIntensity: 1.4,
    })
  );
  fireBox.position.set(-0.4, 0.7, 0);
  fireplace.add(fireBox);
  const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 4.4), limestoneMat);
  hearth.position.set(-0.3, 0.07, 0);
  fireplace.add(hearth);
  lobbyGroup.add(fireplace);

  // ── The lobby's espresso cart ───────────────────────────────────────────
  const cart = new THREE.Group();
  cart.position.set(-17.6, 0, 3.6);
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 1.0), walnutMat);
  cartBody.position.y = 0.53;
  cart.add(cartBody);
  const cartTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 0.08, 1.15),
    new THREE.MeshStandardMaterial({ color: 0xe6ddcb, roughness: 0.3 })
  );
  cartTop.position.y = 1.1;
  cart.add(cartTop);
  const espresso = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.62, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x9aa3a8, roughness: 0.25, metalness: 0.7 })
  );
  espresso.position.set(-0.5, 1.44, 0);
  cart.add(espresso);
  const pastryCase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.62), glassMat);
  pastryCase.position.set(0.5, 1.36, 0);
  cart.add(pastryCase);
  const cartSignTex = createSignCanvasTexture('LOFT COFFEE', 'ESPRESSO · PASTRY', '#101820', '#d49a45', maxAnisotropy);
  const cartSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.46, 0.06),
    new THREE.MeshStandardMaterial({ map: cartSignTex, roughness: 0.35 })
  );
  cartSign.position.set(0, 2.5, -0.5);
  cart.add(cartSign);
  lobbyGroup.add(cart);

  // ── Seating ─────────────────────────────────────────────────────────────
  const seats: HotelSeat[] = [];
  const loungeSeating: {
    id: string;
    label: string;
    x: number;
    z: number;
    yaw: number;
    approach: { x: number; z: number };
    kind: 'sofa' | 'chair';
  }[] = [
    // Centre conversation cluster.
    { id: 'lobby_centre_sofa_n', label: 'Atrium Sofa', x: -3.4, z: -3.4, yaw: 0, approach: { x: -3.4, z: -1.7 }, kind: 'sofa' },
    { id: 'lobby_centre_sofa_s', label: 'Atrium Sofa', x: -3.4, z: 3.4, yaw: Math.PI, approach: { x: -3.4, z: 1.7 }, kind: 'sofa' },
    // Fireside cluster.
    { id: 'lobby_fire_sofa', label: 'Fireside Sofa', x: 18.6, z: -7, yaw: Math.PI / 2, approach: { x: 20.1, z: -7 }, kind: 'sofa' },
    { id: 'lobby_fire_chair_n', label: 'Fireside Club Chair', x: 20.6, z: -10.0, yaw: 0, approach: { x: 20.6, z: -8.8 }, kind: 'chair' },
    { id: 'lobby_fire_chair_s', label: 'Fireside Club Chair', x: 20.6, z: -4.0, yaw: Math.PI, approach: { x: 20.6, z: -5.2 }, kind: 'chair' },
    // South-west window lounge.
    { id: 'lobby_window_sofa', label: 'Window Sofa', x: -12.5, z: 12.4, yaw: Math.PI, approach: { x: -12.5, z: 11.0 }, kind: 'sofa' },
    { id: 'lobby_window_chair_w', label: 'Lobby Club Chair', x: -15.6, z: 10.4, yaw: Math.PI / 2, approach: { x: -14.3, z: 10.4 }, kind: 'chair' },
    { id: 'lobby_window_chair_e', label: 'Lobby Club Chair', x: -9.4, z: 10.4, yaw: -Math.PI / 2, approach: { x: -10.7, z: 10.4 }, kind: 'chair' },
    // Reception waiting pair.
    { id: 'lobby_wait_chair_n', label: 'Reception Club Chair', x: -18.8, z: -6.4, yaw: -Math.PI / 2, approach: { x: -17.5, z: -6.4 }, kind: 'chair' },
    { id: 'lobby_wait_chair_s', label: 'Reception Club Chair', x: -18.8, z: -3.6, yaw: -Math.PI / 2, approach: { x: -17.5, z: -3.6 }, kind: 'chair' },
    // Boutique-side pair.
    { id: 'lobby_boutique_chair_n', label: 'Boutique Club Chair', x: 18.6, z: 10.6, yaw: 0, approach: { x: 18.6, z: 9.4 }, kind: 'chair' },
    { id: 'lobby_boutique_chair_s', label: 'Boutique Club Chair', x: 21.0, z: 10.6, yaw: 0, approach: { x: 21.0, z: 9.4 }, kind: 'chair' },
  ];

  for (const spec of loungeSeating) {
    const furniture = spec.kind === 'sofa' ? buildLobbySofa() : buildLobbyChair();
    furniture.position.set(spec.x, 0, spec.z);
    furniture.rotation.y = spec.yaw;
    furniture.userData.hotelSeatId = spec.id;
    lobbyGroup.add(furniture);
    seats.push({
      id: spec.id,
      label: spec.label,
      mesh: furniture,
      seatPos: { x: spec.x, y: 0.44, z: spec.z },
      approachPos: spec.approach,
      facingYaw: spec.yaw,
    });
  }

  // Rugs and coffee tables anchor each seating group.
  for (const [x, z, w, d, color] of [
    [-3.4, 0, 8.0, 8.6, 0x24483c],
    [19.6, -7, 6.4, 7.4, 0x3a2f46],
    [-12.5, 10.8, 8.2, 4.6, 0x4a3a2a],
    [-18.8, -5, 3.6, 4.4, 0x3d3348],
  ] as const) {
    const border = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 0.35, d + 0.35),
      new THREE.MeshStandardMaterial({ color: 0xb99a5e, roughness: 0.86 })
    );
    border.rotation.x = -Math.PI / 2;
    border.position.set(x, 0.012, z);
    lobbyGroup.add(border);
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.94 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(x, 0.014, z);
    rug.receiveShadow = true;
    lobbyGroup.add(rug);
  }

  for (const [x, z, radius] of [
    [-3.4, 0, 0.95],
    [20.0, -7, 0.8],
    [-12.5, 9.6, 0.7],
    [-18.8, -5, 0.45],
    [19.8, 10.6, 0.45],
  ] as const) {
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.42, 20),
      new THREE.MeshStandardMaterial({ color: 0xefe8dc, roughness: 0.2 })
    );
    table.position.set(x, 0.21, z);
    table.castShadow = true;
    lobbyGroup.add(table);
  }

  // Floor lamps at the lounge corners.
  for (const [x, z] of [
    [22.4, -12.6],
    [-7.4, -2.0],
    [-16.4, 14.2],
    [16.6, 12.6],
  ] as const) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.7, 10), brassMat);
    stem.position.set(x, 0.85, z);
    lobbyGroup.add(stem);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.32, 0.4, 14),
      new THREE.MeshStandardMaterial({
        color: 0xffe8c2,
        emissive: 0xffc477,
        emissiveIntensity: 0.9,
        roughness: 0.6,
      })
    );
    shade.position.set(x, 1.82, z);
    lobbyGroup.add(shade);
  }

  // ── Amenity doors on the east wall ──────────────────────────────────────
  const lobbyDoors: DoorRig[] = [];
  for (const item of LOBBY_AMENITY_DOORS) {
    const rig = createDoorRig({
      id: item.id,
      style: 'amenity',
      width: 1.7,
      height: 2.9,
      hinge: 'left',
      swing: -1,
      frameColor: 0x4b3120,
      leafColor: 0x4b3120,
      label: item.label,
    });
    rig.group.position.set(LOBBY_AMENITY_DOOR_X, 0, item.z);
    rig.group.rotation.y = -Math.PI / 2;
    const stand = lobbyDoorStandPoint(item.z);
    rig.setInteractionPoint(stand.x, stand.z, 3.0);
    rig.setState(false, false, true);
    lobbyGroup.add(rig.group);
    lobbyDoors.push(rig);

    signPanel(
      lobbyGroup,
      item.label,
      item.sub,
      HALF_X - 0.24,
      3.75,
      item.z,
      maxAnisotropy,
      -Math.PI / 2,
      item.accent
    );
  }

  // ── Public restroom (south-east corner) ─────────────────────────────────
  const restroomLayout = bathroomLayout({
    kind: 'public',
    minX: LOBBY_RESTROOM.minX,
    minZ: LOBBY_RESTROOM.minZ,
    maxX: LOBBY_RESTROOM.maxX,
    maxZ: LOBBY_RESTROOM.maxZ,
    door: 'w',
    doorLeaf: false,
  });
  const restroomBath = bathroomGroup(restroomLayout);
  restroomBath.userData.zoneId = 'city/hotel/lobby/bath';
  restroomBath.userData.zone = {
    id: 'city/hotel/lobby/bath',
    parent: 'city/hotel/lobby',
    ...restroomLayout.bounds,
    ceiling: restroomLayout.ceiling,
  };
  lobbyGroup.add(restroomBath);

  const restroomDoor = createDoorRig({
    id: 'lobby:restrooms',
    style: 'bathroom',
    width: 0.95,
    height: 2.1,
    hinge: 'left',
    swing: 1,
    frameColor: 0xc9c0b2,
    leafColor: 0xece6dc,
    label: 'Public Restrooms',
  });
  const restroomDoorZ = LOBBY_RESTROOM_DOOR_Z;
  restroomDoor.group.position.set(LOBBY_RESTROOM.minX - 0.01, 0, restroomDoorZ);
  restroomDoor.group.rotation.y = Math.PI / 2;
  const restroomStand = restroomStandPoint(restroomDoorZ);
  restroomDoor.setInteractionPoint(restroomStand.x, restroomStand.z, 2.8);
  restroomDoor.setState(false, false, true);
  lobbyGroup.add(restroomDoor.group);
  lobbyDoors.push(restroomDoor);
  signPanel(
    lobbyGroup,
    'RESTROOMS',
    'LOBBY · SOUTH EAST',
    LOBBY_RESTROOM.minX - 0.35,
    2.75,
    LOBBY_RESTROOM.minZ + 0.2,
    maxAnisotropy,
    -Math.PI / 2,
    '#38bdf8'
  );

  // ── Lobby directory beside the elevators ────────────────────────────────
  signPanel(
    lobbyGroup,
    'LOBBY DIRECTORY',
    'CASINO · FOOD COURT · BOUTIQUE · OFFICES',
    9.6,
    3.4,
    -HALF_Z + 0.16,
    maxAnisotropy,
    0,
    '#d4af5a'
  );

  // ── Ceiling ─────────────────────────────────────────────────────────────
  const lobbyCeiling = buildInteriorCeiling({
    width: HALF_X * 2 - 0.3,
    depth: HALF_Z * 2 - 0.3,
    height: CEILING_H,
    lights: 10,
    color: 0xefe8dc,
  });
  lobbyGroup.add(lobbyCeiling);

  // ── Lighting, art and planting ──────────────────────────────────────────
  for (const [x, z] of [
    [0, -5.2],
    [0, 6.4],
    [-13.4, 0.2],
    [12.6, 0.2],
  ] as const) {
    const chandelier = new THREE.Group();
    chandelier.position.set(x, 5.7, z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.055, 10, 36), brassMat);
    ring.rotation.x = Math.PI / 2;
    chandelier.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.045, 10, 30), brassMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.y = -0.22;
    chandelier.add(inner);
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), bulbMat);
      bulb.position.set(Math.cos(angle) * 1.6, 0.1, Math.sin(angle) * 1.6);
      chandelier.add(bulb);
    }
    lobbyGroup.add(chandelier);
  }

  const sconceSpots: [number, number, number][] = [
    [-9.4, -15.8, 0],
    [9.4, -15.8, 0],
    [-23.8, -6.0, Math.PI / 2],
    [-23.8, 5.2, Math.PI / 2],
    [23.8, -14.2, -Math.PI / 2],
    [23.8, 1.8, -Math.PI / 2],
    [23.8, 10.6, -Math.PI / 2],
    [-8.4, 15.8, Math.PI],
    [8.4, 15.8, Math.PI],
    [-19.4, 15.8, Math.PI],
    [19.0, 15.8, Math.PI],
  ];
  for (const [sx, sz, ry] of sconceSpots) {
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.09), brassMat);
    backplate.position.set(sx, 3.0, sz);
    backplate.rotation.y = ry;
    lobbyGroup.add(backplate);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.36, 10), bulbMat);
    shade.position.set(sx, 3.16, sz);
    lobbyGroup.add(shade);
  }

  const artColors = [0x8d6b45, 0x3f5e6b, 0x6b4f63, 0x5b6b4a, 0xa8743f];
  for (let i = 0; i < 5; i++) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 1.7, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x201a15, roughness: 0.5 })
    );
    frame.position.set(-23.72, 3.4, 4.2 + i * 1.55);
    lobbyGroup.add(frame);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 1.5),
      new THREE.MeshStandardMaterial({ color: artColors[i % artColors.length], roughness: 0.85 })
    );
    art.rotation.y = Math.PI / 2;
    art.position.set(-23.66, 3.4, 4.2 + i * 1.55);
    lobbyGroup.add(art);
  }
  for (let i = 0; i < 3; i++) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 1.4, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x201a15, roughness: 0.5 })
    );
    frame.position.set(23.72, 3.3, -14.2 + i * 1.5);
    lobbyGroup.add(frame);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 1.25),
      new THREE.MeshStandardMaterial({ color: artColors[(i + 2) % artColors.length], roughness: 0.85 })
    );
    art.rotation.y = -Math.PI / 2;
    art.position.set(23.66, 3.3, -14.2 + i * 1.5);
    lobbyGroup.add(art);
  }

  const potMat = new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.3, metalness: 0.5 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e4c, roughness: 0.75 });
  const palmSpots: [number, number][] = [
    [-23.0, -14.8],
    [-23.0, 14.8],
    [23.0, 14.8],
    [23.2, -15.0],
    [2.9, -15.0],
    [-3.0, 15.0],
    [15.4, -13.6],
    [-6.6, 14.8],
    [14.6, 14.8],
    [23.0, 4.6],
    [23.0, -6.0],
  ];
  for (const [px, pz] of palmSpots) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.72, 14), potMat);
    pot.position.set(px, 0.36, pz);
    lobbyGroup.add(pot);
    const frond = new THREE.Mesh(new THREE.IcosahedronGeometry(0.86, 1), leafMat);
    frond.position.set(px, 1.38, pz);
    lobbyGroup.add(frond);
    const frond2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 1), leafMat);
    frond2.position.set(px + 0.4, 1.84, pz - 0.24);
    lobbyGroup.add(frond2);
  }

  // Grand floral arrangement under the compass rose.
  const centerTable = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.0, 0.86, 28),
    new THREE.MeshStandardMaterial({ color: 0xefe8dc, roughness: 0.24 })
  );
  centerTable.position.set(3.0, 0.43, 0.2);
  centerTable.castShadow = true;
  lobbyGroup.add(centerTable);
  const vase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.36, 0.56, 16),
    new THREE.MeshStandardMaterial({ color: 0x3f5e6b, roughness: 0.35 })
  );
  vase.position.set(3.0, 1.14, 0.2);
  lobbyGroup.add(vase);
  for (let i = 0; i < 11; i++) {
    const angle = (i / 11) * Math.PI * 2;
    const bloom = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 6),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0xc76a7a : 0xe8c17a, roughness: 0.7 })
    );
    bloom.position.set(
      3.0 + Math.cos(angle) * 0.34,
      1.58 + (i % 3) * 0.09,
      0.2 + Math.sin(angle) * 0.34
    );
    lobbyGroup.add(bloom);
  }

  // Bell stand and luggage cart for arrival theatre.
  const bellStand = new THREE.Group();
  bellStand.position.set(5.4, 0, 13.4);
  const cartBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.9), brassMat);
  cartBase.position.y = 0.2;
  bellStand.add(cartBase);
  for (const [bx, bz] of [
    [-0.62, -0.34],
    [0.62, -0.34],
    [-0.62, 0.34],
    [0.62, 0.34],
  ] as const) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10), walnutMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(bx, 0.11, bz);
    bellStand.add(wheel);
  }
  const bag1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.46, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x6b3f33, roughness: 0.6 })
  );
  bag1.position.set(-0.28, 0.5, 0);
  bellStand.add(bag1);
  const bag2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.32, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x2f4436, roughness: 0.6 })
  );
  bag2.position.set(0.4, 0.44, 0);
  bellStand.add(bag2);
  lobbyGroup.add(bellStand);

  const clock = new THREE.Group();
  clock.position.set(-23.0, 0, 13.0);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.5), walnutMat);
  plinth.position.y = 0.07;
  clock.add(plinth);
  const clockBody = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.0, 0.32), walnutMat);
  clockBody.position.y = 1.14;
  clockBody.castShadow = true;
  clock.add(clockBody);
  const hood = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    walnutMat
  );
  hood.scale.set(0.85, 1, 0.7);
  hood.position.y = 2.12;
  clock.add(hood);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), brassMat);
  finial.position.y = 2.46;
  clock.add(finial);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 24),
    new THREE.MeshStandardMaterial({ color: 0xf5efe0, roughness: 0.4 })
  );
  clockFace.rotation.y = Math.PI / 2;
  clockFace.position.set(0.25, 1.8, 0);
  clock.add(clockFace);
  for (const [len, rot] of [
    [0.14, -0.6],
    [0.18, 2.1],
  ] as const) {
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.012, len, 0.012), brassMat);
    hand.position.set(0.27, 1.8 + Math.cos(rot) * len * 0.35, Math.sin(rot) * len * 0.35);
    hand.rotation.x = rot;
    clock.add(hand);
  }
  const pendulumRod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.8, 6), brassMat);
  pendulumRod.position.set(0.23, 0.95, 0);
  clock.add(pendulumRod);
  const bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), brassMat);
  bob.position.set(0.23, 0.54, 0);
  clock.add(bob);
  lobbyGroup.add(clock);

  // Lobby television, moved clear of the reception run.
  const television = createLobbyTelevision();
  television.position.set(-13.4, 0, -15.2);
  television.rotation.y = Math.PI;
  lobbyGroup.add(television);

  // No simulated hotel staff or NPCs; hotel services are handled through the UI.
  const npcs: HotelLobbyHandles['npcs'] = [];

  const elevatorPos = { x: 0, z: -14.2 };
  const streetDoorPos = { x: 0, z: 15.1 };

  // ── Collision ───────────────────────────────────────────────────────────
  const blockers: { x: number; z: number; hw: number; hd: number }[] = [
    { x: -21.2, z: -1.0, hw: 1.0, hd: 5.6 },
    { x: -23.4, z: -1.0, hw: 0.5, hd: 5.0 },
    { x: -21.4, z: -11.6, hw: 0.95, hd: 2.4 },
    { x: -20.2, z: 9.6, hw: 1.35, hd: 0.75 },
    { x: -16.6, z: 9.6, hw: 1.35, hd: 0.75 },
    { x: 22.9, z: -7, hw: 0.8, hd: 2.3 },
    { x: -17.6, z: 3.6, hw: 1.15, hd: 0.75 },
    { x: -3.4, z: 0, hw: 1.05, hd: 1.05 },
    { x: 20.0, z: -7, hw: 0.9, hd: 0.9 },
    { x: -12.5, z: 9.6, hw: 0.8, hd: 0.8 },
    { x: -18.8, z: -5, hw: 0.55, hd: 0.55 },
    { x: 19.8, z: 10.6, hw: 0.55, hd: 0.55 },
    { x: 3.0, z: 0.2, hw: 1.25, hd: 1.25 },
    { x: 5.4, z: 13.4, hw: 0.95, hd: 0.6 },
    { x: -23.0, z: 13.0, hw: 0.5, hd: 0.45 },
    ...restroomLayout.blocks,
  ];
  for (const spec of loungeSeating) {
    blockers.push({
      x: spec.x,
      z: spec.z,
      hw: spec.kind === 'sofa' ? 1.25 : 0.58,
      hd: spec.kind === 'sofa' ? 0.6 : 0.58,
    });
  }
  for (const [cx, cz] of columns) {
    blockers.push({ x: cx, z: cz, hw: 0.62, hd: 0.62 });
  }
  for (const [px, pz] of palmSpots) {
    blockers.push({ x: px, z: pz, hw: 0.6, hd: 0.6 });
  }

  // Every lobby amenity door now has a real interior behind it, so each
  // doorway keeps its walkable threshold strip.
  const doorCorridors = LOBBY_AMENITY_DOORS.map((door) => door.z);
  const restroomCorridorZ = restroomDoorZ;

  function updateLobby(elapsed: number, delta: number, px: number, pz: number) {
    const dk = 1 - Math.exp(-9 * delta);

    // Residential elevator doors part as the player reaches the bank.
    const elevDist = Math.min(
      ...elevators.map((ex) => Math.hypot(px - ex, pz - (-HALF_Z + 0.9)))
    );
    const slide = elevDist < 2.8 ? 1.04 : 0;
    if (elevLeftDoor) {
      elevLeftDoor.position.x = THREE.MathUtils.lerp(elevLeftDoor.position.x, -0.52 - slide, dk);
    }
    if (elevRightDoor) {
      elevRightDoor.position.x = THREE.MathUtils.lerp(elevRightDoor.position.x, 0.52 + slide, dk);
    }

    // Street entrance leaves swing apart on approach.
    const streetDist = Math.hypot(px, pz - HALF_Z);
    const doorAng = streetDist < 3.0 ? 1.2 : 0;
    streetDoorLeftPivot.rotation.y = THREE.MathUtils.lerp(
      streetDoorLeftPivot.rotation.y,
      -doorAng,
      dk
    );
    streetDoorRightPivot.rotation.y = THREE.MathUtils.lerp(
      streetDoorRightPivot.rotation.y,
      doorAng,
      dk
    );
    void elapsed;
  }

  const lobbyWallCut = createWallCutaway();
  lobbyWallCut.register('south', streetDoorGroup);
  lobbyWallCut.register('north', ...elevatorGroups);
  registerLocalOccluders(lobbyWallCut, lobbyGroup, HALF_X, HALF_Z);
  registerBoxWallCutaway(
    lobbyWallCut,
    lobbyGroup,
    HALF_X,
    HALF_Z,
    new Set([groundRaycastPlane, floorMesh, slab])
  );

  function isWalkable(x: number, z: number, radius = 0.28): boolean {
    const allowStreetCorridor = Math.abs(x) < 2.45 && z >= 15.0 && z <= 16.6;
    const allowElevatorCorridor = elevators.some(
      (ex) => Math.abs(x - ex) < 1.4 && z <= -14.5 && z >= -16.6
    );
    const allowDoorCorridor = doorCorridors.some(
      (dz) => Math.abs(z - dz) < 0.95 && x >= HALF_X - 1.6 && x <= HALF_X + 0.5
    );
    const allowRestroom =
      x > LOBBY_RESTROOM.minX - 1.2 &&
      x < LOBBY_RESTROOM.maxX + 0.1 &&
      z > LOBBY_RESTROOM.minZ - 0.3 &&
      z < LOBBY_RESTROOM.maxZ - 0.4;
    if (
      !allowStreetCorridor &&
      !allowElevatorCorridor &&
      !allowDoorCorridor &&
      !allowRestroom &&
      (x < -HALF_X + 0.75 + radius ||
        x > HALF_X - 0.75 - radius ||
        z < -HALF_Z + 0.8 + radius ||
        z > HALF_Z - 0.7 - radius)
    ) {
      return false;
    }
    // A closed leaf blocks its own threshold; the interaction opens it.
    if (doorsBlockPoint(lobbyDoors, x, z, radius)) return false;
    if (allowStreetCorridor || allowElevatorCorridor || allowRestroom) return true;
    if (allowDoorCorridor) {
      // Only the open doorway is passable, and only through its own corridor.
      const nearest = doorCorridors.find((dz) => Math.abs(z - dz) < 0.95);
      if (nearest !== undefined && Math.abs(z - nearest) < 0.95) return true;
    }
    for (const blocker of blockers) {
      if (
        Math.abs(x - blocker.x) < blocker.hw + radius &&
        Math.abs(z - blocker.z) < blocker.hd + radius
      ) {
        return false;
      }
    }
    return true;
  }

  void restroomCorridorZ;

  return {
    lobbyGroup,
    groundRaycastPlane,
    elevatorGroup,
    streetDoorGroup,
    elevLeftDoor: elevLeftDoor as unknown as THREE.Mesh,
    elevRightDoor: elevRightDoor as unknown as THREE.Mesh,
    streetDoorLeftPivot,
    streetDoorRightPivot,
    elevatorPos,
    streetDoorPos,
    seats,
    npcs,
    interactiveDoors: lobbyDoors,
    ceilings: [lobbyCeiling],
    updateLobby,
    isWalkable,
    setWallCutaway: lobbyWallCut.setWallCutaway,
  };
}
