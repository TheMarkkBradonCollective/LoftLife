import * as THREE from 'three';
import {
  GUEST_FLOOR,
  HOUSEKEEPING_FLOOR,
  roomNumberForSlot,
  roomRangeLabel,
  roomsOnFloor,
} from '../../shared/hotel-layout.mjs';

import type { ActiveResident } from './types';
import type { AvatarRig } from './avatar';
import {
  createWallCutaway,
  registerBoxWallCutaway,
  registerLocalOccluders,
  type WallCutState,
} from './wallCutaway';
import { createDoorRig, doorsBlockPoint, type DoorRig } from './doorRig';
import { buildInteriorCeiling } from './interiorOcclusion';
import {
  housekeepingDoorId,
  suiteDoorId,
} from '../../shared/doors.mjs';
import {
  HALLWAY_DOOR_X,
  hallwayDoorStandPoint,
} from '../../shared/hotel-door-geometry.mjs';

export interface HotelSeat {
  id: string;
  label: string;
  mesh: THREE.Group;
  seatPos: { x: number; y: number; z: number };
  approachPos: { x: number; z: number };
  facingYaw: number;
}

export interface HotelNpc {
  id: string;
  name: string;
  greeting: string;
  rig: AvatarRig;
  x: number;
  z: number;
  yaw: number;
  greetTimer: number;
}

export interface HotelLobbyHandles {
  lobbyGroup: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  elevatorGroup: THREE.Group;
  streetDoorGroup: THREE.Group;
  elevLeftDoor: THREE.Mesh;
  elevRightDoor: THREE.Mesh;
  streetDoorLeftPivot: THREE.Group;
  streetDoorRightPivot: THREE.Group;
  elevatorPos: { x: number; z: number };
  streetDoorPos: { x: number; z: number };
  seats: HotelSeat[];
  npcs: HotelNpc[];
  /** Physical, interactive doors (amenities + restroom). */
  interactiveDoors: DoorRig[];
  /** Real ceiling geometry, faded by the interior occlusion system. */
  ceilings: THREE.Object3D[];
  updateLobby: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: WallCutState) => void;
}

export interface HallwayDoorSlot {
  index: number;
  x: number;
  z: number;
  roomNumber: string;
  side: 'north' | 'south' | 'end';
  /** Floor 7's east-end door is the housekeeping room, not a suite. */
  kind: 'suite' | 'housekeeping';
  resident: ActiveResident | null;
  isPlayerSuite: boolean;
  unlocked: boolean;
  /** Universal door id, refreshed by setFloorState (`suite-entry:<room>`). */
  doorId: string;
  doorGroup: THREE.Group;
  doorPivot: THREE.Group;
  doorRig: DoorRig;
  ledMat: THREE.MeshStandardMaterial;
  plaqueMat: THREE.MeshStandardMaterial;
  plaqueTex: THREE.CanvasTexture;
}

export interface HotelHallwayHandles {
  hallwayGroup: THREE.Group;
  groundRaycastPlane: THREE.Mesh;
  elevatorGroup: THREE.Group;
  elevLeftDoor: THREE.Mesh;
  elevRightDoor: THREE.Mesh;
  elevatorPos: { x: number; z: number };
  doors: HallwayDoorSlot[];
  interactiveDoors: DoorRig[];
  ceilings: THREE.Object3D[];
  setDoorStates: (states: Record<string, { open: boolean; locked: boolean }>) => void;
  setFloorState: (
    floor: number,
    unlockedRooms: Set<string>,
    residents: ActiveResident[],
    playerName: string,
    playerSuiteNumber: string,
    playerSuiteFloor: number,
    maxAnisotropy: number
  ) => void;
  updateHallway: (elapsed: number, delta: number, px: number, pz: number) => void;
  isWalkable: (x: number, z: number, radius?: number) => boolean;
  setWallCutaway: (hidden: WallCutState) => void;
}

function createHallCarpetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6c262a';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#c8a258';
  ctx.lineWidth = 3;
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(40, 12, 14, 0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 248);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 2.5);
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
  canvas.width = 320;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 320, 128);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 308, 116);
  ctx.fillStyle = '#f2fff5';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(topText, 160, 58);
  ctx.fillStyle = '#39ff14';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(subText, 160, 98);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export { buildHotelLobby } from './hotelLobby';

export function buildHotelHallway(maxAnisotropy: number): HotelHallwayHandles {
  const hallwayGroup = new THREE.Group();
  const HALL_HALF_X = 12;
  const HALL_HALF_Z = 4.2;

  // Floor & Slab (24m x 8.4m: x -12..12, z -4.2..4.2)
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(24.6, 0.4, 9.0),
    new THREE.MeshStandardMaterial({ color: 0x20232b, roughness: 0.7 })
  );
  slab.position.set(0, -0.21, 0);
  hallwayGroup.add(slab);

  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 8.4),
    new THREE.MeshStandardMaterial({
      map: createHallCarpetTexture(maxAnisotropy),
      roughness: 0.88,
    })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  hallwayGroup.add(floorMesh);

  const groundRaycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 8.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  groundRaycastPlane.rotation.x = -Math.PI / 2;
  groundRaycastPlane.position.y = 0.01;
  hallwayGroup.add(groundRaycastPlane);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6dccd, roughness: 0.78 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x4b3120, roughness: 0.45 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af5a,
    roughness: 0.24,
    metalness: 0.86,
  });

  // Five suite doors on each side of the corridor (ten total per floor).
  // The centres come from the shared door geometry so the interaction zones
  // and the server's range check can never drift away from the walls.
  const doorXs = [...HALLWAY_DOOR_X];
  // Five suites on the north side, five on the south, and one east-end room.
  // Floor 7 turns the end door into housekeeping, giving 65 total suites.
  const doorSlots = [
    ...doorXs.map((x) => ({ x, side: 'north' as const })),
    ...doorXs.map((x) => ({ x, side: 'south' as const })),
    { x: 11.96, side: 'end' as const },
  ];
  for (const side of ['north', 'south'] as const) {
    const wallZ = side === 'north' ? -4.32 : 4.32;
    const trimZ = side === 'north' ? -4.18 : 4.18;
    const wallRuns: [number, number][] = [];
    let cursor = -12.0;
    for (const dx of doorXs) { wallRuns.push([cursor, dx - 0.72]); cursor = dx + 0.72; }
    wallRuns.push([cursor, 12.0]);
    for (const [x0, x1] of wallRuns) {
      const w = x1 - x0; const cx = (x0 + x1) / 2;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, 0.24), wallMat);
      seg.position.set(cx, 1.7, wallZ); seg.castShadow = true; seg.receiveShadow = true; hallwayGroup.add(seg);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, 0.04), walnutMat);
      trim.position.set(cx, 0.475, trimZ); hallwayGroup.add(trim);
    }
    for (const dx of doorXs) {
      const hdr = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 0.24), wallMat);
      hdr.position.set(dx, 2.875, wallZ); hallwayGroup.add(hdr);
    }
  }

  // East End Wall (x = +12.12) with the eleventh end-room door at z = 0.
  for (const [z0, z1] of [
    [-4.42, -0.7],
    [0.7, 4.42],
  ]) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, z1 - z0), wallMat);
    seg.position.set(12.12, 1.7, (z0 + z1) / 2);
    seg.castShadow = true;
    seg.receiveShadow = true;
    hallwayGroup.add(seg);
  }
  const endDoorHeader = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 1.4), wallMat);
  endDoorHeader.position.set(12.12, 2.875, 0);
  hallwayGroup.add(endDoorHeader);

  // The south corridor wall mirrors the north wall with five resident doors.

  // West End Wall (x = -12.12) with Brass Elevator Bay at z = 0
  for (const wz of [-3.15, 3.15]) {
    const wSeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 2.1), wallMat);
    wSeg.position.set(-12.12, 1.7, wz);
    hallwayGroup.add(wSeg);
  }
  const elevTopWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 2.2), wallMat);
  elevTopWall.position.set(-12.12, 3.04, 0);
  hallwayGroup.add(elevTopWall);

  // Brass Elevator at West End (x = -12.0, z = 0) facing +X
  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(-12.0, 0, 0);
  elevatorGroup.rotation.y = Math.PI / 2;
  elevatorGroup.userData.isElevator = true;

  const elevBack = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 2.65, 0.14),
    new THREE.MeshStandardMaterial({
      color: 0x3b2c20,
      emissive: 0xffd28a,
      emissiveIntensity: 0.22,
      roughness: 0.4,
    })
  );
  elevBack.position.set(0, 1.325, -0.76);
  elevatorGroup.add(elevBack);

  for (const ex of [-1.02, 1.02]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.68, 0.26), brassMat);
    jamb.position.set(ex, 1.34, 0.04);
    elevatorGroup.add(jamb);
  }
  const elevLeftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.48, 0.08), brassMat);
  elevLeftDoor.position.set(-0.46, 1.24, 0.02);
  elevatorGroup.add(elevLeftDoor);

  const elevRightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.48, 0.08), brassMat);
  elevRightDoor.position.set(0.46, 1.24, 0.02);
  elevatorGroup.add(elevRightDoor);

  let floorSignTex = createSignCanvasTexture(
    'FLOOR 4',
    'SUITES 401 – 411',
    '#181b24',
    '#d4af5a',
    maxAnisotropy
  );
  const floorSignMat = new THREE.MeshStandardMaterial({ map: floorSignTex, roughness: 0.3 });
  const floorSign = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.44, 0.08), floorSignMat);
  floorSign.position.set(0, 2.92, 0.08);
  elevatorGroup.add(floorSign);
  hallwayGroup.add(elevatorGroup);

  // Real corridor ceiling. The ISO occlusion system fades it when the camera
  // is above the corridor, so the architecture stays intact.
  const hallwayCeiling = buildInteriorCeiling({
    width: 23.7,
    depth: 8.05,
    height: 3.36,
    lights: 4,
    color: 0xe8ddd0,
  });
  hallwayGroup.add(hallwayCeiling);

  // Warm Sconce Lights along Corridor
  const sconceMat = new THREE.MeshStandardMaterial({
    color: 0xfff1c9,
    emissive: 0xffcb78,
    emissiveIntensity: 1.2,
  });
  for (const sx of [-9.5, -4.5, 0.5, 5.5, 10.5]) {
    const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.26, 10), sconceMat);
    sconce.position.set(sx, 2.15, -3.14);
    hallwayGroup.add(sconce);
    const sconceSouth = sconce.clone();
    sconceSouth.position.z = 3.14;
    hallwayGroup.add(sconceSouth);
  }

  // Elevator lobby: a small furnished arrival room rather than a bare corridor
  // end, so stepping off the lift reads as entering the floor.
  const lobbyBench = new THREE.Group();
  lobbyBench.position.set(-10.4, 0, -3.1);
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.7), new THREE.MeshStandardMaterial({ color: 0x265445, roughness: 0.78 }));
  benchSeat.position.y = 0.46;
  lobbyBench.add(benchSeat);
  for (const bx of [-1.0, 1.0]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.6), brassMat);
    leg.position.set(bx, 0.23, 0);
    lobbyBench.add(leg);
  }
  for (const bx of [-1.0, 1.0]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.7), walnutMat);
    arm.position.set(bx * 1.22, 0.72, 0);
    lobbyBench.add(arm);
  }
  hallwayGroup.add(lobbyBench);

  const lobbyRug = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 6.4),
    new THREE.MeshStandardMaterial({ color: 0x2f4a3f, roughness: 0.94 })
  );
  lobbyRug.rotation.x = -Math.PI / 2;
  lobbyRug.position.set(-9.6, 0.012, -1.4);
  lobbyRug.receiveShadow = true;
  hallwayGroup.add(lobbyRug);

  const floorPlant = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 1),
    new THREE.MeshStandardMaterial({ color: 0x3b6e4c, roughness: 0.8 })
  );
  floorPlant.position.set(-10.8, 1.05, 3.1);
  hallwayGroup.add(floorPlant);
  const floorPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.24, 0.6, 12),
    new THREE.MeshStandardMaterial({ color: 0xd4af5a, roughness: 0.35, metalness: 0.4 })
  );
  floorPot.position.set(-10.8, 0.3, 3.1);
  hallwayGroup.add(floorPot);

  // Floor directory beside the lift: this is the signage guests actually read.
  const directoryTex = createSignCanvasTexture(
    'FLOOR DIRECTORY',
    'SUITES 01–11 · ICE · STAIRS',
    '#181b24',
    '#d4af5a',
    maxAnisotropy
  );
  const directory = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.55, 0.08),
    new THREE.MeshStandardMaterial({ map: directoryTex, roughness: 0.32 })
  );
  directory.position.set(-11.4, 2.4, 2.4);
  directory.rotation.y = Math.PI / 2;
  hallwayGroup.add(directory);

  // Console tables and framed art between suite doors, mirrored on both sides.
  const consoleXs = [-6.9, -2.3, 2.3, 6.9];
  for (const side of [-1, 1] as const) {
    for (const cx of consoleXs) {
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.07, 0.38), walnutMat);
      tableTop.position.set(cx, 0.82, side * 3.72);
      hallwayGroup.add(tableTop);
      for (const lx of [-0.6, 0.6]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.3), brassMat);
        leg.position.set(cx + lx, 0.41, side * 3.72);
        hallwayGroup.add(leg);
      }
      const lampBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.1, 0.4, 10),
        new THREE.MeshStandardMaterial({ color: 0x2b2a27, roughness: 0.4 })
      );
      lampBase.position.set(cx, 1.04, side * 3.72);
      hallwayGroup.add(lampBase);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.2, 0.24, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffe8c2,
          emissive: 0xffc477,
          emissiveIntensity: 0.85,
          roughness: 0.6,
        })
      );
      shade.position.set(cx, 1.3, side * 3.72);
      hallwayGroup.add(shade);
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 1.0, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x201a15, roughness: 0.5 })
      );
      frame.position.set(cx, 2.0, side * 4.16);
      hallwayGroup.add(frame);
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(0.74, 0.88),
        new THREE.MeshStandardMaterial({ color: cx % 2 === 0 ? 0x5b6b4a : 0x8d6b45, roughness: 0.86 })
      );
      art.position.set(cx, 2.0, side * 4.11);
      art.rotation.y = side > 0 ? Math.PI : 0;
      hallwayGroup.add(art);
    }
  }

  // Window and reading bench at the east end of the corridor.
  const endWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.9),
    new THREE.MeshPhysicalMaterial({
      color: 0xbfe2ef,
      roughness: 0.08,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    })
  );
  endWindow.rotation.y = -Math.PI / 2;
  endWindow.position.set(11.98, 2.15, 2.4);
  hallwayGroup.add(endWindow);
  const endBench = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.14, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x265445, roughness: 0.78 })
  );
  endBench.position.set(10.4, 0.45, 2.4);
  hallwayGroup.add(endBench);
  for (const bx of [-0.55, 0.55]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.5), brassMat);
    leg.position.set(10.4 + bx, 0.225, 2.4);
    hallwayGroup.add(leg);
  }

  // Ice and vending alcove opposite the lift.
  const alcove = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, 2.0, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.5 })
  );
  alcove.position.set(-11.9, 1.0, -3.7);
  hallwayGroup.add(alcove);
  const iceSign = createSignCanvasTexture('ICE', 'VENDING', '#181b24', '#38bdf8', maxAnisotropy);
  const icePanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.4, 1.3),
    new THREE.MeshStandardMaterial({ map: iceSign, roughness: 0.35 })
  );
  icePanel.position.set(-11.7, 2.25, -3.7);
  hallwayGroup.add(icePanel);

  // Build eleven numbered door slots: five north, five south, one end.
  const doors: HallwayDoorSlot[] = doorSlots.map(({ x: dx, side }, idx) => {
    const doorGroup = new THREE.Group();
    const isEnd = side === 'end';
    doorGroup.position.set(isEnd ? 11.96 : dx, 0, isEnd ? 0 : side === 'north' ? -4.2 : 4.2);
    doorGroup.rotation.y = isEnd ? -Math.PI / 2 : side === 'north' ? 0 : Math.PI;
    doorGroup.userData.hallDoorIndex = idx;

    // Universal physical door: frame, hinged leaf, handles and animation.
    const doorRig = createDoorRig({
      id: `suite-entry:${idx}`,
      style: 'suite',
      width: 0.96,
      height: 2.26,
      hinge: 'left',
      swing: -1,
      frameColor: 0x3a2a1c,
      leafColor: 0x623d26,
    });
    doorGroup.add(doorRig.group);

    // Warm room glow behind openable door
    const insideGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 2.25),
      new THREE.MeshStandardMaterial({
        color: 0xffedd5,
        emissive: 0xffc878,
        emissiveIntensity: 0.45,
      })
    );
    insideGlow.position.set(0, 1.14, -0.35);
    doorGroup.add(insideGlow);

    const doorPivot = doorRig.leafPivot;

    // Plaque above door
    const plaqueTex = createSignCanvasTexture(
      idx === 10 ? 'SUITE 411' : `SUITE 4${String(idx + 1).padStart(2, '0')}`,
      'VACANT',
      '#1e222b',
      '#d4af5a',
      maxAnisotropy
    );
    const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.35 });
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.05), plaqueMat);
    plaque.position.set(0, 2.65, 0.04);
    doorGroup.add(plaque);

    // Keycard LED Reader beside door
    const reader = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.18, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.3, metalness: 0.7 })
    );
    reader.position.set(0.72, 1.16, 0.04);
    doorGroup.add(reader);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
    });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.07), ledMat);
    led.position.set(0.72, 1.22, 0.045);
    doorGroup.add(led);

    hallwayGroup.add(doorGroup);

    return {
      index: idx,
      x: isEnd ? 11.96 : dx,
      z: isEnd ? 0 : side === 'north' ? -4.2 : 4.2,
      side,
      roomNumber: idx === 10 ? '411' : `4${String(idx + 1).padStart(2, '0')}`,
      kind: 'suite',
      resident: null,
      isPlayerSuite: false,
      unlocked: false,
      doorId: `suite-entry:${idx}`,
      doorGroup,
      doorPivot,
      doorRig,
      ledMat,
      plaqueMat,
      plaqueTex,
    };
  });

  function setFloorState(
    floor: number,
    unlockedRooms: Set<string>,
    residents: ActiveResident[],
    playerName: string,
    playerSuiteNumber: string,
    playerSuiteFloor: number,
    anisotropy: number
  ) {
    const nextFloorTex = createSignCanvasTexture(
      `FLOOR ${floor}`,
      `${floor === GUEST_FLOOR ? 'GUEST ROOMS' : 'SUITES'} ${roomRangeLabel(floor)}`,
      '#181b24',
      '#d4af5a',
      anisotropy
    );
    floorSignMat.map = nextFloorTex;
    floorSignMat.needsUpdate = true;
    floorSignTex.dispose();
    floorSignTex = nextFloorTex;

    doors.forEach((d, idx) => {
      const roomNum = roomNumberForSlot(floor, idx);
      const isHousekeeping = roomNum === null;
      const isPlayer = !isHousekeeping && floor === playerSuiteFloor && roomNum === playerSuiteNumber;
      const resident = roomNum
        ? residents.find((r) => r.roomNumber === roomNum) ?? null
        : null;
      const unlocked = Boolean(roomNum && unlockedRooms.has(roomNum));

      d.roomNumber = roomNum ?? 'HOUSEKEEPING';
      d.kind = isHousekeeping ? 'housekeeping' : 'suite';
      d.isPlayerSuite = isPlayer;
      d.resident = resident;
      d.unlocked = unlocked;
      // Door identity follows the floor: suite-entry:<room> or the
      // floor-7 housekeeping door.
      const doorId = isHousekeeping ? housekeepingDoorId(floor) : suiteDoorId(roomNum);
      d.doorId = doorId;
      d.doorRig.setId(doorId);
      const stand = hallwayDoorStandPoint({ side: d.side, x: d.x, z: d.z }) ?? { x: d.x, z: 0 };
      d.doorRig.setInteractionPoint(
        stand.x,
        stand.z,
        d.kind === 'housekeeping' ? 2.4 : 3.2
      );

      const subLabel = isHousekeeping
        ? 'HOUSEKEEPING'
        : isPlayer
        ? `${playerName.toUpperCase()} (YOU)`
        : resident
        ? resident.name.toUpperCase()
        : 'VACANT SUITE';

      const nextTex = createSignCanvasTexture(
        isHousekeeping ? 'STAFF ONLY' : `SUITE ${roomNum}`,
        subLabel,
        isPlayer ? '#0c2414' : resident ? '#101613' : '#181c1a',
        unlocked ? '#39ff14' : isHousekeeping ? '#f59e0b' : '#64748b',
        anisotropy
      );
      d.plaqueMat.map = nextTex;
      d.plaqueMat.needsUpdate = true;
      d.plaqueTex.dispose();
      d.plaqueTex = nextTex;

      const ledHex = unlocked ? 0x39ff14 : isHousekeeping ? 0xf59e0b : resident || isPlayer ? 0xf59e0b : 0x64748b;
      d.ledMat.color.setHex(ledHex);
      d.ledMat.emissive.setHex(ledHex);
    });
  }

  function updateHallway(_elapsed: number, delta: number, px: number, pz: number) {
    const dk = 1 - Math.exp(-9 * delta);

    // Elevator doors slide open when approaching West end
    const elevDist = Math.hypot(px - -11.6, pz - 0);
    const slide = elevDist < 2.2 ? 0.9 : 0;
    elevLeftDoor.position.x = THREE.MathUtils.lerp(elevLeftDoor.position.x, -0.46 - slide, dk);
    elevRightDoor.position.x = THREE.MathUtils.lerp(elevRightDoor.position.x, 0.46 + slide, dk);

    // Suite doors are player-driven. Their visual state comes from the
    // authoritative door record via setDoorStates; the rig eases to it.
    for (const d of doors) d.doorRig.update(delta);
  }

  function setDoorStates(states: Record<string, { open: boolean; locked: boolean }>) {
    for (const d of doors) {
      const state = states[d.doorId];
      if (!state) continue;
      d.doorRig.setState(state.open, state.locked);
      d.unlocked = !state.locked;
      const led = state.locked ? 0xd94040 : state.open ? 0x39ff14 : 0xf5c94a;
      d.ledMat.color.setHex(led);
      d.ledMat.emissive.setHex(led);
    }
  }

  function isWalkable(x: number, z: number, radius = 0.28): boolean {
    const inElev = Math.abs(z) < 0.72 && x >= -12.35 && x <= -11.4;
    // An open doorway is walkable; a closed (locked or merely shut) leaf is
    // solid collision at its own threshold.
    const inOpenDoor = doors.some((d) => {
      if (!d.doorRig.isOpen()) return false;
      const inThreshold =
        d.side === 'north'
          ? z <= -3.55 && z >= -4.8
          : d.side === 'south'
          ? z >= 3.55 && z <= 4.8
          : x >= 11.1 && x <= 12.45 && Math.abs(z - d.z) < 0.55;
      return Math.abs(x - d.x) < (d.side === 'end' ? 1.3 : 0.55) && inThreshold;
    });
    if (doorsBlockPoint(doors.map((d) => d.doorRig), x, z, radius)) return false;
    if (
      !inElev &&
      !inOpenDoor &&
      (x < -11.7 + radius || x > 11.7 - radius || z < -3.9 + radius || z > 3.9 - radius)
    ) {
      return false;
    }
    return true;
  }

  const hallwayWallCut = createWallCutaway();
  registerBoxWallCutaway(
    hallwayWallCut,
    hallwayGroup,
    HALL_HALF_X,
    HALL_HALF_Z,
    new Set([groundRaycastPlane, floorMesh, slab])
  );

  return {
    hallwayGroup,
    groundRaycastPlane,
    elevatorGroup,
    elevLeftDoor,
    elevRightDoor,
    elevatorPos: { x: -11.3, z: 0 },
    doors,
    interactiveDoors: doors.map((d) => d.doorRig),
    ceilings: [hallwayCeiling],
    setDoorStates,
    setFloorState,
    updateHallway,
    isWalkable,
    setWallCutaway: hallwayWallCut.setWallCutaway,
  };
}